/**
 * E2E tests for the HA test app (port 8095).
 *
 * Run with:
 *   pnpm test:e2e:app
 */
import { expect, test, type Page } from "@playwright/test";
import { load } from "js-yaml";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { HaSankeyChart } from "../../src/components/chart/ha-sankey-chart";
import {
  appSidebar,
  appSidebarConfig,
  appSidebarPanel,
  assertElementContent,
  defineLinkSmokeTests,
  defineRouteSmokeTests,
  ensureAppSidebarPanelVisible,
  goToPanel,
  openMoreInfoDialog,
  openSystemLogDetail,
} from "./app/src/helpers";
import {
  appRouteSmokeGroups,
  configLinks,
  connectivityLinks,
  moreInfoViewElements,
} from "./app/src/smoke";
import {
  expectNoPageErrors,
  PANEL_TIMEOUT,
  QUICK_TIMEOUT,
  SHELL_TIMEOUT,
  trackPageErrors,
} from "./helpers";

// ---------------------------------------------------------------------------
// App shell
// ---------------------------------------------------------------------------

test.describe("App shell", () => {
  test("page loads and ha-test element mounts", async ({ page }) => {
    const errors = trackPageErrors(page);

    await goToPanel(page, "/");

    await expect(page.locator("ha-test")).toBeAttached({
      timeout: QUICK_TIMEOUT,
    });
    expectNoPageErrors(errors, undefined, []);
  });

  test("sidebar renders with expected panels", async ({ page }) => {
    await goToPanel(page, "/lovelace");

    await Promise.all([
      // Regular panels use #sidebar-panel-{urlPath} inside ha-sidebar's shadow root.
      ...["lovelace", "map", "energy", "history"].map((urlPath) =>
        expect(appSidebarPanel(page, urlPath)).toBeAttached({
          timeout: QUICK_TIMEOUT,
        })
      ),
      // Config has its own special element with id="sidebar-config".
      expect(appSidebarConfig(page)).toBeAttached({
        timeout: QUICK_TIMEOUT,
      }),
    ]);
  });

  test("sidebar navigation changes the active panel", async ({ page }) => {
    await goToPanel(page, "/lovelace");

    const historyLink = await ensureAppSidebarPanelVisible(page, "history");
    await historyLink.click();

    await expect(page).toHaveURL(/\/#\/history$/, { timeout: QUICK_TIMEOUT });
    await expect(
      page.locator("ha-panel-history, history-panel").first()
    ).toBeAttached({ timeout: PANEL_TIMEOUT });
  });

  test("sidebar renders notification badge", async ({ page }) => {
    await goToPanel(page, "/lovelace");

    const sidebar = appSidebar(page);
    await expect(sidebar).toBeAttached({ timeout: QUICK_TIMEOUT });

    const notificationsLink = sidebar.locator("#sidebar-notifications");
    await expect(notificationsLink).toBeAttached({ timeout: QUICK_TIMEOUT });
    await expect(notificationsLink.locator(".badge").first()).toHaveText("1", {
      timeout: QUICK_TIMEOUT,
    });
  });

  test("sidebar marks the active panel as selected", async ({ page }) => {
    const lovelaceLink = appSidebarPanel(page, "lovelace");
    const historyLink = appSidebarPanel(page, "history");

    await goToPanel(page, "/lovelace");
    await expect(lovelaceLink).toHaveClass(/selected/, {
      timeout: QUICK_TIMEOUT,
    });
    await expect(historyLink).not.toHaveClass(/selected/);

    await goToPanel(page, "/history");
    await expect(historyLink).toHaveClass(/selected/, {
      timeout: QUICK_TIMEOUT,
    });
    await expect(lovelaceLink).not.toHaveClass(/selected/);
  });

  test("non-admin user does NOT see config panel in sidebar", async ({
    page,
  }) => {
    // Navigate to a panel route so the sidebar actually renders, then apply
    // the non-admin scenario via query param.
    await goToPanel(page, "/?scenario=non-admin#/lovelace");

    // Wait for the sidebar to mount before asserting on its contents.
    await expect(appSidebar(page)).toBeAttached({ timeout: QUICK_TIMEOUT });

    // Config panel is adminOnly — should not appear for non-admin.
    await expect(appSidebarConfig(page)).not.toBeAttached({
      timeout: QUICK_TIMEOUT,
    });
  });
});

test.describe("Quick search", () => {
  test("starts an Assist conversation with the search query", async ({
    page,
  }) => {
    await goToPanel(page, "/?scenario=quick-search-assist#/lovelace");

    await page.keyboard.press("Control+K");

    const quickBar = page.locator("ha-quick-bar");
    await expect(quickBar).toBeAttached({ timeout: QUICK_TIMEOUT });
    await quickBar
      .locator("ha-input-search >> input")
      .fill("Turn on the lights");

    const assistItem = quickBar
      .locator("ha-list-item-option")
      .filter({ hasText: "Ask Assist: Turn on the lights" });
    await expect(assistItem).toBeVisible({ timeout: QUICK_TIMEOUT });
    await assistItem.click();

    const voiceCommandDialog = page.locator("ha-voice-command-dialog");
    await expect(voiceCommandDialog).toBeAttached({ timeout: QUICK_TIMEOUT });
    await expect(voiceCommandDialog.locator("ha-assist-chat")).toBeAttached({
      timeout: QUICK_TIMEOUT,
    });

    await expect
      .poll(() => page.evaluate(() => window.__assistRun))
      .toMatchObject({
        type: "assist_pipeline/run",
        start_stage: "intent",
        input: { text: "Turn on the lights" },
        end_stage: "intent",
        pipeline: "test-pipeline",
        conversation_id: null,
      });
  });
});

defineRouteSmokeTests(appRouteSmokeGroups);

test.describe("System log reporting", () => {
  let errors: ReturnType<typeof trackPageErrors>;

  test.beforeEach(async ({ page }) => {
    errors = trackPageErrors(page);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            document.body.dataset.copiedReport = text;
          },
        },
      });
    });
  });

  test.afterEach(() => {
    expectNoPageErrors(errors);
  });

  test("opens the frontend form directly with the selected log details", async ({
    page,
    context,
  }) => {
    const requests: string[] = [];
    await context.route("https://github.com/**", async (route) => {
      requests.push(route.request().url());
      await route.fulfill({
        contentType: "text/html",
        body: "Issue form fixture",
      });
    });

    const dialog = await openSystemLogDetail(
      page,
      "TypeError: Report fixture failed"
    );

    const reportLink = dialog.getByRole("link", {
      name: "report it on the Frontend repository",
      exact: true,
    });

    expect(requests).toEqual([]);

    await expect(
      dialog.getByRole("link", { name: "reporting guide", exact: true })
    ).toHaveAttribute(
      "href",
      "https://www.home-assistant.io/help/reporting_issues/"
    );

    const popup = context.waitForEvent("page");
    await reportLink.click();
    await (await popup).waitForLoadState();
    expect(requests).toHaveLength(1);
    const submitted = new URL(requests[0]);
    expect(submitted.pathname).toBe("/home-assistant/frontend/issues/new");
    expect(Object.fromEntries(submitted.searchParams)).toEqual({
      template: "bug_report.yml",
      core_version: expect.any(String),
      javascript_errors:
        "frontend.js.modern.202609180\n\ncomponents/system_log/__init__.py:350\n\nUncaught error from Firefox 140.0 on Linux\nTypeError: Report fixture failed\nrender@src/example.ts:10:2\n\nAnother occurrence: café & ? # %\n```",
    });

    const form = load(
      readFileSync(".github/ISSUE_TEMPLATE/bug_report.yml", "utf8")
    );

    for (const id of ["core_version", "javascript_errors"]) {
      expect(form).toEqual(
        expect.objectContaining({
          body: expect.arrayContaining([
            expect.objectContaining({
              id,
              type: expect.stringMatching(/^(input|textarea)$/),
            }),
          ]),
        })
      );
    }

    await expect(dialog.locator(".contents")).toBeVisible();
  });

  for (const { message, destination, params } of [
    ...[
      "Built-in integration error",
      "Error with relative integration source",
    ].map((logMessage) => ({
      message: logMessage,
      destination: "https://github.com/home-assistant/core/issues/new",
      params: {
        template: "bug_report.yml",
        version: expect.any(String),
        installation_type: "Home Assistant OS",
        logs: expect.stringContaining("ValueError:"),
        integration_name: "Philips Hue",
        integration_link: "https://www.home-assistant.io/integrations/hue/",
      },
    })),
    {
      message: "General Core error",
      destination: "https://github.com/home-assistant/core/issues/new",
      params: {
        template: "bug_report.yml",
        version: expect.any(String),
        installation_type: "Home Assistant OS",
        logs: expect.stringContaining("RuntimeError: Test error"),
      },
    },
    ...["Custom integration error", "Custom override error"].map(
      (logMessage) => ({
        message: logMessage,
        destination: "https://example.com/issues",
        params: { project: "example" },
      })
    ),
  ]) {
    test(`routes ${message} to its issue tracker`, async ({ page }) => {
      const dialog = await openSystemLogDetail(page, message);

      const link = dialog.getByRole("link", {
        name: /^report /i,
        exact: true,
      });

      await expect(link).toHaveAttribute("target", "_blank");

      await expect(async () => {
        const url = new URL((await link.getAttribute("href")) ?? "");

        expect(`${url.origin}${url.pathname}`).toBe(destination);
        expect(Object.fromEntries(url.searchParams)).toEqual(params);

        if ("logs" in params) {
          expect(url.searchParams.get("logs")).toContain(message);
        }
      }).toPass({ timeout: QUICK_TIMEOUT });
    });
  }

  for (const message of [
    "Missing tracker error",
    "Unsafe tracker error",
    "Failed manifest error",
  ]) {
    test(`falls back to the base template for ${message}`, async ({ page }) => {
      const dialog = await openSystemLogDetail(page, message);
      await expect(
        dialog.getByRole("link", {
          name: /^report /i,
          exact: true,
        })
      ).toHaveAttribute(
        "href",
        "https://github.com/home-assistant/core/issues/new?template=bug_report.yml"
      );
      await dialog.locator("#copy").click();
      await expect(page.locator("body")).toHaveAttribute(
        "data-copied-report",
        new RegExp(message)
      );
    });
  }

  test("ignores a manifest response after selecting another entry", async ({
    page,
  }) => {
    await goToPanel(page, "/?scenario=system-log-reporting#/config/logs");
    await page
      .locator("system-log-card ha-list-item-button")
      .filter({ hasText: "Delayed manifest error" })
      .click();
    const detail = page.locator("dialog-system-log-detail");
    await expect(
      detail.getByRole("link", {
        name: /^report /i,
        exact: true,
      })
    ).not.toBeAttached();
    await detail.getByRole("button", { name: "Close", exact: true }).click();
    await expect(detail.locator("ha-dialog")).not.toBeAttached();
    await page
      .locator("system-log-card ha-list-item-button")
      .filter({ hasText: "Built-in integration error" })
      .click();
    await page.evaluate(() => window.resolveReportManifest?.());
    await expect(
      detail.getByRole("link", {
        name: /^report /i,
        exact: true,
      })
    ).toHaveAttribute(
      "href",
      /\/home-assistant\/core\/issues\/new\?.*integration_name=Philips\+Hue/
    );
  });

  test("waits for the manifest before offering a report destination", async ({
    page,
  }) => {
    const dialog = await openSystemLogDetail(page, "Delayed manifest error");
    const link = dialog.getByRole("link", { name: /^report /i, exact: true });

    await expect(link).not.toBeAttached();
    await page.evaluate(() => window.resolveReportManifest?.());
    await expect(link).toHaveAttribute(
      "href",
      "https://example.com/delayed/issues"
    );
  });
});

test("keeps the launch screen until initial panel content renders", async ({
  page,
}) => {
  const cases: {
    name: string;
    path: string;
    loadingSelector: string;
    readySelector: string;
    resolvers: (
      | "rejectMediaBrowse"
      | "resolveCalendarRegistry"
      | "resolveConnectivityConfigEntries"
      | "resolveConfigEntries"
      | "resolveConfigEntriesInProgress"
      | "resolveGeneratedDashboard"
      | "resolveLovelaceConfig"
      | "resolveMediaBrowse"
      | "resolveSerialPorts"
      | "resolveStorageHostInfo"
    )[];
  }[] = [
    {
      name: "calendar",
      path: "/?scenario=delayed-calendar#/calendar",
      loadingSelector: "ha-panel-calendar ha-spinner",
      readySelector: "ha-full-calendar",
      resolvers: ["resolveCalendarRegistry"],
    },
    {
      name: "media browser",
      path: "/?scenario=delayed-media-browse#/media-browser/browser",
      loadingSelector: "ha-media-player-browse > ha-spinner",
      readySelector: "ha-media-player-browse .no-items",
      resolvers: ["resolveMediaBrowse"],
    },
    {
      name: "integrations",
      path: "/?scenario=delayed-integrations#/config/integrations",
      loadingSelector: "ha-config-integrations-dashboard hass-loading-screen",
      readySelector: "ha-config-integrations-dashboard hass-tabs-subpage",
      resolvers: ["resolveConfigEntries", "resolveConfigEntriesInProgress"],
    },
    {
      name: "connectivity",
      path: "/?scenario=delayed-connectivity#/config/connectivity",
      loadingSelector: "ha-config-connectivity ha-card",
      readySelector: "ha-config-connectivity ha-list-item-button",
      resolvers: ["resolveConnectivityConfigEntries"],
    },
    {
      name: "serial",
      path: "/?scenario=delayed-serial#/config/serial",
      loadingSelector: "serial-config-dashboard ha-spinner",
      readySelector: "serial-config-dashboard .empty",
      resolvers: ["resolveSerialPorts"],
    },
    {
      name: "storage",
      path: "/?scenario=delayed-storage#/config/storage",
      loadingSelector: "ha-config-section-storage",
      readySelector: "ha-config-section-storage hass-subpage",
      resolvers: ["resolveStorageHostInfo"],
    },
    {
      name: "media browser error",
      path: "/?scenario=delayed-media-browse-error#/media-browser/browser",
      loadingSelector: "ha-media-player-browse > ha-spinner",
      readySelector: "ha-media-player-browse ha-alert",
      resolvers: ["rejectMediaBrowse"],
    },
    {
      name: "generated dashboard",
      path: "/?scenario=delayed-generated-dashboard#/climate",
      loadingSelector: "#ha-launch-screen",
      readySelector: "hui-card",
      resolvers: ["resolveGeneratedDashboard"],
    },
    {
      name: "Lovelace dashboard",
      path: "/?scenario=delayed-lovelace#/lovelace",
      loadingSelector: "#ha-launch-screen",
      readySelector: "hui-card",
      resolvers: ["resolveLovelaceConfig"],
    },
  ];

  for (const readinessCase of cases) {
    // eslint-disable-next-line no-await-in-loop
    await test.step(readinessCase.name, async () => {
      await goToPanel(page, readinessCase.path);

      const launchScreen = page.locator("#ha-launch-screen");
      const loadingScreen = page.locator(readinessCase.loadingSelector);
      const readyContent = page.locator(readinessCase.readySelector).first();
      await expect(launchScreen).toBeAttached({ timeout: QUICK_TIMEOUT });
      await expect(loadingScreen).toBeAttached({ timeout: QUICK_TIMEOUT });
      await expect(readyContent).not.toBeAttached();

      await readinessCase.resolvers.reduce(
        async (previousResolver, resolver, index) => {
          await previousResolver;
          await page.evaluate((resolverName) => {
            window[resolverName]?.();
          }, resolver);

          if (index < readinessCase.resolvers.length - 1) {
            await expect(launchScreen).toBeAttached();
            await expect(loadingScreen).toBeAttached();
            await expect(readyContent).not.toBeAttached();
          }
        },
        Promise.resolve()
      );

      await expect(readyContent).toBeAttached({ timeout: PANEL_TIMEOUT });
      await expect(launchScreen).not.toBeAttached({ timeout: QUICK_TIMEOUT });
    });
  }
});

// ---------------------------------------------------------------------------
// Lovelace
// ---------------------------------------------------------------------------

test.describe("Lovelace dashboard", () => {
  test("renders cards", async ({ page }) => {
    await goToPanel(page, "/lovelace");
    // At least one card should appear
    await expect(page.locator("hui-card, hui-tile-card").first()).toBeAttached({
      timeout: PANEL_TIMEOUT,
    });
  });

  test("admin user sees edit button", async ({ page }) => {
    await goToPanel(page, "/lovelace");
    // The edit FAB / menu button is present for admins
    await expect(
      page.locator("[data-testid='edit-mode-button'], ha-menu-button")
    ).toBeAttached({ timeout: QUICK_TIMEOUT });
  });

  test("can return to the previous tab after navigating to a hidden view", async ({
    page,
  }) => {
    // The app's registry polyfill passes numeric attributes to Lit without stringifying them.
    await page.addInitScript({
      path: fileURLToPath(
        import.meta.resolve("@webcomponents/scoped-custom-element-registry")
      ),
    });
    await goToPanel(page, "/?scenario=hidden-view#/lovelace/home");
    await page.getByText("Open cameras").click();
    await expect(
      page.getByRole("tab", { name: "Cameras", selected: true })
    ).toBeVisible();
    await page.getByRole("tab", { name: "Home" }).click();
    await expect(page).toHaveURL(/#\/lovelace\/home$/);
  });

  test("going back after leaving edit mode does not enter it again", async ({
    page,
  }) => {
    // A demo dashboard with more than one view
    await goToPanel(page, "/?demo=teachingbirds&edit=1#/lovelace/home");
    const root = page.locator("hui-root").first();
    const isEditing = () =>
      root.evaluate(
        (el) =>
          (el as HTMLElement & { lovelace?: { editMode: boolean } }).lovelace
            ?.editMode
      );
    await expect.poll(isEditing, { timeout: PANEL_TIMEOUT }).toBe(true);

    // Leaves /lovelace/home behind with ?edit=1 in its URL
    await root.locator("ha-tab-group-tab[panel='1']").click();
    await expect(page).toHaveURL(/#\/lovelace\/home_info$/, {
      timeout: QUICK_TIMEOUT,
    });
    await root.locator("ha-button.exit-edit-mode").click();
    await expect.poll(isEditing, { timeout: QUICK_TIMEOUT }).toBe(false);

    await page.goBack();

    await expect(page).toHaveURL(/\/\?demo=teachingbirds#\/lovelace\/home$/, {
      timeout: QUICK_TIMEOUT,
    });
    expect(await isEditing()).toBe(false);
  });
});

test.describe("Energy dashboard", () => {
  test("returns to Energy after repeatedly opening the device editor", async ({
    page,
  }) => {
    const errors = trackPageErrors(page);
    await goToPanel(
      page,
      "/?historyBack=1&backPath=%2Flovelace#/energy/overview"
    );
    const energyRoot = page.locator("ha-panel-energy hui-root");
    await expect(energyRoot).toBeAttached({ timeout: PANEL_TIMEOUT });

    const editDashboard = energyRoot.getByRole("button", {
      name: /^Edit dashboard\b/,
    });
    const dashboardMenu = energyRoot.getByRole("button", {
      name: "Open dashboard menu",
    });
    await expect(editDashboard.or(dashboardMenu)).toBeVisible({
      timeout: QUICK_TIMEOUT,
    });
    if (await editDashboard.isVisible()) {
      await editDashboard.click();
    } else {
      await dashboardMenu.click();
      await page.getByRole("menuitem", { name: /^Edit dashboard\b/ }).click();
    }

    await expect(page.locator("ha-config-energy")).toBeAttached({
      timeout: PANEL_TIMEOUT,
    });

    const backLink = page
      .locator("ha-config-energy hass-tabs-subpage")
      .getByRole("link", { name: "Back" });
    await expect(backLink).toHaveAttribute(
      "href",
      "/config/lovelace/dashboards"
    );

    const addDevice = page
      .locator("ha-energy-device-settings")
      .locator("ha-button")
      .first();
    const editorPage = page.locator("ha-energy-editor-page");
    const openAndCloseDeviceEditor = async () => {
      await addDevice.click();
      const back = editorPage.getByRole("link", { name: "Back" });
      await expect(back).toBeVisible({ timeout: QUICK_TIMEOUT });
      await back.click();
      await expect(editorPage).toHaveCount(0, { timeout: QUICK_TIMEOUT });
    };
    await openAndCloseDeviceEditor();
    await openAndCloseDeviceEditor();
    await openAndCloseDeviceEditor();

    await backLink.click();

    await expect
      .poll(
        () =>
          page.evaluate(() => ({
            hash: window.location.hash,
            search: window.location.search,
          })),
        { timeout: PANEL_TIMEOUT }
      )
      .toEqual({
        hash: "#/energy/overview",
        search: "?historyBack=1&backPath=%2Flovelace",
      });
    await expect(page.locator("ha-panel-energy")).toBeAttached();
    await expect(
      energyRoot.getByRole("link", { name: "Back" })
    ).toHaveAttribute("href", "/lovelace");
    expectNoPageErrors(errors);
  });
});

// ---------------------------------------------------------------------------
// More-info dialog (light)
// ---------------------------------------------------------------------------

test.describe("Light more-info dialog", () => {
  for (const { view, element, content } of moreInfoViewElements) {
    test(`opens more-info ${view} view for a light entity`, async ({
      page,
    }) => {
      // The light-more-info scenario seeds light.test_light synchronously.
      await goToPanel(page, "/?scenario=light-more-info#/lovelace");

      // Fire the standard hass-more-info event from the app root with an
      // explicit view. The HA shell opens ha-more-info-dialog on the requested
      // view directly, so the test does not depend on the admin/demo-hidden
      // header controls.
      const dialog = await openMoreInfoDialog(
        page,
        "light.test_light",
        view,
        element
      );

      // Each view should render its own characteristic content, not just an
      // empty shell.
      await assertElementContent(dialog, content);
    });
  }
});

test.describe("Weather more-info forecast", () => {
  test("switches the rendered forecast when a tab is selected", async ({
    page,
  }) => {
    await goToPanel(
      page,
      "/?scenario=weather-more-info&more-info-entity-id=weather.test_weather&more-info-view=info#/lovelace"
    );

    const dialog = page.locator("ha-more-info-dialog");
    const weather = dialog.locator("more-info-weather");
    await expect(weather).toBeAttached({ timeout: SHELL_TIMEOUT });
    await expect(page).toHaveURL(
      /more-info-entity-id=weather\.test_weather&more-info-view=info/
    );
    await expect(
      weather.locator("ha-tab-group-tab[active]").filter({ hasText: "Daily" })
    ).toBeAttached();

    // Only the hourly and twice daily forecasts group their items under a day
    // header, so it tells the rendered forecast apart from the daily one.
    await expect(weather.locator(".forecast-day-header")).toHaveCount(0);

    await weather
      .locator("ha-tab-group-tab")
      .filter({ hasText: "Hourly" })
      .click();

    await expect(
      weather.locator("ha-tab-group-tab[active]").filter({ hasText: "Hourly" })
    ).toBeAttached();
    await expect(weather.locator(".forecast-day-header").first()).toBeVisible();

    await dialog.getByRole("button", { name: "History" }).click();
    await expect(page).toHaveURL(/more-info-view=history/);

    await dialog.getByRole("button", { name: "Back" }).click();
    await expect(page).toHaveURL(/more-info-view=info/);

    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();
    await expect(page).not.toHaveURL(/more-info-entity-id/);
  });
});

test.describe("More-info dialog URL cleanup", () => {
  test("strips the deep-link params on a plain close", async ({ page }) => {
    const errors = trackPageErrors(page);

    // An exact route so no default-page redirect races the dialog open.
    await goToPanel(page, "/?scenario=light-more-info#/config/dashboard");

    const dialog = await openMoreInfoDialog(page, "light.test_light");

    await expect(page).toHaveURL(/more-info-entity-id=light\.test_light/);

    await dialog.getByRole("button", { name: "Close" }).click();

    // The dialog re-renders empty once its close cleanup has run.
    await expect(dialog.locator("ha-adaptive-dialog")).toHaveCount(0, {
      timeout: QUICK_TIMEOUT,
    });

    await expect(page).not.toHaveURL(/more-info-entity-id/);
    await expect(page).toHaveURL(/#\/config\/dashboard/);
    expectNoPageErrors(errors);
  });

  test.describe("when navigation closes the dialog", () => {
    // --ha-dialog-hide-duration only applies in dialog mode; the bottom sheet
    // hardcodes its animation duration, so pin a desktop viewport on every
    // project to keep the slow-close setup below effective.
    test.use({ viewport: { width: 1280, height: 800 } });

    test("keeps the new URL when navigation outpaces the close transition", async ({
      page,
    }) => {
      const errors = trackPageErrors(page);

      // An exact route so no default-page redirect races the dialog open.
      await goToPanel(page, "/?scenario=light-more-info#/config/dashboard");

      const dialog = await openMoreInfoDialog(page, "light.test_light");

      await expect(page).toHaveURL(/more-info-entity-id=light\.test_light/);

      // Make the hide transition outlast navigate()'s dialog-close wait so
      // the navigation commits its URL while the dialog is still closing,
      // like on a slow device or with a long themed animation.
      await page.evaluate(() => {
        document.documentElement.style.setProperty(
          "--ha-dialog-hide-duration",
          "1200ms"
        );
      });

      // Navigate through a synthetic same-origin link: the dialog scrim
      // blocks real link clicks and the dialog's own edit/device actions are
      // hidden in the demo build, while navigate() closes open dialogs the
      // same way for all of them.
      await page.evaluate(() => {
        const anchor = document.createElement("a");
        anchor.href = "/history";
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
      });

      await expect(page).toHaveURL(/#\/history/, { timeout: QUICK_TIMEOUT });

      // The navigation must commit while the dialog is still closing,
      // otherwise this test no longer covers the regression.
      await expect(dialog.locator("ha-adaptive-dialog")).toHaveCount(1);

      // The dialog re-renders empty once its close cleanup has run.
      await expect(dialog.locator("ha-adaptive-dialog")).toHaveCount(0, {
        timeout: QUICK_TIMEOUT,
      });

      // The cleanup must not rewrite the URL back to the pre-dialog page.
      await expect(page).toHaveURL(/#\/history/);
      await expect(page).not.toHaveURL(/more-info-entity-id/);
      expectNoPageErrors(errors);
    });
  });
});

// ---------------------------------------------------------------------------
// Theming
// ---------------------------------------------------------------------------

test.describe("Theming", () => {
  test("dark theme sets darkMode flag", async ({ page }) => {
    await goToPanel(page, "/?scenario=dark-theme#/lovelace");

    // The dark-theme scenario sets selectedTheme.dark = true, which causes
    // _applyTheme() to set themes.darkMode = true on the element.
    await page.waitForFunction(
      () =>
        (document.querySelector("ha-test") as any)?.hass?.themes?.darkMode ===
        true,
      undefined,
      { timeout: QUICK_TIMEOUT }
    );
  });

  test("custom theme applies CSS variables", async ({ page }) => {
    await goToPanel(page, "/?scenario=custom-theme#/lovelace");

    // The custom-theme scenario sets --primary-color to #e91e63. Wait until
    // _applyTheme has propagated the value to <html> before reading it — the
    // scenario fires before hassConnected, but the variable lands on :root in
    // the same tick mockTheme is called.
    await page.waitForFunction(
      () =>
        getComputedStyle(document.documentElement)
          .getPropertyValue("--primary-color")
          .trim() !== "",
      undefined,
      { timeout: QUICK_TIMEOUT }
    );

    const primaryColor = await page.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue("--primary-color")
        .trim()
    );
    // Compare normalised — some browsers serialise as rgb().
    expect(primaryColor.toLowerCase()).toMatch(
      /#e91e63|rgb\(233,\s*30,\s*99\)/
    );
  });
});

// ---------------------------------------------------------------------------
// Config panel
// ---------------------------------------------------------------------------

test.describe("Config panel", () => {
  test("searches for a zone with the keyboard without leaking Enter", async ({
    page,
  }) => {
    const response = Promise.withResolvers<undefined>();
    let searches = 0;
    await page.route(
      "https://nominatim.openstreetmap.org/search.php**",
      async (route) => {
        searches++;
        await response.promise;
        await route.fulfill({
          json: [
            {
              place_id: 1,
              name: "Paris",
              display_name: "Paris, Ile-de-France, France",
              category: "place",
              type: "city",
              lat: "48.8566",
              lon: "2.3522",
              address: { state: "Ile-de-France", country: "France" },
            },
          ],
        });
      }
    );

    await goToPanel(page, "/config/zone/new");
    const selector = page.locator("ha-selector-location");
    await selector.evaluate((element) => {
      element.addEventListener("keydown", (event) => {
        if (event instanceof KeyboardEvent && event.key === "Enter") {
          element.setAttribute("data-enter-bubbled", "");
        }
      });
    });
    const input = selector.getByRole("textbox", { name: "Search address" });
    await input.fill("Paris");
    const compositionPrevented = await input.evaluate((element) => {
      const event = new KeyboardEvent("keydown", {
        key: "Enter",
        code: "Enter",
        isComposing: true,
        bubbles: true,
        composed: true,
        cancelable: true,
      });
      element.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(compositionPrevented).toBe(false);
    await expect(selector).not.toHaveAttribute("data-enter-bubbled");
    expect(searches).toBe(0);

    await input.press("Enter");
    await expect(input).toBeFocused();
    await expect(input).toBeEnabled();
    await expect(input).not.toBeEditable();
    await input.press("x");
    await input.press("Enter");
    await expect(input).toHaveValue("Paris");
    response.resolve(undefined);

    const result = selector.getByRole("button", {
      name: "Paris Ile-de-France, France",
      exact: true,
    });
    const status = selector.getByRole("status");
    await expect(result).toBeVisible();
    await expect(input).toBeEditable();
    await expect(status).toHaveText("1 result for ‘Paris’");
    expect(searches).toBe(1);

    await selector.locator("ha-list-item-button").focus();
    await page.keyboard.press("Enter");
    await expect(
      selector.getByRole("spinbutton", { name: "Latitude*", exact: true })
    ).toHaveValue("48.8566");
    await expect(
      selector.getByRole("spinbutton", { name: "Longitude*", exact: true })
    ).toHaveValue("2.3522");
    await expect(result).not.toBeAttached();
    await expect(input).toBeFocused();
    await expect(status).toHaveText("Selected Paris, Ile-de-France, France");

    const searchFromButton = async (key: "Enter" | "Space") => {
      await selector
        .getByRole("button", { name: "Search", exact: true })
        .press(key);
      await expect(result).toBeVisible();
      await expect(input).toBeFocused();
      await selector.locator("ha-list-item-button").focus();
      await page.keyboard.press(key);
      await expect(result).not.toBeAttached();
      await expect(input).toBeFocused();
    };
    await searchFromButton("Enter");
    await searchFromButton("Space");
    expect(searches).toBe(3);

    await page
      .context()
      .route("https://www.openstreetmap.org/", (route) =>
        route.fulfill({ body: "" })
      );
    const popupPromise = page.waitForEvent("popup");
    await selector
      .getByRole("link", { name: "OpenStreetMap", exact: true })
      .press("Enter");
    const popup = await popupPromise;
    await popup.close();
    await expect(selector).not.toHaveAttribute("data-enter-bubbled");
  });

  test("config panel loads without JS errors", async ({ page }) => {
    const errors = trackPageErrors(page);

    await goToPanel(page, "/config");
    await expect(
      page.locator("ha-panel-config, ha-config-dashboard").first()
    ).toBeAttached({ timeout: PANEL_TIMEOUT + 5_000 });

    expectNoPageErrors(errors);
  });

  const getDashboard = async (page) => {
    await goToPanel(page, "/config");
    const dashboard = page.locator("ha-config-dashboard");
    await expect(dashboard).toBeAttached({ timeout: QUICK_TIMEOUT });
    return dashboard;
  };

  defineLinkSmokeTests(
    "config links point to expected pages",
    configLinks,
    getDashboard
  );

  // Reached by clicking through from the dashboard: the e2e harness only
  // resolves config panel translations once the dashboard has mounted.
  const getConnectivity = async (page) => {
    const dashboard = await getDashboard(page);
    await dashboard.getByRole("link", { name: /^Connectivity\b/ }).click();
    const connectivity = page.locator("ha-config-connectivity");
    await expect(connectivity).toBeAttached({ timeout: PANEL_TIMEOUT });
    return connectivity;
  };

  defineLinkSmokeTests(
    "connectivity links point to expected pages",
    connectivityLinks,
    getConnectivity
  );
});

test.describe("Heat energy", () => {
  test("updates heat power in Now when the source state changes", async ({
    page,
  }) => {
    const errors = trackPageErrors(page);
    await goToPanel(page, "/?scenario=energy-heat-now#/energy/now");
    const badge = page.locator("hui-energy-rate-total-badge");
    await expect(badge).toContainText(/3.5\s*kW/, { timeout: PANEL_TIMEOUT });
    const setSourcePower = async (state: string) => {
      await page.evaluate((value) => {
        window.__mockHass!.addEntities({
          entity_id: "sensor.district_heat_power",
          state: value,
          attributes: {
            device_class: "power",
            state_class: "measurement",
            unit_of_measurement: "W",
            friendly_name: "District heating power",
          },
        });
      }, state);
    };
    await setSourcePower("6000");
    await expect(badge).toContainText(/6\s*kW/);
    await setSourcePower("unavailable");
    await expect(badge).toContainText(/0\s*W/);

    const flow = page.locator(
      "hui-energy-resource-flow-sankey-card ha-sankey-chart"
    );
    // Non-positive source readings must preserve the positive device flows.
    const expectDeviceFallback = async (state: string) => {
      await setSourcePower("6000");
      await expect(badge).toContainText(/6\s*kW/);
      await setSourcePower(state);
      await expect
        .poll(() =>
          flow.evaluate(
            (element) =>
              (element as HaSankeyChart).data.nodes.find(
                (node) => node.id === "home"
              )?.value
          )
        )
        .toBe(3000);
      await expect(badge).toContainText(/0\s*W/);
    };
    await expectDeviceFallback("0");
    await expectDeviceFallback("-1000");
    expectNoPageErrors(errors);
  });

  test("compares heat consumption and costs with the previous period", async ({
    page,
  }) => {
    const errors = trackPageErrors(page);
    await goToPanel(page, "/?scenario=energy-heat#/energy/heat");
    const totals = page.locator("hui-energy-sources-table-card");
    await expect(totals).toBeVisible({ timeout: PANEL_TIMEOUT });
    const selector = page.locator("hui-energy-period-selector");
    await selector.getByRole("button", { name: "Overflow menu" }).click();
    await selector
      .locator("ha-dropdown-item")
      .filter({ hasText: "Compare data" })
      .click();
    await expect(totals).toContainText("75 kWh");
    await expect(totals).toContainText("$9.00");
    expectNoPageErrors(errors);
  });

  test("saves a fixed heat price per kWh for a GJ meter", async ({ page }) => {
    const errors = trackPageErrors(page);
    await goToPanel(page, "/?scenario=energy-heat#/config/energy/heat");
    await page.getByRole("link", { name: "District heating" }).click();
    const editor = page.locator("ha-energy-resource-source-editor");
    await expect(editor).toBeVisible();
    await editor
      .getByRole("textbox", { name: "Display name" })
      .fill("City heat");
    await editor.getByRole("spinbutton", { name: /USD\/kWh/ }).fill("0");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page).toHaveURL(/#\/config\/energy\/heat$/);
    await expect(page.getByRole("link", { name: "City heat" })).toBeVisible();
    const prefs = await page.evaluate(() =>
      window.__mockHass!.callWS({ type: "energy/get_prefs" })
    );
    expect(prefs).toMatchObject({
      sources: [
        {
          resource: "heat",
          type: "meter",
          name: "City heat",
          number_energy_price: 0,
          entity_energy_price: null,
          stat_cost: null,
        },
      ],
    });
    expectNoPageErrors(errors);
  });

  test("saves and clears an optional heat power statistic", async ({
    page,
  }) => {
    const errors = trackPageErrors(page);
    await goToPanel(page, "/?scenario=energy-heat#/config/energy/heat");
    await page
      .getByRole("link", { name: "District heating", exact: true })
      .click();
    const power = page
      .locator("ha-statistic-picker")
      .filter({ has: page.getByRole("button", { name: /Heat power/ }) });
    await power.getByRole("button", { name: /Heat power/ }).click();
    await page.getByRole("option", { name: /District heating power/ }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page).toHaveURL(/#\/config\/energy\/heat$/);
    const saved = await page.evaluate(() =>
      window.__mockHass!.callWS({ type: "energy/get_prefs" })
    );
    expect(saved).toMatchObject({
      sources: [{ stat_rate: "sensor.district_heat_power" }],
    });
    await page
      .getByRole("link", { name: "Add heat source", exact: true })
      .click();
    await power.getByRole("button", { name: /Heat power/ }).click();
    await expect(
      page.getByRole("option", { name: "Why is my entity not listed?" })
    ).toBeVisible();
    await expect(
      page.getByRole("option", { name: /District heating power/ })
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.goBack();
    await expect(page).toHaveURL(/#\/config\/energy\/heat$/);
    await page
      .getByRole("link", { name: "District heating", exact: true })
      .click();
    await power.getByRole("button", { name: "Clear", exact: true }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page).toHaveURL(/#\/config\/energy\/heat$/);
    const cleared = await page.evaluate(() =>
      window.__mockHass!.callWS({ type: "energy/get_prefs" })
    );
    expect(cleared.sources[0].stat_rate).toBeUndefined();
    expectNoPageErrors(errors);
  });

  test("preserves configured external heat costs when editing the source", async ({
    page,
  }) => {
    const errors = trackPageErrors(page);
    await goToPanel(
      page,
      "/?scenario=energy-heat-external#/config/energy/heat"
    );
    await page
      .getByRole("link", { name: "External heat", exact: true })
      .click();
    const editor = page.locator("ha-energy-resource-source-editor");
    await expect(editor).toBeVisible();
    await editor
      .getByRole("textbox", { name: "Display name" })
      .fill("External district heating");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page).toHaveURL(/#\/config\/energy\/heat$/);
    const prefs = await page.evaluate(() =>
      window.__mockHass!.callWS({ type: "energy/get_prefs" })
    );
    expect(prefs).toMatchObject({
      sources: [
        {
          resource: "heat",
          type: "meter",
          stat_energy_from: "district:heat",
          stat_cost: "district:cost",
          entity_energy_price: null,
          number_energy_price: null,
          name: "External district heating",
        },
      ],
    });
    expectNoPageErrors(errors);
  });
});

// ---------------------------------------------------------------------------
// Data table row links
// ---------------------------------------------------------------------------

test.describe("Data table row links", () => {
  const addRows = (page: Page) =>
    page.evaluate(() => {
      window.__mockHass!.addEntities([
        {
          entity_id: "automation.e2e",
          state: "on",
          attributes: { id: "111", friendly_name: "E2E automation" },
        },
        {
          entity_id: "script.e2e",
          state: "off",
          attributes: { friendly_name: "E2E script" },
        },
        {
          entity_id: "scene.e2e",
          state: "unknown",
          attributes: { id: "222", friendly_name: "E2E scene" },
        },
        {
          entity_id: "scene.e2e_yaml",
          state: "unknown",
          attributes: { friendly_name: "E2E YAML scene" },
        },
      ]);
    });

  // Rows added while the app is still starting can be lost, so add them again
  // until the row the test needs shows up
  const openTable = async (page: Page, path: string, name: string) => {
    await goToPanel(page, path);
    await expect(async () => {
      await addRows(page);
      await expect(
        page.locator("ha-data-table .row-button", { hasText: name })
      ).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: PANEL_TIMEOUT });
  };

  const rowLink = (page: Page, name: string) =>
    page.locator("ha-data-table a.row-button", { hasText: name });

  const TABLES = [
    {
      path: "/config/automation/dashboard",
      name: "E2E automation",
      href: "/config/automation/edit/111",
    },
    {
      path: "/config/script/dashboard",
      name: "E2E script",
      href: "/config/script/show/script.e2e",
    },
    {
      path: "/config/scene/dashboard",
      name: "E2E scene",
      href: "/config/scene/edit/222",
    },
    {
      path: "/config/lovelace/dashboards",
      name: "Lights",
      href: "/light",
    },
  ];

  for (const { path, name, href } of TABLES) {
    test(`${path} row name is a link`, async ({ page }) => {
      const errors = trackPageErrors(page);
      await openTable(page, path, name);

      await expect(rowLink(page, name)).toHaveAttribute("href", href, {
        timeout: PANEL_TIMEOUT,
      });
      expectNoPageErrors(errors);
    });
  }

  test("plain click opens the page without reloading", async ({ page }) => {
    await openTable(page, "/config/automation/dashboard", "E2E automation");
    await expect(rowLink(page, "E2E automation")).toBeVisible({
      timeout: PANEL_TIMEOUT,
    });
    // Record the page loads of the editor, to catch a second navigation
    await page.evaluate(() => {
      const pushed: string[] = [];
      (window as any).__pushed = pushed;
      const pushState = history.pushState.bind(history);
      history.pushState = (data, unused, url) => {
        pushed.push(String(url));
        pushState(data, unused, url);
      };
    });

    await rowLink(page, "E2E automation").click();

    await expect(page).toHaveURL(/#\/config\/automation\/edit\/111$/);
    // Still defined, so there was no reload, and the editor was pushed once
    expect(
      await page.evaluate(() =>
        (window as any).__pushed?.filter((url: string) =>
          url.includes("/edit/111")
        )
      )
    ).toHaveLength(1);
  });

  for (const [action, options] of [
    ["Ctrl/Cmd-click", { modifiers: ["ControlOrMeta" as const] }],
    ["middle-click", { button: "middle" as const }],
  ] as const) {
    test(`${action} opens a new tab and keeps this one`, async ({
      page,
      context,
      isMobile,
    }) => {
      test.skip(isMobile, "needs a mouse and keyboard");
      await openTable(page, "/config/automation/dashboard", "E2E automation");
      const link = rowLink(page, "E2E automation");
      await expect(link).toBeVisible({ timeout: PANEL_TIMEOUT });
      const url = page.url();

      const [newTab] = await Promise.all([
        context.waitForEvent("page"),
        link.click(options as Parameters<typeof link.click>[0]),
      ]);

      await newTab.waitForURL(/\/config\/automation\/edit\/111/);
      expect(page.url()).toBe(url);
    });
  }

  test("Enter on a focused name opens the page", async ({ page }) => {
    await openTable(page, "/config/scene/dashboard", "E2E scene");

    await rowLink(page, "E2E scene").press("Enter");

    await expect(page).toHaveURL(/#\/config\/scene\/edit\/222$/);
  });

  test("click elsewhere on the row still opens the page", async ({ page }) => {
    await openTable(page, "/config/automation/dashboard", "E2E automation");
    const row = page.locator("ha-data-table .mdc-data-table__row", {
      hasText: "E2E automation",
    });
    const box = (await row.boundingBox({ timeout: PANEL_TIMEOUT }))!;

    // Right of the name, inside the name column
    const nameBox = (await rowLink(page, "E2E automation").boundingBox())!;
    await page.mouse.click(
      nameBox.x + nameBox.width + 8,
      box.y + box.height / 2
    );

    await expect(page).toHaveURL(/#\/config\/automation\/edit\/111$/);
  });

  test("a row without a page keeps a button", async ({ page }) => {
    await openTable(page, "/config/scene/dashboard", "E2E YAML scene");

    await expect(
      page.locator("ha-data-table button.row-button", {
        hasText: "E2E YAML scene",
      })
    ).toBeVisible({ timeout: PANEL_TIMEOUT });
  });
});
