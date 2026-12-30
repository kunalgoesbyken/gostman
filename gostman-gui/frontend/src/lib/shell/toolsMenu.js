import { FEATURES, TOOL_GROUPS } from '../features/featureCatalog'
import { featureIcon } from '../features/featureIcons'
import { FEATURES_TEXT } from '../features/featuresText'
import { featureToolLabel, platformTag } from '../features/featureIndex'
import { isMissingHere } from './platform'

const toolsIn = (group) => FEATURES
  .filter((feature) => feature.tool?.group === group && !isMissingHere(feature.platforms))
  .sort((first, second) => first.tool.order - second.tool.order)

export function toolMenuItems(open) {
  return TOOL_GROUPS.flatMap((group) => {
    const tools = toolsIn(group)
    if (tools.length === 0) return []
    return [
      { id: `heading-${group}`, heading: true, label: FEATURES_TEXT.toolGroups[group] },
      ...tools.map((feature) => ({
        id: feature.id,
        label: featureToolLabel(feature),
        icon: featureIcon(feature),
        detail: platformTag(feature),
        onSelect: () => open(feature.id),
      })),
    ]
  })
}
