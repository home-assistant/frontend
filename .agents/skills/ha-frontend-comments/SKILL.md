---
name: ha-frontend-comments
description: Home Assistant frontend code comment and workaround wording. Use when writing or reviewing a comment, a TODO, a browser or library workaround, a Core version check, or guidance in AGENTS.md or a skill.
---

# HA Frontend Comments

Agents copy what comments say, so a stale one spreads. Write comments that can be checked:

- A workaround names what it works around, the affected versions and when it can go, with a link: "Chrome before 95; remove when the `[legacy]` Chrome floor in `.browserslistrc` is 95", or "until rhysd/actionlint#711 is fixed".
- No "currently", "for now", "temporary", "coming soon" or "periodically" without the event that ends it.
- Name the version in browser support claims: "Safari before 27", not "Safari".
- An upstream issue link gives the dependency, its version and the issue's state, such as "echarts 6.1.0, closed as not planned".
- Don't check Core's version in code the main app runs. The frontend ships version-locked with Core, so the check can never fail (home-assistant/frontend#53131). Only code the Cast receiver reaches can meet an older Core; put those checks behind `__BACKWARDS_COMPAT__`.
- Say why, not how, so a rewrite of the code can't contradict the comment.
- Delete code instead of commenting it out with "re-enable when".
- Keep each rule in one place. Skills link to `AGENTS.md`, another skill or the file that defines something instead of copying it.
