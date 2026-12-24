package importer

import (
	"encoding/json"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
)

const (
	bruParamBlock       = "auth:oauth2:additional_params:"
	bruParamAuthorize   = "auth_req"
	bruParamToken       = "access_token_req"
	bruParamRefresh     = "refresh_token_req"
	bruParamHeaders     = "headers"
	bruParamQuery       = "queryparams"
	bruParamBody        = "body"
	postmanAuthParams   = "authRequestParams"
	postmanTokenParams  = "tokenRequestParams"
	postmanRefreshParam = "refreshRequestParams"
	postmanSendAs       = "send_as"
	postmanSendURL      = "request_url"
	postmanSendBody     = "request_body"
	postmanSendHeader   = "request_header"
	openAdditional      = "additionalParameters"
	openAuthorization   = "authorizationRequest"
	openAccessToken     = "accessTokenRequest"
	openRefreshToken    = "refreshTokenRequest"
	openPlacement       = "placement"
	placeQuery          = "query"
	placeBody           = "body"
	placeHeader         = "header"
	oauthAudience       = "audience"
	refreshHeader       = "refreshHeader"
)

type oauthParam struct {
	Key     string `json:"key"`
	Value   string `json:"value"`
	Enabled bool   `json:"enabled"`
	In      string `json:"in"`
}

type oauthParams struct {
	rows           []oauthParam
	refreshHeaders []oauthParam
	unplaced       bool
}

func (p *oauthParams) add(in, key, value string, enabled bool) {
	param := oauthParam{Key: key, Value: value, Enabled: enabled, In: in}
	switch in {
	case "":
		p.unplaced = true
	case refreshHeader:
		param.In = engine.ParamTokenHeader
		p.refreshHeaders = append(p.refreshHeaders, param)
	default:
		p.rows = append(p.rows, param)
	}
}

func (p *oauthParams) has(in, key string) bool {
	return slices.ContainsFunc(p.rows, func(param oauthParam) bool { return param.In == in && param.Key == key })
}

func (p *oauthParams) dropped() bool {
	return p.unplaced || slices.ContainsFunc(p.refreshHeaders, func(param oauthParam) bool { return !slices.Contains(p.rows, param) })
}

func (p *oauthParams) audience(grant, value string) {
	if value == "" {
		return
	}
	in := engine.ParamToken
	if grant == grantAuthorizationCode || grant == grantImplicit {
		in = engine.ParamAuthorize
	}
	if !p.has(in, oauthAudience) {
		p.add(in, oauthAudience, value, true)
	}
}

func (c *collector) flagDroppedParams(params oauthParams, owner string) {
	if params.dropped() {
		c.flag(locales.ImporterOauthParams, owner)
	}
}

func bruParamPlacement(request, placement string) string {
	switch {
	case request == bruParamAuthorize && placement == bruParamQuery:
		return engine.ParamAuthorize
	case request == bruParamToken && placement == bruParamBody:
		return engine.ParamToken
	case request == bruParamToken && placement == bruParamHeaders:
		return engine.ParamTokenHeader
	case request == bruParamRefresh && placement == bruParamBody:
		return engine.ParamRefresh
	case request == bruParamRefresh && placement == bruParamHeaders:
		return refreshHeader
	}
	return ""
}

func brunoParams(file bruFile) oauthParams {
	var params oauthParams
	for _, request := range []string{bruParamAuthorize, bruParamToken, bruParamRefresh} {
		for _, placement := range []string{bruParamQuery, bruParamBody, bruParamHeaders} {
			for _, entry := range file.entries(bruParamBlock + request + ":" + placement) {
				params.add(bruParamPlacement(request, placement), entry.Key, entry.Value, entry.Enabled)
			}
		}
	}
	return params
}

var postmanParamLists = []struct {
	key      string
	fallback string
	sendAs   map[string]string
}{
	{postmanAuthParams, postmanSendURL, map[string]string{postmanSendURL: engine.ParamAuthorize}},
	{postmanTokenParams, postmanSendBody, map[string]string{postmanSendBody: engine.ParamToken, postmanSendHeader: engine.ParamTokenHeader}},
	{postmanRefreshParam, postmanSendBody, map[string]string{postmanSendBody: engine.ParamRefresh, postmanSendHeader: refreshHeader}},
}

func postmanAttribute(auth map[string]any, kind, key string) any {
	for _, entry := range objects(auth[kind]) {
		if text(entry["key"]) == key {
			return entry["value"]
		}
	}
	return object(auth[kind])[key]
}

func postmanParams(auth map[string]any, kind string) oauthParams {
	var params oauthParams
	for _, source := range postmanParamLists {
		for _, entry := range objects(postmanAttribute(auth, kind, source.key)) {
			sendAs := text(entry[postmanSendAs])
			if sendAs == "" {
				sendAs = source.fallback
			}
			params.add(source.sendAs[sendAs], text(entry["key"]), text(entry["value"]), entry["enabled"] != false && entry["disabled"] != true)
		}
	}
	return params
}

var openParamLists = []struct {
	key        string
	placements map[string]string
}{
	{openAuthorization, map[string]string{placeQuery: engine.ParamAuthorize}},
	{openAccessToken, map[string]string{placeBody: engine.ParamToken, placeHeader: engine.ParamTokenHeader}},
	{openRefreshToken, map[string]string{placeBody: engine.ParamRefresh, placeHeader: refreshHeader}},
}

func openParams(auth map[string]any) oauthParams {
	var params oauthParams
	additional := object(auth[openAdditional])
	for _, source := range openParamLists {
		for _, entry := range objects(additional[source.key]) {
			params.add(source.placements[text(entry[openPlacement])], text(entry["name"]), text(entry["value"]), entry["enabled"] != false)
		}
	}
	return params
}

var bruParamOrder = []string{
	bruParamAuthorize + ":" + bruParamQuery,
	bruParamToken + ":" + bruParamBody,
	bruParamToken + ":" + bruParamHeaders,
	bruParamRefresh + ":" + bruParamBody,
	bruParamRefresh + ":" + bruParamHeaders,
}

func bruParamBlocks(placement string) []string {
	switch placement {
	case engine.ParamAuthorize:
		return []string{bruParamAuthorize + ":" + bruParamQuery}
	case engine.ParamTokenHeader:
		return []string{bruParamToken + ":" + bruParamHeaders, bruParamRefresh + ":" + bruParamHeaders}
	case engine.ParamRefresh:
		return []string{bruParamRefresh + ":" + bruParamBody}
	}
	return []string{bruParamToken + ":" + bruParamBody}
}

func writeBrunoParams(w *bruWriter, raw string) {
	var rows []struct {
		Key     string `json:"key"`
		Value   string `json:"value"`
		Enabled *bool  `json:"enabled"`
		In      string `json:"in"`
	}
	if json.Unmarshal([]byte(raw), &rows) != nil {
		return
	}
	blocks := map[string][]bruEntry{}
	for _, candidate := range rows {
		if strings.TrimSpace(candidate.Key) == "" {
			continue
		}
		entry := bruEntry{Key: candidate.Key, Value: candidate.Value, Enabled: candidate.Enabled == nil || *candidate.Enabled}
		for _, block := range bruParamBlocks(candidate.In) {
			blocks[block] = append(blocks[block], entry)
		}
	}
	for _, block := range bruParamOrder {
		w.dict(bruParamBlock+block, blocks[block])
	}
}
