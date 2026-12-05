/**
 * E2E tests for the HA gallery (port 8100).
 *
 * Each component page is tested by navigating to its hash and asserting that
 * the demo content renders without JS errors and the page element is visible.
 *
 * Run with:
 *   pnpm test:e2e:gallery
 */
import { test, expect } from "@playwright/test";
import type {} from "../../gallery/src/components/demo-card";
import type { HaStateContentPicker } from "../../src/components/entity/ha-entity-state-content-picker";
import type { MockHomeAssistant } from "../../src/fake_data/provide_hass";
import {
  expectNoPageErrors,
  QUICK_TIMEOUT,
  SHELL_TIMEOUT,
  trackPageErrors,
} from "./helpers";
import {
  defineGallerySmokeTests,
  expectGalleryDemoElement,
  galleryLocator,
  getGalleryDemo,
  goToGalleryHome,
  GALLERY_SHELL_IGNORED_PAGE_ERRORS,
} from "./gallery/helpers";
import { componentPages, lovelacePages, moreInfoPages } from "./gallery/pages";

test.describe("Gallery shell", () => {
  test("page loads and ha-gallery mounts", async ({ page }) => {
    const errors = trackPageErrors(page);

    await goToGalleryHome(page);

    expectNoPageErrors(errors, undefined, GALLERY_SHELL_IGNORED_PAGE_ERRORS);
  });

  test("sidebar renders navigation links", async ({ page }) => {
    await goToGalleryHome(page);
    await expect(galleryLocator(page, "ha-drawer")).toBeAttached({
      timeout: QUICK_TIMEOUT,
    });
  });
});

defineGallerySmokeTests("Components", "components", componentPages);
defineGallerySmokeTests("More-info dialogs", "more-info", moreInfoPages);
defineGallerySmokeTests("Lovelace cards", "lovelace", lovelacePages);

test.describe("Component interactions", () => {
  test("ha-alert renders all four types", async ({ page }) => {
    const demo = await getGalleryDemo(page, "components/ha-alert");

    // The demo uses property binding (.alertType) not attribute binding, so we
    // verify that multiple ha-alert elements are present.
    const alerts = demo.locator("ha-alert");
    await expect(alerts.nth(3)).toBeAttached({ timeout: QUICK_TIMEOUT });
  });

  test("ha-button renders primary action button", async ({ page }) => {
    const demo = await getGalleryDemo(page, "components/ha-button");

    await expectGalleryDemoElement(demo, "ha-button, mwc-button");
  });

  test("ha-control-slider can be found in DOM", async ({ page }) => {
    const demo = await getGalleryDemo(page, "components/ha-control-slider");

    await expectGalleryDemoElement(demo, "ha-control-slider");
  });

  test("ha-form renders schema-driven fields", async ({ page }) => {
    const demo = await getGalleryDemo(page, "components/ha-form");

    await expectGalleryDemoElement(demo, "ha-form");
  });

  test("tile-card renders entity state", async ({ page }) => {
    const demo = await getGalleryDemo(page, "lovelace/tile-card");

    await expectGalleryDemoElement(demo, "hui-tile-card");
  });

  test("tile-card edits entity state content", async ({ page }) => {
    const demo = await getGalleryDemo(page, "lovelace/tile-card");
    const editor = demo.locator("hui-tile-card-editor");
    await editor.getByRole("button", { name: "Content", exact: true }).click();
    const picker = editor.locator("ha-entity-state-content-picker");
    const values = () =>
      picker.evaluate((element: HaStateContentPicker) => element.value);
    const initial = ["state", { entity: "sensor.kitchen_light_power" }];
    await expect(picker.locator("ha-assist-chip")).toHaveCount(1);
    await picker.getByRole("button", { name: "Add", exact: true }).click();
    await expect(picker.locator("ha-picker-combo-box")).toHaveJSProperty(
      "shown",
      true
    );
    await page.getByRole("textbox").fill("unit_of_measurement");
    await expect(
      picker.getByRole("option", { name: /Custom attribute/ })
    ).toBeVisible();
    await page.getByRole("textbox").press("Enter");
    await expect.poll(values).toEqual([...initial, "unit_of_measurement"]);
    await picker
      .locator("ha-input-chip")
      .last()
      .getByRole("button", { name: /Remove/ })
      .click();
    await expect.poll(values).toEqual(initial);
    await picker.getByRole("button", { name: "Add", exact: true }).click();
    await picker
      .getByRole("option", { name: "Add entity", exact: true })
      .click();
    const dialog = demo.locator("dialog-form");
    await dialog
      .locator("ha-selector-entity")
      .getByRole("button")
      .first()
      .click();
    await page.getByRole("textbox").fill("climate.thermostat");
    await dialog
      .locator("ha-selector-entity")
      .getByText("Thermostat", { exact: true })
      .click();
    await dialog
      .locator("ha-selector-attribute")
      .getByRole("button")
      .first()
      .click();
    await expect(
      dialog
        .locator("ha-selector-attribute")
        .getByRole("option", { name: /current.temperature/i })
    ).toBeVisible();
    await expect(
      dialog.locator("ha-selector-attribute").getByRole("option", {
        name: /friendly.name|hvac.modes|min.temp|max.temp/i,
      })
    ).toHaveCount(0);
    await page.getByRole("textbox").fill("current_temperature");
    await dialog
      .locator("ha-selector-attribute")
      .getByRole("option")
      .first()
      .click();
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
    await expect(dialog).toBeHidden();

    await expect
      .poll(values)
      .toEqual([
        ...initial,
        { entity: "climate.thermostat", attribute: "current_temperature" },
      ]);

    await picker
      .locator("ha-input-chip")
      .last()
      .getByRole("button", {
        name: "Thermostat · Current temperature",
        exact: true,
      })
      .click();
    await dialog
      .locator("ha-selector-attribute")
      .getByRole("button", { name: "Clear", exact: true })
      .click();
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect
      .poll(values)
      .toEqual([...initial, { entity: "climate.thermostat" }]);

    await picker
      .locator("ha-input-chip")
      .last()
      .getByRole("button", { name: /Remove/ })
      .click();
    await expect.poll(values).toEqual(initial);
  });

  test("tile-card updates when only secondary content changes", async ({
    page,
  }) => {
    const demo = await getGalleryDemo(page, "lovelace/tile-card");
    const card = demo.locator("demo-card").filter({
      has: page.getByRole("heading", {
        name: /^House electricity: power and energy today/,
      }),
    });
    const content = card.locator('span[slot="secondary"]');
    await expect(content).toContainText("8.6");
    await card.evaluate((element: HTMLElementTagNameMap["demo-card"]) => {
      const state = element.hass.states["sensor.house_energy_today"];
      // Only the source entity changes; the primary power state is untouched.
      const mock = element.hass as MockHomeAssistant;
      mock.updateStates({ [state.entity_id]: { ...state, state: "12.5" } });
    });
    await expect(content).toContainText("12.5");
    await expect(content).toContainText("1,250");
    await expect(content).toContainText("kWh");
  });

  test("tile-card keeps secondary name attributes separate from its name", async ({
    page,
  }) => {
    const demo = await getGalleryDemo(page, "lovelace/tile-card");
    const preview = demo.locator(".editor demo-card");
    await preview.evaluate((element: HTMLElementTagNameMap["demo-card"]) => {
      const mock = element.hass as MockHomeAssistant;
      const source = mock.states["sensor.house_energy_today"];
      mock.updateStates({
        [source.entity_id]: {
          ...source,
          attributes: { ...source.attributes, name: "Energy meter" },
        },
      });
    });
    await demo.locator("hui-tile-card-editor").evaluate((editor) => {
      editor.dispatchEvent(
        new CustomEvent("config-changed", {
          bubbles: true,
          composed: true,
          detail: {
            config: {
              type: "tile",
              entity: "sensor.house_power",
              name: "House electricity override",
              state_content: [
                { entity: "sensor.house_energy_today", attribute: "name" },
              ],
            },
          },
        })
      );
    });
    await expect(preview.locator('span[slot="secondary"]')).toHaveText(
      "Energy meter"
    );
  });

  test("tile-card treats explicitly selected attributes as attributes", async ({
    page,
  }) => {
    const demo = await getGalleryDemo(page, "lovelace/tile-card");
    const preview = demo.locator(".editor demo-card");
    await preview.evaluate((element: HTMLElementTagNameMap["demo-card"]) => {
      const mock = element.hass as MockHomeAssistant;
      const source = mock.states["sensor.house_energy_today"];
      mock.updateStates({
        [source.entity_id]: {
          ...source,
          attributes: {
            ...source.attributes,
            state: "Meter state attribute",
            name: "Energy meter",
            "entity-id": "Meter ID attribute",
          },
        },
      });
    });
    await demo.locator("hui-tile-card-editor").evaluate((editor) => {
      editor.dispatchEvent(
        new CustomEvent("config-changed", {
          bubbles: true,
          composed: true,
          detail: {
            config: {
              type: "tile",
              entity: "sensor.house_energy_today",
              name: "House electricity override",
              state_content: [
                "state",
                { entity: "sensor.house_energy_today", attribute: "state" },
                { entity: "sensor.house_energy_today", attribute: "name" },
                { entity: "sensor.house_energy_today", attribute: "entity-id" },
              ],
            },
          },
        })
      );
    });
    await expect(preview.locator('span[slot="secondary"]')).toHaveText(
      "8.6 kWh · Meter state attribute · Energy meter · Meter ID attribute"
    );
  });

  test("more-info light renders controls", async ({ page }) => {
    const demo = await getGalleryDemo(page, "more-info/light");

    await expectGalleryDemoElement(
      demo,
      "ha-control-slider, ha-more-info-light, more-info-content",
      SHELL_TIMEOUT
    );
  });

  test("ha-gauge renders a gauge element", async ({ page }) => {
    await getGalleryDemo(page, "components/ha-gauge");

    // ha-gauge page is markdown-based; gauge elements render in the description area.
    await expect(galleryLocator(page, "ha-gauge").first()).toBeAttached({
      timeout: QUICK_TIMEOUT,
    });
  });

  test("ha-switch toggles state on click", async ({ page }) => {
    const demo = await getGalleryDemo(page, "components/ha-switch");

    // Find the first interactive (non-disabled) switch. Pull its checked state
    // from the property because ha-switch toggles via property, not attribute.
    const switchEl = demo.locator("ha-switch:not([disabled])").first();
    await expect(switchEl).toBeAttached({ timeout: QUICK_TIMEOUT });

    const before = await switchEl.evaluate(
      (el: HTMLElement & { checked?: boolean }) => el.checked === true
    );
    await switchEl.click();
    await expect
      .poll(
        () =>
          switchEl.evaluate(
            (el: HTMLElement & { checked?: boolean }) => el.checked === true
          ),
        { timeout: QUICK_TIMEOUT }
      )
      .toBe(!before);
  });
});
