import { featureBlurb, featureKeywords, featureTitle, isNewFeature, platformTag, shownFeatures } from './featureIndex'
import { featureIcon } from './featureIcons'
import { isDesktopApp } from '../shell/platform'

export function featureCommands(seenVersion, isBasic) {
  const isDesktop = isDesktopApp()
  return shownFeatures().map((feature) => ({
    id: `feature-${feature.id}`,
    label: featureTitle(feature),
    description: featureBlurb(feature),
    keywords: featureKeywords(feature),
    icon: featureIcon(feature),
    action: 'openFeature',
    payload: feature.id,
    tag: platformTag(feature, isDesktop),
    isNew: isNewFeature(feature, seenVersion),
    onlyWhenSearching: !(feature.palette || feature.tool) || (isBasic && !feature.basic),
  }))
}
