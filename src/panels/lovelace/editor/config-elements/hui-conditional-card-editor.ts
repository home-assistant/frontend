import { mdiCodeBraces, mdiContentCopy, mdiListBoxOutline } from "@mdi/js";
import deepClone from "deep-clone-simple";
import type { CSSResultGroup } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { any, array, assert, assign, object, optional } from "superstruct";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { storage } from "../../../../common/decorators/storage";
import type { HASSDomEvent } from "../../../../common/dom/fire_event";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-button";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-tab-group";
import "../../../../components/ha-tab-group-tab";
import type { LovelaceCardConfig } from "../../../../data/lovelace/config/card";
import type { LovelaceConfig } from "../../../../data/lovelace/config/types";
import type { HomeAssistant } from "../../../../types";
import type { ConditionalCardConfig } from "../../cards/types";
import type { LovelaceCardEditor } from "../../types";
import "../card-editor/hui-card-element-editor";
import type { HuiCardElementEditor } from "../card-editor/hui-card-element-editor";
import "../card-editor/hui-card-picker";
import "../conditions/ha-card-conditions-editor";
import "../conditions/ha-visibility-status";
import "../hui-element-editor";
import type { ConfigChangedEvent } from "../hui-element-editor";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";
import type { GUIModeChangedEvent } from "../types";
import { configElementStyle } from "./config-elements-style";

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    card: any(),
    conditions: optional(array(any())),
  })
);

@customElement("hui-conditional-card-editor")
export class HuiConditionalCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @property({ attribute: false }) public hass?: HomeAssistant;

  @property({ attribute: false }) public lovelace?: LovelaceConfig;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @storage({
    key: "dashboardCardClipboard",
    state: false,
    subscribe: false,
    storage: "sessionStorage",
  })
  protected _clipboard?: LovelaceCardConfig;

  @state() private _config?: ConditionalCardConfig;

  @state() private _GUImode = true;

  @state() private _guiModeAvailable? = true;

  @state() private _cardTab = false;

  @query("hui-card-element-editor")
  private _cardEditorEl?: HuiCardElementEditor;

  public setConfig(config: ConditionalCardConfig): void {
    assert(config, cardConfigStruct);
    this._config = config;
  }

  public focusYamlEditor() {
    this._cardEditorEl?.focusYamlEditor();
  }

  protected render() {
    if (!this.hass || !this._config) {
      return nothing;
    }

    const isGuiMode = !this._cardEditorEl || this._GUImode;

    return html`
      <ha-tab-group @wa-tab-show=${this._selectTab}>
        <ha-tab-group-tab
          slot="nav"
          panel="conditions"
          .active=${!this._cardTab}
        >
          ${this._localize(
            "ui.panel.lovelace.editor.card.conditional.conditions"
          )}
        </ha-tab-group-tab>
        <ha-tab-group-tab slot="nav" panel="card" .active=${this._cardTab}>
          ${this._localize("ui.panel.lovelace.editor.card.conditional.card")}
        </ha-tab-group-tab>
      </ha-tab-group>
      ${
        this._cardTab
          ? html`
              <div class="card">
                ${
                  this._config.card.type !== undefined
                    ? html`
                        <div class="card-options">
                          <ha-icon-button
                            class="gui-mode-button"
                            @click=${this._toggleMode}
                            .disabled=${!this._guiModeAvailable}
                            .label=${this._localize(
                              isGuiMode
                                ? "ui.panel.lovelace.editor.edit_card.show_code_editor"
                                : "ui.panel.lovelace.editor.edit_card.show_visual_editor"
                            )}
                            .path=${isGuiMode ? mdiCodeBraces : mdiListBoxOutline}
                          ></ha-icon-button>
                          <ha-icon-button
                            .label=${this._localize(
                              "ui.panel.lovelace.editor.edit_card.copy"
                            )}
                            .path=${mdiContentCopy}
                            @click=${this._handleCopyCard}
                          ></ha-icon-button>
                          <ha-button
                            appearance="plain"
                            size="s"
                            @click=${this._handleReplaceCard}
                            >${this._localize(
                              "ui.panel.lovelace.editor.card.conditional.change_type"
                            )}</ha-button
                          >
                        </div>
                        <hui-card-element-editor
                          .hass=${this.hass}
                          .value=${this._config.card}
                          .lovelace=${this.lovelace}
                          @config-changed=${this._handleCardChanged}
                          @GUImode-changed=${this._handleGUIModeChanged}
                        ></hui-card-element-editor>
                      `
                    : html`
                        <hui-card-picker
                          .hass=${this.hass}
                          .lovelace=${this.lovelace}
                          @config-changed=${this._handleCardPicked}
                        ></hui-card-picker>
                      `
                }
              </div>
            `
          : html`
              <ha-visibility-status
                .conditions=${this._config.conditions ?? []}
              ></ha-visibility-status>
              <ha-card-conditions-editor
                .hass=${this.hass}
                .conditions=${this._config.conditions}
                @value-changed=${this._conditionChanged}
              >
              </ha-card-conditions-editor>
            `
      }
    `;
  }

  private _selectTab(ev: CustomEvent): void {
    this._cardTab = ev.detail.name === "card";
  }

  private _toggleMode(): void {
    this._cardEditorEl?.toggleMode();
  }

  private _setMode(value: boolean): void {
    this._GUImode = value;
    if (this._cardEditorEl) {
      this._cardEditorEl.GUImode = value;
    }
  }

  private _handleGUIModeChanged(ev: HASSDomEvent<GUIModeChangedEvent>): void {
    ev.stopPropagation();
    this._GUImode = ev.detail.guiMode;
    this._guiModeAvailable = ev.detail.guiModeAvailable;
  }

  private _handleCardPicked(ev: CustomEvent): void {
    ev.stopPropagation();
    if (!this._config) {
      return;
    }
    this._setMode(true);
    this._guiModeAvailable = true;
    this._config = { ...this._config, card: ev.detail.config };
    fireEvent(this, "config-changed", { config: this._config });
  }

  protected _handleCopyCard() {
    if (!this._config) {
      return;
    }
    this._clipboard = deepClone(this._config.card);
  }

  private _handleCardChanged(ev: HASSDomEvent<ConfigChangedEvent>): void {
    ev.stopPropagation();
    if (!this._config) {
      return;
    }
    this._config = {
      ...this._config,
      card: ev.detail.config as LovelaceCardConfig,
    };
    this._guiModeAvailable = ev.detail.guiModeAvailable;
    fireEvent(this, "config-changed", { config: this._config });
  }

  private _handleReplaceCard(): void {
    if (!this._config) {
      return;
    }
    // @ts-ignore
    this._config = { ...this._config, card: {} };
    // @ts-ignore
    fireEvent(this, "config-changed", { config: this._config });
  }

  private _conditionChanged(ev: CustomEvent) {
    ev.stopPropagation();
    if (!this._config) {
      return;
    }
    const conditions = ev.detail.value;
    this._config = { ...this._config, conditions };
    fireEvent(this, "config-changed", { config: this._config });
  }

  static get styles(): CSSResultGroup {
    return [
      configElementStyle,
      css`
        ha-tab-group-tab {
          flex: 1;
        }

        ha-tab-group-tab::part(base) {
          width: 100%;
          justify-content: center;
        }
        ha-visibility-status {
          margin-top: var(--ha-space-3);
          margin-bottom: var(--ha-space-3);
        }
        .card {
          margin-top: 8px;
          border: 1px solid var(--divider-color);
          padding: 12px;
        }
        @media (max-width: 450px) {
          .card,
          .condition {
            margin: 8px -12px 0;
          }
        }
        .card .card-options {
          display: flex;
          justify-content: flex-end;
          width: 100%;
        }
        .card-options {
          align-items: center;
        }
        .gui-mode-button {
          margin-right: auto;
          margin-inline-end: auto;
          margin-inline-start: initial;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-conditional-card-editor": HuiConditionalCardEditor;
  }
}
