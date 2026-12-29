import { useState } from "react"
import { toolWindow } from "../../lib/shell/dialogWindows"
import { Dialog } from "../ui/dialog"
import { ToolDialogHeader } from "../tools/ToolDialogHeader"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs"
import { ImportTab } from "./ImportTab"
import { ExportTab } from "./ExportTab"
import { ShareTab } from "./ShareTab"
import { TRANSFER_TEXT } from "../../lib/data/importText"

const TAB_CLASS = "flex min-h-0 flex-1 flex-col gap-3 p-4"

const TRANSFER_WINDOW = toolWindow("import-export")

export function ImportExportDialog({
  initialTab,
  shareFolderId,
  shareLinkBase,
  requests,
  folders,
  environments,
  globals,
  collectionVariables,
  variables,
  variablesFor,
  settings,
  sharedOrder,
  flows,
  onImport,
  onImportShared,
  openapi,
  importer,
  scan,
  onGoToRequest,
  onPickSpecFile,
  onSaveFile,
  onSaveBase64,
  onClose,
}) {
  const [activeTab, setActiveTab] = useState(initialTab)

  return (
    <Dialog label={TRANSFER_TEXT.title} size="lg" floating={TRANSFER_WINDOW} onClose={onClose}>
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex min-h-0 flex-1 flex-col">
        <ToolDialogHeader featureId="import" title={TRANSFER_TEXT.title} onClose={onClose}>
          <TabsList label={TRANSFER_TEXT.tabsLabel}>
            <TabsTrigger value="import">{TRANSFER_TEXT.tabs.import}</TabsTrigger>
            <TabsTrigger value="export">{TRANSFER_TEXT.tabs.export}</TabsTrigger>
            <TabsTrigger value="share">{TRANSFER_TEXT.tabs.share}</TabsTrigger>
          </TabsList>
        </ToolDialogHeader>

        <TabsContent value="import" keepMounted className={TAB_CLASS}>
          <ImportTab openapi={openapi} importer={importer} onPickSpecFile={onPickSpecFile} onImport={onImport} onImportShared={onImportShared} onClose={onClose} />
        </TabsContent>
        <TabsContent value="export" keepMounted className={`${TAB_CLASS} overflow-y-auto`}>
          <ExportTab
            requests={requests}
            folders={folders}
            environments={environments}
            globals={globals}
            collectionVariables={collectionVariables}
            variables={variables}
            variablesFor={variablesFor}
            settings={settings}
            sharedOrder={sharedOrder}
            flows={flows}
            importer={importer}
            scan={scan}
            onGoToRequest={onGoToRequest}
            onSaveFile={onSaveFile}
            onSaveBase64={onSaveBase64}
          />
        </TabsContent>
        <TabsContent value="share" keepMounted className={TAB_CLASS}>
          <ShareTab
            requests={requests}
            folders={folders}
            environments={environments}
            collectionVariables={collectionVariables}
            settings={settings}
            sharedOrder={sharedOrder}
            initialFolderId={shareFolderId}
            linkBase={shareLinkBase}
            scan={scan}
            onGoToRequest={onGoToRequest}
            onSaveFile={onSaveFile}
          />
        </TabsContent>
      </Tabs>
    </Dialog>
  )
}
