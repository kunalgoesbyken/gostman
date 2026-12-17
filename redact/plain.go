package redact

import "reflect"

const (
	plainTag   = "redact"
	plainValue = "plain"
)

func hasNestedFields(kind reflect.Kind) bool {
	switch kind {
	case reflect.Struct, reflect.Pointer, reflect.Slice, reflect.Array:
		return true
	}
	return false
}

func (r *Redactor) restoreText(original, cleaned reflect.Value) {
	switch original.Kind() {
	case reflect.String:
		cleaned.SetString(r.LongText(original.String()))
	case reflect.Slice:
		if original.Type().Elem().Kind() != reflect.String || cleaned.Len() != original.Len() {
			cleaned.Set(original)
			return
		}
		for index := range original.Len() {
			cleaned.Index(index).SetString(r.LongText(original.Index(index).String()))
		}
	default:
		cleaned.Set(original)
	}
}

func (r *Redactor) restorePlain(original, cleaned reflect.Value) {
	switch original.Kind() {
	case reflect.Pointer:
		if !original.IsNil() && !cleaned.IsNil() {
			r.restorePlain(original.Elem(), cleaned.Elem())
		}
	case reflect.Slice, reflect.Array:
		if !hasNestedFields(original.Type().Elem().Kind()) {
			return
		}
		for index := range min(original.Len(), cleaned.Len()) {
			r.restorePlain(original.Index(index), cleaned.Index(index))
		}
	case reflect.Struct:
		fields := original.Type()
		for index := range fields.NumField() {
			field := fields.Field(index)
			switch {
			case !field.IsExported():
			case field.Tag.Get(plainTag) == plainValue:
				r.restoreText(original.Field(index), cleaned.Field(index))
			default:
				r.restorePlain(original.Field(index), cleaned.Field(index))
			}
		}
	}
}
