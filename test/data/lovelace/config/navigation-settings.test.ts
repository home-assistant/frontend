import { dump, load, YAML11_SCHEMA } from "js-yaml";
import { assert, is, type } from "superstruct";
import { describe, expect, it } from "vitest";
import {
  navigationConfigFromForm,
  navigationSizes,
  resolveNavigationSettings,
} from "../../../../src/data/lovelace/config/navigation-settings";
import { navigationStruct } from "../../../../src/panels/lovelace/editor/structs/navigation-struct";

const defaults = {
  size: "small",
  expand_on_tap: false,
  show_tab_confirmation: false,
  confirmation_opacity: 0.85,
  confirmation_scale: 1,
} as const;

describe("Lovelace navigation settings", () => {
  it("leaves unconfigured dashboards unchanged", () => {
    expect(resolveNavigationSettings()).toEqual(defaults);
    expect(resolveNavigationSettings({})).toEqual(defaults);
    expect(navigationConfigFromForm(defaults)).toBeUndefined();
    expect(is(undefined, navigationStruct)).toBe(true);
    expect(is({}, navigationStruct)).toBe(true);
  });

  it.each(navigationSizes)(
    "round trips the independent enlargement and confirmation options at %s",
    (size) => {
      for (const expand of [true, false]) {
        for (const confirm of [false, true, "all"] as const) {
          const settings = {
            ...defaults,
            size,
            expand_on_tap: expand,
            show_tab_confirmation: confirm,
          };
          const config = navigationConfigFromForm(settings);
          const options = { schema: YAML11_SCHEMA };
          const parsed = load(
            dump({ navigation: config, views: [] }, options),
            options
          );
          assert(parsed, type({ navigation: navigationStruct }));
          expect(resolveNavigationSettings(parsed.navigation)).toEqual(
            settings
          );
        }
      }
    }
  );

  it("omits redundant defaults and retains the chosen opacity while confirmation is off", () => {
    const config = { size: "medium", confirmation_opacity: 0.65 } as const;
    expect(navigationConfigFromForm(resolveNavigationSettings(config))).toEqual(
      config
    );
    expect(
      navigationConfigFromForm(
        { ...defaults, show_tab_confirmation: true },
        config
      )
    ).toEqual({ show_tab_confirmation: true });
  });

  it("loads the old size and ignores obsolete inheritance on each dashboard", () => {
    const original = Object.freeze({
      size: "default",
      inherit_preferences: false,
      expand_on_tap: true,
      show_tab_confirmation: true,
    });
    expect(is(original, navigationStruct)).toBe(true);
    const settings = resolveNavigationSettings(original);
    expect(settings).toEqual({
      ...defaults,
      expand_on_tap: true,
      show_tab_confirmation: true,
    });
    expect(navigationConfigFromForm(settings, original)).toEqual({
      expand_on_tap: true,
      show_tab_confirmation: true,
    });
    expect(navigationConfigFromForm(defaults, original)).toBeUndefined();
    expect(resolveNavigationSettings()).toEqual(defaults);
  });

  it.each([0, 0.05, 0.099])(
    "clamps legacy opacity %s on load and requires the new minimum on save",
    (opacity) => {
      const original = { confirmation_opacity: opacity };
      expect(is(original, navigationStruct)).toBe(false);
      const settings = resolveNavigationSettings(original);
      expect(settings).toEqual({ ...defaults, confirmation_opacity: 0.1 });
      expect(navigationConfigFromForm(settings, original)).toEqual({
        confirmation_opacity: 0.1,
      });
    }
  );

  it.each([
    { confirmation_opacity: 0.1, confirmation_scale: 0.5 },
    { confirmation_opacity: 0.87, confirmation_scale: 1.25 },
    { confirmation_opacity: 1, confirmation_scale: 2 },
  ])("preserves valid YAML precision and limits for %o", (config) => {
    expect(is(config, navigationStruct)).toBe(true);
    const settings = resolveNavigationSettings(config);
    expect(settings).toEqual({ ...defaults, ...config });
    expect(navigationConfigFromForm(settings, config)).toEqual(config);
  });

  it.each([
    { value: { confirmation_opacity: -0.1 } },
    { value: { confirmation_opacity: 1.01 } },
    { value: { confirmation_opacity: NaN } },
    { value: { confirmation_opacity: "0.8" } },
    { value: { confirmation_scale: Infinity } },
    { value: { confirmation_scale: 0.49 } },
    { value: { confirmation_scale: 2.01 } },
    { value: { confirmation_scale: "large" } },
    { value: { show_tab_confirmation: "everything" } },
    { value: null },
    { value: false },
    { value: [] },
    { value: "large" },
    { value: { size: "huge" } },
    { value: { expand_on_tap: "true" } },
    { value: { show_tab_confirmation: 1 } },
  ])(
    "rejects invalid raw editor input $value and ignores it in file mode",
    ({ value }) => {
      expect(is(value, navigationStruct)).toBe(false);
      expect(resolveNavigationSettings(value)).toEqual(defaults);
    }
  );

  it("keeps valid fields when repairing malformed YAML", () => {
    const config = Object.freeze({
      size: "medium",
      show_tab_confirmation: "all",
      confirmation_scale: -1,
      confirmation_opacity: 7,
    });
    const settings = resolveNavigationSettings(config);
    expect(settings).toEqual({
      ...defaults,
      size: "medium",
      show_tab_confirmation: "all",
    });
    expect(navigationConfigFromForm(settings, config)).toEqual({
      size: "medium",
      show_tab_confirmation: "all",
    });
  });

  it("preserves YAML-only scale and unrecognized fields through edits and resets", () => {
    const custom = { confirmation_scale: 1.5, extra: { label: "Room" } };
    const original = Object.freeze({
      ...custom,
      size: "large",
      show_tab_confirmation: "all",
      confirmation_opacity: 1,
    } as const);
    expect(is(original, navigationStruct)).toBe(true);
    const settings = resolveNavigationSettings(original);
    expect(
      navigationConfigFromForm({ ...settings, expand_on_tap: true }, original)
    ).toEqual({ ...original, expand_on_tap: true });
    const reset = navigationConfigFromForm(defaults, original);
    expect(reset).toEqual(custom);
    expect(resolveNavigationSettings(reset)).toEqual({
      ...defaults,
      confirmation_scale: 1.5,
    });
  });
});
