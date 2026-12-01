import type { ContextType } from "@lit/context";
import type { HassConfig, HassEntities } from "home-assistant-js-websocket";
import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { ifDefined } from "lit/directives/if-defined";
import { styleMap } from "lit/directives/style-map";
import { computeTimelineColor } from "../../components/chart/timeline-color";
import { computeDomain } from "../../common/entity/compute_domain";
import { formatTimeWithSeconds } from "../../common/datetime/format_time";
import { useAmPm } from "../../common/datetime/use_am_pm";
import { consume } from "../../common/decorators/consume";
import { transform } from "../../common/decorators/transform";
import { fireEvent } from "../../common/dom/fire_event";
import { computeRTL } from "../../common/util/compute_rtl";
import "../../components/ha-icon-next";
import "../../components/ha-tooltip";
import {
  brandsAccessTokenContext,
  configContext,
  connectionContext,
  formattersContext,
  internationalizationContext,
  registriesContext,
  statesContext,
  uiContext,
} from "../../data/context";
import { UNAVAILABLE } from "../../data/entity/entity";
import type { LogbookEntry } from "../../data/logbook";
import { haStyle } from "../../resources/styles";
import type { HomeAssistantConfig, HomeAssistantUI } from "../../types";
import type {
  LogbookCause,
  LogbookCauseType,
  LogbookItem,
  LogbookItemValues,
  LogbookNameDetail,
  LogbookValue,
} from "./logbook-entry-model";
import {
  computeCausePhrase,
  computeLogbookItem,
  nodeColor,
} from "./logbook-entry-model";
import type { LogbookBrandValues } from "./logbook-entry-templates";
import {
  renderLogbookCauseIcon,
  renderLogbookGlyph,
  transitionArrow,
} from "./logbook-entry-templates";

type EntryLayout = "timeline" | "list" | "inline";

interface LogbookRenderItem extends LogbookItem {
  renderedTime: string;
  renderedValue: TemplateResult | string;
  isRTL: boolean;
}

export interface LogbookEntrySelectedDetail {
  item: LogbookEntry;
}

declare global {
  interface HASSDomEvents {
    "logbook-entry-selected": LogbookEntrySelectedDetail;
  }
}

@customElement("ha-logbook-entry")
class HaLogbookEntry extends LitElement {
  @property({ attribute: false }) public item!: LogbookEntry;

  @property({ attribute: false }) public userIdToName: Record<string, string> =
    {};

  @property({ attribute: false }) public systemUserIds = new Set<string>();

  @property({ type: Boolean, attribute: "no-detail" }) public noDetail = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ type: Boolean, attribute: false }) public noIcon = false;

  @property({ type: Boolean, attribute: false }) public graphColor = false;

  /** Overrides the node color, e.g. the color of the zone a person entered */
  @property({ attribute: false }) public nodeColor?: string;

  @property({ type: String, attribute: "name-detail" })
  public nameDetail?: LogbookNameDetail;

  @property({ type: Boolean, attribute: false }) public firstOfDay = false;

  @property({ type: Boolean, attribute: false }) public lastOfDay = false;

  @property({ type: Boolean, attribute: "show-cause" }) public showCause =
    false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _config!: HassConfig;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean | undefined>({
    transformer: ({ themes }) => themes?.darkMode,
  })
  private _darkMode?: boolean;

  // Not reactive: rows keep the names they rendered with instead of
  // rerendering on every state change.
  @consume({ context: statesContext, subscribe: true })
  private _states?: HassEntities | null;

  // Reading custom properties forces a style recalc, costly to repeat per row
  // while scrolling — resolve once and cache.
  private _computedStyle?: CSSStyleDeclaration;

  protected render() {
    const entry = this.item;
    const seenEntityIds: string[] = [];

    const isRTL = computeRTL(
      this._i18n.language,
      this._i18n.translationMetadata.translations
    );
    const item = computeLogbookItem(this._itemValues(isRTL), entry, {
      nameDetail: this.nameDetail,
      userIdToName: this.userIdToName,
      systemUserIds: this.systemUserIds,
    });

    const hideName = this.nameDetail === "none";
    const layout: EntryLayout =
      !this.narrow && !this.noIcon ? "timeline" : hideName ? "inline" : "list";
    const node = layout === "timeline" ? "icon" : "dot";

    const renderedTime = formatTimeWithSeconds(
      new Date(item.when),
      this._i18n.locale,
      this._config
    );

    const ctx: LogbookRenderItem = {
      ...item,
      renderedTime,
      renderedValue: this._renderValue(item.value, seenEntityIds),
      isRTL,
    };

    const clickable = !this.noDetail;
    // On wide screens the hover state carries the affordance; a chevron would
    // sit far away from the text it belongs to.
    const chevron = clickable && layout !== "timeline";

    return html`
      <div
        class="entry ${classMap({
          [`layout-${layout}`]: true,
          [`node-${node}`]: true,
          "last-of-day": this.lastOfDay,
          [`category-${ctx.category}`]: true,
          "time-am-pm": useAmPm(this._i18n.locale),
          clickable,
        })}"
        role=${ifDefined(clickable ? "button" : undefined)}
        tabindex=${ifDefined(clickable ? "0" : undefined)}
        @click=${this._rowClicked}
        @keydown=${this._rowKeydown}
      >
        ${
          layout === "timeline"
            ? html`<div class="time">
                <span class="time-content">${renderedTime}</span>
              </div>`
            : nothing
        }
        <div
          class="node ${classMap({
            "rail-trim-top": this.firstOfDay,
            "rail-trim-bottom": this.lastOfDay,
          })}"
        >
          ${this._renderNode(ctx, layout)}
        </div>
        <div class="body">
          <div class="content">
            ${
              layout === "timeline"
                ? this._renderTimeline(ctx)
                : layout === "list"
                  ? this._renderList(ctx)
                  : this._renderInline(ctx)
            }
          </div>
          ${chevron ? html`<ha-icon-next class="chevron"></ha-icon-next>` : nothing}
        </div>
      </div>
    `;
  }

  private _itemValues(isRTL: boolean): LogbookItemValues {
    return {
      states: this._states ?? {},
      registries: this._registries,
      isRTL,
      localize: this._i18n.localize,
      formatEntityState: this._formatters.formatEntityState,
      formatEntityAttributeValue: this._formatters.formatEntityAttributeValue,
    };
  }

  private _brandValues(): LogbookBrandValues {
    return {
      config: this._config,
      hassUrl: this._connection.hassUrl(),
      darkMode: this._darkMode,
    };
  }

  private _rowClicked() {
    if (this.noDetail) {
      return;
    }
    fireEvent(this, "logbook-entry-selected", { item: this.item });
  }

  private _rowKeydown(ev: KeyboardEvent) {
    if (ev.key !== "Enter" && ev.key !== " ") {
      return;
    }
    if (ev.target !== ev.currentTarget) {
      return;
    }
    ev.preventDefault();
    this._rowClicked();
  }

  private _renderTrailing(
    cause: LogbookCause | undefined,
    renderedTime: string
  ) {
    return html`<span class="trailing">
      ${cause ? this._renderCauseBadge(cause) : nothing}
      <span class="time-chip">${renderedTime}</span>
    </span>`;
  }

  private _renderCauseBadge(cause: LogbookCause) {
    return html`<ha-tooltip for="cause-badge">${cause.name}</ha-tooltip>
      <span class="cause-badge" id="cause-badge"
        >${renderLogbookCauseIcon(cause)}</span
      >`;
  }

  private _renderTimeline(ctx: LogbookRenderItem) {
    const hideName = this.nameDetail === "none";
    const valueIsState = ctx.value?.type === "state";
    return html`
      <div class="primary">
        <span class="primary-text"
          >${
            !hideName
              ? html`<span class="subject"
                    >${this._entityName(ctx.entityId, ctx.name)}</span
                  >${
                    ctx.renderedValue
                      ? valueIsState
                        ? html`<span class="arrow"
                            >${transitionArrow(ctx.isRTL)}</span
                          >`
                        : " "
                      : nothing
                  }`
              : nothing
          }${ctx.renderedValue}</span
        >
      </div>
      ${
        ctx.context
          ? html`<div class="secondary">
              <span class="secondary-text">${ctx.context}</span>
            </div>`
          : nothing
      }
      ${
        ctx.cause
          ? html`<div class="secondary">
              ${this._renderCauseLine(ctx.cause)}
            </div>`
          : nothing
      }
    `;
  }

  private _renderList(ctx: LogbookRenderItem) {
    const cause = ctx.cause;
    const showThirdLine = this.showCause && cause;
    return html`
      <div class="primary">
        <span class="subject">${this._entityName(ctx.entityId, ctx.name)}</span>
        <span class="value" title=${ctx.value?.text ?? ""}
          >${ctx.renderedValue}</span
        >
      </div>
      <div class="secondary">
        <span class="secondary-text">${ctx.context ?? nothing}</span>
        ${this._renderTrailing(
          showThirdLine ? undefined : cause,
          ctx.renderedTime
        )}
      </div>
      ${
        showThirdLine
          ? html`<div class="secondary">${this._renderCauseLine(cause)}</div>`
          : nothing
      }
    `;
  }

  private _renderCauseLine(cause: LogbookCause) {
    const { localize } = this._i18n;
    if (cause.entityId) {
      const prefixMap: Partial<Record<LogbookCauseType, string>> = {
        automation: localize("ui.components.logbook.cause.by_automation", {
          name: "",
        }),
        script: localize("ui.components.logbook.cause.by_script", {
          name: "",
        }),
        state: localize("ui.components.logbook.cause.by_state_change", {
          name: "",
        }),
      };
      const prefix = prefixMap[cause.type];
      return html`<span class="cause-line">
        ${prefix ?? nothing}<span class="cause-entity">${cause.name}</span>
      </span>`;
    }
    return html`<span class="cause-line"
      >${computeCausePhrase(localize, cause)}</span
    >`;
  }

  private _renderInline(ctx: LogbookRenderItem) {
    return html`
      <div class="primary">
        <span class="primary-text">${ctx.renderedValue}</span>
        ${this._renderTrailing(ctx.cause, ctx.renderedTime)}
      </div>
    `;
  }

  private _renderValue(
    value: LogbookValue | undefined,
    seenEntityIds: string[]
  ): TemplateResult | string {
    if (!value) {
      return "";
    }
    return value.type === "message"
      ? this._formatMessageWithPossibleEntity(value.text, seenEntityIds)
      : value.text;
  }

  private _entityName(
    entityId: string | undefined,
    entityName: string | undefined
  ) {
    const stateObj = entityId ? this._states?.[entityId] : undefined;
    return (
      entityName ||
      (stateObj ? this._formatters.formatEntityName(stateObj) : entityId)
    );
  }

  private _formatMessageWithPossibleEntity(
    message: string,
    seenEntities: string[]
  ) {
    if (message.indexOf(".") !== -1) {
      const messageParts = message.split(" ");
      for (let i = 0, size = messageParts.length; i < size; i++) {
        const stateObj = this._states?.[messageParts[i]];
        if (stateObj) {
          const entityId = messageParts[i];
          if (seenEntities.includes(entityId)) {
            return "";
          }
          seenEntities.push(entityId);
          const messageEnd = messageParts.splice(i);
          messageEnd.shift();
          return html`${messageParts.join(" ")}
          ${this._formatters.formatEntityName(stateObj)} ${messageEnd.join(" ")}`;
        }
      }
    }
    return message;
  }

  private _renderNode(item: LogbookItem, layout: EntryLayout) {
    const stateObj =
      item.glyph.type === "state" ? item.glyph.stateObj : undefined;
    const isUnavailable = this.item.state === UNAVAILABLE;
    const domain = stateObj ? computeDomain(stateObj.entity_id) : undefined;
    const isEnumDomain =
      domain === "select" ||
      domain === "input_select" ||
      (domain === "sensor" && stateObj!.attributes.device_class === "enum");
    const useGraphColor = this.graphColor || !isEnumDomain;
    const color =
      this.nodeColor ??
      (layout === "inline" && !isUnavailable && this.item.state && useGraphColor
        ? computeTimelineColor(
            this.item.state,
            (this._computedStyle ??= getComputedStyle(this)),
            stateObj
          )
        : nodeColor(item.category, stateObj));
    const style = color ? styleMap({ "--node-color": color }) : nothing;
    if (layout !== "timeline") {
      return html`<span
        class="dot ${classMap({ unavailable: isUnavailable })}"
        style=${style}
      ></span>`;
    }
    const unavailable =
      item.glyph.type === "state" && item.glyph.stateObj.state === UNAVAILABLE;
    return html`<div class="node-glyph" style=${style}>
      ${renderLogbookGlyph(this._brandValues(), this.item, item.glyph)}
      ${unavailable ? html`<span class="node-badge"></span>` : nothing}
    </div>`;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host {
          display: block;
          --cause-icon-size: 20px;
        }

        .entry {
          position: relative;
          display: grid;
          column-gap: var(--ha-space-3);
          width: 100%;
          box-sizing: border-box;
          /* No vertical padding: the rail must reach the row edges to stay continuous between nodes. */
          padding: 0 var(--logbook-horizontal-padding, var(--ha-space-4));
          grid-auto-rows: minmax(60px, auto);
          line-height: var(--ha-line-height-normal);
          align-items: stretch;
        }

        .entry.layout-timeline {
          grid-template-columns: 72px 36px minmax(0, 1fr);
          grid-auto-rows: minmax(72px, auto);
        }

        .entry.layout-list,
        .entry.layout-inline {
          grid-template-columns: 36px minmax(0, 1fr);
        }

        .entry.layout-inline {
          grid-auto-rows: minmax(40px, auto);
        }

        /* Dot node is 10px, so its column can shrink. */
        .entry.node-dot.layout-list,
        .entry.node-dot.layout-inline {
          grid-template-columns: 28px minmax(0, 1fr);
          column-gap: var(--ha-space-2);
        }

        .entry.category-automation {
          --category-color: var(
            --logbook-category-automation-color,
            var(--light-blue-color)
          );
        }

        .entry.category-integration {
          --category-color: var(
            --logbook-category-integration-color,
            var(--teal-color)
          );
        }

        .entry.clickable {
          cursor: pointer;
          user-select: none;
        }

        .entry.clickable:hover {
          background-color: rgba(var(--rgb-primary-text-color), 0.04);
        }

        .entry.clickable:focus-visible {
          outline: 2px solid var(--primary-color);
          outline-offset: -2px;
        }

        .time {
          display: flex;
          flex-direction: column;
          align-items: stretch;
          justify-content: center;
          text-align: end;
          font-size: var(--ha-font-size-s);
          color: var(--secondary-text-color);
          overflow: hidden;
        }

        .time-content {
          overflow: hidden;
          white-space: nowrap;
          text-overflow: ellipsis;
        }

        .node {
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          align-self: stretch;
        }

        /* Two rail segments (::before = top, ::after = bottom) with a 2px gap
           on each side of the node. --rail-gap = node half-size + 2px clearance. */
        .node::before,
        .node::after {
          content: "";
          position: absolute;
          left: 50%;
          width: 2px;
          transform: translateX(-50%);
          background-color: var(--divider-color);
          z-index: 0;
        }

        .node::before {
          top: 0;
          bottom: calc(50% + var(--rail-gap, 22px));
        }

        .node::after {
          top: calc(50% + var(--rail-gap, 22px));
          bottom: 0;
        }

        /* Dot is 10px — gap of 7px (5px radius + 2px clearance). */
        .entry.node-dot .node {
          --rail-gap: 9px;
        }

        /* Two-line dot rows (list): align dot to headline top.
           --dot-pos = padding-block (8px) + half normal line-height (12px) = 20px.
           Matches .content's padding-top + headline center — no dependency on
           track height, so Firefox grid-track sizing quirks don't affect it. */
        .entry.node-dot:not(.layout-inline) .node {
          --dot-pos: 20px;
          justify-content: flex-start;
          padding-top: calc(var(--dot-pos) - 5px);
        }

        .entry.node-dot:not(.layout-inline) .node::before {
          bottom: calc(100% - var(--dot-pos) + 9px);
        }

        .entry.node-dot:not(.layout-inline) .node::after {
          top: calc(var(--dot-pos) + 9px);
        }

        .node.rail-trim-top::before {
          display: none;
        }

        .node.rail-trim-bottom::after {
          display: none;
        }

        .node-glyph {
          --node-color: var(--category-color, var(--secondary-text-color));
          position: relative;
          z-index: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          box-sizing: border-box;
          width: 36px;
          height: 36px;
          border-radius: var(--ha-border-radius-circle);
          /* Opaque base so the rail reads as passing behind. */
          background-color: var(--card-background-color);
          color: var(--node-color);
          --mdc-icon-size: 24px;
        }

        /* Tinted fill via an opacity layer (color-mix is not safe for our
           browser support). */
        .node-glyph::before {
          content: "";
          position: absolute;
          inset: 0;
          border-radius: inherit;
          background-color: var(--node-color);
          opacity: 0.18;
        }

        .node-glyph > * {
          position: relative;
        }

        .node-badge {
          position: absolute;
          top: -1px;
          right: -1px;
          inset-inline-end: -1px;
          inset-inline-start: initial;
          z-index: 2;
          width: 9px;
          height: 9px;
          border-radius: var(--ha-border-radius-circle);
          background-color: var(--orange-color);
          border: 1.5px solid var(--card-background-color);
        }

        /* Entity state changes stay round; system/app events use a squircle. */
        .entry.category-automation .node-glyph,
        .entry.category-integration .node-glyph {
          border-radius: var(--ha-border-radius-md);
        }

        .node-glyph state-badge {
          margin: 0;
          color: inherit;
        }

        .dot {
          --node-color: var(--category-color, var(--secondary-text-color));
          position: relative;
          z-index: 1;
          width: 10px;
          height: 10px;
          border-radius: var(--ha-border-radius-circle);
          background-color: var(--node-color);
        }

        .dot.unavailable {
          background-color: transparent;
          border: 2px solid var(--disabled-color);
          box-sizing: border-box;
        }

        /* Discreet divider between rows, aligned to the content so it does
           not cross the rail. Suppressed on the last row of each day. */
        .body {
          display: flex;
          align-items: stretch;
          min-width: 0;
          border-bottom: 1px solid var(--divider-color);
        }

        .entry.last-of-day .body {
          border-bottom: none;
        }

        .chevron {
          align-self: center;
          flex-shrink: 0;
          margin-inline-start: var(--ha-space-2);
          color: var(--secondary-text-color);
        }

        .content {
          display: flex;
          flex-direction: column;
          justify-content: center;
          flex: 1;
          min-width: 0;
          gap: 2px;
        }

        /* List/inline: fixed padding instead of justify-content:center so
           the dot position (--dot-pos: 20px) matches headline center regardless
           of track height — avoid the Firefox min-height / grid-track bug. */
        .entry.layout-list .content {
          justify-content: flex-start;
          padding-block: var(--ha-space-2);
          gap: var(--ha-space-1);
        }

        .entry.layout-inline .content {
          gap: 0;
          justify-content: center;
        }

        .entry.layout-timeline .content {
          padding-block: var(--ha-space-2);
        }

        .primary {
          display: flex;
          /* Baseline-align so a wrapped multi-line value keeps the subject and
             the trailing time on its first line, while a single-line entry
             stays aligned with the text. */
          align-items: baseline;
          gap: var(--ha-space-2);
          color: var(--primary-text-color);
        }

        /* Inline is the only layout carrying the trailing block in .primary,
           and an icon badge has no baseline of its own — it would ride 5px
           above the text and miss the chevron's centerline. */
        .entry.layout-inline .primary {
          align-items: center;
        }

        .entry.layout-inline .primary-text:first-letter {
          text-transform: capitalize;
        }

        .primary-text {
          flex: 1;
          min-width: 0;
          /* Wrap long entries onto multiple lines instead of truncating them to
             a single line with an ellipsis. */
          overflow-wrap: anywhere;
        }

        .primary > .subject {
          flex: 1 1 auto;
          min-width: 0;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          font-weight: var(--ha-font-weight-medium);
        }

        .subject {
          font-weight: var(--ha-font-weight-medium);
        }

        .value {
          /* Don't shrink: the subject absorbs truncation so a short state stays
             whole. A long value wraps within its max-width instead of being cut
             off. */
          flex: 0 0 auto;
          max-width: 60%;
          overflow-wrap: anywhere;
          text-align: end;
        }

        .arrow {
          color: var(--disabled-color);
          padding: 0 2px;
        }

        .secondary {
          display: flex;
          align-items: center;
          gap: var(--ha-space-2);
          font-size: var(--ha-font-size-s);
          color: var(--secondary-text-color);
        }

        .secondary-text {
          flex: 1;
          min-width: 0;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .trailing {
          display: inline-flex;
          align-items: center;
          gap: var(--ha-space-2);
          flex-shrink: 0;
          font-size: var(--ha-font-size-s);
        }

        .cause-badge {
          display: inline-flex;
          align-items: center;
        }

        .time-chip {
          flex-shrink: 0;
          min-width: 4.5em;
          text-align: end;
          line-height: 1;
          font-size: var(--ha-font-size-s);
          color: var(--secondary-text-color);
          font-variant-numeric: tabular-nums;
        }

        .entry.time-am-pm .time-chip {
          min-width: 6em;
        }

        .cause-icon {
          flex-shrink: 0;
          --mdc-icon-size: var(--cause-icon-size);
          color: var(--secondary-text-color);
        }

        .cause-avatar {
          flex-shrink: 0;
          width: var(--cause-icon-size);
          height: var(--cause-icon-size);
          font-size: 9px;
        }

        /* The cause reads as one sentence on one line, truncating as a whole. */
        .cause-line {
          flex: 1;
          min-width: 0;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .cause-entity {
          font-weight: var(--ha-font-weight-medium);
          color: var(--primary-text-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-logbook-entry": HaLogbookEntry;
  }
}
