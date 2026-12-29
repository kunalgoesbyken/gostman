package responses

import (
	"crypto/rand"
	_ "embed"
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

const (
	SourceApp = "app"
	SourceCLI = "cli"
	SourceMCP = "mcp"

	megabyte = 1 << 20

	appFolderName = "Gostman"
	archiveName   = "responses"
	inboxName     = "inbox"
	limitsName    = "limits.json"
	idTime        = "20060102T150405.000Z"
	atLayout      = "2006-01-02T15:04:05.000Z"
	idAlphabet    = "0123456789abcdefghijklmnopqrstuvwxyz"
	idRandom      = 8
)

var validID = regexp.MustCompile(`^[0-9]{8}T[0-9]{9}Z-[0-9a-z]{8}(-[0-9a-f]{8})?$`)

type Source struct {
	Kind string `json:"kind"`
	Name string `json:"name,omitempty"`
}

type Record struct {
	ID          string          `json:"id"`
	At          string          `json:"at"`
	Source      Source          `json:"source"`
	Request     json.RawMessage `json:"request,omitempty"`
	Response    engine.Response `json:"response"`
	BodyOmitted bool            `json:"bodyOmitted,omitempty"`
}

type Limits struct {
	PerRequest int   `json:"perRequest"`
	BodyBytes  int64 `json:"bodyBytes"`
	Total      int   `json:"total"`
}

func DataFolder() string {
	return dataFolderFor(runtime.GOOS, os.Getenv("HOME"), os.Getenv("APPDATA"), os.Getenv("XDG_DATA_HOME"))
}

func LocalDataFolder() string {
	return localDataFolderFor(runtime.GOOS, os.Getenv("LOCALAPPDATA"))
}

func localDataFolderFor(goos, localAppData string) string {
	if goos != "windows" || localAppData == "" {
		return ""
	}
	return filepath.Join(localAppData, appFolderName)
}

func dataFolderFor(goos, home, appData, dataHome string) string {
	switch goos {
	case "windows":
		return filepath.Join(appData, appFolderName)
	case "darwin":
		return preferred(home, filepath.Join(home, "Library", "Application Support"))
	}
	if !filepath.IsAbs(dataHome) {
		dataHome = filepath.Join(home, ".local", "share")
	}
	return preferred(home, dataHome)
}

func preferred(home, base string) string {
	native := filepath.Join(base, appFolderName)
	legacy := filepath.Join(home, ".local", "share", appFolderName)
	if folderExists(legacy) && !folderExists(native) {
		return legacy
	}
	return native
}

func folderExists(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.IsDir()
}

func ArchiveIn(dataFolder string) string {
	return filepath.Join(dataFolder, archiveName)
}

func InboxIn(dataFolder string) string {
	return filepath.Join(ArchiveIn(dataFolder), inboxName)
}

func ValidID(id string) bool {
	return validID.MatchString(id)
}

func NewID(at time.Time, group string) string {
	suffix := make([]byte, idRandom)
	_, _ = rand.Read(suffix)
	for index, value := range suffix {
		suffix[index] = idAlphabet[int(value)%len(idAlphabet)]
	}
	id := strings.Replace(at.UTC().Format(idTime), ".", "", 1) + "-" + string(suffix)
	if group != "" {
		id += "-" + group
	}
	return id
}

func groupOfID(id string) string {
	parts := strings.Split(id, "-")
	if len(parts) == 3 {
		return parts[2]
	}
	return ""
}

func Stamp(at time.Time) string {
	return at.UTC().Format(atLayout)
}

//go:embed defaults.json
var defaultsJSON []byte

type KeptDefaults struct {
	PerRequest     int   `json:"perRequest"`
	BodyMegabytes  int64 `json:"bodyMegabytes"`
	HistoryEntries int   `json:"historyEntries"`
}

var Defaults = jsonvalue.Embedded[KeptDefaults](defaultsJSON)

func (l Limits) orDefaults() Limits {
	if l.PerRequest <= 0 {
		l.PerRequest = Defaults.PerRequest
	}
	if l.BodyBytes <= 0 {
		l.BodyBytes = Defaults.BodyMegabytes * megabyte
	}
	if l.Total <= 0 {
		l.Total = Defaults.HistoryEntries * Defaults.PerRequest
	}
	return l
}

func (r *Record) Fit(limits Limits) {
	r.Response.Sent, r.Response.Request, r.Response.Timeline = nil, nil, nil
	if int64(len(r.Response.Body)) > limits.orDefaults().BodyBytes {
		r.Response.Body, r.Response.Original, r.BodyOmitted = "", "", true
	}
}

func Keepable(response engine.Response) bool {
	switch response.Error {
	case engine.ErrorConfig, engine.ErrorCancelled, engine.ErrorUnavailable:
		return false
	}
	return true
}
