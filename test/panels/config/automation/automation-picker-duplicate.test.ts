import { beforeEach, describe, expect, test, vi } from "vitest";

import { navigate } from "../../../../src/common/navigate";
import type * as NavigateModule from "../../../../src/common/navigate";
import type { AutomationConfig } from "../../../../src/data/automation";
import { getAutomationEditorInitData } from "../../../../src/data/automation";
import "../../../../src/panels/config/automation/ha-automation-picker";

vi.mock("../../../../src/common/navigate", async (importOriginal) => {
  const actual = await importOriginal<typeof NavigateModule>();
  return {
    ...actual,
    navigate: vi.fn(),
  };
});

const AUTOMATION_CONFIG: AutomationConfig = {
  id: "1700000000000",
  alias: "Morning routine",
  description: "Starts the day",
  mode: "queued",
  max: 3,
  triggers: [{ trigger: "time", at: "07:00:00" }],
  conditions: [],
  actions: [{ action: "light.turn_on", target: { entity_id: "light.bed" } }],
};

const duplicate = async (fileConfig: AutomationConfig | undefined) => {
  const el = document.createElement("ha-automation-picker") as any;
  const api = {
    // The REST API only knows the automations in automations.yaml, an
    // automation from elsewhere in the YAML configuration gives a 404.
    callApi: vi.fn(async () => {
      if (!fileConfig) {
        throw { status_code: 404 };
      }
      return fileConfig;
    }),
    callWS: vi.fn(async () => ({ config: AUTOMATION_CONFIG })),
  };
  el._api = api;

  await el._duplicate({
    entity_id: "automation.morning_routine",
    attributes: { id: "1700000000000" },
  });

  return api;
};

describe("automation picker duplicate", () => {
  beforeEach(() => {
    vi.mocked(navigate).mockClear();
    getAutomationEditorInitData();
  });

  test("clears the id and alias of an automation from automations.yaml", async () => {
    const api = await duplicate(AUTOMATION_CONFIG);

    expect(api.callApi).toHaveBeenCalledWith(
      "GET",
      "config/automation/config/1700000000000"
    );
    expect(api.callWS).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith("/config/automation/edit/new");
    expect(getAutomationEditorInitData()).toEqual({
      ...AUTOMATION_CONFIG,
      id: undefined,
      alias: undefined,
    });
  });

  test("clears the id and alias of a YAML-only automation", async () => {
    const api = await duplicate(undefined);

    expect(api.callWS).toHaveBeenCalledWith({
      type: "automation/config",
      entity_id: "automation.morning_routine",
    });
    expect(navigate).toHaveBeenCalledWith("/config/automation/edit/new");
    expect(getAutomationEditorInitData()).toEqual({
      ...AUTOMATION_CONFIG,
      id: undefined,
      alias: undefined,
    });
  });
});
