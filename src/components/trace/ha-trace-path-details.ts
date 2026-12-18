import type { ContextType } from "@lit/context";
import { ContextProvider } from "@lit/context";
import type { HassConfig } from "home-assistant-js-websocket";
import { dump } from "js-yaml";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { formatDateTimeWithSeconds } from "../../common/datetime/format_date_time";
import type { Trigger, TriggerCondition } from "../../data/automation";
import { migrateAutomationTrigger } from "../../data/automation";
import { describeCondition, describeTrigger } from "../../data/automation_i18n";
import type { ConditionDescriptions } from "../../data/condition";
import {
  conditionDescriptionsContext,
  configContext,
  entitiesContext,
  formattersContext,
  fullEntitiesContext,
  internationalizationContext,
  manifestsContext,
  servicesContext,
  statesContext,
  triggerDescriptionsContext,
} from "../../data/context";
import type { EntityRegistryEntry } from "../../data/entity/entity_registry";
import type { DomainManifestLookup } from "../../data/integration";
import type { LogbookEntry } from "../../data/logbook";
import { describeAction } from "../../data/script_i18n";
import type {
  ActionTraceStep,
  ChooseActionTraceStep,
  TraceExtended,
} from "../../data/trace";
import type { TargetSelector } from "../../data/selector";
import {
  getDataFromPath,
  getNestedStepConfig,
  getTracedEntityId,
  isTriggerPath,
} from "../../data/trace";
import { getTraceTriggers } from "../../data/trace-tree";
import type { TriggerDescriptions } from "../../data/trigger";
import "../../panels/config/automation/target/ha-automation-row-targets";
import {
  automationTriggerContext,
  getTriggerIdOptions,
} from "../../panels/config/automation/trigger/automation-trigger-id";
import "../../panels/config/automation/trigger/ha-automation-trigger-references";
import "../../panels/logbook/ha-logbook-renderer";
import type { HomeAssistantFormatters } from "../../types";
import "../ha-alert";
import "../ha-code-editor";
import "../ha-icon-button";
import "../ha-tab-group";
import "../ha-tab-group-tab";
import { getTraceNodeTarget } from "./get_trace_node_target";
import { childTraceLinkStyles, renderChildTraceLink } from "./trace-child-link";
import "./hat-logbook-note";
import type { NodeInfo } from "./hat-script-graph";

const TRACE_PATH_TABS = [
  "step_config",
  "changed_variables",
  "logbook",
] as const;

// A repeat keeps only its last iterations, so the array index is not the real
// one. Use the recorded repeat.index when we have it.
const iterationNumber = (trace: ActionTraceStep, index: number): number =>
  (trace.changed_variables?.repeat as { index?: number } | undefined)?.index ??
  index + 1;

@customElement("ha-trace-path-details")
export class HaTracePathDetails extends LitElement {
  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: false }) public trace!: TraceExtended;

  @property({ attribute: false }) public logbookEntries!: LogbookEntry[];

  @property({ attribute: false }) public selected!: NodeInfo;

  @property({ attribute: false })
  public renderedNodes: Record<string, any> = {};

  @property({ attribute: false }) public trackedNodes!: Record<
    string,
    NodeInfo
  >;

  @state() private _view: (typeof TRACE_PATH_TABS)[number] = "step_config";

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: ({ config }) => config,
  })
  private _config!: HassConfig;

  @state()
  @consume({ context: servicesContext, subscribe: true })
  private _services!: ContextType<typeof servicesContext>;

  @state()
  @consume({ context: fullEntitiesContext, subscribe: true })
  _entityReg: EntityRegistryEntry[] = [];

  @state()
  @consume({ context: manifestsContext, subscribe: true })
  private _manifests?: DomainManifestLookup;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  @state()
  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: ContextType<typeof entitiesContext>;

  @state()
  @consume({ context: triggerDescriptionsContext, subscribe: true })
  private _triggerDescriptions?: TriggerDescriptions;

  @state()
  @consume({ context: conditionDescriptionsContext, subscribe: true })
  private _conditionDescriptions?: ConditionDescriptions;

  private _triggerProvider = new ContextProvider(this, {
    context: automationTriggerContext,
    initialValue: {
      options: [],
      showIndices: false,
      select: () => true,
      fixDuplicateIds: async () => undefined,
      updateTriggerId: () => false,
    },
  });

  protected willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);
    if (changedProps.has("trace")) {
      this._triggerProvider.setValue({
        ...this._triggerProvider.value,
        options: getTriggerIdOptions(getTraceTriggers(this.trace.config)),
      });
    }
  }

  protected render(): TemplateResult {
    return html`
      <div class="padded-box trace-info">
        ${this._renderNotTriggeredNotice()} ${this._renderSelectedTraceInfo()}
      </div>

      <ha-tab-group @wa-tab-show=${this._handleTabChanged}>
        ${TRACE_PATH_TABS.map(
          (view) => html`
            <ha-tab-group-tab
              slot="nav"
              .active=${this._view === view}
              .panel=${view}
            >
              ${this._i18n.localize(
                `ui.panel.config.automation.trace.tabs.${view}`
              )}
            </ha-tab-group-tab>
          `
        )}
      </ha-tab-group>
      ${
        this._view === "step_config"
          ? this._renderSelectedConfig()
          : this._view === "changed_variables"
            ? this._renderChangedVars()
            : this._renderLogbook()
      }
    `;
  }

  private _renderNotTriggeredNotice() {
    if (
      !this.trace.not_triggered ||
      !this.selected?.path ||
      !isTriggerPath(this.selected.path) ||
      !(this.selected.path in this.trace.trace)
    ) {
      return nothing;
    }
    return html`<ha-alert alert-type="info">
      ${this._i18n.localize(
        "ui.panel.config.automation.trace.path.not_triggered"
      )}
    </ha-alert>`;
  }

  private _renderSelectedTraceInfo() {
    const paths = this.trace.trace;

    if (!this.selected?.path) {
      return this._i18n.localize(
        "ui.panel.config.automation.trace.path.choose"
      );
    }

    // Core traces no step for a choose action's default path, only the steps
    // inside it, and records `choice: "default"` on the choose step. So for a
    // selected default node, read the parent choose step's result instead.
    const pathParts = this.selected.path.split("/");
    if (pathParts[pathParts.length - 1] === "default") {
      const parentTraceInfo = paths[
        pathParts.slice(0, pathParts.length - 1).join("/")
      ] as ChooseActionTraceStep[];

      if (parentTraceInfo && parentTraceInfo[0]?.result?.choice === "default") {
        return this._i18n.localize(
          "ui.panel.config.automation.trace.path.default_action_executed"
        );
      }
    }

    if (!(this.selected.path in paths)) {
      return this._i18n.localize(
        "ui.panel.config.automation.trace.path.no_further_execution"
      );
    }

    const parts: TemplateResult[][] = [];

    let active = false;

    for (const curPath of Object.keys(this.trace.trace)) {
      // Include all trace results until the next rendered node.
      // Rendered nodes also include non-chosen choose paths.
      if (active) {
        if (curPath in this.renderedNodes) {
          break;
        }
      } else if (curPath === this.selected.path) {
        active = true;
      } else {
        continue;
      }

      const data: ActionTraceStep[] = paths[curPath];

      // Extract details from this.selected.config child properties used to add 'alias' (to headline), describeCondition and 'entity_id' (to result)
      const nestedPath = curPath.substring(this.selected.path.length + 1);
      const currentDetail = getNestedStepConfig(
        this.selected.config,
        nestedPath
      );
      const tracedEntityId = getTracedEntityId(currentDetail, nestedPath);

      parts.push(
        data.map((trace, idx) => {
          const {
            path,
            timestamp,
            result,
            error,
            template_errors,
            changed_variables,
            child_id,
            ...rest
          } = trace as any;

          if (result?.enabled === false) {
            return html`${this._i18n.localize(
              "ui.panel.config.automation.trace.path.disabled_step"
            )}`;
          }

          return html`
            ${this._renderStepHeading(curPath, currentDetail, pathParts)}
            ${
              data.length === 1
                ? nothing
                : html`<h3>
                    ${this._i18n.localize(
                      "ui.panel.config.automation.trace.path.iteration",
                      { number: iterationNumber(trace, idx) }
                    )}
                  </h3>`
            }
            ${this._renderNestedCondition(curPath, currentDetail)}
            ${this._i18n.localize(
              "ui.panel.config.automation.trace.path.executed",
              {
                time: formatDateTimeWithSeconds(
                  new Date(timestamp),
                  this._i18n.locale,
                  this._config
                ),
              }
            )}
            <br />
            ${
              child_id
                ? html`${renderChildTraceLink(
                      this._i18n.localize,
                      this._states,
                      this._formatters.formatEntityName,
                      this._entityReg,
                      child_id
                    )}<br />`
                : nothing
            }
            ${
              error
                ? html`<div class="error">
                    ${this._i18n.localize(
                      "ui.panel.config.automation.trace.path.error",
                      {
                        error: error,
                      }
                    )}
                  </div>`
                : nothing
            }
            ${
              template_errors?.length
                ? html`<div class="error">
                    ${this._i18n.localize(
                      "ui.panel.config.automation.trace.path.template_errors"
                    )}
                    <ul>
                      ${template_errors.map(
                        (templateError: string) =>
                          html`<li>${templateError}</li>`
                      )}
                    </ul>
                  </div>`
                : nothing
            }
            ${
              result
                ? html`${this._i18n.localize(
                      "ui.panel.config.automation.trace.path.result"
                    )}
                    <pre>${dump(result)}</pre>`
                : nothing
            }
            ${
              Object.keys(rest).length === 0
                ? nothing
                : html`<pre>${dump(rest)}</pre>`
            }
            ${
              tracedEntityId
                ? html`<pre>entity: ${tracedEntityId}</pre>`
                : nothing
            }
          `;
        })
      );
    }

    return parts;
  }

  private _renderStepHeading(
    curPath: string,
    currentDetail: any,
    pathParts: string[]
  ) {
    if (curPath !== this.selected.path) {
      return html`<div class="heading">
        <h2>${curPath.substring(this.selected.path.length + 1)}</h2>
      </div>`;
    }

    const selectedType = this.selected.type;

    const description = currentDetail.alias
      ? currentDetail.alias
      : selectedType === "trigger"
        ? describeTrigger(
            migrateAutomationTrigger({ ...currentDetail }) as Trigger,
            this._entityReg,
            this._i18n.localize,
            this._i18n.locale,
            this._config,
            this._states,
            this._entities,
            this._formatters
          )
        : selectedType === "condition"
          ? describeCondition(
              currentDetail,
              this._entityReg,
              this._i18n.localize,
              this._i18n.locale,
              this._config,
              this._states,
              this._entities,
              this._formatters
            )
          : selectedType === "action"
            ? describeAction(
                currentDetail,
                this._entityReg,
                this._i18n.localize,
                this._i18n.locale,
                this._config,
                this._states,
                this._entities,
                this._services,
                this._formatters,
                undefined,
                undefined,
                this._manifests
              )
            : selectedType === "chooseOption"
              ? this._i18n.localize(
                  "ui.panel.config.automation.editor.actions.type.choose.option",
                  { number: pathParts[pathParts.length - 1] }
                )
              : undefined;

    if (description === undefined) {
      return nothing;
    }

    return html`<div class="heading">
      <h2>${description}</h2>
      ${this._renderTriggerReferences(currentDetail)}
      ${this._renderTargets(currentDetail, selectedType)}
    </div>`;
  }

  private _renderNestedCondition(curPath: string, currentDetail: any) {
    if (
      !curPath.substring(this.selected.path.length + 1).includes("condition")
    ) {
      return nothing;
    }

    return html`<div class="nested-condition">
      ${describeCondition(
        currentDetail,
        this._entityReg,
        this._i18n.localize,
        this._i18n.locale,
        this._config,
        this._states,
        this._entities,
        this._formatters
      )}
      ${this._renderTriggerReferences(currentDetail)}
      ${this._renderTargets(currentDetail, "condition", "s")}
    </div>`;
  }

  private _renderTriggerReferences(config: any) {
    if (config?.condition !== "trigger") {
      return nothing;
    }
    return html`<ha-automation-trigger-references
      .condition=${config as TriggerCondition}
    ></ha-automation-trigger-references>`;
  }

  private _renderTargets(
    config: any,
    type: NodeInfo["type"],
    size: "s" | "m" = "m"
  ) {
    const target = getTraceNodeTarget(config, type);
    if (!target) {
      return nothing;
    }
    const targetSpec = this._getTargetSelector(config, type);
    // Triggers and conditions, including a condition action, don't expand
    // the groups their targets name.
    const expandGroup =
      type !== "trigger" && type !== "condition" && !("condition" in config);
    return html`<div class="targets">
      <ha-automation-row-targets
        .target=${target}
        .selector=${targetSpec ? { target: targetSpec } : undefined}
        .size=${size}
        .expandGroup=${expandGroup}
        interactive
      ></ha-automation-row-targets>
    </div>`;
  }

  private _getTargetSelector(
    config: any,
    type: NodeInfo["type"]
  ): TargetSelector["target"] | undefined {
    if (type === "trigger") {
      return this._triggerDescriptions?.[config.trigger]?.target;
    }
    if (type === "condition") {
      return this._conditionDescriptions?.[config.condition]?.target;
    }
    if (type === "action" && typeof config.action === "string") {
      const [domain, service] = config.action.split(".", 2);
      return this._services?.[domain]?.[service]?.target;
    }
    return undefined;
  }

  private _renderSelectedConfig() {
    if (!this.selected?.path) {
      return nothing;
    }
    const config = getDataFromPath(this.trace!.config, this.selected.path);
    return config
      ? html`<ha-code-editor
          .value=${dump(config).trimEnd()}
          read-only
          dir="ltr"
        ></ha-code-editor>`
      : this._i18n.localize(
          "ui.panel.config.automation.trace.path.unable_to_find_config"
        );
  }

  private _renderChangedVars() {
    const paths = this.trace.trace;
    const data: ActionTraceStep[] = paths[this.selected.path];

    if (data === undefined) {
      return html`<div class="padded-box">
        ${this._i18n.localize(
          "ui.panel.config.automation.trace.path.step_not_executed"
        )}
      </div>`;
    }

    return html`
      <div class="padded-box">
        ${data.map(
          (trace, idx) => html`
            ${
              data.length > 1
                ? html`<p>
                    ${this._i18n.localize(
                      "ui.panel.config.automation.trace.path.iteration",
                      { number: iterationNumber(trace, idx) }
                    )}
                  </p>`
                : ""
            }
            ${
              Object.keys(trace.changed_variables || {}).length === 0
                ? this._i18n.localize(
                    "ui.panel.config.automation.trace.path.no_variables_changed"
                  )
                : html`<ha-code-editor
                    read-only
                    dir="ltr"
                    .value=${dump(trace.changed_variables).trimEnd()}
                  ></ha-code-editor>`
            }
          `
        )}
      </div>
    `;
  }

  private _renderLogbook() {
    const paths = this.trace.trace;
    const startTrace = paths[this.selected.path];
    const trackedPaths = Object.keys(this.trackedNodes);
    const index = trackedPaths.indexOf(this.selected.path);

    // Synthetic choose-option nodes have no direct trace records, so there is
    // no start timestamp to slice the logbook with.
    if (index === -1 || !startTrace) {
      return html`<div class="padded-box">
        ${this._i18n.localize(
          "ui.panel.config.automation.trace.path.step_not_executed"
        )}
      </div>`;
    }

    let entries: LogbookEntry[];

    const nextTrace =
      index < trackedPaths.length - 1
        ? paths[trackedPaths[index + 1]]
        : undefined;
    if (!nextTrace) {
      // it's the last entry. Find all logbook entries after start.
      const startTime = new Date(startTrace[0].timestamp);
      const idx = this.logbookEntries.findIndex(
        (entry) => new Date(entry.when * 1000) >= startTime
      );
      if (idx === -1) {
        entries = [];
      } else {
        entries = this.logbookEntries.slice(idx);
      }
    } else {
      const startTime = new Date(startTrace[0].timestamp);
      const endTime = new Date(nextTrace[0].timestamp);

      entries = [];

      for (const entry of this.logbookEntries || []) {
        const entryDate = new Date(entry.when * 1000);
        if (entryDate >= startTime) {
          if (entryDate < endTime) {
            entries.push(entry);
          } else {
            // All following entries are no longer valid.
            break;
          }
        }
      }
    }

    return entries.length
      ? html`
          <ha-logbook-renderer
            .entries=${entries}
            .narrow=${this.narrow}
            no-detail
          ></ha-logbook-renderer>
          <hat-logbook-note .domain=${this.trace.domain}></hat-logbook-note>
        `
      : html`<div class="padded-box">
          ${this._i18n.localize(
            "ui.panel.config.automation.trace.path.no_logbook_entries"
          )}
        </div>`;
  }

  private _handleTabChanged(ev: CustomEvent) {
    this._view = ev.detail.name as typeof this._view;
  }

  static get styles(): CSSResultGroup {
    return [
      childTraceLinkStyles,
      css`
        .padded-box {
          margin: 16px;
        }

        :host(:not([narrow])) .trace-info {
          min-height: 250px;
        }

        .heading {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: var(--ha-space-2);
          margin: var(--ha-space-4) 0;
        }

        .heading h2 {
          margin: 0;
        }

        .heading .targets {
          margin-top: 0;
        }

        .targets {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: var(--ha-space-2);
          margin-top: var(--ha-space-2);
        }

        .nested-condition {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: var(--ha-space-2);
          margin-bottom: var(--ha-space-2);
        }

        .nested-condition .targets {
          margin-top: 0;
        }

        pre {
          margin: 0;
          direction: ltr;
        }

        .error {
          color: var(--error-color);
        }

        .error ul {
          margin: var(--ha-space-1) 0;
          padding-inline-start: var(--ha-space-6);
        }

        ha-tab-group {
          background: var(
            --ha-panel-toolbar-background,
            var(--ha-panel-background, var(--primary-background-color))
          );
          border-top: 1px solid var(--divider-color);
          border-bottom: 1px solid var(--divider-color);
        }

        ha-tab-group-tab::part(base) {
          padding: 2px 16px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-trace-path-details": HaTracePathDetails;
  }
}
