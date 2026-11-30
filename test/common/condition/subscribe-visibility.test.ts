import { beforeEach, describe, expect, it, vi } from "vitest";
import { subscribeVisibility } from "../../../src/common/condition/subscribe-visibility";
import type { VisibilityCondition } from "../../../src/panels/lovelace/common/validate-condition";
import type { HomeAssistant } from "../../../src/types";

interface CapturedSubscription {
  push: (message: { result?: boolean }) => void;
  unsub: ReturnType<typeof vi.fn>;
}

let subs: CapturedSubscription[];

const tick = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 10);
  });

const createHass = (userId = "user1"): HomeAssistant =>
  ({
    connection: {
      subscribeMessage: vi.fn((onChange: CapturedSubscription["push"]) => {
        const unsub = vi.fn();

        subs.push({ push: onChange, unsub });

        return Promise.resolve(unsub);
      }),
    },
    states: {},
    user: { id: userId },
    locale: { time_zone: "local" },
    config: { time_zone: "America/New_York" },
  }) as unknown as HomeAssistant;

describe("subscribeVisibility", () => {
  beforeEach(() => {
    subs = [];
  });

  it("checks client conditions again with each hass passed to update", async () => {
    const onChange = vi.fn();

    const conditions: VisibilityCondition[] = [
      { condition: "user", users: ["user1"] },
    ];

    const subscription = subscribeVisibility(
      createHass("user1"),
      conditions,
      onChange
    );

    await tick();
    expect(onChange).toHaveBeenLastCalledWith("visible", undefined);

    subscription.update(createHass("user2"));
    expect(onChange).toHaveBeenLastCalledWith("hidden", undefined);
  });

  it("closes core subscriptions and stops reporting after unsubscribe", async () => {
    const onChange = vi.fn();

    const conditions: VisibilityCondition[] = [
      { condition: "state", entity: "light.kitchen", state: "on" },
    ];

    const subscription = subscribeVisibility(
      createHass(),
      conditions,
      onChange
    );

    await tick();
    expect(subs).toHaveLength(1);

    subs[0].push({ result: true });
    expect(onChange).toHaveBeenLastCalledWith("visible", undefined);
    onChange.mockClear();

    subscription.unsubscribe();
    await tick();
    expect(subs[0].unsub).toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });
});
