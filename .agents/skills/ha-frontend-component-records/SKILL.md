---
name: ha-frontend-component-records
description: Home Assistant frontend component records, the `.record.md` file next to each component file in `src/components/` that holds its requirements, behaviour, accessibility intent and decisions. Use when building, changing, renaming or reviewing a component in `src/components/`, or when writing or updating a record.
---

# HA frontend component records

A component record is one Markdown file per component file, next to the code. It holds what code and Figma can't tell you: requirements, behaviour, accessibility intent, what was ruled out, and decisions with their reasons.

Designers are the editors and decide what goes into a record. You keep records in sync with the code and point out where they disagree. You don't make design decisions.

Cross-load `ha-frontend-components` for component patterns and `ha-frontend-ux-readiness` when a change needs a design decision.

## Lookup Script

Use the bundled script instead of globbing `src/components/**/*.record.md` or walking `related` links by hand:

```bash
node script/lookup/records.mts find <tag|path|name>
node script/lookup/records.mts related <tag|code-path|record-path>
node script/lookup/records.mts check-diff [base]
node script/lookup/records.mts list [--status design=approved] [--open] [--drift] [--mismatch] [--ruled-out]
node script/lookup/records.mts validate
```

- Use `find` to locate a component's record, status, `[open]`/`[drift]`/`Mismatch:` markers, ruled-out items, and links.
- Use `related` before renaming/deleting a component or after a UX decision to inspect both outgoing and reverse `related` and "Use something else" links.
- Use `check-diff` during implementation or review to check touched `src/components/` files against their records, stale links, and editor-only marker changes.

## Where records live

- Every file in `src/components/` that defines a custom element has a record next to it: `ha-button.ts` has `ha-button.record.md`.
- Dialogs, dialog openers, helpers and base classes without a tag have no record.
- Rename, move or delete the record together with its component file, and update the `related` paths in other records that point to it.
- The template is `src/components/component-record.template.md`. Remove its comment in the record.

## Where facts live

Each fact has one origin. Don't copy a fact into a record when it already lives somewhere else.

| Fact                                                                                  | Origin                                                                               |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Token values                                                                          | `src/resources/theme/`                                                               |
| Intended visual design (sizes, spacing, radius, colours)                              | Figma, Home Assistant Design Kit                                                     |
| What is built                                                                         | The component's code and styles. A difference with Figma is `[drift]` in the record. |
| Public API (properties, attributes, slots, parts, events, custom properties)          | JSDoc in the component file                                                          |
| Variants, states, behaviour, requirements, accessibility intent, ruled out, decisions | The record                                                                           |
| Rules for every component (tokens, RTL, localisation)                                 | `ha-frontend-styling`, `ha-frontend-user-facing-text`                                |

## Record format

Frontmatter:

- `component`: the name people use.
- `element`: the tag.
- `code`: the component file.
- `figma`: where it is in the Design Kit, for example `Home Assistant Design Kit, Dashboard cards page, component set "Tile card" (191:251)`, or `"[open]"`.
- `related`: records it is built on, extends, wraps or is part of.
- `lifecycle`: `proposed`, `built` or `deprecated`.
- `status`: `stub`, `draft` or `approved` for each of `requirements`, `design`, `implementation` and `usage`.
- `editors`: the designers who decide on this record. When empty, the UX team decides.

Sections: Requirements (purpose, scope, out of scope, anatomy, statements, ruled out), Design, Implementation, Usage, Decision log.

The Design section says how Figma maps to the record, for example "Variants in Figma: Size = s, m, l; State = default, disabled. Loading and pressed are covered by usage notes."

Statements are grouped as Function, Variants, States, Behaviour, Content, Accessibility and Integration, and numbered per group: `variant.1`, `state.2`. Never renumber. A removed statement leaves a gap; new ones go at the end of their group.

Markers:

- `[open]`: not decided yet.
- `[review]`: on a group or section, when its facts were taken from code and a person still has to check them. Anyone who checked them against the code can remove it in a PR.
- `[drift]`: the record or Figma says one thing, the code does another.
- "Mismatch:" at the start of a statement: the code disagrees with itself or its JSDoc, or has a likely bug.

Removing `[open]` and changing a status happen in a PR approved by an editor.

## Building or changing a component

1. Read the record before you change a component or use it in a new way.
2. Follow its statements, usage notes and ruled out items.
3. If your change fits the record, update the record in the same PR. Mark new facts `[review]`.
4. The Implementation section may be updated to match the code without flagging it. Statements under Requirements may not.
5. When you fix a Mismatch, rewrite the statement to the new behaviour, remove the Mismatch tag and add a decision log row. Do the same for a `[drift]` that users won't notice. A fix that changes what users see is a design decision: follow step 6, and keep the Mismatch statement until the fix is decided.
6. If the change needs a design decision, add the proposed change to the record as a new statement marked `[open]`, then load `ha-frontend-ux-readiness` and follow its route, and add the **UX review requested** section to the PR description. That is the case when:
   - the change adds a variant or state that is not in the record
   - the change goes against a statement
   - the record is `[open]` for the part you change

   You may build the proposal so reviewers can see it, but say in the PR description that it is not decided yet.

7. If a ruled out item applies, don't build it and don't change the record. Quote its reason, point to the alternative it names, and ask the contributor whether they want to challenge it. Only if they do, add the proposal as an `[open]` statement and follow `ha-frontend-ux-readiness`, and add the **UX review requested** section to the PR description.
8. If no existing component fits and you want to add a new shared component, don't build it and don't change other records. Name the closest existing components and why they don't fit, then follow New Shared Components in `ha-frontend-ux-readiness`.
9. A new file that extends or wraps an existing component, for example a selector for a new data type, is not a new shared component. It follows the record of the component it is built on.
10. A new component file gets a record in the same PR, from the template, with facts from the code only.

## When a UX decision is made

When an editor, or the UX team for a record without editors, makes a UX decision in a PR (in a review, a comment or a **UX review requested** section), update the record in the same PR:

- Rewrite the affected statements to the decided behaviour, and remove `[review]`, `[open]` or the Mismatch tag where the decision settles it.
- Add a decision log row with the date, the decision, the reason, and who decided (their GitHub handle, without `@`), with a link to the PR or comment where it was decided.
- Add a decision story when the decision needs one, as described in [Writing a record](#writing-a-record).

Then check the records this one links to, through `related` and "Use something else". If the decision also applies to one of them, or contradicts it, update that record too, or name it in the PR description as a follow-up.

If there is no record ("Record: none", for example panel code or a card), put the decision in the PR description under "UX decision", and link a ux-design discussion if there is one. Don't create a record for panel code.

## Reviewing a pull request

When you review someone else's PR, don't change its files or records. Ask the author for each change.

1. Find the records for every component the PR touches.
2. Compare what the PR changes or adds with the statements, usage notes and ruled out items. Existing Mismatch statements are not findings.
3. Report each finding with the statement ID, what the code does and what the record says.
4. If a ruled out item applies, quote its reason.
5. If the PR changes behaviour but not the record, ask for the record update.
6. If the finding is a design decision, route it through `ha-frontend-ux-readiness`.

Keep record findings separate from the code review. A record finding is not a reason to block a PR on its own; the reviewer decides.

## Writing a record

- Write for someone who was not part of earlier conversations.
- One statement, one fact. Short sentences that can be checked against the code or a screen.
- Use the names from the anatomy, the same way every time.
- No measurements, usage counts or API lists. They go out of date or live elsewhere.
- In the decision log, give the source for every decision: a PR, a discussion or a code comment. Use "before record" when the date is not known.
- Add a decision story (Considered, Gave up, Reopen when) for a decision people may challenge, that is hard to reverse, or that will outlive the people who made it. The row's Reason stays the why. Put the story below the decision log table and link it from the row's Reason with `[More](#heading-anchor)`. Leave it out for small corrections.
- Ruled out items need a reason and, if possible, the PR or discussion where it was ruled out.

## Don't

- Don't remove `[open]` or set a status to `approved` on your own. That needs an editor.
- Don't change a statement under Requirements to match new code without flagging it. Mark it `[drift]` or ask.
