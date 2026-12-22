---
name: ha-frontend-pull-requests
description: A short version of the contributor docs on Home Assistant frontend pull requests, from the kind of change and where to take it before building it, to the title, body, checklist and follow-up. Use before starting a change that adds or changes something users see or custom UI builds on, before a refactor, and when opening or updating a pull request.
---

# HA Frontend Pull Requests

This is a short version of the contributor docs, so it works without web access. The docs linked in each section are complete and kept current: read them when you can, and follow them where this differs. [`AGENTS.md`](../../../AGENTS.md), the [PR template](../../../.github/PULL_REQUEST_TEMPLATE.md) and the repository's workflows come first over both. `ha-frontend-review` covers reviewing.

## Plan the Change

Complete, current docs: [Plan your change](https://contributors.home-assistant.io/frontend/development/plan-your-change/)

This section only says where each kind of change goes. The page explains why, and covers the cases in between.

Look around first, whatever the size, because other parts may depend on what you change: search issues, discussions and the recently merged and closed pull requests for the same part of the interface, and go by the newest.

Tell the author which [kind of change](https://contributors.home-assistant.io/frontend/development/plan-your-change/#kinds-of-change) it is, and where that starts. This is advice, so say what's missing, then carry on: the choice is the author's. When they aren't sure, suggest that they [ask early](https://contributors.home-assistant.io/start/where-we-talk/). Members of the Home Assistant organization on GitHub decide for their own area, so don't warn them.

- **Bug fix, standards fix, maintenance, or an existing pattern in a new place:** a pull request. For a standards fix, cite the criterion or clause. A fix that breaks an established pattern goes to a UX design discussion instead.
- **Small technical change**, such as a URL query parameter, a theme variable or a hook for custom UI: a pull request. It's a new feature after all when it adds something people see, opens up an area being redesigned, makes the frontend wait for custom code, or lets custom code replace a built-in component.
- **New feature or changed behavior that custom UI can do:** custom UI first, unless it has an approved design or a [task that's ready](https://contributors.home-assistant.io/frontend/development/plan-your-change/#is-it-already-planned).
- **Any other new feature or changed behavior**, such as an option on a built-in card, or a change to a settings page or a more-info view: a [feature request](https://github.com/home-assistant/feature-requests/discussions) to show people want it, and a [UX design discussion](https://github.com/OpenHomeFoundation/ux-design/discussions) to settle the design, before the pull request. A quiet discussion isn't a yes.
- **New shared component that people can see, or a change to how one looks or behaves:** a UX design discussion, unless it's a bug fix.
- **Backend change:** the same place as its frontend part. A new attribute, state or device class, or a change to anything else everyone builds on, also needs an approved [architecture discussion](https://github.com/home-assistant/architecture/discussions).

When more than one fits, suggest a pull request for each.

## Before Opening

Complete, current docs: [Before you open it](https://contributors.home-assistant.io/start/pull-requests/#before-you-open-it), [Open it when it's ready for review](https://contributors.home-assistant.io/frontend/development/pull-requests/#open-it-when-its-ready-for-review)

- One change, on a new branch from the latest `dev`, with the checks from `ha-frontend-testing` passing.
- Open it when it's ready for review and, for a new feature or changed behavior, agreed. It isn't the place to try something out or to debate what to build. To show an idea working, share a [proof of concept](https://contributors.home-assistant.io/frontend/development/plan-your-change/#show-it-with-a-proof-of-concept) in the discussion: a branch on a fork with screenshots, or custom UI in the Marketplace.
- No more than five open pull requests.

## Title and Body

Complete, current docs: [Write a short title](https://contributors.home-assistant.io/frontend/development/pull-requests/#write-a-short-title), [Fill in the template](https://contributors.home-assistant.io/frontend/development/pull-requests/#fill-in-the-template), [Show what you mean](https://contributors.home-assistant.io/start/show-what-you-mean/)

Keep the whole template, and only remove a section where it says so. A check fails the pull request otherwise.

- **Title:** a few words in sentence case that say what changes, with no `feat:` or `fix:` prefix. It ends up in the release notes.
- **Breaking change:** for users, say what breaks, how to fix it and why. Remove the section if nothing does.
- **Proposed change:** what changes and why, in a few sentences the author can put in their own words. Say what it doesn't do. Start with plain Markdown, add a table or diagram where it's clearer, and put long detail in `<details>`.
- **Screenshots:** before and after, or a short video, for anything visible. Take them as `ha-frontend-browser-checks` describes. When people have to try it or choose between options, suggest a demo or page too. The author has to host it, because GitHub doesn't show HTML as a page. Keep private data out of all of it.
- **Type of change:** exactly one box. If it needs two, split the pull request. The names match the kinds of change above, with a standards fix under **Bug fix**, and a backend change under the box that fits its frontend part. Refactors, tests, dependencies and tooling are **Maintenance**, and a revert takes the box of the change it undoes. A change that breaks something has no box of its own, only the section above.
- **Additional information:** link what led to the change, and its docs and backend pull requests. Use "fixes" only when it resolves the issue, and the "related to" line when it doesn't.
- **UX review requested:** add this section only when `ha-frontend-ux-readiness` asks for it.

## The Author's Part

Complete, current docs: [AI policy](https://contributors.home-assistant.io/start/ai-policy/), or [AI_POLICY.md](../../../AI_POLICY.md) in this repository

Never open a pull request or post a comment unless the author has reviewed it and asked you to. Never write the answer to a maintainer's question for the author. Improving the grammar or clarity of their own answer is fine.

Show them the title and body first, and say what is left for them.

- Tick a checklist box only with evidence, and say what it was: the checks you ran and a look in the browser, the diff read for commented-out code, the linked docs pull request, the settled design discussion.
- Leave these to the author: understanding the code, reviewing generated code, and the perfect PR recommendations.
- For a first pull request, or the first in a long time, point them to the AI policy and [Pull requests and reviews](https://contributors.home-assistant.io/start/pull-requests/). Only they can sign the CLA, when the bot asks.

## After Opening

Complete, current docs: [After you open it](https://contributors.home-assistant.io/start/pull-requests/#after-you-open-it), [Handle the Copilot review](https://contributors.home-assistant.io/frontend/development/pull-requests/#handle-the-copilot-review)

- Fix the checks that fail because of the change, as a draft until they pass.
- Every Copilot comment gets a fix, or a reply from the author that says why not.
- When a maintainer requests changes, the bot makes it a draft. The author selects **Ready for review** once everything is handled.
