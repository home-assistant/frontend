import { afterEach, describe, expect, it, vi } from "vitest";
import { ContextProvider } from "@lit/context";
import { html, LitElement } from "lit";
import type { PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators";
import type {
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import {
  entitiesContext,
  entityStatesHubContext,
  internationalizationContext,
} from "../../../src/data/context";
import { EntityStatesHub } from "../../../src/state/entity-states-hub";
import {
  consumeEntityRegistryEntry,
  consumeEntityState,
  consumeEntityStates,
  consumeStates,
  consumeLocalize,
} from "../../../src/common/decorators/consume-context-entry";
import type { EntityRegistryDisplayEntry } from "../../../src/data/entity/entity_registry";
import type { HomeAssistantInternationalization } from "../../../src/types";
import type { LocalizeFunc } from "../../../src/common/translations/localize";
import { createMockEntityStatesStore } from "../../state/mock-entity-states-store";

const makeEntity = (entityId: string, stateValue: string): HassEntityState =>
  ({
    entity_id: entityId,
    state: stateValue,
    attributes: {},
    last_changed: "2024-01-01T00:00:00Z",
    last_updated: "2024-01-01T00:00:00Z",
    context: { id: "", parent_id: null, user_id: null },
  }) as HassEntityState;

const makeRegistryEntry = (
  entityId: string,
  name: string
): EntityRegistryDisplayEntry => ({
  entity_id: entityId,
  name,
  labels: [],
});

const makeI18n = (localize: LocalizeFunc): HomeAssistantInternationalization =>
  ({ localize }) as HomeAssistantInternationalization;

declare global {
  interface HTMLElementTagNameMap {
    "test-consume-entity-state": TestConsumeEntityState;
    "test-consume-entity-state-no-state": TestConsumeEntityStateNoState;
    "test-consume-entity-states": TestConsumeEntityStates;
    "test-consume-entity-state-field-types": TestConsumeEntityStateFieldTypes;
    "test-consume-states": TestConsumeStates;
    "test-consume-registry-entry": TestConsumeRegistryEntry;
    "test-consume-localize": TestConsumeLocalize;
    "test-consume-localize-no-state": TestConsumeLocalizeNoState;
  }
}

// --- Test consumers ----------------------------------------------------------

// Counts update cycles via `updated()` (not `render()`, which lint forbids
// assigning to `this` in). One render() runs per update cycle, so this is the
// render count. With the fix, an unrelated context change schedules no update,
// so this counter does not advance.
class RenderCounter extends LitElement {
  public renderCount = 0;

  protected updated(changed: PropertyValues) {
    super.updated(changed);
    this.renderCount += 1;
  }
}

@customElement("test-consume-entity-state")
class TestConsumeEntityState extends RenderCounter {
  @property({ attribute: false }) public entityId = "light.kitchen";

  @state()
  @consumeEntityState({ entityIdPath: ["entityId"] })
  public stateObj?: HassEntityState | null;

  protected render() {
    return html`${this.stateObj?.state ?? "none"}`;
  }
}

@customElement("test-consume-entity-state-no-state")
class TestConsumeEntityStateNoState extends RenderCounter {
  @property({ attribute: false }) public entityId = "light.kitchen";

  @consumeEntityState({ entityIdPath: ["entityId"] })
  public stateObj?: HassEntityState | null;

  protected render() {
    return html`${this.stateObj?.state ?? "none"}`;
  }
}

@customElement("test-consume-entity-states")
class TestConsumeEntityStates extends RenderCounter {
  @property({ attribute: false }) public entityIds: string[] = [
    "light.kitchen",
  ];

  @state()
  @consumeEntityStates({ entityIdPath: ["entityIds"] })
  public stateObjs?: Record<string, HassEntityState> | null;

  protected render() {
    return html`${Object.keys(this.stateObjs ?? {}).length}`;
  }
}

// Never mounted: only checks that fields without `null` are rejected
@customElement("test-consume-entity-state-field-types")
class TestConsumeEntityStateFieldTypes extends LitElement {
  @property({ attribute: false }) public entityId = "light.kitchen";

  @property({ attribute: false }) public entityIds = ["light.kitchen"];

  // @ts-expect-error the field must accept null while states load
  @consumeEntityState({ entityIdPath: ["entityId"] })
  public stateObj?: HassEntityState;

  // @ts-expect-error the field must accept null while states load
  @consumeEntityStates({ entityIdPath: ["entityIds"] })
  public stateObjs?: Record<string, HassEntityState>;
}

@customElement("test-consume-states")
class TestConsumeStates extends RenderCounter {
  @property({ attribute: false }) public open = true;

  public filterCalls = 0;

  @state()
  @consumeStates({
    filter: (entityId, _stateObj, host: TestConsumeStates) => {
      host.filterCalls += 1;
      return entityId.startsWith("light.");
    },
    when: (host: TestConsumeStates) => host.open,
    watch: ["open"],
  })
  public lights: HassEntityStates = {};

  protected render() {
    return html`${Object.keys(this.lights).length}`;
  }
}

@customElement("test-consume-registry-entry")
class TestConsumeRegistryEntry extends RenderCounter {
  @property({ attribute: false }) public entityId = "light.kitchen";

  @state()
  @consumeEntityRegistryEntry({ entityIdPath: ["entityId"] })
  public entry?: EntityRegistryDisplayEntry;

  protected render() {
    return html`${this.entry?.name ?? "none"}`;
  }
}

@customElement("test-consume-localize")
class TestConsumeLocalize extends RenderCounter {
  @state()
  @consumeLocalize()
  public localize?: LocalizeFunc;

  protected render() {
    return html`${this.localize ? "set" : "none"}`;
  }
}

// Mirrors the ~10 call sites that use `@consumeLocalize()` WITHOUT `@state()`.
@customElement("test-consume-localize-no-state")
class TestConsumeLocalizeNoState extends RenderCounter {
  @consumeLocalize()
  public localize?: LocalizeFunc;

  protected render() {
    return html`${this.localize ? "set" : "none"}`;
  }
}

// --- Helpers -----------------------------------------------------------------

let host: HTMLDivElement | undefined;

afterEach(() => {
  host?.remove();
  host = undefined;
});

const mount = async <T extends LitElement>(
  tag: string,
  context: any,
  initialValue: unknown
): Promise<{ el: T; provider: ContextProvider<any> }> => {
  host = document.createElement("div");
  document.body.appendChild(host);
  const provider = new ContextProvider(host, {
    context,
    initialValue,
  });
  const el = document.createElement(tag) as T;
  // The consumer must be a connected DOM descendant of the provider host.
  host.appendChild(el);
  await el.updateComplete;
  return { el, provider };
};

const mountHub = async <T extends LitElement>(
  tag: string,
  states?: HassEntityStates
): Promise<{
  el: T;
  store: ReturnType<typeof createMockEntityStatesStore>;
  hub: EntityStatesHub;
}> => {
  const store = createMockEntityStatesStore(states);
  const hub = new EntityStatesHub(store);
  const { el } = await mount<T>(tag, entityStatesHubContext, hub);
  return { el, store, hub };
};

// --- Tests -------------------------------------------------------------------

describe("consumeEntityState", () => {
  it("renders on mount and reads the watched entity", async () => {
    const { el } = await mountHub<TestConsumeEntityState>(
      "test-consume-entity-state",
      {
        "light.kitchen": makeEntity("light.kitchen", "on"),
        "light.bedroom": makeEntity("light.bedroom", "on"),
      }
    );
    expect(el.stateObj?.state).toBe("on");
    expect(el.renderCount).toBe(1);
  });

  it("does NOT touch the host when an unrelated entity changes", async () => {
    const kitchen = makeEntity("light.kitchen", "on");
    const { el, store } = await mountHub<TestConsumeEntityState>(
      "test-consume-entity-state",
      { "light.kitchen": kitchen, "light.bedroom": makeEntity("b", "on") }
    );
    const requestUpdate = vi.spyOn(el, "requestUpdate");

    store.sync({
      "light.kitchen": kitchen,
      "light.bedroom": makeEntity("light.bedroom", "off"),
    });
    await el.updateComplete;
    expect(requestUpdate).not.toHaveBeenCalled();
  });

  it("re-renders when the watched entity changes", async () => {
    const { el, store } = await mountHub<TestConsumeEntityState>(
      "test-consume-entity-state",
      { "light.kitchen": makeEntity("light.kitchen", "on") }
    );
    expect(el.renderCount).toBe(1);

    store.sync({ "light.kitchen": makeEntity("light.kitchen", "off") });
    await el.updateComplete;
    expect(el.stateObj?.state).toBe("off");
    expect(el.renderCount).toBe(2);
  });

  it("switches entity in a single update when the watched host property changes", async () => {
    const { el, store } = await mountHub<TestConsumeEntityState>(
      "test-consume-entity-state",
      {
        "light.kitchen": makeEntity("light.kitchen", "on"),
        "light.bedroom": makeEntity("light.bedroom", "off"),
      }
    );

    el.entityId = "light.bedroom";
    await el.updateComplete;
    expect(el.stateObj?.state).toBe("off");
    expect(el.renderCount).toBe(2);

    const requestUpdate = vi.spyOn(el, "requestUpdate");
    store.sync({
      "light.kitchen": makeEntity("light.kitchen", "off"),
      "light.bedroom": el.stateObj!,
    });
    await el.updateComplete;
    expect(requestUpdate).not.toHaveBeenCalled();
  });

  it("is null until the states load, then undefined while the entity does not exist", async () => {
    const { el, store } = await mountHub<TestConsumeEntityState>(
      "test-consume-entity-state"
    );
    expect(el.stateObj).toBeNull();

    store.sync({ "light.other": makeEntity("light.other", "on") });
    await el.updateComplete;
    expect(el.stateObj).toBeUndefined();

    store.set(makeEntity("light.kitchen", "on"));
    await el.updateComplete;
    expect(el.stateObj?.state).toBe("on");
  });

  it("clears the value when the watched entity is removed", async () => {
    const { el, store } = await mountHub<TestConsumeEntityState>(
      "test-consume-entity-state",
      { "light.kitchen": makeEntity("light.kitchen", "on") }
    );

    store.sync({ "light.other": makeEntity("light.other", "on") });
    await el.updateComplete;
    expect(el.stateObj).toBeUndefined();
    expect(el.renderCount).toBe(2);
  });

  it("re-renders when the watched entity changes even without @state()", async () => {
    const { el, store } = await mountHub<TestConsumeEntityStateNoState>(
      "test-consume-entity-state-no-state",
      { "light.kitchen": makeEntity("light.kitchen", "on") }
    );
    expect(el.stateObj?.state).toBe("on");
    expect(el.renderCount).toBe(1);

    store.sync({ "light.kitchen": makeEntity("light.kitchen", "off") });
    await el.updateComplete;
    expect(el.stateObj?.state).toBe("off");
    expect(el.renderCount).toBe(2);
  });
});

describe("hub consumer lifecycle", () => {
  it("mounts without a provider: value is null and renders once", async () => {
    host = document.createElement("div");
    document.body.appendChild(host);
    const el = document.createElement(
      "test-consume-entity-state"
    ) as TestConsumeEntityState;
    host.appendChild(el);
    await el.updateComplete;

    expect(el.stateObj).toBeNull();
    expect(el.renderCount).toBe(1);
  });

  it("unsubscribes on disconnect and syncs on reconnect", async () => {
    const { el, store } = await mountHub<TestConsumeEntityState>(
      "test-consume-entity-state",
      { "light.kitchen": makeEntity("light.kitchen", "on") }
    );

    el.remove();
    const renderCount = el.renderCount;
    store.sync({ "light.kitchen": makeEntity("light.kitchen", "off") });
    await el.updateComplete;
    expect(el.renderCount).toBe(renderCount);

    host!.appendChild(el);
    await el.updateComplete;
    expect(el.stateObj?.state).toBe("off");
  });

  it("is null after moving out of the provider", async () => {
    const { el } = await mountHub<TestConsumeEntityState>(
      "test-consume-entity-state",
      { "light.kitchen": makeEntity("light.kitchen", "on") }
    );

    document.body.appendChild(el);
    await el.updateComplete;
    expect(el.stateObj).toBeNull();
    el.remove();
  });

  it("switches to a new hub when the provider value changes", async () => {
    const { el, provider } = await mount<TestConsumeEntityState>(
      "test-consume-entity-state",
      entityStatesHubContext,
      undefined
    );
    expect(el.stateObj).toBeNull();

    const store1 = createMockEntityStatesStore({
      "light.kitchen": makeEntity("light.kitchen", "on"),
    });
    provider.setValue(new EntityStatesHub(store1));
    await el.updateComplete;
    expect(el.stateObj?.state).toBe("on");

    const store2 = createMockEntityStatesStore({
      "light.kitchen": makeEntity("light.kitchen", "off"),
    });
    provider.setValue(new EntityStatesHub(store2));
    await el.updateComplete;
    expect(el.stateObj?.state).toBe("off");

    provider.setValue(undefined as unknown as EntityStatesHub);
    await el.updateComplete;
    expect(el.stateObj).toBeNull();
  });
});

describe("consumeEntityStates", () => {
  it("does NOT touch the host when an entity outside the watched set changes", async () => {
    const kitchen = makeEntity("light.kitchen", "on");
    const { el, store } = await mountHub<TestConsumeEntityStates>(
      "test-consume-entity-states",
      { "light.kitchen": kitchen, "light.bedroom": makeEntity("b", "on") }
    );
    const requestUpdate = vi.spyOn(el, "requestUpdate");

    store.sync({
      "light.kitchen": kitchen,
      "light.bedroom": makeEntity("light.bedroom", "off"),
    });
    await el.updateComplete;
    expect(requestUpdate).not.toHaveBeenCalled();
  });

  it("re-renders once when several watched entities change in one batch", async () => {
    const { el, store } = await mountHub<TestConsumeEntityStates>(
      "test-consume-entity-states",
      {
        "light.kitchen": makeEntity("light.kitchen", "on"),
        "light.bedroom": makeEntity("light.bedroom", "on"),
      }
    );
    el.entityIds = ["light.kitchen", "light.bedroom"];
    await el.updateComplete;
    const record = el.stateObjs;
    const renderCount = el.renderCount;

    store.sync({
      "light.kitchen": makeEntity("light.kitchen", "off"),
      "light.bedroom": makeEntity("light.bedroom", "off"),
    });
    await el.updateComplete;
    expect(el.stateObjs).not.toBe(record);
    expect(el.stateObjs?.["light.bedroom"].state).toBe("off");
    expect(el.renderCount).toBe(renderCount + 1);
  });

  it("keeps the record identity when the ID list is rebuilt unchanged", async () => {
    const { el } = await mountHub<TestConsumeEntityStates>(
      "test-consume-entity-states",
      { "light.kitchen": makeEntity("light.kitchen", "on") }
    );
    const record = el.stateObjs;
    el.entityIds = ["light.kitchen"];
    await el.updateComplete;
    expect(el.stateObjs).toBe(record);
  });

  it("is null until the states load and undefined without IDs", async () => {
    const { el, store } = await mountHub<TestConsumeEntityStates>(
      "test-consume-entity-states"
    );
    expect(el.stateObjs).toBeNull();

    store.sync({ "light.kitchen": makeEntity("light.kitchen", "on") });
    await el.updateComplete;
    expect(el.stateObjs?.["light.kitchen"].state).toBe("on");

    el.entityIds = undefined as unknown as string[];
    await el.updateComplete;
    expect(el.stateObjs).toBeUndefined();

    el.entityIds = ["light.kitchen"];
    await el.updateComplete;
    expect(Object.keys(el.stateObjs!)).toEqual(["light.kitchen"]);
  });

  it("returns an empty record for an empty ID list even before the hub is ready", async () => {
    const { el } = await mountHub<TestConsumeEntityStates>(
      "test-consume-entity-states"
    );
    el.entityIds = [];
    await el.updateComplete;
    expect(el.stateObjs).toEqual({});
  });
});

describe("consumeStates", () => {
  it("keeps the record and filters only the changed entity when a non-matching entity changes", async () => {
    const kitchen = makeEntity("light.kitchen", "on");
    const { el, store } = await mountHub<TestConsumeStates>(
      "test-consume-states",
      { "light.kitchen": kitchen, "switch.fan": makeEntity("switch.fan", "on") }
    );
    expect(el.lights).toEqual({ "light.kitchen": kitchen });
    const lights = el.lights;
    const filterCalls = el.filterCalls;

    store.set(makeEntity("switch.fan", "off"));
    await el.updateComplete;
    expect(el.lights).toBe(lights);
    expect(el.filterCalls).toBe(filterCalls + 1);
    expect(el.renderCount).toBe(1);
  });

  it("updates when a matching entity changes, is added or is removed", async () => {
    const { el, store } = await mountHub<TestConsumeStates>(
      "test-consume-states",
      { "light.kitchen": makeEntity("light.kitchen", "on") }
    );

    const kitchenOff = makeEntity("light.kitchen", "off");
    store.set(kitchenOff);
    await el.updateComplete;
    expect(el.lights).toEqual({ "light.kitchen": kitchenOff });
    expect(el.renderCount).toBe(2);

    const bedroom = makeEntity("light.bedroom", "on");
    store.set(bedroom);
    await el.updateComplete;
    expect(el.lights).toEqual({
      "light.kitchen": kitchenOff,
      "light.bedroom": bedroom,
    });
    expect(el.renderCount).toBe(3);

    store.remove("light.kitchen");
    await el.updateComplete;
    expect(el.lights).toEqual({ "light.bedroom": bedroom });
    expect(el.renderCount).toBe(4);
  });

  it("rescans on replace and keeps the record when nothing matching changed", async () => {
    const kitchen = makeEntity("light.kitchen", "on");
    const { el, store } = await mountHub<TestConsumeStates>(
      "test-consume-states",
      { "light.kitchen": kitchen }
    );
    const lights = el.lights;

    store.replace({
      "light.kitchen": kitchen,
      "switch.fan": makeEntity("switch.fan", "on"),
    });
    await el.updateComplete;
    expect(el.lights).toBe(lights);

    store.replace({});
    await el.updateComplete;
    expect(el.lights).toEqual({});
    expect(el.renderCount).toBe(2);
  });

  it("does not subscribe while `when` is false and catches up when it turns true", async () => {
    const store = createMockEntityStatesStore({
      "light.kitchen": makeEntity("light.kitchen", "on"),
    });
    host = document.createElement("div");
    document.body.appendChild(host);
    new ContextProvider(host, {
      context: entityStatesHubContext,
      initialValue: new EntityStatesHub(store),
    });
    const subscribe = vi.spyOn(store, "subscribe");
    const el = document.createElement(
      "test-consume-states"
    ) as TestConsumeStates;
    el.open = false;
    host.appendChild(el);
    await el.updateComplete;
    expect(el.lights).toEqual({});
    expect(subscribe).not.toHaveBeenCalled();

    store.sync({ "light.bedroom": makeEntity("light.bedroom", "on") });
    el.open = true;
    await el.updateComplete;
    expect(el.lights).toEqual({
      "light.bedroom": store.states.get("light.bedroom"),
    });
    expect(el.renderCount).toBe(2);

    el.open = false;
    await el.updateComplete;
    const lights = el.lights;
    const filterCalls = el.filterCalls;
    store.set(makeEntity("light.bedroom", "off"));
    await el.updateComplete;
    expect(el.lights).toBe(lights);
    expect(el.filterCalls).toBe(filterCalls);
  });
});

describe("consumeEntityRegistryEntry", () => {
  it("does NOT re-render when an unrelated registry entry changes", async () => {
    const kitchen = makeRegistryEntry("light.kitchen", "Kitchen");
    const { el, provider } = await mount<TestConsumeRegistryEntry>(
      "test-consume-registry-entry",
      entitiesContext,
      {
        "light.kitchen": kitchen,
        "light.bedroom": makeRegistryEntry("light.bedroom", "Bedroom"),
      }
    );
    expect(el.entry?.name).toBe("Kitchen");
    expect(el.renderCount).toBe(1);

    provider.setValue({
      "light.kitchen": kitchen,
      "light.bedroom": makeRegistryEntry("light.bedroom", "Bedroom 2"),
    });
    await el.updateComplete;
    expect(el.renderCount).toBe(1);
  });

  it("re-renders when the watched registry entry changes", async () => {
    const { el, provider } = await mount<TestConsumeRegistryEntry>(
      "test-consume-registry-entry",
      entitiesContext,
      {
        "light.kitchen": makeRegistryEntry("light.kitchen", "Kitchen"),
      }
    );
    expect(el.renderCount).toBe(1);

    provider.setValue({
      "light.kitchen": makeRegistryEntry("light.kitchen", "Kitchen renamed"),
    });
    await el.updateComplete;
    expect(el.entry?.name).toBe("Kitchen renamed");
    expect(el.renderCount).toBe(2);
  });
});

describe("consumeLocalize", () => {
  const localizeA = (() => "A") as LocalizeFunc;
  const localizeB = (() => "B") as LocalizeFunc;

  it("does NOT re-render when the i18n context changes but localize is identical", async () => {
    const { el, provider } = await mount<TestConsumeLocalize>(
      "test-consume-localize",
      internationalizationContext,
      makeI18n(localizeA)
    );
    expect(el.localize).toBe(localizeA);
    expect(el.renderCount).toBe(1);

    // New i18n object, same localize reference (e.g. only locale changed).
    provider.setValue(makeI18n(localizeA));
    await el.updateComplete;
    expect(el.renderCount).toBe(1);
  });

  it("re-renders when localize changes", async () => {
    const { el, provider } = await mount<TestConsumeLocalize>(
      "test-consume-localize",
      internationalizationContext,
      makeI18n(localizeA)
    );
    expect(el.renderCount).toBe(1);

    provider.setValue(makeI18n(localizeB));
    await el.updateComplete;
    expect(el.localize).toBe(localizeB);
    expect(el.renderCount).toBe(2);
  });

  it("works without @state(): updates only when localize changes", async () => {
    const { el, provider } = await mount<TestConsumeLocalizeNoState>(
      "test-consume-localize-no-state",
      internationalizationContext,
      makeI18n(localizeA)
    );
    expect(el.localize).toBe(localizeA);
    expect(el.renderCount).toBe(1);

    provider.setValue(makeI18n(localizeA));
    await el.updateComplete;
    expect(el.renderCount).toBe(1);

    provider.setValue(makeI18n(localizeB));
    await el.updateComplete;
    expect(el.localize).toBe(localizeB);
    expect(el.renderCount).toBe(2);
  });
});
