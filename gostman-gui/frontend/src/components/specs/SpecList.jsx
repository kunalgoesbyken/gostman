import { memo, useState } from "react"
import { Copy, FileCode, FileUp, Link, Pencil, Plus, Trash2, Upload } from "lucide-react"
import { Button, IconButton } from "../ui/button"
import { ContextMenu } from "../ui/ContextMenu"
import { Toolbar } from "../ui/panel"
import { EntityList } from "../sidebar/EntityList"
import { FeatureEmpty } from "../features/FeatureEmpty"
import { SPEC_EDITOR_TEXT, SPEC_LIST_TEXT as TEXT } from "../../lib/specs/specEditorText"
import { TEMPLATE_IDS } from "../../lib/specs/specTemplates"
import { useFilePicker } from "../../hooks/useFilePicker"
import { selectActiveTab, useAppStore } from "../../store/appStore"

const SPEC_FILE_TYPES = ".json,.yaml,.yml"

const rowMenu = (specId, actions) => [
  { id: "rename", label: TEXT.rename, icon: Pencil, onSelect: () => actions.rename(specId) },
  { id: "duplicate", label: TEXT.duplicate, icon: Copy, onSelect: () => actions.duplicate(specId) },
  { id: "delete", label: TEXT.remove, icon: Trash2, destructive: true, onSelect: () => actions.remove(specId) },
]

const addMenu = (actions, chooseFile) => [
  ...TEMPLATE_IDS.map((templateId) => ({
    id: `template-${templateId}`,
    label: SPEC_EDITOR_TEXT.templates[templateId].name,
    description: SPEC_EDITOR_TEXT.templates[templateId].description,
    icon: Plus,
    onSelect: () => actions.create(templateId),
  })),
  { id: "import-file", label: TEXT.importFile, icon: FileUp, onSelect: chooseFile },
  { id: "import-address", label: TEXT.importAddress, icon: Link, onSelect: actions.promptAddress },
]

function AddSpecMenu({ actions, position, onChooseFile, onClose }) {
  return <ContextMenu position={position} title={TEXT.newSpec} items={addMenu(actions, onChooseFile)} onClose={onClose} />
}

export const SpecList = memo(function SpecList({ actions }) {
  const specs = useAppStore((state) => state.specs)
  const activeSpecId = useAppStore((state) => selectActiveTab(state).specId)
  const [addPosition, setAddPosition] = useState(null)
  const picker = useFilePicker(actions.importFile, { accept: SPEC_FILE_TYPES })

  const openAddMenu = (event) => {
    const rect = event.currentTarget.getBoundingClientRect()
    setAddPosition(addPosition ? null : { x: rect.right, y: rect.bottom })
  }

  const addContextMenu = addPosition && <AddSpecMenu actions={actions} position={addPosition} onChooseFile={picker.open} onClose={() => setAddPosition(null)} />

  if (specs.length === 0) {
    return (
      <>
        <FeatureEmpty
          surface="specs"
          hideTry
          icon={FileCode}
          title={TEXT.emptyTitle}
          description={TEXT.emptyDescription}
          before={(
            <>
              <Button size="sm" onClick={() => actions.create()}>
                <Plus />
                {TEXT.newSpec}
              </Button>
              <Button size="sm" variant="outline" aria-haspopup="menu" aria-expanded={Boolean(addPosition)} onClick={openAddMenu}>
                <Upload />
                {TEXT.importSpec}
              </Button>
            </>
          )}
        />
        {picker.input}
        {addContextMenu}
      </>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Toolbar className="justify-between pe-1.5">
        <span className="text-xs text-muted-foreground">{TEXT.count({ count: specs.length })}</span>
        <IconButton label={TEXT.newSpec} icon={Plus} aria-haspopup="menu" aria-expanded={Boolean(addPosition)} onClick={openAddMenu} />
      </Toolbar>
      <EntityList
        label={TEXT.listLabel}
        items={specs.map((spec) => ({ id: spec.id, name: spec.name, actionsLabel: TEXT.actions({ name: spec.name }) }))}
        activeId={activeSpecId}
        icon={FileCode}
        menuItems={(specId) => rowMenu(specId, actions)}
        onOpen={actions.open}
        onRemove={actions.remove}
      />
      {picker.input}
      {addContextMenu}
    </div>
  )
})
