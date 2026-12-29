package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/importer"
	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/openapi"
	"github.com/kunalgoesbyken/gostman/runner/report"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	privateFilePerm   = 0o600
	privateFolderPerm = 0o700
	stdinSource       = "-"
)

type transfer struct {
	source string
	format string
	out    string
	skip   bool
	secret bool
}

var transferSubjects = map[string]string{"import": "file or folder to import", "export": "workspace folder to export"}

var exportFormats = []string{
	exportPostman, importer.ExportBruno, importer.ExportOpenAPI, importer.ExportOpenAPIYAML, importer.ExportCurl, importer.ExportHAR, importer.ExportHTTP, importer.ExportHurl,
}

var folderExports = []string{importer.ExportBruno}

var importFormats = []string{
	importer.FormatAuto, importer.FormatInsomnia, importer.FormatHAR, importer.FormatWSDL, importer.FormatBruno,
	importer.FormatPostman, importer.FormatOpenAPI, importer.FormatGostman, importer.FormatHTTP, importer.FormatHoppscotch,
	importer.FormatThunder, importer.FormatFirecamp, importer.FormatHTTPie, importer.FormatHurl, importer.FormatRAML, importer.FormatBlueprint, importer.FormatCurl,
}

func checkImportFormat(format string) error {
	if slices.Contains(importFormats, format) {
		return nil
	}
	return fmt.Errorf("unknown import format %q; choose %s", format, strings.Join(importFormats, ", "))
}

func checkExportFormat(format string) error {
	if format == "" {
		return fmt.Errorf("--format is required; choose %s", strings.Join(exportFormats, ", "))
	}
	if slices.Contains(exportFormats, format) {
		return nil
	}
	return fmt.Errorf("unknown export format %q; choose %s", format, strings.Join(exportFormats, ", "))
}

func importFlags(flags *flag.FlagSet, parsed *transfer) {
	flags.BoolVar(&parsed.skip, "skip-static", false, "")
}

func exportFlags(flags *flag.FlagSet, parsed *transfer) {
	flags.BoolVar(&parsed.secret, "include-secrets", false, "")
	flags.StringVar(&parsed.source, "workspace", "", "")
}

func parseTransfer(name string, arguments []string, defaultFormat string, register func(*flag.FlagSet, *transfer)) (transfer, error) {
	parsed := transfer{}
	flags := flag.NewFlagSet(name, flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	flags.StringVar(&parsed.format, "format", defaultFormat, "")
	flags.StringVar(&parsed.out, "out", "", "")
	flags.StringVar(&parsed.out, "output", "", "")
	register(flags, &parsed)
	positional, err := parseInterspersed(flags, arguments)
	if err != nil {
		return parsed, err
	}
	switch {
	case parsed.source != "" && len(positional) > 0:
		return parsed, errors.New("name the workspace once, either first or with --workspace")
	case parsed.source == "" && len(positional) != 1:
		return parsed, fmt.Errorf("name the %s", transferSubjects[name])
	}
	if parsed.out == "" {
		return parsed, errors.New("--out is required")
	}
	if parsed.source == "" {
		parsed.source = positional[0]
	}
	return parsed, nil
}

func importCommand(arguments []string, stdout, stderr *os.File) int {
	parsed, err := parseTransfer("import", arguments, importer.FormatAuto, importFlags)
	if err == nil {
		err = checkImportFormat(parsed.format)
	}
	if err != nil {
		return misuse(stderr, err.Error())
	}
	var files []importer.File
	if parsed.source == stdinSource {
		if isTerminal(os.Stdin) {
			return misuse(stderr, "import - reads standard input: pipe a file into it")
		}
		files, err = importer.ReadStdin(os.Stdin, importer.DefaultMaxBytes)
	} else if _, statErr := os.Stat(parsed.source); errors.Is(statErr, fs.ErrNotExist) {
		return complain(stderr, fmt.Errorf("%s does not exist; name the file or folder to import", parsed.source))
	} else {
		files, err = importer.ReadPath(parsed.source, importer.DefaultMaxBytes)
	}
	if err != nil {
		return complain(stderr, err)
	}
	config := importer.Config{OpenAPI: openapi.Options{Policy: engine.Policy{BlockPrivate: true}}, MaxBytes: importer.DefaultMaxBytes}
	result, err := importer.Import(context.Background(), files, parsed.format, importer.Options{SkipStatic: parsed.skip}, config)
	if err != nil {
		if parsed.source == stdinSource && parsed.format == importer.FormatAuto {
			if message := locales.Find(err); message != nil && message.Code == locales.ImporterNotRecognized {
				err = fmt.Errorf("%w; standard input has no file name, so add --format <name> when auto detection misses the format (Hurl needs --format hurl)", err)
			}
		}
		return complain(stderr, err)
	}
	if parsed.source == stdinSource && parsed.format == importer.FormatAuto && importer.LooksLikeHurl(files[0].Text) {
		result.Warnings = append(result.Warnings, "this looks like a Hurl file; pass --format hurl to import it as Hurl")
	}
	collection, err := result.GlobalsAsVariables().Collection()
	if err != nil {
		return complain(stderr, err)
	}
	if _, err := workspace.Create(parsed.out, collection); err != nil {
		return complain(stderr, importTargetProblem(parsed.out, err))
	}
	if err := restrictPermissions(parsed.out); err != nil {
		return complain(stderr, err)
	}
	reportImport(stdout, stderr, result, parsed.out)
	reportGlobals(stderr, result.Globals)
	reportSecrets(stderr, append(collection.Environments, variableLists(collection)...), result.Globals)
	return exitPassed
}

func reportGlobals(stderr io.Writer, globals []workspace.Environment) {
	names := make([]string, len(globals))
	for index, global := range globals {
		names[index] = strconv.Quote(global.Name)
	}
	if len(names) > 0 {
		fmt.Fprintf(stderr, "note: gostman run has no global scope, so the variables of the global environment %s were added to the collection variables in gostman.yaml, and scripts that read or set globals use the collection variables instead; a collection variable with the same name keeps its value\n", strings.Join(names, ", "))
	}
}

func variableLists(collection workspace.Collection) []workspace.Environment {
	lists := []workspace.Environment{{Name: workspace.ManifestName, Variables: collection.Variables, Meta: collection.VariablesMeta}}
	for _, folder := range collection.Folders {
		if folder.CollectionVariables != "" {
			lists = append(lists, workspace.Environment{Name: folder.Name, Variables: folder.CollectionVariables, Meta: folder.CollectionVariablesMeta})
		}
	}
	return lists
}

func importTargetProblem(out string, err error) error {
	if errors.Is(err, workspace.ErrNotEmpty) {
		return fmt.Errorf("%s already holds files; import creates a new workspace, so name with --out a new or empty folder, or one that gostman init has just set up", out)
	}
	return err
}

func unwrittenSecrets(environments []workspace.Environment) []string {
	var names []string
	for _, environment := range environments {
		values := map[string]any{}
		_ = json.Unmarshal([]byte(environment.Variables), &values)
		_, removed := workspace.WithoutSecretValues(environment)
		for _, name := range removed {
			if values[name] != "" {
				names = append(names, environment.Name+"/"+name)
			}
		}
	}
	return names
}

func reportSecrets(stderr io.Writer, environments, globals []workspace.Environment) {
	if names := unwrittenSecrets(environments); len(names) > 0 {
		fmt.Fprintf(stderr, "note: the values of the secret variables %s were not written to the workspace; set them in the desktop app, which keeps them in the system keychain, or pass them with --var, --var-from-env or --env-file\n", strings.Join(names, ", "))
	}
	if names := unwrittenSecrets(globals); len(names) > 0 {
		fmt.Fprintf(stderr, "note: the values of the secret global variables %s were not written to gostman.yaml; pass them with --var, --var-from-env or --env-file, or add them to an environment in the desktop app and mark them secret there\n", strings.Join(names, ", "))
	}
}

func restrictPermissions(root string) error {
	return filepath.WalkDir(root, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if entry.IsDir() {
			return os.Chmod(path, privateFolderPerm)
		}
		return os.Chmod(path, privateFilePerm)
	})
}

func plural(count int, noun string) string {
	if count == 1 {
		return "1 " + noun
	}
	return fmt.Sprintf("%d %ss", count, noun)
}

func reportImport(stdout, stderr io.Writer, result importer.Result, out string) {
	fmt.Fprintf(stdout, "Imported into %s: %s.\n", out, result.Counts().Describe())
	for _, note := range result.Notes {
		fmt.Fprintf(stderr, "note: %s\n", report.Printable(note))
	}
	for _, warning := range result.Warnings {
		fmt.Fprintf(stderr, "warning: %s\n", report.Printable(warning))
	}
	for _, skipped := range result.Skipped {
		fmt.Fprintf(stderr, "skipped: %s\n", report.Printable(skipped))
	}
}

func exportCommand(arguments []string, stdout, stderr *os.File) int {
	parsed, err := parseTransfer("export", arguments, "", exportFlags)
	if err == nil {
		err = checkExportFormat(parsed.format)
	}
	if err != nil {
		return misuse(stderr, err.Error())
	}
	opened, err := workspace.Open(parsed.source)
	if err != nil {
		return complain(stderr, err)
	}
	if parsed.secret {
		fmt.Fprintln(stderr, "warning: --include-secrets writes credentials into the exported files")
	}
	files, exported, err := exportFiles(parsed, opened.Collection())
	if err != nil {
		return complain(stderr, err)
	}
	for _, note := range exported.Notes {
		fmt.Fprintf(stderr, "note: %s\n", report.Printable(note))
	}
	for _, warning := range exported.Warnings {
		fmt.Fprintf(stderr, "warning: %s\n", report.Printable(warning))
	}
	if err := writeExport(files, parsed.format, parsed.out); err != nil {
		return complain(stderr, err)
	}
	fmt.Fprintf(stdout, "Exported %s to %s.\n", plural(len(files), "file"), parsed.out)
	return exitPassed
}

func exportFiles(parsed transfer, collection workspace.Collection) ([]importer.File, importer.Report, error) {
	if parsed.format == exportPostman {
		return exportPostmanCollection(parsed.source, collection, parsed.secret)
	}
	files, _, report, err := importer.Export(parsed.format, collection, importer.Options{IncludeSecrets: parsed.secret})
	return files, report, err
}

func writeExport(files []importer.File, format, out string) error {
	if len(files) == 1 && !slices.Contains(folderExports, format) {
		return os.WriteFile(out, []byte(files[0].Text), privateFilePerm)
	}
	for _, file := range files {
		target := filepath.Join(out, filepath.FromSlash(file.Name))
		if err := os.MkdirAll(filepath.Dir(target), privateFolderPerm); err != nil {
			return err
		}
		if err := os.WriteFile(target, []byte(file.Text), privateFilePerm); err != nil {
			return err
		}
	}
	return nil
}
