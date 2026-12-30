import { featureBlurb, featureById, featureKeywords, featureNames, featureTitle, isNewFeature, missingFeatures, platformTag, shownFeatures } from './featureIndex'
import { FEATURES_TEXT } from './featuresText'
import { featureIcon } from './featureIcons'
import { isMissingHere } from '../shell/platform'

const missingCommand = (missing) => ({
  id: 'desktop-features',
  label: FEATURES_TEXT.desktopCommandTitle,
  description: FEATURES_TEXT.desktopCommandDescription,
  aliases: missing.map(featureTitle),
  keywords: missing.map(featureNames).join(' '),
  icon: featureIcon(featureById('desktop')),
  action: 'explore',
  usesQuery: true,
  onlyWhenSearching: true,
})

export function featureCommands(seenVersion, isBasic) {
  const missing = missingFeatures()
  const commands = shownFeatures()
    .filter((feature) => !isMissingHere(feature.platforms))
    .map((feature) => ({
      id: `feature-${feature.id}`,
      label: featureTitle(feature),
      description: featureBlurb(feature),
      keywords: featureKeywords(feature),
      icon: featureIcon(feature),
      action: 'openFeature',
      payload: feature.id,
      tag: platformTag(feature),
      isNew: isNewFeature(feature, seenVersion),
      onlyWhenSearching: !(feature.palette || feature.tool) || (isBasic && !feature.basic),
    }))
  return missing.length > 0 ? [...commands, missingCommand(missing)] : commands
}
