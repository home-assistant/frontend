import { expect, test, type Locator, type Page } from "@playwright/test";
import { goToPanel } from "./app/src/helpers";
import { expectNoPageErrors, trackPageErrors } from "./helpers";

async function openDashboard(page: Page, query: string) {
  await goToPanel(page, `/?scenario=navigation-${query}#/lovelace/home`);
  const root = page.locator("hui-root").first();
  const header = root.locator(".header");
  const tab = (name: string) =>
    header.locator(`ha-tab-group-tab[data-path="${name}"]`);
  const card = root.locator("hui-tile-card").first();
  const message = root.locator(".tab-confirmation");
  await expect(card).toBeVisible();
  await expect(tab("home")).toHaveAttribute("aria-selected", "true");
  await page.evaluate(() => document.fonts.ready);
  return { tab, header, card, message };
}

async function dashboard(
  page: Page,
  query = "8&navSize=default&expand=1&confirm=1"
) {
  await page.clock.install();
  const { tab, header, card, message } = await openDashboard(page, query);
  // Control the actual animation frames and hold timers independently of
  // browser startup, machine load and Playwright's input dispatch latency.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5000));
  await page.clock.runFor(64);
  await expect(message).toHaveCount(0);
  const events = await page.evaluateHandle(() => {
    const routes: string[] = [];
    const contacts: string[] = [];
    const cards: string[] = [];
    window.addEventListener("location-changed", () =>
      routes.push(location.hash)
    );
    window.addEventListener(
      "pointerdown",
      (event) => {
        const target = event
          .composedPath()
          .find(
            (el): el is HTMLElement =>
              el instanceof HTMLElement && el.matches("ha-tab-group-tab")
          );
        if (target) {
          contacts.push(target.dataset.path!);
        }
      },
      true
    );
    for (const name of ["pointerdown", "click", "action"]) {
      window.addEventListener(
        name,
        (event) => {
          if (
            event
              .composedPath()
              .some(
                (el) => el instanceof Element && el.matches("hui-tile-card")
              )
          ) {
            cards.push(event.type);
          }
        },
        true
      );
    }
    return { routes, contacts, cards };
  });
  return { tab, header, card, message, events };
}

async function rect(locator: Locator) {
  const bounds = await locator.boundingBox();
  expect(bounds).not.toBeNull();
  return bounds!;
}

async function center(locator: Locator) {
  const { x, y, width, height } = await rect(locator);
  return { x: Math.round(x + width / 2), y: Math.round(y + height / 2) };
}

async function tap(locator: Locator, touch: boolean) {
  const { x, y } = await center(locator);
  const page = locator.page();
  if (touch) {
    await page.touchscreen.tap(x, y);
  } else {
    await page.mouse.click(x, y);
  }
}

// Playwright's touchscreen.tap cannot hold, drag or cancel a contact.
// Use real touch input in mobile Chromium and mouse input on desktop.
async function press(
  page: Page,
  touch: boolean,
  { x, y }: { x: number; y: number }
) {
  if (touch) {
    const session = await page.context().newCDPSession(page);
    const send = (
      type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel",
      next?: number
    ) =>
      session.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: next === undefined ? [] : [{ x: next, y }],
      });
    await send("touchStart", x);
    return {
      move: (to: number) => send("touchMove", to),
      end: async (cancel = false) => {
        await send(cancel ? "touchCancel" : "touchEnd");
        await session.detach();
      },
    };
  }
  await page.mouse.move(x, y);
  await page.mouse.down();
  return {
    move: (to: number) => page.mouse.move(to, y, { steps: 3 }),
    end: async (cancel = false) => {
      if (cancel) {
        await page.mouse.move(x, y + 120);
      }
      await page.mouse.up();
    },
  };
}

async function pastHold(page: Page) {
  await page.clock.fastForward(3600);
  await page.clock.runFor(450);
}

test.describe("Dashboard tab feedback", () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  let errors: ReturnType<typeof trackPageErrors>;

  test.beforeEach(({ page }) => {
    errors = trackPageErrors(page);
  });

  test.afterEach(() => {
    expectNoPageErrors(errors, "tab feedback", []);
  });

  test("the initial tab matches the group before any navigation", async ({
    page,
    hasTouch,
  }) => {
    const { tab, header, message, events } = await dashboard(page);
    const home = tab("home");
    // Web Awesome compares the two identifiers strictly. Test the DOM
    // properties, since reflected attributes are strings even for a number.
    await expect(header.locator("ha-tab-group")).toHaveJSProperty(
      "active",
      "0"
    );
    await expect(home).toHaveJSProperty("panel", "0");
    await tap(home, !!hasTouch);
    await page.clock.runFor(350);
    await expect(message).toHaveText("Overview");
    expect((await rect(header)).height).toBe(80);
    expect(await events.jsonValue()).toMatchObject({ routes: [] });
  });

  for (const size of ["small", "medium"]) {
    test(`enlargement preserves resting ${size} icon spacing and hit areas`, async ({
      page,
      hasTouch,
    }) => {
      const geometry = (header: Locator) =>
        header
          .locator("ha-tab-group-tab, ha-tab-group-tab ha-icon")
          .evaluateAll((elements) =>
            elements.map((element) => {
              const { x, width } = element.getBoundingClientRect();
              return { x, width };
            })
          );
      const query = `icons&navSize=${size}`;
      const normal = await openDashboard(page, `${query}&expand=0`);
      const baseline = await geometry(normal.header);
      const { header, tab } = await dashboard(page, `${query}&expand=1`);
      expect(await geometry(header)).toEqual(baseline);

      await tap(tab("home"), !!hasTouch);
      await page.clock.runFor(350);
      expect((await rect(tab("home"))).width).toBeGreaterThanOrEqual(96);
      await pastHold(page);
      expect(await geometry(header)).toEqual(baseline);
    });
  }

  test("an enlarged icon can be tapped again and returns to its resting position", async ({
    page,
    hasTouch,
  }) => {
    const { tab, events, message } = await dashboard(
      page,
      "icons&expand=1&confirm=1"
    );
    const kitchen = tab("kitchen");
    const rest = await rect(kitchen);
    // All icons fit, so there is no scroll range to anchor the selected
    // icon. The second contact must hit the visible enlarged target.
    const tapKitchen = async () => {
      await tap(kitchen, !!hasTouch);
      await page.clock.runFor(500);
      await expect(message).toHaveText("Kitchen");
      await expect(kitchen).toHaveAttribute("aria-selected", "true");
      expect((await rect(kitchen)).width).toBeGreaterThanOrEqual(96);
    };
    await tapKitchen();
    await tapKitchen();
    await pastHold(page);
    expect(await rect(kitchen)).toEqual(rest);
    expect(await events.jsonValue()).toEqual({
      contacts: ["kitchen", "kitchen"],
      routes: ["#/lovelace/kitchen"],
      cards: [],
    });
  });

  test("a scrollable strip keeps the selected interior icon under the original contact", async ({
    page,
    hasTouch,
  }) => {
    const { tab, events } = await dashboard(page);
    const bedroom = tab("bedroom");
    const { x, y } = await center(bedroom);
    await tap(bedroom, !!hasTouch);
    await page.clock.runFor(500);
    if (hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await page.clock.runFor(500);
    expect(await events.jsonValue()).toEqual({
      contacts: ["bedroom", "bedroom"],
      routes: ["#/lovelace/bedroom"],
      cards: [],
    });
  });

  for (const phase of ["expansion", "return"]) {
    test(`a second press during ${phase} freezes the visible target until release`, async ({
      page,
      hasTouch,
    }) => {
      const { tab, header, events, message } = await dashboard(page);
      const bedroom = tab("bedroom");
      const rest = await rect(header);
      await tap(tab("home"), !!hasTouch);
      if (phase === "return") {
        await page.clock.runFor(400);
        expect((await rect(header)).height).toBe(80);
        await page.clock.fastForward(3400);
      }
      await page.clock.runFor(80);
      const moving = await rect(bedroom);
      expect(moving.height).toBeGreaterThan(rest.height);
      expect(moving.height).toBeLessThan(80);
      const finger = await press(page, !!hasTouch, await center(bedroom));
      await page.clock.runFor(500);
      expect(await rect(bedroom)).toEqual(moving);
      expect((await events.jsonValue()).contacts).toEqual(["home", "bedroom"]);
      await expect(page).toHaveURL(/#\/lovelace\/home$/);
      await finger.end();
      await page.clock.runFor(350);
      await expect(page).toHaveURL(/#\/lovelace\/bedroom$/);
      await expect(bedroom).toHaveAttribute("aria-selected", "true");
      await expect(message).toHaveText("Bedroom");
      expect(await events.jsonValue()).toMatchObject({
        routes: ["#/lovelace/bedroom"],
        cards: [],
      });
    });
  }

  test("a press over a covered tile holds the bar and renews it without changing scroll or history", async ({
    page,
    hasTouch,
  }) => {
    await page.setViewportSize({ width: 1280, height: 400 });
    const { tab, header, card, message, events } = await dashboard(page);
    const home = tab("home");
    const rest = await rect(header);
    await page.evaluate(() => window.scrollTo(0, 80));
    await page.clock.runFor(64);
    const original = await rect(card);
    const offset = await page.evaluate(() => scrollY);
    expect(offset).toBeGreaterThan(0);
    await tap(home, !!hasTouch);
    await page.clock.runFor(350);
    const expanded = await rect(header);
    expect(expanded.height).toBe(80);
    expect(await rect(card)).toEqual(original);
    await page.clock.fastForward(2100);
    await expect(message).toHaveCount(0);
    // The tile genuinely intersects the extended part of the header.
    const { x } = await center(home);
    const y = expanded.height - 6;
    expect(x).toBeGreaterThan(original.x);
    expect(x).toBeLessThan(original.x + original.width);
    expect(y).toBeGreaterThan(Math.max(rest.height, original.y));
    expect(y).toBeLessThan(original.y + original.height);
    const finger = await press(page, !!hasTouch, { x, y });
    await page.clock.fastForward(1200);
    await page.clock.runFor(400);
    expect(await rect(header)).toEqual(expanded);
    await finger.end();
    await page.clock.runFor(250);
    await expect(message).toHaveText("Overview");
    await page.clock.fastForward(1800);
    expect(await rect(header)).toEqual(expanded);
    await pastHold(page);
    expect(await rect(header)).toEqual(rest);
    expect(await rect(card)).toEqual(original);
    expect(await page.evaluate(() => scrollY)).toBe(offset);
    expect(await events.jsonValue()).toEqual({
      routes: [],
      contacts: ["home", "home"],
      cards: [],
    });
  });

  test("a canceled press and a swipe across tabs neither navigate nor show feedback", async ({
    page,
    hasTouch,
  }) => {
    const { tab, header, events, message } = await dashboard(
      page,
      "20&navSize=medium&expand=1&confirm=1"
    );
    const nav = header.locator("ha-tab-group .nav");
    const start = await center(tab("bedroom"));
    const cancel = await press(page, !!hasTouch, start);
    await cancel.end(true);
    await page.clock.runFor(300);
    await expect(message).toHaveCount(0);
    const drag = await press(page, !!hasTouch, start);
    await drag.move(start.x - 35);
    await drag.move(start.x - 100);
    await drag.move(start.x - 160);
    await drag.end();
    await page.clock.runFor(300);
    await expect
      .poll(() => nav.evaluate((el) => el.scrollLeft))
      .toBeGreaterThan(40);
    await expect(header).not.toHaveAttribute("data-expanded");
    await expect(message).toHaveCount(0);
    await expect(page).toHaveURL(/#\/lovelace\/home$/);
    expect(await events.jsonValue()).toEqual({
      routes: [],
      contacts: ["bedroom", "bedroom"],
      cards: [],
    });
  });

  test("permanent Large replaces the confirmation and clears it for labels and history navigation", async ({
    page,
    hasTouch,
  }) => {
    const { tab, header, message, events } = await dashboard(
      page,
      "8&navSize=large&expand=1&confirm=1"
    );
    const rest = await rect(header);
    await tap(tab("bedroom"), !!hasTouch);
    await page.clock.runFor(700);
    await expect(message).toHaveText("Bedroom");
    expect(
      await message.evaluate((el) => !!el.closest('[aria-hidden="true"]'))
    ).toBe(true);
    await expect(message).toHaveCSS("pointer-events", "none");
    await tap(tab("home"), !!hasTouch);
    await page.clock.runFor(200);
    await expect(message).toHaveCount(1);
    await expect(message).toHaveText("Overview");
    // Cross the previous message's deadline while its replacement is live.
    await page.clock.runFor(1050);
    await expect(message).toHaveText("Overview");
    await tap(tab("living-room"), !!hasTouch);
    await page.clock.runFor(250);
    await expect(message).toHaveCount(0);
    expect(await rect(header)).toEqual(rest);
    expect((await events.jsonValue()).routes).toEqual([
      "#/lovelace/bedroom",
      "#/lovelace/home",
      "#/lovelace/living-room",
    ]);
    await page.goBack();
    await page.clock.runFor(250);
    await expect(tab("home")).toHaveAttribute("aria-selected", "true");
    await expect(message).toHaveCount(0);
  });

  test("all tabs confirms text, combined and icon-only views with or without an icon", async ({
    page,
    hasTouch,
  }) => {
    const { tab, message } = await dashboard(page, "3&confirm=all");
    const checkSelection = async (
      path: string,
      name: string,
      count: number
    ) => {
      await tap(tab(path), !!hasTouch);
      await page.clock.runFor(300);
      await expect(message).toHaveText(name);
      await expect(message.locator("ha-icon")).toHaveCount(count);
      await expect(message).toHaveCSS("pointer-events", "none");
    };
    await checkSelection("living-room", "Living room", 1);
    await checkSelection("kitchen", "Kitchen", 0);
    await checkSelection("home", "Overview", 1);
    await page.clock.runFor(2200);
    await expect(message).toHaveCount(0);
  });

  test("a correction before the next frame confirms only the final route", async ({
    page,
    hasTouch,
  }) => {
    const { tab, header, message, events } = await dashboard(page);
    // Browser history has changed, but the destination's view has not
    // mounted yet. A correction here must still navigate back to Overview.
    await tap(tab("bedroom"), !!hasTouch);
    await expect(page).toHaveURL(/#\/lovelace\/bedroom$/);
    await expect(message).toHaveCount(0);
    await tap(tab("home"), !!hasTouch);
    await page.clock.runFor(350);
    expect((await events.jsonValue()).routes).toEqual([
      "#/lovelace/bedroom",
      "#/lovelace/home",
    ]);
    await expect(tab("home")).toHaveAttribute("aria-selected", "true");
    await expect(message).toHaveText("Overview");
    await page.goBack();
    await page.clock.runFor(350);
    await expect(tab("bedroom")).toHaveAttribute("aria-selected", "true");
    await expect(message).toHaveCount(0);
    await expect(header).not.toHaveAttribute("data-expanded");
  });

  test("keyboard navigation holds the expanded strip until Escape", async ({
    page,
    hasTouch,
  }) => {
    const { tab, header, message } = await dashboard(page);
    await tap(tab("home"), !!hasTouch);
    await page.clock.runFor(350);
    await tab("home").focus();
    await page.keyboard.press("ArrowRight");
    await page.clock.runFor(250);
    await expect(tab("living-room")).toBeFocused();
    await expect(page).toHaveURL(/#\/lovelace\/living-room$/);
    await expect(message).toHaveCount(0);
    await pastHold(page);
    await expect(header).toHaveAttribute("data-expanded");
    await page.keyboard.press("Escape");
    await page.clock.runFor(450);
    await expect(header).not.toHaveAttribute("data-expanded");
    await expect(tab("living-room")).toBeFocused();
  });

  test("an open toolbar menu outlasts the hold timer", async ({
    page,
    hasTouch,
  }) => {
    const { tab, header } = await dashboard(page);
    await tap(tab("home"), !!hasTouch);
    await page.clock.runFor(350);
    const menu = header.locator("ha-dropdown").first();
    const trigger = menu.locator('[slot="trigger"]');
    await tap(trigger, !!hasTouch);
    await page.clock.runFor(400);
    const item = menu.getByRole("menuitem").first();
    await expect(item).toBeVisible();
    await pastHold(page);
    await expect(item).toBeVisible();
    await expect(header).toHaveAttribute("data-expanded");
    if (hasTouch) {
      await tap(trigger, true);
    } else {
      await page.keyboard.press("Escape");
    }
    await page.clock.runFor(450);
    await expect(item).toBeHidden();
    if (!hasTouch) {
      // Escape dismisses only the topmost layer. With keyboard focus now
      // back on the trigger, a second Escape may dismiss the bar.
      await expect(header).toHaveAttribute("data-expanded");
      await page.keyboard.press("Escape");
    }
    await pastHold(page);
    await expect(header).not.toHaveAttribute("data-expanded");
    await expect(page).toHaveURL(/#\/lovelace\/home$/);
  });
});

test.describe("Touching visible labels", () => {
  test.use({ hasTouch: true, viewport: { width: 1280, height: 800 } });

  test("text on a combined or title-only tab activates once after scrolling", async ({
    page,
  }) => {
    const { tab, events, message } = await dashboard(
      page,
      "20&expand=1&confirm=1"
    );
    const guest = tab("guest-room");
    await guest.evaluate((element) =>
      element.scrollIntoView({ inline: "end", behavior: "instant" })
    );
    await page.clock.runFor(600);
    await tap(guest.locator("span"), true);
    await page.clock.runFor(400);
    await expect(guest).toHaveAttribute("aria-selected", "true");
    const porch = tab("porch");
    await tap(porch.locator("span"), true);
    await page.clock.runFor(400);
    await expect(porch).toHaveAttribute("aria-selected", "true");
    await expect(message).toHaveCount(0);
    expect((await events.jsonValue()).routes).toEqual([
      "#/lovelace/guest-room",
      "#/lovelace/porch",
    ]);
  });
});
