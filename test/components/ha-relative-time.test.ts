import { ContextProvider } from "@lit/context";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/components/ha-relative-time";
import { internationalizationContext } from "../../src/data/context";
import type { HomeAssistantInternationalization } from "../../src/types";
import { createMockHass } from "../fixtures/hass";

afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("ha-relative-time", () => {
  it("stops updating when removed before a pending update", async () => {
    vi.useFakeTimers();
    const host = document.createElement("div");
    new ContextProvider(host, {
      context: internationalizationContext,
      initialValue: createMockHass() as HomeAssistantInternationalization,
    });
    const element = document.createElement("ha-relative-time");
    element.datetime = new Date(Date.now() - 5000);
    host.append(element);
    document.body.append(host);
    await element.updateComplete;

    element.datetime = new Date(Date.now() - 3000);
    element.remove();
    await element.updateComplete;

    expect(vi.getTimerCount()).toBe(0);
  });
});
