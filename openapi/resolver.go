package openapi

import "context"

type Resolver struct {
	l *loader
}

func OpenResolver(ctx context.Context, source Source, opt Options) (*Resolver, error) {
	opt = opt.withAllowance()
	data, base, err := opt.read(ctx, source)
	if err != nil {
		return nil, err
	}
	root, err := decode(data)
	if err != nil {
		return nil, err
	}
	l := newLoader(ctx, opt, root, base)
	l.owners = map[uintptr]*docCtx{}
	return &Resolver{l: l}, nil
}

func (r *Resolver) Root() map[string]any {
	return r.l.main.root
}

func (r *Resolver) Resolve(value any) any {
	resolved, _ := r.l.deref(node{v: value, d: r.l.ownerOf(value)})
	if resolved.v == nil {
		return value
	}
	return resolved.v
}

func (r *Resolver) Warnings() []string {
	return r.l.warningList()
}
