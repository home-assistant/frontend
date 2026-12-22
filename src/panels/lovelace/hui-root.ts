import { ResizeController } from "@lit-labs/observers/resize-controller";
import type { ContextType } from "@lit/context";
import {
  mdiAccount,
  mdiArrowLeft,
  mdiArrowRight,
  mdiCodeBraces,
  mdiCommentProcessingOutline,
  mdiDevices,
  mdiDotsVertical,
  mdiDragHorizontalVariant,
  mdiEyeOutline,
  mdiFileMultiple,
  mdiFormatListBulletedTriangle,
  mdiHelpCircleOutline,
  mdiMagnify,
  mdiMenu,
  mdiPencil,
  mdiPlus,
  mdiRedo,
  mdiRefresh,
  mdiRobot,
  mdiShape,
  mdiSofa,
  mdiUndo,
  mdiViewDashboard,
} from "@mdi/js";
import type { HassConfig } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { ifDefined } from "lit/directives/if-defined";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../../common/config/is_component_loaded";
import { UndoRedoController } from "../../common/controllers/undo-redo-controller";
import { consume } from "../../common/decorators/consume";
import { fireEvent } from "../../common/dom/fire_event";
import type { HASSDomEvent } from "../../common/dom/fire_event";
import { ctrlOrCmdLabel } from "../../common/keyboard/ctrl-or-cmd";
import { renderMoveShortcutHint } from "../../common/keyboard/render-move-shortcut-hint";
import type { NavigateOptions } from "../../common/navigate";
import { goBack, navigate, replaceCurrentUrl } from "../../common/navigate";
import type { LocalizeKeys } from "../../common/translations/localize";
import { constructUrlCurrentPath } from "../../common/url/construct-url";
import { sanitizeNavigationPath } from "../../common/url/sanitize-navigation-path";
import {
  addSearchParam,
  extractSearchParamsObject,
  removeSearchParam,
} from "../../common/url/search-params";
import { computeRTL } from "../../common/util/compute_rtl";
import { afterNextRender } from "../../common/util/render-status";
import "../../components/ha-button";
import type { HaDropdownSelectEvent } from "../../components/ha-dropdown";
import "../../components/ha-dropdown";
import "../../components/ha-dropdown-item";
import "../../components/ha-icon";
import "../../components/ha-icon-button";
import "../../components/ha-icon-button-arrow-prev";
import "../../components/ha-menu-button";
import "../../components/ha-svg-icon";
import "../../components/ha-tab-group";
import "../../components/ha-tab-group-tab";
import "../../components/ha-tooltip";
import { createAreaRegistryEntry } from "../../data/area/area_registry";
import {
  apiContext,
  configContext,
  internationalizationContext,
  uiContext,
} from "../../data/context";
import type {
  LovelaceConfig,
  LovelaceRawConfig,
} from "../../data/lovelace/config/types";
import {
  navigationMetrics,
  navigationLayout,
} from "../../data/lovelace/config/navigation";
import { resolveNavigationSettings } from "../../data/lovelace/config/navigation-settings";
import type { NavigationSample } from "./hui-navigation-preview";
import { renderConfirmation } from "./navigation-confirmation";
import { isStrategyDashboard } from "../../data/lovelace/config/types";
import type { LovelaceViewConfig } from "../../data/lovelace/config/view";
import {
  deleteDashboard,
  fetchDashboards,
  updateDashboard,
} from "../../data/lovelace/dashboard";
import { fetchLovelaceInfo } from "../../data/lovelace/resource";
import { getPanelTitle } from "../../data/panel";
import { createPerson } from "../../data/person";
import { showListItemsDialog } from "../../dialogs/dialog-list-items/show-list-items-dialog";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../dialogs/generic/show-dialog-box";
import { showQuickBar } from "../../dialogs/quick-bar/show-dialog-quick-bar";
import { showVoiceCommandDialog } from "../../dialogs/voice-command-dialog/show-ha-voice-command-dialog";
import { haStyle } from "../../resources/styles";
import { handleBackClick } from "../../layouts/back-navigation";
import { ChildPanelReady } from "../../layouts/panel-ready";
import { KeyboardShortcutMixin } from "../../mixins/keyboard-shortcut-mixin";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantInternationalization,
  HomeAssistantUI,
  PanelInfo,
} from "../../types";
import { documentationUrl } from "../../util/documentation-url";
import { isMobileClient } from "../../util/is_mobile";
import { showToast } from "../../util/toast";
import { showAreaRegistryDetailDialog } from "../config/areas/show-dialog-area-registry-detail";
import { showNewAutomationDialog } from "../config/automation/show-dialog-new-automation";
import { showAddIntegrationDialog } from "../config/integrations/show-add-integration-dialog";
import { showDashboardDetailDialog } from "../config/lovelace/dashboards/show-dialog-lovelace-dashboard-detail";
import { showPersonDetailDialog } from "../config/person/show-dialog-person-detail";
import { indexAfterMove, moveView } from "./editor/config-util";
import { showDashboardStrategyEditorDialog } from "./editor/dashboard-strategy-editor/dialogs/show-dialog-dashboard-strategy-editor";
import {
  readViewLayout,
  rememberViewLayout,
  viewBlockElements,
} from "./common/view-skeleton-layout";
import { showSaveDialog } from "./editor/show-save-config-dialog";
import { showEditViewDialog } from "./editor/view-editor/show-edit-view-dialog";
import { NavigationFeedback } from "./navigation-feedback";
import { navigationStyles, navigationVariables } from "./navigation-styles";
import { getLovelaceStrategy } from "./strategies/get-strategy";
import { isLegacyStrategyConfig } from "./strategies/legacy-strategy";
import type { Lovelace } from "./types";
import "./views/hui-view";
import type { HUIView } from "./views/hui-view";
import "./views/hui-view-background";
import "./views/hui-view-container";
import { LOVELACE_EDIT_TOAST_ID } from "./types";

interface ActionItem {
  icon: string;
  key: LocalizeKeys;
  overflowAction?: any;
  buttonAction?: any;
  visible: boolean | undefined;
  overflow: boolean;
  overflow_can_promote?: boolean;
  disabled?: boolean;
  suffix?: string;
  subItems?: SubActionItem[];
}

export interface ExtraActionItem {
  icon: string;
  labelKey: LocalizeKeys;
  action: () => void;
}

interface SubActionItem {
  icon: string;
  key: LocalizeKeys;
  overflowAction?: any;
  action?: any;
  visible: boolean | undefined;
}

interface UndoStackItem {
  location: string;
  config: LovelaceRawConfig;
}

/* How long a view's size has to stay the same before its layout is
   remembered, so cards still loading have settled */
const LAYOUT_SETTLE_TIME = 2000;

@customElement("hui-root")
class HUIRoot extends KeyboardShortcutMixin(LitElement) {
  @property({ attribute: false }) public panel?: PanelInfo;

  private _hass!: HomeAssistant;

  // Passed straight to the view, so state changes don't render the toolbar
  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant {
    return this._hass;
  }

  public set hass(hass: HomeAssistant) {
    this._hass = hass;
    const view = this.shadowRoot?.getElementById("view")?.lastChild as
      HUIView | null | undefined;
    if (view?.localName === "hui-view") {
      view.hass = hass;
    }
  }

  @property({ attribute: false }) public lovelace?: Lovelace;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route?: {
    path: string;
    prefix: string;
  };

  @property({ attribute: false }) public extraActionItems?: ExtraActionItem[];

  @property({ type: Boolean, attribute: "no-edit" }) public noEdit = false;

  @property({ attribute: false }) public backButton = false;

  @property({ attribute: false }) public backPath?: string;

  /**
   * Inside another page, such as the demo embed. Views change through
   * `view-navigate` instead of the page's URL, the page's scroll position and
   * history stay untouched, and only the tabs and titles show in the toolbar.
   */
  @property({ type: Boolean, reflect: true }) public embedded = false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: function (
      this: HUIRoot,
      { kioskMode, enableShortcuts, dockedSidebar }
    ) {
      const current = this._uiSettings;
      return current?.kioskMode === kioskMode &&
        current.enableShortcuts === enableShortcuts &&
        current.dockedSidebar === dockedSidebar
        ? current
        : { kioskMode, enableShortcuts, dockedSidebar };
    },
  })
  private _uiSettings!: Pick<
    HomeAssistantUI,
    "kioskMode" | "enableShortcuts" | "dockedSidebar"
  >;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _curView?: number | "hass-unused-entities";

  @state() private _resourceMode: "yaml" | "storage" = "storage";

  private _configChangedByUndo = false;

  private _viewCache: Record<string, HUIView> = {};

  private _viewScrollPositions: Record<string, number> = {};

  private _restoreScroll = false;

  private _childPanelReady?: ChildPanelReady;

  /* Remembers where the view's cards are once they settle, for the skeleton
     the dashboard shows while it loads next time */
  private _layoutObserver = new ResizeObserver(() =>
    this._scheduleRememberLayout()
  );

  private _rememberLayoutTimeout?: number;

  private _scheduleRememberLayout() {
    clearTimeout(this._rememberLayoutTimeout);
    this._rememberLayoutTimeout = window.setTimeout(
      () => this._rememberLayout(),
      LAYOUT_SETTLE_TIME
    );
  }

  /* A card or badge that arrives after the last scan has nothing watching it
     yet, and in a view as tall as the window it moves nothing the view's own
     size shows, so what it says about settling starts the next scan */
  private _viewSettling = () => {
    if (!this.embedded) {
      this._scheduleRememberLayout();
    }
  };

  /* The cards and badges `_layoutObserver` watches, besides the view */
  private _layoutWatched = new Set<Element>();

  private _undoRedoController = new UndoRedoController<UndoStackItem>(this, {
    apply: (config) => this._applyUndoRedo(config),
    currentConfig: () => ({
      location: this.route!.path.split("/")[1],
      config: this.lovelace!.rawConfig,
    }),
  });

  private _conversation = memoizeOne((config: HassConfig) =>
    isComponentLoaded(config, "conversation")
  );

  // In the dashboard editor only, render the same toolbar without a view,
  // router, dashboard model or active toolbar actions.
  @property({ attribute: false }) public navigationSample?: NavigationSample;

  @query("ha-tab-group")
  private _tabGroup?: HTMLElementTagNameMap["ha-tab-group"];

  @query(".header")
  private _header?: HTMLElement;

  private _feedback = new NavigationFeedback(this, () => ({
    header: this._header,
    group: this._tabGroup,
    current: typeof this._curView === "number" ? this._curView : undefined,
    refresh: () => {
      this._navigationBounds.value = this._measureNavigation();
      this.requestUpdate();
    },
  }));

  private get _nativeNavigation() {
    return (
      !this.embedded &&
      this.panel?.component_name === "lovelace" &&
      !this.querySelector('[slot="toolbar"]')
    );
  }

  private get _navigation() {
    if (!this._nativeNavigation) {
      return undefined;
    }
    return (
      this.navigationSample?.settings ??
      resolveNavigationSettings(this.lovelace?.config.navigation)
    );
  }

  private get _metrics() {
    return navigationMetrics(
      this._feedback.transient ? "large" : this._navigation?.size
    );
  }

  private _restHeight?: number;

  private _alignTabs = false;

  // Observe both the space available and the tabs themselves. Text can
  // change size after fonts load, even when the header width stays fixed.
  private _navigationBounds = new ResizeController(this, {
    target: null,
    config: { box: "border-box" },
    skipInitial: true,
    callback: () => this._measureNavigation(),
  });

  private _measureNavigation() {
    const header = this._header;
    const metrics = this._metrics;
    if (!metrics || !header) {
      return undefined;
    }
    const toolbar = header.querySelector<HTMLElement>(".toolbar")!;
    const style = getComputedStyle(toolbar);
    const available =
      toolbar.clientWidth -
      parseFloat(style.paddingLeft) -
      parseFloat(style.paddingRight);
    const group = this._tabGroup;
    const overflow = Boolean(
      group?.nav && group.nav.scrollWidth > group.clientWidth + 1
    );
    // Small strips need space for a complete combined tab, or for the
    // drag handle and pencil around the selected view in edit mode.
    const menu =
      (group?.clientWidth ?? 0) <
      2 * metrics.action +
        2 * metrics.width +
        metrics.paddingInline +
        (this._editMode ? 2 * metrics.action : 0);
    this._alignTabs = Boolean(group) && !this._feedback.moving;
    const height =
      header.getBoundingClientRect().height / (header.currentCSSZoom || 1);
    if (!this._feedback.transient) this._restHeight = height;
    return {
      available,
      height,
      overflow,
      menu,
    };
  }

  private _scrollTabs(direction: number) {
    const nav = this._tabGroup?.nav;
    if (nav) {
      const sign = getComputedStyle(nav).direction === "rtl" ? -1 : 1;
      nav.scrollBy({ left: sign * direction * nav.clientWidth });
    }
  }

  private _renderActionItems(compact: boolean, menu: boolean): TemplateResult {
    const result: TemplateResult[] = [];

    if (this._editMode && !compact) {
      result.push(
        html`<ha-icon-button
            slot="toolbar-icon"
            .path=${mdiUndo}
            .label=${this._i18n.localize("ui.common.undo")}
            hide-title
            @click=${this._undo}
            .disabled=${!this._undoRedoController.canUndo}
            id="button-undo"
          >
          </ha-icon-button>
          <ha-tooltip placement="bottom" for="button-undo">
            ${this._i18n.localize("ui.common.undo")}
          </ha-tooltip>
          <ha-icon-button
            slot="toolbar-icon"
            .path=${mdiRedo}
            .label=${this._i18n.localize("ui.common.redo")}
            hide-title
            @click=${this._redo}
            .disabled=${!this._undoRedoController.canRedo}
            id="button-redo"
          >
          </ha-icon-button>
          <ha-tooltip placement="bottom" for="button-redo">
            ${this._i18n.localize("ui.common.redo")}
          </ha-tooltip>`
      );
    }
    if (this._editMode) {
      result.push(
        html`<ha-button
          appearance="filled"
          size="s"
          class="exit-edit-mode"
          @click=${this._editModeDisable}
        >
          <span
            >${this._i18n.localize("ui.panel.lovelace.menu.exit_edit_mode")}</span
          >
        </ha-button>`
      );
    }

    const isLovelaceDashboard = this.panel?.component_name === "lovelace";

    const items: ActionItem[] = [
      {
        icon: mdiFormatListBulletedTriangle,
        key: "ui.panel.lovelace.unused_entities.title",
        overflowAction: this._handleUnusedEntities,
        visible: this._editMode && !__DEMO__,
        overflow: true,
      },
      {
        icon: mdiCodeBraces,
        key: "ui.panel.lovelace.editor.menu.raw_editor",
        overflowAction: this._handleRawEditor,
        visible: this._editMode,
        overflow: true,
      },
      {
        icon: mdiViewDashboard,
        key: "ui.panel.lovelace.editor.menu.manage_dashboards",
        overflowAction: this._handleManageDashboards,
        visible: this._editMode && !__DEMO__,
        overflow: true,
      },
      {
        icon: mdiFileMultiple,
        key: "ui.panel.lovelace.editor.menu.manage_resources",
        overflowAction: this._handleManageResources,
        visible: this._editMode,
        overflow: true,
      },
      {
        icon: mdiHelpCircleOutline,
        key: "ui.panel.lovelace.menu.help",
        overflowAction: this._handleHelp,
        visible: this._editMode,
        overflow: true,
      },
      {
        icon: mdiPlus,
        key: "ui.panel.lovelace.menu.add",
        visible:
          !this._editMode &&
          this._hassConfig.user?.is_admin &&
          !this._uiSettings.kioskMode,
        overflow: this.narrow || compact,
        subItems: [
          {
            icon: mdiDevices,
            key: "ui.panel.lovelace.menu.add_device_or_integration",
            visible: true,
            action: this._addDevice,
            overflowAction: this._addDevice,
          },
          {
            icon: mdiRobot,
            key: "ui.panel.lovelace.menu.create_automation",
            visible: true,
            action: this._createAutomation,
          },
          {
            icon: mdiSofa,
            key: "ui.panel.lovelace.menu.create_area",
            visible: true,
            action: this._createArea,
            overflowAction: this._createArea,
          },
          {
            icon: mdiAccount,
            key: "ui.panel.lovelace.menu.add_person",
            visible: true,
            action: this._addPerson,
            overflowAction: this._addPerson,
          },
        ],
      },
      {
        icon: mdiMagnify,
        key: "ui.panel.lovelace.menu.search_home_assistant",
        buttonAction: this._showQuickBar,
        overflowAction: this._showQuickBar,
        suffix:
          this._uiSettings.enableShortcuts && !isMobileClient
            ? `(${ctrlOrCmdLabel(this._i18n.localize)} + K)`
            : undefined,
        visible: !this._editMode && !this._uiSettings.kioskMode,
        overflow: this.narrow || compact,
      },
      {
        icon: mdiCommentProcessingOutline,
        key: "ui.panel.lovelace.menu.assist_tooltip",
        buttonAction: this._showVoiceCommandDialog,
        overflowAction: this._showVoiceCommandDialog,
        suffix:
          this._uiSettings.enableShortcuts && !isMobileClient
            ? "(A)"
            : undefined,
        visible: !this._editMode && this._conversation(this._hassConfig.config),
        overflow: this.narrow || compact,
      },
      {
        icon: mdiRefresh,
        key: "ui.common.refresh",
        overflowAction: this._handleRefresh,
        visible: !this._editMode && this._yamlMode,
        overflow: true,
      },
      {
        icon: mdiEyeOutline,
        key: "ui.panel.lovelace.menu.preview_navigation",
        overflowAction: () => this._editDashboard(),
        visible:
          this._yamlMode &&
          !this._editMode &&
          !this.noEdit &&
          this._hassConfig.user?.is_admin === true &&
          !this._uiSettings.kioskMode &&
          !this._hassConfig.config.recovery_mode &&
          Boolean(
            this.lovelace && !isStrategyDashboard(this.lovelace.rawConfig)
          ),
        overflow: true,
      },
      {
        icon: mdiShape,
        key: "ui.panel.lovelace.unused_entities.title",
        overflowAction: this._handleUnusedEntities,
        visible: !this._editMode && this._yamlMode,
        overflow: true,
      },
      {
        icon: mdiRefresh,
        key: "ui.panel.lovelace.menu.reload_resources",
        overflowAction: this._handleReloadResources,
        visible:
          !this._editMode &&
          this._resourceMode === "yaml" &&
          isLovelaceDashboard,
        overflow: true,
      },
      {
        icon: mdiPencil,
        key: "ui.panel.lovelace.menu.configure_ui",
        overflowAction: this._enableEditMode,
        buttonAction: this._enableEditMode,
        visible:
          !this._editMode &&
          this._hassConfig.user?.is_admin &&
          !this._hassConfig.config.recovery_mode &&
          !this._uiSettings.kioskMode &&
          !this.noEdit,
        overflow: true,
        overflow_can_promote: true,
      },
    ];

    if (this._editMode && compact) {
      items.unshift(
        {
          icon: mdiUndo,
          key: "ui.common.undo",
          visible: true,
          overflow: true,
          disabled: !this._undoRedoController.canUndo,
          overflowAction: () => this._undo(),
        },
        {
          icon: mdiRedo,
          key: "ui.common.redo",
          visible: true,
          overflow: true,
          disabled: !this._undoRedoController.canRedo,
          overflowAction: () => this._redo(),
        }
      );
    }

    if (menu) {
      const rtl = computeRTL(
        this._i18n.language,
        this._i18n.translationMetadata.translations
      );
      items.unshift(
        {
          icon: rtl ? mdiArrowRight : mdiArrowLeft,
          key: "ui.common.previous",
          visible: true,
          overflow: true,
          overflowAction: () => this._scrollTabs(-1),
        },
        {
          icon: rtl ? mdiArrowLeft : mdiArrowRight,
          key: "ui.common.next",
          visible: true,
          overflow: true,
          overflowAction: () => this._scrollTabs(1),
        }
      );
    }

    // Add extra action items from parent components
    if (this.extraActionItems) {
      this.extraActionItems.forEach((extraItem) => {
        items.push({
          icon: extraItem.icon,
          key: extraItem.labelKey,
          buttonAction: extraItem.action,
          overflowAction: extraItem.action,
          visible: true,
          overflow: this.narrow || compact,
        });
      });
    }

    const overflowItems = items.filter((i) => i.visible && i.overflow);
    const overflowCanPromote =
      overflowItems.length === 1 && overflowItems[0].overflow_can_promote;
    const buttonItems = items.filter(
      (i) => i.visible && (!i.overflow || overflowCanPromote)
    );

    buttonItems.forEach((item, index) => {
      const label = [this._i18n.localize(item.key), item.suffix].join(" ");
      const button = item.subItems
        ? html`
            <ha-dropdown
              slot="actionItems"
              @wa-select=${this._handleSubItemSelect}
              placement="bottom-end"
            >
              <ha-icon-button
                .id="button-${index}"
                .path=${item.icon}
                slot="trigger"
                .label=${label}
                hide-title
              ></ha-icon-button>
              ${item.subItems
                .filter((subItem) => subItem.visible)
                .map(
                  (subItem) => html`
                    <ha-dropdown-item .value=${subItem.key} .data=${subItem}>
                      <ha-svg-icon slot="icon" .path=${subItem.icon}>
                      </ha-svg-icon>
                      ${this._i18n.localize(subItem.key)}
                    </ha-dropdown-item>
                  `
                )}
            </ha-dropdown>
            <ha-tooltip placement="bottom" .for="button-${index}">
              ${label}
            </ha-tooltip>
          `
        : html`
            <ha-icon-button
              slot="actionItems"
              .id="button-${index}"
              .path=${item.icon}
              .label=${label}
              hide-title
              @click=${item.buttonAction}
            ></ha-icon-button>
            <ha-tooltip placement="bottom" .for="button-${index}">
              ${label}
            </ha-tooltip>
          `;
      result.push(button);
    });

    if (overflowItems.length && !overflowCanPromote) {
      result.push(html`
        <ha-dropdown
          slot="actionItems"
          @wa-select=${this._handleOverflowItemSelect}
        >
          <ha-icon-button
            slot="trigger"
            id="dashboardmenu"
            .path=${mdiDotsVertical}
            .label=${this._i18n.localize("ui.panel.lovelace.editor.menu.open")}
            hide-title
          ></ha-icon-button>
          ${overflowItems.map((i) => {
            const title = [this._i18n.localize(i.key), i.suffix].join(" ");
            return html`<ha-dropdown-item
              .disabled=${Boolean(i.disabled)}
              .value=${i.key}
              .data=${i}
            >
              <ha-svg-icon slot="icon" .path=${i.icon}></ha-svg-icon>
              <span>${title}</span>
            </ha-dropdown-item>`;
          })}
        </ha-dropdown>
      `);
    }
    return html`${result}`;
  }

  protected render(): TemplateResult {
    const sample = this.navigationSample;
    const views = sample?.views ?? this.lovelace?.config.views ?? [];

    const curViewConfig =
      typeof this._curView === "number" ? views[this._curView] : undefined;

    const dashboardTitle = this.panel
      ? getPanelTitle(this._i18n.localize, this.panel)
      : undefined;

    const editTitle =
      dashboardTitle || this._i18n.localize("ui.panel.lovelace.editor.header");
    const background =
      curViewConfig?.background || this.lovelace?.config.background;

    const _isTabHiddenForUser = (view: LovelaceViewConfig) =>
      view.visible !== undefined &&
      ((Array.isArray(view.visible) &&
        !view.visible.some((e) => e.user === this._hassConfig.user?.id)) ||
        view.visible === false);

    // The move buttons point and are labelled in the on-screen direction.
    const rtl = computeRTL(
      this._i18n.language,
      this._i18n.translationMetadata.translations
    );

    const settings = this._navigation;
    const feedback = this._feedback;
    const metrics = this._metrics;
    const bounds = metrics ? this._navigationBounds.value : undefined;
    const layout =
      metrics &&
      navigationLayout(
        metrics,
        bounds?.available ?? this._header?.clientWidth ?? this.clientWidth,
        5 + (this.extraActionItems?.length ?? 0)
      );
    const strip = sample?.mode === "strip";
    const menu = Boolean(bounds?.overflow && bounds.menu && !strip);
    const scaled = Boolean(metrics);
    const observe = scaled && !feedback.moving;
    const message = sample?.overlayOpen ? undefined : feedback.message;
    const tabs = html`<ha-tab-group
      ${this._navigationBounds.target(observe)}
      .withoutScrollControls=${menu}
      class=${classMap({
        gutters: Boolean(bounds?.overflow && !menu),
      })}
      .active=${typeof this._curView === "number" ? String(this._curView) : ""}
      .sortable=${this._editMode}
      handle-selector=".handle"
      @wa-tab-show=${this._handleViewSelected}
      @item-moved=${this._viewMoved}
    >
      ${views.map((view, index) => {
        const icon_and_title =
          view.show_icon_and_title && view.icon && view.title;
        const icon_only = view.icon && !icon_and_title;
        const title_only = !icon_only && !icon_and_title;
        const current = this._curView === index;
        const hidden =
          !this._editMode &&
          !current &&
          (view.subview || _isTabHiddenForUser(view));
        // Give the label an element of its own. Firefox can dispatch a
        // pointer pair without a click when the hit is bare slotted text.
        const title =
          view.title ||
          (title_only
            ? this._i18n.localize("ui.panel.lovelace.views.unnamed_view")
            : undefined);
        const tabContent = html`
          ${
            icon_only || icon_and_title
              ? html`<ha-icon
                  class=${classMap({
                    "child-view-icon": Boolean(view.subview),
                  })}
                  title=${ifDefined(view.title)}
                  .icon=${view.icon}
                ></ha-icon>`
              : nothing
          }
          ${icon_only ? nothing : html`<span>${title}</span>`}
        `;
        return html`
          <ha-tab-group-tab
            ${this._navigationBounds.target(observe)}
            id="move-view-${index}"
            slot="nav"
            panel=${String(index)}
            .active=${current}
            .disabled=${hidden}
            aria-label=${ifDefined(view.title?.trim() || (scaled || settings?.show_tab_confirmation ? this._i18n.localize("ui.panel.lovelace.views.unnamed_view") : view.title))}
            aria-keyshortcuts=${ifDefined(
              this._editMode ? "Alt+ArrowUp Alt+ArrowDown" : undefined
            )}
            data-path=${view.path || index}
            @auxclick=${this._handleViewTabNewTabClick}
            @click=${this._handleViewTabNewTabClick}
            class=${classMap({
              "icon-only": Boolean(icon_only),
              "icon-and-title": Boolean(icon_and_title),
              "hide-tab": Boolean(hidden),
            })}
          >
            ${
              this._editMode
                ? html`
                    <ha-svg-icon
                      class="edit-icon view handle"
                      .path=${mdiDragHorizontalVariant}
                    ></ha-svg-icon>
                    <ha-tooltip
                      trigger="focus"
                      association="description"
                      for="move-view-${index}"
                    >
                      ${renderMoveShortcutHint(
                        this._i18n.localize(
                          `ui.panel.lovelace.editor.edit_view.${rtl ? "move_right" : "move_left"}`
                        ),
                        this._i18n.localize(
                          `ui.panel.lovelace.editor.edit_view.${rtl ? "move_left" : "move_right"}`
                        )
                      )}
                    </ha-tooltip>
                    <ha-icon-button
                      .label=${this._i18n.localize(
                        `ui.panel.lovelace.editor.edit_view.${rtl ? "move_right" : "move_left"}`
                      )}
                      .path=${rtl ? mdiArrowRight : mdiArrowLeft}
                      class="edit-icon view move move-prev"
                      @click=${this._moveViewPrev}
                      .disabled=${index === 0}
                    ></ha-icon-button>
                    ${tabContent}
                    <ha-icon-button
                      .label=${this._i18n.localize(
                        "ui.panel.lovelace.editor.edit_view.edit"
                      )}
                      class="edit-icon view"
                      .path=${mdiPencil}
                      @click=${this._editView}
                    ></ha-icon-button>
                    <ha-icon-button
                      .label=${this._i18n.localize(
                        `ui.panel.lovelace.editor.edit_view.${rtl ? "move_left" : "move_right"}`
                      )}
                      .path=${rtl ? mdiArrowLeft : mdiArrowRight}
                      class="edit-icon view move move-next"
                      @click=${this._moveViewNext}
                      .disabled=${index === views.length - 1}
                    ></ha-icon-button>
                  `
                : tabContent
            }
          </ha-tab-group-tab>
        `;
      })}
    </ha-tab-group>`;

    const isSubview = curViewConfig?.subview;
    const hasTabViews =
      Boolean(sample) || views.filter((view) => !view.subview).length > 1;

    return html`
      <div
        class=${classMap({
          scaled,
          sample: Boolean(sample),
          strip,
          "separate-tabs": Boolean(
            !strip &&
            layout?.separate &&
            !this._editMode &&
            !isSubview &&
            hasTabViews
          ),
          "edit-mode": this._editMode,
          narrow: this.narrow,
          embedded: this.embedded,
        })}
        style=${styleMap(metrics ? navigationVariables(metrics, feedback.restHeight ?? this._restHeight) : {})}
      >
        <div
          class="header"
          ?data-expanded=${feedback.opening}
          ?data-split=${feedback.transient && !feedback.restSeparate}
          data-origin=${ifDefined(feedback.transient ? settings?.size : undefined)}
          style=${styleMap({ "--start-gutter": feedback.transient ? `${feedback.restGutter}px` : undefined })}
          ${this._navigationBounds.target(observe)}
        >
          <slot name="toolbar">
            <div class="toolbar" ${this._navigationBounds.target(observe)}>
              ${
                this._editMode
                  ? html`
                      <div class="main-title">
                        ${scaled ? html`<span>${editTitle}</span>` : editTitle}
                        <ha-icon-button
                          slot="actionItems"
                          .label=${this._i18n.localize(
                            "ui.panel.lovelace.editor.edit_lovelace.edit_title"
                          )}
                          .path=${mdiPencil}
                          class="edit-icon"
                          @click=${this._editDashboard}
                        ></ha-icon-button>
                      </div>
                      <div class="action-items">
                        ${this._renderActionItems(Boolean(layout?.compact), menu)}
                      </div>
                    `
                  : html`
                      ${
                        strip || (this.embedded && !isSubview)
                          ? nothing
                          : isSubview || this.backButton
                            ? html`
                                <ha-icon-button-arrow-prev
                                  slot="navigationIcon"
                                  .href=${
                                    this.embedded ? undefined : this._backPath
                                  }
                                  @click=${this._handleBackClick}
                                ></ha-icon-button-arrow-prev>
                              `
                            : sample
                              ? !this._uiSettings.kioskMode &&
                                !this._hassConfig.auth.external?.config
                                  .hasSidebar &&
                                (this.narrow ||
                                  this._uiSettings.dockedSidebar ===
                                    "always_hidden")
                                ? html`<ha-icon-button
                                    inert
                                    .path=${mdiMenu}
                                    slot="navigationIcon"
                                    .label=${this._i18n.localize("ui.sidebar.sidebar_toggle")}
                                  ></ha-icon-button>`
                                : nothing
                              : html`<ha-menu-button
                                  slot="navigationIcon"
                                ></ha-menu-button>`
                      }
                      ${
                        isSubview
                          ? html`
                              <div class="main-title">
                                ${curViewConfig.title}
                              </div>
                            `
                          : hasTabViews
                            ? tabs
                            : html`
                                <div class="main-title">
                                  ${views[0]?.title ?? dashboardTitle}
                                </div>
                              `
                      }
                      ${
                        this.embedded || strip
                          ? nothing
                          : html`<div
                              class="action-items"
                              ?inert=${Boolean(sample)}
                            >
                              ${this._renderActionItems(Boolean(layout?.compact), menu)}
                            </div>`
                      }
                    `
              }
            </div>
            ${
              this._editMode
                ? html`
                    <div class="tab-bar">
                      ${tabs}
                      <ha-icon-button
                        slot="nav"
                        id="add-view"
                        @click=${this._addView}
                        .label=${this._i18n.localize(
                          "ui.panel.lovelace.editor.edit_view.add"
                        )}
                        .path=${mdiPlus}
                      ></ha-icon-button>
                    </div>
                  `
                : nothing
            }
          </slot>
        </div>
        ${
          sample
            ? nothing
            : html`<hui-view-container
                class=${this._editMode ? "has-tab-bar" : ""}
                .theme=${curViewConfig?.theme}
                id="view"
                @skeleton-settling=${this._viewSettling}
              >
                <hui-view-background .background=${background}>
                </hui-view-background>
              </hui-view-container>`
        }
        ${message && settings ? renderConfirmation(message, settings) : nothing}
      </div>
    `;
  }

  private _handleWindowScroll = () => {
    this.toggleAttribute("scrolled", window.scrollY !== 0);
  };

  private _locationChanged = () => {
    this._handleUrlChanged();
  };

  private _handlePopState = () => {
    this._restoreScroll = true;
    // Edit mode is not part of history. An entry left while editing keeps
    // ?edit=1, so going back to it after leaving edit mode must not enter it
    // again: sync the URL to the current mode instead.
    if (!this.lovelace?.editMode && extractSearchParamsObject().edit === "1") {
      this._clearParam("edit");
      return;
    }
    this._handleUrlChanged();
  };

  private _isVisible = (view: LovelaceViewConfig) =>
    Boolean(
      this._editMode ||
      view.visible === undefined ||
      view.visible === true ||
      (Array.isArray(view.visible) &&
        view.visible.some((show) => show.user === this._hassConfig.user?.id))
    );

  private _clearParam(param: string) {
    replaceCurrentUrl(constructUrlCurrentPath(removeSearchParam(param)));
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);

    // The page's URL and scroll position belong to the page around it, and
    // the action items that need the resource mode aren't shown
    if (this.embedded || this.navigationSample) {
      return;
    }

    fetchLovelaceInfo(this._api.callWS).then((info) => {
      this._resourceMode = info.resource_mode;
    });

    window.addEventListener("scroll", this._handleWindowScroll, {
      passive: true,
    });
    this._handleUrlChanged();
  }

  public connectedCallback(): void {
    super.connectedCallback();

    if (this.embedded || this.navigationSample) {
      return;
    }

    // Put back, such as a cached dashboard shown again
    const view = this.hasUpdated ? this._viewRoot.lastChild : undefined;

    if (view instanceof HTMLElement) {
      this._layoutObserver.observe(view);
    }

    window.addEventListener("scroll", this._handleWindowScroll, {
      passive: true,
    });
    window.addEventListener("popstate", this._handlePopState);
    window.addEventListener("location-changed", this._locationChanged);
    // Disable history scroll restoration because it is managed manually here
    window.history.scrollRestoration = "manual";
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stopRememberingLayout();

    if (this.embedded || this.navigationSample) {
      return;
    }

    window.removeEventListener("scroll", this._handleWindowScroll);
    window.removeEventListener("popstate", this._handlePopState);
    window.removeEventListener("location-changed", this._locationChanged);
    this.toggleAttribute("scrolled", window.scrollY !== 0);
    // Re-enable history scroll restoration when leaving the page
    window.history.scrollRestoration = "auto";
  }

  private _handleUrlChanged() {
    // Check for requested edit mode
    const searchParams = extractSearchParamsObject();
    if (searchParams.edit === "1") {
      this._clearParam("edit");
      if (
        this._hassConfig.user?.is_admin &&
        this.lovelace!.mode === "storage"
      ) {
        this.lovelace!.setEditMode(true);
      }
    } else if (searchParams.conversation === "1") {
      this._clearParam("conversation");
      this._showVoiceCommandDialog();
    }
  }

  protected willUpdate(changedProperties: PropertyValues<this>): void {
    const sample = this.navigationSample;
    if (sample) {
      this._curView = sample.selected;
      this._resourceMode = sample.resourceMode;
    }
    const nav = this._navigation;
    this._feedback.configure(
      sample?.mode !== "measure" &&
        !this._editMode &&
        nav &&
        (nav.expand_on_tap || nav.show_tab_confirmation)
        ? nav
        : undefined
    );
    if (changedProperties.has("lovelace")) {
      const oldLovelace = changedProperties.get("lovelace") as
        Lovelace | undefined;

      if (
        oldLovelace &&
        this.lovelace!.rawConfig !== oldLovelace!.rawConfig &&
        !this._configChangedByUndo
      ) {
        const viewPath: string | undefined = this.route!.path.split("/")[1];
        this._undoRedoController.commit({
          location: viewPath,
          config: oldLovelace.rawConfig,
        });
      } else {
        this._configChangedByUndo = false;
      }
    }
  }

  protected updated(changedProperties: PropertyValues<this>): void {
    super.updated(changedProperties);

    // Apply the new arrow gutters before revealing the selected tab. Keep
    // the user's scroll position when the strip itself hasn't resized.
    if (this._alignTabs) {
      this._alignTabs = false;
      const group = this._tabGroup;
      if (group?.nav && this._metrics && !this._feedback.moving) {
        group.updateScrollControls();
        group
          .querySelector<HTMLElement>("ha-tab-group-tab[active]")
          ?.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    }

    if (this.navigationSample) {
      this.navigationSample.rendered(this._tabGroup, this._feedback.transient);
      return;
    }

    const view = this._viewRoot;
    const huiView = view.lastChild as HUIView;

    if (changedProperties.has("narrow") && huiView) {
      huiView.narrow = this.narrow;
    }

    let newSelectView: HUIRoot["_curView"];

    let viewPath: string | undefined = this.route!.path.split("/")[1];
    viewPath = viewPath ? decodeURI(viewPath) : undefined;

    if (changedProperties.has("route")) {
      const views = this.config.views;

      if (!viewPath && views.length) {
        newSelectView = views.findIndex(this._isVisible);
        // Filling in the default view keeps the entry as is: a dialog restored
        // from the URL, like a more-info deep link, can already be open.
        this._navigateToView(views[newSelectView].path || newSelectView, {
          replace: true,
          keepDialogs: true,
        });
      } else if (viewPath === "hass-unused-entities") {
        newSelectView = "hass-unused-entities";
      } else if (viewPath) {
        const selectedView = viewPath;
        const selectedViewInt = Number(selectedView);
        let index = 0;
        for (let i = 0; i < views.length; i++) {
          if (views[i].path === selectedView || i === selectedViewInt) {
            index = i;
            break;
          }
        }
        newSelectView = index;
      }
    }

    if (changedProperties.has("lovelace")) {
      const oldLovelace = changedProperties.get("lovelace") as
        Lovelace | undefined;

      if (oldLovelace && oldLovelace.config !== this.lovelace!.config) {
        this._cleanupViewCache();
      }

      if (!oldLovelace || oldLovelace.editMode !== this.lovelace!.editMode) {
        const views = this.config && this.config.views;

        // Leave unused entities when leaving edit mode
        if (
          this.lovelace!.mode === "storage" &&
          viewPath === "hass-unused-entities"
        ) {
          newSelectView = views.findIndex(this._isVisible);
          this._navigateToView(views[newSelectView].path || newSelectView, {
            replace: true,
          });
        }
      }

      // A view the new configuration no longer has keeps its old one until
      // another view is selected, instead of failing to find its config
      if (huiView && !(huiView.index >= this.config.views.length)) {
        huiView.lovelace = this.lovelace!;
      }
    }

    if (changedProperties.has("route")) {
      this._feedback.routeChanged(
        typeof newSelectView === "number" ? newSelectView : undefined
      );
    }
    if (newSelectView !== undefined) {
      const expectedPath = this.route?.path;
      // Will allow for ripples to start rendering
      afterNextRender(() => {
        if (expectedPath !== this.route?.path) return;
        if (changedProperties.has("route") && !this.embedded) {
          const position =
            (this._restoreScroll && this._viewScrollPositions[newSelectView]) ||
            0;
          this._restoreScroll = false;
          requestAnimationFrame(() =>
            scrollTo({ behavior: "auto", top: position })
          );
        }
        this._selectView(newSelectView);
      });
    }
  }

  private get config(): LovelaceConfig {
    return this.lovelace!.config;
  }

  private get _yamlMode(): boolean {
    return this.lovelace?.mode === "yaml";
  }

  private get _editMode() {
    return this.lovelace?.editMode ?? false;
  }

  private get _viewRoot(): HTMLDivElement {
    return this.shadowRoot!.getElementById("view") as HTMLDivElement;
  }

  private _handleRefresh = () => {
    fireEvent(this, "config-refresh");
  };

  private _handleReloadResources = () => {
    this._api.callService("lovelace", "reload_resources");
    showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.lovelace.reload_resources.refresh_header"
      ),
      text: this._i18n.localize(
        "ui.panel.lovelace.reload_resources.refresh_body"
      ),
      confirmText: this._i18n.localize("ui.common.refresh"),
      dismissText: this._i18n.localize("ui.common.not_now"),
      confirm: () => location.reload(),
    });
  };

  private _showQuickBar = () => {
    showQuickBar(this, { showHint: this._uiSettings.enableShortcuts });
  };

  private _goBack(): void {
    const configuredBackPath = this._configuredBackPath;
    if (configuredBackPath) {
      navigate(configuredBackPath, { replace: true });
      return;
    }

    const views = this.lovelace?.config.views ?? [];
    // Falling back to the dashboard root only makes sense when its first view
    // is a real one.
    goBack(views[0]?.subview ? undefined : this.route?.prefix);
  }

  private _handleBackClick(ev: MouseEvent): void {
    if (this.embedded) {
      // The view the subview goes back to, without the page's history
      const views = this.lovelace?.config.views ?? [];

      const curViewConfig =
        this._curView === "hass-unused-entities" || this._curView === undefined
          ? undefined
          : views[this._curView];

      fireEvent(this, "view-navigate", {
        path: curViewConfig?.back_path ?? "",
        back: true,
      });

      return;
    }

    handleBackClick(ev, this._backPath, () => this._goBack());
  }

  private get _configuredBackPath(): string | undefined {
    const views = this.lovelace?.config.views ?? [];
    const curViewConfig =
      typeof this._curView === "number" ? views[this._curView] : undefined;

    return sanitizeNavigationPath(curViewConfig?.back_path ?? this.backPath);
  }

  private get _backPath(): string | undefined {
    if (this._configuredBackPath) {
      return this._configuredBackPath;
    }

    const views = this.lovelace?.config.views ?? [];
    const curViewConfig =
      typeof this._curView === "number" ? views[this._curView] : undefined;

    return curViewConfig?.subview ? this.route!.prefix : undefined;
  }

  private _addDevice = async () => {
    await this._i18n.loadFragmentTranslation("config");
    showAddIntegrationDialog(this, { navigateToResult: true });
  };

  private _createAutomation = async () => {
    await this._i18n.loadFragmentTranslation("config");
    showNewAutomationDialog(this, { mode: "automation" });
  };

  private _createArea = async () => {
    await this._i18n.loadFragmentTranslation("config");
    showAreaRegistryDetailDialog(this, {
      createEntry: async (values) => {
        const area = await createAreaRegistryEntry(this._api, values);
        if (isStrategyDashboard(this.lovelace!.rawConfig)) {
          fireEvent(this, "config-refresh");
        }
        showToast(this, {
          message: this._i18n.localize(
            "ui.panel.lovelace.menu.create_area_success"
          ),
          action: {
            action: () => {
              navigate(`/config/areas/area/${area.area_id}`);
            },
            text: this._i18n.localize(
              "ui.panel.lovelace.menu.create_area_action"
            ),
          },
        });
      },
    });
  };

  private _addPerson = async () => {
    await this._i18n.loadFragmentTranslation("config");
    showPersonDetailDialog(this, {
      users: [],
      createEntry: async (values) => {
        await createPerson(this._api.callWS, values);
        showToast(this, {
          message: this._i18n.localize(
            "ui.panel.lovelace.menu.add_person_success"
          ),
          action: {
            action: () => {
              navigate(`/config/person`);
            },
            text: this._i18n.localize(
              "ui.panel.lovelace.menu.add_person_action"
            ),
          },
        });
      },
    });
  };

  private _handleRawEditor = () => {
    this.lovelace!.enableFullEditMode();
  };

  protected supportedShortcutsInInput(): SupportedShortcuts {
    return this.lovelace?.editMode ? { Y: this._handleRawEditor } : {};
  }

  private _handleManageDashboards = () => {
    navigate("/config/lovelace/dashboards");
  };

  private _handleManageResources = () => {
    navigate("/config/lovelace/resources");
  };

  private _handleUnusedEntities = () => {
    navigate(`${this.route?.prefix}/hass-unused-entities`);
  };

  private _showVoiceCommandDialog = () => {
    showVoiceCommandDialog(this, this._hassConfig.auth.external, {
      pipeline_id: "last_used",
    });
  };

  private _enableEditMode = async () => {
    if (this._yamlMode) {
      showAlertDialog(this, {
        text: this._i18n.localize("ui.panel.lovelace.editor.yaml_unsupported"),
      });
      return;
    }
    if (
      isStrategyDashboard(this.lovelace!.rawConfig) &&
      !isLegacyStrategyConfig(this.lovelace!.rawConfig.strategy)
    ) {
      const strategyClass = await getLovelaceStrategy(
        "dashboard",
        this.lovelace!.rawConfig.strategy.type
      ).catch((_err) => undefined);
      if (strategyClass?.noEditor) {
        showSaveDialog(this, {
          lovelace: this.lovelace!,
          mode: "storage",
          narrow: this.narrow!,
        });
        return;
      }

      const urlPath = this.route?.prefix.slice(1);
      await this._i18n.loadFragmentTranslation("config");
      const dashboards = await fetchDashboards(this._api.callWS);
      const dashboard = dashboards.find((d) => d.url_path === urlPath);

      showDashboardStrategyEditorDialog(this, {
        config: this.lovelace!.rawConfig,
        title: this.panel
          ? getPanelTitle(this._i18n.localize, this.panel)
          : undefined,
        saveConfig: this.lovelace!.saveConfig,
        takeControl: () => {
          showSaveDialog(this, {
            lovelace: this.lovelace!,
            mode: "storage",
            narrow: this.narrow!,
          });
        },
        deleteDashboard: async () => {
          const confirm = await showConfirmationDialog(this, {
            title: this._i18n.localize(
              "ui.panel.config.lovelace.dashboards.confirm_delete_title",
              { dashboard_title: dashboard!.title }
            ),
            text: this._i18n.localize(
              "ui.panel.config.lovelace.dashboards.confirm_delete_text"
            ),
            confirmText: this._i18n.localize("ui.common.delete"),
            destructive: true,
          });
          if (!confirm) {
            return false;
          }
          try {
            await deleteDashboard(this._api.callWS, dashboard!.id);
            return true;
          } catch (_err: any) {
            return false;
          }
        },
      });
      return;
    }
    this.lovelace!.setEditMode(true);
  };

  private _handleHelp = () => {
    window.open(
      documentationUrl(this._hassConfig, "/dashboards/"),
      "_blank",
      "noreferrer"
    );
  };

  private _editModeDisable(): void {
    this.lovelace!.setEditMode(false);
    this._undoRedoController.reset();
  }

  private async _editDashboard() {
    const urlPath = this.route?.prefix.slice(1);
    await this._i18n.loadFragmentTranslation("config");
    const dashboards = await fetchDashboards(this._api.callWS);
    const dashboard = dashboards.find((d) => d.url_path === urlPath);
    const lovelace = this.lovelace;
    const lovelaceConfig =
      lovelace && !isStrategyDashboard(lovelace.rawConfig)
        ? lovelace.rawConfig
        : undefined;

    showDashboardDetailDialog(this, {
      dashboard,
      urlPath,
      ...(lovelace && lovelaceConfig
        ? {
            lovelaceConfig,
            saveConfig: this._yamlMode ? undefined : lovelace.saveConfig,
            navigationSource: {
              fileMode: this._yamlMode,
              header: this._header!,
              panel: this.panel,
              getHass: () => this.hass,
              narrow: () => this.narrow,
              resourceMode: this._resourceMode,
              extraActions: this.extraActionItems,
              views: lovelace.config.views,
              selected: typeof this._curView === "number" ? this._curView : 0,
            },
          }
        : {}),
      updateDashboard: async (values) => {
        await updateDashboard(this._api.callWS, dashboard!.id, values);
      },
      removeDashboard: async () => {
        const confirm = await showConfirmationDialog(this, {
          title: this._i18n.localize(
            "ui.panel.config.lovelace.dashboards.confirm_delete_title",
            { dashboard_title: dashboard!.title }
          ),
          text: this._i18n.localize(
            "ui.panel.config.lovelace.dashboards.confirm_delete_text"
          ),
          confirmText: this._i18n.localize("ui.common.delete"),
          destructive: true,
        });
        if (!confirm) {
          return false;
        }
        try {
          await deleteDashboard(this._api.callWS, dashboard!.id);
          return true;
        } catch (_err: any) {
          return false;
        }
      },
    });
  }

  private _navigateToView(path: string | number, options?: NavigateOptions) {
    if (this.embedded) {
      fireEvent(this, "view-navigate", { path: String(path) });

      return;
    }

    const url = this._viewUrl(path);

    const currentUrl = `${location.pathname}${location.search}`;
    if (currentUrl !== url) {
      navigate(url, options);
    }
  }

  private _viewUrl(path: string | number): string {
    return this.lovelace!.editMode
      ? `${this.route!.prefix}/${path}?${addSearchParam({ edit: "1" })}`
      : `${this.route!.prefix}/${path}${location.search}`;
  }

  private _handleViewTabNewTabClick(ev: MouseEvent): void {
    if (
      this._editMode ||
      this.embedded ||
      this.navigationSample ||
      (ev.button !== 1 && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey)
    ) {
      return;
    }

    ev.preventDefault();
    ev.stopPropagation();

    const tab = ev.currentTarget as HTMLElement;
    const path = tab.dataset.path;
    if (path) {
      window.open(this._viewUrl(path), "_blank", "noreferrer");
    }
  }

  private _editView() {
    showEditViewDialog(this, {
      lovelace: this.lovelace!,
      viewIndex: this._curView as number,
      saveCallback: (viewIndex: number, viewConfig: LovelaceViewConfig) => {
        const path = viewConfig.path || viewIndex;
        this._navigateToView(path);
      },
    });
  }

  private _viewMoved(ev: HASSDomEvent<HASSDomEvents["item-moved"]>) {
    ev.stopPropagation();
    this._moveView(ev.detail.oldIndex, ev.detail.newIndex);
  }

  private _moveViewPrev(ev: Event) {
    ev.stopPropagation();
    const index = this._curView as number;
    this._moveView(index, index - 1);
  }

  private _moveViewNext(ev: Event) {
    ev.stopPropagation();
    const index = this._curView as number;
    this._moveView(index, index + 1);
  }

  private async _moveView(oldIndex: number, newIndex: number) {
    if (oldIndex === newIndex) {
      return;
    }
    const focused = this.shadowRoot!.activeElement;
    const focusedTab = focused?.closest("ha-tab-group-tab");
    const lovelace = this.lovelace!;
    const curView = this._curView;
    let newCurView = curView;
    if (typeof curView === "number") {
      newCurView = indexAfterMove(curView, oldIndex, newIndex);
      // Views without a path are addressed by their index in the URL
      if (newCurView !== curView && !this.config.views[curView].path) {
        this._navigateToView(newCurView, { replace: true });
      }
    }
    lovelace.saveConfig(moveView(lovelace.config, oldIndex, newIndex));
    this._selectView(newCurView);

    // Tabs are rendered by position, so focus has to follow the moved view.
    if (!focusedTab) {
      return;
    }
    const focusedIndex = indexAfterMove(
      Number(focusedTab.getAttribute("panel")),
      oldIndex,
      newIndex
    );
    await this.updateComplete;
    const tab = this.shadowRoot!.querySelector<HTMLElement>(
      `ha-tab-group-tab[panel="${focusedIndex}"]`
    );
    const moveClass = ["move-prev", "move-next"].find((cls) =>
      focused!.classList.contains(cls)
    );
    const button = moveClass
      ? tab?.querySelector<HTMLElement & { disabled: boolean }>(`.${moveClass}`)
      : undefined;
    (button && !button.disabled ? button : tab)?.focus();
  }

  private _addView() {
    showEditViewDialog(this, {
      lovelace: this.lovelace!,
      saveCallback: (viewIndex: number, viewConfig: LovelaceViewConfig) => {
        const path = viewConfig.path || viewIndex;
        this._navigateToView(path);
      },
    });
  }

  private _handleViewSelected(ev) {
    ev.preventDefault();
    const viewIndex = Number(ev.detail.name);
    if (viewIndex !== this._curView || this._feedback.inFlight) {
      this._feedback.expectRoute(viewIndex);
      if (this.navigationSample) {
        this._curView = viewIndex;
        this.navigationSample.select(viewIndex);
        this._feedback.mounted(viewIndex);
        return;
      }
      const path = this.config.views[viewIndex].path || viewIndex;
      this._navigateToView(path);
    }
  }

  private _cleanupViewCache(): void {
    // Keep only the currently displayed view to avoid UI flash.
    // All other cached views are cleared and will be recreated on next visit.
    const currentView =
      this._curView != null ? this._viewCache[this._curView] : undefined;
    this._viewCache = {};
    if (currentView && this._curView != null) {
      this._viewCache[this._curView] = currentView;
    }
  }

  private _selectView(viewIndex: HUIRoot["_curView"]): void {
    if (this._curView === viewIndex) {
      if (typeof viewIndex === "number") this._feedback.mounted(viewIndex);
      return;
    }

    // Save scroll position of current view
    if (this._curView != null && !this.embedded) {
      this._viewScrollPositions[this._curView] = window.scrollY;
    }

    viewIndex = viewIndex === undefined ? 0 : viewIndex;

    this._curView = viewIndex;

    // Recreate a new element to clear the applied themes.
    const root = this._viewRoot;

    if (root.lastChild) {
      root.removeChild(root.lastChild);
    }

    this._stopRememberingLayout();

    if (viewIndex === "hass-unused-entities") {
      const unusedEntities = document.createElement("hui-unused-entities");
      // Wait for promise to resolve so that the element has been upgraded.
      import("./editor/unused-entities/hui-unused-entities").then(() => {
        unusedEntities.lovelace = this.lovelace!;
        unusedEntities.narrow = this.narrow;
      });
      root.appendChild(unusedEntities);
      return;
    }

    let view: HUIView;
    const viewConfig = this.config.views[viewIndex];

    if (!viewConfig) {
      this.lovelace!.setEditMode(true);
      return;
    }

    if (this._viewCache[viewIndex]) {
      view = this._viewCache[viewIndex];
    } else {
      if (!this._childPanelReady) {
        this._childPanelReady = new ChildPanelReady(this);
        this.requestUpdate();
      }
      view = document.createElement("hui-view");
      view.index = viewIndex;
      this._viewCache[viewIndex] = view;
    }

    view.lovelace = this.lovelace!;
    view.hass = this.hass;
    view.narrow = this.narrow;

    root.appendChild(view);
    this._feedback.mounted(viewIndex);

    if (!this.embedded) {
      this._layoutObserver.observe(view);
    }
  }

  private _stopRememberingLayout() {
    this._layoutObserver.disconnect();
    this._layoutWatched.clear();
    clearTimeout(this._rememberLayoutTimeout);
    this._rememberLayoutTimeout = undefined;
  }

  /* Remember where the view's cards and badges are, as they are outside edit
     mode, under the view's path and, for the view a dashboard opens on, the
     dashboard's own */
  private _rememberLayout() {
    this._rememberLayoutTimeout = undefined;
    const container = this._viewRoot;
    const view = container?.lastChild;
    const urlPath = this.panel?.url_path;

    if (
      this.panel?.component_name !== "lovelace" ||
      !urlPath ||
      this._editMode ||
      this._curView === undefined ||
      this._curView === "hass-unused-entities" ||
      !(view instanceof HTMLElement)
    ) {
      return;
    }

    // A view as tall as the window keeps its size while what's inside moves,
    // such as a card arriving late or a badge hidden, so each card and badge
    // is watched too. Watching one again would report it again, and remember
    // the layout again, so only new ones are watched. Ones no longer in the
    // view, such as cards a saved view replaced, stop being watched, so the
    // observer doesn't keep them.
    const elements = new Set(viewBlockElements(view));

    this._layoutWatched.forEach((element) => {
      if (!elements.has(element)) {
        this._layoutWatched.delete(element);
        this._layoutObserver.unobserve(element);
      }
    });

    elements.forEach((element) => {
      if (!this._layoutWatched.has(element)) {
        this._layoutWatched.add(element);
        this._layoutObserver.observe(element);
      }
    });

    // The view is drawn inside the container's padding, below the toolbar
    const rect = container.getBoundingClientRect();
    const style = getComputedStyle(container);

    const blocks = readViewLayout(
      view,
      {
        x: rect.left + parseFloat(style.paddingLeft),
        y: rect.top + parseFloat(style.paddingTop),
      },
      window.innerHeight * 2
    );

    const keys = [`${urlPath}/${this.route?.path.split("/")[1] ?? ""}`];

    if (this._curView === this.config.views.findIndex(this._isVisible)) {
      keys.push(`${urlPath}/`);
    }

    // A view with nothing showing is remembered too, so it loads with the
    // spinner rather than cards it no longer shows
    rememberViewLayout(keys, rect.width, blocks);
  }

  private async _applyUndoRedo(item: UndoStackItem) {
    this._configChangedByUndo = true;
    try {
      await this.lovelace!.saveConfig(item.config);
    } catch (err: any) {
      this._configChangedByUndo = false;
      showToast(this, {
        id: LOVELACE_EDIT_TOAST_ID,
        message: this._i18n.localize(
          "ui.panel.lovelace.editor.undo_redo_failed_to_apply_changes",
          {
            error: err.message,
          }
        ),
        duration: 4000,
        dismissable: true,
      });
      return;
    }

    this._navigateToView(item.location);
  }

  private _undo() {
    this._undoRedoController.undo();
  }

  private _redo() {
    this._undoRedoController.redo();
  }

  private _handleSubItemSelect(
    ev: HaDropdownSelectEvent<SubActionItem["key"], SubActionItem>
  ) {
    const subItem = ev.detail.item.data;
    if (subItem?.action) {
      subItem.action();
    } else if (subItem?.overflowAction) {
      subItem.overflowAction();
    }
  }

  private _handleOverflowItemSelect(
    ev: HaDropdownSelectEvent<ActionItem["key"], ActionItem>
  ) {
    const item = ev.detail.item.data;
    if (item?.subItems) {
      const title = [this._i18n.localize(item.key), item.suffix].join(" ");
      showListItemsDialog(this, {
        title: title,
        items: item.subItems!.map((si) => ({
          iconPath: si.icon,
          label: this._i18n.localize(si.key),
          next: true,
          action: si.action,
        })),
      });
    } else if (item?.overflowAction) {
      item.overflowAction();
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host {
          user-select: none;
        }
        .header {
          background-color: var(--app-header-background-color);
          color: var(--app-header-text-color, white);
          position: fixed;
          top: 0;
          width: var(--ha-top-app-bar-width, 100%);
          backdrop-filter: var(--app-header-backdrop-filter, none);
          padding-top: var(--safe-area-inset-top);
          z-index: 4;
        }
        :host([scrolled]) .header {
          box-shadow: var(
            --bar-box-shadow,
            0px 2px 4px -1px rgba(0, 0, 0, 0.2),
            0px 4px 5px 0px rgba(0, 0, 0, 0.14),
            0px 1px 10px 0px rgba(0, 0, 0, 0.12)
          );
        }
        .header[data-previewing] {
          visibility: hidden;
        }
        .sample .header {
          position: relative;
          width: 100%;
        }
        .strip .toolbar {
          padding-inline: 0;
        }
        .strip .confirmation-area {
          position: absolute;
          inset: 0;
          width: 100%;
          z-index: 5;
        }
        .edit-mode .header {
          background-color: var(--app-header-edit-background-color, #455a64);
          color: var(--app-header-edit-text-color, white);
        }
        .toolbar {
          border-bottom: var(--app-header-border-bottom, none);
          height: var(--header-height);
          display: flex;
          align-items: center;
          font-size: var(--ha-font-size-xl);
          padding: 0px 12px;
          padding-right: calc(12px + var(--safe-area-inset-right, 0px));
          font-weight: var(--ha-font-weight-normal);
          box-sizing: border-box;
        }
        .edit-mode .toolbar {
          border-bottom: none;
        }
        .narrow .toolbar {
          padding: 0 calc(4px + var(--safe-area-inset-right, 0px)) 0
            calc(4px + var(--safe-area-inset-left, 0px));
        }
        .main-title {
          margin-inline-start: var(--ha-space-6);
          line-height: var(--ha-line-height-normal);
          flex-grow: 1;
          text-overflow: ellipsis;
          overflow: hidden;
          white-space: nowrap;
          min-width: 0;
        }
        .narrow .main-title {
          margin-inline-start: var(--ha-space-2);
        }
        .action-items {
          white-space: nowrap;
          display: flex;
          align-items: center;
        }
        .edit-mode .action-items ha-icon-button[disabled] {
          --ha-color-on-disabled-quiet: color-mix(
            in srgb,
            var(--app-header-edit-text-color, #fff) 50%,
            transparent
          );
        }
        ha-tab-group {
          --ha-tab-indicator-color: var(
            --app-header-selection-bar-color,
            var(--app-header-text-color, white)
          );
          --ha-tab-active-text-color: var(--app-header-text-color, white);
          --ha-tab-track-color: transparent;
          align-self: flex-end;
          flex-grow: 1;
          min-width: 0;
          height: 100%;
        }
        ha-tab-group::part(nav) {
          padding: 0;
        }
        ha-tab-group::part(scroll-button) {
          inset-block-end: var(--safe-track-width);
          background-color: var(--app-header-background-color);
          background: linear-gradient(
            90deg,
            var(--app-header-background-color),
            transparent
          );
          z-index: 1;
        }
        ha-tab-group::part(scroll-button-end) {
          background: linear-gradient(
            270deg,
            var(--app-header-background-color),
            transparent
          );
        }
        .edit-mode ha-tab-group::part(scroll-button) {
          background-color: var(--app-header-edit-background-color, #455a64);
          background: linear-gradient(
            90deg,
            var(--app-header-edit-background-color, #455a64),
            transparent
          );
        }
        .edit-mode ha-tab-group::part(scroll-button-end) {
          background: linear-gradient(
            270deg,
            var(--app-header-edit-background-color, #455a64),
            transparent
          );
        }
        .edit-mode div[main-title] {
          pointer-events: auto;
        }
        .tab-bar {
          display: flex;
          padding-right: var(--safe-area-inset-right, 0px);
        }
        .narrow .tab-bar {
          padding-left: var(--safe-area-inset-left, 0px);
        }
        .edit-mode ha-tab-group {
          flex-grow: 0;
          color: var(--app-header-edit-text-color, #fff);
          --ha-tab-active-text-color: var(--app-header-edit-text-color, #fff);
          --ha-tab-indicator-color: var(--app-header-edit-text-color, #fff);
        }
        ha-tab-group-tab {
          --ha-tab-group-tab-height: var(--header-height, 56px);
          height: var(--ha-tab-group-tab-height);
        }
        .tab-bar ha-tab-group-tab {
          --ha-tab-group-tab-height: var(--tab-bar-height, 56px);
        }
        ha-tab-group-tab[aria-selected="true"] .edit-icon {
          display: inline-flex;
        }

        ha-tab-group-tab::part(base) {
          padding-inline-start: var(--ha-tab-padding-start, var(--wa-space-l));
          padding-inline-end: var(--ha-tab-padding-end, var(--wa-space-l));
          padding-top: calc((var(--ha-tab-group-tab-height) - 20px) / 2);
        }
        ha-tab-group-tab.icon-only::part(base),
        ha-tab-group-tab.icon-and-title::part(base) {
          padding-top: calc((var(--ha-tab-group-tab-height) - 20px) / 2 - 2px);
          padding-bottom: calc(
            (var(--ha-tab-group-tab-height) - 20px) / 2 - 4px
          );
        }
        ha-tab-group-tab.icon-and-title ha-icon {
          margin-inline-end: var(--ha-space-2);
        }
        .edit-mode ha-tab-group-tab[aria-selected="true"]::part(base) {
          padding: 0;
          margin-top: calc((var(--tab-bar-height, 56px) - 48px) / 2);
        }
        .edit-icon {
          color: var(--accent-color);
          padding: 0 8px;
          vertical-align: middle;
          --mdc-theme-text-disabled-on-light: var(--disabled-text-color);
          direction: var(--direction);
        }
        .edit-icon:last-child {
          padding-left: 0;
        }
        .edit-icon.view {
          display: none;
        }
        /* Only shown while focused, for keyboard and screen reader users */
        .edit-icon.move:not(:focus-within) {
          position: absolute;
          overflow: hidden;
          clip: rect(0 0 0 0);
          height: 1px;
          width: 1px;
          margin: -1px;
          padding: 0;
          border: 0;
        }
        .edit-icon.handle {
          padding: var(--ha-space-3);
          cursor: move; /* fallback if grab cursor is unsupported */
          cursor: grab;
          /* Drag the tab instead of scrolling the tab bar */
          touch-action: none;
        }
        #add-view {
          white-space: nowrap;
          display: flex;
          align-items: center;
        }
        #add-view ha-svg-icon {
          background-color: var(--accent-color);
          border-radius: var(--ha-border-radius-sm);
        }
        a {
          color: var(--text-primary-color, white);
        }
        hui-view-container {
          position: relative;
          display: flex;
          min-height: 100vh;
          box-sizing: border-box;
          --view-container-inset-left: 0px;
          --view-container-inset-right: var(--safe-area-inset-right);
          --view-container-inset-bottom: var(--safe-area-inset-bottom);
          padding-top: calc(
            var(--header-height) + var(--safe-area-inset-top) +
              var(--view-container-padding-top, 0px)
          );
          padding-right: var(--view-container-inset-right);
          padding-bottom: calc(
            var(--view-container-inset-bottom) +
              var(--view-container-padding-bottom, 0px)
          );
        }
        /* At least as high as the element it is embedded in, rather than the
           window, so that panel views fill it */
        :host([embedded]),
        .embedded {
          display: block;
          height: 100%;
        }
        /* The view background sits below the view, above the opaque
           background of the element it is embedded in */
        :host([embedded]) hui-view-container {
          min-height: 100%;
          isolation: isolate;
        }
        .narrow hui-view-container {
          --view-container-inset-left: var(--safe-area-inset-left);
          padding-left: var(--view-container-inset-left);
        }
        hui-view-container > * {
          display: flex;
          flex-direction: column;
          flex: 1 1 100%;
          max-width: 100%;
        }
        /**
         * In edit mode we have the tab bar on a new line *
         */
        hui-view-container.has-tab-bar {
          padding-top: calc(
            var(--header-height, 56px) +
              calc(var(--tab-bar-height, 56px) - 2px) +
              var(--safe-area-inset-top, 0px)
          );
        }
        .hide-tab {
          display: none;
        }
        .exit-edit-mode {
          --mdc-theme-primary: var(--app-header-edit-text-color, #fff);
          --mdc-button-outline-color: var(--app-header-edit-text-color, #fff);
        }
        .child-view-icon {
          opacity: 0.5;
        }
      `,
      navigationStyles,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-root": HUIRoot;
  }

  interface HASSDomEvents {
    // A view to show, fired instead of navigating when embedded. `back` is
    // set for the back button of a subview.
    "view-navigate": { path: string; back?: boolean };
  }

  interface HTMLElementEventMap {
    "view-navigate": HASSDomEvent<HASSDomEvents["view-navigate"]>;
  }
}
