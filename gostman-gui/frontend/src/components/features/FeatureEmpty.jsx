import { ExternalLink } from "lucide-react"
import { Button, buttonVariants } from "../ui/button"
import { EmptyState } from "../ui/emptyState"
import { openExternal } from "../../lib/about"
import { useFeatureAccess } from "../../lib/features/featureAccess"
import { featureBlurb, featureDocsUrl, featureForSurface, featureTitle } from "../../lib/features/featureIndex"
import { featureIcon } from "../../lib/features/featureIcons"
import { FEATURES_TEXT as TEXT } from "../../lib/features/featuresText"

function FeatureActions({ feature, hideTry, hideLearnMore }) {
  const canTry = useFeatureAccess((s) => s.canTry(feature.id, true))
  const open = useFeatureAccess((s) => s.open)
  const url = featureDocsUrl(feature)
  return (
    <>
      {canTry && !hideTry && <Button size="sm" aria-label={TEXT.tryItLabel(featureTitle(feature))} onClick={() => open(feature.id, true)}>{TEXT.tryIt}</Button>}
      {!hideLearnMore && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={TEXT.learnMoreLabel(featureTitle(feature))}
          onClick={(event) => openExternal(event, url)}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          {TEXT.learnMore}
          <ExternalLink />
        </a>
      )}
    </>
  )
}

export function FeatureEmpty({ surface, icon, title, description, className, before, hideTry, hideLearnMore }) {
  const feature = featureForSurface(surface)
  if (!feature) return <EmptyState icon={icon} title={title} description={description} className={className} />
  return (
    <EmptyState
      icon={icon ?? featureIcon(feature)}
      title={title ?? featureTitle(feature)}
      description={description ?? featureBlurb(feature)}
      className={className}
      action={(
        <>
          {before}
          <FeatureActions feature={feature} hideTry={hideTry} hideLearnMore={hideLearnMore} />
        </>
      )}
    />
  )
}
