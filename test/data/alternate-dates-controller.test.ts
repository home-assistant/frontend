import type { ReactiveControllerHost } from "lit";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AlternateCalendar,
  AlternateDates,
} from "../../src/data/calendar";
import { AlternateDatesController } from "../../src/data/alternate-dates-controller";
import type { HomeAssistant } from "../../src/types";

// The calendar panel relies on these rules to label the visible days with the
// enabled alternate calendars, without flooding core with requests.

const TIME_ZONE = "Asia/Beirut";
const FEB_START = new Date("2026-01-31T22:00:00Z");
const FEB_END = new Date("2026-03-14T22:00:00Z");
const MAR_START = new Date("2026-02-28T22:00:00Z");
const MAR_END = new Date("2026-04-11T21:00:00Z");

const HIJRI: AlternateCalendar = { calendar_id: "hijri", name: "Hijri" };
const HEBREW: AlternateCalendar = { calendar_id: "hebrew", name: "Hebrew" };

const DATES: AlternateDates = {
  "2026-02-18": [
    {
      calendar_id: "hijri",
      year: 1447,
      month: 9,
      day: 1,
      month_code: "M09",
      month_name: "Ramadan",
      text: "1 Ramadan 1447 AH",
    },
  ],
};

interface PendingCall {
  message: Record<string, unknown>;
  resolve: (dates: AlternateDates) => void;
  reject: (err: unknown) => void;
}

const createHost = (): ReactiveControllerHost => ({
  addController: vi.fn(),
  removeController: vi.fn(),
  requestUpdate: vi.fn(),
  updateComplete: Promise.resolve(true),
});

const flush = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

describe("AlternateDatesController", () => {
  let calls: PendingCall[];
  let pushCalendars: (calendars: AlternateCalendar[]) => void;
  let subscribeError: unknown;
  let hass: HomeAssistant;
  let controller: AlternateDatesController;

  const subscribe = async (calendars: AlternateCalendar[]) => {
    await controller.subscribe(hass);
    pushCalendars(calendars);
  };

  beforeEach(() => {
    calls = [];
    subscribeError = undefined;
    hass = {
      callWS: (message: Record<string, unknown>) =>
        new Promise((resolve, reject) => {
          calls.push({ message, resolve, reject });
        }),
      connection: {
        subscribeMessage: (
          callback: (message: { calendars: AlternateCalendar[] }) => void
        ) => {
          if (subscribeError) {
            return Promise.reject(subscribeError);
          }
          pushCalendars = (calendars) => callback({ calendars });
          return Promise.resolve(vi.fn());
        },
      },
    } as unknown as HomeAssistant;
    controller = new AlternateDatesController(createHost());
  });

  it("fetches the visible range for enabled ids", async () => {
    await subscribe([HEBREW, HIJRI]);
    controller.setDeselected(["hebrew"]);

    controller.setRange(FEB_START, FEB_END, TIME_ZONE);
    calls[0].resolve(DATES);
    await flush();

    expect(calls.map((call) => call.message)).toEqual([
      {
        type: "calendar/alternate_dates",
        start: "2026-02-01",
        end: "2026-03-14",
        calendar_ids: ["hijri"],
      },
    ]);
    expect(controller.dates).toEqual(DATES);
  });

  it("fetches every calendar when the user made no choice", async () => {
    await subscribe([HEBREW, HIJRI]);

    controller.setRange(FEB_START, FEB_END, TIME_ZONE);

    expect(calls[0].message.calendar_ids).toEqual(["hebrew", "hijri"]);
  });

  it("shows a calendar registered after the user's choice", async () => {
    await subscribe([HEBREW]);
    controller.setDeselected(["hebrew"]);
    controller.setRange(FEB_START, FEB_END, TIME_ZONE);

    pushCalendars([HEBREW, HIJRI]);

    expect(calls.map((call) => call.message.calendar_ids)).toEqual([["hijri"]]);
  });

  it("skips fetching without enabled ids", async () => {
    await subscribe([HIJRI]);
    controller.setDeselected(["hijri"]);

    controller.setRange(FEB_START, FEB_END, TIME_ZONE);

    expect(calls).toEqual([]);
    expect(controller.dates).toEqual({});
  });

  it("does not fetch the same range twice", async () => {
    await subscribe([HIJRI]);
    controller.setRange(FEB_START, FEB_END, TIME_ZONE);
    calls[0].resolve(DATES);
    await flush();

    controller.setRange(FEB_START, FEB_END, TIME_ZONE);

    expect(calls).toHaveLength(1);
  });

  it("drops stale alternate date responses", async () => {
    await subscribe([HIJRI]);
    controller.setRange(FEB_START, FEB_END, TIME_ZONE);
    controller.setRange(MAR_START, MAR_END, TIME_ZONE);

    calls[1].resolve({});
    await flush();
    calls[0].resolve(DATES);
    await flush();

    expect(controller.dates).toEqual({});
  });

  it("refetches on provider push", async () => {
    await subscribe([HIJRI]);
    controller.setRange(FEB_START, FEB_END, TIME_ZONE);
    calls[0].resolve(DATES);
    await flush();

    pushCalendars([HIJRI]);

    expect(calls).toHaveLength(2);
    expect(controller.calendars).toEqual([HIJRI]);
  });

  it("refresh refetches", async () => {
    await subscribe([HIJRI]);
    controller.setRange(FEB_START, FEB_END, TIME_ZONE);
    calls[0].resolve(DATES);
    await flush();

    controller.refresh();

    expect(calls).toHaveLength(2);
  });

  it("error clears dates and does not retry", async () => {
    await subscribe([HIJRI]);
    controller.setRange(FEB_START, FEB_END, TIME_ZONE);
    calls[0].resolve(DATES);
    await flush();
    controller.setRange(MAR_START, MAR_END, TIME_ZONE);

    calls[1].reject({ code: "unknown_error" });
    await flush();
    controller.setRange(MAR_START, MAR_END, TIME_ZONE);

    expect(controller.dates).toEqual({});
    expect(calls).toHaveLength(2);
  });

  it("ignores provider pushes after the host disconnects", async () => {
    await subscribe([HIJRI]);
    controller.setRange(FEB_START, FEB_END, TIME_ZONE);
    calls[0].resolve(DATES);
    await flush();

    controller.hostDisconnected();
    pushCalendars([HIJRI]);
    controller.refresh();

    expect(calls).toHaveLength(1);
  });

  it("only the new subscription loads after reconnecting", async () => {
    await subscribe([HIJRI]);
    controller.setRange(FEB_START, FEB_END, TIME_ZONE);
    const stalePush = pushCalendars;
    controller.hostDisconnected();

    controller.hostConnected();
    await subscribe([HIJRI]);
    stalePush([HIJRI]);

    expect(calls).toHaveLength(2);
  });

  describe("datesForDay", () => {
    it("answers from the loaded range without a request", async () => {
      await subscribe([HIJRI]);
      controller.setRange(FEB_START, FEB_END, TIME_ZONE);
      calls[0].resolve(DATES);
      await flush();

      expect(await controller.datesForDay("2026-02-18")).toEqual(
        DATES["2026-02-18"]
      );
      expect(calls).toHaveLength(1);
    });

    it("fetches a day outside the loaded range", async () => {
      await subscribe([HEBREW, HIJRI]);
      controller.setDeselected(["hebrew"]);
      controller.setRange(MAR_START, MAR_END, TIME_ZONE);
      calls[0].resolve({});
      await flush();

      const result = controller.datesForDay("2026-02-18");
      calls[1].resolve(DATES);

      expect(await result).toEqual(DATES["2026-02-18"]);
      expect(calls[1].message).toEqual({
        type: "calendar/alternate_dates",
        start: "2026-02-18",
        end: "2026-02-18",
        calendar_ids: ["hijri"],
      });
      expect(controller.dates).toEqual({});
    });

    it("returns nothing without enabled calendars", async () => {
      await subscribe([HIJRI]);
      controller.setDeselected(["hijri"]);

      expect(await controller.datesForDay("2026-02-18")).toEqual([]);
      expect(calls).toEqual([]);
    });

    it("returns nothing when the request fails", async () => {
      await subscribe([HIJRI]);

      const result = controller.datesForDay("2026-02-18");
      calls[0].reject({ code: "unknown_error" });

      expect(await result).toEqual([]);
    });
  });

  it("subscription error leaves alternate calendars empty", async () => {
    subscribeError = { code: "unknown_command" };

    const unsub = await controller.subscribe(hass);
    controller.setRange(FEB_START, FEB_END, TIME_ZONE);

    expect(typeof unsub).toBe("function");
    expect(controller.calendars).toEqual([]);
    expect(calls).toEqual([]);
  });
});
