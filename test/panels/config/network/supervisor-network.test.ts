import { describe, expect, it, vi } from "vitest";
import "../../../../src/panels/config/network/supervisor-network";

const create = (gateway: string | null) => {
  const callWS = vi.fn().mockResolvedValue({ interfaces: [] });
  const el = document.createElement("supervisor-network") as any;
  el._api = { callWS };
  el._interface = {
    interface: "eth0",
    type: "ethernet",
    ipv4: {
      method: "static",
      address: ["192.168.1.10/24"],
      gateway,
      nameservers: ["192.168.1.1"],
    },
    ipv6: {
      method: "static",
      address: ["fd00::10/64"],
      gateway,
      nameservers: ["fd00::1"],
    },
  };
  return {
    el,
    clear: (id: string, version: "ipv4" | "ipv6") => {
      const reportValidity = vi.fn();
      el._handleInputValueChanged({
        target: { id, version, index: 0, value: "", reportValidity },
      });
      return reportValidity;
    },
    save: async () => {
      await el._updateNetwork();
      return callWS.mock.calls[0][0].data;
    },
  };
};

describe.each([
  ["ipv4", "192.168.1.1"],
  ["ipv6", "fd00::1"],
] as const)("supervisor-network %s", (version, validGateway) => {
  // An undefined gateway is left out of the JSON message, null is not
  it.each([null, "", "  "])("leaves out a gateway of %j", async (gateway) => {
    const data = await create(gateway).save();

    expect(data[version].gateway).toBeUndefined();
  });

  it("sends a gateway without spaces around it", async () => {
    const data = await create(` ${validGateway} `).save();

    expect(data[version].gateway).toBe(validGateway);
  });

  it("lets the user clear the gateway", async () => {
    const { el, clear, save } = create(validGateway);

    expect(clear("gateway", version)).not.toHaveBeenCalled();
    expect(el._dirty).toBe(true);
    expect((await save())[version].gateway).toBeUndefined();
  });

  it("does not let the user clear the IP address", () => {
    const { el, clear } = create(validGateway);
    const before = [...el._interface[version].address];

    expect(clear("address", version)).toHaveBeenCalledOnce();
    expect(el._dirty).toBeFalsy();
    expect(el._interface[version].address).toEqual(before);
  });
});
