const NEW_LIMIT = 2
const TRUSTED_LIMIT = 4
const TRUSTED_AFTER = 3
const REMIND_AFTER_DAYS = 7
const FREE_AFTER_DAYS = 3
const OPEN_LABEL = "help wanted"
const SHARED_LABEL = "shared"
const CHECK_HEADING = "how i checked it"
const BOT_LOGIN = "github-actions"
const REMINDER_MARK = "<!-- claim-reminder -->"
const DAY_MS = 24 * 60 * 60 * 1000
const MAINTAINERS = ["OWNER", "MEMBER", "COLLABORATOR"]
const GUIDE = "CONTRIBUTING.md#taking-an-issue"

const ISSUE_FIELDS = `
  number
  labels(first: 30) { nodes { name } }
  assignees(first: 20) { nodes { login } }
  closedByPullRequestsReferences(first: 10, includeClosedPrs: false) { nodes { number author { login } } }
  timelineItems(last: 100, itemTypes: [ASSIGNED_EVENT, ISSUE_COMMENT, CROSS_REFERENCED_EVENT]) {
    nodes {
      __typename
      ... on AssignedEvent { createdAt assignee { ... on User { login } } }
      ... on IssueComment { createdAt body author { login } }
      ... on CrossReferencedEvent { source { ... on PullRequest { state author { login } } } }
    }
  }`

const same = (a, b) => (a ?? "").toLowerCase() === (b ?? "").toLowerCase()
const numbers = (issues) => issues.map((issue) => `#${issue.number}`).join(", ")
const hasLabel = (issue, name) => issue.labels.nodes.some((label) => label.name === name)
const holds = (issue, login) => issue.assignees.nodes.some((user) => same(user.login, login))

function hasOwnPull(issue, login) {
  if (issue.closedByPullRequestsReferences.nodes.some((pull) => same(pull.author?.login, login))) return true
  return hasLabel(issue, SHARED_LABEL) && issue.timelineItems.nodes.some((item) =>
    item.__typename === "CrossReferencedEvent" && item.source?.state === "OPEN" && same(item.source.author?.login, login))
}

function client(github, context) {
  const { owner, repo } = context.repo
  const guide = `https://github.com/${owner}/${repo}/blob/HEAD/${GUIDE}`

  return {
    owner,
    guide,
    say: (number, body) => github.rest.issues.createComment({ owner, repo, issue_number: number, body }),
    react: (content) => github.rest.reactions.createForIssueComment({ owner, repo, comment_id: context.payload.comment.id, content }),
    assign: async (number, login) => {
      const { data } = await github.rest.issues.addAssignees({ owner, repo, issue_number: number, assignees: [login] })
      return data.assignees.some((user) => same(user.login, login))
    },
    release: (number, logins) => github.rest.issues.removeAssignees({ owner, repo, issue_number: number, assignees: logins }),
    issue: async (number) => {
      const data = await github.graphql(
        `query($owner: String!, $repo: String!, $number: Int!) {
          repository(owner: $owner, name: $repo) { issue(number: $number) { ${ISSUE_FIELDS} } }
        }`,
        { owner, repo, number },
      )
      return data.repository.issue
    },
    held: async (login) => {
      const data = await github.graphql(
        `query($owner: String!, $repo: String!, $login: String!) {
          repository(owner: $owner, name: $repo) {
            issues(first: 50, states: OPEN, filterBy: { assignee: $login }) { nodes { ${ISSUE_FIELDS} } }
          }
        }`,
        { owner, repo, login },
      )
      return data.repository.issues.nodes
    },
    claimed: async () => {
      const issues = []
      let cursor = null
      do {
        const data = await github.graphql(
          `query($owner: String!, $repo: String!, $label: String!, $cursor: String) {
            repository(owner: $owner, name: $repo) {
              issues(first: 25, after: $cursor, states: OPEN, labels: [$label], filterBy: { assignee: "*" }) {
                pageInfo { hasNextPage endCursor }
                nodes { ${ISSUE_FIELDS} }
              }
            }
          }`,
          { owner, repo, label: OPEN_LABEL, cursor },
        )
        const page = data.repository.issues
        issues.push(...page.nodes)
        cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null
      } while (cursor)
      return issues
    },
    mergedPulls: async (login) => {
      const data = await github.graphql(
        `query($search: String!) { search(query: $search, type: ISSUE) { issueCount } }`,
        { search: `repo:${owner}/${repo} is:pr is:merged author:${login}` },
      )
      return data.search.issueCount
    },
  }
}

async function standing(api, login, number) {
  const merged = await api.mergedPulls(login)
  const limit = merged >= TRUSTED_AFTER ? TRUSTED_LIMIT : NEW_LIMIT
  const waiting = (await api.held(login)).filter((issue) => issue.number !== number && !hasOwnPull(issue, login))
  return { merged, limit, waiting, isFull: waiting.length >= limit }
}

const assignedText = (login, number, isShared) =>
  `@${login} this one is yours. ` +
  (isShared
    ? `Put \`Part of #${number}\` in the pull request, so the issue stays open for the other parts. `
    : `Put \`Closes #${number}\` in the pull request. `) +
  `If you change your mind, comment \`/drop\`.`

async function take(api, issue, login, plan) {
  const isShared = hasLabel(issue, SHARED_LABEL)
  if (holds(issue, login)) return api.react("+1")
  if (!hasLabel(issue, OPEN_LABEL)) {
    return api.say(issue.number, `@${login} this issue is not up for grabs. The ones labelled \`${OPEN_LABEL}\` are.`)
  }
  if (!isShared && issue.assignees.nodes.length > 0) {
    return api.say(issue.number, `@${login} someone is already on this one. It becomes free again if they go quiet, see [the guide](${api.guide}).`)
  }
  const rival = issue.closedByPullRequestsReferences.nodes.find((pull) => !same(pull.author?.login, login))
  if (!isShared && rival) {
    return api.say(issue.number, `@${login} #${rival.number} already works on this one, so please pick another.`)
  }
  const { merged, limit, waiting, isFull } = await standing(api, login, issue.number)
  if (isFull) {
    return api.say(
      issue.number,
      `@${login} you already have ${numbers(waiting)}, and the limit is ${limit} at a time. Open a pull request for one of them, or comment \`/drop\` there, and you can take the next.`,
    )
  }
  if (merged === 0) {
    if (!plan) {
      return api.say(issue.number, `@${login} thanks! Please comment \`/take\` again with a sentence or two on how you would do it, for example \`/take I would change X in file Y\`.`)
    }
    await api.react("eyes")
    return api.say(issue.number, `@${login} thanks, a maintainer will read your plan and assign you. This step is only for your first contribution here.`)
  }
  if (await api.assign(issue.number, login)) return api.say(issue.number, assignedText(login, issue.number, isShared))
  throw new Error(`GitHub did not assign ${login} to #${issue.number}`)
}

async function assign(api, issue, sender, isMaintainer, target) {
  if (!isMaintainer) {
    return api.say(issue.number, `@${sender} only a maintainer can use \`/assign\`. To ask for this issue, comment \`/take\` and how you would do it.`)
  }
  const login = target.match(/^@?([a-z\d](?:[a-z\d-]{0,38}))$/i)?.[1]
  if (!login) return api.say(issue.number, "Use `/assign @name`.")
  const isShared = hasLabel(issue, SHARED_LABEL)
  if (holds(issue, login)) return api.react("+1")
  const { limit, waiting, isFull } = await standing(api, login, issue.number)
  if (isFull) {
    return api.say(issue.number, `${login} already has ${numbers(waiting)}, and the limit is ${limit}. To go over it, set the assignee by hand.`)
  }
  if (!(await api.assign(issue.number, login))) {
    return api.say(issue.number, `GitHub did not accept ${login} as an assignee. They have to comment on this issue first.`)
  }
  const others = issue.assignees.nodes.map((user) => user.login)
  if (!isShared && others.length > 0) await api.release(issue.number, others)
  return api.say(issue.number, assignedText(login, issue.number, isShared))
}

async function comment({ github, context }) {
  const { comment: posted, issue } = context.payload
  const command = posted.body.trim().match(/^\/(take|drop|assign)(?:\s+([\s\S]*))?$/i)
  if (!command || posted.user.type === "Bot") return
  const api = client(github, context)
  const login = posted.user.login
  const rest = (command[2] ?? "").trim()
  const found = await api.issue(issue.number)
  switch (command[1].toLowerCase()) {
    case "take":
      return take(api, found, login, rest)
    case "assign":
      return assign(api, found, login, MAINTAINERS.includes(posted.author_association), rest.split(/\s/)[0])
    case "drop":
      if (!holds(found, login)) return
      await api.release(issue.number, [login])
      return api.react("+1")
  }
}

function quietSince(issue, login) {
  const times = issue.timelineItems.nodes
    .filter((item) =>
      item.__typename === "AssignedEvent" ? same(item.assignee?.login, login)
      : item.__typename === "IssueComment" && same(item.author?.login, login))
    .map((item) => Date.parse(item.createdAt))
  return times.length > 0 ? Math.max(...times) : null
}

function remindedAt(issue, login, since) {
  const reminder = issue.timelineItems.nodes.findLast((item) =>
    item.__typename === "IssueComment" && item.author?.login === BOT_LOGIN &&
    item.body.includes(REMINDER_MARK) && item.body.includes(`@${login} `) && Date.parse(item.createdAt) > since)
  return reminder ? Date.parse(reminder.createdAt) : null
}

async function sweep({ github, context, core, dryRun = false, now = Date.now() }) {
  const api = client(github, context)
  for (const issue of await api.claimed()) {
    for (const { login } of issue.assignees.nodes) {
      const since = quietSince(issue, login)
      if (same(login, api.owner) || since === null || hasOwnPull(issue, login)) continue
      const reminded = remindedAt(issue, login, since)
      if (reminded !== null && now - reminded >= FREE_AFTER_DAYS * DAY_MS) {
        core.info(`#${issue.number}: free, ${login} went quiet`)
        if (dryRun) continue
        await api.release(issue.number, [login])
        await api.say(issue.number, `This one is free again, since it has been quiet for a while. @${login} no hard feelings, a pull request is still welcome if nobody else has taken it.`)
      } else if (reminded === null && now - since >= REMIND_AFTER_DAYS * DAY_MS) {
        core.info(`#${issue.number}: remind ${login}`)
        if (dryRun) continue
        await api.say(issue.number, `${REMINDER_MARK}\n@${login} are you still on this? A short reply or a draft pull request keeps it yours. Otherwise it becomes free for others in ${FREE_AFTER_DAYS} days.`)
      }
    }
  }
}

function section(body, heading) {
  const text = body.replace(/<!--[\s\S]*?-->/g, "")
  const part = text.split(/^#+[ \t]+/m).slice(1).find((block) => block.toLowerCase().startsWith(heading))
  return part ? part.slice(part.indexOf("\n") + 1 || part.length).trim() : ""
}

async function check({ github, context, core }) {
  const { owner, repo } = context.repo
  const event = context.payload.pull_request
  const data = await github.graphql(
    `query($owner: String!, $repo: String!, $number: Int!) {
      repository(owner: $owner, name: $repo) {
        pullRequest(number: $number) { body closingIssuesReferences(first: 20) { nodes { number } } }
      }
    }`,
    { owner, repo, number: event.number },
  )
  const pull = data.repository.pullRequest
  const api = client(github, context)
  const linked = new Set(pull.closingIssuesReferences.nodes.map((issue) => issue.number))
  for (const match of pull.body.matchAll(/\bpart of #(\d+)/gi)) linked.add(Number(match[1]))

  const problems = []
  if (linked.size === 0) {
    problems.push("Link the issue this solves with `Closes #123` (or `Part of #123` for one language of a shared issue). If there is no issue yet, please open one first.")
  }
  for (const number of linked) {
    const issue = await api.issue(number).catch((error) => {
      if (error.errors?.some((detail) => detail.type === "NOT_FOUND")) return null
      throw error
    })
    if (!issue) {
      problems.push(`#${number} is not an issue in this repository. Please check the number.`)
      continue
    }
    const isTaken = issue.assignees.nodes.length > 0 && !holds(issue, event.user.login)
    if (isTaken && !hasLabel(issue, SHARED_LABEL)) problems.push(`#${number} is assigned to someone else. Please ask there before you go on.`)
  }
  if (!section(pull.body, CHECK_HEADING)) {
    problems.push('Fill in "How I checked it": what you ran and what you saw. Reviews start there.')
  }
  if (problems.length > 0) core.setFailed(problems.join("\n"))
}

module.exports = { comment, sweep, check }
