package workspace

import (
	"github.com/kunalgoesbyken/gostman/engine"
	"go.yaml.in/yaml/v3"
)

var conditionKeys = []string{"preset", "latencyMs", "downKbps", "upKbps", "dropRate"}

func (b nodeBuilder) conditions(conditions engine.Conditions) *yaml.Node {
	node := mappingNode()
	setField(node, "preset", b.text(conditions.Preset))
	setField(node, "latencyMs", integerNode(int64(conditions.LatencyMs)))
	setField(node, "downKbps", integerNode(int64(conditions.DownKbps)))
	setField(node, "upKbps", integerNode(int64(conditions.UpKbps)))
	setField(node, "dropRate", integerNode(int64(conditions.DropRate)))
	return filledMapping(node)
}

func readConditions(node *yaml.Node, failure *error) engine.Conditions {
	fields := readFields(node, conditionKeys, failure)
	return engine.Conditions{
		Preset:    fields.text("preset"),
		LatencyMs: int(fields.integer("latencyMs")),
		DownKbps:  int(fields.integer("downKbps")),
		UpKbps:    int(fields.integer("upKbps")),
		DropRate:  int(fields.integer("dropRate")),
	}
}
