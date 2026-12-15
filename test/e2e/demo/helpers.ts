import { expect, type Page } from "@playwright/test";
import type { ThemeSettings } from "../../../src/types";
import { NAVIGATION_TIMEOUT, PANEL_TIMEOUT, SHELL_TIMEOUT } from "../helpers";

export const DEMO_THEME_STORAGE_KEY = "demo_theme";

export const demoCardSelector = [
  "hui-tile-card",
  "hui-entity-card",
  "hui-glance-card",
  "hui-button-card",
  "hui-markdown-card",
].join(", ");

export const moreInfoCardSelector =
  "hui-tile-card, hui-entity-card, hui-button-card, hui-glance-card";

export async function waitForDemoReady(page: Page) {
  await expect(page.locator("ha-demo")).toBeAttached({
    timeout: NAVIGATION_TIMEOUT,
  });
  await expect(page.locator("#ha-launch-screen")).toBeHidden({
    timeout: NAVIGATION_TIMEOUT,
  });
}

export async function loadDemo(page: Page, path = "/") {
  await page.goto(path);
  await waitForDemoReady(page);
}

export async function reloadDemo(page: Page) {
  await page.reload();
  await waitForDemoReady(page);
}

export async function expectDemoDarkMode(page: Page, darkMode: boolean) {
  await expect
    .poll(
      () =>
        page.locator("ha-demo").evaluate((element) => {
          const demo = element as HTMLElement & {
            hass?: { themes?: { darkMode?: boolean } };
          };
          return demo.hass?.themes?.darkMode;
        }),
      { timeout: SHELL_TIMEOUT }
    )
    .toBe(darkMode);
}

export async function expectStoredDemoTheme(
  page: Page,
  expected: ThemeSettings
) {
  await expect
    .poll(
      () =>
        page.evaluate((storageKey) => {
          const storedTheme = localStorage.getItem(storageKey);
          return storedTheme ? (JSON.parse(storedTheme) as unknown) : null;
        }, DEMO_THEME_STORAGE_KEY),
      { timeout: SHELL_TIMEOUT }
    )
    .toEqual(expected);
}

export async function openDemoLibrary(page: Page) {
  // The rail on wide screens and the bottom bar on narrow screens both end
  // with the button that opens the Library.
  const libraryButton = page.locator("ha-navigation #nav-library");
  await expect(libraryButton).toBeVisible({ timeout: NAVIGATION_TIMEOUT });
  await libraryButton.click();
  await expect(page.locator("ha-panel-library")).toBeVisible({
    timeout: SHELL_TIMEOUT,
  });
}

export async function activateDemoLibraryPage(
  page: Page,
  name: string,
  urlPath: string
) {
  const link = page
    .locator("ha-panel-library")
    .getByRole("link", { name, exact: true });
  await expect(link).toBeVisible({ timeout: SHELL_TIMEOUT });
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/${urlPath}(?:/|$)`), {
    timeout: SHELL_TIMEOUT,
  });
}

export async function openEnergyDatePicker(page: Page) {
  await page.clock.setFixedTime(new Date("2026-11-20T12:00:00Z"));
  await loadDemo(page, "/#/energy/overview");
  const selector = page.locator("hui-energy-period-selector");
  await expect(selector).toBeVisible({ timeout: PANEL_TIMEOUT });
  await selector.locator(".date-range").click();
  const picker = page.locator("date-range-picker");
  await expect(picker).toBeVisible();
  return { selector, picker };
}
