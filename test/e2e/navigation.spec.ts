import { expect, test, type Locator, type Page } from "@playwright/test";
import { appSidebarConfig, goToPanel } from "./app/src/helpers";
import { expectNoPageErrors, trackPageErrors } from "./helpers";

async function openDashboard(page: Page, query: string, view = "home") {
  await goToPanel(page, `/?scenario=navigation-${query}#/lovelace/${view}`);
  const root = page.locator("hui-root").first();
  await expect(root.locator("hui-tile-card").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return root;
}

const bar = (root: Locator) => root.locator(".header ha-tab-group");

async function editNavigation(page: Page, root: Locator) {
  const edit = root.getByRole("button", {
    name: "Edit dashboard",
    exact: true,
  });
  if (await edit.isVisible()) {
    await edit.click();
  } else {
    await root.getByRole("button", { name: "Open dashboard menu" }).click();
    await root.getByRole("menuitem", { name: "Edit dashboard" }).click();
  }
  await root.getByRole("button", { name: "Edit title", exact: true }).click();
  const dialog = page.locator("dialog-lovelace-dashboard-detail");
  await dialog.getByRole("tab", { name: "Navigation", exact: true }).click();
  return dialog;
}

async function applyNavigation(dialog: Locator, root: Locator) {
  await dialog.getByRole("button", { name: "Update", exact: true }).click();
  await expect(dialog).toBeHidden();
  await root.getByRole("button", { name: "Done", exact: true }).click();
}

async function box(locator: Locator) {
  await expect(locator).toBeVisible();
  const rect = await locator.boundingBox();
  expect(rect).not.toBeNull();
  return rect!;
}

// Use browser coordinates, without locator actionability retries or automatic
// scrolling, so a dead corner or an overlapping control really fails the test.
function pointAt(page: Page, touch: boolean, x: number, y: number) {
  return touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
}

// Playwright exposes taps only. Send a continuous gesture to Chromium for
// swipes and handle drags, letting the browser perform hit testing.
async function dragAcross(
  page: Page,
  touch: boolean,
  x: number,
  y: number,
  end: number
) {
  const steps = Math.ceil(Math.abs(end - x) / 16);
  if (!touch) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(end, y, { steps });
    await page.mouse.up();
    return;
  }
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    for (let step = 1; step <= steps; step++) {
      // eslint-disable-next-line no-await-in-loop -- one ordered gesture
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x + ((end - x) * step) / steps, y }],
      });
    }
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  } finally {
    await session.detach();
  }
}

async function expectContentBelowHeader(root: Locator) {
  await expect
    .poll(async () => {
      const header = await box(root.locator(".header"));
      const view = await box(root.locator("hui-view-container > hui-view"));
      return view.y - (header.y + header.height);
    })
    .toBeGreaterThanOrEqual(0);
}

// An outline can be present but hidden by the scroller. Check its actual
// extent together with the icon and each line of a wrapped label.
async function expectFocusedTab(tab: Locator) {
  await expect(tab).toBeFocused();
  await expect(tab).toHaveAttribute("aria-selected", "true");
  await expect(tab).toBeInViewport({ ratio: 0.99 });
  const base = tab.locator('[part~="tab"]');
  await expect(base).toHaveCSS("outline-style", "solid");
  const inset = await base.evaluate((el) => {
    const style = getComputedStyle(el);
    return parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
  });
  expect(inset).toBeLessThanOrEqual(0);
  const clipped = await tab.evaluate((el) => {
    const target = el.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(el);
    return Array.from(range.getClientRects()).some(
      (part) =>
        part.width > 0 &&
        part.height > 0 &&
        (part.left < target.left - 1 ||
          part.right > target.right + 1 ||
          part.top < target.top - 1 ||
          part.bottom > target.bottom + 1)
    );
  });
  expect(clipped).toBe(false);
}

test.describe("Dashboard navigation", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  let errors: ReturnType<typeof trackPageErrors>;

  test.beforeEach(({ page }) => {
    errors = trackPageErrors(page);
  });

  test.afterEach(() => {
    expectNoPageErrors(errors);
  });

  for (const [size, width, height] of [
    ["medium", 68, 64],
    ["large", 96, 80],
  ] as const) {
    test(`${size} routes centers, corners and edges but ignores gaps`, async ({
      page,
      hasTouch,
    }) => {
      const root = await openDashboard(page, `3&navSize=${size}`);
      const tabs = bar(root).getByRole("tab");
      await expect(tabs).toHaveCount(3);
      await expectContentBelowHeader(root);

      // Alternate between different tabs at every point. Otherwise a tap
      // that misses the already active tab would look like a successful hit.
      /* eslint-disable no-await-in-loop -- each hit changes the active view */
      for (const vertical of [0, 0.5, 1]) {
        for (const horizontal of [0, 0.5, 1]) {
          for (const index of [1, 2, 0]) {
            const tab = tabs.nth(index);
            const rect = await box(tab);
            expect(rect.width).toBeGreaterThanOrEqual(width);
            expect(rect.height).toBeGreaterThanOrEqual(height);
            const x = rect.x + 2 + horizontal * (rect.width - 4);
            const y = rect.y + 2 + vertical * (rect.height - 4);
            await pointAt(page, !!hasTouch, x, y);
            await expect(tab, `tab ${index} at (${x}, ${y})`).toHaveAttribute(
              "aria-selected",
              "true"
            );
          }
        }
      }

      /* eslint-enable no-await-in-loop */
      const second = await box(tabs.nth(1));
      const third = await box(tabs.nth(2));
      const boundary = second.x + second.width;
      expect(third.x - boundary).toBeGreaterThanOrEqual(4);
      await pointAt(
        page,
        !!hasTouch,
        (boundary + third.x) / 2,
        second.y + second.height / 2
      );
      await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
      await expect(page).toHaveURL(/#\/lovelace\/home$/);
      await page.goBack();
      await expect(page).toHaveURL(/#\/lovelace\/kitchen$/);
    });
  }

  test("switching sizes keeps the current view and restores the original geometry", async ({
    page,
  }) => {
    const root = await openDashboard(page, "8");
    const tabs = bar(root).getByRole("tab");
    await tabs.nth(1).click();
    await expect(page).toHaveURL(/#\/lovelace\/living-room$/);
    const original = await box(tabs.first());
    const changeSize = async (name: string, width: number, height: number) => {
      const dialog = await editNavigation(page, root);
      await dialog.getByRole("radio", { name, exact: true }).click();
      await applyNavigation(dialog, root);
      await expect
        .poll(() => tabs.first().boundingBox())
        .toMatchObject({
          width,
          height,
        });
      await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
      await expect(page).toHaveURL(/#\/lovelace\/living-room$/);
      await expectContentBelowHeader(root);
    };
    await changeSize("Medium", 68, 64);
    await changeSize("Large", 96, 80);
    await changeSize("Small", original.width, original.height);
  });

  test("dashboard settings keep enlargement and confirmation independent until reset", async ({
    page,
  }) => {
    const root = await openDashboard(page, "8&expand=1&confirm=1", "kitchen");
    const dialog = await editNavigation(page, root);
    const expand = dialog.getByRole("switch", {
      name: "Enlarge the tab bar when touched",
    });
    const icons = dialog.getByRole("radio", {
      name: "Tabs that only display an icon",
    });
    const never = dialog.getByRole("radio", { name: "Never" });
    await expect(expand).toBeChecked();
    await expect(icons).toBeChecked();
    await expand.press("Space");
    await expect(expand).not.toBeChecked();
    await expect(icons).toBeChecked();
    await never.click();
    await expand.press("Space");
    await applyNavigation(dialog, root);
    await editNavigation(page, root);
    await expect(expand).toBeChecked();
    await expect(never).toBeChecked();
    await dialog.getByRole("button", { name: "Reset to defaults" }).click();
    await expect(expand).not.toBeChecked();
    await expect(never).toBeChecked();
    await applyNavigation(dialog, root);
    await expect(page).toHaveURL(/#\/lovelace\/kitchen$/);
  });

  test("only accessible top-level views reach the preview and its measuring strip", async ({
    page,
  }) => {
    const root = await openDashboard(page, "visibility", "home");
    const dialog = await editNavigation(page, root);
    const mini = dialog.locator("hui-navigation-preview.mini");
    await expect(mini.locator(".strip ha-tab-group-tab")).toHaveCount(3);
    await expect(
      mini.locator(
        '[data-path="restricted"], [data-path="details"], [data-path="hidden"]'
      )
    ).toHaveCount(0);
    await dialog.getByRole("button", { name: "Full-size preview" }).click();
    const full = dialog.locator("hui-navigation-preview[full]");
    await expect(full.getByRole("tab")).toHaveCount(3);
    await full.getByRole("tab", { name: "Kitchen" }).click();
    await expect(full.getByRole("tab", { name: "Kitchen" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    await expect(page).toHaveURL(/#\/lovelace\/home$/);
    await page.keyboard.press("Escape");
    await expect(mini).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(
      bar(root).getByRole("tab", { name: "Overview" })
    ).toHaveAttribute("aria-selected", "true");
  });

  test("overflow arrows scroll both ways without changing views", async ({
    page,
    hasTouch,
  }) => {
    const root = await openDashboard(page, "20&navSize=large");
    const group = bar(root);
    const nav = group.locator(".nav");
    const scrollLeft = () => nav.evaluate((el) => el.scrollLeft);
    const pressArrow = async (edge: "end" | "start") => {
      const button = group.locator(`[part~=scroll-button-${edge}] button`);
      const rect = await box(button);
      expect(rect.width).toBeGreaterThanOrEqual(80);
      expect(rect.height).toBeGreaterThanOrEqual(80);
      await pointAt(page, !!hasTouch, rect.x + 3, rect.y + 3);
    };
    await expect(group.locator("[part~=scroll-button-end]")).toBeVisible();
    const width = await nav.evaluate((el) => el.clientWidth);
    await pressArrow("end");
    await expect.poll(scrollLeft).toBeGreaterThanOrEqual(width - 1);
    await pressArrow("start");
    await expect.poll(scrollLeft).toBeLessThanOrEqual(1);
    await expect(page).toHaveURL(/#\/lovelace\/home$/);
  });

  test("scrolling across a tab does not select it", async ({
    page,
    hasTouch,
  }) => {
    const root = await openDashboard(page, "20&navSize=large");
    const group = bar(root);
    const nav = group.locator(".nav");
    await expect(group.locator("[part~=scroll-button-end]")).toBeVisible();
    const tab = await box(group.getByRole("tab", { name: "Kitchen" }));
    const x = tab.x + tab.width / 2;
    const y = tab.y + tab.height / 2;
    await dragAcross(page, !!hasTouch, x, y, x - 128);
    await expect
      .poll(() => nav.evaluate((el) => el.scrollLeft))
      .toBeGreaterThan(50);
    await expect(
      group.getByRole("tab", { selected: true })
    ).toHaveAccessibleName("Overview");
    await expect(page).toHaveURL(/#\/lovelace\/home$/);
  });

  test("keyboard focus follows visible views and remains inside the strip on resize", async ({
    page,
  }) => {
    const root = await openDashboard(page, "20&navSize=large");
    const group = bar(root);
    const tabs = group.getByRole("tab");
    await expect(group.getByRole("tablist")).toBeVisible();
    await expect(tabs.first()).toHaveAccessibleName("Overview");
    await tabs.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(tabs.nth(1)).toBeFocused();
    await expect(tabs.nth(1)).toHaveAccessibleName("Living room");
    await expect(page).toHaveURL(/#\/lovelace\/living-room$/);
    await page.keyboard.press("End");
    await expect(page).toHaveURL(/#\/lovelace\/guest-room$/);
    await expectFocusedTab(tabs.last());

    const resizeAndCheck = async (width: number, height: number) => {
      await page.setViewportSize({ width, height });
      const last = tabs.last();
      await expectFocusedTab(last);
      await expect(group.locator('[role="tab"][tabindex="0"]')).toHaveCount(1);
      const rect = await box(last);
      expect(rect.width).toBeGreaterThanOrEqual(96);
      expect(rect.height).toBeGreaterThanOrEqual(80);
      await expectContentBelowHeader(root);
    };
    await resizeAndCheck(800, 1280);
    await resizeAndCheck(390, 844);
    await resizeAndCheck(360, 800);

    await page.keyboard.press("Home");
    await expect(tabs.first()).toBeFocused();
    await expect(tabs.first()).toBeInViewport({ ratio: 0.99 });
    await page.keyboard.press("Tab");
    await expect(tabs.first()).not.toBeFocused();
    await expect(group.locator('[role="tab"]:focus')).toHaveCount(0);
  });

  test("narrow overflow reveals the complete long label and focus ring", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const root = await openDashboard(page, "8&navSize=large");
    const tabs = bar(root).getByRole("tab");
    await tabs.first().press("End");
    await expect(tabs.last()).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    const longTab = tabs.nth(6);
    await expect(longTab).toHaveAccessibleName("Temperature and humidity");
    await expectFocusedTab(longTab);
    await expectContentBelowHeader(root);
  });

  test("a 320 px screen exposes both scroll directions in the menu", async ({
    page,
    hasTouch,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    const root = await openDashboard(page, "8&navSize=large");
    const group = bar(root);
    const nav = group.locator(".nav");
    const scrollLeft = () => nav.evaluate((el) => el.scrollLeft);
    const menu = root.getByRole("button", { name: "Open dashboard menu" });
    const scroll = async (name: string) => {
      const item = root.getByRole("menuitem", { name, exact: true });
      if (hasTouch) {
        await menu.tap();
        await item.tap();
      } else {
        await menu.click();
        await item.click();
      }
      await expect(item).toBeHidden();
      await expect(page).toHaveURL(/#\/lovelace\/home$/);
    };
    await expect(group.locator("[part~=scroll-button]")).toHaveCount(0);
    await scroll("Next");
    const width = await nav.evaluate((el) => el.clientWidth);
    await expect.poll(scrollLeft).toBeGreaterThanOrEqual(width - 1);
    await scroll("Previous");
    await expect.poll(scrollLeft).toBeLessThanOrEqual(1);
    await expectContentBelowHeader(root);
  });

  test("a 360 px screen keeps the selected view pencil and Done reachable", async ({
    page,
    hasTouch,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const root = await openDashboard(page, "8&navSize=large&edit=1");
    const selected = bar(root).getByRole("tab", { selected: true });
    const pencil = selected.getByRole("button", { name: "Edit view" });
    const done = root.getByRole("button", { name: "Done", exact: true });
    const press = async (button: Locator) => {
      await expect(button).toBeInViewport({ ratio: 0.99 });
      const rect = await box(button);
      expect(rect.width).toBeGreaterThanOrEqual(80);
      expect(rect.height).toBeGreaterThanOrEqual(80);
      await pointAt(page, !!hasTouch, rect.x + 3, rect.y + 3);
    };
    await expectContentBelowHeader(root);
    await press(pencil);
    const dialog = page.getByRole("dialog", {
      name: "Overview view configuration",
    });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await press(done);
    await expect(root.locator("#add-view")).not.toBeAttached();
    await expectContentBelowHeader(root);
  });

  test("editing keeps the selected view through pointer and keyboard reorder", async ({
    page,
    hasTouch,
  }) => {
    const root = await openDashboard(page, "3&navSize=large&edit=1");
    const group = bar(root);
    const home = group.locator('[data-path="home"]');
    await expect(root.locator("ha-button.exit-edit-mode")).toBeVisible();
    await expectContentBelowHeader(root);
    const handle = await box(home.locator(".handle"));
    const target = await box(group.getByRole("tab").nth(1));
    await dragAcross(
      page,
      !!hasTouch,
      handle.x + handle.width / 2,
      handle.y + handle.height / 2,
      target.x + target.width * 0.75
    );
    await expect(home).toHaveAttribute("panel", "1");
    await expect(home).toHaveAttribute("aria-selected", "true");
    await home.press("Alt+ArrowUp");
    await expect(home).toHaveAttribute("panel", "0");
    await expect(home).toBeFocused();
    await expect(home).toHaveAttribute("aria-selected", "true");
    await root.locator("ha-button.exit-edit-mode").click();
    await expect(root.locator("#add-view")).not.toBeAttached();
    await expect(page).toHaveURL(/#\/lovelace\/home$/);
    await expectContentBelowHeader(root);
  });

  test("hidden views stay out of the keyboard order and subviews retain back navigation", async ({
    page,
  }) => {
    const root = await openDashboard(
      page,
      "visibility&navSize=large",
      "details"
    );
    await expect(bar(root)).not.toBeAttached();
    await root.locator("ha-icon-button-arrow-prev").click();
    await expect(page).toHaveURL(/#\/lovelace\/home$/);
    const tabs = bar(root).getByRole("tab");
    await expect(tabs).toHaveCount(3);
    await tabs.first().press("ArrowLeft");
    await expect(tabs.last()).toHaveAccessibleName("Kitchen");
    await expect(tabs.last()).toBeFocused();
    await expect(page).toHaveURL(/#\/lovelace\/kitchen$/);
  });

  test("enlargement leaves card and sidebar icons at their original dimensions", async ({
    page,
  }) => {
    const readSizes = async (query: string) => {
      const root = await openDashboard(page, query);
      const tile = await box(root.locator("hui-tile-card ha-svg-icon").first());
      const sidebar = await box(
        appSidebarConfig(page).locator("ha-svg-icon").first()
      );
      return [tile.width, tile.height, sidebar.width, sidebar.height];
    };
    const original = await readSizes("3");
    expect(await readSizes("3&navSize=large")).toEqual(original);
  });
});

test("file-managed YAML dashboard previews without a write path", async ({
  page,
}) => {
  const errors = trackPageErrors(page);
  const root = await openDashboard(page, "8&fileDashboard=1&navSize=medium");
  const start = page.url();
  const old = await box(bar(root).getByRole("tab").first());
  await root.getByRole("button", { name: "Open dashboard menu" }).click();
  await root.getByRole("menuitem", { name: "Preview navigation" }).click();
  const dialog = page.locator("dialog-lovelace-dashboard-detail");
  await expect(dialog.getByRole("radio", { name: "Medium" })).toBeChecked();
  await expect(dialog.getByRole("button", { name: "Update" })).toHaveCount(0);
  await dialog.getByRole("radio", { name: "Large" }).click();
  await dialog.getByRole("button", { name: "Full-size preview" }).click();
  await dialog
    .locator("hui-navigation-preview[full]")
    .getByRole("tab", { name: "Living room" })
    .click();
  await page.keyboard.press("Escape");
  await dialog
    .locator("ha-dialog-footer")
    .getByRole("button", { name: "Close" })
    .click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(start);
  expect(await box(bar(root).getByRole("tab").first())).toEqual(old);
  expectNoPageErrors(errors);
});
