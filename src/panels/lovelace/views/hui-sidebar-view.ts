import { mdiArrowLeft, mdiArrowRight, mdiPlus } from "@mdi/js";
import type { PropertyValues, TemplateResult } from "lit";
import { LitElement, css, html } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import type { ConfigPath } from "../../../common/util/config-path";
import { fireEvent } from "../../../common/dom/fire_event";
import "../../../components/ha-button";
import type { LovelaceViewElement } from "../../../data/lovelace";
import type { LovelaceViewConfig } from "../../../data/lovelace/config/view";
import type { HuiBadge } from "../badges/hui-badge";
import "../badges/hui-view-badges";
import type { HuiCard } from "../cards/hui-card";
import type { HuiCardOptions } from "../components/hui-card-options";
import { setAtPath } from "../editor/lovelace-path";
import type { Lovelace } from "../types";

@customElement("hui-sidebar-view")
export class SideBarView extends LitElement implements LovelaceViewElement {
  @property({ attribute: false }) public lovelace?: Lovelace;

  @property({ attribute: false }) public path?: ConfigPath;

  @property({ attribute: false }) public isStrategy = false;

  @property({ attribute: false }) public cards: HuiCard[] = [];

  @property({ attribute: false }) public badges: HuiBadge[] = [];

  @state() private _config?: LovelaceViewConfig;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @query("#main") private _oldMain?: HTMLElement;

  @query("#sidebar") private _oldSidebar?: HTMLElement;

  @query(".container") private _container?: HTMLElement;

  private _mqlListenerRef?: () => void;

  private _mql?: MediaQueryList;

  public connectedCallback() {
    super.connectedCallback();
    this._mql = window.matchMedia("(min-width: 760px)");
    this._mqlListenerRef = this._createCards.bind(this);
    this._mql.addEventListener("change", this._mqlListenerRef);
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._mql?.removeEventListener("change", this._mqlListenerRef!);
    this._mqlListenerRef = undefined;
    this._mql = undefined;
  }

  public setConfig(config: LovelaceViewConfig): void {
    this._config = config;
  }

  public willUpdate(changedProperties: PropertyValues): void {
    super.willUpdate(changedProperties);

    if (this.lovelace?.editMode) {
      import("./default-view-editable");
    }

    if (changedProperties.has("cards")) {
      this._createCards();
    }

    if (
      !changedProperties.has("lovelace") &&
      !changedProperties.has("_config")
    ) {
      return;
    }

    const oldLovelace = changedProperties.get("lovelace") as
      Lovelace | undefined;

    if (
      (!changedProperties.has("cards") &&
        oldLovelace?.config !== this.lovelace?.config) ||
      (oldLovelace && oldLovelace?.editMode !== this.lovelace?.editMode)
    ) {
      this._createCards();
    }
  }

  protected render(): TemplateResult {
    const editMode = Boolean(this.lovelace?.editMode) && !this.isStrategy;
    return html`
      <hui-view-badges
        .badges=${this.badges}
        .lovelace=${this.lovelace}
        .editMode=${editMode}
        .path=${[...this.path!, "badges"]}
        show-add-label
      ></hui-view-badges>
      <div class="container ${editMode ? "edit-mode" : ""}"></div>
      ${
        editMode
          ? html`
              <ha-button size="l" @click=${this._addCard}>
                <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
                ${this._localize("ui.panel.lovelace.editor.edit_card.add")}
              </ha-button>
            `
          : ""
      }
    `;
  }

  private _addCard(): void {
    fireEvent(this, "ll-create-card", { path: [...this.path!, "cards"] });
  }

  private _createCards(): void {
    const mainDiv = document.createElement("div");
    mainDiv.id = "main";

    let sidebarDiv: HTMLDivElement;
    if (this._mql?.matches) {
      sidebarDiv = document.createElement("div");
      sidebarDiv.id = "sidebar";
    } else {
      sidebarDiv = mainDiv;
    }

    if (this.hasUpdated) {
      const container = this._container!;
      if (this._oldMain) {
        container.removeChild(this._oldMain);
      }
      if (this._oldSidebar) {
        container.removeChild(this._oldSidebar);
      }
      container.appendChild(mainDiv);
      container.appendChild(sidebarDiv);
    } else {
      this.updateComplete.then(() => {
        const container = this._container!;
        container.appendChild(mainDiv);
        container.appendChild(sidebarDiv);
      });
    }

    this.cards.forEach((card, idx) => {
      const cardConfig = this._config?.cards?.[idx];
      let element: HuiCard | HuiCardOptions;
      if (this.isStrategy || !this.lovelace?.editMode) {
        card.preview = false;
        element = card;
      } else {
        element = document.createElement("hui-card-options");
        element.lovelace = this.lovelace;
        element.path = [...this.path!, "cards", idx];
        card.preview = true;
        const movePositionButton = document.createElement("ha-icon-button");
        movePositionButton.slot = "buttons";
        const moveIcon = document.createElement("ha-svg-icon");
        moveIcon.path =
          cardConfig?.view_layout?.position !== "sidebar"
            ? mdiArrowRight
            : mdiArrowLeft;
        movePositionButton.appendChild(moveIcon);
        movePositionButton.addEventListener("click", () => {
          this.lovelace!.saveConfig(
            setAtPath(this.lovelace!.config, [...this.path!, "cards", idx], {
              ...cardConfig!,
              view_layout: {
                position:
                  cardConfig?.view_layout?.position !== "sidebar"
                    ? "sidebar"
                    : "main",
              },
            })
          );
        });
        element.appendChild(movePositionButton);
        element.appendChild(card);
      }
      if (cardConfig?.view_layout?.position !== "sidebar") {
        mainDiv.appendChild(element);
      } else {
        sidebarDiv.appendChild(element);
      }
    });
  }

  static styles = css`
    :host {
      display: block;
      padding-top: 4px;
    }

    hui-view-badges {
      display: block;
      margin: 4px 8px 4px 8px;
      font-size: var(--ha-font-size-s);
    }

    .container {
      display: flex;
      justify-content: center;
      margin-left: 4px;
      margin-right: 4px;
    }

    .container.edit-mode {
      margin-bottom: 72px;
    }

    #main {
      max-width: 1620px;
      flex-grow: 2;
    }

    #sidebar {
      flex-grow: 1;
      flex-shrink: 0;
      max-width: 380px;
    }

    .container > div {
      min-width: 0;
      box-sizing: border-box;
    }

    .container > div > *:not([hidden]) {
      display: block;
      margin: var(--masonry-view-card-margin, 4px 4px 8px);
    }

    @media (max-width: 500px) {
      .container > div > * {
        margin-left: 0;
        margin-right: 0;
      }
    }

    ha-button {
      position: fixed;
      right: calc(16px + var(--safe-area-inset-right));
      bottom: calc(16px + var(--safe-area-inset-bottom));
      inset-inline-end: calc(16px + var(--safe-area-inset-right));
      inset-inline-start: initial;
      z-index: 1;
      --ha-button-box-shadow: var(--ha-box-shadow-l);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-sidebar-view": SideBarView;
  }
}
