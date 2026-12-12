import { expect, it, vi } from "vitest";
import type { ZHADevice } from "../../../../../../src/data/zha";
import { provideHass } from "../../../../../../src/fake_data/provide_hass";
import "../../../../../../src/panels/config/integrations/integration-panels/zha/zha-device-card";

vi.mock("../../../../../../src/components/ha-area-picker", () => ({}));
vi.mock("../../../../../../src/components/ha-button", () => ({}));
vi.mock("../../../../../../src/components/input/ha-input", () => ({}));
vi.mock("../../../../../../src/components/entity/state-badge", () => ({}));

it.each([true, false])(
  "saves the area before generating IDs only for a new device (isNewDevice: %s)",
  async (isNewDevice) => {
    const host = document.createElement("div");
    const card = document.createElement("zha-device-card");
    const hass = provideHass(host, { localize: (key: string) => key });
    // The subscription hasn't delivered any entities when Save is clicked.
    vi.spyOn(card, "hassSubscribe").mockReturnValue([]);
    const send = vi
      .spyOn(hass.connection, "sendMessagePromise")
      .mockResolvedValueOnce({ area_id: "office", name_by_user: null })
      .mockResolvedValueOnce([
        { device_id: "sensor", entity_id: "sensor.temperature" },
        { device_id: "other", entity_id: "sensor.other" },
      ])
      .mockResolvedValueOnce({
        "sensor.temperature": "sensor.office_temperature",
      })
      .mockResolvedValueOnce({});
    card.hass = hass;
    card.device = { device_reg_id: "sensor", name: "Sensor" } as ZHADevice;
    card.isNewDevice = isNewDevice;
    host.append(card);
    document.body.append(host);
    try {
      await card.updateComplete;
      card
        .shadowRoot!.querySelector("ha-area-picker")!
        .dispatchEvent(
          new CustomEvent("value-changed", { detail: { value: "office" } })
        );
      await card.updateComplete;
      expect(send).not.toHaveBeenCalled();
      const save = card.shadowRoot!.querySelector("ha-button")!;
      save.click();
      await card.updateComplete;
      await vi.waitFor(() => expect(save.loading).toBe(false));
      expect(send.mock.calls.map(([message]) => message)).toEqual([
        {
          type: "config/device_registry/update",
          device_id: "sensor",
          area_id: "office",
        },
        ...(isNewDevice
          ? [
              { type: "config/entity_registry/list" },
              {
                type: "config/entity_registry/get_automatic_entity_ids",
                entity_ids: ["sensor.temperature"],
              },
              {
                type: "config/entity_registry/update",
                entity_id: "sensor.temperature",
                new_entity_id: "sensor.office_temperature",
              },
            ]
          : []),
      ]);
    } finally {
      host.remove();
    }
  }
);
