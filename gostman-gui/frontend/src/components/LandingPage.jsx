import { Suspense, useState, useEffect } from "react"
import { LazyMotion } from "framer-motion"
import { Button, buttonVariants } from "./ui/button"
import { cn } from "../lib/utils"
import { REPOSITORY, REPOSITORY_URL } from "../lib/siteLinks"
import { docPath } from "../docs/manifest"
import { useSmoothScroll } from "../lib/landingMotion"
import { ArrowRight, Download, Globe } from "./landing/icons"
import { BrandIcon } from "./ui/brandIcon"

import { ProductShowcase } from "./landing/ProductShowcase"
import { DownloadDropdown } from "./landing/DownloadDropdown"
import { DOWNLOADS, downloadFor, groupByOs } from "./landing/downloads"
import { useBrowserOs } from "../hooks/useBrowserOs"
import { InstallCommands } from "./landing/InstallCommands"
import { AgentStart } from "./landing/AgentStart"
import { formatList } from "./landing/content"
import { Brand } from "./landing/Brand"
import { NavBar, PHONE_TOUCH_TARGET } from "./landing/NavBar"
import { FeatureSection } from "./landing/FeatureSection"
import { SiteFooter } from "./landing/SiteFooter"
import { SplitHeading } from "./landing/SplitHeading"
import { ComparisonSection } from "./landing/ComparisonSection"
import { FaqSection } from "./landing/FaqSection"
import { ImportSources } from "./landing/ImportSources"
import { StackSection } from "./landing/StackSection"
import { GlyphWordmark } from "./landing/GlyphWordmark"
import { revealStep } from "./landing/revealStep"
import { whenLoadedAndIdle } from "../lib/idle"
import { ROUTE_INTENT, prefetchRoutes } from "../lib/routePrefetch"
import { HOVER_FILL } from "./ui/interactive"
import { JSON_TYPE } from "../lib/request/bodyMime"

const loadMotionFeatures = () => import("../lib/motionFeatures").then((module) => module.default)

const starCount = (value) => (Number.isFinite(value) ? value : null)

const REPOSITORY_API_URL = `https://api.github.com/repos/${REPOSITORY}`

const BUILD_STARS = typeof __GITHUB_STARS__ === "number" ? __GITHUB_STARS__ : null

const STAR_FORMAT = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 })

const SECTION_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#compare", label: "Compare" },
  { href: "#faq", label: "FAQ" },
  { href: "/ai-agents", label: "AI agents", showFrom: "lg" },
]

const PLATFORMS = [...groupByOs(DOWNLOADS).map((group) => group.name), "the web"]

const AVAILABILITY = `Open source · ${formatList(PLATFORMS)}`

const MACOS_FIRST_LAUNCH = "On a Mac, macOS blocks the first launch because the app is not notarized yet. Open Gostman once, then go to System Settings, Privacy & Security and choose Open Anyway. Installing with Homebrew skips this."

const WEB_REACH = "The web version calls public APIs. For localhost and private networks, use the desktop app or run gostman relay."

const introStep = (step) => ({ "--intro-step": step })

const NAV_LINK = cn(buttonVariants({ variant: "ghost", size: "sm" }), `gap-2 text-sm ${HOVER_FILL}`, PHONE_TOUCH_TARGET)

const isJsonResponse = (response) => response.ok && (response.headers.get("content-type") ?? "").includes(JSON_TYPE)

async function latestStars(signal) {
  const own = await fetch("/api/stars", { signal })
  if (isJsonResponse(own)) return starCount((await own.json()).stars)
  const github = await fetch(REPOSITORY_API_URL, { signal })
  return isJsonResponse(github) ? starCount((await github.json()).stargazers_count) : null
}

const useGitHubStars = () => {
  const [stars, setStars] = useState(BUILD_STARS)

  useEffect(() => {
    const controller = new AbortController()
    const cancel = whenLoadedAndIdle(() =>
      latestStars(controller.signal)
        .then((count) => count !== null && setStars(count))
        .catch(() => {})
    )
    return () => {
      cancel()
      controller.abort()
    }
  }, [])

  return stars
}

function GitHubStarLink({ stars }) {
  const label = stars === null ? `Star ${REPOSITORY} on GitHub` : `Star ${REPOSITORY} on GitHub, ${stars} stars`
  return (
    <a href={REPOSITORY_URL} target="_blank" rel="noopener noreferrer" aria-label={label} className={NAV_LINK}>
      <BrandIcon brand="github" className="h-4 w-4" />
      <span className="hidden font-medium sm:inline">Star</span>
      {stars !== null && (
        <span className="border-s border-border/70 ps-2 font-medium tabular-nums text-muted-foreground">{STAR_FORMAT.format(stars)}</span>
      )}
    </a>
  )
}

function TryWebButton({ onClick, isPrimary }) {
  return (
    <Button
      size="lg"
      variant={isPrimary ? "default" : "outline"}
      className={cn("gap-2 px-6 py-5.5 text-base", !isPrimary && `border-border/60 ${HOVER_FILL}`)}
      onClick={onClick}
      {...ROUTE_INTENT}
    >
      <Globe className="h-4 w-4" />
      Try the web version
      <ArrowRight className="h-4 w-4" />
    </Button>
  )
}

function CallToActions({ onGetStarted, className, style }) {
  const os = useBrowserOs()
  const download = downloadFor(os)
  const isWebFirst = os !== null && !download
  return (
    <div className={cn("relative z-20 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:flex-wrap sm:items-center", className)} style={style}>
      <DownloadDropdown primary={download} variant={isWebFirst ? "outline" : undefined} />
      <TryWebButton onClick={onGetStarted} isPrimary={isWebFirst} />
      {os === "macos" && (
        <p className="text-xs text-muted-foreground [text-wrap:balance] sm:basis-full sm:text-center">
          {MACOS_FIRST_LAUNCH} <a href={`${docPath("getting-started")}#install-the-desktop-app`} className="underline underline-offset-2">Steps</a>
        </p>
      )}
    </div>
  )
}

export function LandingPage({ onGetStarted }) {
  const stars = useGitHubStars()

  useSmoothScroll()
  useEffect(() => prefetchRoutes(), [])

  return (
    <LazyMotion features={loadMotionFeatures} strict>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <div className="dark min-h-screen bg-background text-foreground overflow-x-clip" id="main-content">
        <NavBar>
          <Brand />
          <div className="flex items-center gap-1 sm:gap-2">
            {SECTION_LINKS.map((link) => (
              <a key={link.href} href={link.href} className={cn(NAV_LINK, link.showFrom === "lg" ? "max-lg:hidden" : "max-md:hidden")}>
                {link.label}
              </a>
            ))}
            <a href={docPath("")} className={NAV_LINK}>
              Docs
            </a>
            <button type="button" onClick={onGetStarted} className={cn(NAV_LINK, "hidden sm:inline-flex")} {...ROUTE_INTENT}>
              Web app
            </button>
            <GitHubStarLink stars={stars} />
            <a href="#download" className={buttonVariants({ size: "sm", className: cn("gap-2", PHONE_TOUCH_TARGET) })}>
              <Download className="h-4 w-4" />
              <span className="max-[379px]:sr-only">Download</span>
            </a>
          </div>
        </NavBar>

        <div className="relative overflow-hidden">
          <section className="relative px-6 pb-16 pt-28 sm:pt-36">
            <div className="relative max-w-4xl mx-auto">
              <div className="text-center space-y-6">
                <h1 className="text-5xl md:text-6xl font-semibold tracking-tight leading-[1.1] [text-wrap:balance]">
                  <span className="block">Gostman, the open source API client.</span>
                  <span className="block mt-2 text-muted-foreground">No account. No paid tier.</span>
                </h1>

                <p className="intro text-lg md:text-xl text-muted-foreground/90 max-w-3xl mx-auto leading-relaxed [text-wrap:balance]">
                  Gostman is a free Postman alternative for REST, GraphQL, gRPC and WebSocket. Collections are YAML files in Git, and secret values stay out of them.
                </p>

                <CallToActions onGetStarted={onGetStarted} className="intro pt-4" style={introStep(1)} />

                <p className="intro text-sm text-muted-foreground [text-wrap:balance]" style={introStep(1)}>{AVAILABILITY}</p>
                <p className="intro text-xs text-muted-foreground [text-wrap:balance]" style={introStep(1)}>{WEB_REACH}</p>
              </div>
            </div>
          </section>

          <section className="relative py-16 px-6">
            <div className="landing-glow pointer-events-none absolute inset-x-0 -top-[15%] hidden h-[75%] md:block" aria-hidden="true" />
            <div className="relative max-w-5xl mx-auto">
              <Suspense fallback={null}>
                <ProductShowcase />
                <ImportSources className="mt-20" />
              </Suspense>
            </div>
          </section>
        </div>

        <Suspense fallback={null}>
          <FeatureSection />
        </Suspense>
        <Suspense fallback={null}>
          <ComparisonSection />
        </Suspense>
        <Suspense fallback={null}>
          <FaqSection />
        </Suspense>
        <Suspense fallback={null}>
          <StackSection />
        </Suspense>

        <Suspense fallback={null}>
          <section id="download" className="render-when-visible relative border-t border-border/50 pt-16 text-center sm:pt-24">
            <div className="mx-auto max-w-6xl px-6">
              <SplitHeading text="Send your first request in a minute" />
              <p className="landing-lead reveal-on-scroll mx-auto mt-5 max-w-lg" style={revealStep(1)}>
                Download the desktop app for Windows, macOS or Linux, or open the web version now. There is nothing to sign up for.
              </p>
              <CallToActions onGetStarted={onGetStarted} className="mt-8" />
              <p className="mt-6 text-sm text-muted-foreground">{AVAILABILITY}</p>
              <p className="mt-2 text-xs text-muted-foreground [text-wrap:balance]">{WEB_REACH}</p>
              <InstallCommands className="relative mx-auto mt-10 max-w-2xl text-left" />
              <AgentStart className="mt-6" />
            </div>
            <GlyphWordmark className="mt-20" />
          </section>
        </Suspense>

        <Suspense fallback={null}>
          <SiteFooter />
        </Suspense>
      </div>
    </LazyMotion>
  )
}
