import { mdiCheck, mdiHarddisk, mdiNas } from "@mdi/js";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { isComponentLoaded } from "../../../../../common/config/is_component_loaded";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../../common/decorators/transform";
import { computeDomain } from "../../../../../common/entity/compute_domain";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-spinner";
import "../../../../../components/ha-svg-icon";
import "../../../../../components/item/ha-list-item-base";
import "../../../../../components/list/ha-list-base";
import type { BackupAgent } from "../../../../../data/backup";
import {
  computeBackupAgentName,
  isLocalAgent,
  isNetworkMountAgent,
} from "../../../../../data/backup";
import type {
  CreateBackupStage,
  ManagerStateEvent,
} from "../../../../../data/backup_manager";
import {
  brandsAccessTokenContext,
  configContext,
  uiContext,
} from "../../../../../data/context";
import type {
  HomeAssistantConfig,
  HomeAssistantUI,
} from "../../../../../types";
import { brandsUrl } from "../../../../../util/brands-url";
import "../ha-backup-summary-card";

type SegmentState = "pending" | "active" | "completed";

interface ProgressSegment {
  label: string;
  state: SegmentState;
  flex: number;
  progress?: number;
}

const HA_STAGES: CreateBackupStage[] = ["home_assistant"];

// Quick metadata writes emitted while the backup is initialized, before the
// Home Assistant stage (docker_config only by older Supervisors)
const SETUP_STAGES: CreateBackupStage[] = [
  "addon_repositories",
  "app_repositories",
  "docker_config",
];

const ADDON_STAGES: CreateBackupStage[] = ["addons", "apps"];

const MEDIA_STAGES: CreateBackupStage[] = ["folders", "finishing_file"];

// Emitted after the backup file is finished, when the backend waits for
// cold-backup add-ons to come back up
const AWAIT_RESTART_STAGES: CreateBackupStage[] = [
  "await_addon_restarts",
  "await_app_restarts",
];

// Ordered groups matching actual backend execution order. The await restart
// stages share the last creation group to keep the progress monotonic.
const STAGE_ORDER: CreateBackupStage[][] = [
  [...SETUP_STAGES, ...HA_STAGES],
  ADDON_STAGES,
  [...MEDIA_STAGES, ...AWAIT_RESTART_STAGES],
  ["upload_to_agents"],
  ["cleaning_up"],
];

@customElement("ha-backup-overview-progress")
export class HaBackupOverviewProgress extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, boolean>({
    transformer: ({ config }) => isComponentLoaded(config, "hassio"),
  })
  private _isHassio!: boolean;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean | undefined>({
    transformer: ({ themes }) => themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @property({ attribute: false }) public manager!: ManagerStateEvent;

  @property({ attribute: false }) public agents: BackupAgent[] = [];

  @property({ attribute: false }) public uploadProgress: Record<
    string,
    { uploaded_bytes: number; total_bytes: number }
  > = {};

  @state() private _collapsingAgents = false;

  @state() private _wasUploadStage = false;

  @state() private _delayingCollapse = false;

  private _collapseTimeout?: ReturnType<typeof setTimeout>;

  override disconnectedCallback() {
    super.disconnectedCallback();
    if (this._collapseTimeout) {
      clearTimeout(this._collapseTimeout);
      this._collapseTimeout = undefined;
    }
  }

  private get _heading() {
    const managerState = this.manager.manager_state;
    if (managerState === "idle" || managerState === "blocked") {
      return "";
    }

    return this._localize(
      `ui.panel.config.backup.overview.progress.heading.${managerState}`
    );
  }

  private get _isUploadStage(): boolean {
    if (
      this.manager.manager_state === "idle" ||
      this.manager.manager_state === "blocked"
    ) {
      return false;
    }
    return this.manager.stage === "upload_to_agents";
  }

  private get _description() {
    switch (this.manager.manager_state) {
      case "create_backup":
        return "";

      case "restore_backup":
        if (!this.manager.stage) {
          return "";
        }

        return this._localize(
          `ui.panel.config.backup.overview.progress.description.restore_backup.${this.manager.stage}`
        );

      case "receive_backup":
        if (!this.manager.stage) {
          return "";
        }

        return this._localize(
          `ui.panel.config.backup.overview.progress.description.receive_backup.${this.manager.stage}`
        );

      default:
        return "";
    }
  }

  private _computeAgentPercent(agentId: string): number | undefined {
    const progress = this.uploadProgress[agentId];
    // 0 bytes only means the upload started; the agent may never report more.
    if (
      !progress ||
      progress.total_bytes === 0 ||
      progress.uploaded_bytes === 0
    ) {
      return undefined;
    }
    return Math.round((progress.uploaded_bytes / progress.total_bytes) * 100);
  }

  private _computeUploadPercent(): number | undefined {
    // Follow the slowest location still uploading. Finished ones are left out:
    // already-written locations report 100% at once, and a location that
    // doesn't report progress is only known once it has finished.
    const percents = Object.keys(this.uploadProgress)
      .map((agentId) => this._computeAgentPercent(agentId))
      .filter(
        (percent): percent is number => percent !== undefined && percent < 100
      );
    return percents.length ? Math.min(...percents) : undefined;
  }

  private _getStageGroupIndex(stage: CreateBackupStage): number {
    return STAGE_ORDER.findIndex((group) => group.includes(stage));
  }

  private _getSegmentState(
    segmentGroupIndex: number,
    currentGroupIndex: number
  ): SegmentState {
    if (currentGroupIndex > segmentGroupIndex) {
      return "completed";
    }
    if (currentGroupIndex === segmentGroupIndex) {
      return "active";
    }
    return "pending";
  }

  private _computeCreateBackupSegments(): ProgressSegment[] {
    const stage =
      this.manager.manager_state === "create_backup"
        ? this.manager.stage
        : null;

    const currentGroupIndex = stage ? this._getStageGroupIndex(stage) : -1;
    const uploadProgress = this._isUploadStage
      ? this._computeUploadPercent()
      : undefined;

    if (this._isHassio) {
      // Split creation into 3 sub-segments + Upload + Cleaning up
      return [
        {
          label: this._localize(
            "ui.panel.config.backup.overview.progress.segments.home_assistant"
          ),
          state: this._getSegmentState(0, currentGroupIndex),
          flex: 2,
        },
        {
          label: this._localize(
            "ui.panel.config.backup.overview.progress.segments.apps"
          ),
          state: this._getSegmentState(1, currentGroupIndex),
          flex: 2,
        },
        {
          label: this._localize(
            "ui.panel.config.backup.overview.progress.segments.media"
          ),
          state: this._getSegmentState(2, currentGroupIndex),
          flex: 2,
        },
        {
          label: this._localize(
            "ui.panel.config.backup.overview.progress.segments.upload"
          ),
          state: this._getSegmentState(3, currentGroupIndex),
          flex: 5,
          progress: uploadProgress,
        },
        {
          label: this._localize(
            "ui.panel.config.backup.overview.progress.segments.cleaning_up"
          ),
          state: this._getSegmentState(4, currentGroupIndex),
          flex: 1,
        },
      ];
    }

    // Non-HAOS: No app segment, just HA, Media, Upload and Cleaning up
    return [
      {
        label: this._localize(
          "ui.panel.config.backup.overview.progress.segments.home_assistant"
        ),
        state: this._getSegmentState(0, currentGroupIndex),
        flex: 2,
      },
      {
        label: this._localize(
          "ui.panel.config.backup.overview.progress.segments.media"
        ),
        state: this._getSegmentState(2, currentGroupIndex),
        flex: 2,
      },
      {
        label: this._localize(
          "ui.panel.config.backup.overview.progress.segments.upload"
        ),
        state: this._getSegmentState(3, currentGroupIndex),
        flex: 5,
        progress: uploadProgress,
      },
      {
        label: this._localize(
          "ui.panel.config.backup.overview.progress.segments.cleaning_up"
        ),
        state: this._getSegmentState(4, currentGroupIndex),
        flex: 1,
      },
    ];
  }

  private _renderAgentIcon(agentId: string) {
    if (isLocalAgent(agentId)) {
      return html`<ha-svg-icon
        slot="start"
        .path=${mdiHarddisk}
      ></ha-svg-icon>`;
    }
    if (isNetworkMountAgent(agentId)) {
      return html`<ha-svg-icon slot="start" .path=${mdiNas}></ha-svg-icon>`;
    }
    const domain = computeDomain(agentId);
    return html`
      <img
        slot="start"
        .src=${brandsUrl({
          domain,
          type: "icon",
          darkOptimized: this._darkMode,
        })}
        crossorigin="anonymous"
        referrerpolicy="no-referrer"
        alt=""
      />
    `;
  }

  override willUpdate(changedProps: PropertyValues<this>) {
    if (changedProps.has("manager")) {
      const isUpload = this._isUploadStage;
      if (this._wasUploadStage && !isUpload) {
        // Delay collapse to let the checkmark animation finish
        this._delayingCollapse = true;
        this._collapseTimeout = setTimeout(() => {
          this._delayingCollapse = false;
          this._collapsingAgents = true;
          this._collapseTimeout = undefined;
        }, 300);
      }
      this._wasUploadStage = isUpload;
    }
  }

  private _handleAgentCollapseEnd = () => {
    this._collapsingAgents = false;
  };

  private _renderSegmentedProgress() {
    const managerState = this.manager.manager_state;

    let segments: ProgressSegment[];

    if (managerState === "create_backup") {
      segments = this._computeCreateBackupSegments();
    } else {
      return nothing;
    }

    return html`
      <div class="segmented-progress">
        ${segments.map(
          (segment) => html`
            <div class="segment" style="flex: ${segment.flex}">
              <div
                class="segment-bar ${classMap({
                  active: segment.state === "active",
                  completed: segment.state === "completed",
                  pending: segment.state === "pending",
                  determinate: segment.progress !== undefined,
                })}"
              >
                ${
                  segment.progress !== undefined
                    ? html`<div
                        class="segment-fill"
                        style="width: ${segment.progress}%"
                      ></div>`
                    : nothing
                }
              </div>
              <span class="segment-label" title=${segment.label}
                >${segment.label}</span
              >
            </div>
          `
        )}
      </div>
      ${
        this.manager.stage
          ? html`<span class="stage-label"
              >${this._localize(
                `ui.panel.config.backup.overview.progress.description.create_backup.${this.manager.stage}`
              )}</span
            >`
          : nothing
      }
    `;
  }

  private _renderAgentProgress() {
    const showAgents =
      this._isUploadStage || this._delayingCollapse || this._collapsingAgents;

    if (!showAgents || this.agents.length === 0) {
      return nothing;
    }

    // Only upload events tell which locations this backup goes to.
    const agents = this.agents.filter(
      (agent) => agent.agent_id in this.uploadProgress
    );

    if (agents.length === 0) {
      return nothing;
    }

    return html`
      <div
        class="agent-list-wrapper ${this._collapsingAgents ? "collapsing" : ""}"
        @animationend=${
          this._collapsingAgents ? this._handleAgentCollapseEnd : undefined
        }
      >
        <ha-list-base class="agent-list">
          ${agents.map((agent) => {
            const name = computeBackupAgentName(
              this._localize,
              agent.agent_id,
              this.agents
            );
            const agentPercent = this._computeAgentPercent(agent.agent_id);

            if (agentPercent !== undefined) {
              if (agentPercent >= 100) {
                return html`
                  <ha-list-item-base>
                    ${this._renderAgentIcon(agent.agent_id)}
                    <div slot="headline">${name}</div>
                    <div slot="supporting-text">
                      ${this._localize(
                        "ui.panel.config.backup.overview.progress.agent_status.uploaded"
                      )}
                    </div>
                    <ha-svg-icon
                      slot="end"
                      class="agent-complete"
                      .path=${mdiCheck}
                    ></ha-svg-icon>
                  </ha-list-item-base>
                `;
              }
              return html`
                <ha-list-item-base>
                  ${this._renderAgentIcon(agent.agent_id)}
                  <div slot="headline">${name}</div>
                  <div slot="supporting-text">
                    ${this._localize(
                      "ui.panel.config.backup.overview.progress.agent_status.uploading"
                    )}
                  </div>
                  <span slot="end" class="progress-percentage">
                    ${agentPercent}%
                  </span>
                  <ha-spinner slot="end" size="tiny"></ha-spinner>
                </ha-list-item-base>
              `;
            }

            return html`
              <ha-list-item-base>
                ${this._renderAgentIcon(agent.agent_id)}
                <div slot="headline">${name}</div>
                <div slot="supporting-text">
                  ${this._localize(
                    "ui.panel.config.backup.overview.progress.agent_status.uploading"
                  )}
                </div>
                <ha-spinner slot="end" size="tiny"></ha-spinner>
              </ha-list-item-base>
            `;
          })}
        </ha-list-base>
      </div>
    `;
  }

  protected render() {
    const segmentedProgress = this._renderSegmentedProgress();
    const agentProgress = this._renderAgentProgress();
    const hasProgressContent =
      segmentedProgress !== nothing || agentProgress !== nothing;

    return html`
      <ha-backup-summary-card
        .heading=${this._heading}
        .description=${this._description}
        status="none"
      >
        ${
          hasProgressContent
            ? html`
                <div class="progress-content">
                  ${segmentedProgress} ${agentProgress}
                </div>
              `
            : nothing
        }
      </ha-backup-summary-card>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      css`
        .progress-content {
          padding: var(--ha-space-2) var(--ha-space-4) var(--ha-space-4);
          container-type: inline-size;
        }
        .segmented-progress {
          display: flex;
          gap: var(--ha-space-2);
        }
        .segment {
          display: flex;
          flex-direction: column;
          gap: var(--ha-space-1);
          min-width: 0;
        }
        .segment-bar {
          height: 8px;
          border-radius: var(--ha-border-radius-pill);
          transition: background-color 0.3s ease;
        }
        .segment-bar.pending {
          background-color: var(--divider-color);
        }
        .segment-bar.active {
          background-color: var(--primary-color);
          animation: pulse 1.5s ease-in-out infinite;
        }
        .segment-bar.completed {
          background-color: var(--primary-color);
        }
        .segment-bar.determinate {
          background-color: var(--divider-color);
          animation: none;
          overflow: hidden;
        }
        .segment-fill {
          height: 100%;
          border-radius: inherit;
          background-color: var(--primary-color);
          transition: width 0.3s ease;
          animation: pulse 1.5s ease-in-out infinite;
        }
        .segment-label {
          font-size: var(--ha-font-size-xs);
          color: var(--secondary-text-color);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .stage-label {
          display: none;
          margin-top: var(--ha-space-1);
          font-size: var(--ha-font-size-xs);
          color: var(--secondary-text-color);
        }
        /* Segment labels don't fit a narrow bar, name the current stage instead */
        @container (max-width: 479px) {
          .segment-label {
            display: none;
          }
          .stage-label {
            display: block;
          }
        }
        @keyframes pulse {
          0%,
          100% {
            opacity: 1;
          }
          50% {
            opacity: 0.5;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .segment-bar.active {
            animation: none;
          }
          .segment-fill {
            animation: none;
            transition: none;
          }
        }
        .agent-list-wrapper {
          display: grid;
          grid-template-rows: 1fr;
          animation: expand var(--ha-animation-duration-slow, 350ms) ease-out;
        }
        .agent-list-wrapper.collapsing {
          animation: collapse var(--ha-animation-duration-slow, 350ms) ease-out
            forwards;
        }
        @keyframes expand {
          from {
            grid-template-rows: 0fr;
            opacity: 0;
          }
          to {
            grid-template-rows: 1fr;
            opacity: 1;
          }
        }
        @keyframes collapse {
          from {
            grid-template-rows: 1fr;
            opacity: 1;
          }
          to {
            grid-template-rows: 0fr;
            opacity: 0;
          }
        }
        .agent-list {
          background: none;
          padding: 0;
          margin-top: var(--ha-space-4);
          overflow: hidden;
        }
        ha-list-item-base {
          --ha-row-item-padding-inline: 0;
        }
        ha-list-item-base img {
          width: 48px;
        }
        ha-list-item-base ha-svg-icon[slot="start"] {
          --mdc-icon-size: 48px;
          color: var(--primary-text-color);
        }
        .progress-percentage {
          font-size: var(--ha-font-size-s);
          color: var(--secondary-text-color);
        }
        ha-list-item-base::part(end) {
          gap: var(--ha-space-2);
        }
        ha-list-item-base::part(supporting-text) {
          display: flex;
          align-items: center;
        }
        .agent-complete {
          color: var(--success-color);
          --mdc-icon-size: 24px;
          animation: pop-in var(--ha-animation-duration-normal, 250ms) ease-out;
        }
        @keyframes pop-in {
          from {
            transform: scale(0);
            opacity: 0;
          }
          to {
            transform: scale(1);
            opacity: 1;
          }
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-backup-overview-progress": HaBackupOverviewProgress;
  }
}
