import { mdiClose, mdiViewGridPlus } from "@mdi/js";
import type { CSSResultGroup, TemplateResult } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { repeat } from "lit/directives/repeat";
import memoizeOne from "memoize-one";
import type { ContextType } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import { consume } from "../../../../common/decorators/consume";
import { consumeEntityState } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import { computeEntityPickerDisplay } from "../../../../common/entity/compute_entity_name_display";
import "../../../../components/entity/state-badge";
import "../../../../components/ha-button";
import "../../../../components/ha-combo-box-item";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-section-title";
import "../../../../components/ha-svg-icon";
import type { LovelaceCardConfig } from "../../../../data/lovelace/config/card";
import {
  internationalizationContext,
  registriesContext,
} from "../../../../data/context";
import { haStyleScrollbar } from "../../../../resources/styles";
import type { HomeAssistant } from "../../../../types";
import {
  generateCardSuggestions,
  type CardSuggestions,
} from "../../card-suggestions";
import type { CardSuggestion } from "../../card-suggestions/types";
import "./hui-suggestion-card";
import "./hui-suggestion-entity-tree";
import type { HuiSuggestionEntityTree } from "./hui-suggestion-entity-tree";

/**
 * @element hui-suggestion-picker
 *
 * @summary Entity tree with card suggestions for the picked entity.
 *
 * @slot - Footer below the entity tree, e.g. an action bar.
 *
 * @cssprop --ha-suggestion-picker-main-padding-bottom - Space at the end of the scrolling suggestions.
 * @cssprop --ha-suggestion-picker-tree-padding-bottom - Space at the end of the scrolling entity tree.
 *
 * @fires suggestion-picked - Fired with the config of the picked suggestion.
 * @fires browse-cards - Fired when the user wants to browse all cards.
 */
@customElement("hui-suggestion-picker")
export class HuiSuggestionPicker extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ type: Array, attribute: false })
  public prioritizedCardTypes?: string[];

  @state() private _entityId?: string;

  @state()
  @consumeEntityState({ entityIdPath: ["_entityId"] })
  private _stateObj?: HassEntityState | null;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state() private _narrow = false;

  private _narrowMql?: MediaQueryList;

  @query("hui-suggestion-entity-tree")
  private _entityTree?: HuiSuggestionEntityTree;

  public async focus(): Promise<void> {
    await this.updateComplete;
    await this._entityTree?.focus();
  }

  public connectedCallback(): void {
    super.connectedCallback();
    this._narrowMql = matchMedia("(max-width: 600px)");
    this._narrow = this._narrowMql.matches;
    this._narrowMql.addEventListener("change", this._handleNarrowChange);
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._narrowMql?.removeEventListener("change", this._handleNarrowChange);
    this._narrowMql = undefined;
  }

  private _handleNarrowChange = (ev: MediaQueryListEvent) => {
    this._narrow = ev.matches;
  };

  // Memoize on scalars so the result stays stable when only hass changes.
  // Keeps hui-card previews from re-rendering on every state tick.
  private _computeSuggestions = memoizeOne(
    (
      entityId: string | undefined,
      priorityTypesKey: string
    ): CardSuggestions => {
      const { core, custom } = generateCardSuggestions(this.hass, entityId);
      const priorityTypes = priorityTypesKey
        ? priorityTypesKey.split("|")
        : undefined;
      if (!priorityTypes?.length) return { core, custom };
      const isPrioritized = (s: CardSuggestion) =>
        priorityTypes.includes(s.config.type);
      return {
        core: [
          ...core.filter(isPrioritized),
          ...core.filter((s) => !isPrioritized(s)),
        ],
        custom,
      };
    }
  );

  protected render() {
    const hasEntity = !!this._entityId;
    // Tree is rendered unconditionally so its state (filter, expanded
    // branches, fuse index) survives the desktop/mobile and tree/suggestions
    // switches.
    const showTree = !this._narrow || !hasEntity;
    const showMain = !this._narrow || hasEntity;
    return html`
      <div class=${classMap({ sidebar: true, hidden: !showTree })}>
        <hui-suggestion-entity-tree
          class="tree"
          .selectedEntityId=${this._entityId}
          @entity-picked=${this._handleEntityPicked}
        ></hui-suggestion-entity-tree>
        <slot></slot>
      </div>
      <div class=${classMap({ main: true, hidden: !showMain })}>
        <div class="content ha-scrollbar">
          ${this._renderMainContent(hasEntity)}
        </div>
      </div>
    `;
  }

  private _renderMainContent(
    hasEntity: boolean
  ): TemplateResult | typeof nothing {
    if (!hasEntity) return this._renderEmptyState();
    const { core, custom } = this._suggestions();
    return html`
      ${this._narrow ? this._renderSelectedEntity() : nothing}
      <ha-section-title>
        ${this._i18n.localize(
          "ui.panel.lovelace.editor.cardpicker.suggestions_title"
        )}
      </ha-section-title>
      ${this._renderSuggestionsGrid(core)}
      ${
        custom.length
          ? html`
              <ha-section-title>
                ${this._i18n.localize(
                  "ui.panel.lovelace.editor.cardpicker.community_title"
                )}
              </ha-section-title>
              ${this._renderSuggestionsGrid(custom)}
            `
          : nothing
      }
      ${this._renderBrowseCard()}
    `;
  }

  private _renderBrowseCard(): TemplateResult {
    return html`
      <div class="browse-card">
        <p>
          ${this._i18n.localize("ui.panel.lovelace.editor.cardpicker.not_found")}
        </p>
        <ha-button appearance="plain" @click=${this._browseCards}>
          <ha-svg-icon slot="start" .path=${mdiViewGridPlus}></ha-svg-icon>
          ${this._i18n.localize(
            "ui.panel.lovelace.editor.cardpicker.browse_cards"
          )}
        </ha-button>
      </div>
    `;
  }

  private _renderSelectedEntity(): TemplateResult {
    const stateObj = this._stateObj;
    const { primary, secondary } = stateObj
      ? computeEntityPickerDisplay(
          {
            entities: this._registries.entities,
            devices: this._registries.devices,
            areas: this._registries.areas,
            floors: this._registries.floors,
            language: this._i18n.language,
            translationMetadata: this._i18n.translationMetadata,
          },
          stateObj
        )
      : { primary: this._entityId!, secondary: undefined };
    return html`
      <ha-section-title>
        ${this._i18n.localize(
          "ui.panel.lovelace.editor.cardpicker.selected_entity"
        )}
      </ha-section-title>
      <ha-combo-box-item class="selected-entity">
        ${
          stateObj
            ? html`<state-badge
                slot="start"
                .stateObj=${stateObj}
              ></state-badge>`
            : nothing
        }
        <span slot="headline">${primary}</span>
        ${
          secondary
            ? html`<span slot="supporting-text">${secondary}</span>`
            : nothing
        }
        <ha-icon-button
          slot="end"
          .label=${this._i18n.localize("ui.common.clear")}
          .path=${mdiClose}
          @click=${this._clearEntity}
        ></ha-icon-button>
      </ha-combo-box-item>
    `;
  }

  private _renderEmptyState(): TemplateResult {
    return html`
      <div class="content-empty">
        <h2>
          ${this._i18n.localize(
            "ui.panel.lovelace.editor.cardpicker.content_empty_title"
          )}
        </h2>
        <p>
          ${this._i18n.localize(
            "ui.panel.lovelace.editor.cardpicker.content_empty_description"
          )}
        </p>
        <ha-button appearance="plain" @click=${this._browseCards}>
          <ha-svg-icon slot="start" .path=${mdiViewGridPlus}></ha-svg-icon>
          ${this._i18n.localize(
            "ui.panel.lovelace.editor.cardpicker.browse_cards"
          )}
        </ha-button>
      </div>
    `;
  }

  private _suggestionKeys = new WeakMap<CardSuggestion, string>();

  private _suggestionKey = (s: CardSuggestion): string => {
    let key = this._suggestionKeys.get(s);
    if (key === undefined) {
      key = JSON.stringify(s.config);
      this._suggestionKeys.set(s, key);
    }
    return key;
  };

  private _renderSuggestionsGrid(
    suggestions: CardSuggestion[]
  ): TemplateResult {
    return html`
      <div class="suggestions" @pick-suggestion=${this._pickSuggestion}>
        ${repeat(
          suggestions,
          this._suggestionKey,
          (s: CardSuggestion) => html`
            <hui-suggestion-card
              .hass=${this.hass}
              .suggestion=${s}
            ></hui-suggestion-card>
          `
        )}
      </div>
    `;
  }

  private _suggestions(): CardSuggestions {
    return this._computeSuggestions(
      this._entityId,
      (this.prioritizedCardTypes ?? []).join("|")
    );
  }

  private _browseCards(): void {
    fireEvent(this, "browse-cards", undefined);
  }

  private _handleEntityPicked(ev: CustomEvent<{ entityId: string }>): void {
    this._entityId = ev.detail.entityId;
  }

  private _clearEntity(): void {
    this._entityId = undefined;
  }

  private _pickSuggestion(
    ev: CustomEvent<{ suggestion: CardSuggestion }>
  ): void {
    fireEvent(this, "suggestion-picked", {
      config: ev.detail.suggestion.config,
    });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleScrollbar,
      css`
        :host {
          display: flex;
          flex-direction: row;
          min-height: 0;
        }

        .sidebar {
          flex: 0 0 320px;
          display: flex;
          flex-direction: column;
          border-inline-end: var(--ha-border-width-sm) solid
            var(--divider-color);
          min-height: 0;
          overflow: hidden;
        }
        .tree {
          flex: 1;
          min-height: 0;
          --ha-suggestion-entity-tree-padding-bottom: var(
            --ha-suggestion-picker-tree-padding-bottom,
            0px
          );
        }
        .main {
          flex: 1;
          display: flex;
          flex-direction: column;
          min-height: 0;
        }
        .content {
          flex: 1;
          min-height: 0;
          overflow: auto;
          padding-bottom: var(--ha-suggestion-picker-main-padding-bottom, 0px);
        }
        .hidden {
          display: none !important;
        }
        .suggestions {
          display: grid;
          gap: var(--ha-space-3);
          grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
          padding: var(--ha-space-3);
        }
        .content-empty {
          box-sizing: border-box;
          height: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: var(--ha-space-3);
          padding: var(--ha-space-8) var(--ha-space-4);
          text-align: center;
        }
        .content-empty h2 {
          margin: 0;
          font-size: var(--ha-font-size-xl);
          font-weight: var(--ha-font-weight-medium);
        }
        .content-empty p {
          margin: 0;
          max-width: 480px;
          color: var(--ha-color-text-secondary);
          line-height: var(--ha-line-height-expanded);
        }
        .browse-card {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--ha-space-2);
          padding: var(--ha-space-6) var(--ha-space-4);
        }
        .browse-card p {
          margin: 0;
          color: var(--ha-color-text-secondary);
          font-size: var(--ha-font-size-s);
        }

        /* Mobile master/detail: sidebar OR main is visible, never both. */
        @media (max-width: 600px) {
          :host {
            flex-direction: column;
            overflow: hidden;
          }
          .sidebar {
            flex: 1;
            border-inline-end: none;
          }
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-suggestion-picker": HuiSuggestionPicker;
  }
  interface HASSDomEvents {
    "browse-cards": undefined;
    "suggestion-picked": { config: LovelaceCardConfig };
  }
}
