import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { actionHandlerBind } from "../../../../../src/panels/lovelace/common/directives/action-handler-directive";
import type {
  ActionHandlerDetail,
  ActionHandlerResolution,
} from "../../../../../src/data/lovelace/action_handler";

vi.hoisted(() => {
  Object.assign(globalThis, {
    __STATIC_PATH__: "/",
    __HASS_URL__: "",
    __BUILD__: "modern",
    __VERSION__: "test",
    __BACKWARDS_COMPAT__: false,
    __SUPERVISOR__: false,
    __NAMESPACE__: "frontend",
  });
});

const actionsOn = (el: HTMLElement): string[] => {
  const seen: string[] = [];
  el.addEventListener("action", (ev) => {
    seen.push((ev as CustomEvent<ActionHandlerDetail>).detail.action);
  });
  return seen;
};

const mouse = (type: string, init: MouseEventInit = {}) =>
  new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    detail: 1,
    clientX: 10,
    clientY: 10,
    ...init,
  });

const touch = (
  type: string,
  point: { x: number; y: number } = { x: 10, y: 10 },
  fingers = 1
) => {
  const ev = new Event(type, { bubbles: true, cancelable: true });
  const touches = Array.from(
    { length: type === "touchend" ? fingers - 1 : fingers },
    () => ({
      clientX: point.x,
      clientY: point.y,
    })
  );
  Object.assign(ev, {
    touches,
    changedTouches: [{ clientX: point.x, clientY: point.y }],
  });
  return ev;
};

describe("action-handler container (resolve) bindings", () => {
  let container: HTMLElement;
  let a: HTMLElement;
  let b: HTMLElement;
  let aActions: string[];
  let bActions: string[];

  beforeEach(() => {
    vi.useFakeTimers();
    container = document.createElement("div");
    document.body.appendChild(container);
    a = document.createElement("div");
    b = document.createElement("div");
    aActions = actionsOn(a);
    bActions = actionsOn(b);
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    container.remove();
  });

  // Resolve by x coordinate: left half is a, right half is b.
  const bindByHalf = (options = {}) => {
    const resolve = (x: number): ActionHandlerResolution => ({
      target: x < 50 ? a : b,
      options: {
        hasTap: true,
        hasHold: true,
        hasDoubleClick: true,
        ...options,
      },
    });
    actionHandlerBind(container, { resolve });
  };

  it("fires the resolved target's tap on a plain click", () => {
    bindByHalf({ hasDoubleClick: false, hasHold: false });
    container.dispatchEvent(mouse("mousedown"));
    container.dispatchEvent(mouse("click"));
    expect(aActions).toEqual(["tap"]);
    expect(bActions).toEqual([]);
  });

  it("leaves a child's repeated keydowns uncancelled", () => {
    bindByHalf();
    const input = document.createElement("textarea");
    container.appendChild(input);
    const ev = new KeyboardEvent("keydown", {
      key: " ",
      repeat: true,
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    expect(aActions).toEqual([]);
    expect(bActions).toEqual([]);
  });

  it("stays inert when the resolver returns null", () => {
    actionHandlerBind(container, { resolve: () => null });
    container.dispatchEvent(mouse("mousedown"));
    container.dispatchEvent(mouse("click"));
    vi.runOnlyPendingTimers();
    expect(aActions).toEqual([]);
    expect(bActions).toEqual([]);
  });

  it("fires hold once the hold time elapsed", () => {
    bindByHalf({ hasDoubleClick: false });
    container.dispatchEvent(mouse("mousedown"));
    vi.advanceTimersByTime(500);
    container.dispatchEvent(mouse("click"));
    expect(aActions).toEqual(["hold"]);
  });

  it("aborts when the release resolves to a different target", () => {
    bindByHalf({ hasDoubleClick: false, hasHold: false });
    container.dispatchEvent(mouse("mousedown", { clientX: 10 }));
    container.dispatchEvent(mouse("click", { clientX: 90 }));
    vi.runOnlyPendingTimers();
    expect(aActions).toEqual([]);
    expect(bActions).toEqual([]);
  });

  it("pairs a double tap on the same target", () => {
    bindByHalf({ hasHold: false });
    container.dispatchEvent(mouse("mousedown"));
    container.dispatchEvent(mouse("click", { detail: 1 }));
    container.dispatchEvent(mouse("mousedown"));
    container.dispatchEvent(mouse("click", { detail: 2 }));
    vi.runOnlyPendingTimers();
    expect(aActions).toEqual(["double_tap"]);
  });

  it("keeps double-tap windows independent per target", () => {
    // Tap a, then tap b before a's window closes, then complete b's double
    // tap: a resolves to a plain tap and b to a double_tap — a's expiring
    // window must not clobber b's pending one.
    bindByHalf({ hasHold: false });
    container.dispatchEvent(mouse("mousedown", { clientX: 10 }));
    container.dispatchEvent(mouse("click", { clientX: 10, detail: 1 }));
    vi.advanceTimersByTime(200);
    container.dispatchEvent(mouse("mousedown", { clientX: 90 }));
    container.dispatchEvent(mouse("click", { clientX: 90, detail: 1 }));
    vi.advanceTimersByTime(50); // a's window expires, firing a's tap
    container.dispatchEvent(mouse("mousedown", { clientX: 90 }));
    container.dispatchEvent(mouse("click", { clientX: 90, detail: 2 }));
    vi.runOnlyPendingTimers();
    expect(aActions).toEqual(["tap"]);
    expect(bActions).toEqual(["double_tap"]);
  });

  it("ignores multi-touch presses and their releases", () => {
    bindByHalf({ hasDoubleClick: false, hasHold: false });
    container.dispatchEvent(touch("touchstart", { x: 10, y: 10 }, 2));
    container.dispatchEvent(touch("touchend", { x: 10, y: 10 }, 2));
    vi.runOnlyPendingTimers();
    expect(aActions).toEqual([]);
  });

  it("fires no stray tap when a single-finger press turns into a pinch", () => {
    // Finger 1 down (claims a gesture), finger 2 down (pinch), then lift both:
    // lifting the last finger must not re-resolve into a tap.
    bindByHalf({ hasDoubleClick: false, hasHold: false });
    container.dispatchEvent(touch("touchstart", { x: 10, y: 10 }, 1));
    container.dispatchEvent(touch("touchstart", { x: 40, y: 10 }, 2));
    container.dispatchEvent(touch("touchend", { x: 40, y: 10 }, 2)); // finger 1 up, 1 remains
    container.dispatchEvent(touch("touchend", { x: 10, y: 10 }, 1)); // last finger up
    vi.runOnlyPendingTimers();
    expect(aActions).toEqual([]);
    expect(bActions).toEqual([]);
  });

  it("routes a second finger's press by its own coordinates", () => {
    // touches[0] would be the first finger; changedTouches is the new one.
    bindByHalf({ hasDoubleClick: false, hasHold: false });
    const ev = new Event("touchstart", { bubbles: true, cancelable: true });
    Object.assign(ev, {
      touches: [{ clientX: 90, clientY: 10 }],
      changedTouches: [{ clientX: 90, clientY: 10 }],
    });
    container.dispatchEvent(ev);
    container.dispatchEvent(touch("touchend", { x: 90, y: 10 }));
    expect(bActions).toEqual(["tap"]);
    expect(aActions).toEqual([]);
  });

  it("suppresses the context menu only while it owns a gesture", () => {
    bindByHalf({ hasDoubleClick: false });
    const idleMenu = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    container.dispatchEvent(idleMenu);
    expect(idleMenu.defaultPrevented).toBe(false);

    container.dispatchEvent(touch("touchstart"));
    const gestureMenu = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    container.dispatchEvent(gestureMenu);
    expect(gestureMenu.defaultPrevented).toBe(true);
  });
});

describe("action-handler touch movement", () => {
  let el: HTMLElement;
  let actions: string[];

  beforeEach(() => {
    vi.useFakeTimers();
    el = document.createElement("div");
    document.body.appendChild(el);
    actions = actionsOn(el);
    actionHandlerBind(el, { hasHold: true });
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    el.remove();
  });

  it("still taps when the finger moves a few pixels", () => {
    el.dispatchEvent(touch("touchstart", { x: 10, y: 10 }));
    el.dispatchEvent(touch("touchmove", { x: 14, y: 17 }));
    const end = touch("touchend", { x: 14, y: 17 });
    el.dispatchEvent(end);
    expect(actions).toEqual(["tap"]);
    // No emulated click follows, so the tap fires once.
    expect(end.defaultPrevented).toBe(true);
  });

  it("still holds when the finger moves a few pixels", () => {
    el.dispatchEvent(touch("touchstart", { x: 10, y: 10 }));
    el.dispatchEvent(touch("touchmove", { x: 12, y: 18 }));
    vi.advanceTimersByTime(500);
    el.dispatchEvent(touch("touchend", { x: 12, y: 18 }));
    expect(actions).toEqual(["hold"]);
  });

  it("leaves no hold indicator after a tap with two fingers", () => {
    el.dispatchEvent(touch("touchstart"));
    el.dispatchEvent(touch("touchstart", { x: 40, y: 10 }, 2));
    el.dispatchEvent(touch("touchend", { x: 40, y: 10 }, 2));
    el.dispatchEvent(touch("touchend"));
    vi.advanceTimersByTime(1000);
    const indicator = document.querySelector("action-handler") as HTMLElement;
    expect(indicator.style.transform).toContain("scale(0)");
  });

  it("drops the press once the finger moves past the slop", () => {
    el.dispatchEvent(touch("touchstart", { x: 10, y: 10 }));
    el.dispatchEvent(touch("touchmove", { x: 14, y: 17 }));
    el.dispatchEvent(touch("touchmove", { x: 10, y: 40 }));
    el.dispatchEvent(touch("touchend", { x: 10, y: 40 }));
    vi.advanceTimersByTime(500);
    expect(actions).toEqual([]);
  });

  it("drops the press when the page scrolls", () => {
    el.dispatchEvent(touch("touchstart", { x: 10, y: 10 }));
    document.dispatchEvent(new Event("scroll"));
    el.dispatchEvent(touch("touchend", { x: 10, y: 10 }));
    expect(actions).toEqual([]);
  });

  it("drops the press when the browser takes over the touch", () => {
    // A nested scroller: its scroll event never reaches the document, but the
    // composed pointercancel does.
    const host = document.createElement("div");
    const inner = document.createElement("div");
    host.attachShadow({ mode: "open" }).appendChild(inner);
    el.appendChild(host);
    el.dispatchEvent(touch("touchstart", { x: 10, y: 10 }));
    el.dispatchEvent(touch("touchmove", { x: 14, y: 14 }));
    inner.dispatchEvent(
      new Event("pointercancel", { bubbles: true, composed: true })
    );
    el.dispatchEvent(touch("touchend", { x: 14, y: 14 }));
    vi.advanceTimersByTime(500);
    expect(actions).toEqual([]);
  });
});

describe("action-handler touch focus", () => {
  let el: HTMLElement;
  let previous: HTMLElement;

  beforeEach(() => {
    vi.useFakeTimers();
    previous = document.createElement("button");
    el = document.createElement("div");
    el.tabIndex = 0;
    document.body.append(previous, el);
    previous.focus();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    previous.remove();
    el.remove();
  });

  it("drops the focus of an earlier tap before the action fires", () => {
    let focusedOnAction: Element | null = null;
    el.addEventListener("action", () => {
      focusedOnAction = document.activeElement;
    });
    actionHandlerBind(el);
    el.dispatchEvent(touch("touchstart"));
    el.dispatchEvent(touch("touchend"));
    expect(focusedOnAction).toBe(document.body);
  });

  it("drops a focus inside a shadow root", () => {
    // Like the input of a tapped ha-switch.
    const host = document.createElement("div");
    const inner = document.createElement("button");
    host.attachShadow({ mode: "open" }).appendChild(inner);
    document.body.appendChild(host);
    inner.focus();
    actionHandlerBind(el);
    el.dispatchEvent(touch("touchstart"));
    el.dispatchEvent(touch("touchend"));
    expect(host.shadowRoot!.activeElement).toBeNull();
    host.remove();
  });

  it("keeps the focus when the touch turns into a scroll", () => {
    actionHandlerBind(el);
    el.dispatchEvent(touch("touchstart", { x: 10, y: 10 }));
    el.dispatchEvent(touch("touchmove", { x: 10, y: 40 }));
    el.dispatchEvent(touch("touchend", { x: 10, y: 40 }));
    expect(document.activeElement).toBe(previous);
  });

  it("keeps the focus when the tapped opener is already focused", () => {
    const child = document.createElement("span");
    el.appendChild(child);
    let focusedOnAction: Element | null = null;
    el.addEventListener("action", () => {
      focusedOnAction = document.activeElement;
    });
    actionHandlerBind(el);
    el.focus();
    child.dispatchEvent(touch("touchstart"));
    child.dispatchEvent(touch("touchend"));
    expect(focusedOnAction).toBe(el);
  });

  it("keeps focus on a shadow descendant of the tapped opener", () => {
    const inner = document.createElement("button");
    el.attachShadow({ mode: "open" }).appendChild(inner);
    inner.focus();
    actionHandlerBind(el);
    el.dispatchEvent(touch("touchstart"));
    el.dispatchEvent(touch("touchend"));
    expect(el.shadowRoot!.activeElement).toBe(inner);
  });

  it("keeps focus only for the resolved target on container bindings", () => {
    const container = document.createElement("div");
    const first = document.createElement("button");
    const second = document.createElement("button");
    container.append(first, second);
    document.body.appendChild(container);

    let current: HTMLElement = first;
    actionHandlerBind(container, {
      resolve: () => ({ target: current, options: {} }),
    });

    first.focus();
    container.dispatchEvent(touch("touchstart"));
    container.dispatchEvent(touch("touchend"));
    expect(document.activeElement).toBe(first);

    current = second;
    container.dispatchEvent(touch("touchstart"));
    container.dispatchEvent(touch("touchend"));
    expect(document.activeElement).toBe(document.body);

    container.remove();
  });

  it("leaves the focus of a mouse click to the browser", () => {
    actionHandlerBind(el);
    el.dispatchEvent(mouse("mousedown"));
    el.dispatchEvent(mouse("click"));
    expect(document.activeElement).toBe(previous);
  });
});

describe("action-handler keyboard-only bindings", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it("ignores pointer input but keeps keyboard activation", () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    const actions = actionsOn(el);
    actionHandlerBind(el, { keyboardOnly: true });
    el.dispatchEvent(mouse("mousedown"));
    el.dispatchEvent(mouse("click"));
    expect(actions).toEqual([]);
    el.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        bubbles: true,
        cancelable: true,
      })
    );
    expect(actions).toEqual(["tap"]);
    el.remove();
  });

  it("taps once when a key is held down", () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    const actions = actionsOn(el);
    actionHandlerBind(el, { keyboardOnly: true });
    const keydowns = [false, true, true].map(
      (repeat) =>
        new KeyboardEvent("keydown", {
          key: "Enter",
          repeat,
          bubbles: true,
          cancelable: true,
        })
    );
    keydowns.forEach((ev) => el.dispatchEvent(ev));
    expect(actions).toEqual(["tap"]);
    // The repeats are cancelled too, so they can't scroll or click natively
    expect(keydowns.map((ev) => ev.defaultPrevented)).toEqual([
      true,
      true,
      true,
    ]);
    el.remove();
  });
});
