/**
 * E2E tests for creating automations in the HA test app (port 8095).
 *
 * Run with:
 *   pnpm test:e2e:app -g "Automation editor"
 */
import { expect, test } from "@playwright/test";
import {
  addAutomationElement,
  automationEditor,
  automationPicker,
  automationSaveDialog,
  expectAutomationSaveDialog,
  openAutomationPicker,
  readSavedAutomation,
  saveAutomationButton,
  startNewAutomation,
} from "./app/src/automation";
import {
  expectNoPageErrors,
  PANEL_TIMEOUT,
  QUICK_TIMEOUT,
  trackPageErrors,
} from "./helpers";

test.describe("Automation editor", () => {
  let errors: ReturnType<typeof trackPageErrors>;

  test.beforeEach(async ({ page }) => {
    errors = trackPageErrors(page);
    await openAutomationPicker(page);
    await startNewAutomation(page);
  });

  test.afterEach(() => {
    expectNoPageErrors(errors);
  });

  test("announces empty searches and focuses the added entity after keyboard selection", async ({
    page,
  }) => {
    const editor = automationEditor(page);
    await editor
      .getByRole("button", { name: "Add trigger", exact: true })
      .click();
    const dialog = page.locator("add-automation-element-dialog");
    await dialog.locator("ha-input-search input").fill("state changed");
    await dialog
      .getByRole("button", { name: /^State changed Triggers/ })
      .click();

    const entities = editor.locator("ha-entities-picker").first();
    const entityField = entities.getByRole("button", {
      name: "Select an entity *",
    });
    // Wait for the previous dialog to release focus before testing focus().
    await entityField.click({ trial: true });
    await entities
      .locator("ha-entity-picker")
      .first()
      .evaluate((picker) => picker.focus());
    await expect(entityField).toBeFocused();
    await entityField.click();
    const search = entities.locator("ha-input-search input");
    await expect(search).toBeFocused();
    const combo = entities.locator("ha-picker-combo-box");
    await expect(combo).toHaveJSProperty("accessibleLabel", "Select an entity");
    await expect(combo).not.toHaveAttribute("aria-label");
    await expect(
      entities.getByRole("listbox", { name: "Select an entity" })
    ).toBeAttached();
    await search.fill("qzxqzxqzxqzx");
    // An arrow key before the debounced result count must preserve the message.
    await search.press("ArrowDown");
    const status = entities.locator("ha-picker-combo-box [role=status]");
    await expect(status).toContainText(/No entities found for.*qzxqzxqzxqzx/);
    await search.press("ArrowUp");
    await expect(status).toContainText(/No entities found for.*qzxqzxqzxqzx/);
    await search.fill("");
    await page.keyboard.type("battery");
    // The placeholder is gone, so the name has to come from the picker.
    await expect(search).toHaveAccessibleName("Select an entity");
    // Wait for the top match to be highlighted, so one key reaches the second.
    await expect(
      entities.getByRole("option", { name: "Battery Input sensor" })
    ).toHaveAttribute("active");
    await search.press("ArrowDown");
    await search.press("Enter");

    await expect(search).toBeHidden();
    await expect(
      entities.getByRole("button", { name: "Battery Output" })
    ).toBeFocused();
  });

  test("creates an automation through the save dialog", async ({ page }) => {
    await addAutomationElement(page, "trigger", "Home Assistant");
    await addAutomationElement(page, "action", "Wait for time to pass (delay)");

    await saveAutomationButton(page).click();
    const dialog = await expectAutomationSaveDialog(page, "Save");
    const name = dialog.getByRole("textbox", { name: "Name" });
    await expect(name).toHaveValue("New automation");
    await name.fill("E2E test automation");
    await dialog.getByRole("button", { name: "Add description" }).click();
    await dialog
      .getByRole("textbox", { name: "Description" })
      .fill("Created by Playwright");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();

    await expect(page).toHaveURL(/#\/config\/automation\/edit\/\d+$/, {
      timeout: PANEL_TIMEOUT,
    });
    const id = page.url().split("/").pop()!;
    await expect(dialog.getByRole("dialog")).toBeHidden();
    // Shown when the new automation never reaches the entity registry.
    await expect(
      page.locator("dialog-automation-save-timeout")
    ).not.toBeAttached();
    await expect(page.locator("hass-subpage .main-title")).toHaveText(
      "E2E test automation"
    );
    await expect(saveAutomationButton(page)).not.toHaveClass(/dirty/);

    expect(await readSavedAutomation(page, id)).toEqual({
      id,
      alias: "E2E test automation",
      description: "Created by Playwright",
      mode: "single",
      triggers: [{ trigger: "homeassistant", event: "start" }],
      conditions: [],
      actions: [{ delay: expect.anything() }],
    });

    await page.goBack();
    await expect(
      automationPicker(page).getByRole("row", { name: /E2E test automation/ })
    ).toBeVisible({ timeout: PANEL_TIMEOUT });
  });

  test("keeps the save dialog open without a name", async ({ page }) => {
    await addAutomationElement(page, "trigger", "Home Assistant");

    await saveAutomationButton(page).click();
    const dialog = await expectAutomationSaveDialog(page, "Save");
    await dialog.getByRole("textbox", { name: "Name" }).clear();
    await dialog.getByRole("button", { name: "Save", exact: true }).click();

    await expect(
      dialog.getByText("Cannot save automation without a name")
    ).toBeVisible({ timeout: QUICK_TIMEOUT });
    await expect(dialog.getByRole("dialog")).toBeVisible();

    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog.getByRole("dialog")).toBeHidden();
    await expect(page).toHaveURL(/#\/config\/automation\/edit\/new$/);
    await expect(saveAutomationButton(page)).toHaveClass(/dirty/);
  });

  test("discards a new automation when leaving without saving", async ({
    page,
  }) => {
    await addAutomationElement(page, "trigger", "Home Assistant");

    await page.locator("hass-subpage ha-icon-button-arrow-prev").click();
    const dialog = await expectAutomationSaveDialog(
      page,
      "Save new automation?"
    );
    await dialog.getByRole("button", { name: "Don't save" }).click();

    await expect(page).toHaveURL(/#\/config\/automation\/dashboard$/, {
      timeout: PANEL_TIMEOUT,
    });
    // The harness has no automations, so the picker is still empty.
    await expect(
      automationPicker(page).getByRole("heading", { name: "Start automating" })
    ).toBeVisible();
    await expect(automationEditor(page)).not.toBeAttached();
    await expect(automationSaveDialog(page).getByRole("dialog")).toBeHidden();
  });
});
