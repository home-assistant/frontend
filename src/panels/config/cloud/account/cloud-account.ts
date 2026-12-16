import { mdiDeleteForever, mdiDotsVertical, mdiDownload } from "@mdi/js";
import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import type { PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators";
import { isComponentLoaded } from "../../../../common/config/is_component_loaded";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../common/decorators/transform";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { debounce } from "../../../../common/util/debounce";
import "../../../../components/ha-dropdown";
import "../../../../components/ha-dropdown-item";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-svg-icon";
import type { HaDropdownSelectEvent } from "../../../../components/ha-dropdown";
import type { BackupConfig } from "../../../../data/backup";
import { fetchBackupConfig } from "../../../../data/backup";
import type {
  CloudStatusLoggedIn,
  SubscriptionInfo,
} from "../../../../data/cloud";
import {
  cloudLogout,
  completeCloudOnboarding,
  fetchCloudSubscriptionInfo,
  ONBOARDING_ITEMS,
} from "../../../../data/cloud";
import {
  apiContext,
  configContext,
  connectionContext,
} from "../../../../data/context";
import type { Webhook } from "../../../../data/webhook";
import { fetchWebhooks } from "../../../../data/webhook";
import { showConfirmationDialog } from "../../../../dialogs/generic/show-dialog-box";
import "../../../../layouts/hass-subpage";
import { haStyle } from "../../../../resources/styles";
import type {
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantConnection,
} from "../../../../types";
import "./cloud-account-onboarding";
import "./cloud-account-overview";
import {
  onboardingComplete,
  onboardingPanelCompleted,
} from "./cloud-account-status";
import { showCloudOnboardingDialog } from "./show-dialog-cloud-onboarding";
import { showSupportPackageDialog } from "./show-dialog-cloud-support-package";
import { confirmDeleteCloudData } from "../delete-cloud-data";

@customElement("cloud-account")
export class CloudAccount extends LitElement {
  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public cloudStatus!: CloudStatusLoggedIn;

  @state() private _subscription?: SubscriptionInfo;

  @state() private _backupConfig?: BackupConfig;

  @state() private _webhooks?: Webhook[];

  // Whether the async backup config fetch has finished (regardless of outcome).
  // Used to avoid flashing the onboarding card in and out before we know the
  // backup state — see _showOnboarding.
  @state() private _backupConfigChecked = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection | undefined>({
    transformer: (value) => value?.connection,
  })
  private _connection?: Connection;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  private _unsubs?: Promise<UnsubscribeFunc>[];

  private _googleCheck = debounce(
    () => {
      if (this.cloudStatus && !this.cloudStatus.google_registered) {
        fireEvent(this, "ha-refresh-cloud-status");
      }
    },
    10000,
    true
  );

  protected render() {
    return html`
      <hass-subpage
        .narrow=${this.narrow}
        back-path="/config"
        header="Home Assistant Link"
      >
        <ha-dropdown slot="toolbar-icon" @wa-select=${this._handleMenuAction}>
          <ha-icon-button
            slot="trigger"
            .label=${this._localize("ui.common.menu")}
            .path=${mdiDotsVertical}
          ></ha-icon-button>

          <ha-dropdown-item value="reset">
            ${this._localize("ui.panel.config.cloud.account.reset_cloud_data")}
            <ha-svg-icon slot="icon" .path=${mdiDeleteForever}></ha-svg-icon>
          </ha-dropdown-item>
          <ha-dropdown-item value="download">
            ${this._localize(
              "ui.panel.config.cloud.account.download_support_package"
            )}
            <ha-svg-icon slot="icon" .path=${mdiDownload}></ha-svg-icon>
          </ha-dropdown-item>
        </ha-dropdown>
        <div class="content">
          ${
            this._showOnboarding
              ? html`
                  <cloud-account-onboarding
                    .cloudStatus=${this.cloudStatus}
                    .backupConfig=${this._backupConfig}
                    @cloud-open-onboarding=${this._openOnboardingDialog}
                  ></cloud-account-onboarding>
                `
              : nothing
          }
          <cloud-account-overview
            .cloudStatus=${this.cloudStatus}
            .subscription=${this._subscription}
            .backupConfig=${this._backupConfig}
            .webhooks=${this._webhooks}
            @cloud-sign-out=${this._signOut}
          ></cloud-account-overview>
        </div>
      </hass-subpage>
    `;
  }

  private get _onboarded(): boolean {
    return (
      this.cloudStatus.onboarding_completed ||
      this.cloudStatus.onboarding_postponed
    );
  }

  private get _showOnboarding(): boolean {
    if (!this.cloudStatus.active_subscription) {
      return false;
    }

    if (this._onboarded) {
      return false;
    }

    if (!this._backupConfigChecked && this._nonBackupStepsComplete) {
      return false;
    }

    // Hide once every step is set up (see _syncOnboardedItems, which records the
    // completed items on the backend). The setup dialog lives at the document
    // level (see _openOnboardingDialog), so it survives this card unmounting.
    return !onboardingComplete(this.cloudStatus, this._backupConfig);
  }

  private _openOnboardingDialog() {
    showCloudOnboardingDialog(this, {
      cloudStatus: this.cloudStatus,
      backupConfig: this._backupConfig,
      // The dialog keeps its own copy live; this refreshes the page behind it.
      onChanged: () => {
        fireEvent(this, "ha-refresh-cloud-status");
        this._fetchBackupConfig();
      },
    });
  }

  private get _nonBackupStepsComplete(): boolean {
    return (
      onboardingPanelCompleted("remote", this.cloudStatus) &&
      onboardingPanelCompleted("voice", this.cloudStatus) &&
      onboardingPanelCompleted("streaming", this.cloudStatus)
    );
  }

  firstUpdated() {
    this._fetchSubscriptionInfo();
    this._fetchBackupConfig();
    this._fetchWebhooks();
  }

  public connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated) {
      this._subscribe();
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribe();
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (changedProps.has("_connection")) {
      this._unsubscribe();
      this._subscribe();
    }
    if (changedProps.has("cloudStatus") || changedProps.has("_backupConfig")) {
      this._syncOnboardedItems();
    }
  }

  private async _syncOnboardedItems() {
    if (!this.cloudStatus.active_subscription) {
      return;
    }

    const onboarded = this.cloudStatus.prefs.onboarded_items;
    const toComplete = ONBOARDING_ITEMS.filter(
      (item) =>
        !onboarded.includes(item) &&
        onboardingPanelCompleted(item, this.cloudStatus, this._backupConfig)
    );

    if (toComplete.length === 0) {
      return;
    }

    try {
      await completeCloudOnboarding(this._api.callWS, toComplete);
      fireEvent(this, "ha-refresh-cloud-status");
    } catch {
      // Best effort; retried on the next status refresh.
    }
  }

  private _subscribe() {
    if (this._unsubs || !this._connection || !this.isConnected) {
      return;
    }
    this._unsubs = [
      this._connection.subscribeEvents(() => {
        if (!this.cloudStatus?.alexa_registered) {
          fireEvent(this, "ha-refresh-cloud-status");
        }
      }, "alexa_smart_home"),
      ...[
        "google_assistant_command",
        "google_assistant_query",
        "google_assistant_sync",
      ].map((eventType) =>
        this._connection!.subscribeEvents(this._googleCheck, eventType)
      ),
    ];
  }

  private _unsubscribe() {
    this._unsubs?.forEach((unsub) => unsub.then((unsubFunc) => unsubFunc()));
    this._unsubs = undefined;
  }

  private async _fetchSubscriptionInfo() {
    this._subscription = await fetchCloudSubscriptionInfo(this._api.callWS);
    if (
      this._subscription.provider &&
      this.cloudStatus &&
      this.cloudStatus.cloud !== "connected"
    ) {
      fireEvent(this, "ha-refresh-cloud-status");
    }
  }

  private async _fetchBackupConfig() {
    if (!isComponentLoaded(this._hassConfig.config, "backup")) {
      this._backupConfigChecked = true;
      return;
    }
    try {
      const result = await fetchBackupConfig(this._api.callWS);
      this._backupConfig = result.config;
    } catch {
      // Best effort; leave the backup status unknown.
    } finally {
      this._backupConfigChecked = true;
    }
  }

  private async _fetchWebhooks() {
    if (!isComponentLoaded(this._hassConfig.config, "webhook")) {
      return;
    }
    try {
      this._webhooks = await fetchWebhooks(this._api.callWS);
    } catch {
      // Best effort; leave the webhook count at zero.
    }
  }

  private async _signOut() {
    showConfirmationDialog(this, {
      text: this._localize("ui.panel.config.cloud.account.sign_out_confirm"),
      confirmText: this._localize("ui.common.yes"),
      dismissText: this._localize("ui.common.no"),
      confirm: () => this._logoutFromCloud(),
    });
  }

  private async _logoutFromCloud() {
    await cloudLogout(this._api.callApi);
    fireEvent(this, "ha-refresh-cloud-status");
  }

  private _handleMenuAction(ev: HaDropdownSelectEvent) {
    const value = ev.detail.item.value;
    switch (value) {
      case "reset":
        this._deleteCloudData();
        break;
      case "download":
        this._downloadSupportPackage();
        break;
    }
  }

  private async _deleteCloudData() {
    await confirmDeleteCloudData(
      this,
      this._localize,
      this._api.callApi,
      this._api.callWS,
      { signOutFirst: true }
    );
  }

  private async _downloadSupportPackage() {
    showSupportPackageDialog(this);
  }

  static get styles() {
    return [
      haStyle,
      css`
        .content {
          padding: var(--ha-space-7) var(--ha-content-gutter) 0;
          padding-bottom: calc(
            var(--safe-area-inset-bottom) + var(--ha-space-6)
          );
          max-width: var(--ha-content-width-narrow);
          margin: 0 auto;
          gap: var(--ha-space-6);
          display: flex;
          flex-direction: column;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "cloud-account": CloudAccount;
  }
}
