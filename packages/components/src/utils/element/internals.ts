/**
 * Whether the browser has native form internals. Some implementations only
 * have the ARIA part, like jsdom. Home Assistant's legacy build adds
 * element-internals-polyfill, which has no brand: its validity broke filled in
 * fields before (home-assistant/frontend#51338).
 */
export const supportsFormInternals = (): boolean =>
  typeof ElementInternals !== "undefined" &&
  "setFormValue" in ElementInternals.prototype &&
  Object.prototype.toString.call(ElementInternals.prototype) ===
    "[object ElementInternals]";
