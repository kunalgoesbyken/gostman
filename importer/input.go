package importer

import (
	"bytes"
	_ "embed"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/kunalgoesbyken/gostman/datafile"
	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

const bytesPerItem = 1 << 10

//go:embed limits.json
var limitsJSON []byte

type inputLimits struct {
	MaxBytes             int64    `json:"maxBytes"`
	MaxFiles             int      `json:"maxFiles"`
	MaxFolderDepth       int      `json:"maxFolderDepth"`
	MaxNameChars         int      `json:"maxNameChars"`
	MaxMethodLength      int      `json:"maxMethodLength"`
	MaxExamples          int      `json:"maxExamples"`
	MaxExampleNameChars  int      `json:"maxExampleNameChars"`
	FolderExtensions     []string `json:"folderExtensions"`
	SingleFileExtensions []string `json:"singleFileExtensions"`
}

var (
	limits = jsonvalue.Embedded[inputLimits](limitsJSON)

	DefaultMaxBytes = limits.MaxBytes

	errBinary = errors.New("the content is binary, not text")
	errEmpty  = errors.New("the content is empty")

	folderExtensions     = setOf(limits.FolderExtensions...)
	importableExtensions = setOf(append(slices.Clone(limits.FolderExtensions), limits.SingleFileExtensions...)...)
)

type File struct {
	Name     string `json:"name"`
	Text     string `json:"text"`
	FromLink bool   `json:"fromLink,omitempty"`
}

func DecodeText(data []byte) (string, error) {
	decoded, err := datafile.DecodeText(data)
	if err != nil {
		return "", err
	}
	if !utf8.Valid(decoded) || bytes.IndexByte(decoded, 0) >= 0 {
		return "", errBinary
	}
	return string(decoded), nil
}

func readLimited(reader io.Reader, limit int64) ([]byte, error) {
	data, err := io.ReadAll(io.LimitReader(reader, limit+1))
	if err != nil {
		return nil, err
	}
	if int64(len(data)) > limit {
		return nil, fmt.Errorf("the content is larger than %d MB", limit>>20)
	}
	return data, nil
}

func readFile(path string, limit int64) (File, error) {
	handle, err := os.Open(path)
	if err != nil {
		return File{}, err
	}
	defer handle.Close()
	data, err := readLimited(handle, limit)
	if err != nil {
		return File{}, fmt.Errorf("%s: %w", path, err)
	}
	text, err := DecodeText(data)
	if err != nil {
		return File{}, fmt.Errorf("%s: %w", path, err)
	}
	return File{Name: filepath.Base(path), Text: text}, nil
}

func ReadStdin(reader io.Reader, limit int64) ([]File, error) {
	data, err := readLimited(reader, limit)
	if err != nil {
		return nil, fmt.Errorf("standard input: %w", err)
	}
	text, err := DecodeText(data)
	if err != nil {
		return nil, fmt.Errorf("standard input: %w", err)
	}
	if text == "" {
		return nil, errEmpty
	}
	return []File{{Name: "stdin", Text: text}}, nil
}

func ReadPath(path string, limit int64) ([]File, error) {
	info, err := os.Stat(path)
	if err != nil {
		return nil, err
	}
	if !info.IsDir() {
		file, err := readFile(path, limit)
		return []File{file}, err
	}
	return readFolder(path, limit)
}

func readFolder(root string, limit int64) ([]File, error) {
	var files []File
	remaining := limit
	err := filepath.WalkDir(root, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if entry.IsDir() && path != root && (strings.HasPrefix(entry.Name(), ".") && entry.Name() != v3ResourcesFolder || entry.Name() == "node_modules") {
			return filepath.SkipDir
		}
		if !entry.Type().IsRegular() || !folderExtensions[strings.ToLower(filepath.Ext(path))] {
			return nil
		}
		if len(files) >= limits.MaxFiles {
			return fmt.Errorf("the folder has more than %d files", limits.MaxFiles)
		}
		file, err := readFile(path, remaining)
		if err != nil {
			return err
		}
		remaining -= int64(len(file.Text))
		relative, err := filepath.Rel(root, path)
		if err != nil {
			return err
		}
		file.Name = filepath.ToSlash(relative)
		files = append(files, file)
		return nil
	})
	return files, err
}

func checkSize(files []File, limit int64) error {
	if len(files) == 0 {
		return errEmpty
	}
	if len(files) > limits.MaxFiles {
		return fmt.Errorf("there are more than %d files", limits.MaxFiles)
	}
	var total int64
	for _, file := range files {
		total += int64(len(file.Text))
	}
	if total > limit {
		return fmt.Errorf("the content is larger than %d MB", limit>>20)
	}
	return nil
}
