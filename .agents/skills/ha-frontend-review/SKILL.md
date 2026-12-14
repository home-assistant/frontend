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

## Decisions Made Elsewhere

A new feature can depend on a decision that hasn't been made yet. Check this before reviewing the code, and put a missing decision first in the review, as blocking:

- When the description links a backend pull request, in Core or Supervisor, the backend decides whether the feature happens. If that pull request isn't merged or approved yet, the frontend one waits for it. Say so, and suggest the `wait for backend` label rather than reviewing the frontend code in detail.
- A change to how Home Assistant works, such as a new kind of entity, a change to an entity platform's behaviour or interface, or something every installation gets, needs an approved [architecture discussion](https://github.com/home-assistant/architecture/discussions) linked in the description. This applies when the change is in the backend pull request too. Flag it when none is linked, when the linked one isn't approved, or when the description says the design is still open, such as "no consensus" or "feedback welcome". A Discord thread or other chat doesn't count.
- A new feature with no backend change that changes what users see or how they use it goes through `ha-frontend-ux-readiness` instead.
- Bug fixes and refactors are exempt.

## Pull Request Body

When creating a pull request, use `.github/PULL_REQUEST_TEMPLATE.md` as the body.

- Do not omit, reorder, or rewrite template sections.
- Check the appropriate "Type of change" box based on the actual change.
- Do not check checklist items on behalf of the user.
- If the PR includes UI changes, add screenshots or a short video, taken as `ha-frontend-browser-checks` describes. Only ask the user to add them when you can't take them yourself.
- Explain what the change does for users, not only implementation details.
- Use Markdown.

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

## Pre-Submission Checklist

- `pnpm lint` passes when practical for the scope.
- `pnpm test` or focused relevant tests are green when practical for the scope.
- Each test added by the change protects real logic, not the look of a component.
- User-facing text is localized and follows `ha-frontend-user-facing-text` guidance.
- Components handle loading, error, unavailable, and missing-entity states.
- Entity existence is checked before property access.
- Event listeners and subscriptions are cleaned up.
- UI is accessible to screen readers and keyboard users.
- Documentation the change needs in other repositories is linked.
- Visible changes have screenshots or a short video in the description, with before and after when something that exists changed.

## Recurring Review Issues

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
- Form markup should not cause password managers to identify fields incorrectly.
- Clickable areas should be large enough for touch interaction.
- Hover, active, disabled, loading, and focus states should be clear.

Dialog and modal patterns:

- Multi-step operations should show progress.
- Dialog state should survive background operations correctly.
- Cancel and close buttons should behave consistently.
- Defaults should be helpful without blocking user override.

Component design patterns:

- Terminology should be consistent. Use words like "Join" or "Apply" instead of "Group" when that better matches the user action.
- Visual hierarchy should use appropriate font sizes, weights, and spacing ratios.
- Components should align to the design grid.
- Badges and indicators should be placed consistently.

Code quality:

- Null and undefined paths should be handled explicitly.
- Potentially undefined array and object access should be guarded.
- Event handlers, timers, observers, and subscriptions should be cleaned up.

Configuration and props:

- Make configuration fields optional when sensible.
- Provide reasonable defaults.
- Keep APIs extensible without adding speculative abstractions.
- Validate configuration before applying changes.

## UI/UX Evidence

For user-facing changes, establish the existing design context as part of frontend review:

- Treat an applicable gallery specification as the authoritative repository source for the documented component or interaction. Inspect its written guidance and demos when present.
- Note relevant production designs, approved designs, and shared `ha-*` components so the implementation can also be compared with established frontend behaviour.
- When a PR touches a component in `src/components/`, compare it with its record using `ha-frontend-component-records`.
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
- When a later commit addresses an unresolved thread, note in the review summary that it looks addressed, linking the thread and the commit, so it can be resolved. Do not report it as still open.
- Identify behavioral regressions, bugs, accessibility issues, and missing tests that `ha-frontend-testing` calls for first.
- Do not ask for new tests on visual components. Ask for screenshots instead, as described in [Screenshots](#screenshots).
- When the change adds something repository guidance rules out, such as a rendering test, open the comment with the removal ("Remove this test file") and cite the guidance in one sentence. Do not critique how the unwanted code is written, as that reads as a request to fix it.
- Record the applicable UI/UX evidence for user-facing changes, whether or not further input is needed.
- Keep style-only comments secondary unless they affect maintainability or user experience.
- Prefer small, direct fixes over large refactors during review follow-up.
