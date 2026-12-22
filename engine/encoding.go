package engine

import (
	"bufio"
	"bytes"
	"compress/flate"
	"compress/gzip"
	"compress/zlib"
	"io"
	"net/http"
	"strings"

	"github.com/andybalholm/brotli"
	"github.com/klauspost/compress/zstd"
)

const (
	headerContentEncoding = "Content-Encoding"
	encodingIdentity      = "identity"

	zstdMaxWindow = 64 << 20

	zlibHeaderSize   = 2
	zlibMethodMask   = 0x0f
	zlibMethodFlate  = 8
	zlibHeaderModulo = 31
)

type codingReader func(*bufio.Reader) (io.Reader, error)

var codings = map[string]codingReader{
	"gzip":    func(source *bufio.Reader) (io.Reader, error) { return gzip.NewReader(source) },
	"x-gzip":  func(source *bufio.Reader) (io.Reader, error) { return gzip.NewReader(source) },
	"deflate": deflateReader,
	"br":      func(source *bufio.Reader) (io.Reader, error) { return brotli.NewReader(source), nil },
	"zstd":    zstdReader,
}

type decodedBody struct {
	io.Reader
	opened []io.Closer
}

func (d *decodedBody) Close() error {
	for _, opened := range d.opened {
		opened.Close()
	}
	return nil
}

func deflateReader(source *bufio.Reader) (io.Reader, error) {
	header, err := source.Peek(zlibHeaderSize)
	if err == nil && header[0]&zlibMethodMask == zlibMethodFlate && (int(header[0])<<8|int(header[1]))%zlibHeaderModulo == 0 {
		return zlib.NewReader(source)
	}
	return flate.NewReader(source), nil
}

func zstdReader(source *bufio.Reader) (io.Reader, error) {
	reader, err := zstd.NewReader(source, zstd.WithDecoderConcurrency(1), zstd.WithDecoderMaxWindow(zstdMaxWindow))
	if err != nil {
		return nil, err
	}
	return reader.IOReadCloser(), nil
}

func contentCodings(header http.Header) []string {
	var listed []string
	for _, line := range header.Values(headerContentEncoding) {
		for coding := range strings.SplitSeq(line, ",") {
			if coding = strings.ToLower(strings.TrimSpace(coding)); coding != "" && coding != encodingIdentity {
				listed = append(listed, coding)
			}
		}
	}
	return listed
}

func Decodes(header http.Header) bool {
	listed := contentCodings(header)
	for _, coding := range listed {
		if codings[coding] == nil {
			return false
		}
	}
	return len(listed) > 0
}

func DecodeBody(header http.Header, body io.Reader) (io.ReadCloser, error) {
	decoded := &decodedBody{Reader: body}
	if !Decodes(header) {
		return decoded, nil
	}
	listed := contentCodings(header)
	for index := len(listed) - 1; index >= 0; index-- {
		source := bufio.NewReader(decoded.Reader)
		if _, err := source.Peek(1); err != nil {
			decoded.Close()
			if err == io.EOF {
				return &decodedBody{Reader: bytes.NewReader(nil)}, nil
			}
			return nil, err
		}
		reader, err := codings[listed[index]](source)
		if err != nil {
			decoded.Close()
			return nil, err
		}
		decoded.Reader = reader
		if opened, ok := reader.(io.Closer); ok {
			decoded.opened = append(decoded.opened, opened)
		}
	}
	return decoded, nil
}
