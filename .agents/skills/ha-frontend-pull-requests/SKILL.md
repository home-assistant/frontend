---
name: ha-frontend-pull-requests
description: A short version of the contributor docs on Home Assistant frontend pull requests, from what makes a good change and where to take it before building it, to the title, body, checklist and follow-up. Use before starting a change that adds or changes something users see or custom UI builds on, before a refactor, and when opening or updating a pull request.
---

# HA Frontend Pull Requests

This is a short version of the contributor docs, so it works without web access. The docs linked in each section are complete and kept current: read them when you can, and follow them where this differs. The [PR template](../../../.github/PULL_REQUEST_TEMPLATE.md) and the repository's workflows come first over both. `ha-frontend-review` covers reviewing.

## Plan the Change

Complete, current docs: [Plan your change](https://contributors.home-assistant.io/frontend/development/plan-your-change/)

Look around first, whatever the size, because other parts may depend on what you change: search issues, discussions and the recently merged and closed pull requests for the same part of the interface, and go by the newest. The examples in the docs are only a few.

A good change does one thing, follows a pattern the code already has, and says what it's for or prepares, and when nothing changes on screen. Sharing one helper, mixin, controller or context in place of copies is welcome once a second place or the next change needs it. Use it somewhere in the same pull request, and keep it small.

Tell the author which [kind of change](https://contributors.home-assistant.io/frontend/development/plan-your-change/#kinds-of-change) it is, and where that starts. This is advice, so say what's missing, then carry on: the choice is the author's. When they aren't sure, suggest that they [ask early](https://contributors.home-assistant.io/start/where-we-talk/). Members of the Home Assistant organization on GitHub decide for their own area, so don't warn them.

- **Bug fix, standards fix, maintenance, or an existing pattern in a new place:** straight to a pull request. Maintenance is a refactor, test, dependency or tooling change that changes nothing for users. Only English text is fixed here: other languages are translated in Lokalise. For a standard (WCAG 2.2 AA, WAI-ARIA 1.2 and its Authoring Practices Guide, the HTML Living Standard), cite the criterion or clause. A fix that breaks an established pattern needs a design discussion instead.
- **Small technical change:** a URL query parameter, a theme variable, or a hook for custom UI (an event or function that custom code can use) often goes in on code review alone. It can also be a first step when a bigger feature is stuck. It's a new feature after all when it adds something people see, opens up an area being redesigned, makes the frontend wait for custom code, or lets custom code replace a built-in component.
- **New feature:** anything else people can see or use, like an option, a card, a screen or a way to interact, however little code it takes. When a change also does something else, such as fixing a bug, suggest a pull request for each.
  - See if it's already planned: read the task and its [epic](https://github.com/home-assistant/epics/issues). Nothing marks a task as approved, so judge from the conversation whether its stage of the epic is reached, and whether a redesign is coming. A task assigned to someone is theirs. Any other task is open to all, even with an open pull request, so don't suggest a comment to claim it.
  - If custom UI can do it, publish it as custom UI first, unless it has an approved design or a task. An option on a built-in card, or a change to a settings page or a more-info view, can't be custom UI. An author who wants a built-in card or badge to work very differently can publish their own version and maintain it. The frontend's own `ha-*` components can change in any release, so it's safer not to depend on them.
  - Settle what to build before the pull request, in a [feature request](https://github.com/home-assistant/feature-requests/discussions) that shows people want it, and in the [UX design discussions](https://github.com/OpenHomeFoundation/ux-design/discussions), where an early idea is enough to start. The same goes for a new shared component people can see, or a change to one. It's settled when there's a decision, or a designer or frontend maintainer agrees and no big questions are open. A quiet discussion isn't a yes.
- **Backend change:** starts where its frontend part starts, in one conversation about both. Once people agree, open both pull requests together and link them. The backend one is merged first. A backend bug fix goes straight to its own repository, and a bigger Supervisor change starts in an issue there. A value that other cards, automations or assistants could use belongs in Core. A new attribute, state or device class, or a change to anything else everyone builds on, needs an [architecture discussion](https://github.com/home-assistant/architecture/discussions) that is approved, not only open, before the pull request.

## Before Opening

Complete, current docs: [Before you open it](https://contributors.home-assistant.io/start/pull-requests/#before-you-open-it), [Open it when it's ready for review](https://contributors.home-assistant.io/frontend/development/pull-requests/#open-it-when-its-ready-for-review)

- One change, on a new branch from the latest `dev`, with the checks from `ha-frontend-testing` passing.
- Open it when it's ready for review and, for a new feature, agreed. It isn't the place to try something out or to debate what to build. To show an idea working, share a [proof of concept](https://contributors.home-assistant.io/frontend/development/plan-your-change/#show-it-with-a-proof-of-concept) in the discussion: a branch on a fork with screenshots, or custom UI in the Marketplace.
- No more than five open pull requests, and none that depend on another unmerged one in this repository.

## Title and Body

Complete, current docs: [Write a short title](https://contributors.home-assistant.io/frontend/development/pull-requests/#write-a-short-title), [Fill in the template](https://contributors.home-assistant.io/frontend/development/pull-requests/#fill-in-the-template), [Show what you mean](https://contributors.home-assistant.io/start/show-what-you-mean/)

Keep the whole template, and only remove a section where it says so. A check fails the pull request otherwise.

- **Title:** a few words in sentence case that say what changes, with no `feat:` or `fix:` prefix. It ends up in the release notes.
- **Breaking change:** for users, say what breaks, how to fix it and why. Remove the section if nothing does.
- **Proposed change:** what changes and why, in a few sentences the author can put in their own words. Say what it doesn't do. Start with plain Markdown, add a table or diagram where it's clearer, and put long detail in `<details>`.
- **Screenshots:** before and after, or a short video, for anything visible. Take them as `ha-frontend-browser-checks` describes. When people have to try it or choose between options, suggest a demo or page too. The author has to host it, because GitHub doesn't show HTML as a page. Keep private data out of all of it.
- **Type of change:** exactly one box. If it needs two, split the pull request. An existing pattern in a new place is a new feature here, and so is a small technical change. Maintenance is code quality, or a dependency upgrade.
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
