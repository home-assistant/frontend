import { describe, expect, it } from "vitest";
import type { Theme, Themes } from "../../../src/data/ws-themes";
import { resolveColorInTheme } from "../../../src/common/color/resolve-color-in-theme";

const themes = (
  definitions: Record<string, object>,
  darkMode = false
): Themes => ({
  default_theme: "default",
  themes: definitions as unknown as Record<string, Theme>,
  darkMode,
  theme: "default",
});

const SUCCESS = "var(--success-color)";

describe("resolveColorInTheme", () => {
  it("keeps the color without a theme", () => {
    const value = themes({ ocean: { "success-color": "#00ff00" } });
    expect(resolveColorInTheme(value, undefined, SUCCESS)).toBe(SUCCESS);
    expect(resolveColorInTheme(undefined, "ocean", SUCCESS)).toBe(SUCCESS);
  });

  it("keeps the color for the default or an unknown theme", () => {
    const value = themes({ ocean: { "success-color": "#00ff00" } });
    expect(resolveColorInTheme(value, "default", SUCCESS)).toBe(SUCCESS);
    expect(resolveColorInTheme(value, "missing", SUCCESS)).toBe(SUCCESS);
  });

  it("keeps the color when the theme does not define it", () => {
    const value = themes({ ocean: { "primary-color": "#0000ff" } });
    expect(resolveColorInTheme(value, "ocean", SUCCESS)).toBe(SUCCESS);
  });

  it("returns the theme value", () => {
    const value = themes({ ocean: { "success-color": " #00ff00 " } });
    expect(resolveColorInTheme(value, "ocean", SUCCESS)).toBe("#00ff00");
  });

  it("uses the value of the current mode", () => {
    const definitions = {
      ocean: {
        "success-color": "#00ff00",
        modes: { dark: { "success-color": "#008800" } },
      },
    };
    expect(resolveColorInTheme(themes(definitions), "ocean", SUCCESS)).toBe(
      "#00ff00"
    );
    expect(
      resolveColorInTheme(themes(definitions, true), "ocean", SUCCESS)
    ).toBe("#008800");
  });

  it("follows references the theme defines", () => {
    const value = themes({
      ocean: {
        "success-color": "var(--ocean-green)",
        "ocean-green": "var( --ocean-base )",
        "ocean-base": "#00aa00",
      },
    });
    expect(resolveColorInTheme(value, "ocean", SUCCESS)).toBe("#00aa00");
  });

  it("resolves references inside other values", () => {
    const value = themes({
      ocean: {
        "success-color": "rgb(var(--ocean-green))",
        "ocean-green": "0, 170, 0",
        "warning-color":
          "color-mix(in srgb, var(--ocean-base) 50%, var(--ocean-light, white))",
        "ocean-base": "var(--ocean-dark)",
        "ocean-dark": "#008800",
      },
    });
    expect(resolveColorInTheme(value, "ocean", SUCCESS)).toBe("#00aa00");
    expect(resolveColorInTheme(value, "ocean", "var(--warning-color)")).toBe(
      "color-mix(in srgb, #008800 50%, var(--ocean-light, white))"
    );
  });

  it("returns CSS color names as hex", () => {
    const value = themes({
      ocean: { "success-color": "red", "error-color": "rgb(255 0 0 / 50%)" },
    });
    expect(resolveColorInTheme(value, "ocean", SUCCESS)).toBe("#ff0000");
    expect(resolveColorInTheme(value, "ocean", "var(--error-color)")).toBe(
      "rgb(255 0 0 / 50%)"
    );
  });

  it("stops at a reference the theme does not define", () => {
    const value = themes({ ocean: { "success-color": "var(--green-color)" } });
    expect(resolveColorInTheme(value, "ocean", SUCCESS)).toBe(
      "var(--green-color)"
    );
  });

  it("stops on a reference loop", () => {
    const value = themes({
      ocean: {
        "success-color": "var(--ocean-green)",
        "ocean-green": "var(--success-color)",
      },
    });
    expect(resolveColorInTheme(value, "ocean", SUCCESS)).toBe(SUCCESS);
  });

  it("stops on a reference that keeps growing", () => {
    const value = themes({
      ocean: {
        "success-color": "var(--ocean-green)",
        "ocean-green": "var(--ocean-green) var(--ocean-green)",
      },
    });
    expect(resolveColorInTheme(value, "ocean", SUCCESS)).toBe(SUCCESS);
  });

  it("keeps a color that is not a variable", () => {
    const value = themes({ ocean: { "success-color": "#00ff00" } });
    expect(resolveColorInTheme(value, "ocean", "#123456")).toBe("#123456");
  });
});
