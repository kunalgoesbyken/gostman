import { Heart } from "lucide-react"
import { BrandIcon } from "../ui/brandIcon"
import { ALTERNATIVETO_BADGE_URL, ALTERNATIVETO_URL, CAPYLAUNCH_BADGE_DARK_URL, CAPYLAUNCH_URL, CC_BY_URL, EASYLAUNCH_BADGE_DARK_URL, EASYLAUNCH_URL, FAZIER_BADGE_DARK_URL, FAZIER_URL, NICKLAUNCHES_BADGE_DARK_URL, NICKLAUNCHES_URL, SITE_URL, SOLAR_ICONS_URL, SPONSOR_URL, USEFULSHELF_BADGE_URL, USEFULSHELF_URL } from "../../lib/siteLinks"
import { Brand } from "./Brand"
import { FOOTER_COLUMNS } from "./footerLinks"
import { HOVER_TEXT, MUTED_LINK } from "../ui/interactive"

const FOOTER_LINK = `inline-flex items-center gap-2 text-sm ${MUTED_LINK}`

function FooterLink({ link }) {
  const target = link.external ? { target: "_blank", rel: "noopener noreferrer" } : {}
  return (
    <a href={link.href} className={FOOTER_LINK} {...target}>
      <BrandIcon brand={link.brand} className="h-4 w-4" />
      {link.label}
    </a>
  )
}

const AI_QUESTION = encodeURIComponent(`What is Gostman (${SITE_URL})? Summarise what it does and how it compares with Postman, Insomnia and Bruno.`)

const ASSISTANTS = [
  { name: "ChatGPT", brand: "openai", href: `https://chatgpt.com/?q=${AI_QUESTION}` },
  { name: "Claude", brand: "claude", href: `https://claude.ai/new?q=${AI_QUESTION}` },
]

function AskAssistants() {
  return (
    <div className="flex items-center gap-3">
      <span>Ask an AI about Gostman</span>
      {ASSISTANTS.map((assistant) => (
        <a
          key={assistant.name}
          href={assistant.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Ask ${assistant.name} about Gostman`}
          title={assistant.name}
          className={`rounded-sm ${MUTED_LINK}`}
        >
          <BrandIcon brand={assistant.brand} className="h-4 w-4" />
        </a>
      ))}
    </div>
  )
}

const LAUNCH_BADGES = [
  { href: EASYLAUNCH_URL, src: EASYLAUNCH_BADGE_DARK_URL, alt: "Featured on EasyLaunch", width: 188, height: 56 },
  { href: NICKLAUNCHES_URL, src: NICKLAUNCHES_BADGE_DARK_URL, alt: "Gostman on Nick Launches", width: 244, height: 56 },
  { href: FAZIER_URL, src: FAZIER_BADGE_DARK_URL, alt: "Fazier badge", width: 237, height: 56 },
  { href: CAPYLAUNCH_URL, src: CAPYLAUNCH_BADGE_DARK_URL, alt: "Featured on CapyLaunch", width: 200, height: 48 },
  { href: ALTERNATIVETO_URL, src: ALTERNATIVETO_BADGE_URL, alt: "Gostman | AlternativeTo", width: 284, height: 54 },
  { href: USEFULSHELF_URL, src: USEFULSHELF_BADGE_URL, alt: "Featured on UsefulShelf", width: 248, height: 66, rel: "nofollow noopener" },
]

function LaunchBadge({ badge }) {
  return (
    <a href={badge.href} target="_blank" rel={badge.rel ?? "noopener"} className="inline-block">
      <img src={badge.src} alt={badge.alt} width={badge.width} height={badge.height} loading="lazy" className="h-8 w-auto max-w-full" />
    </a>
  )
}

function FooterColumn({ column }) {
  return (
    <nav aria-label={column.title}>
      <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{column.title}</h2>
      <ul className="mt-3 space-y-2">
        {column.links.map((link) => (
          <li key={link.href}>
            <FooterLink link={link} />
          </li>
        ))}
      </ul>
    </nav>
  )
}

const CREDIT_LINK = `underline underline-offset-2 ${HOVER_TEXT}`

function IconCredit() {
  return (
    <p>
      Icons: <a href={SOLAR_ICONS_URL} target="_blank" rel="noopener noreferrer" className={CREDIT_LINK}>Solar Icon Set</a> by 480 Design, <a href={CC_BY_URL} target="_blank" rel="noopener noreferrer" className={CREDIT_LINK}>CC BY 4.0</a>
    </p>
  )
}

export function SiteFooter() {
  return (
    <footer className="render-when-visible border-t border-border/40 bg-muted/10 px-6 py-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <Brand tagline="API client for REST, GraphQL, gRPC and WebSocket" />
          <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">Free and open source. No account, and your collections stay on your machine.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {LAUNCH_BADGES.map((badge) => (
            <LaunchBadge key={badge.href} badge={badge} />
          ))}
        </div>
      </div>
      <div className="mx-auto mt-8 grid max-w-6xl grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
        {FOOTER_COLUMNS.map((column) => (
          <FooterColumn key={column.title} column={column} />
        ))}
      </div>
      <div className="mx-auto mt-8 flex max-w-6xl flex-col gap-4 border-t border-border/40 pt-5 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <AskAssistants />
          <a href={SPONSOR_URL} target="_blank" rel="noopener noreferrer" aria-label="Sponsor" title="Sponsor" className={`rounded-sm ${HOVER_TEXT}`}>
            <Heart className="h-4 w-4" />
          </a>
        </div>
        <IconCredit />
      </div>
    </footer>
  )
}
