import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { transform } from "../../common/decorators/transform";
import type { LocalizeFunc } from "../../common/translations/localize";
import { configContext } from "../../data/context";
import type { NavigationSettings } from "../../data/lovelace/config/navigation-settings";
import type { LovelaceViewConfig } from "../../data/lovelace/config/view";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  PanelInfo,
} from "../../types";
import "./hui-root";
import type { ExtraActionItem } from "./hui-root";
import { renderConfirmation } from "./navigation-confirmation";
import {
  confirmationDuration,
  type NavigationFeedback,
} from "./navigation-feedback";
import { navigationStyles } from "./navigation-styles";

type Group = HTMLElementTagNameMap["ha-tab-group"];
export interface NavigationSource {
  header: HTMLElement;
  fileMode: boolean;
  panel?: PanelInfo;
  resourceMode: "yaml" | "storage";
  extraActions?: ExtraActionItem[];
  getHass: () => HomeAssistant;
  narrow: () => boolean;
  views: LovelaceViewConfig[];
  selected: number;
}

export interface NavigationSample {
  resourceMode: NavigationSource["resourceMode"];
  overlayOpen: boolean;
  mode: "measure" | "strip" | "full";
  settings: NavigationSettings;
  views: LovelaceViewConfig[];
  selected: number;
  select: (index: number) => void;
  rendered: (group: Group | undefined, expanded: boolean) => void;
}

const key = "ui.panel.config.lovelace.dashboards.detail.navigation";

// Account for arrows that sit on top of the track in Small. Enlarged
// layouts reserve their own gutters, already outside the scrollport.
function tabGeometry(group: Group) {
  const area = group.nav.getBoundingClientRect();
  let { left, right } = area;
  for (const button of group.shadowRoot!.querySelectorAll<HTMLElement>(
    "[part~=scroll-button]"
  )) {
    const rect = button.getBoundingClientRect();
    if (!rect.width) continue;
    if (rect.left <= area.left + 1) left = Math.max(left, rect.right);
    if (rect.right >= area.right - 1) right = Math.min(right, rect.left);
  }
  const tabs = Array.from(group.children, (item) =>
    item.getBoundingClientRect()
  );
  return {
    visible: tabs.filter(
      (tab) => tab.width && tab.left >= left - 0.5 && tab.right <= right + 0.5
    ).length,
    widths: tabs.map((tab) => tab.width),
  };
}

@customElement("hui-navigation-preview")
export class HuiNavigationPreview extends LitElement {
  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: ({ user }) => user?.id,
  })
  private _userId?: string;

  @property({ attribute: false }) public source?: NavigationSource;
  @property({ attribute: false }) public settings!: NavigationSettings;
  @property({ type: Boolean, reflect: true }) public full = false;
  @property({ attribute: false }) public overlayOnly = false;

  @state() private _width = 0;
  @state() private _left = 0;
  @state() private _selected = 0;
  @state() private _expanded = false;
  @state() private _geometry?: ReturnType<typeof tabGeometry>;
  @state() private _example?: NavigationFeedback["message"];
  @state() private _held = false;
  private _views: LovelaceViewConfig[] = [];
  private _frame?: number;
  private _dismiss?: number;
  private _probe?: Group;
  private _observer = new ResizeObserver(() => this._resize());

  public connectedCallback() {
    super.connectedCallback();
    if (this.full) this.source?.header.toggleAttribute("data-previewing", true);
    if (this.source && !this.overlayOnly) {
      this._observer.observe(this.source.header);
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    if (this.full) this.source?.header.removeAttribute("data-previewing");
    this._observer.disconnect();
    cancelAnimationFrame(this._frame ?? 0);
    this._frame = undefined;
    clearTimeout(this._dismiss);
    this._example = undefined;
    this._held = false;
  }

  protected willUpdate(changed: PropertyValues) {
    if (changed.has("source") || changed.has("_userId")) {
      this._observer.disconnect();
      this._probe = undefined;
      const source = this.source;
      if (!source) return;
      if (!this.overlayOnly) this._observer.observe(source.header);
      this._resize();
      // Drop restricted views entirely before producing any preview DOM.
      this._views = source.views.filter(
        (view) =>
          !view.subview &&
          (view.visible === undefined ||
            view.visible === true ||
            (Array.isArray(view.visible) &&
              view.visible.some((entry) => entry.user === this._userId)))
      );
      this._selected = Math.max(
        0,
        this._views.indexOf(source.views[source.selected])
      );
    }
    if (
      changed.has("settings") &&
      changed.get("settings")?.show_tab_confirmation !==
        this.settings.show_tab_confirmation
    ) {
      this._cancel();
    }
  }

  private _resize() {
    const header = this.source?.header;
    if (!header) return;
    const rect = header.getBoundingClientRect();
    const zoom = header.currentCSSZoom || 1;
    this._left = rect.left / zoom;
    this._width = rect.width / zoom;
    this._measure();
  }

  private _measure = () => {
    if (this._frame !== undefined || !this._probe?.nav) return;
    this._frame = requestAnimationFrame(() => {
      this._frame = undefined;
      if (!this._probe?.nav || !this.isConnected) return;
      const next = tabGeometry(this._probe);
      if (
        next.visible !== this._geometry?.visible ||
        next.widths.length !== this._geometry.widths.length ||
        next.widths.some((width, i) => width !== this._geometry!.widths[i])
      ) {
        this._geometry = next;
      }
    });
  };

  private _measured = (group?: Group) => {
    if (!group?.nav) return;
    if (group !== this._probe) {
      this._probe = group;
      this._observer.observe(group.nav);
      for (const tab of group.children) this._observer.observe(tab);
    }
    this._measure();
  };

  private _rendered = (_group: Group | undefined, expanded: boolean) => {
    this._expanded = expanded;
  };

  private _select = (index: number) => {
    this._cancel();
    this._selected = index;
  };

  private _cancel() {
    clearTimeout(this._dismiss);
    this._held = false;
    this._example = undefined;
  }

  public preview(hold = false) {
    const mode = this.settings.show_tab_confirmation;
    if (!mode) return;
    const current = this._views[this._selected];
    const view =
      mode === true &&
      (!current?.icon || (current.show_icon_and_title && current.title))
        ? this._views.find((v) => v.icon && !(v.show_icon_and_title && v.title))
        : current;
    if (!view) return;
    clearTimeout(this._dismiss);
    const title =
      view.title?.trim() ||
      this._localize("ui.panel.lovelace.views.unnamed_view");
    if (!this._held || !hold) {
      this._example = {
        title,
        icon: view.icon,
        top: 0,
        duration: confirmationDuration(title),
      };
    }
    this._held = hold;
    if (!hold) this.release();
  }

  public release() {
    if (!this._example) return;
    clearTimeout(this._dismiss);
    this._held = false;
    this._dismiss = window.setTimeout(
      () => this._cancel(),
      this._example.duration + 280
    );
  }

  private _bar(mode: NavigationSample["mode"]) {
    const source = this.source!;
    const sample: NavigationSample = {
      mode,
      overlayOpen: Boolean(this._example),
      resourceMode: source.resourceMode,
      settings:
        mode === "measure" && this._expanded
          ? { ...this.settings, size: "large" }
          : this.settings,
      views: this._views,
      selected: this._selected,
      select: this._select,
      rendered: mode === "measure" ? this._measured : this._rendered,
    };
    return html`<hui-root
      .hass=${source.getHass()}
      .navigationSample=${sample}
      .panel=${source.panel}
      .extraActionItems=${source.extraActions}
      .narrow=${source.narrow()}
      @pointerdown=${this._cancel}
    ></hui-root>`;
  }

  protected render() {
    if (!this.source) return nothing;
    const example = this._example
      ? renderConfirmation(this._example, this.settings, this._held)
      : nothing;
    if (this.overlayOnly && !this._example) return nothing;
    if (this.overlayOnly) return html`<div class="strip">${example}</div>`;
    if (
      !this._views.length ||
      this.source.views.filter((v) => !v.subview).length < 2
    ) {
      return html`<p>
        ${this._localize(`${key}.${this._views.length ? "preview_single" : "preview_empty"}`)}
      </p>`;
    }
    const width = `${this._width}px`;
    if (this.full) {
      return html`<div
        class="full"
        style=${styleMap({ width, left: `${this._left}px` })}
      >
        ${this._bar("full")}
      </div>`;
    }
    const geometry = this._geometry;
    return html`
      <div class="preview-title">
        ${this._localize(`${key}.preview_caption`)}
      </div>
      <div
        class="measure"
        inert
        aria-hidden="true"
        style=${styleMap({ width })}
      >
        ${this._bar("measure")}
      </div>
      <div
        class="strip"
        role="group"
        aria-label=${this._localize(`${key}.preview_caption`)}
      >
        ${this._bar("strip")} ${example}
      </div>
      ${
        geometry
          ? html`<div class="proportions" aria-hidden="true">
              ${geometry.widths.map((size, i) => html`<span ?selected=${i === this._selected} style=${styleMap({ flexGrow: String(size) })}></span>`)}
            </div>`
          : nothing
      }
      <div class="caption">
        <span role="status"
          >${
            geometry
              ? this._localize(
                  `${key}.${this._expanded ? "preview_expanded" : "preview_visible"}`,
                  { visible: geometry.visible, total: this._views.length }
                )
              : nothing
          }</span
        >
        <slot name="action"></slot>
      </div>
    `;
  }

  static styles = [
    navigationStyles,
    css`
      :host {
        display: block;
        position: relative;
        min-width: 0;
        --ha-top-app-bar-width: 100%;
      }
      hui-root {
        display: block;
      }
      .measure {
        position: absolute;
        inset-block-start: 0;
        inset-inline-start: 0;
        visibility: hidden;
        pointer-events: none;
        clip-path: inset(100%);
        contain: layout paint;
      }
      :host(:not([full])) {
        overflow: clip;
      }
      .full {
        position: fixed;
        top: 0;
        bottom: 0;
        transform: translateZ(0);
      }
      .strip {
        position: relative;
        min-height: 80px;
        display: grid;
        align-items: center;
        grid-template-columns: minmax(0, 1fr);
        background: var(--app-header-background-color);
        border-radius: var(--ha-border-radius-lg);
        overflow: clip;
        outline: 1px solid var(--divider-color);
        outline-offset: -1px;
      }
      .strip .confirmation-area {
        position: absolute;
        inset: 0;
        z-index: 6;
      }
      .preview-title {
        margin-bottom: var(--ha-space-2);
        font-size: var(--ha-font-size-l);
        font-weight: var(--ha-font-weight-medium);
      }
      .caption {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: var(--ha-space-2);
        color: var(--secondary-text-color);
        font-size: var(--ha-font-size-m);
      }
      .caption span {
        flex: 1 1 145px;
      }
      .proportions {
        display: flex;
        gap: 2px;
        margin-block: var(--ha-space-2);
        block-size: 4px;
      }
      .proportions span {
        flex-basis: 0;
        background: var(--divider-color);
        border-radius: 2px;
      }
      .proportions [selected] {
        background: var(--primary-color);
      }
    `,
  ];
}
declare global {
  interface HTMLElementTagNameMap {
    "hui-navigation-preview": HuiNavigationPreview;
  }
}
