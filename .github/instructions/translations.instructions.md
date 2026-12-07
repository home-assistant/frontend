---
applyTo: "src/translations/en.json,src/**/*.ts,cast/**/*.ts,demo/**/*.ts,gallery/**/*.ts,landing-page/**/*.ts"
---

# Reviewing translations

Check `src/translations/en.json` and localization calls (`localize(...)`, `hass.localize(...)`, `this._localize(...)`) for unused, orphaned, or mismatched translation keys. For copy style and localization rules, follow `.agents/skills/ha-frontend-user-facing-text/SKILL.md`.

## Unused and orphaned keys

- **Unused added keys**: For every translation key added to `src/translations/en.json`, verify that code in the repository actually reads it. Flag keys that are never referenced (for example, form or editor keys added under a new card's namespace when the editor reads labels from a shared namespace).
- **Orphaned keys**: When a change removes or renames a `localize(...)` call, component, option, or feature, check whether the previously referenced key(s) in `src/translations/en.json` are still used elsewhere. Flag keys that are no longer referenced for removal.
- **Check dynamic lookups before flagging**: Many keys are built dynamically rather than referenced as full string literals. Before flagging a key as unused, search for its prefix, suffix, or parent path to rule out:
  - Template-literal lookups (such as `` `ui.panel.lovelace.editor.card.${type}.name` `` or `` `ui.panel.config.${section}...` ``)
  - Schema-driven lookups (such as `ha-form` `computeLabel` / `computeHelper`, card/badge/feature pickers, or panel/strategy titles)
  - Backend- or domain-driven top-level namespaces (`state.*`, `state_badge.*`, `panel.*`, `groups.*`, `config_entry.*`)
  - Only flag a key as unused when neither static references nor dynamic lookup patterns read it.

## Missing keys and placeholders

- **Dynamic keys**: TypeScript's `LocalizeKeys` does not catch missing keys constructed with template literals or type casts (`as LocalizeKeys`). Verify that dynamically constructed keys introduced or modified in the PR exist in `src/translations/en.json`.
- **Placeholders**: Verify that placeholder names passed to `localize(key, { ... })` match the `{placeholder}` tokens in `src/translations/en.json`, and that required placeholders are not omitted or misspelled.
