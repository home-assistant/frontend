import {
  mdiArrowDecision,
  mdiCallMissed,
  mdiCallReceived,
  mdiCallSplit,
  mdiCheckboxBlankOutline,
  mdiCheckboxMarkedOutline,
  mdiChevronDown,
  mdiChevronUp,
  mdiClose,
  mdiCodeBrackets,
  mdiFormatListNumbered,
  mdiRefresh,
  mdiRoomService,
  mdiShuffleDisabled,
  mdiTimerOffOutline,
} from "@mdi/js";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { ifDefined } from "lit/directives/if-defined";
import type { PropertyValues } from "lit";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { fireEvent } from "../../common/dom/fire_event";
import { hasTemplate } from "../../common/string/has-template";
import type { LocalizeFunc } from "../../common/translations/localize";
import type {
  Condition,
  PlatformTrigger,
  Trigger,
} from "../../data/automation";
import { expandConditionWithShorthand } from "../../data/automation";
import type {
  ChooseAction,
  IfAction,
  ParallelAction,
  RepeatAction,
  SequenceAction,
  ServiceAction,
  WaitAction,
  WaitForTriggerAction,
} from "../../data/script";
import type { TraceExtended } from "../../data/trace";
import { TraceTree } from "../../data/trace-tree";
import type {
  NodeInfo,
  TraceActionNode,
  TraceNode,
} from "../../data/trace-tree";
import "../ha-icon-button";
import "../ha-condition-icon";
import "../ha-service-icon";
import "../ha-trigger-icon";
import "./hat-graph-branch";
import { BRANCH_HEIGHT, NODE_SIZE, SPACING } from "./hat-graph-const";
import "./hat-graph-node";
import "./hat-graph-spacer";
import { ACTION_ICONS } from "../../data/action";
import { CONDITION_BUILDING_BLOCKS } from "../../data/condition";

export type { NodeInfo };

declare global {
  interface HASSDomEvents {
    "graph-node-selected": NodeInfo;
  }
}

@customElement("hat-script-graph")
export class HatScriptGraph extends LitElement {
  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @property({ attribute: false }) public trace!: TraceExtended;

  @property({ attribute: false }) public selected?: string;

  /** Accessible name per node path, from `buildTraceLabels`. */
  @property({ attribute: false }) public labels?: Record<string, string>;

  @query("hat-graph-node[active], hat-graph-branch[active]")
  private _activeNode?: HTMLElement;

  private _buildTree = memoizeOne(
    (trace: TraceExtended) => new TraceTree(trace)
  );

  public get renderedNodes(): Record<string, NodeInfo> {
    return this._buildTree(this.trace).renderedNodes;
  }

  public get trackedNodes(): Record<string, NodeInfo> {
    return this._buildTree(this.trace).trackedNodes;
  }

  private _selectNode(config: unknown, path: string, type?: NodeInfo["type"]) {
    return () => {
      fireEvent(this, "graph-node-selected", { config, path, type });
    };
  }

  private _renderTrigger(node: TraceNode<Trigger>) {
    const { config, path, track, hasTrace } = node;
    return html`
      <hat-graph-node
        graph-start
        ?track=${track}
        ?not-triggered=${node.notTriggered}
        @focus=${this._selectNode(config, path, "trigger")}
        ?active=${this.selected === path}
        .notEnabled=${node.disabled}
        .error=${node.error}
        role="img"
        aria-label=${ifDefined(this.labels?.[path])}
        aria-current=${ifDefined(this.selected === path || undefined)}
        tabindex=${hasTrace ? "0" : "-1"}
      >
        <ha-trigger-icon
          slot="icon"
          .trigger=${
            (config as PlatformTrigger).trigger ??
            (config as PlatformTrigger).platform
          }
        ></ha-trigger-icon>
      </hat-graph-node>
    `;
  }

  private _typeRenderers = {
    condition: this._renderConditionNode,
    service: this._renderServiceNode,
    wait_template: this._renderWaitNode,
    wait_for_trigger: this._renderWaitNode,
    repeat: this._renderRepeatNode,
    choose: this._renderChooseNode,
    if: this._renderIfNode,
    sequence: this._renderSequenceNode,
    parallel: this._renderParallelNode,
    other: this._renderOtherNode,
  };

  private _renderActionNode(
    node: TraceActionNode,
    graphStart = false,
    graphEnd = false
  ) {
    const type = node.actionType ?? "other";
    return (this._typeRenderers[type] ?? this._renderOtherNode).bind(this)(
      node,
      graphStart,
      graphEnd
    );
  }

  // Only the last action of a branch in a block that ends the graph ends it.
  private _renderBranchActions(actions: TraceActionNode[], graphEnd: boolean) {
    return actions.map((action, i) =>
      this._renderActionNode(
        action,
        false,
        graphEnd && i === actions.length - 1
      )
    );
  }

  private _renderChooseNode(
    node: TraceActionNode<ChooseAction>,
    graphStart = false,
    graphEnd = false
  ) {
    const { config, path, track } = node;
    const defaultBranch = node.branches[node.branches.length - 1];
    return html`
      <hat-graph-branch
        .end=${graphEnd}
        tabindex=${node.hasTrace ? "0" : "-1"}
        @focus=${this._selectNode(config, path, "action")}
        ?track=${track}
        ?active=${this.selected === path}
        .notEnabled=${node.disabled}
        role="group"
        aria-label=${ifDefined(this.labels?.[path])}
        aria-current=${ifDefined(this.selected === path || undefined)}
        aria-disabled=${ifDefined(node.disabled || undefined)}
      >
        <hat-graph-node
          .graphStart=${graphStart}
          .iconPath=${mdiArrowDecision}
          building-block
          ?track=${track}
          ?active=${this.selected === path}
          .notEnabled=${node.disabled}
          .error=${node.error}
          slot="head"
          nofocus
          aria-hidden="true"
        ></hat-graph-node>

        ${node.branches.slice(0, -1).map(
          (branch) => html`
            <div
              class="graph-container"
              ?track=${branch.hasTrace}
              ?unfinished=${branch.unfinished}
            >
              <hat-graph-node
                .iconPath=${
                  !track || branch.hasTrace
                    ? mdiCheckboxMarkedOutline
                    : mdiCheckboxBlankOutline
                }
                @focus=${this._selectNode(
                  branch.option,
                  branch.path,
                  "chooseOption"
                )}
                ?track=${branch.hasTrace}
                ?active=${this.selected === branch.path}
                .notEnabled=${branch.disabled}
                role="img"
                aria-label=${ifDefined(this.labels?.[branch.path])}
                aria-current=${ifDefined(this.selected === branch.path || undefined)}
              ></hat-graph-node>
              ${this._renderBranchActions(branch.children, graphEnd)}
            </div>
          `
        )}
        ${
          // An empty default branch leads nowhere when nothing follows.
          graphEnd && !defaultBranch.children.length
            ? nothing
            : html`<div
                ?track=${defaultBranch.hasTrace}
                ?unfinished=${defaultBranch.unfinished}
              >
                <hat-graph-spacer
                  aria-hidden="true"
                  ?track=${defaultBranch.hasTrace}
                ></hat-graph-spacer>
                ${this._renderBranchActions(defaultBranch.children, graphEnd)}
              </div>`
        }
      </hat-graph-branch>
    `;
  }

  private _renderIfNode(
    node: TraceActionNode<IfAction>,
    graphStart = false,
    graphEnd = false
  ) {
    const { config, path, track } = node;
    const [thenBranch, elseBranch] = node.branches;
    return html`
      <hat-graph-branch
        .end=${graphEnd}
        tabindex=${node.hasTrace ? "0" : "-1"}
        @focus=${this._selectNode(config, path, "action")}
        ?track=${track}
        ?active=${this.selected === path}
        .notEnabled=${node.disabled}
        role="group"
        aria-label=${ifDefined(this.labels?.[path])}
        aria-current=${ifDefined(this.selected === path || undefined)}
        aria-disabled=${ifDefined(node.disabled || undefined)}
      >
        <hat-graph-node
          .graphStart=${graphStart}
          .iconPath=${mdiCallSplit}
          building-block
          ?track=${track}
          ?active=${this.selected === path}
          .notEnabled=${node.disabled}
          .error=${node.error}
          slot="head"
          nofocus
          aria-hidden="true"
        ></hat-graph-node>
        <div
          class="graph-container"
          ?track=${thenBranch.hasTrace}
          ?unfinished=${thenBranch.unfinished}
        >
          <hat-graph-node
            .iconPath=${mdiCallReceived}
            ?track=${thenBranch.hasTrace}
            ?active=${this.selected === path}
            .notEnabled=${thenBranch.disabled}
            nofocus
            aria-hidden="true"
          ></hat-graph-node>
          ${this._renderBranchActions(thenBranch.children, graphEnd)}
        </div>
        ${
          config.else
            ? html`<div
                class="graph-container"
                ?track=${elseBranch.hasTrace}
                ?unfinished=${elseBranch.unfinished}
              >
                <hat-graph-node
                  .iconPath=${mdiCallMissed}
                  ?track=${elseBranch.hasTrace}
                  ?active=${this.selected === path}
                  .notEnabled=${elseBranch.disabled}
                  nofocus
                  aria-hidden="true"
                ></hat-graph-node
                >${this._renderBranchActions(elseBranch.children, graphEnd)}
              </div>`
            : graphEnd
              ? nothing
              : html`<hat-graph-spacer
                  aria-hidden="true"
                  ?track=${elseBranch.hasTrace}
                ></hat-graph-spacer>`
        }
      </hat-graph-branch>
    `;
  }

  private _renderConditionNode(
    model: TraceNode<Condition>,
    graphStart = false
  ) {
    const { config: node, path, track, hasTrace } = model;
    const passed = model.condition?.passed ?? false;
    const failed = model.condition?.failed ?? false;
    const condition = expandConditionWithShorthand(node).condition;
    return html`
      <hat-graph-branch
        @focus=${this._selectNode(node, path, "condition")}
        ?track=${track}
        ?active=${this.selected === path}
        .notEnabled=${model.disabled}
        role="group"
        aria-label=${ifDefined(this.labels?.[path])}
        aria-current=${ifDefined(this.selected === path || undefined)}
        aria-disabled=${ifDefined(model.disabled || undefined)}
        tabindex=${hasTrace ? "0" : "-1"}
        short
      >
        <hat-graph-node
          .graphStart=${graphStart}
          slot="head"
          ?track=${track}
          ?active=${this.selected === path}
          .notEnabled=${model.disabled}
          .error=${model.error}
          ?building-block=${CONDITION_BUILDING_BLOCKS.includes(condition)}
          nofocus
          aria-hidden="true"
        >
          <ha-condition-icon
            slot="icon"
            .condition=${condition}
          ></ha-condition-icon>
        </hat-graph-node>
        <div
          style=${`width: ${NODE_SIZE + SPACING}px;`}
          graph-start
          graph-end
        ></div>
        <div ?track=${passed}></div>
        <hat-graph-node
          .iconPath=${mdiClose}
          nofocus
          aria-hidden="true"
          ?track=${failed}
          ?active=${this.selected === path}
          .notEnabled=${model.disabled}
        ></hat-graph-node>
      </hat-graph-branch>
    `;
  }

  private _renderRepeatNode(
    model: TraceActionNode<RepeatAction>,
    graphStart = false,
    graphEnd = false
  ) {
    const { config: node, path, track } = model;
    const [branch] = model.branches;
    return html`
      <hat-graph-branch
        .end=${graphEnd}
        tabindex=${model.hasTrace ? "0" : "-1"}
        @focus=${this._selectNode(node, path, "action")}
        ?track=${track}
        ?active=${this.selected === path}
        .notEnabled=${model.disabled}
        role="group"
        aria-label=${ifDefined(this.labels?.[path])}
        aria-current=${ifDefined(this.selected === path || undefined)}
        aria-disabled=${ifDefined(model.disabled || undefined)}
      >
        <hat-graph-node
          .graphStart=${graphStart}
          .iconPath=${mdiRefresh}
          building-block
          ?track=${track}
          ?active=${this.selected === path}
          .notEnabled=${model.disabled}
          .error=${model.error}
          .badge=${model.badge}
          slot="head"
          nofocus
          aria-hidden="true"
        ></hat-graph-node>
        <div
          class="repeat-sequence"
          ?track=${branch.hasTrace}
          ?unfinished=${branch.unfinished}
        >
          ${this._renderBranchActions(branch.children, graphEnd)}
        </div>
      </hat-graph-branch>
    `;
  }

  private _renderServiceNode(
    model: TraceActionNode<ServiceAction>,
    graphStart = false
  ) {
    const { config: node, path, track } = model;
    // Traces keep the config as it was stored, so both the modern `action:`
    // and the legacy `service:` key can show up here. A templated service is
    // not resolvable to an icon, so it keeps the generic glyph.
    const service = node.action ?? (node as { service?: string }).service;
    const knownService = service && !hasTemplate(service) ? service : undefined;
    return html`
      <hat-graph-node
        .graphStart=${graphStart}
        .iconPath=${knownService ? undefined : mdiRoomService}
        @focus=${this._selectNode(node, path, "action")}
        ?track=${track}
        ?active=${this.selected === path}
        .notEnabled=${model.disabled}
        .error=${model.error}
        role="img"
        aria-label=${ifDefined(this.labels?.[path])}
        aria-current=${ifDefined(this.selected === path || undefined)}
        tabindex=${model.hasTrace ? "0" : "-1"}
      >
        ${
          knownService
            ? html`<ha-service-icon
                slot="icon"
                .service=${knownService}
              ></ha-service-icon>`
            : nothing
        }
      </hat-graph-node>
    `;
  }

  private _renderWaitNode(
    model: TraceActionNode<WaitAction | WaitForTriggerAction>,
    graphStart = false,
    graphEnd = false
  ) {
    const { config: node, path, track } = model;
    if (model.branches.length) {
      return this._renderWaitBranches(model, graphStart, graphEnd);
    }
    return html`
      <hat-graph-node
        .graphStart=${graphStart}
        .iconPath=${
          ACTION_ICONS[
            "wait_for_trigger" in node ? "wait_for_trigger" : "wait_template"
          ]
        }
        ?building-block=${"wait_for_trigger" in node}
        @focus=${this._selectNode(node, path, "action")}
        ?track=${track}
        ?active=${this.selected === path}
        .notEnabled=${model.disabled}
        .error=${model.error}
        role="img"
        aria-label=${ifDefined(this.labels?.[path])}
        aria-current=${ifDefined(this.selected === path || undefined)}
        tabindex=${model.hasTrace ? "0" : "-1"}
      ></hat-graph-node>
    `;
  }

  private _renderWaitBranches(
    node: TraceActionNode<WaitAction | WaitForTriggerAction>,
    graphStart: boolean,
    graphEnd: boolean
  ) {
    const { config, path, track } = node;
    const branchIcons = [mdiCallReceived, mdiTimerOffOutline];
    return html`
      <hat-graph-branch
        .end=${graphEnd}
        tabindex=${node.hasTrace ? "0" : "-1"}
        @focus=${this._selectNode(config, path, "action")}
        ?track=${track}
        ?active=${this.selected === path}
        .notEnabled=${node.disabled}
        role="group"
        aria-label=${ifDefined(this.labels?.[path])}
        aria-current=${ifDefined(this.selected === path || undefined)}
        aria-disabled=${ifDefined(node.disabled || undefined)}
      >
        <hat-graph-node
          .graphStart=${graphStart}
          .iconPath=${
            ACTION_ICONS[
              "wait_for_trigger" in config
                ? "wait_for_trigger"
                : "wait_template"
            ]
          }
          building-block
          ?track=${track}
          ?active=${this.selected === path}
          .notEnabled=${node.disabled}
          .error=${node.error}
          slot="head"
          nofocus
          aria-hidden="true"
        ></hat-graph-node>
        ${node.branches.map((branch, i) =>
          branch.children.length
            ? html`<div
                class="graph-container"
                ?track=${branch.hasTrace}
                ?unfinished=${branch.unfinished}
              >
                <hat-graph-node
                  .iconPath=${branchIcons[i]}
                  ?track=${branch.hasTrace}
                  ?active=${this.selected === path}
                  .notEnabled=${branch.disabled}
                  nofocus
                  aria-hidden="true"
                ></hat-graph-node>
                ${this._renderBranchActions(branch.children, graphEnd)}
              </div>`
            : graphEnd
              ? nothing
              : html`<hat-graph-spacer
                  aria-hidden="true"
                  ?track=${branch.hasTrace}
                ></hat-graph-spacer>`
        )}
      </hat-graph-branch>
    `;
  }

  private _renderSequenceNode(
    model: TraceActionNode<SequenceAction>,
    graphStart = false,
    graphEnd = false
  ) {
    const { config: node, path, track } = model;
    const [branch] = model.branches;
    return html`
      <hat-graph-branch
        .end=${graphEnd}
        tabindex=${model.hasTrace ? "0" : "-1"}
        @focus=${this._selectNode(node, path, "action")}
        ?track=${track}
        ?active=${this.selected === path}
        .notEnabled=${model.disabled}
        role="group"
        aria-label=${ifDefined(this.labels?.[path])}
        aria-current=${ifDefined(this.selected === path || undefined)}
        aria-disabled=${ifDefined(model.disabled || undefined)}
      >
        <div
          class="graph-container"
          ?track=${branch.hasTrace}
          ?unfinished=${branch.unfinished}
        >
          <hat-graph-node
            .graphStart=${graphStart}
            .iconPath=${mdiFormatListNumbered}
            building-block
            ?track=${track}
            ?active=${this.selected === path}
            .notEnabled=${model.disabled}
            .error=${model.error}
            slot="head"
            nofocus
            aria-hidden="true"
          ></hat-graph-node>
          ${this._renderBranchActions(branch.children, graphEnd)}
        </div>
      </hat-graph-branch>
    `;
  }

  private _renderParallelNode(
    model: TraceActionNode<ParallelAction>,
    graphStart = false,
    graphEnd = false
  ) {
    const { config: node, path, track } = model;
    return html`
      <hat-graph-branch
        .end=${graphEnd}
        tabindex=${model.hasTrace ? "0" : "-1"}
        @focus=${this._selectNode(node, path, "action")}
        ?track=${track}
        ?active=${this.selected === path}
        .notEnabled=${model.disabled}
        role="group"
        aria-label=${ifDefined(this.labels?.[path])}
        aria-current=${ifDefined(this.selected === path || undefined)}
        aria-disabled=${ifDefined(model.disabled || undefined)}
      >
        <hat-graph-node
          .graphStart=${graphStart}
          .iconPath=${mdiShuffleDisabled}
          building-block
          ?track=${track}
          ?active=${this.selected === path}
          .notEnabled=${model.disabled}
          .error=${model.error}
          slot="head"
          nofocus
          aria-hidden="true"
        ></hat-graph-node>
        ${model.branches.map(
          (branch) =>
            html`<div
              ?track=${branch.hasTrace}
              ?unfinished=${branch.unfinished}
            >
              ${this._renderBranchActions(branch.children, graphEnd)}
            </div>`
        )}
      </hat-graph-branch>
    `;
  }

  private _renderOtherNode(model: TraceActionNode, graphStart = false) {
    const { config: node, path, track } = model;
    return html`
      <hat-graph-node
        .graphStart=${graphStart}
        .iconPath=${ACTION_ICONS[model.actionType] || mdiCodeBrackets}
        @focus=${this._selectNode(node, path, "action")}
        ?track=${track}
        ?active=${this.selected === path}
        .error=${model.error}
        .notEnabled=${model.disabled}
        role="img"
        aria-label=${ifDefined(this.labels?.[path])}
        aria-current=${ifDefined(this.selected === path || undefined)}
      ></hat-graph-node>
    `;
  }

  protected render() {
    try {
      const tree = this._buildTree(this.trace);
      const paths = tree.trackedPaths;
      const triggerNodes = tree.triggers?.map((node) =>
        this._renderTrigger(node)
      );
      return html`
        <div class="graph-scroll ha-scrollbar">
          <div class="parent graph-container">
            ${
              triggerNodes
                ? html`<hat-graph-branch
                    start
                    .short=${triggerNodes.length < 2}
                  >
                    ${triggerNodes}
                  </hat-graph-branch>`
                : ""
            }
            ${tree.conditions.map((node) => this._renderConditionNode(node))}
            ${tree.actions.map((node, i) =>
              this._renderActionNode(
                node,
                false,
                !tree.sequence.length && i === tree.actions.length - 1
              )
            )}
            ${tree.sequence.map((node, i) =>
              this._renderActionNode(
                node,
                i === 0,
                i === tree.sequence.length - 1
              )
            )}
          </div>
        </div>
        <div class="actions">
          <ha-icon-button
            label=${this._localize(
              "ui.panel.config.automation.trace.previous_tracked_node"
            )}
            .disabled=${paths.length === 0 || paths[0] === this.selected}
            @click=${this._previousTrackedNode}
            .path=${mdiChevronUp}
          ></ha-icon-button>
          <ha-icon-button
            label=${this._localize(
              "ui.panel.config.automation.trace.next_tracked_node"
            )}
            .disabled=${
              paths.length === 0 || paths[paths.length - 1] === this.selected
            }
            @click=${this._nextTrackedNode}
            .path=${mdiChevronDown}
          ></ha-icon-button>
        </div>
      `;
    } catch (err: any) {
      if (__DEV__) {
        // eslint-disable-next-line no-console
        console.log("Error creating script graph:", err);
      }
      return html`
        <div class="error">
          Error rendering graph. Please download trace and share with the
          developers.
        </div>
      `;
    }
  }

  protected updated(changedProps: PropertyValues<this>) {
    super.updated(changedProps);

    if (!changedProps.has("trace") && !changedProps.has("selected")) {
      return;
    }

    // Scroll to active node when selection changes
    if (changedProps.has("selected")) {
      this._activeNode?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }

    if (!changedProps.has("trace")) {
      return;
    }

    // If trace changed and we have no or an invalid selection, select first option.
    const tree = this._buildTree(this.trace);
    if (!this.selected || !tree.trackedNodes[this.selected]) {
      const firstNode = tree.firstTracked;
      if (firstNode) {
        fireEvent(this, "graph-node-selected", firstNode);
      }
    }
  }

  private _previousTrackedNode() {
    const prev = this._buildTree(this.trace).previousTracked(this.selected!);
    if (prev) {
      fireEvent(this, "graph-node-selected", prev);
    }
  }

  private _nextTrackedNode() {
    const next = this._buildTree(this.trace).nextTracked(this.selected!);
    if (next) {
      fireEvent(this, "graph-node-selected", next);
    }
  }

  static get styles() {
    return css`
      :host {
        display: grid;
        overflow: hidden;
        position: relative;
        --stroke-clr: var(
          --stroke-color,
          var(--ha-color-border-neutral-normal)
        );
        --connector-clr: var(
          --connector-color,
          var(--ha-color-border-neutral-loud)
        );
        --active-clr: var(--active-color, var(--primary-color));
        --track-clr: var(
          --track-color,
          var(--ha-color-fill-success-loud-resting)
        );
        --hover-clr: var(--hover-color, var(--primary-color));
        --disabled-clr: var(
          --disabled-color,
          var(--ha-color-border-neutral-loud)
        );
        --disabled-active-clr: rgba(var(--rgb-primary-color), 0.5);
        --disabled-hover-clr: rgba(var(--rgb-primary-color), 0.7);
        /* Same chain as ha-card, so nodes match the editor rows. */
        --background-clr: var(
          --ha-card-background,
          var(--card-background-color)
        );
        --default-icon-clr: var(--icon-color, var(--primary-text-color));
        --icon-clr: var(--secondary-text-color);

        --hat-graph-spacing: ${SPACING}px;
        --hat-graph-node-size: ${NODE_SIZE}px;
        --hat-graph-branch-height: ${BRANCH_HEIGHT}px;
      }
      .graph-scroll {
        grid-area: 1 / 1;
        overflow: auto;
        min-width: 0;
        min-height: 0;
      }
      .graph-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        min-width: fit-content;
      }
      .repeat-sequence {
        padding-inline: var(--ha-space-2);
        padding-block-end: var(--ha-space-2);
        /* Offset the visual padding so the connector stays attached. */
        margin-block-end: calc(var(--ha-space-2) * -1);
        background-color: var(
          --ha-card-background,
          var(--card-background-color)
        );
        border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg));
      }
      .actions {
        display: flex;
        flex-direction: column;
        grid-area: 1 / 1;
        justify-self: end;
        align-self: start;
        margin-top: var(--ha-space-2);
        margin-inline-end: var(--ha-space-5);
        z-index: 1;
        background-color: color-mix(
          in srgb,
          var(--card-background-color) 70%,
          transparent
        );
        backdrop-filter: blur(8px);
        border-radius: var(--ha-border-radius-pill);
      }
      .parent {
        margin-left: 8px;
        margin-top: 16px;
      }
      .error {
        padding: 16px;
        max-width: 300px;
      }
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hat-script-graph": HatScriptGraph;
  }
}
