import { afterEach, describe, expect, it, vi } from "vitest";
import { ContextProvider } from "@lit/context";
import { html, LitElement } from "lit";
import type { PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators";
import type {
  EntityStatesChange,
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import {
  entitiesContext,
  entityStatesHubContext,
  internationalizationContext,
} from "../../../src/data/context";
import { EntityStatesController } from "../../../src/common/controllers/entity-states-controller";
import { EntityStatesHub } from "../../../src/state/entity-states-hub";
import {
  consumeAllEntityStates,
  consumeEntityRegistryEntry,
  consumeEntityState,
  consumeEntityStates,
  consumeLocalize,
} from "../../../src/common/decorators/consume-context-entry";
import type { EntityRegistryDisplayEntry } from "../../../src/data/entity/entity_registry";
import type { HomeAssistantInternationalization } from "../../../src/types";
import type { LocalizeFunc } from "../../../src/common/translations/localize";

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
    "test-consume-entity-state-gated": TestConsumeEntityStateGated;
    "test-consume-entity-states": TestConsumeEntityStates;
    "test-consume-registry-entry": TestConsumeRegistryEntry;
    "test-consume-localize": TestConsumeLocalize;
    "test-consume-localize-no-state": TestConsumeLocalizeNoState;
    "test-consume-all-entity-states": TestConsumeAllEntityStates;
    "test-consume-lights": TestConsumeLights;
    "test-entity-states-controller": TestEntityStatesController;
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
  public stateObj?: HassEntityState;

  protected render() {
    return html`${this.stateObj?.state ?? "none"}`;
  }
}

@customElement("test-consume-entity-state-gated")
class TestConsumeEntityStateGated extends RenderCounter {
  @property({ attribute: false }) public context: { entity_id: string } = {
    entity_id: "media_player.a",
  };

  @state()
  @consumeEntityState({ entityIdPath: ["context", "entity_id"] })
  public stateObj?: HassEntityState;

  protected shouldUpdate(changedProps: PropertyValues) {
    return changedProps.has("stateObj");
  }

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
  public stateObjs?: Record<string, HassEntityState>;

  protected render() {
    return html`${Object.keys(this.stateObjs ?? {}).length}`;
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

@customElement("test-consume-all-entity-states")
class TestConsumeAllEntityStates extends RenderCounter {
  @consumeAllEntityStates()
  public states?: ReadonlyMap<string, HassEntityState>;

  protected render() {
    return html`${this.states?.size}`;
  }
}

@customElement("test-consume-lights")
class TestConsumeLights extends RenderCounter {
  @consumeAllEntityStates({
    shouldUpdate: (_states, change) =>
      change.replace ||
      [...change.changed.keys()].some((id) => id.startsWith("light.")),
  })
  public states?: ReadonlyMap<string, HassEntityState>;

  protected render() {
    return html`${this.states?.size}`;
  }
}

@customElement("test-entity-states-controller")
class TestEntityStatesController extends LitElement {
  public changes: EntityStatesChange[] = [];

  public controller = new EntityStatesController(this, (_states, change) => {
    this.changes.push(change);
  });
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
  states: HassEntityStates
): Promise<{ el: T; hub: EntityStatesHub }> => {
  const hub = new EntityStatesHub();
  hub.syncFromRecord(states);
  const { el } = await mount<T>(tag, entityStatesHubContext, hub);
  return { el, hub };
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
    const { el, hub } = await mountHub<TestConsumeEntityState>(
      "test-consume-entity-state",
      { "light.kitchen": kitchen, "light.bedroom": makeEntity("b", "on") }
    );
    const requestUpdate = vi.spyOn(el, "requestUpdate");

    hub.syncFromRecord({
      "light.kitchen": kitchen,
      "light.bedroom": makeEntity("light.bedroom", "off"),
    });
    await el.updateComplete;
    expect(requestUpdate).not.toHaveBeenCalled();
    expect(el.renderCount).toBe(1);
  });

  it("re-renders when the watched entity changes", async () => {
    const { el, hub } = await mountHub<TestConsumeEntityState>(
      "test-consume-entity-state",
      { "light.kitchen": makeEntity("light.kitchen", "on") }
    );

    hub.syncFromRecord({ "light.kitchen": makeEntity("light.kitchen", "off") });
    await el.updateComplete;
    expect(el.stateObj?.state).toBe("off");
    expect(el.renderCount).toBe(2);
  });

  it("switches entity in a single update when the watched host property changes", async () => {
    const { el, hub } = await mountHub<TestConsumeEntityState>(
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
    hub.syncFromRecord({
      "light.kitchen": makeEntity("light.kitchen", "off"),
      "light.bedroom": el.stateObj!,
    });
    await el.updateComplete;
    expect(requestUpdate).not.toHaveBeenCalled();
  });

  it("clears the value when the watched entity is removed", async () => {
    const { el, hub } = await mountHub<TestConsumeEntityState>(
      "test-consume-entity-state",
      { "light.kitchen": makeEntity("light.kitchen", "on") }
    );

    hub.syncFromRecord({ "light.other": makeEntity("light.other", "on") });
    await el.updateComplete;
    expect(el.stateObj).toBeUndefined();
    expect(el.renderCount).toBe(2);
  });

  it("re-subscribes when shouldUpdate rejects a watched path change", async () => {
    const playerA = makeEntity("media_player.a", "playing");
    const playerB = makeEntity("media_player.b", "paused");
    const { el, hub } = await mountHub<TestConsumeEntityStateGated>(
      "test-consume-entity-state-gated",
      {
        "media_player.a": playerA,
        "media_player.b": playerB,
      }
    );
    expect(el.stateObj?.state).toBe("playing");

    el.context = { entity_id: "media_player.b" };
    await el.updateComplete;
    expect(el.stateObj?.state).toBe("paused");
    expect(el.renderCount).toBe(2);

    // Must now ignore A and react to B
    hub.syncFromRecord({
      "media_player.a": makeEntity("media_player.a", "idle"),
      "media_player.b": playerB,
    });
    await el.updateComplete;
    expect(el.renderCount).toBe(2);

    hub.syncFromRecord({
      "media_player.a": makeEntity("media_player.a", "idle"),
      "media_player.b": makeEntity("media_player.b", "playing"),
    });
    await el.updateComplete;
    expect(el.stateObj?.state).toBe("playing");
    expect(el.renderCount).toBe(3);
  });
});

describe("hub consumer lifecycle", () => {
  it("mounts without a provider: value stays undefined and renders once", async () => {
    host = document.createElement("div");
    document.body.appendChild(host);
    const el = document.createElement(
      "test-consume-entity-state"
    ) as TestConsumeEntityState;
    host.appendChild(el);
    await el.updateComplete;

    expect(el.stateObj).toBeUndefined();
    expect(el.renderCount).toBe(1);
  });

  it("unsubscribes on disconnect and syncs on reconnect", async () => {
    const { el, hub } = await mountHub<TestConsumeEntityState>(
      "test-consume-entity-state",
      { "light.kitchen": makeEntity("light.kitchen", "on") }
    );

    el.remove();
    const renderCount = el.renderCount;
    hub.syncFromRecord({ "light.kitchen": makeEntity("light.kitchen", "off") });
    await el.updateComplete;
    expect(el.renderCount).toBe(renderCount);

    host!.appendChild(el);
    await el.updateComplete;
    expect(el.stateObj?.state).toBe("off");
  });
});

describe("consumeEntityStates", () => {
  it("does NOT touch the host when an entity outside the watched set changes", async () => {
    const kitchen = makeEntity("light.kitchen", "on");
    const { el, hub } = await mountHub<TestConsumeEntityStates>(
      "test-consume-entity-states",
      { "light.kitchen": kitchen, "light.bedroom": makeEntity("b", "on") }
    );
    const requestUpdate = vi.spyOn(el, "requestUpdate");

    hub.syncFromRecord({
      "light.kitchen": kitchen,
      "light.bedroom": makeEntity("light.bedroom", "off"),
    });
    await el.updateComplete;
    expect(requestUpdate).not.toHaveBeenCalled();
  });

  it("re-renders once when several watched entities change in one batch", async () => {
    const { el, hub } = await mountHub<TestConsumeEntityStates>(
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

    hub.syncFromRecord({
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
});

describe("consumeEntityStates without data", () => {
  it("stays undefined until the path is set and the hub is ready", async () => {
    const hub = new EntityStatesHub();
    const { el } = await mount<TestConsumeEntityStates>(
      "test-consume-entity-states",
      entityStatesHubContext,
      hub
    );
    expect(el.stateObjs).toBeUndefined();

    hub.syncFromRecord({ "light.kitchen": makeEntity("light.kitchen", "on") });
    el.entityIds = undefined as unknown as string[];
    await el.updateComplete;
    expect(el.stateObjs).toBeUndefined();

    el.entityIds = ["light.kitchen"];
    await el.updateComplete;
    expect(Object.keys(el.stateObjs!)).toEqual(["light.kitchen"]);
  });
});

describe("consumeAllEntityStates", () => {
  it("assigns the live map and updates on every change", async () => {
    const { el, hub } = await mountHub<TestConsumeAllEntityStates>(
      "test-consume-all-entity-states",
      { "light.kitchen": makeEntity("light.kitchen", "on") }
    );
    expect(el.states).toBe(hub.states);

    hub.syncFromRecord({
      "light.kitchen": makeEntity("light.kitchen", "on"),
      "sensor.temp": makeEntity("sensor.temp", "20"),
    });
    await el.updateComplete;
    expect(el.states?.size).toBe(2);
    expect(el.renderCount).toBe(2);
  });

  it("skips updates rejected by shouldUpdate", async () => {
    const { el, hub } = await mountHub<TestConsumeLights>(
      "test-consume-lights",
      { "light.kitchen": makeEntity("light.kitchen", "on") }
    );
    const renderCount = el.renderCount;
    const kitchen = hub.get("light.kitchen")!;

    hub.syncFromRecord({
      "light.kitchen": kitchen,
      "sensor.temp": makeEntity("sensor.temp", "20"),
    });
    await el.updateComplete;
    expect(el.renderCount).toBe(renderCount);

    hub.syncFromRecord({
      "light.kitchen": makeEntity("light.kitchen", "off"),
      "sensor.temp": hub.get("sensor.temp")!,
    });
    await el.updateComplete;
    expect(el.renderCount).toBe(renderCount + 1);
  });
});

describe("EntityStatesController", () => {
  it("reports the initial snapshot and later changes until disconnect", async () => {
    const { el, hub } = await mountHub<TestEntityStatesController>(
      "test-entity-states-controller",
      { "light.kitchen": makeEntity("light.kitchen", "on") }
    );
    expect(el.changes).toHaveLength(1);
    expect(el.changes[0].replace).toBe(true);
    expect(el.controller.states).toBe(hub.states);

    hub.syncFromRecord({});
    expect(el.changes).toHaveLength(2);
    expect([...el.changes[1].changed.keys()]).toEqual(["light.kitchen"]);

    el.remove();
    hub.syncFromRecord({ "light.a": makeEntity("light.a", "on") });
    expect(el.changes).toHaveLength(2);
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
