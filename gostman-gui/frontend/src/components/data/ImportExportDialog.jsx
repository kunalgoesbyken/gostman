import { useState } from "react"
import { toolWindow } from "../../lib/shell/dialogWindows"
import { Dialog } from "../ui/dialog"
import { ToolDialogHeader } from "../tools/ToolDialogHeader"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs"
import { ImportTab } from "./ImportTab"
import { ExportTab } from "./ExportTab"
import { ShareTab } from "./ShareTab"
import { TRANSFER_TEXT } from "../../lib/data/importText"
import { EXPORT_TAB, IMPORT_TAB, SHARE_TAB, TRANSFER_TABS } from "../../lib/data/transferTabs"
import { featureById } from "../../lib/features/featureIndex"
import { featureIcon } from "../../lib/features/featureIcons"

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
        <ToolDialogHeader featureId={activeTab} title={TRANSFER_TEXT.title} onClose={onClose}>
          <TabsList label={TRANSFER_TEXT.tabsLabel}>
            {TRANSFER_TABS.map((tab) => {
              const Icon = featureIcon(featureById(tab))
              return (
                <TabsTrigger key={tab} value={tab}>
                  <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                  {TRANSFER_TEXT.tabs[tab]}
                </TabsTrigger>
              )
            })}
          </TabsList>
        </ToolDialogHeader>

        <TabsContent value={IMPORT_TAB} keepMounted className={TAB_CLASS}>
          <ImportTab openapi={openapi} importer={importer} onPickSpecFile={onPickSpecFile} onImport={onImport} onImportShared={onImportShared} onClose={onClose} />
        </TabsContent>
        <TabsContent value={EXPORT_TAB} keepMounted className={`${TAB_CLASS} overflow-y-auto`}>
          <ExportTab
            initialCollectionId={shareFolderId}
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
        <TabsContent value={SHARE_TAB} keepMounted className={TAB_CLASS}>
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
