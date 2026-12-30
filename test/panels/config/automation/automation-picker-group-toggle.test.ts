import { nothing } from "lit";
import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../../src/dialogs/generic/show-dialog-box";
import { turnOnOffEntity } from "../../../../src/panels/lovelace/common/entity/turn-on-off-entity";
import "../../../../src/panels/config/automation/ha-automation-picker";

vi.mock("../../../../src/dialogs/generic/show-dialog-box", () => ({
  showAlertDialog: vi.fn(),
  showConfirmationDialog: vi.fn(),
}));
vi.mock(
  "../../../../src/panels/lovelace/common/entity/turn-on-off-entity",
  () => ({ turnOnOffEntity: vi.fn() })
);

const ROWS = [
  { entity_id: "automation.on_1", state: "on" },
  { entity_id: "automation.on_2", state: "on" },
  { entity_id: "automation.off_1", state: "off" },
  { entity_id: "automation.gone", state: "unavailable" },
] as any[];

const picker = () => {
  const el = document.createElement("ha-automation-picker") as any;
  el._api = { callService: vi.fn() };
  el._i18n = {
    localize: (key: string, args?: { count?: number; number?: number }) =>
      args ? `${key} ${args.count ?? args.number}` : key,
  };
  return el;
};

const select = (value: string, data?: string[]) =>
  ({ detail: { item: { value, data } } }) as any;

// The entity ids that the group's Enable all or Disable all item carries
const dataOf = (el: any, value: string, rows: any[]) => {
  const [enableAll, disableAll] = el._groupToggleItems("g", rows).values;
  return (value === "enable_all" ? enableAll : disableAll).values[0];
};

describe("automation picker group toggle", () => {
  beforeEach(() => {
    vi.mocked(showConfirmationDialog).mockClear();
    vi.mocked(showAlertDialog).mockClear();
    vi.mocked(turnOnOffEntity).mockReset();
    vi.mocked(turnOnOffEntity).mockResolvedValue({} as any);
  });

  // Selects an item of the group's menu, as the dropdown reports it
  const confirm = (el: any, value: string, rows = ROWS) => {
    el._handleGroupToggle(select(value, dataOf(el, value, rows)));
    return vi.mocked(showConfirmationDialog).mock.calls[0][1];
  };

  test("enable all counts and turns on only the disabled automations", async () => {
    const el = picker();
    const dialog = confirm(el, "enable_all");

    expect(dialog.text).toBe(
      "ui.panel.config.automation.picker.group_actions.enable_all.confirm_text 1"
    );
    await dialog.confirm!();

    expect(turnOnOffEntity).toHaveBeenCalledTimes(1);
    expect(turnOnOffEntity).toHaveBeenCalledWith(
      el._api.callService,
      "automation.off_1",
      true
    );
  });

  test("disable all counts and turns off only the enabled automations", async () => {
    const el = picker();
    const dialog = confirm(el, "disable_all");

    expect(dialog.text).toBe(
      "ui.panel.config.automation.picker.group_actions.disable_all.confirm_text 2"
    );
    await dialog.confirm!();

    expect(
      vi.mocked(turnOnOffEntity).mock.calls.map((c) => c.slice(1))
    ).toEqual([
      ["automation.on_1", false],
      ["automation.on_2", false],
    ]);
  });

  test("ignores the items of the category and area menus", () => {
    const el = picker();
    for (const value of ["edit", "delete", "open"]) {
      el._handleGroupToggle(select(value));
    }
    expect(showConfirmationDialog).not.toHaveBeenCalled();
  });

  test("shows an alert with the number of failed automations", async () => {
    const el = picker();
    vi.mocked(turnOnOffEntity).mockImplementation(async (_call, entityId) => {
      if (entityId === "automation.on_2") {
        throw new Error("nope");
      }
      return {} as any;
    });
    await confirm(el, "disable_all").confirm!();

    expect(showAlertDialog).toHaveBeenCalledTimes(1);
    expect(vi.mocked(showAlertDialog).mock.calls[0][1].title).toBe(
      "ui.panel.config.common.multiselect.failed 1"
    );
  });

  test("offers only the items that change something", () => {
    const el = picker();
    // The values are the enable all and the disable all item
    const offered = (rows: any[]) =>
      el
        ._groupToggleItems("g", rows)
        .values.map((item: any) => item !== nothing);

    expect(offered([ROWS[0]])).toEqual([false, true]);
    expect(offered([ROWS[2]])).toEqual([true, false]);
    expect(offered(ROWS)).toEqual([true, true]);
  });

  test("the state groups get no menu when no automation can be toggled", () => {
    const el = picker();
    expect(el._groupToggleMenu("Unavailable", [ROWS[3]])).toBe(nothing);
    expect(el._groupToggleMenu("On", [ROWS[0]])).not.toBe(nothing);
  });
});
