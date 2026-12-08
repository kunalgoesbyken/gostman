package engine

import "errors"

type unavailable struct {
	error
}

func (u unavailable) Unwrap() error { return u.error }

func (u unavailable) Unavailable() bool { return true }

func markUnavailable(err error) error {
	return unavailable{err}
}

func IsUnavailable(err error) bool {
	var found interface{ Unavailable() bool }
	return errors.As(err, &found) && found.Unavailable()
}

func KindOf(err error) string {
	if IsUnavailable(err) {
		return ErrorUnavailable
	}
	return ""
}
