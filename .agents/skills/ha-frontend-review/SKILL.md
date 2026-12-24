---
name: ha-frontend-review
description: Home Assistant frontend PR and review guidance, including implementation quality, existing review feedback, established design patterns, the authority of UI/UX evidence, screenshots for visible changes, and documentation needed in other repositories. Use when reviewing frontend changes, preparing a PR, checking recurring review issues, applying the PR template, or working out which docs a change needs.
---

# HA Frontend Review

Use this skill when reviewing Home Assistant frontend changes or preparing a pull request.

## Review Preparation

1. Establish the review scope from the diff and the behavior changed by it.
2. Before identifying findings, use the [project skill catalogue](../../../AGENTS.md#project-skills) to load every matching companion's `SKILL.md`. Follow applicable companion references in those skills as well; this review skill supplies the workflow, and companions supply the domain-specific criteria.
3. Apply all loaded guidance within that scope. Report only problems introduced or worsened by the changeset, anchored to changed lines. Read surrounding code to understand affected behavior, not to generate unrelated cleanup or migration requests.

## Findings

- Report a problem only when someone can run into it in normal use, and say which steps or data lead to it. Leave out a case that needs data nobody writes, data the backend never stores, or a sequence nobody does, such as acting within a few milliseconds. Security problems are the exception: report them even when only crafted data triggers them.
- Do not report as a bug a behaviour that the description, a code comment or a test shows is intended, or that matches what the code next to it already does. If the choice looks wrong, ask about it once, as a question.
- Report each problem once, on the first place it shows, and list the other places in the same comment. When the cause is in a shared component that the change only uses, report it once, not on every pull request that uses the component.
- Flag a finding as pre-existing when the issue already exists on the base branch and the change only touches, moves or sits next to that code. Confirm against the base branch before flagging.
- Sort each finding as critical, problem, suggestion or nit. Only critical findings and problems make the overall assessment "request changes". Suggestions, nits and pre-existing findings are listed as notes, and a review with nothing else recommends approval. The one exception is the question in [Something New Without a Conversation](#something-new-without-a-conversation), which makes it "Needs a closer look". Nothing else does: not a comment there, and not a change that waits for UX.
- Read the description before asking for something it could hold, such as screenshots, a documentation link or the reason for a choice. Do not ask for what is already there.
- When the [contributor docs](https://contributors.home-assistant.io/frontend/) explain what a finding is about, link the section, so the author can read the full version. The comment still says what is wrong and how to fix it. Only link a page or section that the skills link or that you have opened.
- Needing a person to try the change on screen is true of every visible change. It is not a finding and does not change the overall assessment. `ha-frontend-ux-readiness` decides when further UI/UX input is needed.

## Kind of Change

Check that the diff does what the title and description say, and which [kind of change](../ha-frontend-pull-requests/SKILL.md#plan-the-change) it is. Refactors, dependency updates, tests and build changes are **Maintenance**.

Say nothing when the description fits and the kind is clear. Otherwise, ask once in the review summary and link [Kinds of change](https://contributors.home-assistant.io/frontend/development/plan-your-change/#kinds-of-change). Ask when:

- The diff does something the description does not say.
- It is more than one kind, such as a bug fix that also adds an option. Suggest a pull request for each.
- It looks like a different kind than the description gives, such as an option for something that should just work.
- You cannot tell which kind it is.

It is a question for the author, not a finding, and does not change the overall assessment. Do not ask again once it is answered. Members of the Home Assistant organization decide for their own area, so only ask them about the first one.

The **Type of change** boxes in the template use the same names, so check the selected box too. A standards fix is a **Bug fix** there, and a refactor, dependency update, test or build change is **Maintenance**. An older pull request can still have the previous list, which is not a mismatch.

### Something New Without a Conversation

Go by what the diff does, not by the selected box. When it adds, changes or removes something people see or use, first search the code for a place where the interface already does this. The place counts when it is the same kind of element, such as a picker, a table, a card editor or a list in a dialog, and it shows or does the same thing in the same form, so that someone who knows that place expects it here. It does not count when it only uses the same component, shows the same information in another form, or does the same in another kind of element. Something that is only similar is not an existing pattern. If there is one, the change is an existing pattern in a new place, which [does not need a conversation](https://contributors.home-assistant.io/frontend/development/plan-your-change/#straight-to-a-pull-request): leave no comment. The code answers this, so never ask the author where the pattern is used, or point out that the description does not say it.

If there is no such place, look for the conversation that led to the change, because a new feature or changed behavior [starts with one](https://contributors.home-assistant.io/frontend/development/plan-your-change/#talk-about-it-first). Open what the description links and read it to the end, replies included. Then take the first of these that fits:

1. **Nothing is linked** that could be that conversation, such as only a backend or documentation pull request: leave a comment. This is never a question.
2. **You read what is linked, and it is settled:** leave no comment. There is a decision, or a designer or frontend maintainer agrees with the proposal and no big questions are left open, as [Start with a design discussion](https://contributors.home-assistant.io/frontend/development/plan-your-change/#start-with-a-design-discussion) says. An approved design, a task that is ready, or an earlier pull request where maintainers agreed to this change settles it too.
3. **You read it, and it is not settled:** leave a comment. Name the discussion and what is still undecided in it, and say that it has to be settled there, not in a new discussion. This is a comment, not a question, also when the description says it waits for UX. A quiet discussion is not a yes.
4. **A link does not open, or you read it and cannot tell how it ended:** ask a question. Say which link, and ask where it was agreed. Do not say that it was not agreed or not settled, and do not tell the author to start a conversation, also not in case it was not agreed.

Leave one inline comment or question, not both, on the first changed line that affects what people see or use. Say what looks new and what the author can do next, link [Kinds of change](https://contributors.home-assistant.io/frontend/development/plan-your-change/#kinds-of-change), and keep other findings out of it. It is about where the change starts, not whether the idea is good.

That line is the only place a comment is raised. The summary then does not mention the selected box or the missing link, and does not repeat it. A different question from the list above still goes in the summary.

Sort a comment as a problem, also when the code is correct and does what the author meant: the limits in [Findings](#findings) are about bugs.

Sort a question as a suggestion, never as a problem. The change waits for a decision that you cannot see, so the overall assessment is **Needs a closer look** (blue), unless a finding already makes it "request changes". Give the reason in the same sentence: which decision is open, and which link you could not open or could not find the outcome in. That it needs a further look is not a reason on its own.

Leave neither when:

- It is a bug fix, standards fix, maintenance or small technical change, as [Plan the Change](../ha-frontend-pull-requests/SKILL.md#plan-the-change) describes them.
- It is an existing pattern, and you found where the interface already does this.
- The description has the **UX review requested** section, and the diff marks the record statement `[open]`, as [`ha-frontend-ux-readiness`](../ha-frontend-ux-readiness/SKILL.md#before-building) asks. The question is already with UX.
- The author is a member of the Home Assistant organization: `author_association` is `MEMBER` or `OWNER`, or the branch is in this repository instead of a fork. When you cannot tell, treat the author as not a member.
- A member already answered it on the pull request.

## Changes That Need the Backend

When a pull request depends on a pull request in Core or another repository, it waits until that one is merged, as [Review and release](https://contributors.home-assistant.io/frontend/development/review-and-release/#changes-that-need-the-backend) says. Say so first in the review, suggest the `wait for backend` label, and keep the frontend review short until then. Whether the backend change needs an architecture decision is for that pull request's review.

A linked task or epic shows the work is wanted, not that its design is settled: `ha-frontend-ux-readiness` decides that for what users see.

## Pull Request Body

Follow [`ha-frontend-pull-requests`](../ha-frontend-pull-requests/SKILL.md) for the body, and explain what the change does for users, not only implementation details.

## Documentation Elsewhere

A frontend change that adds or changes something users see or configure, or an API others build on, needs companion documentation in the user or contributor docs, or the docs miss it. Spot this while making the change, and recommend the documentation changes it needs.

- home-assistant.io documents what users see and configure: a new card, badge, card feature, or heading entity; a new, changed, or removed option or default; a renamed label or menu path; and anything visible that its pages show, in screenshots or in live demos of the demo embed.
- contributors.home-assistant.io documents the design of components and cards in its Design area, and the APIs that custom cards, badges, card features, strategies, and themes use. When a change touches something they could rely on, search its custom UI and Marketplace pages for it. Announce a removal or rename there in a blog post.

To make the change:

- Read the other repository's agent instructions and skills first, and follow them for where and how the change goes.
- Docs follow what people can use. User docs can wait until a feature is usable, such as the last pull request of a stack, and an API still being tried out may stay undocumented, so recommend the docs.
- When a documentation pull request goes with a frontend one, link them to each other, and say in the description when one needs the other merged first.

## Screenshots

Reviewers need to see what a change does on screen. When a pull request changes something users see, its description needs screenshots, or a short video for animations, drags, loading sequences and flows across screens. Ask for before and after when it changes something that exists, and just the after for something new. When they are missing, ask for them on a line that changes what users see, and name the screen or component to capture.

Ask when the description has no screenshots or video, or only says they will follow, and the change affects:

- What a card, badge, dialog, panel, form or other component renders, or its styles, layout or spacing.
- Text users read: labels, helpers, errors, notifications, or formatted values such as dates, durations and numbers.
- Behaviour users see: focus, hover, tooltips, animations, drag and drop, loading states, or navigation between screens.

Do not ask when:

- The change fixes one property or removes one text, and the description says so in a sentence.
- Nothing on screen shows the change yet, or it only changes which results a search returns.
- A linked pull request of the same stack already shows the screen.

## Pre-Submission Checklist

- `pnpm lint` passes when practical for the scope.
- `pnpm test` or focused relevant tests are green when practical for the scope.
- Each test added by the change protects real logic, not the look of a component.
- User-facing text is localized and follows `ha-frontend-user-facing-text` guidance.
- Components handle loading, error, unavailable, and missing-entity states.
- UI is accessible to screen readers and keyboard users.
- Documentation the change needs in other repositories is linked.
- A change to the source of a package in `packages/` adds an entry under `## Unreleased` in that package's `CHANGELOG.md`, which decides its next release. Changes people using the package won't notice get the `No changelog` label instead.
- Visible changes have screenshots or a short video in the description, with before and after when something that exists changed.

## Recurring Review Issues

Use this list to know where to look. An item is a finding only when it passes [Findings](#findings).

Scope and public surface:

- Keep changes independently reviewable and limited to the requested area.
- Prefer existing Home Assistant helpers, Lit primitives, and component seams over parallel implementations.
- Challenge new public properties and optional feature surface when transient options or existing seams meet the requirement with less lifecycle and consistency cost.

Stateful and asynchronous UI:

- Review transitions in both directions, not only individual rendered states.
- When controls reappear, restore valid defaults instead of retaining state that was only valid while they were hidden.
- Establish immutable dirty-state baselines before asynchronous work, guard against stale responses, and preserve unsaved state in mounted editors.
- Determine an action's current meaning before applying dirty-state checks, especially when an action can change between Save and Close.

Readiness and invalidation:

- Treat readiness as the first displayable terminal result, including stable empty and error states.
- Register child readiness before resolving the parent, do not treat fallback work as terminal, and replay readiness correctly for cached or reused panels.
- Ensure every value read by memoized output participates in its invalidation.

Repository-owned contracts:

- Consult the public [frontend contributor documentation](https://contributors.home-assistant.io/frontend/) for documented architecture, data flow, design, and development workflows.
- For new leaf components, load `ha-frontend-contexts` and verify they consume narrow contexts instead of introducing a broad `hass` property; containers and external APIs may still require `hass`.
- Verify backend assumptions against the owning Core, Supervisor, or WebSocket implementation, and component assumptions against the exported component contract.
- Prefer canonical repository helpers and test setup over duplicate local implementations.
- Promote AI-review concerns into durable guidance only when supported by code evidence, reproduced behavior, an accepted corrective commit, or human-maintainer validation.

User experience and accessibility:

- Forms need proper labels, helper text, and validation feedback.
- Hover, active, disabled, loading, and focus states should be clear.

Dialog and modal patterns:

- Multi-step operations should show progress.
- Dialog state should survive background operations correctly.
- Cancel and close buttons should behave consistently.

Code quality:

- Null and undefined paths should be handled explicitly.
- Potentially undefined array and object access should be guarded.
- Event handlers, timers, observers, and subscriptions should be cleaned up.
- Configuration should be validated before it is applied.

## UI/UX Evidence

For user-facing changes, establish the existing design context as part of frontend review:

- Treat an applicable gallery specification as the authoritative repository source for the documented component or interaction. Inspect its written guidance and demos when present.
- Note relevant production designs, approved designs, and shared `ha-*` components so the implementation can also be compared with established frontend behaviour.
- When a PR touches a component in `src/components/`, compare it with its record using `ha-frontend-component-records` (`node script/lookup/records.mts check-diff` lists touched records, statuses, ruled-out items, and related links).
- Require the applicable gallery documentation or demo to change when the implementation intentionally changes behaviour documented there.
- Prefer an established input layout or appropriate shared component over a raw input or ad hoc control.
- Treat explicit UI/UX approval, current repository guidance, and direct human or workflow instructions as stronger evidence than inference.
- Treat linked tasks as evidence of the problem and stated requirements, not automatic UI/UX approval.
- When the direction remains uncertain, search frontend pull requests that carry or previously carried **Needs UX**. Inspect their label history, comments, and reviews rather than relying on the current label alone.
- Judge relevant feedback by its content and surrounding discussion. When GitHub provides `author_association`, prioritise feedback marked `MEMBER`.
- Prefer recent feedback about similar interactions or components. Label removal can show that a workflow gate moved on, but does not prove approval without the surrounding discussion.
- Summarise the applicable guidance instead of maintaining a reviewer list or treating one historical decision as a permanent rule.

## Review Flow

- Before reviewing a pull request, read its existing comments, reviews, and threads, including their status, resolver, and Copilot resolution reason when available. A comment outside a thread still counts: a request for screenshots with no reply and none added since is still open.
- Prioritise substantive human feedback, especially from authors marked `MEMBER`, and validate agent-generated feedback against the code and repository guidance.
- Do not duplicate unresolved findings as new inline comments; reference any that still need action in the review summary. Treat resolved feedback as closed only when the resolution reason or surrounding discussion supports that outcome; otherwise validate it against the current code before suppressing it. Respect **Won't fix** and **Incorrect** reasons.
- When the author declined a finding and gave a reason, do not raise it again, and do not raise a variant of it. If the reason does not hold, say why in the review summary instead of opening a new thread.
- When a review is requested again and no commit was added since the last one, only check the open threads and the author's replies. Do not look for new findings in code that was already reviewed. When commits were added, review what they change.
- When a later commit addresses an unresolved thread, note in the review summary that it looks addressed, linking the thread and the commit, so it can be resolved. Do not report it as still open.
- Identify behavioral regressions, bugs, accessibility issues, and missing tests that `ha-frontend-testing` calls for first.
- Do not ask for new tests on visual components. Ask for screenshots instead, as described in [Screenshots](#screenshots).
- When the change adds something repository guidance rules out, such as a rendering test, open the comment with the removal ("Remove this test file") and cite the guidance in one sentence. Do not critique how the unwanted code is written, as that reads as a request to fix it.
- Record the applicable UI/UX evidence for user-facing changes, whether or not further input is needed.
- Keep style-only comments secondary unless they affect maintainability or user experience.
- Prefer small, direct fixes over large refactors during review follow-up.
