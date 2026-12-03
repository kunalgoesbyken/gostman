import { Questions, Section } from "../GuidePage"
import { PageShell } from "../landing/PageShell"
import { scriptJson } from "../../guides/structuredData"
import { TOOL_DATA_ID, TOOL_ROOT_ID } from "../../apiTools/toolIds"

function RelatedTools({ related }) {
  if (!related?.length) return null
  return (
    <section className="mt-14">
      <h2 className="text-2xl font-semibold tracking-tight">More free API tools</h2>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2">
        {related.map((tool) => (
          <li key={tool.path}>
            <a href={`/${tool.path}`} className="landing-frame block h-full p-4 transition-colors hover:bg-muted/40">
              <span className="font-medium text-foreground">{tool.heading}</span>
              <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{tool.blurb}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function ToolPage({ page, island, data, related }) {
  return (
    <PageShell>
      <main className="relative mx-auto max-w-6xl px-6 pb-20 pt-28 sm:pt-32">
        <p className="landing-eyebrow">
          <a href="/tools" className="hover:text-foreground">Free API tools</a>
        </p>
        <h1 className="mt-3 text-3xl md:text-4xl font-semibold tracking-tight leading-[1.1] [text-wrap:balance]">{page.heading}</h1>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-muted-foreground">{page.intro}</p>
        <div id={TOOL_ROOT_ID} className="mt-8" dangerouslySetInnerHTML={{ __html: island }} />
        <script id={TOOL_DATA_ID} type="application/json" dangerouslySetInnerHTML={{ __html: scriptJson(data) }} />
        <div className="mx-auto max-w-3xl">
          {page.sections.map((block) => (
            <Section key={block.heading} block={block} />
          ))}
          {page.faq ? <Questions faq={page.faq} /> : null}
          <RelatedTools related={related} />
        </div>
      </main>
    </PageShell>
  )
}
