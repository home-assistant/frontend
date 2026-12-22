import { mdiPencil, mdiPlus } from "@mdi/js";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { styleMap } from "lit/directives/style-map";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import type { ConfigPath } from "../../../common/util/config-path";
import "../../../components/ha-ripple";
import "../../../components/ha-svg-icon";
import type { LovelaceCardConfig } from "../../../data/lovelace/config/card";
import {
  DEFAULT_FOOTER_MAX_WIDTH_PX,
  type LovelaceViewFooterConfig,
} from "../../../data/lovelace/config/view";
import type { HomeAssistant } from "../../../types";
import type { HuiCard } from "../cards/hui-card";
import { computeCardGridSize } from "../common/compute-card-grid-size";
import { showCreateCardDialog } from "../editor/card-editor/show-create-card-dialog";
import { setAtPath } from "../editor/lovelace-path";
import { showEditViewFooterDialog } from "../editor/view-footer/show-edit-view-footer-dialog";
import type { Lovelace } from "../types";

@customElement("hui-view-footer")
export class HuiViewFooter extends LitElement {
  private _hass!: HomeAssistant;

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant {
    return this._hass;
  }

  public set hass(hass: HomeAssistant) {
    this._hass = hass;
    if (this.card) {
      this.card.hass = hass;
    }
  }

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property({ attribute: false }) public lovelace!: Lovelace;

  @property({ attribute: false }) public editMode = false;

  @property({ attribute: false }) public card?: HuiCard;

  @property({ attribute: false }) public config?: LovelaceViewFooterConfig;

  @property({ attribute: false }) public path!: ConfigPath;

  public connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener("card-visibility-changed", this._checkHidden);
  }

  willUpdate(changedProperties: PropertyValues<this>): void {
    if (changedProperties.has("config")) {
      if (this.config?.card) {
        this.card = this._createCardElement(this.config.card);
      } else {
        this.card = undefined;
      }
      this._checkHidden();
      return;
    }

    if (this.card) {
      if (changedProperties.has("editMode")) {
        this.card.preview = this.editMode;
      }
    }

    if (
      !this.hasUpdated ||
      changedProperties.has("editMode") ||
      changedProperties.has("card")
    ) {
      this._checkHidden();
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener("card-visibility-changed", this._checkHidden);
  }

  private _checkHidden() {
    const hidden =
      !this.editMode && (!this.card || this.card.hasAttribute("hidden"));
    this.toggleAttribute("hidden", hidden);
    this.toggleAttribute("sticky", Boolean(this.card));
  }

  private _createCardElement(cardConfig: LovelaceCardConfig) {
    const element = document.createElement("hui-card");
    element.hass = this._hass;
    element.preview = this.editMode;
    element.layout = "grid";
    element.config = cardConfig;
    element.addEventListener("card-updated", (ev: Event) => {
      ev.stopPropagation();
      this.requestUpdate();
    });
    element.load();
    return element;
  }

  private get _cardPath(): ConfigPath {
    return [...this.path, "footer", "card"];
  }

  private _addCard() {
    showCreateCardDialog(this, {
      lovelaceConfig: this.lovelace.config,
      saveConfig: this.lovelace.saveConfig,
      path: this._cardPath,
    });
  }

  private _configure() {
    showEditViewFooterDialog(this, {
      config: this.config || {},
      saveConfig: (newConfig: LovelaceViewFooterConfig) => {
        this._saveFooterConfig(newConfig);
      },
    });
  }

  private _saveFooterConfig(footerConfig: LovelaceViewFooterConfig) {
    this.lovelace.saveConfig(
      setAtPath(this.lovelace.config, [...this.path, "footer"], footerConfig)
    );
  }

  private _renderCard(card: HuiCard, editMode: boolean) {
    const gridOptions = card.getGridOptions();
    const { rows } = computeCardGridSize(gridOptions);

    return html`
      <div
        class="card ${classMap({
          "fit-rows": typeof rows === "number",
        })}"
        style=${styleMap({
          "--row-size": typeof rows === "number" ? String(rows) : undefined,
        })}
      >
        ${
          editMode
            ? html`
                <hui-card-edit-mode
                  .lovelace=${this.lovelace!}
                  .path=${this._cardPath}
                  no-duplicate
                  no-move
                >
                  ${card}
                </hui-card-edit-mode>
              `
            : card
        }
      </div>
    `;
  }

  render() {
    if (!this.lovelace) return nothing;

    const editMode = this.editMode;
    const card = this.card;

    if (!editMode && !card) {
      return nothing;
    }

    return html`
      <div
        class=${classMap({ wrapper: true, "edit-mode": editMode })}
        style=${styleMap({
          "--footer-max-width": `${this.config?.max_width || DEFAULT_FOOTER_MAX_WIDTH_PX}px`,
        })}
      >
        ${
          editMode
            ? html`
                <div class="actions-container">
                  <div class="actions">
                    <ha-icon-button
                      .label=${this._localize("ui.common.edit")}
                      @click=${this._configure}
                      .path=${mdiPencil}
                    ></ha-icon-button>
                  </div>
                </div>
              `
            : nothing
        }
        <div class=${classMap({ container: true, "edit-mode": editMode })}>
          ${
            card
              ? this._renderCard(card, editMode)
              : editMode
                ? html`
                    <button class="add" @click=${this._addCard}>
                      <ha-ripple></ha-ripple>
                      <ha-svg-icon .path=${mdiPlus}></ha-svg-icon>
                      ${this._localize(
                        "ui.panel.lovelace.editor.edit_view_footer.add"
                      )}
                    </button>
                  `
                : nothing
          }
        </div>
      </div>
    `;
  }

  static styles = css`
    :host([hidden]) {
      display: none !important;
    }

    :host([sticky]) {
      position: sticky;
      bottom: var(--row-gap);
      z-index: 4;
    }

    .wrapper {
      padding: var(--ha-space-2) 0;
      padding-bottom: calc(
        max(var(--ha-space-2), var(--safe-area-inset-bottom, 0px))
      );
      box-sizing: content-box;
      margin: 0 auto;
      max-width: var(--footer-max-width, 600px);
    }

    .wrapper:not(.edit-mode) {
      --ha-card-box-shadow: var(
        --ha-view-footer-box-shadow,
        var(--ha-box-shadow-l)
      );
    }

    .container {
      --row-height: var(--ha-section-grid-row-height, 56px);
      --row-gap: var(--ha-section-grid-row-gap, 8px);
      --column-gap: var(--ha-section-grid-column-gap, 8px);
      position: relative;
      display: grid;
      grid-template-columns: repeat(12, minmax(0, 1fr));
      grid-auto-rows: auto;
      row-gap: var(--row-gap);
      column-gap: var(--column-gap);
    }

    .container.edit-mode {
      padding: var(--ha-space-2);
      border-radius: var(
        --ha-section-border-radius,
        var(--ha-border-radius-xl)
      );
      border: 2px dashed var(--divider-color);
      border-start-end-radius: 0;
    }

    .card {
      position: relative;
      grid-column: 1 / -1;
      grid-row: span var(--row-size, 1);
      max-height: 25vh;
      max-height: 25dvh;
    }

    .card.fit-rows {
      height: calc(
        (var(--row-size, 1) * (var(--row-height) + var(--row-gap))) - var(
            --row-gap
          )
      );
    }

    .actions-container {
      position: relative;
      height: 34px;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
    }

    .actions {
      z-index: 1;
      position: absolute;
      height: 36px;
      bottom: -2px;
      right: 0;
      inset-inline-end: 0;
      inset-inline-start: initial;
      opacity: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: opacity 0.2s ease-in-out;
      border-radius: var(
        --ha-section-border-radius,
        var(--ha-border-radius-xl)
      );
      border-bottom-left-radius: 0px;
      border-bottom-right-radius: 0px;
      background: var(--secondary-background-color);
      --ha-icon-button-size: 36px;
      --mdc-icon-size: 20px;
      color: var(--primary-text-color);
    }

    .add {
      grid-column: 1 / -1;
      margin: 0 auto;
      position: relative;
      display: flex;
      flex-direction: row;
      align-items: center;
      justify-content: center;
      outline: none;
      gap: var(--ha-space-2);
      height: 36px;
      padding: 6px 20px 6px 20px;
      box-sizing: border-box;
      border-radius: var(
        --ha-section-border-radius,
        var(--ha-border-radius-xl)
      );
      background-color: transparent;
      border-width: 2px;
      border-style: dashed;
      border-color: var(--primary-color);
      --mdc-icon-size: 18px;
      cursor: pointer;
      font-size: var(--ha-font-size-m);
      color: var(--primary-text-color);
      --ha-ripple-color: var(--primary-color);
      --ha-ripple-hover-opacity: 0.04;
      --ha-ripple-pressed-opacity: 0.12;
    }

    .add:focus {
      border-style: solid;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-view-footer": HuiViewFooter;
  }
}
