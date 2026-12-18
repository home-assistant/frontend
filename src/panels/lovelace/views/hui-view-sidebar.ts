import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, queryAll } from "lit/decorators";
import { repeat } from "lit/directives/repeat";
import type { ConfigPath } from "../../../common/util/config-path";
import { fireEvent } from "../../../common/dom/fire_event";
import type { LovelaceViewSidebarConfig } from "../../../data/lovelace/config/view";
import { ConditionalListenerMixin } from "../../../mixins/conditional-listener-mixin";
import type { HomeAssistant } from "../../../types";
import "../sections/hui-section";
import type { HuiSection } from "../sections/hui-section";
import {
  renderSectionContainer,
  sectionContainerStyles,
} from "../sections/section-container";
import type { Lovelace } from "../types";
import type { LovelaceSectionConfig } from "../../../data/lovelace/config/section";

export const DEFAULT_VIEW_SIDEBAR_LAYOUT = "start";

@customElement("hui-view-sidebar")
export class HuiViewSidebar extends ConditionalListenerMixin<LovelaceViewSidebarConfig>(
  LitElement
) {
  private _hass!: HomeAssistant;

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant {
    return this._hass;
  }

  public set hass(hass: HomeAssistant) {
    this._hass = hass;
    this._sections?.forEach((section) => {
      section.hass = hass;
    });
    this._updateVisibility();
  }

  @queryAll("hui-section") private _sections?: NodeListOf<HuiSection>;

  @property({ attribute: false }) public lovelace!: Lovelace;

  @property({ attribute: false }) public editMode = false;

  @property({ attribute: false }) public isStrategy = false;

  @property({ attribute: false }) public config?: LovelaceViewSidebarConfig;

  @property({ attribute: false }) public path!: ConfigPath;

  private _visible = true;

  protected updated(changedProperties: PropertyValues<this>): void {
    super.updated(changedProperties);
    if (changedProperties.has("config")) {
      this._updateVisibility();
    }
  }

  protected _updateVisibility(conditionsMet?: boolean) {
    if (!this._hass || !this.config) return;

    const visible = conditionsMet ?? this._conditionsVisible();

    if (visible !== this._visible) {
      this._visible = visible;
      fireEvent(this, "sidebar-visibility-changed", { visible });
    }
  }

  private _sectionConfigKeys = new WeakMap<LovelaceSectionConfig, string>();

  private _getSectionKey(section: LovelaceSectionConfig) {
    if (!this._sectionConfigKeys.has(section)) {
      this._sectionConfigKeys.set(section, Math.random().toString());
    }
    return this._sectionConfigKeys.get(section)!;
  }

  render() {
    if (!this.lovelace) return nothing;

    // Use preview mode instead of setting lovelace to avoid the sections to be
    // editable as it is not yet supported. A strategy view's sections get it,
    // for the edit controls its strategy declares.
    return html`
      <div class="container">
        ${repeat(
          this.config?.sections ?? [],
          (section) => this._getSectionKey(section),
          (section, idx) => {
            const sectionPath = [...this.path, "sidebar", "sections", idx];
            const sectionElement = html`
              <hui-section
                .config=${section}
                .hass=${this._hass}
                .lovelace=${this.isStrategy ? this.lovelace : undefined}
                .insideStrategy=${this.isStrategy}
                .preview=${this.editMode}
                .path=${sectionPath}
              ></hui-section>
            `;
            return renderSectionContainer(section, sectionElement);
          }
        )}
      </div>
    `;
  }

  static styles = [
    sectionContainerStyles,
    css`
      .container {
        display: flex;
        flex-direction: column;
        gap: var(--row-gap, 8px);
        width: 100%;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-view-sidebar": HuiViewSidebar;
  }
  interface HASSDomEvents {
    "sidebar-visibility-changed": { visible: boolean };
  }
}
