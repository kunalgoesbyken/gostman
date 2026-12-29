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
	l.merged = map[uintptr]map[string]any{}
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

func (r *Resolver) ResolveSchema(value any) any {
	key := Identity(value)
	if merged, found := r.l.merged[key]; found {
		return merged
	}
	resolved := r.l.conjoinedSchema(node{v: value, d: r.l.ownerOf(value)})
	if resolved.m == nil {
		return r.Resolve(value)
	}
	if key != 0 && Identity(resolved.m) != key {
		r.l.merged[key] = resolved.m
	}
	return resolved.m
}

func (r *Resolver) Warnings() []string {
	return r.l.warningList()
}
