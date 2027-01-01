import type { Context, ContextType } from "@lit/context";
import { ContextProvider } from "@lit/context";
import type {
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import { ReactiveElement } from "lit";
import { customElement } from "lit/decorators";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConditionEvaluation } from "../../../src/common/controllers/condition-evaluator-controller";
import {
  ConditionEvaluator,
  ConditionEvaluatorController,
} from "../../../src/common/controllers/condition-evaluator-controller";
import {
  configContext,
  connectionContext,
  entityStatesHubContext,
  internationalizationContext,
  registriesContext,
} from "../../../src/data/context";
import type { VisibilityCondition } from "../../../src/panels/lovelace/common/validate-condition";
import { EntityStatesHub } from "../../../src/state/entity-states-hub";
import type { HomeAssistant } from "../../../src/types";
import { createMockEntityStatesStore } from "../../state/mock-entity-states-store";

const cond = (c: any): VisibilityCondition => c as VisibilityCondition;

const tick = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 10);
  });

interface CapturedSubscription {
  condition: any;
  push: (message: {
    result?: boolean;
    error?: string | { code: string; message: string };
    template_errors?: string[];
  }) => void;
  unsub: ReturnType<typeof vi.fn>;
}

let subs: CapturedSubscription[];

const createHass = (overrides: Partial<HomeAssistant> = {}): HomeAssistant =>
  ({
    connection: {
      subscribeMessage: vi.fn((onChange: any, msg: any) => {
        const unsub = vi.fn();
        subs.push({ condition: msg.condition, push: onChange, unsub });
        return Promise.resolve(unsub);
      }),
    },
    states: {},
    user: { id: "user1" },
    locale: { time_zone: "local" },
    config: { time_zone: "America/New_York" },
    ...overrides,
  }) as unknown as HomeAssistant;

const observeWith = (
  controller: ConditionEvaluator,
  conditions: VisibilityCondition[] | undefined,
  hass: HomeAssistant | undefined
) => {
  controller.setInputs(hass, hass?.connection, hass?.localize);
  controller.observe(conditions);
};

interface Harness {
  controller: ConditionEvaluator;
  results: { result: ConditionEvaluation; error?: string }[];
  last: () => { result: ConditionEvaluation; error?: string } | undefined;
}

const setup = async (
  conditions: VisibilityCondition[],
  hass: HomeAssistant = createHass()
): Promise<Harness> => {
  const results: { result: ConditionEvaluation; error?: string }[] = [];
  const controller = new ConditionEvaluator({
    resubscribeDelay: 0,
    onResult: (result, error) => results.push({ result, error }),
  });
  controller.connect();
  observeWith(controller, conditions, hass);
  await tick();
  return { controller, results, last: () => results[results.length - 1] };
};

describe("ConditionEvaluator", () => {
  beforeEach(() => {
    subs = [];
    global.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("evaluates an all-client tree without opening subscriptions", async () => {
    const { controller, last } = await setup([
      cond({ condition: "user", users: ["user1"] }),
    ]);
    expect(subs).toHaveLength(0);
    expect(controller.result).toBe("visible");
    expect(last()?.result).toBe("visible");
  });

  it("hides when an all-client condition is not met", async () => {
    const { controller } = await setup([
      cond({ condition: "user", users: ["other"] }),
    ]);
    expect(controller.result).toBe("hidden");
  });

  it("opens one subscription per server leaf with the translated core condition", async () => {
    const { controller } = await setup([
      cond({ condition: "state", entity: "light.a", state: "on" }),
    ]);
    expect(subs).toHaveLength(1);
    expect(subs[0].condition).toEqual({
      condition: "state",
      entity_id: "light.a",
      state: "on",
    });
    // unknown until the first push
    expect(controller.result).toBe("unknown");
  });

  it("updates the result from server pushes", async () => {
    const { controller } = await setup([
      cond({ condition: "state", entity: "light.a", state: "on" }),
    ]);
    subs[0].push({ result: true });
    expect(controller.result).toBe("visible");
    subs[0].push({ result: false });
    expect(controller.result).toBe("hidden");
  });

  it("groups sibling server conditions into a single subscription", async () => {
    await setup([
      cond({ condition: "state", entity: "light.a", state: "on" }),
      cond({ condition: "template", value_template: "{{ true }}" }),
    ]);
    expect(subs).toHaveLength(1);
    expect(subs[0].condition).toEqual({
      condition: "and",
      conditions: [
        { condition: "state", entity_id: "light.a", state: "on" },
        { condition: "template", value_template: "{{ true }}" },
      ],
    });
  });

  it("combines a server subtree with a client leaf", async () => {
    // user1 matches → client leaf true; result follows the server push
    const { controller } = await setup([
      cond({ condition: "state", entity: "light.a", state: "on" }),
      cond({ condition: "user", users: ["user1"] }),
    ]);
    expect(subs).toHaveLength(1);
    subs[0].push({ result: true });
    expect(controller.result).toBe("visible");
    subs[0].push({ result: false });
    expect(controller.result).toBe("hidden");
  });

  it("hides and surfaces the message on a subscription error", async () => {
    const { controller, last } = await setup([
      cond({ condition: "state", entity: "light.a", state: "on" }),
    ]);
    subs[0].push({ error: "Invalid condition" });
    expect(controller.result).toBe("hidden");
    expect(controller.error).toBe("Invalid condition");
    expect(last()?.error).toBe("Invalid condition");
  });

  it("stays hidden on a subscription error even under a client-side not", async () => {
    // Don't treat an error as `false` that `not` would invert to visible.
    const { controller } = await setup([
      cond({
        condition: "not",
        conditions: [
          { condition: "user", users: ["user1"] },
          { condition: "template", value_template: "{{ broken" },
        ],
      }),
    ]);
    expect(subs).toHaveLength(1);
    subs[0].push({ error: { code: "invalid_format", message: "bad" } });
    expect(controller.result).toBe("hidden");
    expect(controller.error).toBe("bad");
  });

  it("shows when an or matches despite a subscription error in another branch", async () => {
    const { controller } = await setup([
      cond({
        condition: "or",
        conditions: [
          { condition: "user", users: ["user1"] },
          {
            condition: "or",
            conditions: [
              { condition: "state", entity: "person.a", state: "home" },
              { condition: "state", entity: "sensor.missing", state: "on" },
            ],
          },
        ],
      }),
    ]);
    expect(subs).toHaveLength(1);
    subs[0].push({ error: "In 'or': unknown entity sensor.missing" });
    expect(controller.result).toBe("visible");
  });

  it("surfaces template errors without overriding the result", async () => {
    // Template render errors are flagged; they don't force hidden.
    const { controller, last } = await setup([
      cond({ condition: "template", value_template: "{{ x }}" }),
    ]);
    subs[0].push({ result: true, template_errors: ["'x' is undefined"] });
    expect(controller.result).toBe("visible");
    expect(controller.error).toBe("'x' is undefined");
    expect(last()?.error).toBe("'x' is undefined");
    subs[0].push({ result: true });
    expect(controller.error).toBeUndefined();
  });

  it("clears the error once the subscription recovers", async () => {
    const { controller } = await setup([
      cond({ condition: "state", entity: "light.a", state: "on" }),
    ]);
    subs[0].push({ error: "boom" });
    expect(controller.error).toBe("boom");
    subs[0].push({ result: true });
    expect(controller.result).toBe("visible");
    expect(controller.error).toBeUndefined();
  });

  it("re-subscribes when the condition tree changes and tears the old one down", async () => {
    const hass = createHass();
    const controller = new ConditionEvaluator({
      resubscribeDelay: 0,
      onResult: () => undefined,
    });
    controller.connect();

    observeWith(
      controller,
      [cond({ condition: "state", entity: "light.a", state: "on" })],
      hass
    );
    await tick();
    expect(subs).toHaveLength(1);
    const firstUnsub = subs[0].unsub;

    observeWith(
      controller,
      [cond({ condition: "state", entity: "light.b", state: "off" })],
      hass
    );
    await tick();

    expect(firstUnsub).toHaveBeenCalledTimes(1);
    expect(subs).toHaveLength(2);
    expect(subs[1].condition).toEqual({
      condition: "state",
      entity_id: "light.b",
      state: "off",
    });
  });

  it("publishes unknown and ignores stale pushes while a re-subscribe is pending", async () => {
    vi.useFakeTimers();
    try {
      const hass = createHass();
      const results: ConditionEvaluation[] = [];
      const controller = new ConditionEvaluator({
        resubscribeDelay: 1000,
        onResult: (result) => results.push(result),
      });
      controller.connect();

      observeWith(
        controller,
        [cond({ condition: "state", entity: "light.a", state: "on" })],
        hass
      );
      await vi.advanceTimersByTimeAsync(1000);
      const stale = subs[0];
      stale.push({ result: true });
      expect(controller.result).toBe("visible");

      // Drop the old subscription immediately; don't keep its result.
      observeWith(
        controller,
        [cond({ condition: "state", entity: "light.a", state: "off" })],
        hass
      );
      await vi.advanceTimersByTimeAsync(0);
      expect(stale.unsub).toHaveBeenCalledTimes(1);
      expect(controller.result).toBe("unknown");
      expect(results[results.length - 1]).toBe("unknown");
      stale.push({ result: true });
      expect(controller.result).toBe("unknown");
      expect(subs).toHaveLength(1);

      await vi.advanceTimersByTimeAsync(1000);
      expect(subs).toHaveLength(2);
      subs[1].push({ result: false });
      expect(controller.result).toBe("hidden");
    } finally {
      vi.useRealTimers();
    }
  });

  it("re-subscribes an all-client tree change immediately", async () => {
    const hass = createHass();
    const controller = new ConditionEvaluator({
      resubscribeDelay: 1000,
      onResult: () => undefined,
    });
    controller.connect();
    observeWith(
      controller,
      [cond({ condition: "user", users: ["user1"] })],
      hass
    );
    expect(controller.result).toBe("visible");
    observeWith(
      controller,
      [cond({ condition: "user", users: ["other"] })],
      hass
    );
    // no debounce for a tree with nothing to subscribe to
    expect(controller.result).toBe("hidden");
  });

  it("drops the subscription when observation is cleared, even under hass churn", async () => {
    const controller = new ConditionEvaluator({
      resubscribeDelay: 20,
      onResult: () => undefined,
    });
    controller.connect();
    observeWith(
      controller,
      [cond({ condition: "state", entity: "light.a", state: "on" })],
      createHass()
    );
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 30);
    });
    expect(subs).toHaveLength(1);

    // Clearing used to keep rescheduling because `undefined` meant "nothing pending".
    observeWith(controller, undefined, createHass());
    observeWith(controller, undefined, createHass());
    observeWith(controller, undefined, createHass());
    await tick();
    expect(subs[0].unsub).toHaveBeenCalledTimes(1);
    expect(subs).toHaveLength(1);
    expect(controller.result).toBe("unknown");
  });

  it("subscribes once hass arrives after the conditions were observed", async () => {
    const controller = new ConditionEvaluator({
      resubscribeDelay: 0,
      onResult: () => undefined,
    });
    const conditions = [
      cond({ condition: "state", entity: "light.a", state: "on" }),
    ];
    // Host connected with its config set, hass not yet provided.
    controller.connect();
    observeWith(controller, conditions, undefined);
    await tick();
    expect(subs).toHaveLength(0);
    expect(controller.result).toBe("unknown");

    observeWith(controller, conditions, createHass());
    await tick();
    expect(subs).toHaveLength(1);
    subs[0].push({ result: true });
    expect(controller.result).toBe("visible");
  });

  it("re-subscribes when a non-finite bound flips sign", async () => {
    // JSON.stringify maps both infinities to null, so the signature would match.
    const hass = createHass();
    const { controller } = await setup(
      [
        cond({
          condition: "numeric_state",
          entity: "sensor.a",
          above: 5,
          below: Infinity,
        }),
      ],
      hass
    );
    expect(subs).toHaveLength(1);
    observeWith(
      controller,
      [
        cond({
          condition: "numeric_state",
          entity: "sensor.a",
          above: 5,
          below: -Infinity,
        }),
      ],
      hass
    );
    await tick();
    expect(subs).toHaveLength(2);
  });

  it("does not re-subscribe when only hass changes", async () => {
    const conditions = [
      cond({ condition: "state", entity: "light.a", state: "on" }),
    ];
    const hass = createHass();
    const { controller } = await setup(conditions, hass);
    expect(subs).toHaveLength(1);

    // same conditions reference, new hass object on the same connection →
    // recompute only, no new subscription
    observeWith(controller, conditions, {
      ...hass,
      states: {},
    } as HomeAssistant);
    await tick();
    expect(subs).toHaveLength(1);
  });

  it("re-subscribes when the connection object is replaced", async () => {
    const conditions = [
      cond({ condition: "state", entity: "light.a", state: "on" }),
    ];
    const { controller } = await setup(conditions);
    expect(subs).toHaveLength(1);
    const firstUnsub = subs[0].unsub;

    // a replacement connection carries none of the old subscriptions
    observeWith(controller, conditions, createHass());
    await tick();
    expect(firstUnsub).toHaveBeenCalledTimes(1);
    expect(subs).toHaveLength(2);
  });

  it("tears down subscriptions on host disconnect", async () => {
    const { controller } = await setup([
      cond({ condition: "state", entity: "light.a", state: "on" }),
    ]);
    const { unsub } = subs[0];
    controller.disconnect();
    await tick();
    expect(unsub).toHaveBeenCalledTimes(1);
  });

  it("ignores pushes that arrive after teardown", async () => {
    const { controller } = await setup([
      cond({ condition: "state", entity: "light.a", state: "on" }),
    ]);
    const stale = subs[0];
    controller.disconnect();
    await tick();
    stale.push({ result: true });
    // still unknown — the stale push from the torn-down subscription is ignored
    expect(controller.result).toBe("unknown");
  });

  it("does not re-subscribe when a fresh array of equal content is passed", async () => {
    // A new array with the same content must not churn subscriptions.
    const make = () => [
      cond({ condition: "state", entity: "light.a", state: "on" }),
    ];
    const hass = createHass();
    const { controller } = await setup(make(), hass);
    expect(subs).toHaveLength(1);
    const firstUnsub = subs[0].unsub;

    observeWith(controller, make(), { ...hass, states: {} } as HomeAssistant);
    await tick();

    expect(subs).toHaveLength(1);
    expect(firstUnsub).not.toHaveBeenCalled();
  });

  it("reports unknown after disconnect rather than a stale result", async () => {
    const { controller, last } = await setup([
      cond({ condition: "state", entity: "light.a", state: "on" }),
    ]);
    subs[0].push({ result: true });
    expect(controller.result).toBe("visible");

    controller.disconnect();
    await tick();

    expect(controller.result).toBe("unknown");
    expect(last()?.result).toBe("unknown");
  });

  it("notifies onResult only when the result actually changes", async () => {
    const { results } = await setup([
      cond({ condition: "state", entity: "light.a", state: "on" }),
    ]);
    const countBefore = results.length;
    subs[0].push({ result: true });
    subs[0].push({ result: true });
    subs[0].push({ result: true });
    // one change (unknown → visible), the repeats are coalesced
    expect(results.length).toBe(countBefore + 1);
    expect(results[results.length - 1].result).toBe("visible");
  });
});

@customElement("test-condition-evaluator-host")
class TestHost extends ReactiveElement {
  public results: ConditionEvaluation[] = [];

  public controller = new ConditionEvaluatorController(this, {
    resubscribeDelay: 0,
    onResult: (result) => this.results.push(result),
  });
}

declare global {
  interface HTMLElementTagNameMap {
    "test-condition-evaluator-host": TestHost;
  }
}

const makeEntity = (
  entityId: string,
  state: string,
  attributes: Record<string, unknown> = {}
): HassEntityState => ({ entity_id: entityId, state, attributes }) as any;

describe("ConditionEvaluatorController", () => {
  let container: HTMLElement | undefined;

  beforeEach(() => {
    subs = [];
  });

  afterEach(() => {
    container?.remove();
    container = undefined;
  });

  const mount = async (initialStates: HassEntityStates = {}) => {
    const hass = createHass();
    container = document.createElement("div");
    const provide = <T>(context: Context<unknown, T>, value: T) =>
      new ContextProvider(container!, { context, initialValue: value });
    const store = createMockEntityStatesStore(initialStates);
    const hub = new EntityStatesHub(store);
    const unsubs: ReturnType<typeof vi.fn>[] = [];
    const track = (unsub: () => void) => {
      const spy = vi.fn(unsub);
      unsubs.push(spy);
      return spy;
    };
    const subscribe = vi.spyOn(hub, "subscribe");
    const subscribeEntities = vi.spyOn(hub, "subscribeEntities");
    const originalSubscribe = EntityStatesHub.prototype.subscribe;
    const originalSubscribeEntities =
      EntityStatesHub.prototype.subscribeEntities;
    subscribe.mockImplementation((listener) =>
      track(originalSubscribe.call(hub, listener))
    );
    subscribeEntities.mockImplementation((ids, cb) =>
      track(originalSubscribeEntities.call(hub, ids, cb))
    );
    provide(entityStatesHubContext, hub);
    const config = provide(configContext, {
      config: hass.config,
      user: hass.user,
    } as ContextType<typeof configContext>);
    provide(internationalizationContext, {
      locale: hass.locale,
      localize: (key: string) => key,
    } as unknown as ContextType<typeof internationalizationContext>);
    provide(registriesContext, {
      entities: {},
      devices: {},
      areas: {},
      floors: {},
    });
    const connection = provide(connectionContext, {
      connection: hass.connection,
    } as ContextType<typeof connectionContext>);

    const host = document.createElement("test-condition-evaluator-host");
    const requestUpdate = vi.spyOn(host, "requestUpdate");
    container.appendChild(host);
    document.body.appendChild(container);
    await host.updateComplete;
    const hubSubscriptions = () =>
      subscribe.mock.calls.length + subscribeEntities.mock.calls.length;
    return {
      hass,
      host,
      store,
      config,
      connection,
      requestUpdate,
      subscribe,
      subscribeEntities,
      hubSubscriptions,
      unsubs,
    };
  };

  it("evaluates with inputs from context and follows their changes", async () => {
    const { hass, host, config, connection, requestUpdate } = await mount();

    host.controller.observe([
      cond({ condition: "user", users: ["user1"] }),
      cond({ condition: "state", entity: "light.a", state: "on" }),
    ]);
    await tick();
    expect(subs).toHaveLength(1);
    subs[0].push({ result: true });
    expect(host.controller.result).toBe("visible");
    expect(requestUpdate).toHaveBeenCalled();

    config.setValue({
      config: hass.config,
      user: { id: "other" },
    } as ContextType<typeof configContext>);
    expect(host.controller.result).toBe("hidden");

    connection.setValue({
      connection: createHass().connection,
    } as ContextType<typeof connectionContext>);
    await tick();
    expect(subs[0].unsub).toHaveBeenCalledTimes(1);
    expect(subs).toHaveLength(2);
  });

  it("evaluates client conditions before states and registries load", async () => {
    const hass = createHass();
    container = document.createElement("div");
    const provide = <T>(context: Context<unknown, T>, value: T) =>
      new ContextProvider(container!, { context, initialValue: value });
    provide(configContext, {
      config: hass.config,
      user: hass.user,
    } as ContextType<typeof configContext>);
    provide(internationalizationContext, {
      locale: hass.locale,
    } as unknown as ContextType<typeof internationalizationContext>);
    provide(registriesContext, {
      entities: null,
      devices: null,
      areas: null,
      floors: null,
    } as unknown as ContextType<typeof registriesContext>);
    provide(connectionContext, {
      connection: hass.connection,
    } as ContextType<typeof connectionContext>);

    const host = document.createElement("test-condition-evaluator-host");
    container.appendChild(host);
    document.body.appendChild(container);
    await host.updateComplete;

    host.controller.observe([
      cond({
        condition: "or",
        conditions: [
          { condition: "user", users: ["user1"] },
          { condition: "state", entity: "light.a", state: "on" },
        ],
      }),
    ]);
    await tick();
    expect(host.controller.result).toBe("visible");
  });

  it("does not subscribe to states while nothing is observed", async () => {
    const { store, hubSubscriptions } = await mount();
    store.set(makeEntity("light.a", "on"));
    expect(hubSubscriptions()).toBe(0);
  });

  it("does not subscribe to states for server or non-state client conditions", async () => {
    const { host, hubSubscriptions } = await mount();
    host.controller.observe([
      cond({ condition: "state", entity: "light.a", state: "on" }),
      cond({ condition: "user", users: ["user1"] }),
      cond({ condition: "screen", media_query: "(min-width: 0px)" }),
      cond({ condition: "time", after: "08:00" }),
    ]);
    await tick();
    expect(hubSubscriptions()).toBe(0);
  });

  it("follows the states a lovelace state condition reads", async () => {
    const { host, store, subscribeEntities, unsubs } = await mount({
      "light.a": makeEntity("light.a", "on", { mode: "eco" }),
    });
    const conditions = [
      cond({
        condition: "state",
        entity: "light.a",
        attribute: "mode",
        state: "eco",
      }),
    ];
    host.controller.observe(conditions);
    await tick();
    expect(subs).toHaveLength(0);
    expect(subscribeEntities).toHaveBeenCalledTimes(1);
    expect([...subscribeEntities.mock.calls[0][0]]).toEqual(["light.a"]);
    expect(host.controller.result).toBe("visible");

    store.set(makeEntity("light.a", "on", { mode: "boost" }));
    expect(host.controller.result).toBe("hidden");

    // Observing the same tree again keeps the subscription.
    host.controller.observe(conditions);
    expect(subscribeEntities).toHaveBeenCalledTimes(1);

    host.controller.observe(undefined);
    expect(unsubs[0]).toHaveBeenCalledTimes(1);
  });

  it("follows the person and zones for a location condition", async () => {
    const { host, store, subscribe } = await mount({
      "person.me": makeEntity("person.me", "not_home", { user_id: "user1" }),
    });
    host.controller.observe([cond({ condition: "location", away: true })]);
    await tick();
    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(host.controller.result).toBe("visible");

    const results = host.results.length;
    store.set(makeEntity("light.a", "on"));
    expect(host.results).toHaveLength(results);

    store.set(makeEntity("person.me", "home", { user_id: "user1" }));
    expect(host.controller.result).toBe("hidden");
  });

  it("stops following states on disconnect", async () => {
    const { host, store, unsubs } = await mount({
      "person.me": makeEntity("person.me", "not_home", { user_id: "user1" }),
    });
    host.controller.observe([cond({ condition: "location", away: true })]);
    await tick();
    container!.remove();
    expect(unsubs[0]).toHaveBeenCalledTimes(1);
    store.set(makeEntity("person.me", "home", { user_id: "user1" }));
    document.body.appendChild(container!);
    await tick();
    expect(unsubs).toHaveLength(2);
    expect(host.controller.result).toBe("hidden");
  });
});
