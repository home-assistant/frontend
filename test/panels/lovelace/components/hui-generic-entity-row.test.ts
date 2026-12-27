import { ContextProvider } from "@lit/context";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  configContext,
  formattersContext,
  internationalizationContext,
} from "../../../../src/data/context";
import type { EntitiesCardEntityConfig } from "../../../../src/panels/lovelace/cards/types";
import "../../../../src/panels/lovelace/components/hui-generic-entity-row";
import type {
  HomeAssistantConfig,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
} from "../../../../src/types";
import { createMockEntityState, createMockHass } from "../../../fixtures/hass";

const mountRow = async (
  catchInteraction = false,
  config: Partial<EntitiesCardEntityConfig> = {}
) => {
  const hass = createMockHass();
  const host = document.createElement("div");
  new ContextProvider(host, {
    context: internationalizationContext,
    initialValue: hass as HomeAssistantInternationalization,
  });
  new ContextProvider(host, {
    context: configContext,
    initialValue: hass as HomeAssistantConfig,
  });
  new ContextProvider(host, {
    context: formattersContext,
    initialValue: hass as HomeAssistantFormatters,
  });
  const row = document.createElement("hui-generic-entity-row");
  row.stateObj = createMockEntityState("input_boolean.porch", "off");
  row.config = { entity: "input_boolean.porch", ...config };
  row.catchInteraction = catchInteraction;
  const control = document.createElement("button");
  row.append(control);
  host.append(row);
  document.body.append(host);
  await row.updateComplete;
  const moreInfo = vi.fn();
  row.addEventListener("hass-action", moreInfo);
  return {
    control,
    moreInfo,
    rowElement: row.shadowRoot!.querySelector(".row")!,
    name: row.shadowRoot!.querySelector(".info")!,
  };
};

const press = (element: Element) =>
  element.dispatchEvent(
    new PointerEvent("pointerdown", { bubbles: true, composed: true })
  );

const click = (element: Element) =>
  element.dispatchEvent(
    new MouseEvent("click", { bubbles: true, composed: true, detail: 1 })
  );

describe("hui-generic-entity-row", () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("ignores the row click that follows a press on the control", async () => {
    const { control, moreInfo, rowElement } = await mountRow();
    press(control);
    click(rowElement);
    expect(moreInfo).not.toHaveBeenCalled();
  });

  it("lets a click without a press through after a click on the control", async () => {
    const { control, moreInfo, rowElement } = await mountRow();
    press(control);
    click(control);
    click(rowElement);
    expect(moreInfo).toHaveBeenCalledOnce();
  });

  it("lets a click without a pointer through after an unfinished press on the control", async () => {
    const { control, moreInfo, rowElement } = await mountRow();
    press(control);
    rowElement.dispatchEvent(
      new MouseEvent("click", { bubbles: true, composed: true, detail: 0 })
    );
    expect(moreInfo).toHaveBeenCalledOnce();
  });

  it("lets a click on the control reach the control", async () => {
    const { control, moreInfo } = await mountRow();
    const controlClick = vi.fn();
    control.addEventListener("click", controlClick);
    press(control);
    click(control);
    expect(controlClick).toHaveBeenCalledOnce();
    expect(moreInfo).not.toHaveBeenCalled();
  });

  it("opens more info for a press on the name after a press on the control", async () => {
    const { control, moreInfo, name } = await mountRow();
    press(control);
    press(name);
    click(name);
    expect(moreInfo).toHaveBeenCalledOnce();
  });

  it("opens more info for a press on the state of a row without a control", async () => {
    const { control: state, moreInfo, rowElement } = await mountRow(true);
    press(state);
    click(rowElement);
    expect(moreInfo).toHaveBeenCalledOnce();
  });

  // The control stops touchend, so a hold that the row starts from a touch on
  // the control would never end and leave its indicator on the screen.
  it("does not start a hold from a touch on the control", async () => {
    const { control } = await mountRow(false, {
      hold_action: { action: "more-info" },
    });
    const indicator = document.querySelector("action-handler") as HTMLElement;
    vi.useFakeTimers();
    control.dispatchEvent(
      new Event("touchstart", { bubbles: true, composed: true })
    );
    vi.advanceTimersByTime(1000);
    expect(indicator.style.transform).toContain("scale(0)");
  });
});
