package importer

import (
	"fmt"
	"net/url"
	"slices"
	"strings"

	"github.com/dop251/goja/ast"
	"github.com/dop251/goja/token"
	"github.com/kunalgoesbyken/gostman/locales"
)

const sendRequestWrapper = "((callback, target) => sendRequest(target).then((response) => callback(null, response), callback))"

const postmanTargetAdapter = `((target) => typeof target === "string" ? { url: target } : { ...target, url: target.url?.raw ?? target.url, headers: Array.isArray(target.header) ? Object.fromEntries(target.header.map((row) => [row.key, row.value])) : target.header ?? target.headers, body: target.body?.raw ?? target.body })`

func (t *translator) renderSendRequest(call *ast.CallExpression) string {
	if len(call.ArgumentList) == 0 {
		t.note(call, noteSendScope, locales.ImporterScriptSendScope)
		t.fail(call, locales.ImporterScriptUnsupported, locales.Params{"name": "pm.sendRequest()"})
		return t.text(call)
	}
	t.noteSendTarget(call)
	t.translated++
	target := t.postmanTarget(call.ArgumentList[0])
	if len(call.ArgumentList) == 1 {
		return "sendRequest(" + target + ")"
	}
	return t.awaited(call, sendRequestWrapper+"("+t.renderCallback(call.ArgumentList[1])+", "+target+")")
}

func (t *translator) noteSendTarget(call *ast.CallExpression) {
	host, literal := literalHost(call.ArgumentList[0])
	if !literal {
		t.note(call, noteSendScope, locales.ImporterScriptSendScope)
		return
	}
	if !slices.Contains(t.hosts, host) {
		t.hosts = append(t.hosts, host)
	}
}

func literalHost(target ast.Expression) (string, bool) {
	if object, isObject := target.(*ast.ObjectLiteral); isObject {
		if address := objectField(object, "url"); address != nil {
			target = address
		}
		if nested, isNested := target.(*ast.ObjectLiteral); isNested {
			target = objectField(nested, "raw")
		}
	}
	address, isText := target.(*ast.StringLiteral)
	if !isText {
		return "", false
	}
	parsed, err := url.Parse(string(address.Value))
	if err != nil || parsed.Hostname() == "" || strings.Contains(parsed.Hostname(), variableOpen) {
		return "", false
	}
	return strings.ToLower(parsed.Hostname()), true
}

func (t *translator) renderBodyUpdate(call *ast.CallExpression) string {
	path, _ := chainOf(call.Callee)
	args := t.renderArguments(call)
	if len(args) != 1 || isObjectLiteral(call.ArgumentList[0]) {
		return t.unsupportedCall(call, path, args)
	}
	t.translated++
	return "req.setBody(" + args[0] + ")"
}

func (t *translator) renderLegacyTest(assign *ast.AssignExpression) (string, bool) {
	target, isBracket := assign.Left.(*ast.BracketExpression)
	if !t.dialect.retired[legacyTests] || !isBracket || assign.Operator != token.ASSIGN || t.declared[legacyTests] {
		return "", false
	}
	if tests, isIdentifier := target.Left.(*ast.Identifier); !isIdentifier || string(tests.Name) != legacyTests {
		return "", false
	}
	t.translated++
	return "test(" + t.render(target.Member) + ", ((passed) => () => expect(passed).to.be.ok)(" + t.render(assign.Right) + "))", true
}

func (t *translator) awaited(at ast.Node, expression string) string {
	if t.inAsync() {
		return "await " + expression
	}
	t.note(at, "sendRequest-async", locales.ImporterScriptSendAsync)
	return expression
}

func (t *translator) renderCallback(callback ast.Expression) string {
	name, literal := responseParameter(callback)
	if !literal {
		t.note(callback, "sendRequest-callback", locales.ImporterScriptSendCallback)
		return t.render(callback)
	}
	if name == "" {
		return t.render(callback)
	}
	t.aliases = append(t.aliases, name)
	defer func() { t.aliases = t.aliases[:len(t.aliases)-1] }()
	return t.render(callback)
}

func responseParameter(callback ast.Expression) (string, bool) {
	switch function := callback.(type) {
	case *ast.FunctionLiteral:
		return secondParameter(function.ParameterList), true
	case *ast.ArrowFunctionLiteral:
		return secondParameter(function.ParameterList), true
	}
	return "", false
}

func secondParameter(parameters *ast.ParameterList) string {
	if parameters == nil || len(parameters.List) < 2 {
		return ""
	}
	if identifier, ok := parameters.List[1].Target.(*ast.Identifier); ok {
		return string(identifier.Name)
	}
	return ""
}

type requestField func(ast.Property) (string, bool)

func (t *translator) postmanTarget(argument ast.Expression) string {
	switch argument.(type) {
	case *ast.StringLiteral, *ast.TemplateLiteral, *ast.ObjectLiteral:
		return t.requestTarget(argument, t.requestField)
	}
	return postmanTargetAdapter + "(" + t.render(argument) + ")"
}

func (t *translator) requestTarget(argument ast.Expression, field requestField) string {
	switch current := argument.(type) {
	case *ast.StringLiteral, *ast.TemplateLiteral:
		return "{ url: " + t.render(current) + " }"
	case *ast.ObjectLiteral:
		return t.requestObject(current, field)
	}
	t.note(argument, "sendRequest-target", locales.ImporterScriptSendTarget)
	return t.render(argument)
}

func (t *translator) requestObject(object *ast.ObjectLiteral, field requestField) string {
	var fields []string
	for _, property := range object.Value {
		if rendered, ok := field(property); ok {
			fields = append(fields, rendered)
		}
	}
	return "{ " + strings.Join(fields, ", ") + " }"
}

func (t *translator) requestField(property ast.Property) (string, bool) {
	keyed, ok := property.(*ast.PropertyKeyed)
	name, named := propertyName(keyed)
	if !ok || !named {
		t.fail(property, locales.ImporterScriptOption, locales.Params{"name": "computed"})
		return "", false
	}
	switch name {
	case "url":
		return t.requestURL(keyed.Value)
	case "method":
		return "method: " + t.render(keyed.Value), true
	case "header":
		return t.requestHeaders(keyed.Value)
	case "body":
		return t.requestBody(keyed.Value)
	}
	t.fail(property, locales.ImporterScriptOption, locales.Params{"name": name})
	return "", false
}

func propertyName(property *ast.PropertyKeyed) (string, bool) {
	if property == nil || property.Computed {
		return "", false
	}
	switch key := property.Key.(type) {
	case *ast.Identifier:
		return string(key.Name), true
	case *ast.StringLiteral:
		return string(key.Value), true
	}
	return "", false
}

func objectField(object *ast.ObjectLiteral, name string) ast.Expression {
	for _, property := range object.Value {
		keyed, ok := property.(*ast.PropertyKeyed)
		if given, named := propertyName(keyed); ok && named && given == name {
			return keyed.Value
		}
	}
	return nil
}

func (t *translator) requestURL(value ast.Expression) (string, bool) {
	object, isObject := value.(*ast.ObjectLiteral)
	if !isObject {
		return "url: " + t.render(value), true
	}
	if raw := objectField(object, "raw"); raw != nil {
		return "url: " + t.render(raw), true
	}
	t.fail(value, locales.ImporterScriptOption, locales.Params{"name": "url"})
	return "", false
}

func (t *translator) requestHeaders(value ast.Expression) (string, bool) {
	list, isList := value.(*ast.ArrayLiteral)
	if !isList {
		return "headers: " + t.render(value), true
	}
	var pairs []string
	for _, element := range list.Value {
		pair, ok := t.headerPair(element)
		if !ok {
			t.fail(element, locales.ImporterScriptOption, locales.Params{"name": "header"})
			continue
		}
		pairs = append(pairs, pair)
	}
	return "headers: { " + strings.Join(pairs, ", ") + " }", true
}

func (t *translator) headerPair(element ast.Expression) (string, bool) {
	object, isObject := element.(*ast.ObjectLiteral)
	if !isObject {
		return "", false
	}
	key, value := objectField(object, "key"), objectField(object, "value")
	if key == nil || value == nil {
		return "", false
	}
	return "[" + t.render(key) + "]: " + t.render(value), true
}

func (t *translator) requestBody(value ast.Expression) (string, bool) {
	object, isObject := value.(*ast.ObjectLiteral)
	if !isObject {
		return "body: " + t.render(value), true
	}
	raw := objectField(object, "raw")
	if raw == nil {
		t.fail(value, locales.ImporterScriptOption, locales.Params{"name": "body"})
		return "", false
	}
	if mode, ok := objectField(object, "mode").(*ast.StringLiteral); ok && string(mode.Value) != "raw" {
		t.fail(value, locales.ImporterScriptOption, locales.Params{"name": fmt.Sprintf("body mode %s", mode.Value)})
		return "", false
	}
	return "body: " + t.render(raw), true
}

func (t *translator) checkRequire(call *ast.CallExpression) {
	if len(call.ArgumentList) == 0 {
		return
	}
	name, literal := call.ArgumentList[0].(*ast.StringLiteral)
	if !literal {
		t.fail(call, locales.ImporterScriptModuleDynamic, nil)
		return
	}
	module := string(name.Value)
	if strings.HasPrefix(module, ".") || supportedModules[module] {
		return
	}
	t.fail(call, locales.ImporterScriptModule, locales.Params{"name": module})
}
