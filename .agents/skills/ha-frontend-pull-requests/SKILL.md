---
name: ha-frontend-pull-requests
description: A short version of the contributor docs on Home Assistant frontend pull requests, from where to take an idea before building it to the title, body, checklist and follow-up. Use before starting a change that adds or changes something users see or custom UI builds on, and when opening or updating a pull request.
---

# HA Frontend Pull Requests

This is a short version of the contributor docs, so it works without web access. Each section links its page: read that too when you can, for the details and examples. The [PR template](../../../.github/PULL_REQUEST_TEMPLATE.md) and the repository's workflows come first where anything here differs. `ha-frontend-review` covers reviewing.

## Where the Idea Goes

Docs: [Where your idea goes](https://contributors.home-assistant.io/frontend/development/where-your-idea-goes/)

Tell the author which of these fit, and why. More than one can. They are advice, so say what's missing and where to start it, then carry on: the choice is the author's. Members of the Home Assistant organization on GitHub decide for their own area, so don't warn them.

- **Straight to a pull request:** bug fixes, docs improvements, and fixes that follow a published standard (WCAG 2.2 AA, WAI-ARIA 1.2 and its Authoring Practices Guide, the HTML Living Standard). Cite the criterion or clause. A fix that breaks an established pattern needs a design discussion instead.
- **Check planned work:** read the task and its [epic](https://github.com/home-assistant/epics/issues). Nothing marks a task as approved, so judge from the conversation whether its stage is reached, whether someone is on it (a passing claim is good for about a week), and whether a redesign is coming.
- **Custom UI first:** a new card, card feature, badge, strategy, view layout or panel often works best published as custom UI first, unless UX already designed and approved it or there's a task for it.
- **Design discussion:** a new option, feature or interaction, or a change to a shared component, starts in the [UX design discussions](https://github.com/OpenHomeFoundation/ux-design/discussions). An established pattern in a new place doesn't need one. It's settled when there's a decision, or a designer or frontend maintainer agrees and no big questions are open. A quiet discussion isn't a yes.
- **Core:** a value that other cards, automations or assistants could use belongs in Core. A change that affects how everyone builds on Home Assistant, such as a new type of entity or login session, needs the architecture meeting's approval before it goes in, through the [architecture discussions](https://github.com/home-assistant/architecture/discussions).
- **The easier path:** a small technical change, such as a URL query parameter or an event or hook for custom UI, often goes in on code review alone. It can also be a first step when a bigger feature is stuck. It's judged like any other feature when it adds something users see, opens up an area being redesigned, makes the frontend wait for custom code, or lets custom code replace a built-in component.
- **Show it's wanted:** for any interface change beyond a bug fix, a standards fix or the easier path, link a [feature request](https://github.com/home-assistant/feature-requests/discussions) or community conversation that shows people want it. Without one it's likely to be questioned.

## Before Opening

Docs: [Pull requests and reviews](https://contributors.home-assistant.io/start/pull-requests/#before-you-open-it), [Open it when it's ready for review](https://contributors.home-assistant.io/frontend/development/pull-requests/#open-it-when-its-ready-for-review)

- One change, on a new branch from the latest `dev`, with the checks from `ha-frontend-testing` passing.
- Open it when it's ready for review, not to try something out. A proof of concept goes in a branch on a fork, or in the Marketplace as custom UI.
- No more than five open pull requests, and none that depend on another unmerged one. A change that needs a Core pull request links it, and is merged after it.

## Title and Body

Docs: [Write a short title](https://contributors.home-assistant.io/frontend/development/pull-requests/#write-a-short-title), [Fill in the template](https://contributors.home-assistant.io/frontend/development/pull-requests/#fill-in-the-template)

Keep the whole template, and only remove a section where it says so. A check fails the pull request otherwise.

- **Title:** a few words in sentence case that say what changes, with no `feat:` or `fix:` prefix. It ends up in the release notes.
- **Breaking change:** for users, say what breaks, how to fix it and why. Remove the section if nothing does.
- **Proposed change:** what changes and why, in a few sentences the author can put in their own words. Say what it doesn't do. Show it where you can, with a diagram, table or capture, and put long detail in `<details>`.
- **Screenshots:** before and after, or a short video, for anything visible. Take them as `ha-frontend-browser-checks` describes.
- **Type of change:** exactly one box. If it needs two, split the pull request.
- **Additional information:** link what led to the change, and its docs and Core pull requests, which link back. Use "fixes" only when it resolves the issue, and the "related to" line when it doesn't.
- **UX review requested:** add this section only when `ha-frontend-ux-readiness` asks for it.

## The Author's Part

Docs: [AI policy](https://contributors.home-assistant.io/start/ai-policy/), or [AI_POLICY.md](../../../AI_POLICY.md) in this repository

Never open a pull request, post a comment or answer a maintainer for the author. Hand over the title and body, and say what is left for them.

- Tick a checklist box only with evidence, and say what it was: the checks you ran and a look in the browser, the diff read for commented-out code, the linked docs pull request, the settled design discussion.
- Leave these to the author: understanding the code, reviewing generated code, and the perfect PR recommendations.
- For a first pull request, or the first in a long time, point them to the AI policy and [Pull requests and reviews](https://contributors.home-assistant.io/start/pull-requests/). Only they can sign the CLA, when the bot asks.

## After Opening

Docs: [After you open it](https://contributors.home-assistant.io/start/pull-requests/#after-you-open-it), [Handle the Copilot review](https://contributors.home-assistant.io/frontend/development/pull-requests/#handle-the-copilot-review)

- Fix the checks that fail because of the change, as a draft until they pass.
- Every Copilot comment gets a fix, or a reply from the author that says why not.
- When a maintainer requests changes, the bot makes it a draft. The author selects **Ready for review** once everything is handled.
- Don't ping maintainers for a review. A pull request goes stale after 60 days without activity, and closes 7 days later.
