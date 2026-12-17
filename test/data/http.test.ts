import { describe, expect, it } from "vitest";
import { getActiveHttpConfig } from "../../src/data/http";

describe("getActiveHttpConfig", () => {
  const stableWithSsl = {
    server_port: 8443,
    ssl_certificate: "/ssl/fullchain.pem",
  };

  it.each(["default", "default_legacy_port"] as const)(
    "ignores inactive stable SSL config when active_config_type is %s",
    (activeConfigType) => {
      const active = getActiveHttpConfig({
        stable: stableWithSsl,
        pending: null,
        revert_at: null,
        active_config_type: activeConfigType,
        default: { server_port: 8123 },
      });

      expect(active).toEqual({ server_port: 8123 });
      expect(active.ssl_certificate).toBeUndefined();
    }
  );

  it.each(["default", "default_legacy_port"] as const)(
    "returns an empty config when active_config_type is %s and default is omitted",
    (activeConfigType) => {
      expect(
        getActiveHttpConfig({
          stable: stableWithSsl,
          pending: null,
          revert_at: null,
          active_config_type: activeConfigType,
        })
      ).toEqual({});
    }
  );

  it("returns pending config when active_config_type is pending", () => {
    const pending = {
      server_port: 8443,
      ssl_certificate: "/ssl/fullchain.pem",
    };

    expect(
      getActiveHttpConfig({
        stable: { server_port: 8123 },
        pending,
        revert_at: "2026-12-17T12:00:00Z",
        active_config_type: "pending",
        default: { server_port: 8123 },
      })
    ).toBe(pending);
  });

  it("falls back to stable when active_config_type is stable, omitted, or pending is null", () => {
    expect(
      getActiveHttpConfig({
        stable: stableWithSsl,
        pending: null,
        revert_at: null,
        active_config_type: "stable",
      })
    ).toBe(stableWithSsl);

    expect(
      getActiveHttpConfig({
        stable: stableWithSsl,
        pending: null,
        revert_at: null,
      })
    ).toBe(stableWithSsl);

    expect(
      getActiveHttpConfig({
        stable: stableWithSsl,
        pending: null,
        revert_at: null,
        active_config_type: "pending",
      })
    ).toBe(stableWithSsl);
  });
});
