package openapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"time"

	"github.com/kunalgoesbyken/gostman/datafile"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/yamlvalue"
)

const (
	DefaultMaxBytes = 10 << 20
	defaultMaxRefs  = 50
	FetchTimeout    = 25 * time.Second
	totalFetchTime  = 60 * time.Second
	maxRedirects    = 5
	AcceptDocument  = "application/json, application/yaml, text/yaml, text/plain, */*;q=0.5"

	MaxRefHops       = 32
	maxWarningsShown = 20
)

type Source struct {
	Text string `json:"text"`
	URL  string `json:"url"`
	Path string `json:"path"`
}

type Options struct {
	Policy     engine.Policy
	AllowFiles bool
	Root       string
	MaxBytes   int64
	MaxRefs    int
	PublicOnly bool
	spent      *allowance
}

type allowance struct {
	left     int64
	deadline time.Time
}

func (o Options) limit() int64 {
	if o.MaxBytes > 0 {
		return o.MaxBytes
	}
	return DefaultMaxBytes
}

func (o Options) allowed() int64 {
	if o.spent == nil {
		return o.limit()
	}
	return min(o.limit(), o.spent.left)
}

func (o Options) charge(data []byte) {
	if o.spent != nil {
		o.spent.left -= int64(len(data))
	}
}

func (o Options) withAllowance() Options {
	duration := totalFetchTime
	if o.Policy.MaxTimeout > 0 {
		duration = o.Policy.MaxTimeout
	}
	o.spent = &allowance{left: o.limit(), deadline: time.Now().Add(duration)}
	return o
}

func (o Options) refLimit() int {
	if o.MaxRefs > 0 {
		return o.MaxRefs
	}
	return defaultMaxRefs
}

func (o Options) transport() http.RoundTripper {
	if o.PublicOnly {
		return o.Policy.PublicTransport()
	}
	return o.Policy.Transport(false)
}

func (o Options) client(check func(*url.URL) error) *http.Client {
	return &http.Client{
		Timeout:       FetchTimeout,
		Transport:     o.transport(),
		CheckRedirect: RedirectPolicy(check),
	}
}

func RedirectPolicy(check func(*url.URL) error) func(*http.Request, []*http.Request) error {
	return func(next *http.Request, via []*http.Request) error {
		if len(via) >= maxRedirects {
			return fmt.Errorf("stopped after %d redirects", maxRedirects)
		}
		return check(next.URL)
	}
}

func checkScheme(u *url.URL) error {
	if u.Scheme != "http" && u.Scheme != "https" {
		return fmt.Errorf("only http and https addresses can be fetched, not %q", u.Scheme)
	}
	if u.Host == "" {
		return errors.New("the address has no host")
	}
	return nil
}

func (o Options) fetch(ctx context.Context, address string, check func(*url.URL) error) ([]byte, error) {
	parsed, err := url.Parse(address)
	if err != nil {
		return nil, err
	}
	if err := check(parsed); err != nil {
		return nil, err
	}
	if o.spent != nil {
		var cancel context.CancelFunc
		ctx, cancel = context.WithDeadline(ctx, o.spent.deadline)
		defer cancel()
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, parsed.String(), nil)
	if err != nil {
		return nil, err
	}
	request.Header.Set("Accept", AcceptDocument)
	response, err := o.client(check).Do(request)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	if !engine.IsSuccessStatus(response.StatusCode) {
		return nil, fmt.Errorf("%s answered %s", parsed.Host, response.Status)
	}
	data, err := readLimited(response.Body, o.allowed())
	if err != nil {
		return nil, err
	}
	o.charge(data)
	return data, nil
}

func Fetch(ctx context.Context, address string, opt Options) ([]byte, error) {
	return opt.withAllowance().fetch(ctx, address, checkScheme)
}

func readLimited(reader io.Reader, limit int64) ([]byte, error) {
	data, err := io.ReadAll(io.LimitReader(reader, limit+1))
	if err != nil {
		return nil, err
	}
	if int64(len(data)) > limit {
		return nil, fmt.Errorf("the document is larger than %d MB", limit>>20)
	}
	return data, nil
}

func (o Options) readFile(path string) ([]byte, error) {
	if !o.AllowFiles {
		return nil, errors.New("local files cannot be read here")
	}
	file, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer file.Close()
	return o.readAll(file)
}

func (o Options) readAll(file io.Reader) ([]byte, error) {
	data, err := readLimited(file, o.allowed())
	if err != nil {
		return nil, err
	}
	o.charge(data)
	return data, nil
}

func fileRoot(configured, base string) string {
	spec, err := filepath.Abs(base)
	if err != nil {
		return ""
	}
	if allowed, err := filepath.Abs(configured); err == nil && configured != "" {
		if relative, err := filepath.Rel(allowed, spec); err == nil && filepath.IsLocal(relative) {
			return allowed
		}
	}
	return filepath.Dir(spec)
}

func (o Options) readInside(root, path string) ([]byte, error) {
	if !o.AllowFiles {
		return nil, errors.New("local files cannot be read here")
	}
	absolute, err := filepath.Abs(path)
	if err != nil {
		return nil, err
	}
	relative, err := filepath.Rel(root, absolute)
	if err != nil || !filepath.IsLocal(relative) {
		return nil, fmt.Errorf("%s is outside the folder the spec may read from (%s)", path, root)
	}
	scope, err := os.OpenRoot(root)
	if err != nil {
		return nil, err
	}
	defer scope.Close()
	file, err := scope.Open(relative)
	if err != nil {
		return nil, err
	}
	defer file.Close()
	return o.readAll(file)
}

func (o Options) read(ctx context.Context, source Source) ([]byte, string, error) {
	switch {
	case source.Text != "":
		if int64(len(source.Text)) > o.allowed() {
			return nil, "", fmt.Errorf("the document is larger than %d MB", o.allowed()>>20)
		}
		data := []byte(source.Text)
		o.charge(data)
		return data, "", nil
	case source.URL != "":
		data, err := o.fetch(ctx, source.URL, checkScheme)
		return data, source.URL, err
	case source.Path != "":
		data, err := o.readFile(source.Path)
		return data, source.Path, err
	}
	return nil, "", errors.New("give a spec as text, an address or a file")
}

func decode(data []byte) (map[string]any, error) {
	data = bytes.TrimPrefix(data, []byte(datafile.ByteOrderMark))
	trimmed := bytes.TrimSpace(data)
	if len(trimmed) == 0 {
		return nil, errors.New("the document is empty")
	}
	var value any
	var jsonErr error
	if trimmed[0] == '{' {
		if value, jsonErr = decodeJSON(trimmed); jsonErr == nil {
			return asRoot(normalize(value))
		}
	}
	value, err := yamlvalue.Decode(data)
	if err != nil {
		if jsonErr != nil {
			return nil, fmt.Errorf("could not read the document as JSON (%v) or YAML (%v)", jsonErr, err)
		}
		return nil, fmt.Errorf("could not read the document as JSON or YAML: %v", err)
	}
	return asRoot(normalize(value))
}

func decodeJSON(data []byte) (any, error) {
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.UseNumber()
	var value any
	if err := decoder.Decode(&value); err != nil {
		return nil, err
	}
	if _, err := decoder.Token(); err != io.EOF {
		return nil, errors.New("there is more data after the JSON document")
	}
	return value, nil
}

func asRoot(value any) (map[string]any, error) {
	root, ok := value.(map[string]any)
	if !ok {
		return nil, errors.New("the document is not an object")
	}
	return root, nil
}

func normalize(value any) any {
	switch typed := value.(type) {
	case map[string]any:
		for key, item := range typed {
			typed[key] = normalize(item)
		}
		return typed
	case map[any]any:
		converted := make(map[string]any, len(typed))
		for key, item := range typed {
			converted[fmt.Sprint(key)] = normalize(item)
		}
		return converted
	case []any:
		for index, item := range typed {
			typed[index] = normalize(item)
		}
		return typed
	case time.Time:
		if typed.Hour() == 0 && typed.Minute() == 0 && typed.Second() == 0 && typed.Location() == time.UTC {
			return typed.Format("2006-01-02")
		}
		return typed.Format(time.RFC3339)
	}
	return numberValue(value)
}
