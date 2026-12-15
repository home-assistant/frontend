import type { LitElement, ReactiveController } from "lit";
import type { NavigationSettings } from "../../data/lovelace/config/navigation-settings";

type Group = HTMLElementTagNameMap["ha-tab-group"];
type Tab = HTMLElementTagNameMap["ha-tab-group-tab"];

interface Header {
  header?: HTMLElement;
  group?: Group;
  current?: number;
  refresh: () => void;
}

const HOLD = 3000;
const OPEN = 180;
const CLOSE = 300;

// The brief settle is bounded above the resting edge. No exposed sliver of
// the dashboard, no scale transform on glyphs, and no oscillating spring.
export function navigationProgress(t: number, opening: boolean) {
  if (opening) return 1 - (1 - t) ** 3;
  if (t < 0.75) return (1 - t / 0.75) ** 2;
  return 0.045 * Math.sin((t - 0.75) * Math.PI * 4) ** 2;
}

export const confirmationDuration = (title: string) =>
  1500 + Math.min(2500, Math.max(0, Array.from(title).length - 16) * 55);

const center = (element: Element) => {
  const rect = element.getBoundingClientRect();
  return rect.left + rect.width / 2;
};

// A single owner for contact, the user intent that initiated a route, and
// the transient geometry. The tab group still performs all view selection.
export class NavigationFeedback implements ReactiveController {
  public transient = false;
  public opening = false;
  public moving = false;
  public restHeight?: number;
  public restGutter = 0;
  public restSeparate = false;
  public message?: {
    title: string;
    icon?: string;
    duration: number;
    top: number;
  };
  private _settings?: NavigationSettings;
  private _listening?: AbortController;
  private _scrollElement?: HTMLElement;
  private _press?: {
    id: number;
    tab?: Tab;
    x: number;
    y: number;
    canceled: boolean;
  };
  private _blockClick = false;
  private _touching = false;
  private _keyboard = false;
  private _key?: string;
  private _intent?: { index: number; x: number };
  private _pending?: { index: number; x: number };
  private _pendingTimer?: number;
  private _holdTimer?: number;
  private _messageTimer?: number;
  private _frame?: number;
  private _progress = 0;
  private _motionId = 0;
  private _restTabs: { center: number; left: number; right: number }[] = [];
  private _restLimit = 0;
  private _reduced?: MediaQueryList;

  constructor(
    private _host: LitElement,
    private _read: () => Header
  ) {
    _host.addController(this);
  }

  public configure(settings?: NavigationSettings) {
    const old = this._settings;
    if (
      old?.size !== settings?.size ||
      old?.expand_on_tap !== settings?.expand_on_tap ||
      old?.show_tab_confirmation !== settings?.show_tab_confirmation
    ) {
      this._reset();
    }
    this._settings = settings;
  }

  public hostUpdated() {
    const { group } = this._read();
    if (!this._settings || !group) {
      this._disconnect();
      return;
    }
    // Leaving the dashboard editor can replace the group. Its first render
    // may finish after the host's last update, before the first tap.
    if (!group.nav) {
      this._disconnect();
      void group.updateComplete.then(() => {
        if (group.isConnected && group.nav && this._read().group === group) {
          this.hostUpdated();
        }
      });
      return;
    }
    if (this._scrollElement === group.nav) return;
    this._disconnect();
    this._scrollElement = group.nav;
    this._listening = new AbortController();
    const signal = this._listening.signal;
    const capture = { capture: true, signal };
    window.addEventListener("pointerdown", this._down, capture);
    window.addEventListener("pointerup", this._up, capture);
    window.addEventListener("pointercancel", this._cancel, capture);
    window.addEventListener("touchstart", this._touch, {
      ...capture,
      passive: true,
    });
    window.addEventListener("touchend", this._touch, capture);
    window.addEventListener("touchcancel", this._touch, capture);
    window.addEventListener("click", this._click, capture);
    window.addEventListener("keydown", this._keyDown, capture);
    window.addEventListener("keyup", this._keyUp, capture);
    window.addEventListener("focusin", this._focus, capture);
    window.addEventListener("blur", this._blur, { signal });
    document.addEventListener("visibilitychange", this._blur, { signal });
    group.nav.addEventListener("scroll", this._scroll, {
      signal,
      passive: true,
    });
    this._reduced = matchMedia("(prefers-reduced-motion: reduce)");
    this._reduced.addEventListener("change", this._motionChange, { signal });
  }

  public hostDisconnected() {
    this._disconnect();
    this._reset();
  }

  private _disconnect() {
    this._listening?.abort();
    this._listening = undefined;
    this._scrollElement = undefined;
  }

  private _inHeader(ev: Event) {
    const header = this._read().header;
    return header && ev.composedPath().includes(header);
  }

  private _tab(ev: Event) {
    const tab = ev
      .composedPath()
      .find(
        (el): el is Tab =>
          el instanceof HTMLElement && el.localName === "ha-tab-group-tab"
      );
    return tab && !tab.disabled && tab.parentElement === this._read().group
      ? tab
      : undefined;
  }

  private _down = (ev: PointerEvent) => {
    this._keyboard = false;
    this._blockClick = false;
    if (this._press) {
      this._press.canceled = true;
      return;
    }
    if (!ev.isPrimary || ev.button !== 0 || !this._inHeader(ev)) return;
    this._press = {
      id: ev.pointerId,
      tab: this._tab(ev),
      x: ev.clientX,
      y: ev.clientY,
      canceled: false,
    };
    clearTimeout(this._holdTimer);
    const nav = this._scrollElement;
    // Stop a previous smooth scroll before the second contact can move.
    if (nav) nav.scrollTo({ left: nav.scrollLeft, behavior: "instant" });
  };

  private _touch = (ev: TouchEvent) => {
    if (this._touching || this._inHeader(ev)) {
      this._touching = ev.touches.length > 0;
      if (!this._touching) this._renew();
    }
  };

  private _up = (ev: PointerEvent) => {
    const press = this._press;
    if (!press || ev.pointerId !== press.id) return;
    const rect = press.tab?.getBoundingClientRect();
    this._blockClick =
      press.canceled ||
      (rect !== undefined &&
        (ev.clientX < rect.left ||
          ev.clientX >= rect.right ||
          ev.clientY < rect.top ||
          ev.clientY >= rect.bottom ||
          Math.hypot(ev.clientX - press.x, ev.clientY - press.y) > 12));
    this._press = undefined;
    this._renew();
  };

  private _cancel = (ev: PointerEvent) => {
    if (this._press?.id !== ev.pointerId) return;
    this._press = undefined;
    this._blockClick = true;
    this._renew();
  };

  private _click = (ev: MouseEvent) => {
    if (!this._inHeader(ev)) return;
    if (this._blockClick && ev.detail) {
      ev.preventDefault();
      ev.stopPropagation();
      this._blockClick = false;
      return;
    }
    this._renew();
    if (ev.button || ev.altKey || ev.metaKey || ev.ctrlKey || ev.shiftKey) {
      return;
    }
    const tab = this._tab(ev);
    if (!tab) return;
    this._activate(tab);
  };

  private _activate(tab: Tab) {
    const index = Number(tab.panel);
    const { current, group } = this._read();
    if (index === current && group?.active === tab.panel && !this._pending) {
      this._show(tab, center(tab));
      return;
    }
    this._remember(index, center(tab));
  }

  private _remember(index: number, x: number) {
    const intent = { index, x };
    this._intent = intent;
    // Web Awesome emits wa-tab-show synchronously within the click/key.
    window.setTimeout(() => {
      if (this._intent === intent) this._intent = undefined;
    });
  }

  private _keyDown = (ev: KeyboardEvent) => {
    if (!this._inHeader(ev)) return;
    this._keyboard = true;
    this._key = ev.key;
    if (ev.key === "Escape") {
      if (this._read().header?.querySelector("ha-dropdown[open]")) return;
      this._keyboard = false;
      this._dismiss();
      this._close();
      return;
    }
    const tab = this._tab(ev);
    if (!tab || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (ev.key === "Enter" || ev.key === " ") {
      if (!ev.repeat) this._activate(tab);
    } else if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(ev.key)) {
      this._remember(-1, center(tab));
    }
  };

  private _keyUp = (ev: KeyboardEvent) => {
    if (ev.key === this._key) {
      this._key = undefined;
      this._renew();
    }
  };

  private _focus = (ev: FocusEvent) => {
    if (!this._inHeader(ev) && this._keyboard) {
      this._keyboard = false;
      this._dismiss();
      this._close();
    }
  };

  private _scroll = () => {
    if (this._press && !this.moving) this._press.canceled = true;
    if (!this.moving) this._renew();
  };

  private _blur = () => {
    this._reset();
    this._host.requestUpdate();
  };

  private _motionChange = () => {
    if (this.moving && this._reduced?.matches) this._finish(this.opening);
  };

  // Called only by the existing wa-tab-show handler, before navigate().
  public get inFlight() {
    return Boolean(this._pending);
  }

  public expectRoute(index: number) {
    const intent = this._intent;
    this._intent = undefined;
    if (!intent || (intent.index !== -1 && intent.index !== index)) return;
    this._dismiss();
    this._pending = { index, x: intent.x };
    clearTimeout(this._pendingTimer);
    this._pendingTimer = window.setTimeout(() => {
      this._pending = undefined;
    }, 1000);
  }

  public routeChanged(index?: number) {
    if (this._pending && index === this._pending.index) return;
    if (this.transient || this.message || this._pending) {
      this._reset();
      this._host.requestUpdate();
    }
  }

  public mounted(index: number) {
    const pending = this._pending;
    if (!pending || pending.index !== index) return;
    this._pending = undefined;
    clearTimeout(this._pendingTimer);
    const tab = this._read().group?.querySelector<Tab>(
      `ha-tab-group-tab[panel="${index}"]`
    );
    if (tab && !tab.disabled) this._show(tab, pending.x);
  }

  private _dismiss() {
    clearTimeout(this._messageTimer);
    if (this.message) {
      this.message = undefined;
      this._host.requestUpdate();
    }
  }

  private _show(tab: Tab, x: number) {
    const settings = this._settings;
    if (!settings) return;
    this._dismiss();
    const title = tab.getAttribute("aria-label");
    const icon = tab.querySelector("ha-icon")?.icon;
    if (
      title &&
      (settings.show_tab_confirmation === "all" ||
        (settings.show_tab_confirmation && tab.classList.contains("icon-only")))
    ) {
      const duration = confirmationDuration(title);
      const header = this._read().header;
      const top = header
        ? header.getBoundingClientRect().bottom / (header.currentCSSZoom || 1)
        : 0;
      this.message = { title, icon, duration, top };
      this._host.requestUpdate();
      this._messageTimer = window.setTimeout(
        () => this._dismiss(),
        duration + 280
      );
    }
    if (!settings.expand_on_tap || settings.size === "large") return;
    if (!this.opening) this._open(tab, x);
    this._renew();
  }

  private _renew() {
    if (!this.opening) return;
    clearTimeout(this._holdTimer);
    this._holdTimer = window.setTimeout(() => {
      if (
        this._press ||
        this._touching ||
        this._key ||
        this._keyboard ||
        Array.from(
          this._read().header?.querySelectorAll("ha-dropdown") ?? []
        ).some((item) => item.open)
      ) {
        this._renew();
        return;
      }
      this._close();
    }, HOLD);
  }

  private async _open(tab: Tab, x: number) {
    const { header, group, refresh } = this._read();
    if (!header || !group?.nav) return;
    const id = ++this._motionId;
    const nav = group.nav;
    const scroll = nav.scrollLeft;
    const zoom = header.currentCSSZoom || 1;
    if (!this.transient) {
      this.restHeight = header.getBoundingClientRect().height / zoom;
      this.restSeparate = Boolean(
        header.parentElement?.classList.contains("separate-tabs")
      );
      this.restGutter = group.classList.contains("gutters")
        ? Math.round((group.clientWidth - nav.clientWidth) / 2)
        : 0;
      this._restLimit =
        Math.max(0, nav.scrollWidth - nav.clientWidth) *
        (getComputedStyle(nav).direction === "rtl" ? -1 : 1);
      const strip = nav.getBoundingClientRect();
      this._restTabs = Array.from(group.children, (el) => {
        const box = el.getBoundingClientRect();
        return {
          center: center(el) + scroll * zoom,
          left: strip.left + box.width / 2,
          right: strip.right - box.width / 2,
        };
      });
    }
    this.transient = this.opening = this.moving = true;
    this._host.requestUpdate();
    await this._host.updateComplete;
    if (id !== this._motionId) return;
    // Measure the destination once, including any newly required gutters.
    header.style.setProperty("--nav-progress", "1");
    refresh();
    await this._host.updateComplete;
    if (id !== this._motionId) return;
    const rect = nav.getBoundingClientRect();
    const half = tab.getBoundingClientRect().width / 2;
    const target = Math.max(rect.left + half, Math.min(x, rect.right - half));
    if (this.message) {
      this.message.top = header.getBoundingClientRect().bottom / zoom;
      this._host.requestUpdate();
    }
    nav.scrollLeft += (center(tab) - target) / zoom;
    const end = nav.scrollLeft;
    this._animate(true, scroll, end);
  }

  private _close() {
    if (!this.opening) return;
    this.opening = false;
    this.moving = true;
    this._host.requestUpdate();
    const { group, current } = this._read();
    if (!group || current === undefined) {
      this._finish(false);
      return;
    }
    const rest = this._restTabs[current];
    const point = center(group.children[current] || group);
    const offset = rest
      ? (rest.center - Math.max(rest.left, Math.min(point, rest.right))) /
        (group.currentCSSZoom || 1)
      : 0;
    this._animate(
      false,
      group.nav.scrollLeft,
      Number.isFinite(offset)
        ? Math.max(
            Math.min(0, this._restLimit),
            Math.min(Math.max(0, this._restLimit), offset)
          )
        : 0
    );
  }

  private _animate(opening: boolean, scroll: number, end: number) {
    const { header, group } = this._read();
    if (!header || !group) return;
    const id = ++this._motionId;
    cancelAnimationFrame(this._frame ?? 0);
    const initial = this._progress;
    const distance = opening ? 1 - initial : initial;
    const duration = (opening ? OPEN : CLOSE) * distance;
    if (this._reduced?.matches || duration < 1) {
      group.nav.scrollLeft = end;
      this._finish(opening);
      return;
    }
    let elapsed = 0;
    let last = performance.now();
    const run = (time: number) => {
      if (id !== this._motionId) return;
      if (!this._press && !this._touching) {
        elapsed += Math.max(0, time - last);
        const t = Math.min(1, elapsed / duration);
        const k = navigationProgress(t, opening);
        this._progress = opening ? initial + distance * k : distance * k;
        header.style.setProperty("--nav-progress", String(this._progress));
        if (scroll !== end) {
          group.nav.scrollLeft =
            scroll + (end - scroll) * (opening ? k : 1 - k);
        }
        if (t === 1) {
          this._finish(opening);
          return;
        }
      }
      last = time;
      this._frame = requestAnimationFrame(run);
    };
    run(last);
  }

  private _finish(opening: boolean) {
    ++this._motionId;
    cancelAnimationFrame(this._frame ?? 0);
    this._progress = opening ? 1 : 0;
    this.moving = false;
    this.opening = this.transient = opening;
    const { header } = this._read();
    header?.style.removeProperty("--nav-progress");
    if (!opening) {
      this.restHeight = undefined;
      this._restTabs = [];
    }
    this._host.requestUpdate();
  }

  private _reset() {
    clearTimeout(this._holdTimer);
    clearTimeout(this._pendingTimer);
    this._pending = this._intent = undefined;
    this._press = undefined;
    this._key = undefined;
    this._keyboard = this._touching = this._blockClick = false;
    this._dismiss();
    if (this.transient) this._finish(false);
  }
}
