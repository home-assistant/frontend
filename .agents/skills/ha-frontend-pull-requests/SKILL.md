---
name: ha-frontend-pull-requests
description: Home Assistant frontend pull request guidance, from deciding whether a change goes straight to a pull request (bug fixes, docs fixes, small technical changes such as hooks for custom developers, and changes that follow a published standard) or is worth a conversation or custom UI first (a feature request or community discussion, a UX or architecture discussion, a task that is ready, the Marketplace), to the title, body, screenshots, checklist and what happens after it is opened. Use before starting a change that adds or changes something users see or custom developers build on, and when opening or updating a pull request.
---

# HA Frontend Pull Requests

Use this skill before building a change that adds or changes something users see or custom developers build on, and when you open or update a pull request. `ha-frontend-review` covers reviewing one.

The [PR template](../../../.github/PULL_REQUEST_TEMPLATE.md) and the repository's workflows come first. This skill follows them and never rewrites the template. The [contributors site](https://contributors.home-assistant.io/frontend/development/pull-requests/) explains the rest: read the linked page for each step instead of relying on a summary here. When a contributors page disagrees with the template or a workflow, follow the template or the workflow. The template's "established pattern in a new place" only means no UX discussion is needed. It's still worth showing that the change is wanted ([Before You Write Code](#before-you-write-code)).

## Before You Write Code

The routes help a pull request arrive ready to review: wanted, scoped and in line with the agreed design. Pick the ones that fit the change, combining them when more than one applies, then say which and why. [Where your idea goes](https://contributors.home-assistant.io/start/pull-requests/#where-your-idea-goes) on the contributors site explains each route. The routes below are advice for outside contributors. Maintainers: see [Two Tracks](#two-tracks).

- **Pull request:** a bug fix or a docs fix. A change that brings the interface in line with a published standard counts too, as long as it doesn't break an established pattern: [WCAG 2.2](https://www.w3.org/TR/WCAG22/) (such as [Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)), [WAI-ARIA 1.2](https://www.w3.org/TR/wai-aria-1.2/) with the [Authoring Practices Guide](https://www.w3.org/WAI/ARIA/apg/) for widget behaviour, or the [HTML Living Standard](https://html.spec.whatwg.org/) for how browsers behave. [WCAG 2.2 AA is this project's bar](https://contributors.home-assistant.io/design/foundations/accessibility/). Cite the clause or criterion in the pull request: that is its conversation.
- **Show it's wanted:** for any other change, apart from a small technical change ([The Easier Path](#the-easier-path)), advise the author to link a conversation that shows people want it, such as a feature request (below) or a thread in one of the community channels [Where we talk](https://contributors.home-assistant.io/start/where-we-talk/#by-area) lists. If there isn't one, tell them the change is likely to be questioned or closed, point them to where to start one, and carry on.
- **UX discussion:** a new option, control, view or interaction, a new shared component, or an architectural frontend change that is conceived as something visual. Propose it in [ux-design discussions](https://github.com/OpenHomeFoundation/ux-design/discussions) first, in the category [How we design](https://contributors.home-assistant.io/design/how-we-design/#ux-design-discussions) describes. A shared component goes in the Design system category, as `ha-frontend-ux-readiness` describes. Something that works as built but is confusing is a [usability issue](https://github.com/OpenHomeFoundation/ux-design/blob/main/.github/DISCUSSION_TEMPLATE/usability-issues.yml), which goes there too.
- **Feature request:** an idea with no builder, or demand nobody has shown yet. Use [home-assistant discussions](https://github.com/orgs/home-assistant/discussions), not frontend issues ([Where we talk](https://contributors.home-assistant.io/start/where-we-talk/#feature-requests)).
- **Custom UI first:** for something new that custom UI can do, advise building it outside the frontend first. Cards, badges, card features, dashboard, view and section strategies, view layouts and panels can all be built that way ([What you can build](https://contributors.home-assistant.io/frontend/custom-ui/#what-you-can-build) links each one's page). Share it through the Marketplace ([Publish a dashboard card or plugin](https://contributors.home-assistant.io/marketplace/guides/dashboard/)), as the project recommends for a new card ([Share it](https://contributors.home-assistant.io/frontend/custom-ui/#share-it)). A panel has no Marketplace type, so it's shared as a file or inside a custom integration ([Share a panel](https://contributors.home-assistant.io/frontend/custom-ui/panel/#share-a-panel)). Once people use it, reach out to the maintainers, such as in #frontend on Discord, to see whether it should ship built in ([Bring it to the frontend](https://contributors.home-assistant.io/marketplace/guides/dashboard/#bring-it-to-the-frontend)), or propose it in a feature request (above). Something a UX discussion or a task has already designed, planned or built follows the UX discussion or planned work route instead, and so does a change to the frontend itself, such as a more-info view or a state card ([Extend the frontend](https://contributors.home-assistant.io/frontend/extending/)).
- **Architecture discussion:** a change to how Home Assistant is built, such as a new type of entity or a big change to an existing one, a new rule for integrations, a change in what the project supports, or a new concept other parts will build on. A frontend change that needs one counts too. These need the architecture meeting's approval before the work goes in ([Architecture decisions](https://contributors.home-assistant.io/architecture/decisions/)). Open a discussion in [architecture discussions](https://github.com/home-assistant/architecture/discussions) first: every proposal starts there. Logic that belongs in Core, such as a value other cards, automations and assistants could use, goes in Core rather than being rebuilt in the frontend ([home-assistant/frontend#57013](https://github.com/home-assistant/frontend/pull/57013#issuecomment-7799024378)).
- **Check planned work first:** planned work is written as epics and tasks. A task is an issue of type Task in the repository where the work happens, and a sub-issue of its epic ([From idea to release](https://contributors.home-assistant.io/roadmap/how-it-works/#tasks)). Before building, read the task and its epic:
  - **Ready:** there's no approval marker, so judge it from the conversation on the task and its epic, and ask on the task if it's unclear. The [Epics progress board](https://github.com/orgs/home-assistant/projects/45) is the place to see where planned work stands. Other boards change over time, so look up the ones the task or epic links to rather than relying on a list.
  - **Not ready yet:** tell the author straight away when the epic has a stage the task hasn't got to yet (see the stages in [home-assistant/epics#149](https://github.com/home-assistant/epics/issues/149)), or when the work is planned a month or more out. Tasks and epics have no milestones and rarely any dates, so read that from the epic's phases and stages. Advise waiting until it's ready.
  - **Who's on it:** a task with no assignee is open to anyone. Before starting, check for evidence that someone is already on it: a linked branch or pull request, or a comment from someone with a record of contributions to the project. A passing "I'll look at this" is weak evidence, and it goes stale: from maintainers as well as contributors, it counts for about a week. After that, ask on the task before starting. Say on the task that you're starting, so nobody does the work twice.
  - **Redesigns:** these are planned work too. If anything written down says the area is going to be redesigned, by the UX team, the product team or a frontend maintainer, in a past pull request, a discussion, an epic, a task or an issue, wait, or ask on that item or in a community channel whether the change is still wanted. Search the [ux-design discussions](https://github.com/OpenHomeFoundation/ux-design/discussions) and the epics for the area, and comment there instead of opening a competing pull request. Discussions get closed or moved, so check that the one you find is still current.

A linked task or epic shows the work is wanted, not that the design is settled. `ha-frontend-ux-readiness` decides that.

### The Easier Path

Sometimes the easier path is better: a small, technical change that makes the bigger feature possible later, such as a URL query parameter, an event or hook custom developers can use, or a strategy hook. These often go in on code review alone, with no UX or architecture discussion, and the bigger debate can happen later in the pull request, an issue, a feature request or a community channel. For example, query parameters for Marketplace searches merged in three days ([home-assistant/frontend#54787](https://github.com/home-assistant/frontend/pull/54787)), while a direct Marketplace link from the add integration dialog was left for a product decision ([home-assistant/frontend#56788](https://github.com/home-assistant/frontend/pull/56788#issuecomment-7701594142)).

Small hooks for custom developers that follow an existing pattern and change nothing users see usually merge within days, from outside contributors too ([home-assistant/frontend#55935](https://github.com/home-assistant/frontend/pull/55935), [home-assistant/frontend#28399](https://github.com/home-assistant/frontend/pull/28399)). Maintainers often pick the shape, such as an event instead of a method ([home-assistant/frontend#26613](https://github.com/home-assistant/frontend/pull/26613#issuecomment-3206111134)). A hook that adds something users see, opens an extension point into UI being redesigned ([home-assistant/frontend#54435](https://github.com/home-assistant/frontend/pull/54435#issuecomment-5892625491)), or makes the frontend wait on ([home-assistant/frontend#54087](https://github.com/home-assistant/frontend/pull/54087#issuecomment-5606238824)) or give way to custom code ([home-assistant/frontend#55752](https://github.com/home-assistant/frontend/pull/55752#issuecomment-6738423713)) is judged like any other feature.

Before an idea is ready for an architecture discussion, because its shape isn't settled yet, a feature request or a thread in a community channel works ([Where we talk](https://contributors.home-assistant.io/start/where-we-talk/#by-area)). Discord is the quickest place to ask "is this a good idea?", but chat scrolls away, so link or sum it up somewhere findable, such as a feature request ([Discord](https://contributors.home-assistant.io/start/where-we-talk/#discord)). What matters is a written record that people want it. If it gets traction, someone close to the project can gather the details.

Make the idea appeal to others, not only the person asking. A small, specific ask that custom UI or a Marketplace integration can't do on its own, such as an event an app can trigger on, is a fair thing to ask for directly.

### Where The Line Sits

The template draws the line: an established pattern in a new place needs no UX discussion. These examples from real pull requests only show where that line sits. They say nothing about whether the change is wanted, so it's still worth showing that, as [Before You Write Code](#before-you-write-code) advises.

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

A UX discussion has no approved marker: the [ux-design workflow](https://contributors.home-assistant.io/design/how-we-design/#from-idea-to-implementation) ends in a decision, so read the discussion and judge it. Use the same signals every time, so the same thread gets the same answer. Explicit approval is stronger evidence than inference, and a label change alone proves nothing ([UI/UX Evidence](../ha-frontend-review/SKILL.md#uiux-evidence)). A board column is context, never approval to build: agreement still comes from the discussion or the pull request, by the signals below.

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

While it's partly agreed or not agreed, advise holding off on the pull request. A [proof of concept](#proofs-of-concept) can help the discussion along instead. On a pull request, when the direction isn't settled, a reviewer adds the **Needs UX** label and asks the design team for input ([Changes that need design input](https://contributors.home-assistant.io/frontend/development/review-and-release/#changes-that-need-design-input)).

### Proofs Of Concept

A proof of concept helps a discussion along. It isn't a go-ahead for a pull request.

- **A branch:** share a branch others can pull in, with screenshots, a clear explanation of how it works in practice, and a preview such as the [demo](https://demo.home-assistant.io/) where one can be built. A fork can't always build one.
- **A Marketplace contribution:** a custom card, badge, strategy or integration that people can install and use. For anything custom UI can do, point the author there ([Custom UI first](#before-you-write-code)). A custom card can show a live preview on any web page ([Show a live demo of your card](https://contributors.home-assistant.io/frontend/custom-ui/demo/)).

## Two Tracks

Maintainers decide what goes in ([Who decides](https://contributors.home-assistant.io/design/how-we-design/#who-decides)), so the routes apply differently depending on who opens the pull request.

**Maintainers and Home Assistant org members:**

- Their acceptance is what counts.
- A "works now" improvement can merge while a redesign is months away. When a change isn't fundamental, UX sign-off can come later. Maintainers know their area best, and other maintainers' peer review can agree that a change is good for now, as happened with the States tool, where the frontend team made the call ([home-assistant/frontend#56753](https://github.com/home-assistant/frontend/pull/56753)). That can also unlock other UI work before the full designs: on the open pull request for the tool's resizable columns, a UX designer asked to keep them usable outside the tool, for a concept not yet published, and they merged two days later ([home-assistant/frontend#56903](https://github.com/home-assistant/frontend/pull/56903#issuecomment-7769917976)). Some maintainers are designers too. **Needs UX** asks designers to look, and doesn't block merge ([ha-frontend-ux-readiness](../ha-frontend-ux-readiness/SKILL.md#early-exit)).
- An architectural change still needs the architecture meeting's approval before it goes in ([Architecture decisions](https://contributors.home-assistant.io/architecture/decisions/)).
- Share a proof of concept as [Proofs Of Concept](#proofs-of-concept) describes. Stacked pull requests are fine ([AGENTS.md](../../../AGENTS.md#project-skills)). The contributors pages' advice against dependent pull requests is for outside contributors.

**Outside contributors:**

- For anything beyond a bug fix, a docs fix, a small technical change ([The Easier Path](#the-easier-path)) or a change that follows a published standard, advise linking a conversation that shows the change is wanted, as [Before You Write Code](#before-you-write-code) says. Without one, it is likely to be questioned or closed. Add a UX or architecture discussion where the change needs one, and check the task is ready when the area is planned work. This matters for three reasons: the impact on users ([the user comes first](https://contributors.home-assistant.io/start/principles/#the-user-comes-first)), the debt a new option leaves, and who maintains it afterwards ([Being a good neighbor](https://contributors.home-assistant.io/start/pull-requests/#being-a-good-neighbor)).
- Opening a pull request doesn't decide that a change goes in: the maintainers do ([Who decides](https://contributors.home-assistant.io/design/how-we-design/#who-decides)).
- Try ideas as a [proof of concept](#proofs-of-concept) rather than an early pull request ([Open it when it's ready](https://contributors.home-assistant.io/frontend/development/pull-requests/#open-it-when-its-ready-for-review)).
- Avoid dependent pull requests ([Being a good neighbor](https://contributors.home-assistant.io/start/pull-requests/#being-a-good-neighbor)). GitHub stacks need every branch in one repository, so a fork can't hold one anyway.

When you can't tell which track the author is on, use the stricter one.

## Before You Open It

Follow [Pull requests and reviews](https://contributors.home-assistant.io/start/pull-requests/#before-you-open-it) and [Open a pull request](https://contributors.home-assistant.io/frontend/development/pull-requests/). In short:

- Fresh branch off the latest `dev`, one logical change, open it only when it is ready for review, and no more than five open pull requests.
- Run the checks the change needs, as `ha-frontend-testing` describes.
- Edit only `src/translations/en.json` ([Guidelines](https://contributors.home-assistant.io/frontend/development/guidelines/#commits-and-dependencies)).
- Read the `.record.md` of a component you change, and follow `ha-frontend-component-records`.

## The Body

The most common problems are a wall of text that never says what the change is or does, no screenshots, and a feature request sent as a pull request with no discussion. Lead with these:

1. Say what changes and why in a few sentences.
2. Show it, with screenshots or a short video.
3. Link what led to the change, such as the conversation that shows it's wanted, or the discussion or task behind it. For a change that follows a published standard, link the standard and the evidence.

A pull request should show the change off, not just explain it. GitHub's Markdown helps ([Working with advanced formatting](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting)): a [Mermaid diagram](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams#creating-mermaid-diagrams) for a high-level view of what changed, [alerts](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax#alerts), tables, screenshots and short videos. Stay grounded: show it honestly, including what it doesn't do. Keep the description short and in the author's own words ("If you use AI tools, don't let them write long descriptions for you"), and let the diagram or capture do the showing. "A few sentences are enough", with before and after screenshots or a short video for anything visible ([Fill in the template](https://contributors.home-assistant.io/frontend/development/pull-requests/#fill-in-the-template)). Put detail the reader doesn't need at first glance, such as long logs or extra screenshots, in a collapsed `<details>` section ([Organizing information with collapsed sections](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/organizing-information-with-collapsed-sections)).

Before you write the body, check [Before You Write Code](#before-you-write-code) again. If a conversation or evidence led to the change, link it, such as the exact comment in a long issue that the change acts on, or a review comment after a merge that this follows up. A small change that just helps people needs no conversation behind it. When the change helps with an issue but doesn't resolve it, put it on the template's "This PR is related to issue or discussion" line rather than using "Fixes" or "Closes": some issues never close because they've become a decision. A closing keyword closes the issue on merge ([Linking a pull request to an issue](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue#linking-a-pull-request-to-an-issue-using-a-keyword)), while a plain mention only links it ([Autolinked references](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/autolinked-references-and-urls#issues-and-pull-requests)).

A maintainer's track is looser ([Two Tracks](#two-tracks)). When an outside contributor's change goes beyond a bug fix, a docs fix, a small technical change ([The Easier Path](#the-easier-path)) or a published standard and nothing shows it's wanted, tell the author it's likely to be questioned or closed. The same goes when a new option or a feature beyond an established pattern has no UX discussion (the template asks for one), or planned work isn't ready. Say what's missing and where to start it, carry on drafting, and leave the choice to the author. For an architectural change with no approved architecture discussion, tell the author it can't go in until the architecture meeting approves it.

Use the [template](../../../.github/PULL_REQUEST_TEMPLATE.md) intact, and fill it as [Fill in the template](https://contributors.home-assistant.io/frontend/development/pull-requests/#fill-in-the-template) says. Where the skill adds to it:

- **Title:** sentence case, with no `feat:` or `fix:` prefix, and it says what changes for users. Titles go into the release notes ([Write a short title](https://contributors.home-assistant.io/frontend/development/pull-requests/#write-a-short-title), [release-drafter](../../../.github/release-drafter.yml)).
- **Screenshots:** take the captures as `ha-frontend-browser-checks` describes, and add them before review. They earn their place on anything users see, wording changes included. A quick typo fix can go without, but add one when it's easy to take. Only ask the author to take them when you can't take them yourself. The author adds them when they open the pull request: with push access to the repository they can upload them with `gh pr create --attach` ([Attaching files with GitHub CLI](https://docs.github.com/en/github-cli/github-cli/attaching-files-with-github-cli)), and otherwise they drag them in.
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

Finish with one short closing note, unless the user wants the hand-over another way. Begin it with "Here's the title and body. Before you open it, fill in what it asks of you:", then list the boxes only the author can tick, each with the page to read, so they read the real docs themselves:

- **Understanding the code and reviewing generated code:** the [AI policy](https://contributors.home-assistant.io/start/ai-policy/#what-the-pull-request-templates-ask).
- **The perfect PR recommendations:** [Start: pull requests](https://contributors.home-assistant.io/start/pull-requests/#before-you-open-it).
- **The rest of the template:** the [PR template](../../../.github/PULL_REQUEST_TEMPLATE.md).

If this is one of the author's first pull requests to home-assistant/frontend, or it's been a while since their last one, add a short first-timer list to the same note, since policies change. Judge it from how many they have opened and when (`gh search prs --repo home-assistant/frontend --author @me --sort created`): none or only a few, or a long gap since the last, means add it. The list:

- Read the [AI policy](https://contributors.home-assistant.io/start/ai-policy/).
- Sign the CLA when the bot asks for it on the pull request ([Signing it](https://contributors.home-assistant.io/start/licensing/#signing-it)).
- Read [Start: pull requests](https://contributors.home-assistant.io/start/pull-requests/).

The bot only asks for the CLA when a signature is missing, so there's nothing to check first. Only the author signs it: the bot links to a form that needs their own GitHub sign-in, legal name and agreement. No agent fills it in or signs it, in a browser or any other way.

## After You Open It

Follow [Pull requests and reviews](https://contributors.home-assistant.io/start/pull-requests/#after-you-open-it) and [Handle the Copilot review](https://contributors.home-assistant.io/frontend/development/pull-requests/#handle-the-copilot-review). In short:

- Answer every Copilot comment: the author writes the replies.
- When a maintainer requests changes, the bot makes the pull request a draft. Press **Ready for review** once it is updated ([draft-on-changes-requested rule](https://github.com/OpenHomeFoundation/bots/blob/main/src/github/rules/draft-on-changes-requested.ts)).
- Don't ping maintainers.
- The bot's dashboard on the pull request shows the CLA, merge conflicts, Belongs together and `wait for backend` ([frontend bot manifest](https://github.com/OpenHomeFoundation/bots/blob/main/src/github/manifests/home-assistant-frontend/index.ts)). How the author follows up and fixes what comes in is up to them and their own tools, so say what the dashboard shows and leave the follow-up to them.

[pr-56026]: https://github.com/home-assistant/frontend/pull/56026
[pr-56970]: https://github.com/home-assistant/frontend/pull/56970
[pr-54968]: https://github.com/home-assistant/frontend/pull/54968
[pr-56252]: https://github.com/home-assistant/frontend/pull/56252
[pr-57137]: https://github.com/home-assistant/frontend/pull/57137
[ux-116]: https://github.com/OpenHomeFoundation/ux-design/discussions/116
