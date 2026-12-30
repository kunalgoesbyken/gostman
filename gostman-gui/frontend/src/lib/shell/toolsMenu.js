import { FEATURES, TOOL_GROUPS } from '../features/featureCatalog'
import { featureIcon } from '../features/featureIcons'
import { FEATURES_TEXT } from '../features/featuresText'
import { featureToolLabel, platformTag } from '../features/featureIndex'
import { isDesktopApp } from './platform'

const toolsIn = (group) => FEATURES
  .filter((feature) => feature.tool?.group === group)
  .sort((first, second) => first.tool.order - second.tool.order)

export function toolMenuItems(open) {
  const isDesktop = isDesktopApp()
  return TOOL_GROUPS.flatMap((group) => [
    { id: `heading-${group}`, heading: true, label: FEATURES_TEXT.toolGroups[group] },
    ...toolsIn(group).map((feature) => ({
      id: feature.id,
      label: featureToolLabel(feature),
      icon: featureIcon(feature),
      detail: platformTag(feature, isDesktop),
      onSelect: () => open(feature.id),
    })),
  ])
}
