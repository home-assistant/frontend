import { expect, test, type Locator, type Page } from "@playwright/test";
import { dump, load, YAML11_SCHEMA } from "js-yaml";
import type { LovelaceConfig } from "../../src/data/lovelace/config/types";
import { goToPanel } from "./app/src/helpers";
import { expectNoPageErrors, trackPageErrors } from "./helpers";

// Read the saved dashboard document over the same API a fresh panel uses.
// Reloading the test app itself would reset the in-memory mock connection.
const readDashboard = (page: Page) =>
  page.evaluate(() =>
    window.__mockHass.callWS<LovelaceConfig>({
      type: "lovelace/config",
      url_path: "lovelace",
      force: true,
    })
  );

const openNavigation = async (page: Page) => {
  await page.getByRole("button", { name: "Edit title" }).click();
  const dialog = page.locator("dialog-lovelace-dashboard-detail");
  await expect(
    dialog.getByRole("dialog", { name: "Cedar House" })
  ).toBeVisible();
  await dialog.getByRole("tab", { name: "Navigation" }).click();
  return {
    dialog,
    expand: dialog.getByRole("switch", {
      name: "Enlarge the tab bar when touched",
    }),
    confirm: dialog.getByRole("radio", {
      name: "Tabs that only display an icon",
    }),
    all: dialog.getByRole("radio", {
      name: "For all tabs - Tabs with icons and labels",
    }),
    opacity: dialog.getByRole("slider", { name: "Background opacity" }),
    reset: dialog.getByRole("button", { name: "Reset to defaults" }),
    update: dialog.getByRole("button", { name: "Update" }),
  };
};

// Large tabs reserve space for the arrows outside the scrollport.
const visibleTabCount = (group: Locator) =>
  group.evaluate((element) => {
    const clip = element
      .shadowRoot!.querySelector(".nav")!
      .getBoundingClientRect();
    return [...element.children].filter((item) => {
      const rect = item.getBoundingClientRect();
      return (
        rect.width &&
        rect.left >= clip.left - 0.5 &&
        rect.right <= clip.right + 0.5
      );
    }).length;
  });

// Sample the transient message in a single frame. Only its fill and the
// strength of the two matching glyph shadows should vary with the slider.
async function shadowStrength(message: Locator, opacity: number) {
  const style = await message.evaluate((el) => {
    const box = getComputedStyle(el);
    const text = getComputedStyle(el.querySelector("bdi")!);
    const icon = getComputedStyle(el.querySelector("ha-icon")!);
    return {
      fill: box.backgroundColor,
      shadow: text.textShadow,
      filter: icon.filter,
      stroke: text.webkitTextStrokeWidth,
      white: [text, icon].every(
        (s) => s.color === "rgb(255, 255, 255)" && s.opacity === "1"
      ),
      flat: [box, text, icon].every(
        (s) => s.boxShadow === "none" && s.outlineStyle === "none"
      ),
    };
  });
  expect(style).toMatchObject({ white: true, flat: true, stroke: "0px" });
  // Both rgba() and color(srgb ...) serialize alpha as a fourth component.
  const channels = (value: string) => value.match(/[\d.]+/g)!.map(Number);
  expect(channels(style.fill)[3] ?? 1).toBeCloseTo(opacity);
  const gray = style.shadow.match(/(?:rgba?|color)\([^)]+\)/)?.[0];
  expect(gray).toBeTruthy();
  const [r, g, b, alpha = 1] = channels(gray!);
  expect([g, b]).toEqual([r, r]);
  expect(style.shadow.replace(gray!, "").trim()).toBe("0px 1px 0px");
  expect(style.filter).toContain(gray!);
  expect(style.filter.replace(gray!, "")).toMatch(
    /^drop-shadow\(\s*0px 1px(?: 0px)?\s*\)$/
  );
  return alpha;
}

const openRawEditor = async (page: Page) => {
  await page.getByRole("button", { name: "Open dashboard menu" }).click();
  await page
    .getByRole("menuitem", { name: "Raw configuration editor" })
    .click();
  const editor = page.locator("hui-editor");
  const text = editor.locator("ha-yaml-editor");
  const code = text.locator(".cm-content");
  await expect(code).toBeVisible();
  return {
    text,
    close: editor.getByRole("button", { name: "Close", exact: true }),
    save: editor.getByRole("button", { name: "Save", exact: true }),
    replace: async (configuration: string) => {
      await code.click();
      await code.press("ControlOrMeta+a");
      await page.keyboard.insertText(configuration);
      await expect(text).toHaveJSProperty("yaml", configuration);
    },
  };
};

test.describe("Dashboard navigation settings", () => {
  let errors: ReturnType<typeof trackPageErrors>;
  test.beforeEach(async ({ page }) => {
    errors = trackPageErrors(page);
    await goToPanel(page, "/?scenario=navigation-3&edit=1#/lovelace/home");
    await expect(page.locator("hui-tile-card").first()).toBeVisible();
  });

  test.afterEach(() => {
    expectNoPageErrors(errors);
  });

  test("saves the GUI draft in dashboard YAML and restores the original dashboard on reset", async ({
    page,
  }) => {
    const original = await readDashboard(page);
    const { dialog, expand, confirm, update, reset } =
      await openNavigation(page);
    await expect(dialog.getByRole("radio", { name: "Small" })).toBeChecked();
    await expect(expand).not.toBeChecked();
    await expect(confirm).not.toBeChecked();
    await expect(update).toBeDisabled();
    await dialog.getByRole("radio", { name: "Medium" }).click();
    await dialog
      .getByText("Enlarge the tab bar when touched", { exact: true })
      .click();
    await confirm.click();
    await dialog.getByRole("tab", { name: "Settings" }).click();
    await dialog.getByRole("tab", { name: "Navigation" }).click();
    await expect(expand).toBeChecked();
    await expect(confirm).toBeChecked();
    expect(await readDashboard(page)).toEqual(original);
    await update.click();
    await expect(dialog.getByRole("dialog")).toBeHidden();
    const expected = {
      ...original,
      navigation: {
        size: "medium",
        expand_on_tap: true,
        show_tab_confirmation: true,
      },
    };
    expect(await readDashboard(page)).toEqual(expected);
    const raw = await openRawEditor(page);
    const yaml = await raw.text.evaluate((el) =>
      "yaml" in el && typeof el.yaml === "string" ? el.yaml : ""
    );
    expect(load(yaml, { schema: YAML11_SCHEMA })).toEqual(expected);
    await raw.close.click();
    await openNavigation(page);
    await reset.click();
    await update.click();
    await expect.poll(() => readDashboard(page)).toEqual(original);
  });

  test("rejects invalid raw settings, then loads a valid partial document in the GUI", async ({
    page,
  }) => {
    const original = await readDashboard(page);
    const raw = await openRawEditor(page);
    const initialYaml = dump(original, { schema: YAML11_SCHEMA, noRefs: true });
    await raw.replace(`navigation:\n  expand_on_tap: "false"\n${initialYaml}`);
    await raw.save.click();
    await expect(
      page.getByText(/Your configuration is not valid.*expand_on_tap/)
    ).toBeVisible();
    expect(await readDashboard(page)).toEqual(original);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await raw.replace(
      `navigation:\n  size: large\n  show_tab_confirmation: true\n${initialYaml}`
    );
    await raw.save.click();
    await expect(raw.save).toBeDisabled();
    await raw.close.click();
    const { dialog, expand, confirm, update } = await openNavigation(page);
    await expect(dialog.getByRole("radio", { name: "Large" })).toBeChecked();
    await expect(expand).not.toBeChecked();
    await expect(expand).toBeDisabled();
    await expect(confirm).toBeChecked();
    await dialog.getByRole("radio", { name: "Medium" }).click();
    await expand.press("Space");
    await expect(update).toBeEnabled();
    await dialog.getByRole("radio", { name: "Large" }).click();
    await expect(expand).toBeDisabled();
    await expect(
      dialog.getByText("The tab bar is already at its largest size.")
    ).toBeVisible();
    await dialog.getByRole("radio", { name: "Small" }).click();
    await expect(expand).toBeChecked();
    await expand.press("Space");
    await dialog.getByRole("radio", { name: "Large" }).click();
    await expect(update).toBeDisabled();
    await page.keyboard.press("Escape");
    expect(await readDashboard(page)).toEqual({
      ...original,
      navigation: { size: "large", show_tab_confirmation: true },
    });
    await page.getByRole("button", { name: "Done", exact: true }).click();
    const home = page
      .locator("hui-root")
      .getByRole("tab", { name: "Overview" });
    await expect
      .poll(() => home.boundingBox())
      .toMatchObject({ width: 96, height: 80 });
  });

  test("migrates old settings without rewriting YAML extensions or a precise opacity", async ({
    page,
  }) => {
    const original = await readDashboard(page);
    const raw = await openRawEditor(page);
    const style = {
      confirmation_scale: 1.25,
      confirmation_opacity: 0.72,
      extension: "kept",
    };
    await raw.replace(
      dump(
        {
          ...original,
          navigation: { ...style, size: "default", inherit_preferences: false },
        },
        { schema: YAML11_SCHEMA, noRefs: true }
      )
    );
    await raw.save.click();
    await expect(raw.save).toBeDisabled();
    await raw.close.click();
    const { dialog, update, all } = await openNavigation(page);
    await expect(dialog.getByRole("radio", { name: "Small" })).toBeChecked();
    await expect(update).toBeDisabled();
    await all.click();
    await expect(dialog.getByText("72%", { exact: true })).toBeVisible();
    await update.click();
    await expect
      .poll(() => readDashboard(page))
      .toEqual({
        ...original,
        navigation: {
          ...style,
          show_tab_confirmation: "all",
        },
      });
    await page.getByRole("button", { name: "Done", exact: true }).click();
    const root = page.locator("hui-root");
    await root.getByRole("tab", { name: "Living room" }).click();
    const message = root.locator(".tab-confirmation");
    await expect(message).toHaveText("Living room");
    await expect(message).toHaveCSS("padding-top", "20px");
    await expect(message).toHaveCSS("background-color", /0\.72/);
    const edit = root.getByRole("button", { name: "Edit dashboard" });
    if (await edit.isVisible()) {
      await edit.click();
    } else {
      await root.getByRole("button", { name: "Open dashboard menu" }).click();
      await root.getByRole("menuitem", { name: "Edit dashboard" }).click();
    }
    const next = await openNavigation(page);
    await next.reset.click();
    await next.update.click();
    await expect
      .poll(() => readDashboard(page))
      .toEqual({
        ...original,
        navigation: { confirmation_scale: 1.25, extension: "kept" },
      });
  });

  test("uses a local draft in both previews and restores focus and scroll on exit", async ({
    page,
  }) => {
    const original = await readDashboard(page);
    const url = page.url();
    const { dialog, all, update } = await openNavigation(page);
    await dialog.getByRole("radio", { name: "Medium" }).click();
    await all.click();
    const sample = dialog.locator("hui-navigation-preview .strip hui-root");
    await sample.getByRole("tab", { name: "Overview" }).click();
    await expect(sample.locator(".tab-confirmation")).toHaveText("Overview");
    const enter = dialog.getByRole("button", { name: "Full-size preview" });
    const scroll = () =>
      dialog
        .locator("ha-dialog .body.ha-scrollbar")
        .evaluate((el) => el.scrollTop);
    await enter.scrollIntoViewIfNeeded();
    const initialScroll = await scroll();
    await enter.click();
    const full = dialog.getByRole("dialog", { name: "Full-size preview" });
    const initial = full.getByRole("tab", { name: "Overview" });
    await expect
      .poll(() => initial.boundingBox())
      .toMatchObject({ width: 68, height: 64 });
    await full.getByRole("tab", { name: "Living room" }).click();
    await expect(full.locator(".tab-confirmation")).toHaveText("Living room");
    await expect(page).toHaveURL(url);
    expect(await readDashboard(page)).toEqual(original);
    await page.keyboard.press("Escape");
    await expect(enter).toBeFocused();
    expect(Math.abs((await scroll()) - initialScroll)).toBeLessThanOrEqual(1);
    await expect(all).toBeChecked();
    await expect(update).toBeEnabled();
    await enter.click();
    await full.getByRole("button", { name: "Exit preview" }).click();
    await expect(enter).toBeFocused();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    expect(await readDashboard(page)).toEqual(original);
    await expect(page).toHaveURL(url);
  });

  test("the dashboard and the full preview show the same tabs at the predicted size", async ({
    page,
  }) => {
    await goToPanel(page, "/?scenario=navigation-8&edit=1#/lovelace/home");
    const { dialog, update } = await openNavigation(page);
    await dialog.getByRole("radio", { name: "Large" }).click();
    const count = dialog.locator(".mini .caption [role=status]");
    const width = dialog.locator(
      "hui-navigation-preview .measure ha-tab-group-tab[data-path=home]"
    );
    await expect
      .poll(() => width.boundingBox())
      .toMatchObject({ width: 96, height: 80 });
    // The tab size updates before the arrows take up space. Wait for the
    // preview to count the tabs that fit after the gutters are in place.
    const predicted = await visibleTabCount(
      dialog.locator(".mini .measure ha-tab-group.gutters")
    );
    await expect(count).toHaveText(
      new RegExp(`^${predicted} of 8 tabs visible`)
    );
    await dialog.getByRole("button", { name: "Full-size preview" }).click();
    const full = dialog.getByRole("dialog", { name: "Full-size preview" });
    const selectors = "ha-tab-group-tab[data-path]";
    const tabs = full.locator(selectors);
    await expect(tabs).toHaveCount(8);
    await expect
      .poll(() => tabs.first().boundingBox())
      .toMatchObject({ width: 96, height: 80 });
    const names = await tabs.evaluateAll((items) =>
      items.map((item) => item.getAttribute("aria-label"))
    );
    await full.getByRole("button", { name: "Exit preview" }).click();
    await update.click();
    await expect(dialog).toBeHidden();
    await page.getByRole("button", { name: "Done", exact: true }).click();
    const real = page.locator("hui-root").first();
    const actual = real.locator(selectors);
    await expect(actual).toHaveCount(8);
    expect(
      await actual.evaluateAll((items) =>
        items.map((item) => item.getAttribute("aria-label"))
      )
    ).toEqual(names);
    await expect
      .poll(() => actual.first().boundingBox())
      .toMatchObject({ width: 96, height: 80 });
    await expect
      .poll(() => visibleTabCount(real.locator("ha-tab-group").first()))
      .toBe(predicted);
  });

  test.describe("Touching the editor labels", () => {
    test.use({ hasTouch: true });

    test("a tap directly on the Navigation label opens dashboard settings", async ({
      page,
    }) => {
      await page.getByRole("button", { name: "Edit title" }).tap();
      const dialog = page.locator("dialog-lovelace-dashboard-detail");
      await dialog.getByRole("tab", { name: "Navigation" }).tap();
      await expect(dialog.getByRole("radio", { name: "Never" })).toBeChecked();
    });

    test("touching labels and the opacity track updates a reversible draft", async ({
      page,
    }) => {
      const original = await readDashboard(page);
      const { dialog, expand, confirm, opacity, reset, update } =
        await openNavigation(page);
      const preview = dialog.getByRole("button", {
        name: "Preview",
        exact: true,
      });
      await expect(preview).toBeHidden();
      await expect(opacity).toBeHidden();
      await dialog
        .getByText("Enlarge the tab bar when touched", { exact: true })
        .tap();
      await expect(expand).toBeChecked();
      await dialog
        .getByText("Tabs that only display an icon", { exact: true })
        .tap();
      await expect(confirm).toBeChecked();
      await expect(opacity).toHaveAttribute("aria-valuenow", "85");
      const track = dialog.locator("ha-slider #track");
      await track.scrollIntoViewIfNeeded();
      const box = await track.boundingBox();
      expect(box).not.toBeNull();
      const { x, y, width, height } = box!;
      const message = dialog.locator(".strip .tab-confirmation:visible");
      await page.touchscreen.tap(x + 1, y + height / 2);
      await expect(opacity).toHaveAttribute("aria-valuenow", "10");
      const low = await shadowStrength(message, 0.1);
      await page.touchscreen.tap(x + width - 1, y + height / 2);
      await expect(opacity).toHaveAttribute("aria-valuenow", "100");
      const high = await shadowStrength(message, 1);
      expect(high).toBeGreaterThan(0);
      expect(low).toBeGreaterThan(high);
      await opacity.press("ArrowLeft");
      await expect(opacity).toHaveAttribute("aria-valuetext", "95%");
      await dialog.getByText("Never", { exact: true }).tap();
      await expect(opacity).toBeHidden();
      await confirm.tap();
      await expect(opacity).toHaveAttribute("aria-valuenow", "95");
      await preview.tap();
      await expect(message).toHaveText("Overview");
      await reset.tap();
      await expect(update).toBeDisabled();
      await confirm.tap();
      await expect(opacity).toHaveAttribute("aria-valuenow", "85");
      expect(await readDashboard(page)).toEqual(original);
    });
  });
});
