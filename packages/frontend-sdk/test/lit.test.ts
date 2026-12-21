import { ContextProvider, createContext } from "@lit/context";
import type { HassEntityStates } from "home-assistant-js-websocket";
import { html, LitElement } from "lit";
import { property, state } from "lit/decorators";
import { afterEach, describe, expect, it } from "vitest";
import type { EntityStates, HassEntityState } from "../src";
import {
  consumeAllEntityStates,
  consumeEntityState,
  consumeEntityStates,
} from "../src/lit";
import { entity, FakeHub } from "./helpers";

const statesContext = createContext<HassEntityStates>("states");
const hubContext = createContext<FakeHub>("entityStatesHub");

class TestCard extends LitElement {
  @property({ attribute: false }) public config?: { entity?: string };

  @state()
  @consumeEntityState({ entityIdPath: ["config", "entity"] })
  public stateObj?: HassEntityState | null;

  protected render() {
    return html`${this.stateObj?.state ?? "unknown"}`;
  }
}
customElements.define("sdk-test-card", TestCard);

class TestPlainCard extends LitElement {
  @consumeEntityState({ entityIdPath: ["entityId"] })
  public stateObj?: HassEntityState | null;

  public entityId = "light.kitchen";

  protected render() {
    return html`${this.stateObj?.state ?? "unknown"}`;
  }
}
customElements.define("sdk-test-plain-card", TestPlainCard);

class TestCountCard extends LitElement {
  @consumeAllEntityStates()
  public states?: EntityStates | null;

  public statesChanged = false;

  protected willUpdate(changedProperties: Map<PropertyKey, unknown>) {
    this.statesChanged = changedProperties.has("states");
  }

  protected render() {
    return html`${this.states?.size ?? 0}`;
  }
}
customElements.define("sdk-test-count-card", TestCountCard);

class TestQuietCard extends LitElement {
  @consumeAllEntityStates({
    shouldUpdate: (_states, change) =>
      change.replace || change.changed.has("light.kitchen"),
  })
  public states?: EntityStates | null;

  protected render() {
    return html`${this.states?.size ?? 0}`;
  }
}
customElements.define("sdk-test-quiet-card", TestQuietCard);

class TestMembersCard extends LitElement {
  @property({ attribute: false }) public members?: string[];

  @state()
  @consumeEntityStates({ entityIdPath: ["members"] })
  public memberStates?: Record<string, HassEntityState> | null;

  protected render() {
    return html`${Object.keys(this.memberStates ?? {}).join(",")}`;
  }
}
customElements.define("sdk-test-members-card", TestMembersCard);

class TestStandardCard extends LitElement {
  public entityId = "light.kitchen";

  public stateObj?: HassEntityState | null;

  public constructor() {
    super();
    standardInitializers.forEach((initializer) => initializer.call(this));
  }
}
const standardInitializers: ((this: unknown) => void)[] = [];
consumeEntityState({ entityIdPath: ["entityId"] })(undefined, {
  kind: "field",
  name: "stateObj",
  addInitializer: (initializer: (this: unknown) => void) => {
    standardInitializers.push(initializer);
  },
  access: {
    set: (
      card: TestStandardCard,
      value: HassEntityState | null | undefined
    ) => {
      card.stateObj = value;
    },
  },
} as unknown as ClassFieldDecoratorContext<
  TestStandardCard,
  HassEntityState | null | undefined
>);
customElements.define("sdk-test-standard-card", TestStandardCard);

// A standard decorator on `#states`, which Lit cannot read by name
const privateStates = new WeakMap<object, EntityStates | null | undefined>();
class TestPrivateCard extends LitElement {
  public constructor() {
    super();
    privateInitializers.forEach((initializer) => initializer.call(this));
  }

  protected render() {
    return html`${privateStates.get(this)?.size ?? 0}`;
  }
}
const privateInitializers: ((this: unknown) => void)[] = [];
consumeAllEntityStates()(undefined, {
  kind: "field",
  name: "#states",
  private: true,
  addInitializer: (initializer: (this: unknown) => void) => {
    privateInitializers.push(initializer);
  },
  access: {
    set: (card: TestPrivateCard, value: EntityStates | null | undefined) => {
      privateStates.set(card, value);
    },
  },
} as unknown as ClassFieldDecoratorContext<
  TestPrivateCard,
  EntityStates | null | undefined
>);
customElements.define("sdk-test-private-card", TestPrivateCard);

class TestSelfRemovingCard extends LitElement {
  public entityId = "light.kitchen";

  public received = 0;

  public set stateObj(_value: HassEntityState | null | undefined) {
    this.received++;
    this.remove();
  }
}
consumeEntityState({ entityIdPath: ["entityId"] })(
  TestSelfRemovingCard.prototype,
  "stateObj"
);
customElements.define("sdk-test-self-removing-card", TestSelfRemovingCard);

declare global {
  interface HTMLElementTagNameMap {
    "sdk-test-card": TestCard;
    "sdk-test-plain-card": TestPlainCard;
    "sdk-test-count-card": TestCountCard;
    "sdk-test-quiet-card": TestQuietCard;
    "sdk-test-members-card": TestMembersCard;
    "sdk-test-standard-card": TestStandardCard;
    "sdk-test-private-card": TestPrivateCard;
    "sdk-test-self-removing-card": TestSelfRemovingCard;
  }
}

// A missing entity sets the field to `undefined`, so the field must accept it
export class TestStrictCard extends LitElement {
  // @ts-expect-error The field does not accept `undefined`
  @consumeEntityState({ entityIdPath: ["entityId"] })
  public stateObj: HassEntityState | null = null;

  public entityId = "light.kitchen";
}

const mountStates = (initialValue: HassEntityStates) => {
  const root = document.createElement("div");
  document.body.append(root);
  const provider = new ContextProvider(root, {
    context: statesContext,
    initialValue,
  });
  return { root, provider };
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("consumeEntityState", () => {
  it("follows the entity ID path and the entity state", async () => {
    const { root, provider } = mountStates({
      "light.kitchen": entity("light.kitchen", "on"),
      "light.hall": entity("light.hall", "off"),
    });
    const card = document.createElement("sdk-test-card");
    card.config = { entity: "light.kitchen" };
    root.append(card);
    await card.updateComplete;
    expect(card.shadowRoot!.textContent).toBe("on");

    card.config = { entity: "light.hall" };
    await card.updateComplete;
    expect(card.shadowRoot!.textContent).toBe("off");

    provider.setValue({ "light.hall": entity("light.hall", "on") });
    await card.updateComplete;
    expect(card.shadowRoot!.textContent).toBe("on");

    card.config = {};
    await card.updateComplete;
    expect(card.stateObj).toBeUndefined();

    card.config = { entity: "light.hall" };
    await card.updateComplete;
    card.remove();
    provider.setValue({ "light.hall": entity("light.hall", "off") });
    expect(card.stateObj?.state).toBe("on");
  });

  it("keeps a field without @state() current without updating the host", async () => {
    const { root, provider } = mountStates({
      "light.kitchen": entity("light.kitchen", "on"),
    });
    const card = document.createElement("sdk-test-plain-card");
    root.append(card);
    await card.updateComplete;
    expect(card.shadowRoot!.textContent).toBe("on");

    provider.setValue({ "light.kitchen": entity("light.kitchen", "off") });
    await card.updateComplete;
    expect(card.stateObj?.state).toBe("off");
    expect(card.shadowRoot!.textContent).toBe("on");
  });

  it("stops when the first value removes the host", () => {
    const { root, provider } = mountStates({
      "light.kitchen": entity("light.kitchen", "on"),
    });
    const card = document.createElement("sdk-test-self-removing-card");
    root.append(card);
    expect(card.isConnected).toBe(false);

    provider.setValue({ "light.kitchen": entity("light.kitchen", "off") });
    expect(card.received).toBe(1);
  });

  it("works as a standard decorator", async () => {
    const light = entity("light.kitchen", "on");
    const { root } = mountStates({ "light.kitchen": light });
    const card = document.createElement("sdk-test-standard-card");
    root.append(card);
    await card.updateComplete;
    expect(card.stateObj).toBe(light);
  });
});

describe("consumeEntityStates", () => {
  it("gives the existing entities and follows the IDs", async () => {
    const { root, provider } = mountStates({
      "light.kitchen": entity("light.kitchen", "on"),
      "light.hall": entity("light.hall", "off"),
    });
    const card = document.createElement("sdk-test-members-card");
    card.members = ["light.kitchen", "light.missing"];
    root.append(card);
    await card.updateComplete;
    expect(card.shadowRoot!.textContent).toBe("light.kitchen");

    card.members = ["light.kitchen", "light.hall"];
    await card.updateComplete;
    expect(card.shadowRoot!.textContent).toBe("light.kitchen,light.hall");

    provider.setValue({ "light.hall": entity("light.hall", "off") });
    await card.updateComplete;
    expect(card.shadowRoot!.textContent).toBe("light.hall");
  });

  it("only changes when one of the entities changes in the hub", async () => {
    const root = document.createElement("div");
    document.body.append(root);
    const hub = new FakeHub();
    new ContextProvider(root, { context: hubContext, initialValue: hub });
    const card = document.createElement("sdk-test-members-card");
    card.members = ["light.kitchen"];
    root.append(card);
    await card.updateComplete;
    expect(card.memberStates).toEqual({});

    hub.set(entity("light.kitchen", "on"));
    await card.updateComplete;
    const memberStates = card.memberStates;
    expect(card.shadowRoot!.textContent).toBe("light.kitchen");

    hub.set(entity("sensor.power", "10"));
    expect(card.memberStates).toBe(memberStates);
  });

  it("is null without entity states, like in Home Assistant", async () => {
    const card = document.createElement("sdk-test-members-card");
    card.members = ["light.missing"];
    document.body.append(card);
    await card.updateComplete;
    expect(card.memberStates).toBeNull();

    const { root } = mountStates({});
    root.append(card);
    await card.updateComplete;
    expect(card.memberStates).toEqual({});
  });
});

describe("consumeAllEntityStates", () => {
  it("updates the host when the hub's map changes in place", async () => {
    const root = document.createElement("div");
    document.body.append(root);
    const hub = new FakeHub();
    new ContextProvider(root, { context: hubContext, initialValue: hub });
    const card = document.createElement("sdk-test-count-card");
    root.append(card);
    await card.updateComplete;
    expect(card.shadowRoot!.textContent).toBe("0");

    hub.set(entity("light.kitchen", "on"));
    await card.updateComplete;
    expect(card.shadowRoot!.textContent).toBe("1");
    expect(card.statesChanged).toBe(true);
  });

  it("updates the host when the states go away", async () => {
    const { root, provider } = mountStates({
      "light.kitchen": entity("light.kitchen", "on"),
    });
    const card = document.createElement("sdk-test-count-card");
    root.append(card);
    await card.updateComplete;
    expect(card.shadowRoot!.textContent).toBe("1");

    provider.setValue(undefined as unknown as HassEntityStates);
    await card.updateComplete;
    expect(card.shadowRoot!.textContent).toBe("0");
  });

  it("updates the host for a private standard field", async () => {
    const { root, provider } = mountStates({
      "light.kitchen": entity("light.kitchen", "on"),
    });
    const card = document.createElement("sdk-test-private-card");
    root.append(card);
    await card.updateComplete;
    expect(card.shadowRoot!.textContent).toBe("1");

    provider.setValue({
      "light.kitchen": entity("light.kitchen", "on"),
      "light.hall": entity("light.hall", "off"),
    });
    await card.updateComplete;
    expect(card.shadowRoot!.textContent).toBe("2");
  });

  it("lets shouldUpdate skip changes to other entities", async () => {
    const root = document.createElement("div");
    document.body.append(root);
    const hub = new FakeHub();
    new ContextProvider(root, { context: hubContext, initialValue: hub });
    const card = document.createElement("sdk-test-quiet-card");
    root.append(card);
    await card.updateComplete;

    hub.set(entity("sensor.power", "10"));
    await card.updateComplete;
    expect(card.states?.size).toBe(1);
    expect(card.shadowRoot!.textContent).toBe("0");

    hub.set(entity("light.kitchen", "on"));
    await card.updateComplete;
    expect(card.shadowRoot!.textContent).toBe("2");
  });
});
