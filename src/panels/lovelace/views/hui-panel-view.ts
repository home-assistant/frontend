import { mdiPlus } from "@mdi/js";
import type { PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { consume } from "../../../common/decorators/consume";
import type { ConfigPath } from "../../../common/util/config-path";
import { fireEvent } from "../../../common/dom/fire_event";
import { computeRTL } from "../../../common/util/compute_rtl";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import type { LovelaceViewElement } from "../../../data/lovelace";
import { internationalizationContext } from "../../../data/context";
import type { LovelaceViewConfig } from "../../../data/lovelace/config/view";
import type {
  HomeAssistant,
  HomeAssistantInternationalization,
} from "../../../types";
import type { HuiCard } from "../cards/hui-card";
import type { HuiCardOptions } from "../components/hui-card-options";
import type { Lovelace } from "../types";

let editCodeLoaded = false;

@customElement("hui-panel-view")
export class PanelView extends LitElement implements LovelaceViewElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false }) public lovelace?: Lovelace;

  @property({ attribute: false }) public path?: ConfigPath;

  @property({ attribute: false }) public isStrategy = false;

  @property({ attribute: false }) public cards: HuiCard[] = [];

  @state() private _card?: HuiCard | HuiCardOptions;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  public setConfig(_config: LovelaceViewConfig): void {}

  public willUpdate(changedProperties: PropertyValues<this>): void {
    super.willUpdate(changedProperties);

    if (this.lovelace?.editMode && !editCodeLoaded) {
      editCodeLoaded = true;
      import("./default-view-editable");
    }

    if (changedProperties.has("cards")) {
      this._createCard();
    }

    if (!changedProperties.has("lovelace")) {
      return;
    }

    const oldLovelace = changedProperties.get("lovelace") as
      Lovelace | undefined;

    if (
      (!changedProperties.has("cards") &&
        oldLovelace?.config !== this.lovelace?.config) ||
      (oldLovelace && oldLovelace?.editMode !== this.lovelace?.editMode)
    ) {
      this._createCard();
    }
  }

  protected render(): TemplateResult {
    return html`
      ${
        this.cards!.length > 1
          ? html`<ha-alert alert-type="warning"
              >${this._i18n.localize(
                "ui.panel.lovelace.editor.view.panel_mode.warning_multiple_cards"
              )}</ha-alert
            >`
          : ""
      }
      ${this._card}
      ${
        this.lovelace?.editMode && this.cards.length === 0
          ? html`
              <ha-button
                size="l"
                @click=${this._addCard}
                class=${classMap({
                  rtl: computeRTL(
                    this._i18n.language,
                    this._i18n.translationMetadata.translations
                  ),
                })}
              >
                <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
                ${this._i18n.localize("ui.panel.lovelace.editor.edit_card.add")}
              </ha-button>
            `
          : ""
      }
    `;
  }

  private _addCard(): void {
    fireEvent(this, "ll-create-card", { path: [...this.path!, "cards"] });
  }

  private _createCard(): void {
    if (this.cards.length === 0) {
      this._card = undefined;
      return;
    }

    const card: HuiCard = this.cards[0];
    card.layout = "panel";

    if (this.isStrategy || !this.lovelace?.editMode) {
      card.preview = false;
      this._card = card;
      return;
    }

    const wrapper = document.createElement("hui-card-options");
    wrapper.hass = this.hass;
    wrapper.lovelace = this.lovelace;
    wrapper.path = [...this.path!, "cards", 0];
    wrapper.hidePosition = true;
    card.preview = true;
    wrapper.appendChild(card);
    this._card = wrapper;
  }

  static styles = css`
    :host {
      display: block;
      height: 100%;
      --restore-card-border-radius: var(
        --ha-card-border-radius,
        var(--ha-border-radius-lg)
      );
      --restore-card-border-width: var(--ha-card-border-width, 1px);
      --restore-card-box-shadow: var(--ha-card-box-shadow, none);
    }

    * {
      --ha-card-border-radius: var(--ha-border-radius-square);
      --ha-card-border-width: 0;
      --ha-card-box-shadow: none;
    }

    ha-button {
      position: fixed;
      right: calc(16px + var(--safe-area-inset-right));
      bottom: calc(16px + var(--safe-area-inset-bottom));
      z-index: 1;
      float: var(--float-end);
      inset-inline-end: calc(16px + var(--safe-area-inset-right));
      inset-inline-start: initial;
      --ha-button-box-shadow: var(--ha-box-shadow-l);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-panel-view": PanelView;
  }
}
