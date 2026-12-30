package main

import (
	"bufio"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"os"
	"path"
	"path/filepath"
	"slices"
	"strings"
)

const (
	exportPrefix = "export function "
	exitUsage    = 2
)

type method struct {
	name   string
	params int
}

type binding struct {
	pkg     string
	name    string
	methods map[string]method
}

type module struct {
	root   string
	prefix string
}

func main() {
	if len(os.Args) != 3 {
		fmt.Fprintln(os.Stderr, "usage: wailsbindings <gostman-gui dir> <wailsjs/go dir>")
		os.Exit(exitUsage)
	}
	bound, err := boundStructs(os.Args[1])
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(exitUsage)
	}
	problems, err := compareAll(bound, os.Args[2])
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(exitUsage)
	}
	for _, problem := range problems {
		fmt.Println(problem)
	}
	if len(problems) > 0 {
		fmt.Println("wails bindings are out of date with the bound methods: run 'wails generate module' in gostman-gui and commit the result.")
		os.Exit(1)
	}
	count := 0
	for _, found := range bound {
		count += len(found.methods)
	}
	fmt.Printf("wails bindings match the %d exported methods of the %d bound structs.\n", count, len(bound))
}

func compareAll(bound []binding, generatedDir string) ([]string, error) {
	var problems []string
	expected := map[string]bool{}
	for _, found := range bound {
		dir := filepath.Join(generatedDir, found.pkg)
		expected[filepath.Join(dir, found.name+".js")] = true
		expected[filepath.Join(dir, found.name+".d.ts")] = true
		script, err := generatedMethods(filepath.Join(dir, found.name+".js"))
		if err != nil {
			return nil, err
		}
		types, err := generatedMethods(filepath.Join(dir, found.name+".d.ts"))
		if err != nil {
			return nil, err
		}
		label := found.pkg + "." + found.name
		problems = append(problems, compare(found.methods, script, label+" js", true)...)
		problems = append(problems, compare(found.methods, types, label+" d.ts", false)...)
	}
	entries, err := filepath.Glob(filepath.Join(generatedDir, "*", "*"))
	if err != nil {
		return nil, err
	}
	for _, entry := range entries {
		if strings.HasPrefix(filepath.Base(entry), "models.") || expected[entry] {
			continue
		}
		problems = append(problems, fmt.Sprintf("%s has no bound Go struct (a stale binding)", filepath.ToSlash(entry)))
	}
	return problems, nil
}

func boundStructs(dir string) ([]binding, error) {
	root, err := readModule(dir)
	if err != nil {
		return nil, err
	}
	fileSet := token.NewFileSet()
	files, err := parseDir(fileSet, dir)
	if err != nil {
		return nil, err
	}
	list, scope, err := bindList(files)
	if err != nil {
		return nil, err
	}
	var found []binding
	for _, element := range list.Elts {
		pkgName, typeName, err := resolve(fileSet, root, files, scope, element)
		if err != nil {
			return nil, err
		}
		importPath, ok := importOf(files, pkgName)
		if !ok {
			return nil, fmt.Errorf("the Bind list uses package %s, which main does not import", pkgName)
		}
		packageDir := filepath.Join(root.root, filepath.FromSlash(strings.TrimPrefix(importPath, root.prefix)))
		parsed, err := parseDir(fileSet, packageDir)
		if err != nil {
			return nil, err
		}
		found = append(found, binding{pkg: pkgName, name: typeName, methods: methodsOf(parsed, typeName)})
	}
	return found, nil
}

func readModule(dir string) (module, error) {
	content, err := os.ReadFile(filepath.Join(dir, "go.mod"))
	if err != nil {
		return module{}, err
	}
	for _, line := range strings.Split(string(content), "\n") {
		if name, ok := strings.CutPrefix(strings.TrimSpace(line), "module "); ok {
			return module{root: dir, prefix: strings.TrimSpace(name) + "/"}, nil
		}
	}
	return module{}, fmt.Errorf("%s has no module line", filepath.Join(dir, "go.mod"))
}

func parseDir(fileSet *token.FileSet, dir string) ([]*ast.File, error) {
	names, err := filepath.Glob(filepath.Join(dir, "*.go"))
	if err != nil {
		return nil, err
	}
	var files []*ast.File
	for _, name := range names {
		if strings.HasSuffix(name, "_test.go") {
			continue
		}
		parsed, err := parser.ParseFile(fileSet, name, nil, parser.SkipObjectResolution)
		if err != nil {
			return nil, err
		}
		files = append(files, parsed)
	}
	return files, nil
}

func bindList(files []*ast.File) (*ast.CompositeLit, map[string]ast.Expr, error) {
	var lists []*ast.CompositeLit
	scope := map[string]ast.Expr{}
	for _, file := range files {
		ast.Inspect(file, func(node ast.Node) bool {
			switch typed := node.(type) {
			case *ast.CompositeLit:
				if isAnyList(typed.Type) {
					lists = append(lists, typed)
				}
			case *ast.AssignStmt:
				if typed.Tok == token.DEFINE && len(typed.Lhs) == len(typed.Rhs) {
					for index, left := range typed.Lhs {
						if name, ok := left.(*ast.Ident); ok {
							scope[name.Name] = typed.Rhs[index]
						}
					}
				}
			}
			return true
		})
	}
	if len(lists) != 1 {
		return nil, nil, fmt.Errorf("expected exactly one []interface{} literal (the Wails Bind list) in the main package, found %d", len(lists))
	}
	return lists[0], scope, nil
}

func isAnyList(expression ast.Expr) bool {
	array, ok := expression.(*ast.ArrayType)
	if !ok {
		return false
	}
	switch element := array.Elt.(type) {
	case *ast.InterfaceType:
		return len(element.Methods.List) == 0
	case *ast.Ident:
		return element.Name == "any"
	}
	return false
}

func resolve(fileSet *token.FileSet, root module, files []*ast.File, scope map[string]ast.Expr, expression ast.Expr) (string, string, error) {
	switch typed := expression.(type) {
	case *ast.Ident:
		assigned, ok := scope[typed.Name]
		if !ok {
			return "", "", fmt.Errorf("cannot find where %s in the Bind list is created", typed.Name)
		}
		return resolve(fileSet, root, files, scope, assigned)
	case *ast.UnaryExpr:
		return resolve(fileSet, root, files, scope, typed.X)
	case *ast.CompositeLit:
		if selector, ok := typed.Type.(*ast.SelectorExpr); ok {
			return packageAndName(selector)
		}
	case *ast.CallExpr:
		if selector, ok := typed.Fun.(*ast.SelectorExpr); ok {
			return constructed(fileSet, root, files, selector)
		}
	}
	return "", "", fmt.Errorf("the Bind list has an entry that is not a pkg.Type literal or a pkg.Constructor call")
}

func packageAndName(selector *ast.SelectorExpr) (string, string, error) {
	pkg, ok := selector.X.(*ast.Ident)
	if !ok {
		return "", "", fmt.Errorf("unsupported selector in the Bind list")
	}
	return pkg.Name, selector.Sel.Name, nil
}

func constructed(fileSet *token.FileSet, root module, files []*ast.File, selector *ast.SelectorExpr) (string, string, error) {
	pkgName, constructor, err := packageAndName(selector)
	if err != nil {
		return "", "", err
	}
	importPath, ok := importOf(files, pkgName)
	if !ok {
		return "", "", fmt.Errorf("the Bind list uses package %s, which main does not import", pkgName)
	}
	packageDir := filepath.Join(root.root, filepath.FromSlash(strings.TrimPrefix(importPath, root.prefix)))
	parsed, err := parseDir(fileSet, packageDir)
	if err != nil {
		return "", "", err
	}
	for _, file := range parsed {
		for _, declaration := range file.Decls {
			function, ok := declaration.(*ast.FuncDecl)
			if !ok || function.Recv != nil || function.Name.Name != constructor || function.Type.Results == nil || len(function.Type.Results.List) != 1 {
				continue
			}
			result := function.Type.Results.List[0].Type
			if star, ok := result.(*ast.StarExpr); ok {
				result = star.X
			}
			if name, ok := result.(*ast.Ident); ok {
				return pkgName, name.Name, nil
			}
		}
	}
	return "", "", fmt.Errorf("%s.%s does not return a single *Type", pkgName, constructor)
}

func importOf(files []*ast.File, pkgName string) (string, bool) {
	for _, file := range files {
		for _, spec := range file.Imports {
			importPath := strings.Trim(spec.Path.Value, `"`)
			name := path.Base(importPath)
			if spec.Name != nil {
				name = spec.Name.Name
			}
			if name == pkgName {
				return importPath, true
			}
		}
	}
	return "", false
}

func methodsOf(files []*ast.File, typeName string) map[string]method {
	methods := map[string]method{}
	for _, file := range files {
		for _, declaration := range file.Decls {
			if found, ok := typeMethod(declaration, typeName); ok {
				methods[found.name] = found
			}
		}
	}
	return methods
}

func typeMethod(declaration ast.Decl, typeName string) (method, bool) {
	function, ok := declaration.(*ast.FuncDecl)
	if !ok || function.Recv == nil || len(function.Recv.List) != 1 || !function.Name.IsExported() {
		return method{}, false
	}
	receiver := function.Recv.List[0].Type
	if star, ok := receiver.(*ast.StarExpr); ok {
		receiver = star.X
	}
	name, ok := receiver.(*ast.Ident)
	if !ok || name.Name != typeName {
		return method{}, false
	}
	params := 0
	for _, field := range function.Type.Params.List {
		params += max(1, len(field.Names))
	}
	return method{name: function.Name.Name, params: params}, true
}

func generatedMethods(path string) (map[string]method, error) {
	file, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer file.Close()
	methods := map[string]method{}
	scanner := bufio.NewScanner(file)
	scanner.Buffer(nil, 1<<20)
	for scanner.Scan() {
		declaration, ok := strings.CutPrefix(scanner.Text(), exportPrefix)
		if !ok {
			continue
		}
		name, rest, _ := strings.Cut(declaration, "(")
		list, _, _ := strings.Cut(rest, ")")
		params := 0
		if strings.TrimSpace(list) != "" {
			params = strings.Count(list, ",") + 1
		}
		methods[name] = method{name: name, params: params}
	}
	return methods, scanner.Err()
}

func compare(bound, generated map[string]method, label string, withArity bool) []string {
	var problems []string
	for _, name := range sortedNames(bound) {
		found, ok := generated[name]
		switch {
		case !ok:
			problems = append(problems, fmt.Sprintf("%s: missing %s (a Go method with no binding)", label, name))
		case withArity && found.params != bound[name].params:
			problems = append(problems, fmt.Sprintf("%s: %s takes %d arguments but the Go method takes %d", label, name, found.params, bound[name].params))
		}
	}
	for _, name := range sortedNames(generated) {
		if _, ok := bound[name]; !ok {
			problems = append(problems, fmt.Sprintf("%s: %s has no Go method (a stale binding)", label, name))
		}
	}
	return problems
}

func sortedNames(methods map[string]method) []string {
	names := make([]string, 0, len(methods))
	for name := range methods {
		names = append(names, name)
	}
	slices.Sort(names)
	return names
}
