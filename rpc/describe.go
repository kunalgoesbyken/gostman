package rpc

import (
	"bytes"
	"context"
	"encoding/json"
	"sort"

	"github.com/kunalgoesbyken/gostman/engine"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/reflect/protoregistry"
	"google.golang.org/protobuf/types/dynamicpb"
)

const (
	emptyMessage      = "{}"
	maxSkeletonDepth  = 6
	maxSkeletonFields = 2000
	maxSchemaFields   = 500 * maxSkeletonFields
)

func Describe(ctx context.Context, target Target, policy engine.Policy) (Schema, error) {
	ctx, cancel := policy.WithTimeout(ctx, target.Options)
	defer cancel()

	schema, err := describe(ctx, target, policy)
	if err != nil {
		return Schema{}, classify(ctx, err)
	}
	return schema, nil
}

func describe(ctx context.Context, target Target, policy engine.Policy) (Schema, error) {
	if len(target.Protos) > 0 {
		files, err := compileTarget(ctx, target.Protos, target.ImportRoots, target.ImportSources, policy)
		if err != nil {
			return Schema{}, err
		}
		return Schema{Source: SourceProto, Services: describeServices(files)}, nil
	}

	session, err := open(target, policy)
	if err != nil {
		return Schema{}, err
	}
	defer session.close()

	ctx, err = session.connect(ctx)
	if err != nil {
		return Schema{}, err
	}
	files, err := session.reflectAll(ctx)
	if err != nil {
		return Schema{}, err
	}
	return Schema{Source: SourceReflection, Services: describeServices(files)}, nil
}

func describeServices(files *protoregistry.Files) []Service {
	declared := []protoreflect.ServiceDescriptor{}
	files.RangeFiles(func(file protoreflect.FileDescriptor) bool {
		for i := 0; i < file.Services().Len(); i++ {
			declared = append(declared, file.Services().Get(i))
		}
		return true
	})
	sort.Slice(declared, func(i, j int) bool { return declared[i].FullName() < declared[j].FullName() })

	remaining := maxSchemaFields
	services := make([]Service, 0, len(declared))
	for _, service := range declared {
		services = append(services, describeService(service, &remaining))
	}
	return services
}

func describeService(service protoreflect.ServiceDescriptor, remaining *int) Service {
	described := Service{Name: string(service.FullName()), Methods: []Method{}}
	methods := service.Methods()
	for i := 0; i < methods.Len(); i++ {
		method := methods.Get(i)
		described.Methods = append(described.Methods, Method{
			Name:            string(method.Name()),
			FullName:        described.Name + "/" + string(method.Name()),
			InputType:       string(method.Input().FullName()),
			OutputType:      string(method.Output().FullName()),
			ClientStreaming: method.IsStreamingClient(),
			ServerStreaming: method.IsStreamingServer(),
			Skeleton:        skeleton(method.Input(), remaining),
		})
	}
	return described
}

func skeleton(descriptor protoreflect.MessageDescriptor, remaining *int) string {
	if descriptor.Fields().Len() > *remaining {
		return emptyMessage
	}
	message := dynamicpb.NewMessage(descriptor)
	allowed := min(maxSkeletonFields, *remaining)
	budget := allowed
	populate(message, map[protoreflect.FullName]bool{}, &budget)
	*remaining -= allowed - budget

	encoded, err := protojson.MarshalOptions{EmitUnpopulated: true, AllowPartial: true}.Marshal(message)
	if err != nil {
		return emptyMessage
	}
	var indented bytes.Buffer
	if err := json.Indent(&indented, encoded, "", "  "); err != nil {
		return emptyMessage
	}
	return indented.String()
}

func populate(message protoreflect.Message, ancestors map[protoreflect.FullName]bool, budget *int) {
	name := message.Descriptor().FullName()
	ancestors[name] = true
	defer delete(ancestors, name)

	fields := message.Descriptor().Fields()
	*budget -= fields.Len()
	for i := 0; i < fields.Len(); i++ {
		field := fields.Get(i)
		if !isFirstOfOneof(field) {
			continue
		}
		switch {
		case field.IsMap():
		case field.IsList():
			if canExpand(field, ancestors, *budget) {
				list := message.Mutable(field).List()
				element := list.NewElement()
				populate(element.Message(), ancestors, budget)
				list.Append(element)
			}
		case field.Message() != nil:
			if canExpand(field, ancestors, *budget) {
				populate(message.Mutable(field).Message(), ancestors, budget)
			}
		case field.HasPresence():
			message.Set(field, message.Get(field))
		}
	}
}

func canExpand(field protoreflect.FieldDescriptor, ancestors map[protoreflect.FullName]bool, budget int) bool {
	nested := field.Message()
	return nested != nil && !nested.IsPlaceholder() && !ancestors[nested.FullName()] && len(ancestors) < maxSkeletonDepth && nested.Fields().Len() <= budget
}

func isFirstOfOneof(field protoreflect.FieldDescriptor) bool {
	oneof := field.ContainingOneof()
	return oneof == nil || oneof.Fields().Get(0).Number() == field.Number()
}
