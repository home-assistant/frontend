import type { ContextType } from "@lit/context";
import { mdiCheck, mdiChevronDown, mdiOpenInNew, mdiShieldLock } from "@mdi/js";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { live } from "lit/directives/live";
import { isComponentLoaded } from "../../common/config/is_component_loaded";
import { consume } from "../../common/decorators/consume";
import { transform } from "../../common/decorators/transform";
import { debounce } from "../../common/util/debounce";
import type { HASSDomCurrentTargetEvent } from "../../common/dom/fire_event";
import { computeDeviceNameDisplay } from "../../common/entity/compute_device_name";
import { formatListWithAnds } from "../../common/string/format-list";
import type { LocalizeKeys } from "../../common/translations/localize";
import "../../components/ha-alert";
import "../../components/ha-button";
import "../../components/ha-dialog";
import "../../components/ha-dialog-footer";
import "../../components/ha-domain-icon";
import "../../components/ha-icon-button-prev";
import "../../components/ha-settings-row";
import "../../components/ha-spinner";
import "../../components/ha-svg-icon";
import "../../components/ha-switch";
import type { HaSwitch } from "../../components/ha-switch";
import { fetchConfigFlowInProgress } from "../../data/config_flow";
import {
  apiContext,
  configContext,
  configEntriesContext,
  connectionContext,
  devicesContext,
  entitiesContext,
  internationalizationContext,
  statesContext,
  uiContext,
} from "../../data/context";
import type { DataEntryFlowProgress } from "../../data/data_entry_flow";
import { UNAVAILABLE } from "../../data/entity/entity";
import {
  fetchESPHomeDeviceCapabilities,
  fetchESPHomeDeviceWizard,
  type ESPHomeDeviceCapabilities,
  type ESPHomeDeviceWizard,
  type ESPHomeSerialPortType,
} from "../../data/esphome";
import {
  deriveESPHomeSetupStatus,
  ESPHOME_CAPABILITY_ACCENTS,
  ESPHOME_CAPABILITY_ICONS,
  ESPHOME_CAPABILITY_TITLE_KEYS,
  fetchESPHomeRemoteConsumers,
  findESPHomeZWaveFlow,
  getESPHomeAudioControls,
  getESPHomeRemoteEntries,
  getESPHomeSetupCapabilityIds,
  getESPHomeSwitch,
  getESPHomeWizardSwitches,
  isESPHomeSerialConfigured,
  isMusicAssistantConfigured,
  MUSIC_ASSISTANT_DOCS_URL,
  type ESPHomeAudioControls,
  type ESPHomeCapabilityId,
  type ESPHomeCapabilityStatus,
  type ESPHomeRemoteConsumers,
  type ESPHomeRemoteEntries,
  type ESPHomeRemoteId,
  type ESPHomeSetupStatus,
} from "../../data/esphome_setup";
import {
  listSerialIntegrations,
  listSerialPortsWithUsage,
  type SerialPortUsage,
} from "../../data/usb";
import { showAddIntegrationDialog } from "../../panels/config/integrations/show-add-integration-dialog";
import { haStyle, haStyleDialog } from "../../resources/styles";
import type { HomeAssistantUI } from "../../types";
import { documentationUrl } from "../../util/documentation-url";
import { getWsErrorMessage } from "../../util/ws-error";
import {
  loadConfigFlowDialog,
  showConfigFlowDialog,
} from "../config-flow/show-dialog-config-flow";
import { DialogMixin } from "../dialog-mixin";
import type { ESPHomeDeviceSetupDialogParams } from "./show-dialog-esphome-device-setup";

type SetupView =
  "checklist" | "audio-offer" | "audio-working" | "audio-protect";

const SERIAL_PORT_TYPE_LABELS: Record<ESPHomeSerialPortType, LocalizeKeys> = {
  TTL: "ui.panel.config.devices.esphome.setup_serial_port_ttl",
  RS232: "ui.panel.config.devices.esphome.setup_serial_port_rs232",
  RS485: "ui.panel.config.devices.esphome.setup_serial_port_rs485",
  USB_SERIAL: "ui.panel.config.devices.esphome.setup_serial_port_usb_serial",
};

/** Same delay ha-entity-toggle uses to resync a switch the state did not follow. */
const SWITCH_RESYNC_MS = 2000;

const CAPABILITY_SHORT_KEYS: Record<ESPHomeCapabilityId, LocalizeKeys> = {
  bluetooth: "ui.panel.config.devices.esphome.setup_capability_bluetooth_short",
  audio: "ui.panel.config.devices.esphome.setup_capability_audio_short",
  connectivity:
    "ui.panel.config.devices.esphome.setup_capability_connectivity_short",
  serial: "ui.panel.config.devices.esphome.setup_capability_serial_short",
  infrared: "ui.panel.config.devices.esphome.setup_capability_infrared_short",
  radio: "ui.panel.config.devices.esphome.setup_capability_radio_short",
};

const CAPABILITY_DESCRIPTION_KEYS: Record<ESPHomeCapabilityId, LocalizeKeys> = {
  bluetooth:
    "ui.panel.config.devices.esphome.setup_capability_bluetooth_description",
  audio: "ui.panel.config.devices.esphome.setup_capability_audio_description",
  connectivity:
    "ui.panel.config.devices.esphome.setup_capability_connectivity_description",
  serial: "ui.panel.config.devices.esphome.setup_capability_serial_description",
  infrared:
    "ui.panel.config.devices.esphome.setup_capability_infrared_description",
  radio: "ui.panel.config.devices.esphome.setup_capability_radio_description",
};

const isRemote = (id: ESPHomeCapabilityId): id is ESPHomeRemoteId =>
  id === "infrared" || id === "radio";

@customElement("dialog-esphome-device-setup")
class DialogESPHomeDeviceSetup extends DialogMixin<ESPHomeDeviceSetupDialogParams>(
  LitElement
) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n?: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean | undefined>({
    transformer: ({ themes }) => themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state()
  @consume({ context: apiContext, subscribe: true })
  private _api?: ContextType<typeof apiContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection?: ContextType<typeof connectionContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig?: ContextType<typeof configContext>;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities?: ContextType<typeof entitiesContext>;

  @state()
  @consume({ context: statesContext, subscribe: true })
  private _states?: ContextType<typeof statesContext>;

  @state()
  @consume({ context: configEntriesContext, subscribe: true })
  private _configEntries?: ContextType<typeof configEntriesContext>;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _devices?: ContextType<typeof devicesContext>;

  @state() private _zwaveFlows: DataEntryFlowProgress[] = [];

  @state() private _capabilities?: ESPHomeDeviceCapabilities;

  @state() private _wizard?: ESPHomeDeviceWizard;

  /** Last successful USB usage scan. Undefined until a scan completes. */
  @state() private _serialPorts?: SerialPortUsage[];

  @state() private _serialUsageError?: string;

  private _serialUsageRequest = 0;

  /** Empty until a scan succeeds. Failures keep the previous value. */
  @state() private _remoteConsumers: ESPHomeRemoteConsumers = {};

  private _remoteConsumersRequest = 0;

  @state() private _fetching = true;

  @state() private _error?: string;

  @state() private _view: SetupView = "checklist";

  @state() private _expanded?: ESPHomeCapabilityId;

  @state() private _installingAudio = false;

  @state() private _installStatus?: string;

  @state() private _switchingBluetooth = false;

  /** Switches we just set, until their state catches up. */
  @state() private _pendingSwitches: Readonly<Record<string, boolean>> = {};

  /** Bumps when the user leaves the audio flow, so an in-flight step stops. */
  private _audioFlowId = 0;

  private _loadStarted = false;

  private _openingMusicAssistantFlow = false;

  public disconnectedCallback() {
    this.params?.dialogClosedCallback?.();
    super.disconnectedCallback();
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (changedProps.has("_states")) {
      const oldStates = changedProps.get("_states") as typeof this._states;
      for (const entityId of Object.keys(this._pendingSwitches)) {
        if (this._states?.[entityId] !== oldStates?.[entityId]) {
          this._clearPendingSwitch(entityId);
        }
      }
    }
    if (
      !this._loadStarted &&
      this.params &&
      this._api &&
      this._i18n &&
      this._hassConfig
    ) {
      this._loadStarted = true;
      this._capabilities = this.params.capabilities;
      this._wizard = this.params.wizard;
      this._remoteConsumers = this.params.remoteConsumers ?? {};
      this._load();
    } else if (this._loadStarted && changedProps.has("_configEntries")) {
      if (this._capabilities?.serial_proxies.length) {
        this._refreshSerialPorts();
      }
      this._refreshRemoteConsumers();
    } else if (this._loadStarted && this._capabilities?.serial_proxies.length) {
      if (
        changedProps.has("_states") &&
        this._unavailableEntityCount(this._states) !==
          this._unavailableEntityCount(
            changedProps.get("_states") as ContextType<typeof statesContext>
          )
      ) {
        // The device reconnected or dropped, which changes its scanned ports
        this._refreshSerialPortsDebounced();
      }
    }
  }

  protected render() {
    if (!this.params || !this._i18n || !this._hassConfig) {
      return nothing;
    }

    return html`
      <ha-dialog open width="medium" .headerTitle=${this._dialogTitle()}>
        ${
          this._view !== "checklist"
            ? html`
                <ha-icon-button-prev
                  slot="headerNavigationIcon"
                  .label=${this._i18n.localize("ui.common.back")}
                  @click=${this._showChecklist}
                ></ha-icon-button-prev>
              `
            : nothing
        }
        ${this._renderContent()} ${this._renderFooter()}
      </ha-dialog>
    `;
  }

  private _renderContent() {
    if (this._fetching && !this._capabilities) {
      return html`
        <div class="loading">
          <ha-spinner></ha-spinner>
        </div>
      `;
    }

    if (this._error && !this._capabilities) {
      return html`<ha-alert alert-type="error">${this._error}</ha-alert>`;
    }

    if (!this._capabilities) {
      return nothing;
    }

    // Footer hides Install and Skip while this flag is set. Progress is the body.
    if (this._installingAudio || this._view === "audio-working") {
      return this._renderAudioWorking();
    }
    if (this._view === "audio-offer") {
      return this._renderAudioOffer();
    }
    if (this._view === "audio-protect") {
      return this._renderAudioProtect();
    }
    return this._renderChecklist();
  }

  private _renderChecklist() {
    const status = this._status();
    if (!status || !this._i18n) {
      return nothing;
    }
    const ids = getESPHomeSetupCapabilityIds(status);

    return html`
      <p class="intro">
        ${this._i18n.localize("ui.panel.config.devices.esphome.setup_intro", {
          count: ids.length,
        })}
      </p>
      ${
        this._error
          ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
          : nothing
      }
      ${
        this._serialUsageError
          ? html`<ha-alert alert-type="error"
              >${this._serialUsageError}</ha-alert
            >`
          : nothing
      }
      <div class="checklist">
        ${ids.map((id) => this._renderCapability(id, status[id]!))}
      </div>
    `;
  }

  private _renderCapability(
    id: ESPHomeCapabilityId,
    status: ESPHomeCapabilityStatus
  ) {
    const localize = this._i18n!.localize;
    const expanded = this._expanded === id;
    return html`
      <div
        class="check-item ${classMap({ open: expanded })}"
        style="--capability-accent: ${ESPHOME_CAPABILITY_ACCENTS[id]}"
      >
        <button
          type="button"
          class="check-head"
          data-capability=${id}
          aria-expanded=${expanded}
          @click=${this._toggleCapability}
        >
          <span class="icon-chip">
            <ha-svg-icon .path=${ESPHOME_CAPABILITY_ICONS[id]}></ha-svg-icon>
          </span>
          <span class="check-text">
            <span class="check-title">
              ${localize(ESPHOME_CAPABILITY_TITLE_KEYS[id])}
            </span>
            <span class="check-short">${this._shortText(id, status)}</span>
          </span>
          <span class="check-end">
            ${this._statusBadge(status)}
            <ha-svg-icon
              class="chevron ${classMap({ open: expanded })}"
              .path=${mdiChevronDown}
            ></ha-svg-icon>
          </span>
        </button>
        ${
          expanded
            ? html`
                <div class="check-body">
                  ${
                    id === "audio"
                      ? html`
                          <img
                            class="sendspin-lockup ${classMap({
                              dark: Boolean(this._darkMode),
                            })}"
                            alt=${localize(
                              "ui.panel.config.devices.esphome.setup_audio_sendspin"
                            )}
                            src="/static/images/sendspin-lockup.svg"
                          />
                        `
                      : nothing
                  }
                  <p>${localize(CAPABILITY_DESCRIPTION_KEYS[id])}</p>
                  ${id === "bluetooth" ? this._renderBluetoothActions() : nothing}
                  ${id === "audio" ? this._renderAudioActions(status) : nothing}
                  ${
                    id === "connectivity"
                      ? this._renderConnectivityActions(status)
                      : nothing
                  }
                  ${id === "serial" ? this._renderSerialPortList() : nothing}
                  ${
                    isRemote(id)
                      ? html`
                          <div class="actions">
                            <ha-button
                              appearance=${
                                status === "completed" ? "outlined" : "accent"
                              }
                              @click=${this._addRemoteDevice}
                            >
                              ${localize(
                                "ui.panel.config.devices.esphome.setup_add_device"
                              )}
                            </ha-button>
                          </div>
                        `
                      : nothing
                  }
                </div>
              `
            : nothing
        }
      </div>
    `;
  }

  /** A finished remote row names the devices it controls. */
  private _shortText(id: ESPHomeCapabilityId, status: ESPHomeCapabilityStatus) {
    const i18n = this._i18n!;
    const names =
      isRemote(id) && status === "completed" ? this._remoteNames(id) : [];
    if (names.length) {
      const listed =
        names.length > 2
          ? [
              names[0],
              i18n.localize(
                "ui.panel.config.devices.esphome.setup_remote_devices_more",
                { count: names.length - 1 }
              ),
            ]
          : names;
      return i18n.localize(
        "ui.panel.config.devices.esphome.setup_remote_devices",
        {
          count: names.length,
          names: formatListWithAnds(i18n.locale, listed),
        }
      );
    }
    return i18n.localize(CAPABILITY_SHORT_KEYS[id]);
  }

  /** The devices the remote controls, or their entries when they have none. */
  private _remoteNames(id: ESPHomeRemoteId): string[] {
    const devices = Object.values(this._devices ?? {});
    return (this._remoteEntries()[id] ?? []).flatMap((entryId) => {
      const entryDevices = devices.filter((device) =>
        device.config_entries.includes(entryId)
      );
      if (entryDevices.length) {
        return entryDevices.map((device) =>
          computeDeviceNameDisplay(device, this._i18n!.localize)
        );
      }
      const title = this._configEntries?.find(
        (entry) => entry.entry_id === entryId
      )?.title;
      return title ? [title] : [];
    });
  }

  private get _macAddress(): string | undefined {
    const deviceId = this.params?.deviceId;
    return deviceId
      ? this._devices?.[deviceId]?.connections.find(
          ([type]) => type === "mac"
        )?.[1]
      : undefined;
  }

  private _statusBadge(status: ESPHomeCapabilityStatus) {
    if (status !== "completed") {
      return nothing;
    }
    return this._checkBadge(
      this._i18n!.localize(
        "ui.panel.config.devices.esphome.setup_status_completed"
      )
    );
  }

  private _checkBadge(label: string) {
    return html`
      <span class="status-badge completed" role="img" aria-label=${label}>
        <ha-svg-icon .path=${mdiCheck}></ha-svg-icon>
      </span>
    `;
  }

  private _renderBluetoothActions() {
    const bluetoothSwitch = this._bluetoothSwitch();
    if (!bluetoothSwitch) {
      return nothing;
    }
    return html`
      <div class="actions">
        <ha-button
          appearance=${bluetoothSwitch.on ? "plain" : "accent"}
          .disabled=${this._switchingBluetooth}
          @click=${this._toggleBluetooth}
        >
          ${this._i18n!.localize(
            bluetoothSwitch.on
              ? "ui.panel.config.devices.esphome.setup_bluetooth_turn_off"
              : "ui.panel.config.devices.esphome.setup_bluetooth_turn_on"
          )}
        </ha-button>
      </div>
    `;
  }

  private _renderAudioActions(status: ESPHomeCapabilityStatus) {
    const localize = this._i18n!.localize;
    if (status === "completed") {
      if (!this._unpairedAccessSwitch()) {
        return nothing;
      }
      return html`
        <div class="actions">
          <ha-button appearance="outlined" @click=${this._showAudioProtect}>
            ${localize("ui.panel.config.devices.esphome.setup_manage_sendspin")}
          </ha-button>
        </div>
      `;
    }
    return html`
      <div class="actions">
        <ha-button @click=${this._startAudioFlow}>
          ${localize(
            "ui.panel.config.devices.esphome.setup_synchronized_audio"
          )}
        </ha-button>
      </div>
    `;
  }

  private _renderAudioOffer() {
    const localize = this._i18n!.localize;
    return html`
      <div class="ma-offer">
        <div class="ma-offer-head">
          <span class="audio-icon">
            <ha-domain-icon
              domain="music_assistant"
              brand-fallback
            ></ha-domain-icon>
          </span>
          <span class="audio-text">
            <span class="audio-name">
              ${localize(
                "ui.panel.config.devices.esphome.setup_audio_music_assistant"
              )}
            </span>
            <span class="audio-meta">
              ${localize("ui.panel.config.devices.esphome.setup_audio_byline")}
            </span>
          </span>
        </div>
        <p>
          ${localize("ui.panel.config.devices.esphome.setup_audio_offer_body")}
        </p>
        <div class="ma-benefits">
          ${this._renderBenefit(
            "ui.panel.config.devices.esphome.setup_audio_benefit_multiroom"
          )}
          ${this._renderBenefit(
            "ui.panel.config.devices.esphome.setup_audio_benefit_mix_and_match"
          )}
          ${this._renderBenefit(
            "ui.panel.config.devices.esphome.setup_audio_benefit_lossless"
          )}
        </div>
      </div>
    `;
  }

  private _renderAudioProtect() {
    const localize = this._i18n!.localize;
    const unpairedAccess = this._unpairedAccessSwitch();
    const label = localize(
      "ui.panel.config.devices.esphome.setup_protect_require_pairing_code"
    );
    return html`
      <div
        class="protect"
        style="--capability-accent: var(--light-green-color)"
      >
        <span class="icon-chip">
          <ha-svg-icon .path=${mdiShieldLock}></ha-svg-icon>
        </span>
        <h2>
          ${localize("ui.panel.config.devices.esphome.setup_protect_heading")}
        </h2>
        <p>${localize("ui.panel.config.devices.esphome.setup_protect_body")}</p>
        <ha-settings-row>
          <span slot="heading">${label}</span>
          <span slot="description">
            ${localize(
              "ui.panel.config.devices.esphome.setup_protect_require_pairing_code_description"
            )}
          </span>
          <ha-switch
            .checked=${live(unpairedAccess ? !unpairedAccess.on : false)}
            .disabled=${!unpairedAccess}
            .accessibleLabel=${label}
            haptic
            @change=${this._toggleRequirePairingCode}
          ></ha-switch>
        </ha-settings-row>
      </div>
    `;
  }

  private _renderBenefit(key: LocalizeKeys) {
    return html`
      <div class="ma-benefit">
        <ha-svg-icon .path=${mdiCheck}></ha-svg-icon>
        <span>${this._i18n!.localize(key)}</span>
      </div>
    `;
  }

  private _renderAudioWorking() {
    return html`
      <div class="audio-working">
        <ha-spinner></ha-spinner>
        ${this._installStatus ? html`<p>${this._installStatus}</p>` : nothing}
      </div>
    `;
  }

  private _renderFooter() {
    if (!this._i18n || !this._hassConfig) {
      return nothing;
    }
    const localize = this._i18n.localize;
    if (this._view === "audio-protect") {
      return html`
        <ha-dialog-footer slot="footer">
          <ha-button slot="primaryAction" @click=${this._showChecklist}>
            ${localize("ui.panel.config.devices.esphome.setup_finish")}
          </ha-button>
        </ha-dialog-footer>
      `;
    }
    if (this._view === "audio-offer" && !this._installingAudio) {
      const hassio = isComponentLoaded(this._hassConfig.config, "hassio");
      return html`
        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this._skipMusicAssistant}
          >
            ${localize("ui.panel.config.devices.esphome.setup_audio_skip")}
          </ha-button>
          ${
            hassio
              ? html`
                  <ha-button
                    slot="primaryAction"
                    @click=${this._setupMusicAssistant}
                  >
                    ${localize(
                      "ui.panel.config.devices.esphome.setup_install_music_assistant"
                    )}
                  </ha-button>
                `
              : html`
                  <ha-button
                    slot="primaryAction"
                    appearance="plain"
                    href=${MUSIC_ASSISTANT_DOCS_URL}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    ${localize(
                      "ui.panel.config.devices.esphome.setup_learn_more"
                    )}
                    <ha-svg-icon slot="end" .path=${mdiOpenInNew}></ha-svg-icon>
                  </ha-button>
                `
          }
        </ha-dialog-footer>
      `;
    }
    return nothing;
  }

  private _renderConnectivityActions(status: ESPHomeCapabilityStatus) {
    const localize = this._i18n!.localize;
    if (status === "completed") {
      const entry = this._zwaveJSEntry();
      if (!entry) {
        return nothing;
      }
      return html`
        <ul class="ports">
          <li>
            <span class="port-text">
              <span class="port-name">${entry.title}</span>
            </span>
            ${this._checkBadge(
              localize("ui.panel.config.devices.esphome.setup_zwave_configured")
            )}
          </li>
        </ul>
      `;
    }
    if (status === "not-started") {
      return html`
        <div class="actions">
          <ha-button
            appearance="outlined"
            href=${documentationUrl(this._hassConfig!, "/connect/zwa-2/")}
            target="_blank"
            rel="noreferrer noopener"
          >
            ${localize(
              "ui.panel.config.devices.esphome.setup_what_are_adapters"
            )}
            <ha-svg-icon slot="end" .path=${mdiOpenInNew}></ha-svg-icon>
          </ha-button>
        </div>
      `;
    }
    if (!isComponentLoaded(this._hassConfig!.config, "hassio")) {
      return html`
        <div class="actions">
          <ha-button
            appearance="plain"
            href=${documentationUrl(
              this._hassConfig!,
              "/integrations/zwave_js/"
            )}
            target="_blank"
            rel="noreferrer noopener"
          >
            ${localize("ui.panel.config.devices.esphome.setup_learn_more")}
            <ha-svg-icon slot="end" .path=${mdiOpenInNew}></ha-svg-icon>
          </ha-button>
        </div>
      `;
    }
    return html`
      <div class="actions">
        <ha-button @click=${this._setupZWave}>
          ${localize("ui.panel.config.devices.esphome.setup_zwave")}
        </ha-button>
      </div>
    `;
  }

  private _zwaveJSEntry() {
    const entryId = this._capabilities?.zwave_proxy.config_entry_id;
    if (!entryId || !this._configEntries) {
      return undefined;
    }
    return this._configEntries.find((entry) => entry.entry_id === entryId);
  }

  /**
   * Undefined when USB usage has not been loaded. A port of a connected device
   * is always in the scan, so a missing or absent port means it is offline.
   * Without the usb integration nothing is scanned, so a missing port says nothing.
   */
  private _serialPortUsage(url: string | null) {
    if (!this._serialPorts) {
      return undefined;
    }
    const usage = this._serialPorts.find((port) => port.device === url);
    return {
      consumers: usage?.consumers ?? [],
      offline: usage
        ? !usage.present
        : Boolean(
            this._hassConfig &&
            isComponentLoaded(this._hassConfig.config, "usb")
          ),
    };
  }

  private _renderSerialPortList() {
    const ports = this._capabilities?.serial_proxies ?? [];
    if (!ports.length) {
      return nothing;
    }
    const localize = this._i18n!.localize;
    return html`
      <ul class="ports">
        ${ports.map((port) => {
          const usage = this._serialPortUsage(port.url);
          const consumers = usage?.consumers;
          return html`
            <li>
              <span class="port-text">
                <span class="port-name">${port.name}</span>
                ${
                  port.port_type
                    ? html`<span class="port-type"
                        >${this._serialPortTypeLabel(port.port_type)}</span
                      >`
                    : nothing
                }
                ${
                  consumers?.length
                    ? html`<span class="port-type">
                        ${consumers.map((consumer) => consumer.title).join(", ")}
                      </span>`
                    : nothing
                }
              </span>
              ${
                usage === undefined
                  ? nothing
                  : usage.offline
                    ? html`
                        <span class="chip">
                          ${localize(
                            "ui.panel.config.devices.esphome.setup_serial_offline"
                          )}
                        </span>
                      `
                    : usage.consumers.length
                      ? this._checkBadge(
                          localize(
                            "ui.panel.config.devices.esphome.setup_serial_configured"
                          )
                        )
                      : html`
                          <ha-button size="s" @click=${this._setupSerialPort}>
                            ${localize(
                              "ui.panel.config.devices.esphome.setup_action"
                            )}
                          </ha-button>
                        `
              }
            </li>
          `;
        })}
      </ul>
    `;
  }

  private _addRemoteDevice = (ev: Event) => {
    ev.stopPropagation();
    showAddIntegrationDialog(this);
  };

  private _setupSerialPort = async (ev: Event) => {
    ev.stopPropagation();
    if (!this._api) {
      return;
    }
    const domains = await listSerialIntegrations(this._api).catch(
      () => undefined
    );
    if (!this.isConnected) {
      return;
    }
    showAddIntegrationDialog(
      this,
      domains ? { integrationFilter: { domains } } : undefined
    );
  };

  private _dialogTitle(): string {
    const localize = this._i18n!.localize;
    if (this._installingAudio || this._view === "audio-working") {
      return localize(ESPHOME_CAPABILITY_TITLE_KEYS.audio);
    }
    if (this._view === "audio-offer") {
      return localize(
        "ui.panel.config.devices.esphome.setup_audio_offer_title"
      );
    }
    if (this._view === "audio-protect") {
      return localize("ui.panel.config.devices.esphome.setup_protect_title");
    }
    return localize("ui.panel.config.devices.esphome.setup_title");
  }

  private _status(): ESPHomeSetupStatus | undefined {
    if (!this.params || !this._capabilities || !this._hassConfig) {
      return undefined;
    }
    const audio = this._audioControls();
    const status = deriveESPHomeSetupStatus(this._capabilities, {
      bluetoothEnabled: this._bluetoothSwitch()?.on,
      mediaPlayerSupported:
        Boolean(this.params.mediaPlayerSupported) || audio.supported,
      sendspinSupported: Boolean(audio.sendspinEntityId),
      sendspinEnabled: this._sendspinIsOn(audio),
      musicAssistantConfigured: isMusicAssistantConfigured(this._configEntries),
      serialConfigured:
        this._serialPorts === undefined
          ? undefined
          : isESPHomeSerialConfigured(
              this._capabilities.serial_proxies,
              this._serialPorts
            ),
      zwaveFlowInProgress:
        findESPHomeZWaveFlow(this._zwaveFlows, this._macAddress) !== undefined,
      remoteEntries: this._remoteEntries(),
    });
    // A failed scan left no usage data. Keep the row, but do not show
    // Configured or Set up from that missing result.
    if (
      this._serialUsageError &&
      this._capabilities.serial_proxies.length > 0 &&
      this._serialPorts === undefined
    ) {
      status.serial = "not-started";
    }
    return status;
  }

  private async _load() {
    if (!this.params || !this._api || !this._i18n) {
      return;
    }
    this._fetching = true;
    this._error = undefined;
    const remoteConsumers = this._refreshRemoteConsumers();
    try {
      const [capabilities, wizard] = await Promise.all([
        fetchESPHomeDeviceCapabilities(this._api, this.params.deviceId),
        fetchESPHomeDeviceWizard(this._api, this.params.deviceId),
      ]);
      if (!this.isConnected) {
        return;
      }
      this._capabilities = capabilities;
      this._wizard = wizard;
      if (capabilities.zwave_proxy.supported) {
        await this._refreshZWaveFlows();
        if (!this.isConnected) {
          return;
        }
      }
      await Promise.all([this._refreshSerialPorts(), remoteConsumers]);
      if (!this.isConnected) {
        return;
      }
      const status = this._status();
      if (status && this._expanded === undefined) {
        this._expanded =
          getESPHomeSetupCapabilityIds(status).find(
            (id) => status[id] !== "completed"
          ) ?? getESPHomeSetupCapabilityIds(status)[0];
      }
    } catch (err: unknown) {
      this._error =
        getWsErrorMessage(err) ??
        this._i18n.localize(
          "ui.panel.config.devices.esphome.setup_error_capabilities"
        );
    } finally {
      this._fetching = false;
    }
  }

  private async _readSerialUsage(
    capabilities: ESPHomeDeviceCapabilities
  ): Promise<
    { ok: true; ports: SerialPortUsage[] } | { ok: false; error: unknown }
  > {
    if (
      !capabilities.serial_proxies.length ||
      !this._api ||
      !this._hassConfig ||
      !isComponentLoaded(this._hassConfig.config, "usb")
    ) {
      return { ok: true, ports: [] };
    }
    try {
      return { ok: true, ports: await listSerialPortsWithUsage(this._api) };
    } catch (err: unknown) {
      return { ok: false, error: err };
    }
  }

  /** ESPHome marks the entities of a disconnected device unavailable. */
  private _unavailableEntityCount(
    states: ContextType<typeof statesContext> | undefined
  ): number {
    if (!this.params || !this._entities || !states) {
      return 0;
    }
    const deviceId = this.params.deviceId;
    return Object.values(this._entities).filter(
      (entity) =>
        entity.device_id === deviceId &&
        states[entity.entity_id]?.state === UNAVAILABLE
    ).length;
  }

  private _refreshSerialPortsDebounced = debounce(() => {
    if (this.isConnected) {
      this._refreshSerialPorts();
    }
  }, 1000);

  private async _refreshSerialPorts() {
    const capabilities = this._capabilities;
    if (!capabilities) {
      return;
    }
    const request = ++this._serialUsageRequest;
    const result = await this._readSerialUsage(capabilities);
    if (
      request !== this._serialUsageRequest ||
      !this.isConnected ||
      this._capabilities !== capabilities
    ) {
      return;
    }
    if (!result.ok) {
      this._serialUsageError =
        getWsErrorMessage(result.error) ??
        this._i18n!.localize("ui.panel.config.serial.loading_error");
      return;
    }
    this._serialUsageError = undefined;
    this._serialPorts = result.ports;
  }

  private _remoteEntries(): ESPHomeRemoteEntries {
    if (!this.params) {
      return {};
    }
    return getESPHomeRemoteEntries(
      this.params.deviceId,
      this._entities ? Object.values(this._entities) : [],
      this._states ?? {},
      this._remoteConsumers
    );
  }

  private async _refreshRemoteConsumers() {
    if (
      !this._api ||
      !this._hassConfig ||
      !Object.keys(this._remoteEntries()).length
    ) {
      return;
    }
    const request = ++this._remoteConsumersRequest;
    try {
      const consumers = await fetchESPHomeRemoteConsumers(
        this._api,
        this._hassConfig.config
      );
      if (request === this._remoteConsumersRequest && this.isConnected) {
        this._remoteConsumers = consumers;
      }
    } catch {
      // Keep the last list.
    }
  }

  private _toggleCapability(ev: HASSDomCurrentTargetEvent<HTMLButtonElement>) {
    const capability = ev.currentTarget.dataset
      .capability as ESPHomeCapabilityId;
    this._expanded = this._expanded === capability ? undefined : capability;
  }

  private _showChecklist = () => {
    this._audioFlowId += 1;
    this._view = "checklist";
    this._installingAudio = false;
    this._installStatus = undefined;
    this._error = undefined;
  };

  private _bluetoothSwitch() {
    return getESPHomeSwitch(
      getESPHomeWizardSwitches(this._wizard).bluetooth,
      this._states ?? {}
    );
  }

  private _toggleBluetooth = async (ev: Event) => {
    ev.stopPropagation();
    const bluetoothSwitch = this._bluetoothSwitch();
    if (!bluetoothSwitch || !this._api) {
      return;
    }
    this._switchingBluetooth = true;
    try {
      await this._api.callService(
        "switch",
        bluetoothSwitch.on ? "turn_off" : "turn_on",
        { entity_id: bluetoothSwitch.entityId }
      );
    } catch {
      // callService already shows the failure toast.
    } finally {
      this._switchingBluetooth = false;
    }
  };

  private _audioControls(): ESPHomeAudioControls {
    if (!this.params) {
      return { supported: false };
    }
    return getESPHomeAudioControls(
      this.params.deviceId,
      this._entities ? Object.values(this._entities) : [],
      this._states ?? {},
      getESPHomeWizardSwitches(this._wizard).sendspin
    );
  }

  private _serialPortTypeLabel(portType: string): string {
    const key = SERIAL_PORT_TYPE_LABELS[portType as ESPHomeSerialPortType];
    return key ? this._i18n!.localize(key) : portType;
  }

  private _sendspinIsOn(audio: ESPHomeAudioControls): boolean | undefined {
    const pending = audio.sendspinEntityId
      ? this._pendingSwitches[audio.sendspinEntityId]
      : undefined;
    return pending ?? audio.sendspinOn;
  }

  /** On lets anyone on the network stream without a pairing code. */
  private _unpairedAccessSwitch() {
    const unpairedAccess = getESPHomeSwitch(
      getESPHomeWizardSwitches(this._wizard).sendspinUnpairedAccess,
      this._states ?? {}
    );
    return (
      unpairedAccess && {
        ...unpairedAccess,
        on: this._pendingSwitches[unpairedAccess.entityId] ?? unpairedAccess.on,
      }
    );
  }

  private _showAudioProtect = (ev: Event) => {
    ev.stopPropagation();
    this._view = "audio-protect";
  };

  private _toggleRequirePairingCode = (
    ev: HASSDomCurrentTargetEvent<HaSwitch>
  ) => {
    const unpairedAccess = this._unpairedAccessSwitch();
    if (!unpairedAccess || !this._api) {
      return;
    }
    void this._setSwitch(unpairedAccess.entityId, !ev.currentTarget.checked);
  };

  /** Shows the new state right away, like ha-entity-toggle. */
  private async _setSwitch(entityId: string, on: boolean): Promise<boolean> {
    const stateBefore = this._states?.[entityId];
    this._pendingSwitches = { ...this._pendingSwitches, [entityId]: on };
    try {
      await this._api!.callService("switch", on ? "turn_on" : "turn_off", {
        entity_id: entityId,
      });
    } catch {
      // callService already shows the failure toast.
      this._clearPendingSwitch(entityId);
      return false;
    }
    window.setTimeout(() => {
      if (
        this._pendingSwitches[entityId] === on &&
        this._states?.[entityId] === stateBefore
      ) {
        this._clearPendingSwitch(entityId);
      }
    }, SWITCH_RESYNC_MS);
    return true;
  }

  private _clearPendingSwitch(entityId: string) {
    const pending = { ...this._pendingSwitches };
    delete pending[entityId];
    this._pendingSwitches = pending;
  }

  private _audioFlowCurrent(flowId: number): boolean {
    return this.isConnected && this._audioFlowId === flowId;
  }

  private _startAudioFlow = (ev: Event) => {
    ev.stopPropagation();
    if (!isMusicAssistantConfigured(this._configEntries)) {
      this._view = "audio-offer";
      return;
    }
    void this._continueAfterMusicAssistant(this._audioFlowId);
  };

  private _skipMusicAssistant = (ev: Event) => {
    ev.stopPropagation();
    void this._continueAfterMusicAssistant(this._audioFlowId);
  };

  /**
   * After Music Assistant is installed or skipped, turn Sendspin on, then
   * offer a pairing code.
   */
  private async _continueAfterMusicAssistant(flowId: number) {
    if (!this._audioFlowCurrent(flowId)) {
      return;
    }
    const audio = this._audioControls();
    if (audio.sendspinEntityId && this._sendspinIsOn(audio) === false) {
      const enabled = await this._enableSendspin(
        flowId,
        audio.sendspinEntityId
      );
      if (!enabled || !this._audioFlowCurrent(flowId)) {
        return;
      }
    }
    if (!this._audioFlowCurrent(flowId)) {
      return;
    }
    this._view = this._unpairedAccessSwitch() ? "audio-protect" : "checklist";
    this._installStatus = undefined;
  }

  private async _enableSendspin(
    flowId: number,
    entityId: string
  ): Promise<boolean> {
    if (!this._api || !this._i18n || !this._audioFlowCurrent(flowId)) {
      return false;
    }
    this._view = "audio-working";
    this._installingAudio = true;
    this._installStatus = this._i18n.localize(
      "ui.panel.config.devices.esphome.setup_enabling_sendspin"
    );
    const enabled = await this._setSwitch(entityId, true);
    if (!this._audioFlowCurrent(flowId)) {
      return false;
    }
    this._installingAudio = false;
    if (!enabled) {
      this._view = "checklist";
      this._installStatus = undefined;
    }
    return enabled;
  }

  /** The integration's config flow installs and starts the Music Assistant app. */
  private _setupMusicAssistant = async (ev: Event) => {
    ev.stopPropagation();
    if (this._openingMusicAssistantFlow) {
      return;
    }
    const flowId = this._audioFlowId;
    // The flow dialog only covers this button once its chunk has loaded
    this._openingMusicAssistantFlow = true;
    try {
      await loadConfigFlowDialog();
    } finally {
      this._openingMusicAssistantFlow = false;
    }
    if (!this._audioFlowCurrent(flowId) || this._view !== "audio-offer") {
      return;
    }
    showConfigFlowDialog(this, {
      startFlowHandler: "music_assistant",
      dialogClosedCallback: ({ entryId }) => {
        if (entryId) {
          void this._continueAfterMusicAssistant(flowId);
        }
      },
    });
  };

  private async _refreshZWaveFlows() {
    if (!this._connection) {
      return;
    }
    try {
      const flows = await fetchConfigFlowInProgress(
        this._connection.connection
      );
      this._zwaveFlows = flows.filter((flow) => flow.handler === "zwave_js");
    } catch {
      // Keep the last list.
    }
  }

  private async _setupZWave(ev: Event) {
    ev.stopPropagation();
    if (!this._connection || !this._capabilities || !this._i18n) {
      return;
    }
    let flows: DataEntryFlowProgress[];
    try {
      flows = await fetchConfigFlowInProgress(this._connection.connection);
    } catch {
      if (this.isConnected) {
        this._error = this._i18n.localize(
          "ui.panel.config.devices.esphome.setup_error_zwave"
        );
      }
      return;
    }
    if (!this.isConnected) {
      return;
    }
    const flow = findESPHomeZWaveFlow(flows, this._macAddress);
    if (!flow) {
      this._error = this._i18n.localize(
        "ui.panel.config.devices.esphome.setup_error_zwave"
      );
      return;
    }
    this._error = undefined;
    showConfigFlowDialog(this, {
      continueFlowId: flow.flow_id,
      dialogClosedCallback: () => {
        this._load();
      },
    });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        .loading {
          display: flex;
          justify-content: center;
          padding: var(--ha-space-8);
        }
        .intro,
        .install-status,
        .check-body p {
          margin: 0 0 var(--ha-space-4);
          color: var(--secondary-text-color);
          line-height: var(--ha-line-height-normal);
        }
        .checklist {
          display: flex;
          flex-direction: column;
          gap: var(--ha-space-2);
        }
        .check-item {
          border: 1px solid var(--divider-color);
          border-radius: var(--ha-border-radius-md);
          overflow: hidden;
        }
        .check-item.open {
          border-color: color-mix(
            in srgb,
            var(--primary-text-color) 20%,
            transparent
          );
        }
        .check-head {
          display: flex;
          align-items: center;
          gap: var(--ha-space-4);
          width: 100%;
          min-height: 64px;
          margin: 0;
          padding: var(--ha-space-3);
          border: 0;
          background: transparent;
          color: inherit;
          font: inherit;
          text-align: start;
          cursor: pointer;
        }
        .check-head:hover {
          background: color-mix(
            in srgb,
            var(--primary-text-color) 4%,
            transparent
          );
        }
        .check-head:focus-visible {
          outline: var(--ha-focus-ring, 2px solid var(--primary-color));
          outline-offset: -2px;
        }
        .icon-chip {
          position: relative;
          display: flex;
          flex-shrink: 0;
          align-items: center;
          justify-content: center;
          width: 40px;
          height: 40px;
          border-radius: var(--ha-border-radius-circle);
          color: var(--capability-accent);
        }
        .icon-chip::before {
          content: "";
          position: absolute;
          inset: 0;
          border-radius: inherit;
          background-color: var(--capability-accent);
          opacity: 0.12;
        }
        .icon-chip ha-svg-icon {
          position: relative;
          --mdc-icon-size: 22px;
        }
        .check-text {
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
          flex: 1;
        }
        .check-title {
          font-size: var(--ha-font-size-m);
          font-weight: var(--ha-font-weight-normal);
          line-height: var(--ha-line-height-condensed);
        }
        .check-short {
          font-size: var(--ha-font-size-s);
          color: var(--secondary-text-color);
          line-height: var(--ha-line-height-condensed);
        }
        .check-end {
          display: flex;
          flex-shrink: 0;
          align-items: center;
          gap: var(--ha-space-2);
        }
        .status-badge {
          display: flex;
          flex-shrink: 0;
          align-items: center;
          justify-content: center;
          width: 24px;
          height: 24px;
          border-radius: var(--ha-border-radius-circle);
          background: var(--success-color);
          color: var(--ha-color-on-success-loud);
        }
        .status-badge ha-svg-icon,
        .chevron {
          --mdc-icon-size: 16px;
        }
        .chevron {
          color: var(--secondary-text-color);
          transition: transform var(--ha-animation-duration-fast) ease;
        }
        .chevron.open {
          transform: rotate(180deg);
        }
        .check-body {
          display: flex;
          flex-direction: column;
          gap: var(--ha-space-3);
          padding: 0 var(--ha-space-3) var(--ha-space-3);
          padding-inline-start: calc(
            var(--ha-space-3) + 40px + var(--ha-space-4)
          );
        }
        .check-body p {
          margin: 0;
        }
        .actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: var(--ha-space-2);
        }
        ha-dialog-footer > ha-button[slot="secondaryAction"] {
          margin-inline-end: auto;
        }
        .audio-icon {
          display: flex;
          flex-shrink: 0;
          align-items: center;
          justify-content: center;
          width: 32px;
          height: 32px;
        }
        .audio-icon ha-svg-icon,
        .audio-icon ha-domain-icon {
          --mdc-icon-size: 28px;
          width: 28px;
          height: 28px;
        }
        .audio-text {
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
          flex: 1;
        }
        .audio-name {
          font-size: var(--ha-font-size-m);
          font-weight: var(--ha-font-weight-medium);
        }
        .audio-meta {
          font-size: var(--ha-font-size-s);
          color: var(--secondary-text-color);
        }
        .chip {
          display: inline-flex;
          flex-shrink: 0;
          align-items: center;
          height: 22px;
          padding: 0 9px;
          border-radius: var(--ha-border-radius-pill);
          font-size: var(--ha-font-size-xs);
          font-weight: var(--ha-font-weight-medium);
          line-height: 1;
          background: var(--ha-color-fill-neutral-normal-resting);
          color: var(--primary-text-color);
        }
        .ma-offer {
          display: flex;
          flex-direction: column;
          gap: var(--ha-space-4);
        }
        .ma-offer-head {
          display: flex;
          align-items: center;
          gap: var(--ha-space-3);
        }
        .ma-offer p,
        .audio-working p {
          margin: 0;
          color: var(--secondary-text-color);
          font-size: var(--ha-font-size-s);
          line-height: var(--ha-line-height-normal);
        }
        .audio-working {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--ha-space-4);
          padding: var(--ha-space-10) 0;
        }
        .sendspin-lockup {
          display: block;
          height: 26px;
          width: auto;
          max-width: 100%;
          align-self: start;
          object-fit: contain;
          object-position: left center;
        }
        .sendspin-lockup.dark {
          filter: invert(1) hue-rotate(180deg);
        }
        .ma-benefits {
          display: flex;
          flex-direction: column;
          gap: 9px;
        }
        .ma-benefit {
          display: flex;
          align-items: center;
          gap: var(--ha-space-3);
          font-size: var(--ha-font-size-s);
          color: var(--primary-text-color);
        }
        .ma-benefit ha-svg-icon {
          flex-shrink: 0;
          color: var(--light-green-color);
          --mdc-icon-size: 16px;
        }
        .ports {
          display: flex;
          flex-direction: column;
          gap: var(--ha-space-2);
          margin: 0 0 var(--ha-space-4);
          padding: 0;
          list-style: none;
        }
        .ports li {
          display: flex;
          align-items: center;
          gap: var(--ha-space-3);
          padding: var(--ha-space-3);
          border: 1px solid var(--divider-color);
          border-radius: var(--ha-border-radius-lg);
          background: var(--card-background-color);
        }
        .port-text {
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
          flex: 1;
        }
        .port-name {
          font-size: var(--ha-font-size-m);
          font-weight: var(--ha-font-weight-medium);
        }
        .port-type {
          color: var(--secondary-text-color);
          font-size: var(--ha-font-size-s);
        }
        .ports ha-button {
          flex-shrink: 0;
        }
        .protect {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--ha-space-4);
          text-align: center;
        }
        .protect .icon-chip {
          width: 64px;
          height: 64px;
        }
        .protect .icon-chip ha-svg-icon {
          --mdc-icon-size: 32px;
        }
        .protect h2 {
          margin: 0;
          font-size: var(--ha-font-size-xl);
          font-weight: var(--ha-font-weight-medium);
          line-height: var(--ha-line-height-condensed);
        }
        .protect p {
          margin: 0;
          color: var(--secondary-text-color);
          line-height: var(--ha-line-height-normal);
        }
        .protect ha-settings-row {
          align-self: stretch;
          border: 1px solid var(--divider-color);
          border-radius: var(--ha-border-radius-lg);
          text-align: start;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-esphome-device-setup": DialogESPHomeDeviceSetup;
  }
}
