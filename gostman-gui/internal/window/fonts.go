package window

import (
	"io/fs"
	"maps"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"sync"
	"time"

	"golang.org/x/image/font/sfnt"
)

var fontExtensions = []string{".ttf", ".otf", ".ttc", ".otc"}

func fontDirectories() []string {
	home, _ := os.UserHomeDir()
	switch runtime.GOOS {
	case "windows":
		return []string{
			filepath.Join(os.Getenv("WINDIR"), "Fonts"),
			filepath.Join(os.Getenv("LOCALAPPDATA"), "Microsoft", "Windows", "Fonts"),
		}
	case "darwin":
		return []string{"/System/Library/Fonts", "/Library/Fonts", filepath.Join(home, "Library", "Fonts")}
	default:
		directories := []string{"/usr/share/fonts", "/usr/local/share/fonts", filepath.Join(home, ".local", "share", "fonts"), filepath.Join(home, ".fonts")}
		for _, data := range filepath.SplitList(os.Getenv("XDG_DATA_DIRS")) {
			directories = append(directories, filepath.Join(data, "fonts"))
		}
		return directories
	}
}

func searchedDirectories() []string {
	directories := slices.DeleteFunc(fontDirectories(), func(directory string) bool { return !filepath.IsAbs(directory) })
	slices.Sort(directories)
	return slices.Compact(directories)
}

func isFontFile(path string) bool {
	return slices.Contains(fontExtensions, strings.ToLower(filepath.Ext(path)))
}

func familyOf(font *sfnt.Font, buffer *sfnt.Buffer) string {
	for _, id := range []sfnt.NameID{sfnt.NameIDTypographicFamily, sfnt.NameIDFamily} {
		if name, err := font.Name(buffer, id); err == nil && strings.TrimSpace(name) != "" {
			return strings.TrimSpace(name)
		}
	}
	return ""
}

func fontsIn(file *os.File) []*sfnt.Font {
	collection, err := sfnt.ParseCollectionReaderAt(file)
	if err != nil {
		return nil
	}
	fonts := make([]*sfnt.Font, 0, collection.NumFonts())
	for index := range collection.NumFonts() {
		if font, err := collection.Font(index); err == nil {
			fonts = append(fonts, font)
		}
	}
	return fonts
}

func familiesInFile(path string, buffer *sfnt.Buffer) []string {
	file, err := os.Open(path)
	if err != nil {
		return nil
	}
	defer file.Close()
	var families []string
	for _, font := range fontsIn(file) {
		if family := familyOf(font, buffer); family != "" && !strings.HasPrefix(family, ".") {
			families = append(families, family)
		}
	}
	return families
}

type scannedFont struct {
	size     int64
	modified time.Time
	families []string
}

var fontScan = struct {
	sync.Mutex
	files map[string]scannedFont
}{files: map[string]scannedFont{}}

func scanFonts(directory string, buffer *sfnt.Buffer, known, scanned map[string]scannedFont) {
	filepath.WalkDir(directory, func(path string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() || !isFontFile(path) {
			return nil
		}
		info, err := entry.Info()
		if err != nil {
			return nil
		}
		font, unchanged := known[path]
		if !unchanged || font.size != info.Size() || !font.modified.Equal(info.ModTime()) {
			font = scannedFont{size: info.Size(), modified: info.ModTime(), families: familiesInFile(path, buffer)}
		}
		scanned[path] = font
		return nil
	})
}

func (c *Controls) InstalledFonts() []string {
	fontScan.Lock()
	defer fontScan.Unlock()
	scanned := map[string]scannedFont{}
	buffer := &sfnt.Buffer{}
	for _, directory := range searchedDirectories() {
		scanFonts(directory, buffer, fontScan.files, scanned)
	}
	fontScan.files = scanned
	found := map[string]bool{}
	for _, font := range scanned {
		for _, family := range font.families {
			found[family] = true
		}
	}
	return slices.Sorted(maps.Keys(found))
}
