import { PageShell } from "../landing/PageShell"
import { PageActions } from "../landing/PageActions"

function ToolGroup({ group }) {
  return (
    <section className="mt-12">
      <h2 className="text-2xl font-semibold tracking-tight">{group.title}</h2>
      <p className="mt-2 leading-relaxed text-muted-foreground">{group.blurb}</p>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {group.tools.map((tool) => (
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

export function ToolsIndex({ page, groups }) {
  return (
    <PageShell>
      <main className="relative mx-auto max-w-6xl px-6 pb-20 pt-28 sm:pt-36">
        <h1 className="text-4xl md:text-5xl font-semibold tracking-tight leading-[1.1] [text-wrap:balance]">{page.heading}</h1>
        <p className="mt-6 max-w-3xl text-lg leading-relaxed text-muted-foreground">{page.intro}</p>
        {groups.map((group) => (
          <ToolGroup key={group.title} group={group} />
        ))}
        <section className="mt-16 max-w-3xl">
          <h2 className="text-2xl font-semibold tracking-tight">Send the request, not just the code</h2>
          <p className="mt-4 leading-relaxed text-muted-foreground">Every tool here has an Open in Gostman button. It opens the result as a saved request in the Gostman web app, where you can send it, add checks and keep it in a collection. Gostman is a free, open source API client with no account.</p>
          <PageActions className="mt-6" />
        </section>
      </main>
    </PageShell>
  )
}
