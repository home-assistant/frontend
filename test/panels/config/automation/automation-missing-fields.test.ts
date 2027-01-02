import { describe, expect, it } from "vitest";
import { missingActionFieldErrors } from "../../../../src/panels/config/automation/automation-missing-fields";
import type { HomeAssistant } from "../../../../src/types";

const services = {
  notify: {
    send_message: {
      fields: {
        message: { required: true, selector: { text: {} } },
        title: { required: false, selector: { text: {} } },
      },
    },
  },
  cast: {
    show_lovelace_view: {
      fields: { entity_id: { required: true, selector: { entity: {} } } },
    },
  },
} as unknown as HomeAssistant["services"];

const notify = (data?: unknown) => ({ action: "notify.send_message", data });

const missingPaths = (actions: unknown) =>
  missingActionFieldErrors(services, actions, ["actions"]).map(
    ({ path }) => path
  );

// Core accepts these configs when saving, so nothing else would tell the user
describe("missing required action fields", () => {
  it("finds a required field without a value", () => {
    expect(missingPaths([notify({ message: "Hi" }), notify({})])).toEqual([
      ["actions", 1, "data", "message"],
    ]);
    expect(missingPaths(notify())).toEqual([["actions", 0, "data", "message"]]);
  });

  it("finds them in nested actions", () => {
    expect(
      missingPaths([
        { if: [], then: [notify()], else: notify() },
        { choose: [{ conditions: [], sequence: [notify()] }], default: [] },
        { repeat: { count: 2, sequence: [notify()] } },
        { parallel: [{ sequence: [notify()] }, notify()] },
        { wait_for_trigger: [], on_complete: [notify()], on_timeout: notify() },
      ])
    ).toEqual([
      ["actions", 0, "then", 0, "data", "message"],
      ["actions", 0, "else", 0, "data", "message"],
      ["actions", 1, "choose", 0, "sequence", 0, "data", "message"],
      ["actions", 2, "repeat", "sequence", 0, "data", "message"],
      ["actions", 3, "parallel", 0, "sequence", 0, "data", "message"],
      ["actions", 3, "parallel", 1, "data", "message"],
      ["actions", 4, "on_complete", 0, "data", "message"],
      ["actions", 4, "on_timeout", 0, "data", "message"],
    ]);
  });

  it("takes a required field from the target", () => {
    const show = { action: "cast.show_lovelace_view" };
    const entity_id = "media_player.tv";
    expect(missingPaths(show)).toEqual([["actions", 0, "data", "entity_id"]]);
    expect(missingPaths({ ...show, target: { entity_id } })).toEqual([]);
    expect(missingPaths({ ...show, entity_id })).toEqual([]);
  });

  it("ignores what can't be known or doesn't run", () => {
    expect(
      missingPaths([
        notify("{{ my_data }}"),
        notify({ "{{ my_field }}": "Hi" }),
        { action: "cast.show_lovelace_view", target: "{{ my_target }}" },
        { action: "unknown.action" },
        { action: "{{ my_action }}" },
        { ...notify(), enabled: false },
        { delay: "00:00:05" },
      ])
    ).toEqual([]);
    expect(missingPaths(undefined)).toEqual([]);
  });
});
