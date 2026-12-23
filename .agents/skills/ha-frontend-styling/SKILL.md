---
name: ha-frontend-styling
description: Home Assistant frontend styling, theming, spacing, responsive layout, RTL, and View Transitions guidance. Use when editing CSS, layout, motion, or visual component structure.
---

# HA Frontend Styling

Use this skill when editing CSS, layout, visual hierarchy, theme integration, responsive behavior, RTL support, or view transitions.

## Lookup Script

Look up theme tokens in `src/resources/theme/` instead of reading the theme files. It shows each definition's `file:line`, its light, dark and reduced-motion values, and what its `var()` chain resolves to.

```bash
node script/lookup/tokens.mts get ha-space-4              # Definitions, resolved values, references
node script/lookup/tokens.mts search color text primary   # Names matching every term
node script/lookup/tokens.mts search --value 16px         # Raw or resolved values
node script/lookup/tokens.mts search --prefix ha-box-shadow
node script/lookup/tokens.mts groups                      # Token counts and prefixes per file
```

## Theme And Layout Basics

- Use Home Assistant CSS custom properties instead of hardcoded colors.
- CSS in the static HTML templates under `src/html/` must give custom properties a fallback value (for example `var(--ha-space-4, 16px)`), because the global tokens only exist once the JS-appended global stylesheet from `append-ha-style` has loaded.
- Use `--ha-space-*` spacing tokens instead of hardcoded spacing where possible.
- Instead of `100svh` and `100dvh`, use `var(--ha-small-viewport-height)` and `var(--ha-dynamic-viewport-height)`, for example `calc(var(--ha-dynamic-viewport-height) - 48px)`. They fall back to `100vh` in older browsers. Writing a `vh` declaration and then an `svh` or `dvh` one gives no fallback when the value is a custom property or contains `var()`.
- Keep components mobile-first and enhance for desktop.
- Keep layouts RTL-safe. Prefer logical properties when they fit.
- Scope styles to the component. Do not rely on global styles for component internals.
- Themes set theme variables and design tokens by name, so renaming or removing one breaks them. The theme variables reference on contributors.home-assistant.io is generated from the frontend, but its theme guides may need a change too: follow "Documentation Elsewhere" in `ha-frontend-review`.

Spacing tokens are defined in `src/resources/theme/core.globals.ts`. The scale runs from `--ha-space-1` at 4px through `--ha-space-20` at 80px in 4px increments. Common values are `--ha-space-2` at 8px, `--ha-space-4` at 16px, and `--ha-space-8` at 32px.

```ts
static get styles() {
  return css`
    :host {
      padding: var(--ha-space-4);
      color: var(--primary-text-color);
      background-color: var(--card-background-color);
    }

    .content {
      gap: var(--ha-space-2);
    }

    @media (max-width: 600px) {
      :host {
        padding: var(--ha-space-2);
      }
    }
  `;
}
```

## Interaction States

- Make touch targets large enough for mobile.
- Provide clear hover, active, focus, disabled, loading, error, and unavailable states.
- Preserve keyboard navigation and visible focus indicators.
- Maintain WCAG AA contrast for text and essential UI affordances.

## View Transitions

Use the View Transitions API only for meaningful continuity between DOM states.

Core resources:

- Utility wrapper: `src/common/util/view-transition.ts`, `withViewTransition()`.
- Examples: the fullscreen switch in `src/components/ha-dialog.ts` and the edit mode switch in `src/dialogs/more-info/ha-more-info-dialog.ts`.
- Animation keyframes: `src/resources/theme/animations.globals.ts`.
- Animation duration tokens: `src/resources/theme/core.globals.ts`.

Implementation rules:

- Use `withViewTransition()` for fallback behavior.
- Keep transitions simple. Subtle fades and crossfades usually work best.
- Use `--ha-animation-duration-fast`, `--ha-animation-duration-normal`, or `--ha-animation-duration-slow` for timing.
- Ensure each `view-transition-name` is unique at any given time.
- Remember only one view transition can run at a time.
- View transitions operate at document level and do not work inside Shadow DOM style isolation. For web components, set `view-transition-name` on `:host` or use document-level transitions.
- The root gets `view-transition-name: root` by default. Target `::view-transition-group(root)` to customize the default page transition.

## Review Checklist

- Styling uses theme variables and spacing tokens where practical.
- Layout is mobile-first and RTL-safe.
- Component styles are scoped.
- Interactive states are clear and accessible.
- Motion is subtle, tokenized, and respects reduced-motion behavior through existing globals.
