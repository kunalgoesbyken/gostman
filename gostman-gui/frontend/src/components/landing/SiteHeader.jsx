import { BrandIcon } from "../ui/brandIcon"
import { buttonVariants } from "../ui/button"
import { cn } from "../../lib/utils"
import { Brand } from "./Brand"
import { NavBar, PHONE_TOUCH_TARGET } from "./NavBar"
import { docPath } from "../../docs/manifest"
import { RELEASES_URL, REPOSITORY_URL } from "../../lib/siteLinks"
import { HOVER_FILL } from "../ui/interactive"

const NAV_LINK = cn(buttonVariants({ variant: "ghost", size: "sm" }), `gap-2 text-sm ${HOVER_FILL}`, PHONE_TOUCH_TARGET)

export function SiteHeader() {
  return (
    <NavBar>
      <a href="/" aria-label="Gostman home" className={cn("shrink-0", PHONE_TOUCH_TARGET)}>
        <Brand />
      </a>
      <div className="flex items-center gap-1 sm:gap-2">
        <a href="/features" className={cn(NAV_LINK, "max-md:hidden")}>Features</a>
        <a href="/ai-agents" className={cn(NAV_LINK, "max-md:hidden")}>AI agents</a>
        <a href="/tools" className={cn(NAV_LINK, "max-lg:hidden")}>Tools</a>
        <a href={docPath("")} className={NAV_LINK}>Docs</a>
        <a href="/web" className={NAV_LINK}>Web app</a>
        <a href={RELEASES_URL} rel="noopener" className={cn(NAV_LINK, "max-sm:hidden")}>Download</a>
        <a href={REPOSITORY_URL} rel="noopener" className={NAV_LINK}>
          <BrandIcon brand="github" className="h-4 w-4" />
          <span className="max-sm:sr-only">GitHub</span>
        </a>
      </div>
    </NavBar>
  )
}
