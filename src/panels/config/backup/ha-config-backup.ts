import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { transform } from "../../../common/decorators/transform";
import { debounce } from "../../../common/util/debounce";
import type {
  BackupAgent,
  BackupConfig,
  BackupInfo,
} from "../../../data/backup";
import {
  compareAgents,
  fetchBackupAgentsInfo,
  fetchBackupConfig,
  fetchBackupInfo,
} from "../../../data/backup";
import type { ManagerStateEvent } from "../../../data/backup_manager";
import {
  DEFAULT_MANAGER_STATE,
  subscribeBackupEvents,
} from "../../../data/backup_manager";
import type { CloudStatus } from "../../../data/cloud";
import { subscribeConfigEntries } from "../../../data/config_entries";
import { apiContext, connectionContext } from "../../../data/context";
import type { RouterOptions } from "../../../layouts/hass-router-page";
import { HassRouterPage } from "../../../layouts/hass-router-page";
import type { HomeAssistantApi, HomeAssistantConnection } from "../../../types";
import { showToast } from "../../../util/toast";
import "./ha-config-backup-backups";
import "./ha-config-backup-overview";

declare global {
  interface HASSDomEvents {
    "ha-refresh-backup-info": undefined;
    "ha-refresh-backup-config": undefined;
    "ha-refresh-backup-agents": undefined;
  }
}

@customElement("ha-config-backup")
class HaConfigBackup extends HassRouterPage {
  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @property({ type: Boolean }) public narrow = false;

  @state() private _manager: ManagerStateEvent = DEFAULT_MANAGER_STATE;

  @state() private _info?: BackupInfo;

  @state() private _agents: BackupAgent[] = [];

  @state() private _fetching = false;

  @state() private _config?: BackupConfig;

  @state() private _uploadProgress: Record<
    string,
    { uploaded_bytes: number; total_bytes: number }
  > = {};

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection | undefined>({
    transformer: (value) => value?.connection,
  })
  private _connection?: Connection;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  private _unsubs?: Promise<UnsubscribeFunc>[];

  private _debouncedFetchBackupAgents = debounce(
    () => this._fetchBackupAgents(),
    500,
    false
  );

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this._fetchAll();
    this.addEventListener("ha-refresh-backup-info", () => {
      this._fetchBackupInfo();
    });
    this.addEventListener("ha-refresh-backup-config", () => {
      this._fetchBackupConfig();
    });
    this.addEventListener("ha-refresh-backup-agents", () => {
      this._fetchBackupAgents();
    });
  }

  private _fetchAll() {
    this._fetching = true;
    Promise.all([
      this._fetchBackupInfo(),
      this._fetchBackupConfig(),
      this._fetchBackupAgents(),
    ]).finally(() => {
      this._fetching = false;
    });
  }

  public connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated) {
      this._fetchBackupInfo();
      this._fetchBackupConfig();
      this._fetchBackupAgents();
      this._subscribe();
    }
  }

  public disconnectedCallback() {
    this._debouncedFetchBackupAgents.cancel();
    this._unsubscribe();
    super.disconnectedCallback();
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (changedProps.has("_connection")) {
      this._unsubscribe();
      this._subscribe();
    }
  }

  private async _fetchBackupInfo() {
    this._info = await fetchBackupInfo(this._api.callWS);
  }

  private async _fetchBackupConfig() {
    const { config } = await fetchBackupConfig(this._api.callWS);
    this._config = config;
  }

  private async _fetchBackupAgents() {
    const { agents } = await fetchBackupAgentsInfo(this._api.callWS);
    this._agents = agents.sort((a, b) => compareAgents(a.agent_id, b.agent_id));
  }

  protected routerOptions: RouterOptions = {
    defaultPage: "overview",
    routes: {
      overview: {
        tag: "ha-config-backup-overview",
        cache: true,
      },
      backups: {
        tag: "ha-config-backup-backups",
        cache: true,
      },
      details: {
        tag: "ha-config-backup-details",
        load: () => import("./ha-config-backup-details"),
      },
      settings: {
        tag: "ha-config-backup-settings",
        load: () => import("./ha-config-backup-settings"),
        cache: true,
      },
      "app-update-backups": {
        tag: "ha-config-backup-app-update-backups",
        load: () => import("./ha-config-backup-app-update-backups"),
        cache: true,
      },
      location: {
        tag: "ha-config-backup-location",
        load: () => import("./ha-config-backup-location"),
      },
    },
  };

  protected updatePageEl(pageEl, changedProps: PropertyValues) {
    pageEl.route = this.routeTail;
    pageEl.narrow = this.narrow;
    pageEl.cloudStatus = this.cloudStatus;
    pageEl.manager = this._manager;
    pageEl.info = this._info;
    pageEl.backups = this._info?.backups || [];
    pageEl.config = this._config;
    pageEl.agents = this._agents;
    pageEl.fetching = this._fetching;
    pageEl.uploadProgress = this._uploadProgress;

    if (!changedProps || changedProps.has("route")) {
      switch (this._currentPage) {
        case "details":
          pageEl.backupId = this.routeTail.path.substr(1);
          break;
        case "location":
          pageEl.agentId = this.routeTail.path.substr(1);
          break;
      }
    }
  }

  private _unsubscribe() {
    this._unsubs?.forEach((unsub) => unsub.then((unsubFunc) => unsubFunc()));
    this._unsubs = undefined;
  }

  private _subscribe() {
    if (this._unsubs || !this._connection || !this.isConnected) {
      return;
    }
    this._unsubs = [
      subscribeConfigEntries(
        this._connection,
        (messages) => {
          if (messages.some((message) => message.type !== null)) {
            this._debouncedFetchBackupAgents();
          }
        },
        { type: ["service"] }
      ),
      subscribeBackupEvents(this._connection, (event) => {
        if ("agent_id" in event) {
          this._uploadProgress = {
            ...this._uploadProgress,
            [event.agent_id]: {
              uploaded_bytes: event.uploaded_bytes,
              total_bytes: event.total_bytes,
            },
          };
          return;
        }

        const curState = this._manager.manager_state;

        this._manager = event;
        if (
          event.manager_state === "idle" &&
          event.manager_state !== curState
        ) {
          this._uploadProgress = {};
          this._fetchAll();
        }
        if ("state" in event) {
          if (event.state === "failed") {
            let message = "";
            switch (this._manager.manager_state) {
              case "create_backup":
                message = "Failed to create backup";
                break;
              case "restore_backup":
                message = "Failed to restore backup";
                break;
              case "receive_backup":
                message = "Failed to upload backup";
                break;
            }
            if (message) {
              showToast(this, { message });
            }
          }
        }
      }),
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-backup": HaConfigBackup;
  }
}
