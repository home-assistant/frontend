---
applyTo: "src/translations/en.json,src/**/*.ts,cast/**/*.ts,demo/**/*.ts,gallery/**/*.ts,landing-page/**/*.ts"
---

# Reviewing translations

Check `src/translations/en.json` and localization calls (`localize(...)`, `hass.localize(...)`, `this._localize(...)`) for unused, orphaned, or mismatched translation keys. For copy style and localization rules, follow `.agents/skills/ha-frontend-user-facing-text/SKILL.md`.

Run the bundled lookup script before searching `src/translations/en.json` or callers by hand:

```bash
node script/lookup/translations.mts check-diff
node script/lookup/translations.mts get <dotted.key>
node script/lookup/translations.mts refs <dotted.key>
```

`check-diff [base]` reports added, removed, and changed keys, flags unused added keys and orphaned keys (distinguishing static references, `[%key:...%]` references, and dynamic lookup candidates), checks dynamically constructed frontend keys against `en.json`, and verifies placeholder names against `en.json` and `NAME_PLACEHOLDERS`. Verify any flagged dynamic candidates in their referenced files before reporting them as issues.

`check-diff` is best effort. A clean result does not prove every key is used or every placeholder matches. `pnpm lint:types` catches most missing literal keys, but not keys under wildcard types such as `` `panel.${string}` ``.

If `check-diff` cannot find the merge base, run the fetch command it prints and try again. If it still fails, do the checks below by hand.

## Unused and orphaned keys

- **Unused added keys**: For every translation key added to `src/translations/en.json`, verify that code in the repository actually reads it. Flag keys that are never referenced (for example, form or editor keys added under a new card's namespace when the editor reads labels from a shared namespace).
- **Orphaned keys**: When a change removes or renames a `localize(...)` call, component, option, or feature, check whether the previously referenced key(s) in `src/translations/en.json` are still used elsewhere. Flag keys that are no longer referenced for removal.
- **Check dynamic lookups before flagging**: Many keys are built dynamically rather than referenced as full string literals. Before flagging a key as unused, search for its prefix, suffix, or parent path to rule out:
  - Template-literal lookups (such as `` `ui.panel.lovelace.editor.card.${type}.name` `` or `` `ui.panel.config.${section}...` ``)
  - Schema-driven lookups (such as `ha-form` `computeLabel` / `computeHelper`, card/badge/feature pickers, or panel/strategy titles)
  - Backend- or domain-driven top-level namespaces (`state.*`, `state_badge.*`, `panel.*`, `groups.*`, `config_entry.*`)
  - Only flag a key as unused when neither static references nor dynamic lookup patterns read it.

## Missing keys and placeholders

- **Dynamic keys**: TypeScript's `LocalizeKeys` does not catch missing keys constructed with template literals or type casts (`as LocalizeKeys`). For frontend-owned keys, verify that dynamically constructed keys introduced or modified in the PR exist in `src/translations/en.json`. Do not flag backend-loaded keys (such as `component.*` loaded via `loadBackendTranslation` / `frontend/get_translations`) as missing when their backend translation source is outside this repository.
- **Placeholders**: For keys defined in `src/translations/en.json`, verify that placeholder names passed to `localize(key, { ... })` match the `{placeholder}` tokens and that required placeholders are not omitted or misspelled. Account for shared placeholders in `NAME_PLACEHOLDERS` (`src/common/translations/name-placeholders.ts`), which `computeLocalize` merges into every call automatically.
