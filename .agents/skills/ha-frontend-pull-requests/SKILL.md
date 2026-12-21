---
name: ha-frontend-pull-requests
description: Home Assistant frontend pull request guidance, from deciding whether a change goes straight to a pull request (bug fixes, docs fixes and changes that follow a published standard) or needs a conversation first (a feature request or community discussion, a UX or architecture discussion, a task that is ready), to the title, body, screenshots, checklist and what happens after it is opened. Use before starting a change that adds or changes something users see, and when opening or updating a pull request.
---

# HA Frontend Pull Requests

Use this skill before building a change that adds or changes something users see, and when you open or update a pull request. `ha-frontend-review` covers reviewing one.

The [PR template](../../../.github/PULL_REQUEST_TEMPLATE.md) is the rule, and so are the repository's workflows. This skill follows them and never rewrites the template. The [contributors site](https://contributors.home-assistant.io/frontend/development/pull-requests/) explains the rest: read the linked page for each step instead of relying on a summary here. When a contributors page disagrees with the template or a workflow, follow the template or the workflow. One exception: the template's "established pattern in a new place" only means no UX discussion is needed. It doesn't replace the conversation that shows a change is wanted, which this skill advises ([Before You Write Code](#before-you-write-code)).

## Before You Write Code

The routes help a pull request arrive ready to review: wanted, scoped and in line with the agreed design. Pick the ones that fit the change, combining them when more than one applies, then say which and why. Outside contributors follow the routes below as written. Maintainers: see [Two Tracks](#two-tracks).

- **Pull request:** a bug fix or a docs fix. A change that brings the interface in line with a published standard counts too, as long as it doesn't break an established pattern: [WCAG 2.2](https://www.w3.org/TR/WCAG22/) (such as [Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)), [WAI-ARIA 1.2](https://www.w3.org/TR/wai-aria-1.2/) with the [Authoring Practices Guide](https://www.w3.org/WAI/ARIA/apg/) for widget behaviour, or the [HTML Living Standard](https://html.spec.whatwg.org/) for how browsers behave. [WCAG 2.2 AA is this project's bar](https://contributors.home-assistant.io/design/foundations/accessibility/). Cite the clause or criterion in the pull request: that is its conversation. Any other change should have a conversation behind it first, as the next routes say.
- **Show it's wanted (advice):** for anything else, recommend linking a conversation that shows people want the change. A feature request (below) is one way, and so is a conversation in one of the community channels [Where we talk](https://contributors.home-assistant.io/start/where-we-talk/#by-area) lists. This isn't a written rule yet, so advise and don't refuse. If there isn't one, tell the author plainly that the change is likely to be questioned or closed, and point them to where to start one. The template's "established pattern in a new place" only skips the UX discussion, not this advice.
- **UX discussion:** a new option, control, view or interaction, a new shared component, or an architectural frontend change that is conceived as something visual. Propose it in [ux-design discussions](https://github.com/OpenHomeFoundation/ux-design/discussions) first, in the category [How we design](https://contributors.home-assistant.io/design/how-we-design/#ux-design-discussions) describes. A shared component goes in the Design system category, as `ha-frontend-ux-readiness` describes. Something that works as built but is confusing is a [usability issue](https://github.com/OpenHomeFoundation/ux-design/blob/main/.github/DISCUSSION_TEMPLATE/usability-issues.yml), which goes there too.
- **Feature request:** an idea with no builder, or demand nobody has shown yet. Use [home-assistant discussions](https://github.com/orgs/home-assistant/discussions), not frontend issues ([Where we talk](https://contributors.home-assistant.io/start/where-we-talk/#feature-requests)). A brand-new dashboard card starts as a custom card ([Custom UI](https://contributors.home-assistant.io/frontend/custom-ui/#share-it)).
- **Architecture discussion:** required, not optional, for a change to Core behaviour, a new entity type or data model, auth, a backend schema, or anything else architectural, including a frontend change that needs one. Open it in [architecture discussions](https://github.com/home-assistant/architecture/discussions) when you will build it, and don't build, or open a pull request, until it is approved ([Architecture decisions](https://contributors.home-assistant.io/architecture/decisions/#when-something-is-an-architecture-question)). Don't rebuild Core logic in the frontend.
- **Check planned work first:** planned work is written as epics and tasks. A task is an issue of type Task in the repository where the work happens, and a sub-issue of its epic ([From idea to release](https://contributors.home-assistant.io/roadmap/how-it-works/#tasks)). There is no formal approval marker, so judge readiness from the conversation on the task and its epic, and ask on the task if it's unclear. Read the task's status where a project shows one: boards use their own values, such as Todo, In Progress and Shaping on the [Epics progress board](https://github.com/orgs/home-assistant/projects/45) and the [Automation & Intelligence board](https://github.com/orgs/home-assistant/projects/34), and most open frontend tasks sit in no project. Tell the author straight away that it isn't ready when the epic has a stage gate the task hasn't passed (see the stages in [home-assistant/epics#149](https://github.com/home-assistant/epics/issues/149)), or when the work is planned a month or more out; tasks and epics have no milestones and rarely any dates, so read that from the epic's phases and stages. Then don't make the change until it is ready. Assignment matters: an unassigned task is open for anyone, including outside contributors, who say on the task first so nobody does the work twice. An assigned task belongs to someone, and maintainers often move faster on those. Redesigns are planned work too, such as navigation ([OpenHomeFoundation/ux-design#69](https://github.com/OpenHomeFoundation/ux-design/discussions/69)), notifications ([OpenHomeFoundation/ux-design#79](https://github.com/OpenHomeFoundation/ux-design/discussions/79)) or card editors ([OpenHomeFoundation/roadmap#113](https://github.com/OpenHomeFoundation/roadmap/issues/113)): follow that discussion. Before building in an area, check both public boards: the [roadmap](https://github.com/orgs/OpenHomeFoundation/projects/8), including items in Draft, which its default views hide, and [UX design activities](https://github.com/orgs/OpenHomeFoundation/projects/7). If the area is there, comment on the linked roadmap item, ux-design discussion or task instead of opening a competing pull request.

Don't open issues in [OpenHomeFoundation/roadmap](https://github.com/OpenHomeFoundation/roadmap), [home-assistant/epics](https://github.com/home-assistant/epics) or [OpenHomeFoundation/ux-design](https://github.com/OpenHomeFoundation/ux-design/issues): staff create those, and the roadmap [auto-closes issues from non-members](https://github.com/OpenHomeFoundation/roadmap/blob/main/.github/workflows/restrict-issue-creation.yml). Ideas go to the discussions above.

A linked task or epic shows the work is wanted, not that the design is settled. `ha-frontend-ux-readiness` decides that.

### Where The Line Sits

The template's wording is the rule: an established pattern in a new place needs no UX discussion. These examples from real pull requests only show where that line sits. They say nothing about whether the change is wanted: outside contributors should still link the conversation [Before You Write Code](#before-you-write-code) recommends.

| The change                                                                                                      | Needs a UX discussion?                                                                                                                             |
| --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add "No …" filter options that work like the existing "No area" ([home-assistant/frontend#56026][pr-56026])     | No: the same pattern in a new place                                                                                                                |
| Use the shared overflow menu of the other data tables ([home-assistant/frontend#56970][pr-56970])               | No: reviewers asked for the pattern the other tables already use                                                                                   |
| Add search to a card ([home-assistant/frontend#54968][pr-54968])                                                | Yes: a new control on a card                                                                                                                       |
| Overlay a second kind of data on a chart ([home-assistant/frontend#56252][pr-56252])                            | Yes: how two kinds of data work together is a design question                                                                                      |
| Add a new measurement to area cards ([OpenHomeFoundation/ux-design#116][ux-116])                                | Yes: a new option on a card                                                                                                                        |
| Add an option for an edge case where existing controls already work ([home-assistant/frontend#57137][pr-57137]) | Yes, first: design favours the everyday user ([Who we design for](https://contributors.home-assistant.io/design/how-we-design/#who-we-design-for)) |

Take extra care with navigation, new entry points, new entity platforms and built-in dashboards. Each carries a learning cost for every user ([Design principles](https://contributors.home-assistant.io/design/principles/#sustainability)). When a change could be either, treat it as a new option and start the discussion.

### What Counts As Agreed

A UX discussion has no approved marker: the [ux-design workflow](https://contributors.home-assistant.io/design/how-we-design/#from-idea-to-implementation) ends in a decision, so read the discussion and judge it. Use the same signals every time, so the same thread gets the same answer. Explicit approval is stronger evidence than inference, and a label change alone proves nothing ([UI/UX Evidence](../ha-frontend-review/SKILL.md#uiux-evidence)). A board column (Considering, Approved, Now, Review and so on) is context, never approval to build: agreement still comes from the discussion or the pull request, by the signals below.

Signals for:

- A UX designer or frontend maintainer says they like or agree with the proposal. The more specific the sign-off, the stronger it is. A general "sounds good" is weak.
- A decision is written in the thread.
- A task or pull request was started from the discussion.

Signals against:

- An open question nobody has answered.
- Active debate that hasn't settled.
- A "not now" or a redirect to somewhere else.
- Silence from designers and maintainers. A quiet discussion means not a priority now, not a green light ([home-assistant/frontend#56585](https://github.com/home-assistant/frontend/pull/56585#issuecomment-7488124322)).

Report the signals you found for and against, with links, and how sure you are. Then give one verdict:

- **Agreed:** at least one signal for, none against.
- **Partly agreed:** at least one signal for and at least one against. Name both, and tell the author which questions are still open.
- **Not agreed:** no signal for.

Don't open the pull request on partly agreed or not agreed. On a pull request, UX sign-off is a UX designer commenting and removing the **Needs UX** label ([Changes that need design input](https://contributors.home-assistant.io/frontend/development/review-and-release/#changes-that-need-design-input)).

## Two Tracks

Frontend maintainers decide what goes into the frontend ([Who decides](https://contributors.home-assistant.io/design/how-we-design/#who-decides)), so the rules differ by who opens the pull request.

**Maintainers and Home Assistant org members:**

- Their acceptance is what counts.
- A "works now" improvement can merge while a redesign is months away. UX review can then come after merge, in beta or in production. **Needs UX** asks designers to look, and doesn't block merge ([ha-frontend-ux-readiness](../ha-frontend-ux-readiness/SKILL.md#early-exit)).
- A Core or other architectural change still needs an architecture decision first ([Architecture decisions](https://contributors.home-assistant.io/architecture/decisions/)): wait for approval.
- A draft pull request can show a prototype ("You may build the proposal so reviewers can see it" in [ha-frontend-component-records](../ha-frontend-component-records/SKILL.md#building-or-changing-a-component)), and stacked pull requests are fine ([AGENTS.md](../../../AGENTS.md#project-skills)). The contributors pages' rule against dependent pull requests is for outside contributors.

**Outside contributors:**

- For anything beyond a bug fix, a docs fix or a change that follows a published standard, recommend a linked conversation that shows the change is wanted, as [Before You Write Code](#before-you-write-code) says: without one, it is likely to be questioned or closed. An established pattern in a new place can skip the UX discussion, not that advice. Add a UX or architecture discussion where the change needs one, and a task that is ready when the area is planned work. Three reasons: the impact on users ([the user comes first](https://contributors.home-assistant.io/start/principles/#the-user-comes-first)), the debt a new option leaves, and who maintains it afterwards ([Being a good neighbor](https://contributors.home-assistant.io/start/pull-requests/#being-a-good-neighbor)).
- Opening a pull request doesn't decide that a change goes in: the maintainers do ([Who decides](https://contributors.home-assistant.io/design/how-we-design/#who-decides)).
- Try ideas on a fork branch and show screenshots or a recording in the discussion ([Open it when it's ready](https://contributors.home-assistant.io/frontend/development/pull-requests/#open-it-when-its-ready-for-review)).
- No dependent pull requests ([Being a good neighbor](https://contributors.home-assistant.io/start/pull-requests/#being-a-good-neighbor)). GitHub stacks need every branch in one repository, so a fork can't hold one anyway.

When you can't tell which track the author is on, use the stricter one.

## Before You Open It

Follow [Pull requests and reviews](https://contributors.home-assistant.io/start/pull-requests/#before-you-open-it) and [Open a pull request](https://contributors.home-assistant.io/frontend/development/pull-requests/). In short:

- Fresh branch off the latest `dev`, one logical change, open it only when it is ready for review, and no more than five open pull requests.
- Run the checks the change needs, as `ha-frontend-testing` describes.
- Edit only `src/translations/en.json` ([Guidelines](https://contributors.home-assistant.io/frontend/development/guidelines/#commits-and-dependencies)).
- Read the `.record.md` of a component you change, and follow `ha-frontend-component-records`.

## The Body

The commonest problems are a wall of text that never says what the change is or does, no screenshots, and a feature request sent as a pull request with no discussion. Lead with these:

1. Say what changes and why in a few sentences.
2. Show it, with screenshots or a short video.
3. Link the conversation that shows the change is wanted, and the discussion or task behind it, when the change goes beyond a bug fix or a docs fix. For a change that follows a published standard, link the standard and the evidence instead.

Before you write the body, check [Before You Write Code](#before-you-write-code) again. A bug fix or a docs fix needs no evidence, a change that follows a published standard needs only that standard and its evidence, and a maintainer's track is looser. For anything else from an outside contributor, look for a linked conversation that shows the change is wanted. If there isn't one, don't refuse: tell the author plainly that the change is likely to be questioned or closed, point them to where to start one, and carry on drafting. Stop before drafting only where a written rule isn't met: no architecture discussion for a Core or architectural change, no UX discussion for a new option or a feature beyond an established pattern (the template says so), or planned work that isn't ready. Say what is missing and point the author to the right place instead of drafting the pull request.

Use the [template](../../../.github/PULL_REQUEST_TEMPLATE.md) intact, and fill it as [Fill in the template](https://contributors.home-assistant.io/frontend/development/pull-requests/#fill-in-the-template) says. Where the skill adds to it:

- **Title:** sentence case, with no `feat:` or `fix:` prefix, and it says what changes for users. Titles go into the release notes ([Write a short title](https://contributors.home-assistant.io/frontend/development/pull-requests/#write-a-short-title), [release-drafter](../../../.github/release-drafter.yml)).
- **Screenshots:** take the captures as `ha-frontend-browser-checks` describes, and add them before review. Only ask the author to add them when you can't take them yourself.
- **Companion pull requests:** a docs pull request must link back with "This PR belongs together with", or the bot's Belongs together check fails ([belongs-together rule](https://github.com/OpenHomeFoundation/bots/blob/main/src/github/rules/belongs-together.ts)). A change that needs a Core pull request waits for it, and a maintainer adds the `wait for backend` label ([Changes that need the backend](https://contributors.home-assistant.io/frontend/development/review-and-release/#changes-that-need-the-backend)).
- **UX review requested:** add this section only for an `[open]` component record decision, exactly as `ha-frontend-ux-readiness` shows. Everything else uses the template's link and checkbox.

For non-members, [pull-request-standards](../../../.github/workflows/pull-request-standards.yaml) fails the check and adds `Needs Template` when the body doesn't meet [the check](../../../.github/scripts/check-pull-request-standards.mts) ([Before review](https://contributors.home-assistant.io/frontend/development/review-and-release/#before-review)).

## AI Policy And The Checklist

Read the [AI policy](../../../AI_POLICY.md) and its [contributors page](https://contributors.home-assistant.io/start/ai-policy/#issues-pull-requests-and-reviews). Your boundary: never open a pull request, post a comment or answer a maintainer for the author. Prepare the title and body, and hand them over.

The template says to put an `x` in the boxes that apply. Tick a Checklist box only when you have evidence for it, and tell the author what the evidence was:

- **The code change is tested and works locally:** tick it after you ran the checks from `ha-frontend-testing` and, for visible changes, looked at the change in a browser.
- **No commented out code:** tick it after you read the diff for it.
- **Documentation added or updated:** tick it when the docs pull request is linked under Additional information.
- **Proposed in UX design discussions:** tick it when the discussion is linked and counts as agreed under [What Counts As Agreed](#what-counts-as-agreed). Otherwise leave it, and say why.

Leave these for the author:

- **I understand the code I am submitting and can explain how it works.**
- **Any generated code has been carefully reviewed for correctness and compliance with project standards.**
- **I have followed the perfect PR recommendations**, unless you went through that page point by point.

The template also asks the author to review two other open pull requests. That is a courtesy, not a requirement for merge, so leave it off the author's list.

## Handing Over

Finish with one short closing note of plain statements: no questions, and no reminders repeated from earlier. Begin it with "Here's the title and body. Before you open it, fill in what it asks of you:", then list the boxes only the author can tick, each with the page to read, so they read the real docs themselves:

- **Understanding the code and reviewing generated code:** the [AI policy](https://contributors.home-assistant.io/start/ai-policy/#what-the-pull-request-templates-ask).
- **The perfect PR recommendations:** [Start: pull requests](https://contributors.home-assistant.io/start/pull-requests/#before-you-open-it).
- **The rest of the template:** the [PR template](../../../.github/PULL_REQUEST_TEMPLATE.md).

If this is the author's first pull request to home-assistant/frontend, add a short first-timer list to the same note. You can tell when `gh search prs --repo home-assistant/frontend --author @me --limit 1` returns nothing. The list:

- Read the [AI policy](https://contributors.home-assistant.io/start/ai-policy/).
- Sign the CLA: the bot asks for it on the pull request.
- Read [Start: pull requests](https://contributors.home-assistant.io/start/pull-requests/).

## After You Open It

Follow [Pull requests and reviews](https://contributors.home-assistant.io/start/pull-requests/#after-you-open-it) and [Handle the Copilot review](https://contributors.home-assistant.io/frontend/development/pull-requests/#handle-the-copilot-review). In short:

- Answer every Copilot comment: the author writes the replies.
- When a maintainer requests changes, the bot makes the pull request a draft. Press **Ready for review** once it is updated ([draft-on-changes-requested rule](https://github.com/OpenHomeFoundation/bots/blob/main/src/github/rules/draft-on-changes-requested.ts)).
- Don't ping maintainers.
- Watch the bot's dashboard on the pull request: CLA, merge conflicts, Belongs together and `wait for backend` ([frontend bot manifest](https://github.com/OpenHomeFoundation/bots/blob/main/src/github/manifests/home-assistant-frontend/index.ts)).
- [stale.yaml](../../../.github/workflows/stale.yaml) sets the stale timer: 60 days, then 7 more before it closes. Only the `no-stale` label is exempt, so **Needs UX** and `wait for backend` don't stop it.

[pr-56026]: https://github.com/home-assistant/frontend/pull/56026
[pr-56970]: https://github.com/home-assistant/frontend/pull/56970
[pr-54968]: https://github.com/home-assistant/frontend/pull/54968
[pr-56252]: https://github.com/home-assistant/frontend/pull/56252
[pr-57137]: https://github.com/home-assistant/frontend/pull/57137
[ux-116]: https://github.com/OpenHomeFoundation/ux-design/discussions/116
