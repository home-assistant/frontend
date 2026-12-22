import { mdiSort, mdiStar, mdiStarOutline } from "@mdi/js";
import type { IFuseOptions } from "fuse.js";
import Fuse from "fuse.js";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { createRef, ref } from "lit/directives/ref";
import { repeat } from "lit/directives/repeat";
import { until } from "lit/directives/until";
import memoizeOne from "memoize-one";
import type { ContextType } from "@lit/context";
import { consume } from "../../../../common/decorators/consume";
import { storage } from "../../../../common/decorators/storage";
import { PreserveScrollPositionController } from "../../../../common/controllers/preserve-scroll-position-controller";
import { fireEvent } from "../../../../common/dom/fire_event";
import { stopPropagation } from "../../../../common/dom/stop_propagation";
import { stringCompare } from "../../../../common/string/compare";
import "../../../../components/ha-expansion-panel";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-ripple";
import "../../../../components/ha-spinner";
import "../../../../components/input/ha-input-search";
import type { HaInputSearch } from "../../../../components/input/ha-input-search";
import {
  configContext,
  connectionContext,
  internationalizationContext,
  statesContext,
} from "../../../../data/context";
import { UNAVAILABLE, UNKNOWN } from "../../../../data/entity/entity";
import { saveFrontendUserData } from "../../../../data/frontend";
import type { LovelaceCardConfig } from "../../../../data/lovelace/config/card";
import type { LovelaceConfig } from "../../../../data/lovelace/config/types";
import type { CustomCardEntry } from "../../../../data/lovelace_custom_cards";
import {
  CUSTOM_TYPE_PREFIX,
  customCards,
  fetchExtraJsIntegrations,
  getCustomCardEntry,
  getCustomCardIntegration,
} from "../../../../data/lovelace_custom_cards";
import { haStyleScrollbar } from "../../../../resources/styles";
import type { HomeAssistant } from "../../../../types";
import { showToast } from "../../../../util/toast";
import {
  calcUnusedEntities,
  computeUsedEntities,
} from "../../common/compute-unused-entities";
import { tryCreateCardElement } from "../../create-element/create-card-element";
import type { LovelaceCard } from "../../types";
import { getCardStubConfig } from "../get-card-stub-config";
import { coreCards, energyCards } from "../lovelace-cards";
import type { Card, CardPickTarget } from "../types";
import { showReorderFavoriteCardsDialog } from "./show-reorder-favorite-cards-dialog";
import { domainToName } from "../../../../data/integration";

interface CardElement {
  card: Card;
  element: TemplateResult;
}

const cardKey = (card: Card): string =>
  card.isCustom ? `${CUSTOM_TYPE_PREFIX}${card.type}` : card.type;

const SPINNER = html`<div class="spinner"><ha-spinner></ha-spinner></div>`;

const OTHER_GROUP = "";

/**
 * @element hui-card-picker
 *
 * @summary Searchable grid of cards to pick from.
 *
 * @slot - Footer below the scrolling cards, e.g. an action bar.
 *
 * @cssprop --ha-card-picker-content-padding-bottom - Space at the end of the scrolling cards.
 *
 * @attr hide-clipboard - Hides the clipboard card, e.g. when the host offers its own paste action.
 *
 * @fires config-changed - Fired with the config of the picked card.
 */
@customElement("hui-card-picker")
export class HuiCardPicker extends LitElement {
  @property({ attribute: false }) public hass?: HomeAssistant;

  @property({ attribute: false }) public suggestedCards?: string[];

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: statesContext, subscribe: true })
  private _states?: ContextType<typeof statesContext>;

  @consume({ context: configContext, subscribe: true })
  private _hassConfig?: ContextType<typeof configContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @property({ type: Boolean, attribute: "hide-clipboard" })
  public hideClipboard = false;

  @state()
  @storage({
    key: "dashboardCardClipboard",
    state: true,
    subscribe: true,
    storage: "sessionStorage",
  })
  private _clipboard?: LovelaceCardConfig;

  @state() private _cards: CardElement[] = [];

  @state() private _favorites: string[] = [];

  @state() private _extraJsIntegrations: Record<string, string> = {};

  public lovelace?: LovelaceConfig;

  public cardPicked?: (cardConf: LovelaceCardConfig) => void;

  @state() private _filter = "";

  @query("ha-input-search") private _searchInput?: HaInputSearch;

  @query("#content") private _content?: HTMLElement;

  private _unusedEntities?: string[];

  private _usedEntities?: string[];

  private _suggestedCards: CardElement[] = [];

  private _favoriteElements = new Map<string, CardElement>();

  private _topSection = createRef<HTMLElement>();

  public preserveScrollPosition = new PreserveScrollPositionController(
    this,
    this._topSection
  );

  public async focus(): Promise<void> {
    await this.updateComplete;
    // Wait for the input's inner wa-input to render so focus delegation works.
    await this._searchInput?.updateComplete;
    this._searchInput?.focus();
  }

  private _filterCards = memoizeOne(
    (cardElements: CardElement[], filter?: string): CardElement[] => {
      if (!filter) {
        return cardElements;
      }
      let cards = cardElements.map(
        (cardElement: CardElement) => cardElement.card
      );
      const options: IFuseOptions<Card> = {
        keys: ["type", "name", "description"],
        isCaseSensitive: false,
        minMatchCharLength: Math.min(filter.length, 2),
        threshold: 0.2,
        ignoreDiacritics: true,
        ignoreLocation: true,
      };
      const fuse = new Fuse(cards, options);
      cards = fuse.search(filter).map((result) => result.item);
      return cardElements.filter(
        (cardElement: CardElement) =>
          cards.includes(cardElement.card) && cardElement.card.type !== "manual"
      );
    }
  );

  private _customCards = memoizeOne(
    (cardElements: CardElement[]): CardElement[] =>
      cardElements.filter(
        (cardElement: CardElement) => cardElement.card.isCustom
      )
  );

  private _customCardGroups = memoizeOne(
    (
      cardElements: CardElement[],
      integrations: Record<string, string>,
      { localize, language }: ContextType<typeof internationalizationContext>
    ): [string, CardElement[]][] => {
      const groups = new Map<string, CardElement[]>();
      for (const cardElement of cardElements) {
        const group =
          getCustomCardIntegration(cardElement.card.type, integrations) ??
          OTHER_GROUP;
        groups.set(group, [...(groups.get(group) ?? []), cardElement]);
      }
      return [...groups].sort(([a], [b]) => {
        if (a === OTHER_GROUP) {
          return 1;
        }
        if (b === OTHER_GROUP) {
          return -1;
        }
        return stringCompare(
          domainToName(localize, a),
          domainToName(localize, b),
          language
        );
      });
    }
  );

  private _otherCards = memoizeOne(
    (cardElements: CardElement[]): CardElement[] =>
      cardElements.filter(
        (cardElement: CardElement) =>
          !cardElement.card.isCustom &&
          !cardElement.card.isEnergy &&
          !(cardElement.card.type === "manual")
      )
  );

  private _energyCards = memoizeOne(
    (cardElements: CardElement[]): CardElement[] =>
      cardElements.filter(
        (cardElement: CardElement) => cardElement.card.isEnergy
      )
  );

  private _manualCard = memoizeOne((cardElements: CardElement[]): CardElement =>
    cardElements.find(
      (cardElement: CardElement) => cardElement.card.type === "manual"
    )!
  );

  private _favoriteCards(): CardElement[] {
    return this._favorites
      .map((key) => this._favoriteElement(key))
      .filter((cardElement): cardElement is CardElement => !!cardElement);
  }

  // A preview is a live DOM node, so every section a card shows up in needs
  // its own element.
  private _toCardElement(card: Card): CardElement {
    const config = card.type === "manual" ? { type: "" } : undefined;
    return {
      card,
      element: html`${until(this._renderCardElement(card, config), SPINNER)}`,
    };
  }

  private _favoriteElement(key: string): CardElement | undefined {
    let cardElement = this._favoriteElements.get(key);
    if (!cardElement) {
      const card = this._cards.find((item) => cardKey(item.card) === key)?.card;
      if (!card) {
        return undefined;
      }
      cardElement = this._toCardElement(card);
      this._favoriteElements.set(key, cardElement);
    }
    return cardElement;
  }

  protected render() {
    if (!this.lovelace || !this._unusedEntities || !this._usedEntities) {
      return nothing;
    }

    const favoriteCards = this._favoriteCards();
    const suggestedCards = favoriteCards.length > 0 ? [] : this._suggestedCards;
    const othersCards = this._otherCards(this._cards);
    const energyCardsItems = this._energyCards(this._cards);
    const customCardsItems = this._customCards(this._cards);
    const manualCard = this._manualCard(this._cards);
    const clipboard = this.hideClipboard ? undefined : this._clipboard;

    return html`
      <ha-input-search
        appearance="outlined"
        .value=${this._filter}
        @input=${this._handleSearchChange}
        .placeholder=${this._i18n.localize(
          "ui.panel.lovelace.editor.edit_card.search_cards"
        )}
      ></ha-input-search>
      <div id="content" class="ha-scrollbar">
        ${
          this._filter
            ? html`<div class="cards-container">
                ${this._filterCards(this._cards, this._filter).map(
                  (cardElement: CardElement) => this._renderCard(cardElement)
                )}
              </div>`
            : html`
                <div ${ref(this._topSection)}>
                  ${
                    favoriteCards.length > 0
                      ? html`<ha-expansion-panel expanded>
                          <div slot="header" class="cards-container-header">
                            <span class="title"
                              >${this._i18n.localize(
                                `ui.panel.lovelace.editor.card.generic.favorite_cards`
                              )}</span
                            >
                            ${
                              favoriteCards.length > 1
                                ? html`<ha-icon-button
                                    class="reorder-favorites"
                                    .path=${mdiSort}
                                    .label=${this._i18n.localize(
                                      `ui.panel.lovelace.editor.card.generic.reorder_favorites`
                                    )}
                                    @click=${this._reorderFavorites}
                                  ></ha-icon-button>`
                                : nothing
                            }
                          </div>
                          <div class="cards-container">
                            ${this._renderClipboardCard(clipboard, this._i18n)}
                            ${repeat(
                              favoriteCards,
                              (cardElement: CardElement) =>
                                cardKey(cardElement.card),
                              (cardElement: CardElement) =>
                                this._renderCard(cardElement)
                            )}
                          </div>
                        </ha-expansion-panel>`
                      : nothing
                  }
                  ${
                    suggestedCards.length > 0
                      ? html`<ha-expansion-panel expanded>
                          <div slot="header" class="cards-container-header">
                            <span class="title"
                              >${this._i18n.localize(
                                `ui.panel.lovelace.editor.card.generic.suggested_cards`
                              )}</span
                            >
                          </div>
                          <div class="cards-container">
                            ${
                              favoriteCards.length === 0
                                ? this._renderClipboardCard(
                                    clipboard,
                                    this._i18n
                                  )
                                : nothing
                            }
                            ${suggestedCards.map((cardElement: CardElement) =>
                              this._renderCard(cardElement)
                            )}
                          </div>
                        </ha-expansion-panel>`
                      : nothing
                  }
                </div>
                <ha-expansion-panel expanded>
                  <div slot="header" class="cards-container-header">
                    <span class="title"
                      >${this._i18n.localize(
                        `ui.panel.lovelace.editor.card.generic.core_cards`
                      )}</span
                    >
                  </div>
                  <div class="cards-container">
                    ${
                      favoriteCards.length === 0 && suggestedCards.length === 0
                        ? this._renderClipboardCard(clipboard, this._i18n)
                        : nothing
                    }
                    ${othersCards.map((cardElement: CardElement) =>
                      this._renderCard(cardElement)
                    )}
                  </div>
                </ha-expansion-panel>
                <ha-expansion-panel>
                  <div slot="header" class="cards-container-header">
                    <span class="title"
                      >${this._i18n.localize(
                        `ui.panel.lovelace.editor.card.generic.energy_cards`
                      )}</span
                    >
                  </div>
                  <div class="cards-container">
                    ${energyCardsItems.map((cardElement: CardElement) =>
                      this._renderCard(cardElement)
                    )}
                  </div>
                </ha-expansion-panel>
                ${this._customCardGroups(
                  customCardsItems,
                  this._extraJsIntegrations,
                  this._i18n
                ).map(
                  ([group, cardElements]) => html`
                    <ha-expansion-panel>
                      <div slot="header" class="cards-container-header">
                        <span class="title"
                          >${
                            group === OTHER_GROUP
                              ? this._i18n.localize(
                                  "ui.panel.lovelace.editor.card.generic.other_custom_cards"
                                )
                              : domainToName(this._i18n.localize, group)
                          }</span
                        >
                      </div>
                      <div class="cards-container">
                        ${cardElements.map((cardElement: CardElement) =>
                          this._renderCard(cardElement)
                        )}
                      </div>
                    </ha-expansion-panel>
                  `
                )}
              `
        }
        <div class="cards-container">${this._renderCard(manualCard, true)}</div>
      </div>
      <slot></slot>
    `;
  }

  protected shouldUpdate(changedProps: PropertyValues<this>): boolean {
    return (
      changedProps.size > 1 ||
      !changedProps.has("hass") ||
      !changedProps.get("hass")
    );
  }

  protected firstUpdated(): void {
    if (!this.hass || !this.lovelace || !this._states) {
      return;
    }

    const states = this._states;
    const usedEntities = computeUsedEntities(this.lovelace);
    const unusedEntities = calcUnusedEntities(states, usedEntities);

    const isAvailable = (eid: string) => {
      const stateObj = states[eid];
      return (
        stateObj && stateObj.state !== UNAVAILABLE && stateObj.state !== UNKNOWN
      );
    };
    this._usedEntities = [...usedEntities].filter(isAvailable);
    this._unusedEntities = [...unusedEntities].filter(isAvailable);

    this._favorites =
      this._hassConfig?.userData?.dashboard_favorite_card_types ?? [];

    this._loadCards();
    this._loadExtraJsIntegrations();
  }

  private async _loadExtraJsIntegrations(): Promise<void> {
    try {
      const integrations = await fetchExtraJsIntegrations(
        this._connection.connection
      );
      await this.hass!.loadBackendTranslation("title");
      this._extraJsIntegrations = integrations;
    } catch (_err: any) {
      // Cards stay in Other Community Cards
    }
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (changedProps.has("_filter")) {
      this._content?.scrollTo({ behavior: "auto", top: 0 });
    }
  }

  private _loadCards() {
    let cards: Card[] = coreCards.map((card: Card) => ({
      name: this._i18n.localize(
        `ui.panel.lovelace.editor.card.${card.type}.name`
      ),
      description: this._i18n.localize(
        `ui.panel.lovelace.editor.card.${card.type}.description`
      ),
      isSuggested: this.suggestedCards?.includes(card.type) || false,
      ...card,
    }));

    cards = cards.sort((a, b) =>
      stringCompare(a.name || a.type, b.name || b.type, this._i18n.language)
    );

    cards = cards.concat(
      energyCards.map((card: Card) => ({
        name: this._i18n.localize(
          `ui.panel.lovelace.editor.card.${card.type}.name`
        ),
        description: this._i18n.localize(
          `ui.panel.lovelace.editor.card.${card.type}.description`
        ),
        isEnergy: true,
        ...card,
      }))
    );

    if (customCards.length > 0) {
      cards = cards.concat(
        customCards
          .map((ccard: CustomCardEntry) => ({
            type: ccard.type,
            name: ccard.name,
            description: ccard.description,
            showElement: ccard.preview,
            isCustom: true,
          }))
          .sort((a, b) =>
            stringCompare(
              a.name || a.type,
              b.name || b.type,
              this._i18n.language
            )
          )
      );
    }
    cards = cards.concat({
      type: "manual",
      name: this._i18n.localize("ui.panel.lovelace.editor.card.generic.manual"),
      description: this._i18n.localize(
        "ui.panel.lovelace.editor.card.generic.manual_description"
      ),
    });
    this._cards = cards.map((card: Card) => this._toCardElement(card));
    this._suggestedCards = cards
      .filter((card: Card) => card.isSuggested)
      .map((card: Card) => this._toCardElement(card));
  }

  private _renderClipboardCard = memoizeOne(
    (
      clipboard: LovelaceCardConfig | undefined,
      { localize }: ContextType<typeof internationalizationContext>
    ) => {
      if (!clipboard) {
        return nothing;
      }

      return html`<div class="card">
        ${until(
          this._renderCardElement(
            {
              type: clipboard.type,
              showElement: true,
              isCustom: false,
              name: localize("ui.panel.lovelace.editor.card.generic.paste"),
              description: `${localize(
                "ui.panel.lovelace.editor.card.generic.paste_description",
                {
                  type: clipboard.type,
                }
              )}`,
            },
            clipboard
          ),
          SPINNER
        )}
        <ha-ripple></ha-ripple>
      </div>`;
    }
  );

  private _renderCard(cardElement: CardElement, wide = false): TemplateResult {
    const key = cardKey(cardElement.card);
    const favorite = this._favorites.includes(key);

    return html`
      <div class="card ${classMap({ "full-width": wide })}">
        ${cardElement.element}
        <ha-icon-button
          class="favorite ${classMap({ selected: favorite })}"
          .path=${favorite ? mdiStar : mdiStarOutline}
          .label=${this._i18n.localize(
            favorite
              ? "ui.panel.lovelace.editor.card.generic.remove_favorite"
              : "ui.panel.lovelace.editor.card.generic.add_favorite"
          )}
          data-card=${key}
          @click=${this._toggleFavorite}
          @pointerdown=${stopPropagation}
        ></ha-icon-button>
        <ha-ripple></ha-ripple>
      </div>
    `;
  }

  private _setFavorite(key: string, value: boolean): void {
    const favorites = this._favorites.filter((favorite) => favorite !== key);
    this._favorites = value ? [...favorites, key] : favorites;
  }

  private async _toggleFavorite(ev: Event): Promise<void> {
    ev.stopPropagation();
    const key = (ev.currentTarget as HTMLElement).dataset.card!;

    const adding = !this._favorites.includes(key);
    this._setFavorite(key, adding);

    try {
      await this._persistFavorites();
    } catch (_err: any) {
      this._setFavorite(key, !adding);
      this._showSaveError();
    }
  }

  private _reorderFavorites(ev: Event): void {
    ev.preventDefault();
    ev.stopPropagation();

    showReorderFavoriteCardsDialog(this, {
      favorites: this._favoriteCards().map((cardElement) => ({
        key: cardKey(cardElement.card),
        name: cardElement.card.name || cardElement.card.type,
      })),
      saveFavorites: (favorites) => this._saveFavorites(favorites),
    });
  }

  private async _saveFavorites(favorites: string[]): Promise<void> {
    const previous = this._favorites;
    this._favorites = favorites;

    try {
      await this._persistFavorites();
    } catch (_err: any) {
      this._favorites = previous;
      this._showSaveError();
    }
  }

  private _persistFavorites(): Promise<void> {
    return saveFrontendUserData(this._connection.connection, "core", {
      ...this._hassConfig?.userData,
      dashboard_favorite_card_types: this._favorites,
    });
  }

  private _showSaveError(): void {
    showToast(this, {
      message: this._i18n.localize(
        "ui.panel.lovelace.editor.card.generic.favorite_save_failed"
      ),
    });
  }

  private _handleSearchChange(ev: Event) {
    this._filter = (ev.target as HaInputSearch).value ?? "";
  }

  private _cardPicked(ev: Event): void {
    const config: LovelaceCardConfig = (ev.currentTarget! as CardPickTarget)
      .config;

    fireEvent(this, "config-changed", { config });
  }

  private _tryCreateCardElement(cardConfig: LovelaceCardConfig) {
    const element = tryCreateCardElement(cardConfig) as LovelaceCard;
    element.hass = this.hass;
    element.addEventListener(
      "ll-rebuild",
      (ev) => {
        ev.stopPropagation();
        this._rebuildCard(element, cardConfig);
      },
      { once: true }
    );
    return element;
  }

  private _rebuildCard(
    cardElToReplace: LovelaceCard,
    config: LovelaceCardConfig
  ): void {
    let newCardEl: LovelaceCard;
    try {
      newCardEl = this._tryCreateCardElement(config);
    } catch (_err: any) {
      return;
    }
    if (cardElToReplace.parentElement) {
      cardElToReplace.parentElement!.replaceChild(newCardEl, cardElToReplace);
    }
  }

  private async _renderCardElement(
    card: Card,
    config?: LovelaceCardConfig
  ): Promise<TemplateResult> {
    let { type } = card;
    const { showElement, isCustom, name, description } = card;
    const customCard = isCustom ? getCustomCardEntry(type) : undefined;
    if (isCustom) {
      type = `${CUSTOM_TYPE_PREFIX}${type}`;
    }

    let element: LovelaceCard | undefined;
    let cardConfig: LovelaceCardConfig = config ?? { type };

    if (this.hass && this.lovelace) {
      if (!config) {
        cardConfig = await getCardStubConfig(
          this.hass,
          type,
          this._unusedEntities!,
          this._usedEntities!
        );
      }

      if (showElement) {
        try {
          element = this._tryCreateCardElement(cardConfig);
        } catch (_err: any) {
          element = undefined;
        }
      }
    }

    const title = customCard ? customCard.name || customCard.type : name;
    const showPreview = !!element && element.tagName !== "HUI-ERROR-CARD";

    return html`
      <button
        type="button"
        class="overlay"
        aria-label=${title || type}
        @click=${this._cardPicked}
        .config=${cardConfig}
      ></button>
      <div class="card-header" aria-hidden="true">${title}</div>
      <div
        class="preview ${classMap({ description: !showPreview })}"
        ?inert=${showPreview}
      >
        ${
          showPreview
            ? element
            : customCard
              ? customCard.description ||
                this._i18n.localize(
                  `ui.panel.lovelace.editor.cardpicker.no_description`
                )
              : description
        }
      </div>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleScrollbar,
      css`
        :host {
          display: flex;
          flex-direction: column;
          min-height: 0;
        }

        #content {
          flex: 1;
          min-height: 0;
          overflow: auto;
          padding-bottom: var(--ha-card-picker-content-padding-bottom, 0px);
        }

        ha-input-search {
          padding: var(--ha-space-3) var(--ha-space-3) 0;
          position: sticky;
          top: 0;
          z-index: 10;
        }

        .cards-container-header {
          display: flex;
          align-items: center;
          gap: var(--ha-space-2);
          min-width: 0;
          font-size: var(--ha-font-size-l);
          font-weight: var(--ha-font-weight-medium);
          padding: var(--ha-space-3) var(--ha-space-2);
          margin: 0;
          grid-column: 1 / -1;
          position: sticky;
          top: 0;
          z-index: 1;
          background: linear-gradient(
            90deg,
            var(--ha-dialog-surface-background, var(--mdc-theme-surface, #fff))
              0%,
            #ffffff00 80%
          );
        }

        .cards-container {
          display: grid;
          gap: var(--ha-space-2);
          grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
          padding: var(--ha-space-3);
        }

        .card {
          height: 100%;
          max-width: 500px;
          display: flex;
          flex-direction: column;
          border-radius: var(
            --ha-card-border-radius,
            var(--ha-border-radius-lg)
          );
          background: var(--primary-background-color, #fafafa);
          cursor: pointer;
          position: relative;
          overflow: hidden;
          border: var(--ha-card-border-width, 1px) solid
            var(--ha-card-border-color, var(--divider-color));
        }

        .card-header {
          color: var(--ha-card-header-color, var(--primary-text-color));
          font-family: var(--ha-card-header-font-family, inherit);
          font-size: var(--ha-font-size-l);
          font-weight: var(--ha-font-weight-bold);
          letter-spacing: -0.012em;
          line-height: var(--ha-line-height-condensed);
          padding: var(--ha-space-3) var(--ha-space-11);
          display: block;
          text-align: center;
        }

        .cards-container-header .title {
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .reorder-favorites {
          flex: none;
          margin-inline-start: auto;
          /* Keeps the hit area without growing the header row */
          margin-block: calc(-1 * var(--ha-space-1));
          --ha-icon-button-size: var(--ha-space-8);
          --mdc-icon-size: var(--ha-space-5);
          color: var(--secondary-text-color);
        }

        .favorite {
          position: absolute;
          top: var(--ha-space-1);
          inset-inline-end: var(--ha-space-1);
          z-index: 2;
          color: var(--secondary-text-color);
          opacity: 0;
          transition: opacity var(--ha-animation-duration-fast) ease-in-out;
          --ha-icon-button-size: var(--ha-space-10);
        }

        .card:hover .favorite,
        .card:focus-within .favorite,
        .favorite.selected {
          opacity: 1;
        }

        .favorite.selected {
          color: var(--primary-color);
        }

        @media (hover: none) {
          .favorite {
            opacity: 1;
          }
        }

        .preview {
          pointer-events: none;
          margin: var(--ha-space-5);
          flex-grow: 1;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .preview > :first-child {
          display: block;
          width: 100%;
        }

        .description {
          text-align: center;
        }

        .spinner {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .overlay {
          position: absolute;
          width: 100%;
          height: 100%;
          z-index: 1;
          box-sizing: border-box;
          margin: 0;
          padding: 0;
          border: none;
          background: none;
          cursor: pointer;
          outline: none;
          border-radius: var(
            --ha-card-border-radius,
            var(--ha-border-radius-lg)
          );
        }

        .overlay:focus-visible {
          outline: var(--wa-focus-ring);
          outline-offset: calc(-1 * var(--wa-focus-ring-width));
        }

        .full-width {
          max-width: none;
          grid-column: 1 / -1;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-card-picker": HuiCardPicker;
  }
}
