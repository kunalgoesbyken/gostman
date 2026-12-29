package sandbox

import (
	"fmt"
	"strings"

	"github.com/dop251/goja"
)

var required []string

func export(name string) string {
	required = append(required, name)
	return name
}

var (
	allowanceExport   = export("scriptAllowance")
	extractExport     = export("extractAllowance")
	sendTimeoutExport = export("SEND_TIMEOUT_MS")
	sendsExport       = export("MAX_SENDS")
	stepsExport       = export("MAX_FLOW_STEPS")

	AcceptedCookies       = export("acceptedCookies")
	ApplyInputs           = export("applyInputs")
	ApplyRequestEdits     = export("applyRequestEdits")
	BuildDocs             = export("buildDocs")
	CollectionHosts       = export("collectionHosts")
	ContractChecks        = export("contractChecks")
	ContractCoverage      = export("contractCoverage")
	CountActiveAssertions = export("countActiveAssertions")
	DeclaredVariables     = export("declaredVariables")
	ExportToPostman       = export("exportToPostman")
	Extract               = export("extract")
	Extraction            = export("extraction")
	FlowAdvance           = export("flowAdvance")
	FlowBegin             = export("flowBegin")
	FlowMetrics           = export("flowMetrics")
	FolderPaths           = export("folderPaths")
	GeneratedTexts        = export("generatedTexts")
	IsSocketAddress       = export("isSocketAddress")
	McpOutputChecks       = export("mcpOutputChecks")
	MergeCookies          = export("mergeCookies")
	NegativeFindings      = export("negativeFindings")
	NegativeVariants      = export("negativeVariants")
	NormalizeRequest      = export("normalizeRequest")
	NormalizeRequests     = export("normalizeRequests")
	OperationKey          = export("operationKey")
	PendingDynamics       = export("pendingDynamics")
	PendingGenerations    = export("pendingGenerations")
	RequestSubject        = export("requestSubject")
	RequestsInFolder      = export("requestsInFolder")
	ResolveLinks          = export("resolveLinks")
	ResponseSubject       = export("responseSubject")
	RunJob                = export("runJob")
	ScriptCookies         = export("scriptCookies")
	ScriptedRequest       = export("scriptedRequest")
	SentVariables         = export("sentVariables")
	SettleExtraction      = export("settleExtraction")
	SnapshotRefreshes     = export("snapshotRefreshes")
	ToEngineRequest       = export("toEngineRequest")
	ToGrpcCall            = export("toGrpcCall")
	ToMcpCall             = export("toMcpCall")
	VariableMessage       = export("variableMessage")
)

func checkExports(exports *goja.Object) error {
	var missing []string
	for _, name := range required {
		if value := exports.Get(name); value == nil || goja.IsUndefined(value) {
			missing = append(missing, name)
		}
	}
	if len(missing) > 0 {
		return fmt.Errorf("the script runtime is missing exports the program calls: %s", strings.Join(missing, ", "))
	}
	return nil
}
