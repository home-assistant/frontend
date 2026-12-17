import "@home-assistant/webawesome/dist/components/divider/divider";
import type { ContextType } from "@lit/context";
import { ResizeController } from "@lit-labs/observers/resize-controller";
import {
  mdiChevronDown,
  mdiCommentProcessingOutline,
  mdiDelete,
  mdiDotsVertical,
  mdiInformationOutline,
  mdiPlus,
} from "@mdi/js";
import type { HassConfig, HassEntityStates } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../../common/config/is_component_loaded";
import { consume } from "../../common/decorators/consume";
import { preserveUnchangedEntityStatesRecord } from "../../common/decorators/consume-context-entry";
import { storage } from "../../common/decorators/storage";
import { fireEvent } from "../../common/dom/fire_event";
import type { HASSDomCurrentTargetEvent } from "../../common/dom/fire_event";
import { computeDomain } from "../../common/entity/compute_domain";
import { supportsFeature } from "../../common/entity/supports-feature";
import { navigate } from "../../common/navigate";
import { constructUrlCurrentPath } from "../../common/url/construct-url";
import { extractSearchParamsObject } from "../../common/url/search-params";
import {
  createTodoQueryString,
  decodeTodoQueryParams,
  type TodoQueryParams,
} from "../../common/url/todo-query-params";
import "../../components/ha-button";
import "../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../components/ha-dropdown";
import "../../components/ha-dropdown-item";
import type { HaDropdownItem } from "../../components/ha-dropdown-item";
import "../../components/ha-icon-button";
import "../../components/ha-state-icon";
import "../../components/ha-svg-icon";
import "../../components/ha-two-pane-top-app-bar-fixed";
import "../../components/item/ha-list-item-button";
import type { HaListItemButton } from "../../components/item/ha-list-item-button";
import "../../components/list/ha-list-base";
import { deleteConfigEntry } from "../../data/config_entries";
import {
  apiContext,
  configContext,
  entitiesContext,
  formattersContext,
  internationalizationContext,
  statesContext,
} from "../../data/context";
import { getExtendedEntityRegistryEntry } from "../../data/entity/entity_registry";
import { fetchIntegrationManifest } from "../../data/integration";
import type { LovelaceCardConfig } from "../../data/lovelace/config/card";
import {
  TodoListEntityFeature,
  getTodoLists,
  todoItemFromQueryParams,
} from "../../data/todo";
import { showConfigFlowDialog } from "../../dialogs/config-flow/show-dialog-config-flow";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../dialogs/generic/show-dialog-box";
import { showVoiceCommandDialog } from "../../dialogs/voice-command-dialog/show-ha-voice-command-dialog";
import { haStyle } from "../../resources/styles";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
} from "../../types";
import "../lovelace/cards/hui-card";
import type { HuiCard } from "../lovelace/cards/hui-card";
import { showTodoItemEditDialog } from "./show-dialog-todo-item-editor";

@customElement("ha-panel-todo")
class PanelTodo extends LitElement {
  private _hass?: HomeAssistant;

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  public set hass(hass: HomeAssistant | undefined) {
    this._hass = hass;
    if (this._card) {
      this._card.hass = hass;
    }
  }

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ type: Boolean, reflect: true }) public mobile = false;

  @state()
  @storage({
    key: "selectedTodoEntity",
    state: true,
  })
  private _entityId?: string;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  @state()
  @consume({
    context: statesContext,
    subscribe: true,
    transform: function (this: PanelTodo, states) {
      const picked: HassEntityStates = {};
      if (states) {
        for (const entityId of Object.keys(states)) {
          if (computeDomain(entityId) === "todo") {
            picked[entityId] = states[entityId];
          }
        }
      }
      return preserveUnchangedEntityStatesRecord(this._todoStates, picked);
    },
  })
  private _todoStates: HassEntityStates = {};

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: ContextType<typeof entitiesContext>;

  @state()
  @consume({
    context: formattersContext,
    subscribe: true,
    transform: ({ formatEntityName }) => formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @query("hui-card") private _card?: HuiCard;

  private _addItemFromUrl?: TodoQueryParams;

  private _showPaneController = new ResizeController(this, {
    callback: (entries) => entries[0]?.contentRect.width > 750,
  });

  private _mql?: MediaQueryList;

  private _conversation = memoizeOne((config: HassConfig) =>
    isComponentLoaded(config, "conversation")
  );

  private _todoLists = memoizeOne(
    (
      states: HassEntityStates,
      entities: HomeAssistant["entities"],
      formatEntityName: HomeAssistantFormatters["formatEntityName"],
      language: string
    ) => getTodoLists(states, entities, formatEntityName, language, false)
  );

  private _getTodoLists() {
    return this._todoLists(
      this._todoStates,
      this._entities ?? {},
      this._formatEntityName,
      this._i18n.locale.language
    );
  }

  public connectedCallback() {
    super.connectedCallback();
    this._mql = window.matchMedia(
      "(max-width: 450px), all and (max-height: 500px)"
    );
    this._mql.addEventListener("change", this._setIsMobile);
    this.mobile = this._mql.matches;
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._mql?.removeEventListener("change", this._setIsMobile!);
    this._mql = undefined;
  }

  private _setIsMobile = (ev: MediaQueryListEvent) => {
    this.mobile = ev.matches;
  };

  protected willUpdate(changedProperties: PropertyValues): void {
    super.willUpdate(changedProperties);

    if (!this.hasUpdated) {
      this._i18n.loadFragmentTranslation("lovelace");

      const params = decodeTodoQueryParams(extractSearchParamsObject());
      this._addItemFromUrl = params.add_item ? params : undefined;

      if (params.entity_id) {
        this._entityId = params.entity_id;
      } else {
        if (this._entityId && !(this._entityId in this._todoStates)) {
          this._entityId = undefined;
        }
        if (!this._entityId) {
          this._entityId = this._getTodoLists()[0]?.entity_id;
        }
      }
    }

    if (changedProperties.has("_entityId") || !this.hasUpdated) {
      this._setupTodoElement();
    }

    if (!this._addItemFromUrl) {
      return;
    }

    const addItemParams = this._addItemFromUrl;
    const requestedId = this._addItemFromUrl.entity_id;
    this._addItemFromUrl = undefined;

    const canAddItems = (entityId: string) =>
      entityId in this._todoStates &&
      supportsFeature(
        this._todoStates[entityId],
        TodoListEntityFeature.CREATE_TODO_ITEM
      );

    const entityId =
      this._entityId && canAddItems(this._entityId)
        ? this._entityId
        : this._getTodoLists().find((list) => canAddItems(list.entity_id))
            ?.entity_id;
    if (entityId) {
      this._entityId = entityId;
    }

    const urlReplaced = navigate(
      constructUrlCurrentPath(
        createTodoQueryString({ entity_id: this._entityId })
      ),
      { replace: true }
    );
    // Navigating closes open dialogs, so open one once the URL is replaced.
    urlReplaced.then(() => {
      if (!entityId) {
        showAlertDialog(this, {
          text: this._i18n.localize("ui.panel.todo.no_list_can_add_items"),
        });
        return;
      }
      showTodoItemEditDialog(this, {
        entity: entityId,
        item: todoItemFromQueryParams(
          addItemParams,
          this._todoStates[entityId]
        ),
        rejectedList:
          requestedId && requestedId !== entityId
            ? requestedId in this._todoStates
              ? this._formatEntityName(this._todoStates[requestedId])
              : requestedId
            : undefined,
      });
    });
  }

  private _setupTodoElement(): void {
    if (!this._entityId) {
      navigate(constructUrlCurrentPath(""), { replace: true });
      return;
    }
    navigate(
      constructUrlCurrentPath(
        createTodoQueryString({ entity_id: this._entityId })
      ),
      { replace: true }
    );
  }

  private _cardConfig = memoizeOne(
    (entityId: string) =>
      ({
        type: "todo-list",
        entity: entityId,
      }) as LovelaceCardConfig
  );

  protected render(): TemplateResult {
    const entityRegistryEntry = this._entityId
      ? this._entities?.[this._entityId]
      : undefined;
    const entityState = this._entityId
      ? this._todoStates[this._entityId]
      : undefined;
    const showPane = this._showPaneController.value ?? !this.narrow;
    const todoLists = this._getTodoLists();
    const listItems = todoLists.map(
      (list) =>
        html`<ha-dropdown-item
          @click=${this._setEntityId}
          value=${list.entity_id}
          .selected=${list.entity_id === this._entityId}
        >
          <ha-state-icon .stateObj=${list} slot="icon"></ha-state-icon
          >${list.name}
        </ha-dropdown-item> `
    );
    return html`
      <ha-two-pane-top-app-bar-fixed
        .pane=${showPane}
        footer
        .narrow=${this.narrow}
      >
        <div slot="title">
          ${
            !showPane
              ? html`<ha-dropdown class="lists">
                  <ha-button slot="trigger">
                    <div>
                      ${
                        this._entityId
                          ? entityState
                            ? this._formatEntityName(entityState)
                            : this._entityId
                          : nothing
                      }
                    </div>
                    <ha-svg-icon
                      slot="end"
                      .path=${mdiChevronDown}
                    ></ha-svg-icon>
                  </ha-button>
                  ${listItems}
                  ${
                    this._hassConfig.user?.is_admin
                      ? html`<wa-divider></wa-divider>
                          <ha-dropdown-item @click=${this._addList}>
                            <ha-svg-icon
                              .path=${mdiPlus}
                              slot="icon"
                            ></ha-svg-icon>
                            ${this._i18n.localize("ui.panel.todo.create_list")}
                          </ha-dropdown-item>`
                      : nothing
                  }
                </ha-dropdown>`
              : this._i18n.localize("panel.todo")
          }
        </div>
        <ha-list-base
          slot="pane"
          aria-label=${this._i18n.localize("panel.todo")}
        >
          ${todoLists.map(
            (list) => html`
              <ha-list-item-button
                .entityId=${list.entity_id}
                class=${list.entity_id === this._entityId ? "selected" : ""}
                aria-current=${list.entity_id === this._entityId ? "true" : "false"}
                @click=${this._setEntityIdFromRow}
              >
                <ha-state-icon slot="start" .stateObj=${list}></ha-state-icon>
                <span slot="headline">${list.name}</span>
              </ha-list-item-button>
            `
          )}
        </ha-list-base>
        ${
          showPane && this._hassConfig.user?.is_admin
            ? html`<ha-button
                slot="pane-footer"
                appearance="filled"
                @click=${this._addList}
              >
                <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
                ${this._i18n.localize("ui.panel.todo.create_list")}
              </ha-button>`
            : nothing
        }
        <ha-dropdown
          slot="actionItems"
          @wa-select=${this._handleDropdownSelect}
        >
          <ha-icon-button
            slot="trigger"
            .label=${""}
            .path=${mdiDotsVertical}
          ></ha-icon-button>
          ${
            this._conversation(this._hassConfig.config)
              ? html`<ha-dropdown-item
                  value="info"
                  .disabled=${!this._entityId}
                >
                  <ha-svg-icon .path=${mdiInformationOutline} slot="icon">
                  </ha-svg-icon>
                  ${this._i18n.localize("ui.panel.todo.information")}
                </ha-dropdown-item>`
              : nothing
          }
          <wa-divider></wa-divider>
          <ha-dropdown-item value="assist">
            <ha-svg-icon .path=${mdiCommentProcessingOutline} slot="icon">
            </ha-svg-icon>
            ${this._i18n.localize("ui.panel.todo.assist")}
          </ha-dropdown-item>
          ${
            entityRegistryEntry?.platform === "local_todo"
              ? html` <wa-divider></wa-divider>
                  <ha-dropdown-item
                    value="delete"
                    variant="danger"
                    .disabled=${!this._entityId}
                  >
                    <ha-svg-icon .path=${mdiDelete} slot="icon" class="warning">
                    </ha-svg-icon>
                    ${this._i18n.localize("ui.panel.todo.delete_list")}
                  </ha-dropdown-item>`
              : nothing
          }
        </ha-dropdown>
        <div id="columns">
          <div class="column">
            ${
              this._entityId
                ? html`
                    <hui-card
                      .hass=${this.hass}
                      .config=${this._cardConfig(this._entityId)}
                    ></hui-card>
                  `
                : nothing
            }
          </div>
        </div>
        ${
          entityState &&
          supportsFeature(entityState, TodoListEntityFeature.CREATE_TODO_ITEM)
            ? html`<ha-button class="fab" size="l" @click=${this._addItem}>
                <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
                ${this._i18n.localize("ui.panel.todo.add_item")}
              </ha-button>`
            : nothing
        }
      </ha-two-pane-top-app-bar-fixed>
    `;
  }

  private async _addList(): Promise<void> {
    showConfigFlowDialog(this, {
      startFlowHandler: "local_todo",
      manifest: await fetchIntegrationManifest(this._api, "local_todo"),
    });
  }

  private _showMoreInfoDialog(): void {
    if (!this._entityId) {
      return;
    }
    fireEvent(this, "hass-more-info", { entityId: this._entityId });
  }

  private async _deleteList(): Promise<void> {
    if (!this._entityId) {
      return;
    }

    const entityRegistryEntry = await getExtendedEntityRegistryEntry(
      this._api.callWS,
      this._entityId
    );

    if (entityRegistryEntry.platform !== "local_todo") {
      return;
    }

    const entryId = entityRegistryEntry.config_entry_id;

    if (!entryId) {
      return;
    }

    const confirmed = await showConfirmationDialog(this, {
      title: this._i18n.localize("ui.panel.todo.delete_confirm_title", {
        name:
          this._entityId in this._todoStates
            ? this._formatEntityName(this._todoStates[this._entityId])
            : this._entityId,
      }),
      text: this._i18n.localize("ui.panel.todo.delete_confirm_text"),
      confirmText: this._i18n.localize("ui.common.delete"),
      dismissText: this._i18n.localize("ui.common.cancel"),
      destructive: true,
    });

    if (!confirmed) {
      return;
    }
    const result = await deleteConfigEntry(this._api, entryId);

    this._entityId = this._getTodoLists()[0]?.entity_id;

    if (result.require_restart) {
      showAlertDialog(this, {
        text: this._i18n.localize("ui.panel.todo.restart_confirm"),
      });
    }
  }

  private _showVoiceCommandDialog(): void {
    showVoiceCommandDialog(this, this._hassConfig.auth.external, {
      pipeline_id: "last_used",
    });
  }

  private _addItem() {
    showTodoItemEditDialog(this, { entity: this._entityId! });
  }

  private _handleDropdownSelect(ev: HaDropdownSelectEvent) {
    const action = ev.detail?.item?.value;

    if (!action) {
      return;
    }

    switch (action) {
      case "info":
        this._showMoreInfoDialog();
        break;
      case "assist":
        this._showVoiceCommandDialog();
        break;
      case "delete":
        this._deleteList();
        break;
    }
  }

  private _setEntityId(ev: HASSDomCurrentTargetEvent<HaDropdownItem>) {
    const item = ev.currentTarget;

    this._entityId = item.value;
  }

  private _setEntityIdFromRow(
    ev: HASSDomCurrentTargetEvent<HaListItemButton & { entityId: string }>
  ) {
    this._entityId = ev.currentTarget.entityId;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host {
          display: block;
        }
        #columns {
          display: flex;
          flex-direction: row;
          justify-content: center;
          margin: 8px;
          padding-bottom: 70px;
        }
        .column {
          flex: 1 0 0;
          max-width: 500px;
          min-width: 0;
        }
        ha-dropdown {
          display: inline-block;
          max-width: 100%;
        }
        ha-dropdown ha-button {
          --ha-font-size-m: var(--ha-font-size-l);
        }
        ha-dropdown ha-button div {
          text-overflow: ellipsis;
          width: 100%;
          overflow: hidden;
          white-space: nowrap;
          display: block;
        }
        .fab {
          position: fixed;
          right: calc(16px + var(--safe-area-inset-right, 0px));
          bottom: calc(16px + var(--safe-area-inset-bottom, 0px));
          inset-inline-end: calc(16px + var(--safe-area-inset-right, 0px));
          inset-inline-start: initial;
          --ha-button-box-shadow: var(--ha-box-shadow-l);
        }

        ha-button[slot="pane-footer"] {
          display: block;
          width: fit-content;
          margin: var(--ha-space-2) auto var(--ha-space-2);
        }

        ha-dropdown.lists ha-dropdown-item {
          max-width: 80vw;
        }

        ha-list-item-button.selected {
          --icon-primary-color: var(--primary-color);
        }
        ha-list-item-button.selected::part(base) {
          background-color: var(--ha-color-fill-primary-quiet-resting);
        }
        ha-list-item-button.selected::part(headline) {
          color: var(--primary-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-panel-todo": PanelTodo;
  }
}
