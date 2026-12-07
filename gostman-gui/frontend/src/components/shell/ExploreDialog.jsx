import { useEffect, useMemo, useRef, useState } from "react"
import { Newspaper } from "lucide-react"
import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import { toolWindow } from "../../lib/shell/dialogWindows"
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog"
import { DesktopOnlyDetails } from "../DesktopOnly"
import { LearnMore } from "../features/LearnMore"
import { SearchField } from "../sidebar/SearchField"
import { GHOST_AT_EDGE } from "../ui/panel"
import { openExternal } from "../../lib/about"
import { useFeatureAccess } from "../../lib/features/featureAccess"
import { featureBlurb, featureTitle, groupTitle, isMissingHere, isNewFeature, platformLabel, searchFeatures, shownFeatures } from "../../lib/features/featureIndex"
import { featureIcon } from "../../lib/features/featureIcons"
import { FEATURES_TEXT as TEXT } from "../../lib/features/featuresText"
import { GROUPS } from "../../lib/features/featureCatalog"
import { isDesktopApp } from "../../lib/shell/platform"
import { RELEASES_URL } from "../../lib/siteLinks"
import { formatList } from "../../lib/i18n/format"
import { cn } from "../../lib/utils"
import { useAppStore } from "../../store/appStore"
import { HIGHLIGHT } from "../ui/interactive"

const EXPLORE_WINDOW = toolWindow("explore")

function GroupTabs({ group, onChange }) {
  const choices = ["", ...GROUPS]
  return (
    <div role="group" aria-label={TEXT.groupsLabel} className="flex shrink-0 gap-1 overflow-x-auto border-b border-border px-4 py-1.5 scrollbar-none">
      {choices.map((choice, index) => (
        <Button key={choice || "all"} size="sm" variant={choice === group ? "secondary" : "ghost"} aria-pressed={choice === group} onClick={() => onChange(choice)} className={index === 0 ? GHOST_AT_EDGE : undefined}>
          {choice ? groupTitle(choice) : TEXT.allGroups}
        </Button>
      ))}
    </div>
  )
}

function FeatureRow({ feature, isFocused, scrollsToFocus, seenVersion, canTry, onTry }) {
  const Icon = featureIcon(feature)
  const ref = useRef(null)
  const tag = platformLabel(feature)
  const title = featureTitle(feature)
  useEffect(() => {
    if (isFocused && scrollsToFocus) ref.current?.scrollIntoView({ block: "center" })
  }, [isFocused, scrollsToFocus])
  return (
    <li ref={ref} data-feature={feature.id} className={cn("flex items-center gap-3 rounded-md border border-transparent px-2 py-2", isFocused && cn("border-border", HIGHLIGHT))}>
      <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="min-w-0 flex-1 basis-60">
          <p className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
            {title}
            {canTry && isNewFeature(feature, seenVersion) && <Badge variant="success">{TEXT.newBadge}</Badge>}
            {tag && <Badge>{tag}</Badge>}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">{featureBlurb(feature)}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {canTry && <Button size="sm" variant="outline" aria-label={TEXT.tryItLabel(title)} onClick={() => onTry(feature.id)}>{TEXT.tryIt}</Button>}
          <LearnMore feature={feature} />
        </div>
      </div>
    </li>
  )
}

export function ExploreDialog({ onClose }) {
  const initialQuery = useAppStore((s) => s.exploreQuery)
  const focusId = useAppStore((s) => s.exploreFocus)
  const seenVersion = useAppStore((s) => s.seenVersion)
  const openWhatsNew = useAppStore((s) => s.openWhatsNew)
  const canTry = useFeatureAccess((s) => s.canTry)
  const open = useFeatureAccess((s) => s.open)
  const [query, setQuery] = useState(initialQuery)
  const [group, setGroup] = useState("")
  const features = useMemo(() => searchFeatures(query, group), [query, group])
  const focused = useMemo(() => shownFeatures().find((feature) => feature.id === focusId) ?? null, [focusId])
  const isDesktop = isDesktopApp()
  const showsNotice = focused !== null && isMissingHere(focused, isDesktop)

  return (
    <Dialog label={TEXT.title} size="lg" floating={EXPLORE_WINDOW} onClose={onClose}>
      <DialogHeader onClose={onClose}>
        <DialogTitle>{TEXT.title}</DialogTitle>
      </DialogHeader>
      <SearchField value={query} onChange={setQuery} placeholder={TEXT.searchPlaceholder} />
      <GroupTabs group={group} onChange={setGroup} />
      <DialogBody>
        {showsNotice && <div className="mb-3 border-b border-border pb-3"><DesktopOnlyDetails featureId={focused.id} showsPurpose isStart /></div>}
        {!showsNotice && query === "" && !focused && <p className="mb-3 text-xs text-muted-foreground">{TEXT.intro}</p>}
        {features.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">{TEXT.nothingMatches(query)}</p>
        ) : (
          <ul className="-mx-2 flex flex-col gap-0.5">
            {features.map((feature) => (
              <FeatureRow key={feature.id} feature={feature} isFocused={feature.id === focusId} scrollsToFocus={!showsNotice} seenVersion={seenVersion} canTry={canTry(feature.id)} onTry={open} />
            ))}
          </ul>
        )}
      </DialogBody>
      <DialogFooter>
        <span className="me-auto self-center text-xs text-muted-foreground">{TEXT.results(features.length)}</span>
        <Button variant="outline" onClick={openWhatsNew}>
          <Newspaper />
          {TEXT.whatsNewTitle}
        </Button>
        <Button onClick={onClose}>{TEXT.close}</Button>
      </DialogFooter>
    </Dialog>
  )
}
