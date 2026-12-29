import { mdiChevronLeft, mdiChevronRight, mdiClose } from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import {
  apiContext,
  configContext,
  connectionContext,
} from "../../../../../../data/context";
import { updateDeviceRegistryEntry } from "../../../../../../data/device/device_registry";
import type {
  QRProvisioningInformation,
  RequestedGrant,
  SecurityClass,
} from "../../../../../../data/zwave_js";
import {
  cancelSecureBootstrapS2,
  fetchZwaveNetworkStatus,
  InclusionStrategy,
  lookupZwaveDevice,
  MINIMUM_QR_STRING_LENGTH,
  Protocols,
  ProvisioningEntryStatus,
  provisionZwaveSmartStartNode,
  stopZwaveInclusion,
  subscribeAddZwaveNode,
  subscribeNewDevices,
  ZWaveFeature,
  zwaveGrantSecurityClasses,
  zwaveParseQrCode,
  zwaveSupportsFeature,
  zwaveTryParseDskFromQrCode,
  zwaveValidateDskAndEnterPin,
} from "../../../../../../data/zwave_js";
import {
  backButtonStages,
  closeButtonStages,
  type ZWaveJSAddNodeDevice,
  type ZWaveJSAddNodeSmartStartOptions,
  type ZWaveJSAddNodeStage,
} from "./data";
import type { ZWaveJSAddNodeDialogParams } from "./show-dialog-zwave_js-add-node";

import "../../../../../../components/ha-alert";
import "../../../../../../components/ha-button";
import "../../../../../../components/ha-dialog-header";
import "../../../../../../components/ha-dialog-footer";
import "../../../../../../components/animation/ha-fade-in";
import "../../../../../../components/ha-icon-button";
import "../../../../../../components/ha-qr-scanner";
import "../../../../../../components/ha-dialog";

import { navigate } from "../../../../../../common/navigate";
import type { EntityRegistryEntry } from "../../../../../../data/entity/entity_registry";
import {
  getAutomaticEntityIds,
  subscribeEntityRegistry,
  updateEntityRegistryEntry,
} from "../../../../../../data/entity/entity_registry";
import "./zwave-js-add-node-added-insecure";
import "./zwave-js-add-node-code-input";
import "./zwave-js-add-node-configure-device";
import "./zwave-js-add-node-failed";
import "./zwave-js-add-node-grant-security-classes";
import "./zwave-js-add-node-loading";
import "./zwave-js-add-node-searching-devices";
import "./zwave-js-add-node-select-method";
import "./zwave-js-add-node-select-security-strategy";
import { mainWindow } from "../../../../../../common/dom/get_main_window";

const INCLUSION_TIMEOUT_MINUTES = 5;

interface ButtonParams {
  disabled?: boolean;
  label: string;
  onClick: () => void;
}

@customElement("dialog-zwave_js-add-node")
class DialogZWaveJSAddNode extends LitElement {
  // #region variables
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({
    context: connectionContext,
    subscribe: true,
    transform: (value) => value?.connection,
  })
  private _connection?: Connection;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => !!value?.auth?.external?.config.hasBarCodeScanner,
  })
  private _hasBarCodeScanner?: boolean;

  @state() private _open = false;

  @state() private _step?: ZWaveJSAddNodeStage;

  @state() private _entryId?: string;

  @state() private _controllerSupportsLongRange? = false;

  @state() private _supportsSmartStart?: boolean;

  @state() private _dsk?: string;

  @state() private _dskPin = "";

  @state() private _error?: string;

  @state() private _inclusionStrategy?: InclusionStrategy;

  @state() private _lowSecurity = false;

  @state() private _lowSecurityReason?: number;

  @state() private _interviewProgress?: number;

  @state() private _device?: ZWaveJSAddNodeDevice;

  @state() private _deviceOptions?: ZWaveJSAddNodeSmartStartOptions;

  @state() private _requestedGrant?: RequestedGrant;

  @state() private _securityClasses: SecurityClass[] = [];

  @state() private _entities: EntityRegistryEntry[] = [];

  @state() private _codeInput = "";

  private _qrProcessing = false;

  private _addNodeTimeoutHandle?: number;

  private _onStop?: () => void;

  private _subscribedAddZwaveNode?: Promise<UnsubscribeFunc | undefined>;

  private _newDeviceSubscription?: Promise<UnsubscribeFunc | undefined>;

  private _subscribedEntityRegistry?: UnsubscribeFunc;

  private _pendingParams?: ZWaveJSAddNodeDialogParams;

  // #endregion

  protected render() {
    if (!this._entryId) {
      return nothing;
    }

    // Prevent accidentally closing the dialog in certain stages
    const preventClose = !!this._step && this._shouldPreventClose(this._step);

    const headerHtml = this._renderHeader();

    const content = this._renderStepContent();
    const actions = this._renderStepActions();

    return html`
      <ha-dialog
        .open=${this._open}
        .accessibleLabel=${this._headerText()}
        ?prevent-scrim-close=${preventClose}
        @closed=${this._dialogClosed}
      >
        <ha-dialog-header slot="header"> ${headerHtml} </ha-dialog-header>
        ${content}
        ${
          actions === nothing
            ? nothing
            : html`<ha-dialog-footer slot="footer"
                >${actions}</ha-dialog-footer
              >`
        }
      </ha-dialog>
    `;
  }

  private _headerText(): string {
    let titleTranslationKey = "title";

    switch (this._step) {
      case "qr_scan":
        titleTranslationKey = "qr.scan_code";
        break;
      case "qr_code_input":
        titleTranslationKey = "qr.manual.title";
        break;
      case "select_other_method":
        titleTranslationKey = "qr.other_add_options";
        break;
      case "search_devices":
        titleTranslationKey = "searching_devices";
        break;
      case "search_smart_start_device":
        titleTranslationKey = "specific_device.title";
        break;
      case "choose_security_strategy":
        titleTranslationKey = "security_options";
        break;
      case "validate_dsk_enter_pin":
        titleTranslationKey = "validate_dsk_pin.title";
        break;
      case "configure_device":
      case "rename_device":
        titleTranslationKey = "configure_device.title";
        break;
      case "added_insecure":
        titleTranslationKey = "added_insecure.title";
        break;
      case "grant_security_classes":
        titleTranslationKey = "grant_security_classes.title";
        break;
      case "failed":
        titleTranslationKey = "add_device_failed";
        break;
    }

    return this._localize(
      `ui.panel.config.zwave_js.add_node.${titleTranslationKey}`
    );
  }

  private _renderHeader(): TemplateResult {
    const headerText = this._headerText();

    if (this._step === "loading") {
      return html`
        <ha-fade-in slot="title" .delay=${1000}>
          <span>${headerText}</span>
        </ha-fade-in>
      `;
    }

    let icon: string | undefined;
    if (
      (this._step && closeButtonStages.includes(this._step)) ||
      (this._step === "search_devices" && !this._supportsSmartStart) ||
      (this._step === "configure_device" && this._device?.id)
    ) {
      icon = mdiClose;
    } else if (
      (this._step && backButtonStages.includes(this._step)) ||
      (this._step === "search_devices" && this._supportsSmartStart)
    ) {
      icon =
        mainWindow.document.dir === "rtl" ? mdiChevronRight : mdiChevronLeft;
    }

    return html`
      ${
        icon
          ? html`<ha-icon-button
              slot="navigationIcon"
              @click=${this._handleCloseOrBack}
              .label=${this._localize("ui.common.close")}
              .path=${icon}
            ></ha-icon-button>`
          : nothing
      }
      <span slot="title">${headerText}</span>
    `;
  }

  private _renderStepContent() {
    if (["select_method", "select_other_method"].includes(this._step!)) {
      return html`<zwave-js-add-node-select-method
        .hideQrWebcam=${this._step === "select_other_method"}
        @z-wave-method-selected=${this._methodSelected}
      ></zwave-js-add-node-select-method>`;
    }

    if (this._step === "qr_scan") {
      return html`
        <div>
          <ha-qr-scanner
            @qr-code-scanned=${this._qrCodeScanned}
            @qr-code-closed=${this.closeDialog}
            @qr-code-more-options=${this._qrScanShowMoreOptions}
            .validate=${this._getQrCodeValidationError}
          ></ha-qr-scanner>
        </div>
      `;
    }

    if (this._step === "qr_code_input") {
      return html`
        <zwave-js-add-node-code-input
          .value=${this._codeInput}
          .description=${this._localize(
            "ui.panel.config.zwave_js.add_node.qr.manual.text"
          )}
          .placeholder=${this._localize(
            "ui.panel.config.zwave_js.add_node.qr.manual.placeholder"
          )}
          @value-changed=${this._manualQrCodeInputChange}
          @zwave-submit=${this._qrCodeScanned}
        ></zwave-js-add-node-code-input>
      `;
    }

    if (
      this._step === "search_devices" ||
      this._step === "search_smart_start_device" ||
      this._step === "search_s2_device"
    ) {
      return html`
        <zwave-js-add-node-searching-devices
          .smartStart=${this._step === "search_smart_start_device"}
          .showAddAnotherDevice=${this._step === "search_smart_start_device"}
          .showSecurityOptions=${this._step === "search_devices"}
          .inclusionStrategy=${this._inclusionStrategy}
          @show-z-wave-security-options=${
            this._searchDevicesShowSecurityOptions
          }
          @add-another-z-wave-device=${this._addAnotherDevice}
        ></zwave-js-add-node-searching-devices>
      `;
    }

    if (this._step === "choose_security_strategy") {
      return html`<zwave-js-add-node-select-security-strategy
        .inclusionStrategy=${this._inclusionStrategy}
        @z-wave-strategy-selected=${this._setSecurityStrategy}
      ></zwave-js-add-node-select-security-strategy>`;
    }

    if (this._step === "configure_device") {
      return html`<zwave-js-add-node-configure-device
        .deviceName=${this._device?.name ?? ""}
        .longRangeSupported=${
          !!this._device?.provisioningInfo?.supportedProtocols?.includes(
            Protocols.ZWaveLongRange
          ) && this._controllerSupportsLongRange
        }
        @value-changed=${this._setDeviceOptions}
      ></zwave-js-add-node-configure-device> `;
    }

    if (this._step === "validate_dsk_enter_pin") {
      return html`
        <zwave-js-add-node-code-input
          .value=${this._dskPin}
          .description=${this._localize(
            "ui.panel.config.zwave_js.add_node.validate_dsk_pin.text"
          )}
          .placeholder=${this._localize(
            "ui.panel.config.zwave_js.add_node.validate_dsk_pin.placeholder"
          )}
          .referenceKey=${this._dsk!}
          @value-changed=${this._dskPinChanged}
          @zwave-submit=${this._validateDskAndEnterPin}
          numeric
          .error=${this._error}
        ></zwave-js-add-node-code-input>
      `;
    }

    if (
      ["interviewing", "waiting_for_device", "rename_device"].includes(
        this._step ?? ""
      )
    ) {
      return html`
        ${
          this._step === "interviewing" && this._lowSecurity
            ? html`<ha-alert alert-type="warning">
                ${
                  this._lowSecurityReason !== undefined
                    ? this._localize(
                        `ui.panel.config.zwave_js.add_node.added_insecure.low_security_reason.${this._lowSecurityReason}`
                      )
                    : this._localize(
                        "ui.panel.config.zwave_js.add_node.added_insecure.interviewing_insecure_text"
                      )
                }
                ${this._localize(
                  "ui.panel.config.zwave_js.add_node.added_insecure.try_again_text"
                )}
              </ha-alert>`
            : nothing
        }
        <zwave-js-add-node-loading
          .progress=${
            this._step === "interviewing" ? this._interviewProgress : undefined
          }
          .description=${this._localize(
            `ui.panel.config.zwave_js.add_node.${this._step !== "rename_device" ? "getting_device_information" : "saving_device"}`
          )}
        ></zwave-js-add-node-loading>
      `;
    }

    if (this._step === "added_insecure") {
      return html`
        <zwave-js-add-node-added-insecure
          .deviceName=${this._device?.name}
          .reason=${this._lowSecurityReason?.toString()}
        ></zwave-js-add-node-added-insecure>
      `;
    }

    if (this._step === "grant_security_classes") {
      return html`
        <zwave-js-add-node-grant-security-classes
          .error=${this._error}
          .securityClassOptions=${this._requestedGrant!.securityClasses}
          .selectedSecurityClasses=${this._securityClasses}
          @value-changed=${this._securityClassChange}
        ></zwave-js-add-node-grant-security-classes>
      `;
    }

    if (this._step === "failed") {
      return html`
        <zwave-js-add-node-failed
          .error=${this._error}
          .device=${this._device}
        ></zwave-js-add-node-failed>
      `;
    }

    return html`<zwave-js-add-node-loading
      .delay=${1000}
    ></zwave-js-add-node-loading>`;
  }

  private _renderStepActions() {
    const buttonParams: ButtonParams | undefined =
      new Map<ZWaveJSAddNodeStage, ButtonParams | undefined>([
        [
          "qr_code_input",
          {
            label: this._localize("ui.common.next"),
            onClick: this._qrCodeScanned,
          },
        ],
        [
          "search_smart_start_device",
          {
            label: this._localize("ui.common.close"),
            onClick: this.closeDialog,
          },
        ],
        [
          "choose_security_strategy",
          {
            label: this._localize(
              "ui.panel.config.zwave_js.add_node.select_method.search_device"
            ),
            onClick: this._searchDevicesWithStrategy,
          },
        ],
        [
          "configure_device",
          {
            label: this._localize(
              this._device?.id
                ? "ui.common.save"
                : "ui.panel.config.zwave_js.add_node.configure_device.add_device"
            ),
            onClick: this._saveDevice,
          },
        ],
        [
          "validate_dsk_enter_pin",
          {
            disabled: !this._dskPin || this._dskPin.length !== 5,
            label: this._localize(
              "ui.panel.config.zwave_js.add_node.configure_device.add_device"
            ),
            onClick: this._validateDskAndEnterPin,
          },
        ],
        [
          "added_insecure",
          {
            label: this._localize(
              "ui.panel.config.zwave_js.add_node.added_insecure.view_device"
            ),
            onClick: this._navigateToDevice,
          },
        ],
        [
          "grant_security_classes",
          {
            label: this._localize("ui.common.submit"),
            onClick: this._grantSecurityClasses,
          },
        ],
      ]).get(this._step!) ?? undefined;

    if (!buttonParams) {
      return nothing;
    }

    return html`
      <ha-button
        slot="primaryAction"
        .disabled=${buttonParams.disabled ?? false}
        @click=${buttonParams.onClick}
      >
        ${buttonParams.label}
      </ha-button>
    `;
  }

  private _onBeforeUnload = (event: BeforeUnloadEvent) => {
    if (this._step && this._shouldPreventClose(this._step)) {
      event.preventDefault();
      // support for legacy browsers
      event.returnValue = true;
    }
  };

  private _showFirstStep() {
    if (this._supportsSmartStart) {
      if (this._hasBarCodeScanner) {
        this._step = "qr_scan";
      } else {
        this._step = "select_method";
        this._open = true;
      }
    } else {
      this._open = true;
      this._step = "search_devices";
      this._startInclusion();
    }
  }

  public showDialog(params: ZWaveJSAddNodeDialogParams): void {
    window.addEventListener("beforeunload", this._onBeforeUnload);

    if (this._step) {
      // already started
      return;
    }
    this._onStop = params?.onStop;
    this._entryId = params.entry_id;
    this._controllerSupportsLongRange = params.longRangeSupported;
    this._pendingParams = params;

    this._step = "loading";
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (this._pendingParams && this._connection) {
      const params = this._pendingParams;
      this._pendingParams = undefined;
      this._start(this._connection, params);
    }
  }

  private async _start(
    connection: Connection,
    params: ZWaveJSAddNodeDialogParams
  ): Promise<void> {
    this._subscribedEntityRegistry = subscribeEntityRegistry(
      connection,
      (entities) => {
        this._entities = entities;
      }
    );

    if (this._controllerSupportsLongRange === undefined) {
      try {
        const zwaveNetwork = await fetchZwaveNetworkStatus(connection, {
          entry_id: this._entryId!,
        });
        this._controllerSupportsLongRange =
          zwaveNetwork?.controller?.supports_long_range ?? undefined;
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error(err);
      }
    }

    if (params.dsk) {
      this._open = true;
      this._dskPin = "";
      this._step = "validate_dsk_enter_pin";
      this._dsk = params.dsk;

      this._startInclusion();
      return;
    }

    this._supportsSmartStart = (
      await zwaveSupportsFeature(
        this._api.callWS,
        this._entryId!,
        ZWaveFeature.SmartStart
      )
    ).supported;

    if (params?.inclusionOngoing) {
      this._open = true;
      this._step = "search_devices";
      this._startInclusion();
      return;
    }

    this._showFirstStep();
  }

  /**
   * prevent esc key, click out of dialog and close tab/browser
   */
  private _shouldPreventClose = memoizeOne((step: ZWaveJSAddNodeStage) =>
    [
      "loading",
      "qr_scan",
      "qr_code_input",
      "search_smart_start_device",
      "search_s2_device",
      "choose_security_strategy",
      "configure_device",
      "interviewing",
      "validate_dsk_enter_pin",
      "grant_security_classes",
      "waiting_for_device",
    ].includes(step)
  );

  private _handleCloseOrBack() {
    if (
      (this._step && closeButtonStages.includes(this._step!)) ||
      (this._step === "search_devices" && !this._supportsSmartStart)
    ) {
      this.closeDialog();
      return;
    }

    switch (this._step) {
      case "select_other_method":
        this._step = "qr_scan";
        break;
      case "qr_scan":
        this._step = "select_method";
        break;
      case "qr_code_input":
        if (this._hasBarCodeScanner) {
          this._step = "select_other_method";
          break;
        }
        this._step = "select_method";
        break;
      case "search_devices":
        this._unsubscribeAddZwaveNode();
        if (this._supportsSmartStart && this._hasBarCodeScanner) {
          this._step = "select_other_method";
          break;
        } else if (this._supportsSmartStart) {
          this._step = "select_method";
          break;
        }
        break;
      case "choose_security_strategy":
        this._inclusionStrategy = undefined;
        this._step = "loading";
        this._startInclusion();
        break;
      case "configure_device":
        this._showFirstStep();
        break;
    }
  }

  private _methodSelected(ev: CustomEvent): void {
    const method = ev.detail.method;
    if (method === "qr_code_webcam") {
      this._step = "qr_scan";
    } else if (method === "qr_code_manual") {
      this._codeInput = "";
      this._step = "qr_code_input";
    } else if (method === "search_device") {
      this._step = "loading";
      this._startInclusion();
    }
  }

  private _qrScanShowMoreOptions() {
    this._open = true;
    this._step = "select_other_method";
  }

  private _searchDevicesShowSecurityOptions() {
    this._unsubscribeAddZwaveNode();
    this._step = "choose_security_strategy";
  }

  private _searchDevicesWithStrategy() {
    if (this._inclusionStrategy !== undefined) {
      this._step = "loading";
      this._startInclusion();
    }
  }

  private _setSecurityStrategy(ev: CustomEvent): void {
    this._inclusionStrategy = ev.detail.strategy;
  }

  private _startInclusion(
    qrProvisioningInformation?: QRProvisioningInformation,
    dsk?: string
  ): void {
    this._lowSecurity = false;

    const s2Device = qrProvisioningInformation || dsk;
    this._subscribedAddZwaveNode = subscribeAddZwaveNode(
      this._connection!,
      this._entryId!,
      (message) => {
        switch (message.event) {
          case "inclusion started":
            this._step = s2Device ? "search_s2_device" : "search_devices";
            break;
          case "inclusion failed":
            this._unsubscribeAddZwaveNode();
            this._step = "failed";
            break;
          case "inclusion stopped":
            // We either found a device, or it failed, either way, cancel the timeout as we are no longer searching
            if (this._addNodeTimeoutHandle) {
              clearTimeout(this._addNodeTimeoutHandle);
            }
            this._addNodeTimeoutHandle = undefined;
            break;
          case "node found":
            // The user may have to enter a PIN. Until then prevent accidentally
            // closing the dialog
            this._step = "waiting_for_device";
            break;
          case "validate dsk and enter pin":
            this._step = "validate_dsk_enter_pin";
            this._dsk = message.dsk;
            break;
          case "grant security classes":
            if (this._inclusionStrategy === undefined) {
              zwaveGrantSecurityClasses(
                this._api.callWS,
                this._entryId!,
                message.requested_grant.securityClasses,
                message.requested_grant.clientSideAuth
              );
              break;
            }
            this._requestedGrant = message.requested_grant;
            this._securityClasses = message.requested_grant.securityClasses;
            this._step = "grant_security_classes";
            break;
          case "device registered":
            this._device = message.device;
            break;
          case "node added":
            this._step = "interviewing";
            this._interviewProgress = undefined;
            this._lowSecurity = message.node.low_security;
            this._lowSecurityReason = message.node.low_security_reason;
            break;
          case "interview progress":
            this._interviewProgress = message.progress;
            break;
          case "interview completed":
            this._unsubscribeAddZwaveNode();
            this._step = "configure_device";
            break;
        }
      },
      qrProvisioningInformation,
      undefined,
      undefined,
      dsk,
      this._inclusionStrategy
    ).catch((err) => {
      this._error = err.message;
      this._step = "failed";
      return undefined;
    });
    this._addNodeTimeoutHandle = window.setTimeout(
      () => {
        this._unsubscribeAddZwaveNode();
        this._error = this._localize(
          "ui.panel.config.zwave_js.add_node.timeout_error",
          { minutes: INCLUSION_TIMEOUT_MINUTES }
        );
        this._step = "failed";
      },
      INCLUSION_TIMEOUT_MINUTES * 1000 * 60
    );
  }

  private _validateQrCode = (qrCode: string): boolean =>
    qrCode.length >= MINIMUM_QR_STRING_LENGTH && qrCode.startsWith("90");

  private _getQrCodeValidationError = (qrCode: string): string | undefined =>
    this._validateQrCode(qrCode)
      ? undefined
      : this._localize("ui.panel.config.zwave_js.add_node.qr.invalid_code", {
          code: qrCode,
        });

  private async _qrCodeScanned(ev?: CustomEvent): Promise<void> {
    let qrCodeString: string;
    this._error = undefined;
    this._open = true;

    if (
      (this._step !== "qr_scan" && this._step !== "qr_code_input") ||
      this._qrProcessing ||
      (this._step === "qr_scan" && !ev?.detail.value)
    ) {
      return;
    }

    if (this._step === "qr_code_input") {
      if (!this._codeInput) {
        return;
      }

      if (!this._validateQrCode(this._codeInput)) {
        this._step = "failed";
        this._error = this._localize(
          "ui.panel.config.zwave_js.add_node.qr.invalid_code",
          { code: this._codeInput }
        );
        return;
      }

      qrCodeString = this._codeInput;
    } else {
      qrCodeString = ev!.detail.value;
    }

    this._qrProcessing = true;
    const dsk = await zwaveTryParseDskFromQrCode(
      this._api.callWS,
      this._entryId!,
      qrCodeString
    );

    if (dsk) {
      // own screen add device inclusion
      this._step = "loading";
      // wait for QR scanner to be removed before resetting qr processing
      this.updateComplete.then(() => {
        this._qrProcessing = false;
      });
      this._inclusionStrategy = InclusionStrategy.Security_S2;
      this._startInclusion(undefined, dsk);
      return;
    }

    let provisioningInfo: QRProvisioningInformation;

    try {
      provisioningInfo = await zwaveParseQrCode(
        this._api.callWS,
        this._entryId!,
        qrCodeString
      );
    } catch (err: any) {
      this._qrProcessing = false;
      this._error = err.message;
      this._step = "failed";
      return;
    }

    let deviceName = "";
    try {
      const device = await lookupZwaveDevice(
        this._api.callWS,
        this._entryId!,
        provisioningInfo.manufacturerId,
        provisioningInfo.productType,
        provisioningInfo.productId,
        provisioningInfo.applicationVersion
      );

      deviceName = device?.description ?? "";
    } catch (_err: any) {
      // ignore
      // if device is not found in z-wave db set empty as default name
    }

    this._device = {
      name: deviceName,
      provisioningInfo,
    };

    // wait for QR scanner to be removed before resetting qr processing
    this.updateComplete.then(() => {
      this._qrProcessing = false;
    });

    if (provisioningInfo.version === 1) {
      this._step = "configure_device";
    } else if (provisioningInfo.version === 0) {
      this._step = "loading";
      this._inclusionStrategy = InclusionStrategy.Security_S2;
      this._startInclusion(provisioningInfo);
    } else {
      this._error = this._localize(
        "ui.panel.config.zwave_js.add_node.qr.unsupported_code",
        { code: qrCodeString }
      );
      this._step = "failed";
    }
  }

  private _setDeviceOptions(ev: CustomEvent) {
    this._deviceOptions = ev.detail.value;
  }

  private async _saveDevice() {
    // smart start device
    if (!this._device?.id) {
      if (!this._deviceOptions?.name || !this._device?.provisioningInfo) {
        return;
      }

      this._step = "loading";

      try {
        const id = await provisionZwaveSmartStartNode(
          this._api.callWS,
          this._entryId!,
          {
            ...this._device.provisioningInfo,
            status: ProvisioningEntryStatus.Active,
          },
          this._deviceOptions.network_type
            ? Number(this._deviceOptions.network_type)
            : undefined,
          this._deviceOptions.name,
          this._deviceOptions.area
        );
        this._device.id = id ?? undefined;
        this._subscribeNewDeviceSearch();
        this._step = "search_smart_start_device";
      } catch (err: any) {
        this._error = err.message;
        this._step = "failed";
      }
    } else {
      this._step = "rename_device";
      const nameChanged = this._device.name !== this._deviceOptions?.name;
      if (nameChanged || this._deviceOptions?.area) {
        try {
          await updateDeviceRegistryEntry(this._api.callWS, this._device.id, {
            name_by_user: this._deviceOptions!.name,
            area_id: this._deviceOptions!.area,
          });

          if (nameChanged) {
            const entities = this._entities.filter(
              (entity) => entity.device_id === this._device!.id
            );

            const entityIdsMapping = await getAutomaticEntityIds(
              this._api.callWS,
              entities.map((entity) => entity.entity_id)
            );

            await Promise.all(
              entities.map((entity) => {
                const newEntityId = entityIdsMapping[entity.entity_id];

                if (!newEntityId || newEntityId === entity.entity_id) {
                  return undefined;
                }

                return updateEntityRegistryEntry(
                  this._api.callWS,
                  entity.entity_id,
                  {
                    new_entity_id: newEntityId,
                  }
                );
              })
            );
          }
        } catch (_err: any) {
          this._error = this._localize(
            "ui.panel.config.zwave_js.add_node.configure_device.save_device_failed"
          );
          this._step = "failed";
          return;
        }
      }

      // if device wasn't added securely show added added-insecure screen
      if (this._lowSecurity) {
        this._step = "added_insecure";
        return;
      }

      this._navigateToDevice();
    }
  }

  private _navigateToDevice() {
    const deviceId = this._device?.id;

    if (deviceId) {
      setTimeout(() => {
        // delay to ensure the node is added after smart start
        // in this case we don't have a subscription to the node's "node added" event
        // and it is near simultaneous with "device registered" event
        navigate(`/config/devices/device/${deviceId}`);
      }, 1000);
    } else {
      this.closeDialog();
    }
  }

  private _subscribeNewDeviceSearch() {
    if (!this._device?.id) {
      return;
    }
    this._newDeviceSubscription = subscribeNewDevices(
      this._connection!,
      this._entryId!,
      ({ event, device }) => {
        if (
          event === "device registered" &&
          this._device?.id &&
          device.id === this._device.id
        ) {
          this._unsubscribeNewDeviceSearch();
          this._navigateToDevice();
        }
      }
    );
  }

  private _addAnotherDevice() {
    this._unsubscribeNewDeviceSearch();
    this._showFirstStep();
  }

  private _manualQrCodeInputChange(ev: CustomEvent): void {
    this._codeInput = ev.detail.value;
  }

  private _dskPinChanged(ev: CustomEvent): void {
    this._dskPin = ev.detail.value;
  }

  private async _validateDskAndEnterPin(): Promise<void> {
    this._step = "waiting_for_device";
    this._error = undefined;
    try {
      await zwaveValidateDskAndEnterPin(
        this._api.callWS,
        this._entryId!,
        this._dskPin
      );
    } catch (err: any) {
      this._error = err.message;
      this._step = "validate_dsk_enter_pin";
    }
  }

  private async _grantSecurityClasses() {
    this._step = "waiting_for_device";
    this._error = undefined;
    try {
      await zwaveGrantSecurityClasses(
        this._api.callWS,
        this._entryId!,
        this._securityClasses
      );
    } catch (err: any) {
      this._error = err.message;
      this._step = "grant_security_classes";
    }
  }

  private _securityClassChange(ev: CustomEvent) {
    this._securityClasses = ev.detail.value;
  }

  private _unsubscribeNewDeviceSearch() {
    if (this._newDeviceSubscription) {
      this._newDeviceSubscription.then((unsub) => unsub && unsub());
      this._newDeviceSubscription = undefined;
    }
  }

  private _unsubscribeAddZwaveNode(): void {
    if (this._subscribedAddZwaveNode) {
      this._subscribedAddZwaveNode.then((unsub) => unsub && unsub());
      this._subscribedAddZwaveNode = undefined;

      if (this._entryId) {
        stopZwaveInclusion(this._api.callWS, this._entryId);
        if (
          this._step &&
          [
            "waiting_for_device",
            "validate_dsk_enter_pin",
            "grant_security_classes",
          ].includes(this._step)
        ) {
          cancelSecureBootstrapS2(this._api.callWS, this._entryId);
        }
      }
    }

    this._unsubscribeNewDeviceSearch();

    this._requestedGrant = undefined;
    this._securityClasses = [];
    this._dsk = undefined;
    this._dskPin = "";
    this._lowSecurity = false;
    this._lowSecurityReason = undefined;
    this._interviewProgress = undefined;
    this._inclusionStrategy = undefined;

    if (this._addNodeTimeoutHandle) {
      clearTimeout(this._addNodeTimeoutHandle);
    }
    this._addNodeTimeoutHandle = undefined;
    window.removeEventListener("beforeunload", this._onBeforeUnload);
  }

  private _unsubscribeDialog() {
    if (this._subscribedEntityRegistry) {
      this._subscribedEntityRegistry();
      this._subscribedEntityRegistry = undefined;
    }
  }

  private _dialogClosed() {
    window.removeEventListener("beforeunload", this._onBeforeUnload);
    this._unsubscribeAddZwaveNode();
    this._unsubscribeDialog();
    this._pendingParams = undefined;
    this._open = false;
    this._entryId = undefined;
    this._step = undefined;
    this._device = undefined;
    this._error = undefined;
    this._codeInput = "";
    this._deviceOptions = undefined;

    this._onStop?.();
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  public async closeDialog() {
    // special case for validate dsk and enter pin to stop 4 minute waiting process
    if (this._step === "validate_dsk_enter_pin") {
      this._step = "loading";
      try {
        await zwaveValidateDskAndEnterPin(
          this._api.callWS,
          this._entryId!,
          false
        );
      } catch (err: any) {
        // ignore
        // eslint-disable-next-line no-console
        console.error("Failed to cancel DSK validation");
        // eslint-disable-next-line no-console
        console.error(err);
      }
    }

    if (this._open) {
      this._open = false;
      return;
    }
    this._dialogClosed();
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener("beforeunload", this._onBeforeUnload);

    this._unsubscribeAddZwaveNode();
    this._unsubscribeDialog();
  }

  static get styles(): CSSResultGroup {
    return [
      css`
        ha-fade-in {
          display: block;
        }
        ha-alert {
          display: block;
          margin-bottom: 16px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-zwave_js-add-node": DialogZWaveJSAddNode;
  }
}
