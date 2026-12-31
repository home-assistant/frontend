import { ContextProvider } from "@lit/context";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HaDateInput } from "../../../../src/components/ha-date-input";
import type { HaTimeInput } from "../../../../src/components/ha-time-input";
import {
  apiContext,
  configContext,
  entityStatesHubContext,
  formattersContext,
  internationalizationContext,
} from "../../../../src/data/context";
import { TimeZone } from "../../../../src/data/translation";
import "../../../../src/dialogs/more-info/controls/more-info-datetime";
import "../../../../src/panels/lovelace/entity-rows/hui-datetime-entity-row";
import { EntityStatesHub } from "../../../../src/state/entity-states-hub";
import { createMockEntityState, createMockHass } from "../../../fixtures/hass";
import { createMockEntityStatesStore } from "../../../state/mock-entity-states-store";

// jsdom can't render the real inputs, only their value matters here
vi.mock("../../../../src/components/ha-date-input", () => ({}));
vi.mock("../../../../src/components/ha-time-input", () => ({}));

const ENTITY_ID = "datetime.next_session";

const mount = async (
  tag: "hui-datetime-entity-row" | "more-info-datetime",
  state: string,
  timeZone = TimeZone.local
) => {
  const callService = vi.fn();
  const stateObj = createMockEntityState(ENTITY_ID, state);
  const mockHass = createMockHass();
  const hass = {
    ...mockHass,
    config: { ...mockHass.config, time_zone: "America/New_York" },
    locale: { ...mockHass.locale, time_zone: timeZone },
    formatEntityName: () => "Next session",
    callService,
  } as any;
  const host = document.createElement("div");
  for (const context of [
    apiContext,
    configContext,
    formattersContext,
    internationalizationContext,
  ]) {
    new ContextProvider(host, { context: context as any, initialValue: hass });
  }
  new ContextProvider(host, {
    context: entityStatesHubContext,
    initialValue: new EntityStatesHub(
      createMockEntityStatesStore({ [ENTITY_ID]: stateObj })
    ),
  });

  const element = document.createElement(tag);
  if (tag === "more-info-datetime") {
    (element as HTMLElementTagNameMap["more-info-datetime"]).stateObj =
      stateObj;
  } else {
    (element as HTMLElementTagNameMap["hui-datetime-entity-row"]).setConfig({
      entity: ENTITY_ID,
    });
  }
  host.append(element);
  document.body.append(host);
  await element.updateComplete;

  // The inputs set their value before they report the change
  const change = (input: HaDateInput | HaTimeInput, value: string) => {
    input.value = value;
    input.dispatchEvent(
      new CustomEvent("value-changed", { detail: { value } })
    );
  };
  const root = element.shadowRoot!;
  return {
    shown: () => [
      root.querySelector("ha-date-input")!.value,
      root.querySelector("ha-time-input")!.value,
    ],
    setDate: (value: string) =>
      change(root.querySelector("ha-date-input")!, value),
    setTime: (value: string) =>
      change(root.querySelector("ha-time-input")!, value),
    sent: () => callService.mock.calls.map(([, , data]) => data.datetime),
  };
};

const iso = (...parts: [number, number, number, number, number, number]) =>
  new Date(...parts).toISOString();

describe.each(["hui-datetime-entity-row", "more-info-datetime"] as const)(
  "%s",
  (tag) => {
    afterEach(() => {
      document.body.innerHTML = "";
    });

    it("sends an unknown datetime once, when the date and time are filled in", async () => {
      const dateFirst = await mount(tag, "unknown");
      dateFirst.setDate("2026-12-21");
      expect(dateFirst.sent()).toEqual([]);
      dateFirst.setTime("18:30:00");
      expect(dateFirst.sent()).toEqual([iso(2026, 11, 21, 18, 30, 0)]);

      const timeFirst = await mount(tag, "unknown");
      timeFirst.setTime("18:30:00");
      expect(timeFirst.sent()).toEqual([]);
      timeFirst.setDate("2026-12-21");
      expect(timeFirst.sent()).toEqual([iso(2026, 11, 21, 18, 30, 0)]);
    });

    it("changes only the edited part of an existing value", async () => {
      const state = iso(2026, 11, 24, 15, 10, 5);

      const date = await mount(tag, state);
      expect(date.shown()).toEqual(["2026-12-24", "15:10:05"]);
      date.setDate("2026-12-21");
      expect(date.sent()).toEqual([iso(2026, 11, 21, 15, 10, 5)]);

      const time = await mount(tag, state);
      time.setTime("18:30:00");
      expect(time.sent()).toEqual([iso(2026, 11, 24, 18, 30, 0)]);
    });

    // Tests run in UTC, the server is in New York
    it("shows and changes a value in the server time zone when the profile uses it", async () => {
      const state = "2026-12-24T03:10:05+00:00";

      const date = await mount(tag, state, TimeZone.server);
      expect(date.shown()).toEqual(["2026-12-23", "22:10:05"]);
      // The time of day stays the same across a daylight saving time change
      date.setDate("2026-07-01");
      expect(date.sent()).toEqual(["2026-07-02T02:10:05.000Z"]);

      const time = await mount(tag, state, TimeZone.server);
      time.setTime("18:30:00");
      expect(time.sent()).toEqual(["2026-12-23T23:30:00.000Z"]);
    });

    it("sends an unknown datetime in the server time zone when the profile uses it", async () => {
      const element = await mount(tag, "unknown", TimeZone.server);
      element.setDate("2026-12-21");
      element.setTime("22:30:00");
      expect(element.sent()).toEqual(["2026-12-22T03:30:00.000Z"]);
    });
  }
);
