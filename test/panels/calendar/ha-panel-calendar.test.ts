import { describe, expect, it, vi } from "vitest";
import {
  type EntityRegistryEntry,
  subscribeEntityRegistry,
} from "../../../src/data/entity/entity_registry";
import type { DataEntryFlowDialogParams } from "../../../src/dialogs/config-flow/show-dialog-data-entry-flow";
import "../../../src/panels/calendar/ha-panel-calendar";
import type { HomeAssistant } from "../../../src/types";

vi.mock("../../../src/data/entity/entity_registry", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  subscribeEntityRegistry: vi.fn(),
}));
vi.mock("../../../src/panels/calendar/ha-full-calendar", () => ({}));

const setup = async () => {
  let notifyRegistry!: (entries: EntityRegistryEntry[]) => void;
  vi.mocked(subscribeEntityRegistry).mockImplementation(
    (_connection, notify) => {
      notifyRegistry = notify;
      return () => undefined;
    }
  );
  const subscribeMessage = vi.fn(async () => () => undefined);
  const panel = document.createElement("ha-panel-calendar");
  panel.hass = {
    callWS: vi.fn(async () => undefined),
    connection: { subscribeMessage },
    states: {
      "calendar.family": {
        entity_id: "calendar.family",
        state: "off",
      },
    },
    entities: {},
    formatEntityName: (state: HomeAssistant["states"][string]) =>
      state.entity_id,
  } as unknown as HomeAssistant;

  // Exercise subscription behavior without mounting or rendering the panel.
  panel["_events"].hostConnected();
  panel.hassSubscribe();
  notifyRegistry([calendarEntry("calendar.family")]);
  await panel["_handleViewChanged"](
    new CustomEvent("view-changed", {
      detail: {
        start: new Date("2026-10-17"),
        end: new Date("2026-10-24"),
        view: "listWeek",
      },
    })
  );
  expect(subscribeMessage).toHaveBeenCalledOnce();
  return { panel, notifyRegistry, subscribeMessage };
};

const calendarEntry = (
  entity_id: string,
  calendar?: NonNullable<EntityRegistryEntry["options"]>["calendar"]
): EntityRegistryEntry =>
  ({ entity_id, options: { calendar } }) as EntityRegistryEntry;

describe("calendar panel subscriptions", () => {
  it("subscribes to a new calendar when the creation dialog closes before the registry update", async () => {
    const { panel, notifyRegistry, subscribeMessage } = await setup();
    const showDialog = vi.fn();
    panel.addEventListener("show-dialog", showDialog, { once: true });
    await panel["_addCalendar"]();
    const { dialogClosedCallback } = showDialog.mock.calls[0][0].detail
      .dialogParams as DataEntryFlowDialogParams;

    panel.hass.states["calendar.work"] = {
      ...panel.hass.states["calendar.family"],
      entity_id: "calendar.work",
    };
    dialogClosedCallback!({ flowFinished: true });
    notifyRegistry([
      calendarEntry("calendar.family"),
      calendarEntry("calendar.work"),
    ]);

    await vi.waitFor(() =>
      expect(subscribeMessage).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({
          type: "calendar/event/subscribe",
          entity_id: "calendar.work",
        })
      )
    );
  });

  it("keeps the event subscription when only the label changes", async () => {
    const { notifyRegistry, subscribeMessage } = await setup();
    notifyRegistry([
      calendarEntry("calendar.family", { untitled_event_label: "Busy" }),
    ]);
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
    expect(subscribeMessage).toHaveBeenCalledOnce();
  });
});
