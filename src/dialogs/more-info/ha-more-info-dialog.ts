import "@home-assistant/webawesome/dist/components/divider/divider";
import {
  mdiBackupRestore,
  mdiChartBoxOutline,
  mdiClose,
  mdiCodeBraces,
  mdiCogOutline,
  mdiContentDuplicate,
  mdiDevices,
  mdiDirections,
  mdiDotsVertical,
  mdiDownload,
  mdiInformationOutline,
  mdiLinkVariant,
  mdiPencil,
  mdiPencilOff,
  mdiPencilOutline,
  mdiPlusBoxMultipleOutline,
  mdiTransitConnectionVariant,
} from "@mdi/js";
import type {
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { cache } from "lit/directives/cache";
import { classMap } from "lit/directives/class-map";
import { keyed } from "lit/directives/keyed";
import { styleMap } from "lit/directives/style-map";
import { dynamicElement } from "../../common/dom/dynamic-element-directive";
import type { HASSDomEvent } from "../../common/dom/fire_event";
import { fireEvent } from "../../common/dom/fire_event";
import { mainWindow } from "../../common/dom/get_main_window";
import { stopPropagation } from "../../common/dom/stop_propagation";
import { consume } from "../../common/decorators/consume";
import { transform } from "../../common/decorators/transform";
import { computeDomain } from "../../common/entity/compute_domain";
import {
  computeEntityEntryNameParts,
  computeEntityNameParts,
  type EntityNameType,
} from "../../common/entity/compute_entity_name_display";
import { getEntityLocation } from "../../common/entity/get_entity_location";
import { navigationUrl } from "../../common/map/navigation-url";
import {
  getHistoryState,
  navigate,
  replaceCurrentUrl,
  updateHistoryState,
} from "../../common/navigate";
import {
  createMoreInfoUrl,
  decodeMoreInfoUrl,
} from "../../common/url/more-info-query-params";
import type { LocalizeKeys } from "../../common/translations/localize";
import { computeRTL } from "../../common/util/compute_rtl";
import { withViewTransition } from "../../common/util/view-transition";
import "../../components/ha-adaptive-dialog";
import "../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../components/ha-dropdown";
import "../../components/ha-dropdown-item";
import "../../components/ha-icon-button";
import "../../components/ha-icon-button-prev";
import "./ha-more-info-related";
import { downloadCameraSnapshot } from "../../data/camera";
import {
  apiContext,
  configContext,
  connectionContext,
  internationalizationContext,
  registriesContext,
  statesContext,
} from "../../data/context";
import type {
  EntityRegistryEntry,
  ExtEntityRegistryEntry,
} from "../../data/entity/entity_registry";
import {
  getExtendedEntityRegistryEntry,
  updateEntityRegistryEntry,
} from "../../data/entity/entity_registry";
import { UNAVAILABLE } from "../../data/entity/entity";
import { DirtyStateProviderMixin } from "../../mixins/dirty-state-provider-mixin";
import type { EntitySettingsState } from "../../panels/config/entities/entity-registry-settings-editor";
import type { Helper } from "../../panels/config/helpers/const";
import { ScrollableFadeMixin } from "../../mixins/scrollable-fade-mixin";
import {
  haStyleDialog,
  haStyleDialogFixedTop,
  haStyleScrollbar,
} from "../../resources/styles";
import "../../state-summary/state-card-content";
import type {
  HomeAssistant,
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantConnection,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
} from "../../types";
import { showToast } from "../../util/toast";
import { showConfirmationDialog } from "../generic/show-dialog-box";
import {
  computeShowHistoryComponent,
  computeShowLogBookComponent,
  computeShowUnavailableInfo,
  DOMAINS_WITH_MORE_INFO,
  EDITABLE_DOMAINS_WITH_ID,
  EDITABLE_DOMAINS_WITH_UNIQUE_ID,
  type MoreInfoView,
} from "./const";
import "./controls/more-info-default";
import type { FavoritesDialogContext } from "./favorites";
import { getFavoritesDialogHandler } from "./favorites";
import "./ha-more-info-add-to";
import "./ha-more-info-details";
import "./ha-more-info-history-and-logbook";
import "./ha-more-info-info";
import type { MoreInfoInfo } from "./ha-more-info-info";
import "./ha-more-info-settings";
import "./more-info-content";

export interface MoreInfoDialogParams {
  entityId: string | null;
  view?: MoreInfoView;
  /** @deprecated Use `view` instead */
  tab?: MoreInfoView;
  large?: boolean;
  data?: Record<string, any>;
  fromUrl?: boolean;
  returnUrl?: string;
  parentElement?: LitElement;
}

interface ChildView {
  viewTag: string;
  viewTitle?: string;
  viewImport?: () => Promise<unknown>;
  viewParams?: any;
  viewHeaderTag?: string;
  viewHeaderImport?: () => Promise<unknown>;
}

declare global {
  interface HASSDomEvents {
    "show-child-view": ChildView;
    "toggle-edit-mode": boolean;
    "close-child-view": undefined;
  }
}

const DEFAULT_VIEW: MoreInfoView = "info";

const BREADCRUMB_NAME: EntityNameType[] = [
  "area",
  "parent_device",
  "device",
  "entity",
];

@customElement("ha-more-info-dialog")
export class MoreInfoDialog extends DirtyStateProviderMixin<
  EntitySettingsState | Helper | Record<string, string[]> | null,
  "entity-registry" | "helper" | "vacuum-segment-mapping"
>()(ScrollableFadeMixin(LitElement)) {
  private _hass?: HomeAssistant;

  // Forwarded to the info view for custom_ui_more_info and the members section
  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  public set hass(hass: HomeAssistant | undefined) {
    this._hass = hass;
    if (this._info) {
      this._info.hass = hass;
    }
  }

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig?: HomeAssistantConfig;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries?: HomeAssistantRegistries;

  private _states?: HassEntityStates;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, boolean | undefined>({
    transformer: (value) => value?.connected,
  })
  private _connected?: boolean;

  @property({ type: Boolean, reflect: true }) public large = false;

  // The dialog grows with the camera's or image's picture, as high as there
  // is room for
  @state() private _mediaAspectRatio?: number;

  // An image is not shown larger than it is
  @state() private _mediaNaturalWidth?: number;

  // Height of the controls the camera's info shows below the picture
  @state() private _cameraControlsHeight?: string;

  @state() private _open = false;

  @state() private _parentEntityIds: string[] = [];

  @query(".content") private _contentElement?: HTMLDivElement;

  @query("ha-adaptive-dialog") private _dialogElement?: HTMLElement;

  @query("ha-more-info-info") private _info?: MoreInfoInfo;

  @state() private _entityId?: string | null;

  @state() private _hasLocation = false;

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates, HassEntityState | undefined>({
    transformer: function (this: MoreInfoDialog, states) {
      this._states = states;
      const stateObj = this._entityId ? states?.[this._entityId] : undefined;
      this._hasLocation =
        !!stateObj && !!getEntityLocation(stateObj, states ?? {});
      return stateObj;
    },
    watch: ["_entityId"],
  })
  private _stateObj?: HassEntityState;

  @state() private _data?: Record<string, any>;

  private _returnUrl?: string;

  @state() private _currView: MoreInfoView = DEFAULT_VIEW;

  @state() private _initialView: MoreInfoView = DEFAULT_VIEW;

  @state() private _childViewStack: ChildView[] = [];

  private get _childView(): ChildView | undefined {
    return this._childViewStack[this._childViewStack.length - 1];
  }

  @state() private _entry?: ExtEntityRegistryEntry | null;

  private _entryLoadFailed = false;

  @state() private _infoEditMode = false;

  @state() private _detailsYamlMode = false;

  @state() private _isEscapeEnabled = true;

  protected scrollFadeThreshold = 24;

  protected get scrollableElement(): HTMLElement | null {
    return this._contentElement || null;
  }

  public showDialog(params: MoreInfoDialogParams) {
    this._entityId = params.entityId;
    if (!this._entityId) {
      this.closeDialog();
      return;
    }

    const view = params.view || params.tab || DEFAULT_VIEW;

    this._data = params.data;
    this._returnUrl = params.returnUrl;
    this._currView = view;
    this._initialView = view;
    this._childViewStack = [];
    this._infoEditMode = false;
    this._detailsYamlMode = false;

    this.large = params.large ?? false;
    this._open = true;
  }

  private async _loadEntityRegistryEntry() {
    const entityId = this._entityId;
    if (!entityId) {
      return;
    }
    // Don't show the previous entity's entry while the new one loads.
    if (this._entry?.entity_id !== entityId) {
      this._entry = undefined;
    }
    let entry: ExtEntityRegistryEntry | null | undefined;
    let failed = false;
    try {
      entry = await getExtendedEntityRegistryEntry(this._api.callWS, entityId);
    } catch (err: any) {
      // Other errors, like a lost connection, don't tell whether it's
      // registered, so it loads again on reconnect
      failed = err?.code !== "not_found";
      entry = failed ? undefined : null;
    }
    // Ignore a late response for an entity that is no longer shown.
    if (this._entityId === entityId) {
      this._entry = entry;
      this._entryLoadFailed = failed;
    }
  }

  public closeDialog() {
    const dialog = this._dialogElement?.shadowRoot?.querySelector("ha-dialog");
    if (dialog) {
      fireEvent(dialog as HTMLElement, "dialog-set-fullscreen", false);
    }
    this._open = false;
  }

  private _dialogClosed() {
    // Restore the pre-dialog URL only while the URL still carries this
    // dialog's deep-link params: navigate() waits for the close only up to
    // DIALOG_WAIT_TIMEOUT and may have committed a new URL already.
    if (
      this._returnUrl &&
      decodeMoreInfoUrl(mainWindow.location.search).entityId === this._entityId
    ) {
      replaceCurrentUrl(this._returnUrl);
    }
    this._entityId = undefined;
    this._parentEntityIds = [];
    this._entry = undefined;
    this._entryLoadFailed = false;
    this._infoEditMode = false;
    this._detailsYamlMode = false;
    this._initialView = DEFAULT_VIEW;
    this._currView = DEFAULT_VIEW;
    this._childViewStack = [];
    this._returnUrl = undefined;
    this._isEscapeEnabled = true;
    window.removeEventListener("dialog-closed", this._enableEscapeKeyClose);
    window.removeEventListener("show-dialog", this._disableEscapeKeyClose);
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  private _shouldShowEditIcon(
    domain: string,
    stateObj: HassEntityState | undefined
  ): boolean {
    if (__DEMO__ || !stateObj) {
      return false;
    }
    if (EDITABLE_DOMAINS_WITH_ID.includes(domain) && stateObj.attributes.id) {
      return true;
    }
    if (EDITABLE_DOMAINS_WITH_UNIQUE_ID.includes(domain)) {
      return true;
    }
    if (domain === "person" && stateObj.attributes.editable !== "false") {
      return true;
    }

    return false;
  }

  private _shouldShowHistory(domain: string): boolean {
    const config = this._hassConfig?.config;
    return (
      !!config &&
      (DOMAINS_WITH_MORE_INFO.includes(domain) ||
        computeShowUnavailableInfo(this._stateObj)) &&
      (computeShowHistoryComponent(config, this._entityId!) ||
        computeShowLogBookComponent(config, this._stateObj))
    );
  }

  private _shouldShowAddEntityTo(): boolean {
    return (
      !!this._hassConfig?.user?.is_admin ||
      !!this._hassConfig?.auth.external?.config.hasEntityAddTo
    );
  }

  private _getDeviceId(): string | null {
    const entity = this._registries?.entities[this._entityId!] as
      EntityRegistryEntry | undefined;
    return entity?.device_id ?? null;
  }

  private _setView(view: MoreInfoView) {
    updateHistoryState({
      dialogParams: {
        ...getHistoryState()?.dialogParams,
        view,
      },
    });
    this._currView = view;
    this._syncUrl();
  }

  private _syncUrl() {
    if (!this._returnUrl || !this._entityId) {
      return;
    }
    replaceCurrentUrl(
      createMoreInfoUrl(this._returnUrl, {
        entityId: this._entityId,
        view: this._currView,
      })
    );
  }

  private _goBack() {
    if (this._childView) {
      const dialog =
        this._dialogElement?.shadowRoot?.querySelector("ha-dialog");
      if (dialog) {
        fireEvent(dialog as HTMLElement, "dialog-set-fullscreen", false);
      }
      this._childViewStack = this._childViewStack.slice(0, -1);
      this._detailsYamlMode = false;
      return;
    }
    if (
      this._initialView !== DEFAULT_VIEW &&
      this._currView === this._initialView
    ) {
      this._resetInitialView();
      return;
    }
    if (this._initialView !== this._currView) {
      this._setView(this._initialView);
      return;
    }
    if (this._parentEntityIds.length > 0) {
      this._entityId = this._parentEntityIds.pop();
      this._currView = DEFAULT_VIEW;
      this._syncUrl();
    }
  }

  private _resetInitialView() {
    this._initialView = DEFAULT_VIEW;
    this._setView(DEFAULT_VIEW);
  }

  private _goToHistory() {
    this._setView("history");
  }

  private _goToSettings(): void {
    this._setView("settings");
  }

  private _computeViewTitle(): string | undefined {
    switch (this._currView) {
      case "details":
        return this._i18n.localize("ui.dialogs.more_info_control.details");
      case "related":
        return this._i18n.localize("ui.dialogs.more_info_control.related");
      case "add_to":
        return this._i18n.localize("ui.dialogs.more_info_control.add_to.item");
      case "settings":
        return (
          this._childView?.viewTitle ||
          this._i18n.localize("ui.dialogs.more_info_control.settings")
        );
      default:
        return this._childView?.viewTitle;
    }
  }

  private _showChildView(ev: CustomEvent): void {
    this._pushChildView(ev.detail as ChildView);
  }

  private _pushChildView(view: ChildView): void {
    if (view.viewImport) {
      view.viewImport();
    }
    if (view.viewHeaderImport) {
      view.viewHeaderImport();
    }
    this._childViewStack = [...this._childViewStack, view];
  }

  private _goToDevice(): void {
    const deviceId = this._getDeviceId();
    if (!deviceId) return;
    navigate(`/config/devices/device/${deviceId}`);
    this.closeDialog();
  }

  private _goToEdit() {
    const stateObj = this._stateObj;
    if (!stateObj) {
      return;
    }
    const domain = computeDomain(this._entityId!);
    let idToPassThroughUrl = stateObj.entity_id;
    if (EDITABLE_DOMAINS_WITH_ID.includes(domain) || domain === "person") {
      idToPassThroughUrl = stateObj.attributes.id;
    }
    if (EDITABLE_DOMAINS_WITH_UNIQUE_ID.includes(domain)) {
      if (!this._entry) {
        return;
      }
      idToPassThroughUrl = this._entry.unique_id;
    }

    navigate(`/config/${domain}/edit/${idToPassThroughUrl}`);
    this.closeDialog();
  }

  private _toggleInfoEditMode() {
    withViewTransition(() => {
      this._infoEditMode = !this._infoEditMode;
    });
  }

  private _toggleDetailsYamlMode() {
    const dialog = this._dialogElement?.shadowRoot?.querySelector("ha-dialog");
    if (dialog) {
      fireEvent(dialog as HTMLElement, "dialog-set-fullscreen", false);
    }
    this._detailsYamlMode = !this._detailsYamlMode;
  }

  private _handleToggleInfoEditModeEvent(ev) {
    withViewTransition(() => {
      this._infoEditMode = ev.detail;
    });
  }

  private _goToRelated(): void {
    this._setView("related");
  }

  private _getFavoritesContext(): FavoritesDialogContext | undefined {
    const stateObj = this._stateObj;

    if (!this._entry || !stateObj || !this._states || !this._registries) {
      return undefined;
    }

    return {
      host: this,
      callWS: this._api.callWS,
      localize: this._i18n.localize,
      states: this._states,
      entities: this._registries.entities,
      entry: this._entry,
      stateObj,
    };
  }

  private _handleMenuAction(ev: HaDropdownSelectEvent) {
    const action = ev.detail?.item?.value;
    switch (action) {
      case "device":
        this._goToDevice();
        break;
      case "edit":
        this._goToEdit();
        break;
      case "toggle_edit":
        this._toggleInfoEditMode();
        break;
      case "reset_favorites":
        this._resetFavorites();
        break;
      case "copy_favorites":
        this._copyFavorites();
        break;
      case "related":
        this._goToRelated();
        break;
      case "add_to":
        this._setView("add_to");
        break;
      case "info":
        this._resetInitialView();
        break;
      case "details":
        this._setView("details");
        break;
      case "download_snapshot":
        this._downloadSnapshot();
        break;
      case "directions":
        this._openDirections();
        break;
      default:
        break;
    }
  }

  private _openDirections() {
    const stateObj = this._stateObj;
    const location =
      stateObj && getEntityLocation(stateObj, this._states ?? {});
    if (!location) {
      return;
    }
    window.open(
      navigationUrl(location.latitude, location.longitude),
      "_blank",
      "noreferrer"
    );
  }

  private async _resetFavorites() {
    const favoritesContext = this._getFavoritesContext();

    if (!favoritesContext) {
      return;
    }

    const favoritesHandler = getFavoritesDialogHandler(
      favoritesContext.stateObj
    );

    if (!favoritesHandler?.getResetOptions) {
      return;
    }

    const labels = favoritesHandler.getLabels(this._i18n.localize);

    if (
      !(await showConfirmationDialog(this, {
        title: labels.reset,
        text: labels.resetText,
        dismissText: this._i18n.localize("ui.common.cancel"),
        confirmText: this._i18n.localize("ui.common.reset"),
        destructive: true,
      }))
    ) {
      return;
    }

    const result = await updateEntityRegistryEntry(
      this._api.callWS,
      favoritesContext.entry.entity_id,
      {
        options_domain: favoritesHandler.domain,
        options: favoritesHandler.getResetOptions(favoritesContext.stateObj),
      }
    );
    // The dialog may have switched entity during the confirmation or request.
    if (result.entity_entry.entity_id === this._entityId) {
      this._entry = result.entity_entry;
    }
  }

  private async _copyFavorites() {
    const favoritesContext = this._getFavoritesContext();

    if (!favoritesContext) {
      return;
    }

    const favoritesHandler = getFavoritesDialogHandler(
      favoritesContext.stateObj
    );

    if (!favoritesHandler) {
      return;
    }

    await favoritesHandler.copy(favoritesContext);
  }

  private _goToAddEntityTo() {
    this._setView("add_to");
  }

  private async _downloadSnapshot() {
    try {
      await downloadCameraSnapshot(this._api, this._entityId!);
    } catch (_err) {
      showToast(this, {
        message: this._i18n.localize(
          "ui.dialogs.more_info_control.camera.failed_to_download"
        ),
      });
    }
  }

  private _breadcrumbClick(ev: Event) {
    ev.stopPropagation();
    this._setView("related");
  }

  protected render() {
    if (!this._entityId) {
      return nothing;
    }
    const entityId = this._entityId;
    const stateObj = this._stateObj;
    const registries = this._registries;

    const domain = computeDomain(entityId);

    const isAdmin = !!this._hassConfig?.user?.is_admin;

    const deviceId = this._getDeviceId();
    const deviceType =
      (deviceId && registries?.devices[deviceId]?.entry_type) || "device";

    const isDefaultView = this._currView === DEFAULT_VIEW && !this._childView;
    const showCloseIcon =
      isDefaultView && this._parentEntityIds.length === 0 && !this._childView;

    const nameParts = !registries
      ? undefined
      : stateObj
        ? computeEntityNameParts(stateObj, registries)
        : this._entry
          ? computeEntityEntryNameParts(this._entry, registries)
          : undefined;
    const breadcrumb = (
      nameParts ? BREADCRUMB_NAME.map((type) => nameParts[type]) : [entityId]
    ).filter((v): v is string => Boolean(v));
    const addToMenuItem = this._i18n.localize(
      "ui.dialogs.more_info_control.add_to.item"
    );
    const downloadSnapshotMenuItem =
      domain === "camera"
        ? html`
            <ha-dropdown-item
              value="download_snapshot"
              .disabled=${stateObj?.state === UNAVAILABLE}
            >
              <ha-svg-icon slot="icon" .path=${mdiDownload}></ha-svg-icon>
              ${this._i18n.localize(
                "ui.dialogs.more_info_control.camera.download_snapshot"
              )}
            </ha-dropdown-item>
          `
        : nothing;
    const directionsMenuItem = this._hasLocation
      ? html`
          <ha-dropdown-item value="directions">
            <ha-svg-icon slot="icon" .path=${mdiDirections}></ha-svg-icon>
            ${this._i18n.localize("ui.dialogs.more_info_control.directions")}
          </ha-dropdown-item>
        `
      : nothing;
    const viewTitle = this._computeViewTitle();
    const defaultTitle = breadcrumb[breadcrumb.length - 1] || entityId;
    if (!viewTitle) {
      breadcrumb.pop();
    }
    const title = viewTitle || defaultTitle;

    const favoritesContext = this._getFavoritesContext();

    const favoritesHandler = favoritesContext
      ? getFavoritesDialogHandler(favoritesContext.stateObj)
      : undefined;

    const favoritesLabels = favoritesHandler?.getLabels(this._i18n.localize);

    const supportsFavorites = Boolean(favoritesHandler && favoritesContext);

    const resetFavoritesDisabled =
      favoritesContext && favoritesHandler
        ? !favoritesHandler.hasCustomFavorites(favoritesContext.entry)
        : false;

    const copyFavoritesDisabled =
      favoritesContext && favoritesHandler?.canCopy
        ? !favoritesHandler.canCopy(favoritesContext.entry)
        : false;

    const isRTL = computeRTL(
      this._i18n.language,
      this._i18n.translationMetadata.translations
    );

    const childViewContent = this._childView
      ? html`
          <div class="child-view">
            ${dynamicElement(this._childView.viewTag, {
              entry: this._entry,
              params: this._childView.viewParams,
            })}
          </div>
        `
      : nothing;

    // Also when it was opened from a smaller entity's related view
    const mediaAspectRatio =
      (domain === "camera" || domain === "image") && isDefaultView
        ? this._mediaAspectRatio
        : undefined;
    // As wide as the picture is when it's as high as there is room for
    const fullHeightWidth = `var(--more-info-media-max-height) * ${mediaAspectRatio}`;
    const mediaPictureWidth = this._mediaNaturalWidth
      ? `min(${fullHeightWidth}, ${this._mediaNaturalWidth}px)`
      : fullHeightWidth;

    return html`
      <ha-adaptive-dialog
        .open=${this._open}
        .width=${this.large || mediaAspectRatio ? "large" : "medium"}
        class=${classMap({
          camera: domain === "camera",
          image: domain === "image",
        })}
        style=${styleMap({
          "--more-info-camera-controls-height": this._cameraControlsHeight,
          "--ha-dialog-width-lg": mediaAspectRatio
            ? `clamp(var(--ha-dialog-width-md, 580px), calc(${mediaPictureWidth} + var(--more-info-media-inline-padding, 0px)), 1920px)`
            : undefined,
        })}
        @media-size-changed=${this._mediaSizeChanged}
        @camera-controls-height-changed=${this._cameraControlsHeightChanged}
        .accessibleLabel=${title}
        @closed=${this._dialogClosed}
        @opened=${this._handleOpened}
        @show-child-view=${this._showChildView}
        .preventScrimClose=${
          ((this._currView === "settings" || this._childView) &&
            this.isDirtyState) ||
          !this._isEscapeEnabled
        }
        flexcontent
        ?edge-to-edge=${domain === "camera" && isDefaultView}
      >
        ${
          showCloseIcon
            ? html`
                <ha-icon-button
                  slot="headerNavigationIcon"
                  @click=${this.closeDialog}
                  .label=${this._i18n.localize("ui.common.close")}
                  .path=${mdiClose}
                ></ha-icon-button>
              `
            : html`
                <ha-icon-button-prev
                  slot="headerNavigationIcon"
                  @click=${this._goBack}
                  .label=${this._i18n.localize(
                    "ui.dialogs.more_info_control.back_to_info"
                  )}
                ></ha-icon-button-prev>
              `
        }
        <span slot="headerTitle" class="title">
          ${
            breadcrumb.length > 0
              ? !__DEMO__ && isAdmin
                ? html`
                    <button class="breadcrumb" @click=${this._breadcrumbClick}>
                      ${breadcrumb.join(isRTL ? " ◂ " : " ▸ ")}
                    </button>
                  `
                : html`
                    <p class="breadcrumb">
                      ${breadcrumb.join(isRTL ? " ◂ " : " ▸ ")}
                    </p>
                  `
              : nothing
          }
          <p class="main">${title}</p>
        </span>
        ${
          isDefaultView
            ? html`
                ${
                  this._shouldShowHistory(domain)
                    ? html`
                        <ha-icon-button
                          slot="headerActionItems"
                          .label=${this._i18n.localize(
                            "ui.dialogs.more_info_control.history"
                          )}
                          .path=${mdiChartBoxOutline}
                          @click=${this._goToHistory}
                        ></ha-icon-button>
                      `
                    : nothing
                }
                ${
                  !__DEMO__ && isAdmin
                    ? html`
                        <ha-icon-button
                          slot="headerActionItems"
                          .label=${this._i18n.localize(
                            "ui.dialogs.more_info_control.settings"
                          )}
                          .path=${mdiCogOutline}
                          @click=${this._goToSettings}
                        ></ha-icon-button>
                        <ha-dropdown
                          slot="headerActionItems"
                          @closed=${stopPropagation}
                          @wa-select=${this._handleMenuAction}
                          placement="bottom-end"
                        >
                          <ha-icon-button
                            slot="trigger"
                            .label=${this._i18n.localize("ui.common.menu")}
                            .path=${mdiDotsVertical}
                          ></ha-icon-button>

                          ${
                            domain === "camera" || this._hasLocation
                              ? html`
                                  ${downloadSnapshotMenuItem}
                                  ${directionsMenuItem}
                                  <wa-divider></wa-divider>
                                `
                              : nothing
                          }
                          ${
                            this._shouldShowAddEntityTo()
                              ? html`
                                  <ha-dropdown-item value="add_to">
                                    <ha-svg-icon
                                      slot="icon"
                                      .path=${mdiPlusBoxMultipleOutline}
                                    ></ha-svg-icon>
                                    ${addToMenuItem}
                                  </ha-dropdown-item>

                                  <wa-divider></wa-divider>
                                `
                              : nothing
                          }
                          ${
                            supportsFavorites
                              ? html`
                                  <ha-dropdown-item value="toggle_edit">
                                    <ha-svg-icon
                                      slot="icon"
                                      .path=${
                                        this._infoEditMode
                                          ? mdiPencilOff
                                          : mdiPencil
                                      }
                                    ></ha-svg-icon>
                                    ${
                                      this._infoEditMode
                                        ? this._i18n.localize(
                                            "ui.dialogs.more_info_control.exit_edit_mode"
                                          )
                                        : favoritesLabels?.editMode
                                    }
                                  </ha-dropdown-item>
                                  ${
                                    favoritesHandler?.getResetOptions
                                      ? html`
                                          <ha-dropdown-item
                                            value="reset_favorites"
                                            .disabled=${resetFavoritesDisabled}
                                          >
                                            <ha-svg-icon
                                              slot="icon"
                                              .path=${mdiBackupRestore}
                                            ></ha-svg-icon>
                                            ${favoritesLabels?.reset}
                                          </ha-dropdown-item>
                                        `
                                      : nothing
                                  }
                                  <ha-dropdown-item
                                    value="copy_favorites"
                                    .disabled=${copyFavoritesDisabled}
                                  >
                                    <ha-svg-icon
                                      slot="icon"
                                      .path=${mdiContentDuplicate}
                                    ></ha-svg-icon>
                                    ${favoritesLabels?.copy}
                                  </ha-dropdown-item>
                                  <wa-divider></wa-divider>
                                `
                              : nothing
                          }
                          ${
                            deviceId
                              ? html`
                                  <ha-dropdown-item value="device">
                                    <ha-svg-icon
                                      slot="icon"
                                      .path=${
                                        deviceType === "service"
                                          ? mdiTransitConnectionVariant
                                          : mdiDevices
                                      }
                                    ></ha-svg-icon>
                                    ${this._i18n.localize(
                                      `ui.dialogs.more_info_control.${deviceType}_info`
                                    )}
                                  </ha-dropdown-item>
                                `
                              : nothing
                          }
                          ${
                            this._shouldShowEditIcon(domain, stateObj)
                              ? html`
                                  <ha-dropdown-item value="edit">
                                    <ha-svg-icon
                                      slot="icon"
                                      .path=${mdiPencilOutline}
                                    ></ha-svg-icon>
                                    ${
                                      this._i18n.localize(
                                        `ui.dialogs.more_info_control.edit_domain.${domain}` as LocalizeKeys
                                      ) ||
                                      this._i18n.localize(
                                        "ui.dialogs.more_info_control.edit"
                                      )
                                    }
                                  </ha-dropdown-item>
                                `
                              : nothing
                          }
                          <ha-dropdown-item value="related">
                            <ha-svg-icon
                              slot="icon"
                              .path=${mdiLinkVariant}
                            ></ha-svg-icon>
                            ${this._i18n.localize(
                              "ui.dialogs.more_info_control.related"
                            )}
                          </ha-dropdown-item>
                          <ha-dropdown-item value="details">
                            <ha-svg-icon
                              slot="icon"
                              .path=${mdiInformationOutline}
                            ></ha-svg-icon>
                            ${this._i18n.localize(
                              "ui.dialogs.more_info_control.details"
                            )}
                          </ha-dropdown-item>
                        </ha-dropdown>
                      `
                    : html`
                        ${
                          !__DEMO__ && this._shouldShowAddEntityTo()
                            ? html`
                                <ha-icon-button
                                  slot="headerActionItems"
                                  .label=${addToMenuItem}
                                  .path=${mdiPlusBoxMultipleOutline}
                                  @click=${this._goToAddEntityTo}
                                ></ha-icon-button>
                              `
                            : nothing
                        }
                        ${
                          domain === "camera" || this._hasLocation
                            ? html`
                                <ha-dropdown
                                  slot="headerActionItems"
                                  @closed=${stopPropagation}
                                  @wa-select=${this._handleMenuAction}
                                  placement="bottom-end"
                                >
                                  <ha-icon-button
                                    slot="trigger"
                                    .label=${this._i18n.localize(
                                      "ui.common.menu"
                                    )}
                                    .path=${mdiDotsVertical}
                                  ></ha-icon-button>
                                  ${downloadSnapshotMenuItem}
                                  ${directionsMenuItem}
                                </ha-dropdown>
                              `
                            : nothing
                        }
                      `
                }
              `
            : this._currView === "details"
              ? html`
                  <ha-icon-button
                    slot="headerActionItems"
                    .label=${this._i18n.localize(
                      "ui.dialogs.more_info_control.toggle_yaml_mode"
                    )}
                    .path=${mdiCodeBraces}
                    @click=${this._toggleDetailsYamlMode}
                  ></ha-icon-button>
                `
              : this._childView?.viewHeaderTag
                ? dynamicElement(this._childView.viewHeaderTag, {
                    slot: "headerActionItems",
                    params: this._childView.viewParams,
                  })
                : nothing
        }
        <div
          class=${classMap({
            "content-wrapper": true,
            "settings-view": this._currView === "settings",
          })}
        >
          ${keyed(
            this._entityId,
            html`
              <div
                class="content ha-scrollbar"
                tabindex="-1"
                @entity-entry-updated=${this._entryUpdated}
                @toggle-edit-mode=${this._handleToggleInfoEditModeEvent}
                @hass-more-info=${this._handleMoreInfoEvent}
              >
                ${
                  this._currView === "settings"
                    ? html`
                        <div ?hidden=${!!this._childView}>
                          <ha-more-info-settings
                            .entityId=${this._entityId}
                            .entry=${this._entry}
                          ></ha-more-info-settings>
                        </div>
                        ${childViewContent}
                      `
                    : cache(
                        this._childView
                          ? childViewContent
                          : this._currView === "info"
                            ? html`
                                <ha-more-info-info
                                  .hass=${this._hass}
                                  .entityId=${this._entityId}
                                  .entry=${this._entry}
                                  .editMode=${this._infoEditMode}
                                  .data=${this._data}
                                ></ha-more-info-info>
                              `
                            : this._currView === "history"
                              ? html`
                                  <ha-more-info-history-and-logbook
                                    .entityId=${this._entityId}
                                  ></ha-more-info-history-and-logbook>
                                `
                              : this._currView === "related"
                                ? html`
                                    <ha-more-info-related
                                      .entry=${this._entry}
                                      .params=${{ entityId }}
                                    ></ha-more-info-related>
                                  `
                                : this._currView === "add_to"
                                  ? html`
                                      <ha-more-info-add-to
                                        .entityId=${entityId}
                                        @add-to-action-selected=${this._goBack}
                                      ></ha-more-info-add-to>
                                    `
                                  : this._currView === "details"
                                    ? html`
                                        <ha-more-info-details
                                          .params=${{ entityId }}
                                          .yamlMode=${this._detailsYamlMode}
                                        ></ha-more-info-details>
                                      `
                                    : nothing
                      )
                }
              </div>
            `
          )}
          ${this.renderScrollableFades()}
        </div>
      </ha-adaptive-dialog>
    `;
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    // Also when going to a related entity or back. The camera player or image
    // of the same entity keeps running and doesn't send its size again.
    if (changedProps.has("_entityId")) {
      this._mediaAspectRatio = undefined;
      this._mediaNaturalWidth = undefined;
      this._cameraControlsHeight = undefined;
    }
    const opened =
      (changedProps.has("_entityId") || changedProps.has("_open")) &&
      this._open;
    const reconnected =
      this._entryLoadFailed &&
      changedProps.has("_connected") &&
      this._connected &&
      !changedProps.get("_connected");
    if (opened || reconnected) {
      this._loadEntityRegistryEntry();
    }
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this.addEventListener("close-dialog", () => this.closeDialog());
    this.addEventListener("close-child-view", () => this._goBack());
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    const previousView = changedProps.get("_currView") as
      MoreInfoView | undefined;

    if (previousView === "settings" && this._currView !== "settings") {
      this._discardDirtyStateChanges();
    }

    if (previousView === "details" && this._currView !== "details") {
      const dialog =
        this._dialogElement?.shadowRoot?.querySelector("ha-dialog");
      if (dialog) {
        fireEvent(dialog as HTMLElement, "dialog-set-fullscreen", false);
      }
    }

    if (
      this._currView === "settings" &&
      this._entry &&
      ((changedProps.has("_currView") &&
        changedProps.get("_currView") !== "settings") ||
        (changedProps.has("_entry") && !changedProps.get("_entry")))
    ) {
      this._initDirtyTracking({ type: "deep" });
    }

    if (changedProps.has("_currView")) {
      this._infoEditMode = false;
      this._detailsYamlMode = false;
    }

    if (changedProps.has("_entityId")) {
      this._reportShownEntityToExternalApp(
        changedProps.get("_entityId") as string | null | undefined
      );
    }
  }

  private _reportShownEntityToExternalApp(
    previousEntityId: string | null | undefined
  ) {
    const external = this._hassConfig?.auth.external;
    if (!external) {
      return;
    }
    if (this._entityId) {
      external.fireMessage({
        type: "more_info/opened",
        payload: { entity_id: this._entityId },
      });
    } else if (previousEntityId) {
      external.fireMessage({
        type: "more_info/closed",
        payload: { entity_id: previousEntityId },
      });
    }
  }

  private _entryUpdated(
    ev: HASSDomEvent<HASSDomEvents["entity-entry-updated"]>
  ) {
    // A late save response can bubble from the subtree of a previous entity.
    if (ev.detail.entity_id !== this._entityId) {
      return;
    }
    this._entry = ev.detail;
  }

  private _mediaSizeChanged(
    ev: HASSDomEvent<HASSDomEvents["media-size-changed"]>
  ) {
    this._mediaAspectRatio = ev.detail.aspectRatio;
    this._mediaNaturalWidth = ev.detail.naturalWidth;
  }

  private _cameraControlsHeightChanged(
    ev: HASSDomEvent<HASSDomEvents["camera-controls-height-changed"]>
  ) {
    this._cameraControlsHeight = ev.detail.height;
  }

  private _handleOpened() {
    window.addEventListener("dialog-closed", this._enableEscapeKeyClose);
    window.addEventListener("show-dialog", this._disableEscapeKeyClose);
  }

  private _handleMoreInfoEvent(ev: HASSDomEvent<MoreInfoDialogParams>) {
    ev.stopPropagation();
    const entityId = ev.detail.entityId;
    if (!entityId) {
      return;
    }
    const view = ev.detail.view || ev.detail.tab || DEFAULT_VIEW;
    if (entityId === this._entityId) {
      this._infoEditMode = false;
      this._detailsYamlMode = false;
      this._setView(view);
      return;
    }
    this._parentEntityIds = [...this._parentEntityIds, this._entityId!];
    this._entityId = entityId;
    this._currView = view === "details" ? view : DEFAULT_VIEW;
    this._initialView = view;
    this._infoEditMode = false;
    this._detailsYamlMode = false;
    this._childViewStack = [];
    this._syncUrl();
  }

  private _enableEscapeKeyClose = () => {
    this._isEscapeEnabled = true;
  };

  private _disableEscapeKeyClose = () => {
    this._isEscapeEnabled = false;
  };

  static get styles() {
    return [
      ...super.styles,
      haStyleDialog,
      haStyleDialogFixedTop,
      haStyleScrollbar,
      css`
        :host {
          --ha-bottom-sheet-height: calc(
            100vh - max(var(--safe-area-inset-top), 48px)
          );
          --ha-bottom-sheet-height: calc(
            100dvh - max(var(--safe-area-inset-top), 48px)
          );
          --ha-bottom-sheet-max-height: var(--ha-bottom-sheet-height);
        }

        ha-adaptive-dialog {
          --dialog-content-padding: 0;
        }

        /* The dialog's margin, the safe area like the dialog's height limit,
           its header of about 68px and what the info shows besides the
           picture */
        ha-adaptive-dialog.camera,
        ha-adaptive-dialog.image {
          --more-info-media-max-height: calc(
            100vh - var(--ha-space-20) - var(--safe-area-inset-y, 0px) -
              68px - var(--more-info-media-reserved-height, 0px)
          );
          /* Along with the height of the picture */
          --ha-dialog-width-transition:
            min-width var(--ha-animation-duration-normal) ease-out,
            max-width var(--ha-animation-duration-normal) ease-out;
        }

        /* A custom property takes any value, so it can't fall back to the
           declaration before it. svh like the height limit of the dialog. */
        @supports (height: 1svh) {
          ha-adaptive-dialog.camera,
          ha-adaptive-dialog.image {
            --more-info-media-max-height: calc(
              100svh - var(--ha-space-20) - var(--safe-area-inset-y, 0px) -
                68px - var(--more-info-media-reserved-height, 0px)
            );
          }
        }

        ha-adaptive-dialog.camera {
          --more-info-media-reserved-height: var(
            --more-info-camera-controls-height,
            0px
          );
          --video-max-height: var(--more-info-media-max-height);
        }

        /* The info's padding around the picture and the entity's row of 40px
           above it, with 16px between them */
        ha-adaptive-dialog.image {
          --more-info-media-reserved-height: calc(
            var(--ha-space-6) +
              max(var(--safe-area-inset-bottom, 0px), var(--ha-space-6)) + 56px
          );
          --more-info-media-inline-padding: calc(var(--ha-space-6) * 2);
        }

        .content-wrapper {
          flex: 1 1 auto;
          min-height: 0;
          position: relative;
          display: flex;
          flex-direction: column;
        }

        .content {
          outline: none;
          flex: 1;
          overflow: auto;
          /* Keep the content width constant when the scrollbar toggles;
             otherwise width-dependent content can flicker at the overflow
             threshold (#53228). */
          scrollbar-gutter: stable;
        }

        /* The camera's picture is sized to fit, so its view doesn't scroll.
           A reserved gutter would only leave a strip beside the picture. */
        ha-adaptive-dialog[edge-to-edge] .content {
          scrollbar-gutter: auto;
        }

        .content-wrapper.settings-view .fade-bottom {
          bottom: calc(
            var(--ha-space-14) +
              max(var(--safe-area-inset-bottom), var(--ha-space-4))
          );
        }

        ha-more-info-history-and-logbook {
          padding: var(--ha-space-2) 0 var(--ha-space-6) 0;
          display: block;
        }

        .title {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          margin: 0 0 calc(var(--ha-space-2) * -1) 0;
        }

        .title p {
          margin: 0;
          min-width: 0;
          width: 100%;
          text-overflow: ellipsis;
          overflow: hidden;
        }

        .title .main {
          color: var(--primary-text-color);
          font-size: var(--ha-font-size-xl);
          line-height: var(--ha-line-height-condensed);
        }

        .title .breadcrumb {
          color: var(--secondary-text-color);
          font-size: var(--ha-font-size-m);
          font-family: var(--ha-font-family-heading, inherit);
          line-height: 16px;
          --mdc-icon-size: 16px;
          padding: var(--ha-space-1);
          margin: calc(var(--ha-space-1) * -1);
          margin-top: calc(var(--ha-space-2) * -1);
          background: none;
          border: none;
          outline: none;
          display: inline;
          border-radius: var(--ha-border-radius-md);
          transition: background-color 180ms ease-in-out;
          min-width: 0;
          max-width: 100%;
          text-overflow: ellipsis;
          overflow: hidden;
          text-align: left;
        }

        .title button.breadcrumb {
          cursor: pointer;
        }

        .title button.breadcrumb:focus-visible,
        .title button.breadcrumb:hover {
          background-color: rgba(var(--rgb-secondary-text-color), 0.08);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-more-info-dialog": MoreInfoDialog;
  }
}
