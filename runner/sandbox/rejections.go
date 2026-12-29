package sandbox

import (
	"slices"

	"github.com/dop251/goja"
)

const hostRejectionsName = "hostRejections"

type rejections struct {
	open []*goja.Promise
}

func (r *rejections) track(promise *goja.Promise, operation goja.PromiseRejectionOperation) {
	switch operation {
	case goja.PromiseRejectionReject:
		r.open = append(r.open, promise)
	case goja.PromiseRejectionHandle:
		if index := slices.Index(r.open, promise); index >= 0 {
			r.open = slices.Delete(r.open, index, index+1)
		}
	}
}

func (r *rejections) clear() {
	r.open = nil
}

func (m *machine) takeRejections() goja.Value {
	reasons := make([]any, len(m.rejected.open))
	for index, promise := range m.rejected.open {
		reasons[index] = m.describe(promise.Result())
	}
	m.rejected.clear()
	return m.vm.NewArray(reasons...)
}
