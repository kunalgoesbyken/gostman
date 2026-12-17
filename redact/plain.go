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

func restorePlain(original, cleaned reflect.Value) {
	switch original.Kind() {
	case reflect.Pointer:
		if !original.IsNil() && !cleaned.IsNil() {
			restorePlain(original.Elem(), cleaned.Elem())
		}
	case reflect.Slice, reflect.Array:
		if !hasNestedFields(original.Type().Elem().Kind()) {
			return
		}
		for index := range min(original.Len(), cleaned.Len()) {
			restorePlain(original.Index(index), cleaned.Index(index))
		}
	case reflect.Struct:
		fields := original.Type()
		for index := range fields.NumField() {
			field := fields.Field(index)
			switch {
			case !field.IsExported():
			case field.Tag.Get(plainTag) == plainValue:
				cleaned.Field(index).Set(original.Field(index))
			default:
				restorePlain(original.Field(index), cleaned.Field(index))
			}
		}
	}
}
