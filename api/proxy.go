package handler

import (
	"net/http"

	"github.com/kunalgoesbyken/gostman/webapi"
)

func Handler(w http.ResponseWriter, r *http.Request) {
	webapi.Hosted().ServeHTTP(w, r)
}
