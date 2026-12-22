---
name: ha-frontend-pull-requests
description: A short version of the contributor docs on Home Assistant frontend pull requests, from where to take an idea before building it to the title, body, checklist and follow-up. Use before starting a change that adds or changes something users see or custom UI builds on, and when opening or updating a pull request.
---

# HA Frontend Pull Requests

This is a short version of the contributor docs, so it works without web access. The docs linked in each section are complete and kept current: read them when you can, and follow them where this differs. The [PR template](../../../.github/PULL_REQUEST_TEMPLATE.md) and the repository's workflows come first over both. `ha-frontend-review` covers reviewing.

## Where the Idea Goes

Complete, current docs: [Where your idea goes](https://contributors.home-assistant.io/frontend/development/where-your-idea-goes/)

Tell the author which [kind of change](https://contributors.home-assistant.io/frontend/development/where-your-idea-goes/#kinds-of-change) it is, and where that starts. This is advice, so say what's missing, then carry on: the choice is the author's. Members of the Home Assistant organization on GitHub decide for their own area, so don't warn them.

- **Bug fix, standards fix, or an existing pattern in a new place:** straight to a pull request. For a standard (WCAG 2.2 AA, WAI-ARIA 1.2 and its Authoring Practices Guide, the HTML Living Standard), cite the criterion or clause. A fix that breaks an established pattern needs a design discussion instead.
- **Small technical change:** a URL query parameter, a theme variable, or a hook for custom UI (an event or function that custom code can use) often goes in on code review alone. It can also be a first step when a bigger feature is stuck. It's a new feature after all when it adds something people see, opens up an area being redesigned, makes the frontend wait for custom code, or lets custom code replace a built-in component.
- **New feature:** anything else people can see or use, like an option, a card, a screen or a way to interact, however little code it takes. When a change also does something else, such as fixing a bug, suggest a pull request for each.
  - See if it's already planned: read the task and its [epic](https://github.com/home-assistant/epics/issues). Nothing marks a task as approved, so judge from the conversation whether the epic has reached the stage the task belongs to, and whether a redesign is coming. Nobody has to claim a task, so don't suggest a comment to do so.
  - If custom UI can do it, publish it as custom UI first, unless it has an approved design or a task. That also works for an author who wants a built-in card or badge to work very differently: they publish their own version and maintain it. The frontend's own `ha-*` components can change in any release, so it's safer not to depend on them.
  - Settle what to build before the pull request, in a [feature request](https://github.com/home-assistant/feature-requests/discussions) that shows people want it, and in the [UX design discussions](https://github.com/OpenHomeFoundation/ux-design/discussions), where an early idea is enough to start. The same goes for a change to a shared component. It's settled when there's a decision, or a designer or frontend maintainer agrees and no big questions are open. A quiet discussion isn't a yes.
- **Backend change:** most go straight to a pull request in their own repository, like Core or the Supervisor, linked from the frontend one. A value that other cards, automations or assistants could use belongs in Core. A change that affects how everyone builds on Home Assistant, such as a new type of entity, needs the architecture meeting's approval first, through the [architecture discussions](https://github.com/home-assistant/architecture/discussions).

The examples in the docs are only a few. Search the recently merged and closed pull requests for the same part of the interface, and go by the newest.

## Before Opening

Complete, current docs: [Before you open it](https://contributors.home-assistant.io/start/pull-requests/#before-you-open-it), [Open it when it's ready for review](https://contributors.home-assistant.io/frontend/development/pull-requests/#open-it-when-its-ready-for-review)

- One change, on a new branch from the latest `dev`, with the checks from `ha-frontend-testing` passing.
- Open it when it's ready for review and, for a new feature, agreed. It isn't the place to try something out or to debate what to build. To show an idea working, share a [proof of concept](https://contributors.home-assistant.io/frontend/development/where-your-idea-goes/#show-it-with-a-proof-of-concept) in the discussion: a branch on a fork with screenshots, or custom UI in the Marketplace.
- No more than five open pull requests, and none that depend on another unmerged one. A change that needs a backend pull request links it, and is merged after it.

## Title and Body

Complete, current docs: [Write a short title](https://contributors.home-assistant.io/frontend/development/pull-requests/#write-a-short-title), [Fill in the template](https://contributors.home-assistant.io/frontend/development/pull-requests/#fill-in-the-template)

Keep the whole template, and only remove a section where it says so. A check fails the pull request otherwise.

- **Title:** a few words in sentence case that say what changes, with no `feat:` or `fix:` prefix. It ends up in the release notes.
- **Breaking change:** for users, say what breaks, how to fix it and why. Remove the section if nothing does.
- **Proposed change:** what changes and why, in a few sentences the author can put in their own words. Say what it doesn't do. Show it where you can, with a diagram, table, screenshot or video, and put long detail in `<details>`.
- **Screenshots:** before and after, or a short video, for anything visible. Take them as `ha-frontend-browser-checks` describes.
- **Type of change:** exactly one box. If it needs two, split the pull request. An existing pattern in a new place is a new feature here, and so is a small technical change.
- **Additional information:** link what led to the change, and its docs and backend pull requests. Use "fixes" only when it resolves the issue, and the "related to" line when it doesn't.
- **UX review requested:** add this section only when `ha-frontend-ux-readiness` asks for it.

## The Author's Part

Complete, current docs: [AI policy](https://contributors.home-assistant.io/start/ai-policy/), or [AI_POLICY.md](../../../AI_POLICY.md) in this repository

Never open a pull request, post a comment or answer a maintainer for the author. Hand over the title and body, and say what is left for them.

- Tick a checklist box only with evidence, and say what it was: the checks you ran and a look in the browser, the diff read for commented-out code, the linked docs pull request, the settled design discussion.
- Leave these to the author: understanding the code, reviewing generated code, and the perfect PR recommendations.
- For a first pull request, or the first in a long time, point them to the AI policy and [Pull requests and reviews](https://contributors.home-assistant.io/start/pull-requests/). Only they can sign the CLA, when the bot asks.

## After Opening

Complete, current docs: [After you open it](https://contributors.home-assistant.io/start/pull-requests/#after-you-open-it), [Handle the Copilot review](https://contributors.home-assistant.io/frontend/development/pull-requests/#handle-the-copilot-review)

- Fix the checks that fail because of the change, as a draft until they pass.
- Every Copilot comment gets a fix, or a reply from the author that says why not.
- When a maintainer requests changes, the bot makes it a draft. The author selects **Ready for review** once everything is handled.
