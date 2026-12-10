---
name: ha-frontend-ux-readiness
description: Home Assistant frontend UI/UX readiness routing for new cards, badges, screens, and interaction patterns. Use it with `ha-frontend-review` to decide whether frontend review is enough or further UI/UX input is needed. Skip it for PRs already carrying Needs UX and for fixes or technical details that preserve an established experience. Also use it before building a new shared component, or a component change that its component record does not cover.
---

# HA Frontend UI/UX Readiness

Use the design context and evidence gathered through `ha-frontend-review` to decide whether a change's UI/UX direction is settled and whether further UI/UX review should be recommended or is explicitly required. This skill routes the result; it does not repeat or replace implementation, accessibility, or frontend quality review.

## Early Exit

If the PR already carries the **Needs UX** label, reviewers have already decided to ask designers or UX reviewers for guidance. Do not use this skill to make that recommendation again.

## Triage

1. Apply `ha-frontend-review` and record its UI/UX evidence.
   - Include the applicable gallery specification, production or approved designs, shared `ha-*` components, task requirements, historical feedback, and direct instructions.
   - Keep the implementation review separate from this readiness decision.
2. Classify the user-facing decision.
   - Existing-feature fixes and technical details normally remain with frontend review when they preserve the established experience.
   - New cards, badges, screens, and interaction patterns normally need this readiness check.
3. Decide whether the evidence gathered during frontend review settles the direction.
   - Frontend maintainer guidance, explicit UI/UX approval, current guidance, an established pattern, or a task that settles the material visual and interaction choices can settle the direction.
   - Insufficient or conflicting evidence leaves the direction unresolved.
   - Component records are evidence. A record statement that covers the change settles the direction. `[open]`, a missing record, or a conflict with a statement or ruled out item leaves it unresolved.
4. Select exactly one route below and state which evidence supports it.

## Before Building

When you use this skill while building instead of in review, skip the review evidence from `ha-frontend-review`. Use the component records, established patterns, and task requirements instead.

For **UI/UX review recommended**, the proposed change is in the record as an `[open]` statement. Tell the contributor, and add this section to the PR description so a maintainer can add **Needs UX**:

```markdown
## UX review requested

- Decision: <the open question, in one sentence>
- Record: <record file and statement IDs>
- Options: <the options considered, including one without a visible change if there is one>
- Built: <what the PR already builds as a proposal, or "nothing yet">
```

## What UX review is for

UX review asks product owners and designers to decide a design direction. It is not a visual check. Confirming that a fix works, that a change matches its specification or an established pattern, or that screenshots look right is frontend review, which a maintainer or developer does without UX review. Only an unsettled design decision gets the **UX review requested** section.

## Routes

- **Frontend review sufficient:** The change preserves the established experience, or the evidence settles the material visual and interaction choices. Cite that evidence and continue with `ha-frontend-review`.
- **UI/UX review recommended:** A new user experience has material design choices that remain unresolved. Identify the decision that needs input and recommend UI/UX review.
- **UI/UX review required:** A workflow rule or direct human instruction explicitly requires UI/UX review. Cite that evidence. A new design, task link, or lack of evidence is not enough on its own.

Frontend maintainer guidance, explicit UI/UX approval, established patterns, and task requirements inform the route. A task can settle requirements without settling the UI/UX. Recommend UI/UX review when important design choices remain unresolved.

## New Shared Components

When no existing component fits, recommend a design discussion before building. A new file that extends or wraps an existing component, such as a selector for a new data type, is not a new shared component.

Draft the discussion for the contributor to post in the "Design system" category: https://github.com/OpenHomeFoundation/ux-design/discussions/new?category=design-system. Include:

- the problem from the user's point of view
- what already exists and why it doesn't fit
- a proposal, marked as a proposal

Don't post it yourself. Link the discussion in the PR description. Put the link to the discussion under the same **UX review requested** heading.

## Reporting

Keep the result concise and use this structure:

- **Route:** Frontend review sufficient, UI/UX review recommended, or UI/UX review required
- **Established patterns:** relevant gallery specifications, production designs, and shared `ha-*` components for the next reviewer to compare
- **Supporting evidence:** approval, guidance, established patterns, task requirements, direct instructions, or the evidence gap or conflict
- **Next action:** the review action implied by the route

For **UI/UX review recommended** or **UI/UX review required**: ask the author to add the **UX review requested** section if it's missing.

Separate whether the UI/UX direction is settled from whether the implementation is correct.
