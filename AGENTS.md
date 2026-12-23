# Home Assistant Frontend Agent Guide

You are helping develop the Home Assistant frontend. This repository is a TypeScript application built from Lit-based Web Components for the Home Assistant web UI.

## Essential Commands

```bash
pnpm lint          # ESLint + Prettier + TypeScript + Lit
pnpm format        # Auto-fix ESLint + Prettier
pnpm lint:types    # TypeScript compiler, run without file arguments
pnpm test          # Vitest
pnpm dev           # App dev server, supports --background/--status/--stop/--logs
pnpm dev:serve     # Local serving dev server, supports -c core URL, -p port, and dev flags
```

Never run `tsc` or `pnpm lint:types` with file arguments. When `tsc` receives file arguments, it ignores `tsconfig.json` and can emit `.js` files into `src/`. Always run `pnpm lint:types` without arguments. For individual file type checking, rely on editor diagnostics.

## Architecture

- The frontend uses custom elements built with Lit and TypeScript strict mode.
- Components communicate with the backend through the Home Assistant WebSocket API.
- Use `ha-` for Home Assistant components, `hui-` for Lovelace UI components, and `dialog-` for dialogs.
- Prefer `ha-*` components and current Web Awesome wrappers.
- Leaf components should consume narrow Lit contexts instead of taking the broad `hass` object unless they are containers that own and provide `hass`.

## Development Standards

- Use strict TypeScript, proper interfaces, and `import type` for type-only imports.
- Avoid `any`; model data with existing Home Assistant types or narrow new types.
- Keep imports organized and remove unused imports.
- Do not use `console`; use existing logging or user-visible error patterns.
- Use `@state()` for internal Lit state and `@property()` for public API.
- Do not query or manipulate DOM manually when Lit decorators, component refs, or render state are appropriate.
- Scope styles to components, use theme custom properties, and keep layouts mobile-first and RTL-safe.
- All user-facing text must be localized through the translation system.
- Do not write tests just because you changed some code. Write a test when there is real logic that could break without anyone noticing, and explain what the test protects.
- Before changing or adding a component in `src/components/`, read its `.record.md` file. Find it with `node script/lookup/records.mts find <tag>`, or run `check-diff` for a whole branch. When a change needs a design decision, add it to the record as an `[open]` statement and follow `ha-frontend-ux-readiness`.

## Project Skills

Detailed guidance lives in `.agents/skills/<name>/SKILL.md`. Load every matching skill before detailed implementation or review. For reviews, load `ha-frontend-review` alongside all companions that apply to the changed code or behavior:

- `ha-frontend-browser-checks`: checking UI behavior and layout at real device sizes, in light and dark modes, right to left (RTL), and with long translations. Capture before and after screenshots or video in the demo or a running instance.
- `ha-frontend-demo`: testing frontend changes without a Home Assistant server, reproducing UI states with mock data, screenshots, performance comparisons, and work on the demo, shared stubs, or embed.
- `ha-frontend-testing`: app, demo, and gallery dev servers, lint, type checks, Vitest, Playwright e2e tests, chart data benchmarks, and production builds for browser performance and bundle size comparisons.
- `ha-frontend-pull-requests`: which kind of change it is, whether it goes to a pull request, a UX discussion, a feature request or an architecture discussion, and the title, body, checklist and follow-up of a pull request.
- `ha-frontend-review`: PR template use, documentation needed in other repositories, existing review feedback, review checklist, recurring issues, screenshots for visible changes, and UI/UX evidence including gallery specifications.
- `ha-frontend-contexts`: Lit contexts, `hass` migration, and rerender-sensitive state access.
- `ha-frontend-components`: dialogs, forms, alerts, shortcuts, tooltips, panels, and Lovelace cards.
- `ha-frontend-component-records`: component records next to each component in `src/components/`, their markers, and keeping them in sync.
- `ha-frontend-loading`: loading states, skeletons, spinners, loading fades, and checking how a screen looks while it loads.
- `ha-frontend-events`: event handler typing, custom event dispatch, and event-map declarations.
- `ha-frontend-types`: backend data contracts, optional schemas, shared types, assertions, and lifecycle types.
- `ha-frontend-lit`: reactive fields, DOM queries, lifecycle behavior, and render-derived state.
- `ha-frontend-styling`: theme variables, spacing tokens, responsive layout, RTL, and view transitions.
- `ha-frontend-query-params`: typed URL query params, `QueryParamsController`, data table URL sync, in-app links, and My Home Assistant redirect params.
- `ha-frontend-user-facing-text`: localization, terminology, sentence case, and Home Assistant text style.
- `ha-frontend-ux-readiness`: UI/UX routing that complements frontend review for new user experiences.
- `ha-frontend-gallery`: gallery pages, demos, sidebar structure, content, and verification.

Keep skills current with the code they describe. When a change makes a skill wrong, or adds an area no skill covers yet, update or add the skill in the same pull request, or in one stacked on it. Change skills in a pull request of their own only for a large rework.

## Pull Requests

Before opening or updating a pull request, load `ha-frontend-pull-requests` and use `.github/PULL_REQUEST_TEMPLATE.md` as the body.

## AI policy

This project follows the [Open Home Foundation AI Policy](AI_POLICY.md).
Autonomous contributions are not accepted: a human must review, understand,
and be able to explain every change before it is submitted. Do not open
issues or pull requests autonomously, and do not post comments on behalf of
a user without their review.
