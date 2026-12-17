import { describe, expect, it } from "vitest";
import { getActiveHttpConfig } from "../../src/data/http";

describe("getActiveHttpConfig", () => {
  const stableWithSsl = {
    server_port: 8443,
    ssl_certificate: "/ssl/fullchain.pem",
  };

  it("uses default config and ignores inactive stable SSL config when active_config_type is default", () => {
    const active = getActiveHttpConfig({
      stable: stableWithSsl,
      pending: null,
      revert_at: null,
      active_config_type: "default",
      default: { server_port: 80 },
    });

    expect(active).toEqual({ server_port: 80 });
    expect(active.ssl_certificate).toBeUndefined();
  });

  it("returns an empty config when active_config_type is default and default is omitted", () => {
    expect(
      getActiveHttpConfig({
        stable: stableWithSsl,
        pending: null,
        revert_at: null,
        active_config_type: "default",
      })
    ).toEqual({});
  });

  it("uses legacy port 8123 when active_config_type is default_legacy_port even if default uses port 80", () => {
    const active = getActiveHttpConfig({
      stable: stableWithSsl,
      pending: null,
      revert_at: null,
      active_config_type: "default_legacy_port",
      default: { server_port: 80 },
    });

    expect(active).toEqual({ server_port: 8123 });
    expect(active.ssl_certificate).toBeUndefined();
  });

  it("uses legacy port 8123 when active_config_type is default_legacy_port and default is omitted", () => {
    expect(
      getActiveHttpConfig({
        stable: stableWithSsl,
        pending: null,
        revert_at: null,
        active_config_type: "default_legacy_port",
      })
    ).toEqual({ server_port: 8123 });
  });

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
