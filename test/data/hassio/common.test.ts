import { describe, expect, it, vi } from "vitest";
import { computeLocalize } from "../../../src/common/translations/localize";
import { setHassioAddonOption } from "../../../src/data/hassio/addon";
import { extractApiErrorMessage } from "../../../src/data/hassio/common";
import en from "../../../src/translations/en.json";
import type { CallWS } from "../../../src/types";

describe("extractApiErrorMessage", () => {
  it.each([
    ["Server error", "Server error"],
    [new Error("Server error"), "Server error"],
    [{ body: "Server error", message: "Other error" }, "Server error"],
    [{ body: { message: "Server error" } }, "Server error"],
    [{ body: null, message: "Server error" }, "Server error"],
  ])("preserves the error message from %j", (error, expected) => {
    const localize = vi.fn(() => "Unbekannter Fehler");
    expect(extractApiErrorMessage(error, localize)).toBe(expected);
    expect(localize).not.toHaveBeenCalled();
  });

  it.each([{}, { body: {} }, { body: null }, new Error(), "", null, undefined])(
    "localizes the fallback when %j has no message",
    (error) => {
      const localize = vi.fn(() => "Unbekannter Fehler");
      expect(extractApiErrorMessage(error, localize)).toBe(
        "Unbekannter Fehler"
      );
      expect(localize).toHaveBeenCalledWith(
        "ui.errors.supervisor.unknown_error"
      );
    }
  );
  it("uses the real translation key in English and German", async () => {
    const key = "ui.errors.supervisor.unknown_error";
    const strings = {
      en: { [key]: en.ui.errors.supervisor.unknown_error },
      de: { [key]: "Unbekannter Fehler, siehe Supervisor-Protokolle" },
    };
    const german = await computeLocalize(
      document.createElement("div"),
      "de",
      strings
    );
    const english = await computeLocalize(
      document.createElement("div"),
      "en",
      strings
    );

    expect(extractApiErrorMessage({}, german)).toBe(
      "Unbekannter Fehler, siehe Supervisor-Protokolle"
    );
    expect(extractApiErrorMessage({}, english)).toBe(
      en.ui.errors.supervisor.unknown_error
    );
  });
});

describe("setHassioAddonOption", () => {
  it.each(["Server error", "", undefined])(
    "preserves the backend message %j for localization by the caller",
    async (message) => {
      const callWS = vi
        .fn()
        .mockResolvedValue({ result: "error", message }) as CallWS;
      const localize = vi.fn(() => "Unbekannter Fehler");

      const error = await setHassioAddonOption(callWS, "test", {}).catch(
        (err) => err
      );
      expect(error).toBeInstanceOf(Error);
      expect(extractApiErrorMessage(error, localize)).toBe(
        message || "Unbekannter Fehler"
      );
    }
  );
});
