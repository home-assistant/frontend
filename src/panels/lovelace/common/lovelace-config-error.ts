import type { LocalizeKeys } from "../../../common/translations/localize";

/**
 * Configuration error with a translation key. `setConfig` runs before the
 * element has `hass`, so the error card translates it when it renders.
 */
export class LovelaceConfigError extends Error {
  public readonly translationKey: LocalizeKeys;

  constructor(message: string, translationKey: LocalizeKeys) {
    super(message);
    this.translationKey = translationKey;
  }
}
