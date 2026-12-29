import { DisclosureSummary } from "../ui/disclosure"
import { MethodColors } from "./MethodColors"
import { PalettePicker } from "./PalettePicker"
import { AccentRow, ChoiceRow, optionsOf } from "./PreferenceRows"
import { SurfaceColors } from "./SurfaceColors"
import { ThemeTransfer } from "./ThemeTransfer"
import { CONTRASTS } from "../../lib/appearance/preferences"
import { THEMES } from "../../lib/appearance/themeKeys"
import { PREFERENCES_TEXT } from "../../lib/appearance/preferencesText"

const { fields } = PREFERENCES_TEXT

export function ThemeSection({ preferences }) {
  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <ChoiceRow label={fields.theme} name="theme" options={optionsOf(THEMES, PREFERENCES_TEXT.themes)} preferences={preferences} />
        <ChoiceRow
          label={fields.contrast}
          hint={PREFERENCES_TEXT.contrastHint}
          name="contrast"
          options={optionsOf(CONTRASTS, PREFERENCES_TEXT.contrasts)}
          preferences={preferences}
        />
        <AccentRow preferences={preferences} />
      </div>
      <PalettePicker preferences={preferences} />
      <details className="group">
        <DisclosureSummary className="py-1 text-xs font-semibold">{PREFERENCES_TEXT.theme.customColours}</DisclosureSummary>
        <div className="mt-3 space-y-6">
          <SurfaceColors preferences={preferences} />
          <MethodColors preferences={preferences} />
        </div>
      </details>
      <ThemeTransfer preferences={preferences} />
    </div>
  )
}
