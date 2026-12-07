import { mdiCheck, mdiContentCopy } from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../common/decorators/consume";
import { consumeEntityState } from "../../common/decorators/consume-context-entry";
import type { HASSDomCurrentTargetEvent } from "../../common/dom/fire_event";
import { isStructuredAttributeValue } from "../../common/entity/attribute_value";
import { copyToClipboard } from "../../common/util/copy-clipboard";
import {
  configContext,
  formattersContext,
  internationalizationContext,
  registriesContext,
} from "../../data/context";
import {
  computeEntityDetails,
  formatDisplayAttributeValue,
  type EntityDetailItem,
  type EntityDetails,
} from "../../data/entity/entity_details";
import { showToast } from "../../util/toast";
import "../ha-attribute-value";
import "../ha-icon-button";
import "../ha-svg-icon";
import "../ha-yaml-editor";
import "../item/ha-list-item-base";
import "../item/ha-list-item-button";
import "../list/ha-grouped-list";

export type EntityDetailsDisplay = "translated" | "raw" | "both";

const COPY_FEEDBACK_DURATION = 4000;

/**
 * @element ha-entity-details
 *
 * @summary
 * The details of one entity: an Entity group (ID, state, timestamps and
 * optionally device and area) and an Attributes group, or the same data as
 * read-only YAML. Text can show translated, as stored, or both.
 *
 * @attr {string} entity-id - The entity to show.
 * @attr {boolean} yaml-mode - Shows the details as read-only YAML.
 * @attr {"translated"|"raw"|"both"} display - Which text to show. `both` shows the stored text under the translated text when they differ.
 * @attr {boolean} copy-values - Every value gets its own copy button. Without it, only the entity ID row copies, when the row is pressed.
 * @attr {boolean} show-registry - Shows the device and area rows.
 * @attr {boolean} show-links - Links the device, area and timestamps to their pages.
 * @attr {boolean} in-dialog - Passed to the YAML editor.
 * @attr {"stacked"|"split"} layout - `split` puts the groups side by side when there is room.
 */
@customElement("ha-entity-details")
export class HaEntityDetails extends LitElement {
  @property({ attribute: "entity-id" }) public entityId?: string;

  @property({ type: Boolean, attribute: "yaml-mode" }) public yamlMode = false;

  @property() public display: EntityDetailsDisplay = "translated";

  @property({ type: Boolean, attribute: "copy-values" }) public copyValues =
    false;

  @property({ type: Boolean, attribute: "show-registry" })
  public showRegistry = false;

  @property({ type: Boolean, attribute: "show-links" }) public showLinks =
    false;

  @property({ type: Boolean, attribute: "in-dialog" }) public inDialog = false;

  @property({ reflect: true }) public layout: "stacked" | "split" = "stacked";

  @state()
  @consumeEntityState({ entityIdPath: ["entityId"] })
  private _stateObj?: HassEntityState;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _config!: ContextType<typeof configContext>;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @state() private _copiedKey?: string;

  private _copyFeedbackTimeout?: number;

  private _computeDetails = memoizeOne(computeEntityDetails);

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._clearCopyFeedback();
  }

  protected willUpdate(changedProps: PropertyValues): void {
    if (changedProps.has("entityId")) {
      this._clearCopyFeedback();
    }
    if (changedProps.has("showRegistry") && this.showRegistry) {
      // Unnamed devices are labelled with a string from the config fragment
      this._i18n.loadFragmentTranslation("config");
    }
  }

  private _clearCopyFeedback() {
    window.clearTimeout(this._copyFeedbackTimeout);
    this._copyFeedbackTimeout = undefined;
    this._copiedKey = undefined;
  }

  private _getDetails(stateObj: HassEntityState): EntityDetails {
    return this._computeDetails(
      stateObj,
      this._formatters,
      this._i18n.localize,
      this._i18n.locale,
      this._config.config,
      this._registries
    );
  }

  protected render() {
    const stateObj = this._stateObj;

    if (!stateObj) {
      return nothing;
    }

    const details = this._getDetails(stateObj);

    if (this.yamlMode) {
      return html`<ha-yaml-editor
        .value=${details.yaml}
        read-only
        auto-update
        .inDialog=${this.inDialog}
      ></ha-yaml-editor>`;
    }

    const entityItems = details.entity.filter(
      (item) =>
        item.value !== undefined &&
        (this.showRegistry || (item.key !== "device" && item.key !== "area"))
    );

    return html`
      <div class="groups">
        <ha-grouped-list
          .header=${this._i18n.localize("ui.dialogs.more_info_control.entity")}
        >
          ${entityItems.map((item) => this._renderItem(item, stateObj, false))}
        </ha-grouped-list>
        <ha-grouped-list
          .header=${this._i18n.localize(
            "ui.dialogs.more_info_control.attributes"
          )}
        >
          ${
            details.attributes.length === 0
              ? html`<div class="empty">
                  ${this._i18n.localize("ui.common.none")}
                </div>`
              : details.attributes.map((item) =>
                  this._renderItem(item, stateObj, true)
                )
          }
        </ha-grouped-list>
      </div>
    `;
  }

  /** The text a copy puts on the clipboard. */
  private _copyText(
    item: EntityDetailItem,
    stateObj: HassEntityState,
    isAttribute: boolean
  ): string {
    if (this.display !== "translated") {
      return item.rawValue;
    }

    if (item.value !== undefined) {
      return item.value;
    }

    // Structured values show as YAML, which is also their stored text
    return isAttribute &&
      !isStructuredAttributeValue(stateObj.attributes[item.key])
      ? formatDisplayAttributeValue(stateObj, item.key, this._formatters)
      : item.rawValue;
  }

  /** Entity fields and attributes can share a key, so rows are told apart by group. */
  private _itemId(item: EntityDetailItem, isAttribute: boolean): string {
    return `${isAttribute ? "attribute" : "entity"}:${item.key}`;
  }

  private _renderItem(
    item: EntityDetailItem,
    stateObj: HassEntityState,
    isAttribute: boolean
  ) {
    const content = html`<div class="row" slot="content">
      ${this._renderLabel(item)}${this._renderValue(item, stateObj, isAttribute)}
    </div>`;

    const itemId = this._itemId(item, isAttribute);

    const copied = this._copiedKey === itemId;

    // Structured values can be large, so their copy label leaves the value out
    // and the row is never checked for an empty value
    const structured =
      isAttribute && isStructuredAttributeValue(stateObj.attributes[item.key]);

    const copyLabel = () =>
      structured
        ? this._i18n.localize("ui.dialogs.more_info_control.copy_label", {
            label: item.label,
          })
        : this._i18n.localize("ui.dialogs.more_info_control.copy_value", {
            label: item.label,
            value: this._copyText(item, stateObj, isAttribute),
          });

    if (this.copyValues) {
      // Each value copies with its own button, so links in values still work
      return html`<ha-list-item-base>
        ${content}
        ${
          !structured && item.rawValue === ""
            ? nothing
            : html`<ha-icon-button
                slot="end"
                class=${copied ? "copy-success" : ""}
                .label=${copyLabel()}
                .path=${copied ? mdiCheck : mdiContentCopy}
                data-key=${itemId}
                @click=${this._copyItem}
              ></ha-icon-button>`
        }
      </ha-list-item-base>`;
    }

    if (isAttribute || item.key !== "entity_id") {
      return html`<ha-list-item-base>${content}</ha-list-item-base>`;
    }

    // The entity ID row copies when the whole row is pressed
    return html`<ha-list-item-button
      aria-label=${copyLabel()}
      data-key=${itemId}
      @click=${this._copyItem}
    >
      ${content}
      <ha-svg-icon
        class=${copied ? "copy-success" : ""}
        slot="end"
        .path=${copied ? mdiCheck : mdiContentCopy}
      ></ha-svg-icon>
    </ha-list-item-button>`;
  }

  private _renderLabel(item: EntityDetailItem): TemplateResult {
    if (this.display === "raw") {
      return html`<div class="label"><code>${item.rawLabel}</code></div>`;
    }

    return html`<div class="label">
      <span>${item.label}</span>
      ${
        this.display === "both" && item.label !== item.rawLabel
          ? html`<code class="raw">${item.rawLabel}</code>`
          : nothing
      }
    </div>`;
  }

  private _renderValue(
    item: EntityDetailItem,
    stateObj: HassEntityState,
    isAttribute: boolean
  ): TemplateResult {
    const link = (content: TemplateResult | string) =>
      this.showLinks && item.href
        ? html`<a href=${item.href}>${content}</a>`
        : content;

    if (this.display === "raw") {
      return html`<div class="value">
        ${link(html`<code>${item.rawValue}</code>`)}
      </div>`;
    }

    const translated =
      item.value ??
      html`<ha-attribute-value
        .stateObj=${stateObj}
        .attribute=${item.key}
      ></ha-attribute-value>`;

    const main = link(translated);

    // Structured values already show as YAML, so the stored text would repeat
    // them
    const showRaw =
      this.display === "both" &&
      !(
        isAttribute && isStructuredAttributeValue(stateObj.attributes[item.key])
      ) &&
      item.rawValue !==
        (item.value ??
          formatDisplayAttributeValue(stateObj, item.key, this._formatters));

    return html`<div class="value">
      <span>${main}</span>
      ${showRaw ? html`<code class="raw">${item.rawValue}</code>` : nothing}
    </div>`;
  }

  private async _copyItem(ev: HASSDomCurrentTargetEvent<HTMLElement>) {
    const itemId = ev.currentTarget.dataset.key;

    const stateObj = this._stateObj;

    const details = stateObj ? this._getDetails(stateObj) : undefined;

    const isAttribute = itemId?.startsWith("attribute:") ?? false;

    const item = details
      ? (isAttribute ? details.attributes : details.entity).find(
          (entry) => this._itemId(entry, isAttribute) === itemId
        )
      : undefined;

    if (!itemId || !stateObj || !item) {
      return;
    }

    await copyToClipboard(this._copyText(item, stateObj, isAttribute));

    // The details can switch to another entity while the clipboard is written
    if (this._stateObj?.entity_id === stateObj.entity_id) {
      this._copiedKey = itemId;
      window.clearTimeout(this._copyFeedbackTimeout);
      this._copyFeedbackTimeout = window.setTimeout(() => {
        this._copiedKey = undefined;
        this._copyFeedbackTimeout = undefined;
      }, COPY_FEEDBACK_DURATION);
    }

    showToast(this, {
      message: this._i18n.localize("ui.common.copied_clipboard"),
      duration: COPY_FEEDBACK_DURATION,
    });
  }

  static styles: CSSResultGroup = css`
    :host {
      display: block;
      container-type: inline-size;
    }

    .groups {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--ha-space-6);
      align-items: start;
    }

    @container (min-width: 720px) {
      :host([layout="split"]) .groups {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr);
        gap: var(--ha-space-4);
      }
    }

    ha-list-item-base,
    ha-list-item-button {
      --ha-row-item-padding-block: var(--ha-space-2);
      --ha-row-item-min-height: 40px;
      --ha-row-item-gap: var(--ha-space-3);
      --mdc-icon-size: 20px;
      --ha-icon-button-size: 32px;
    }

    .row {
      display: flex;
      flex-direction: row;
      align-items: center;
      gap: var(--ha-space-3);
    }

    .label,
    .value {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .label {
      flex: 1;
      color: var(--secondary-text-color);
    }

    .value {
      align-items: flex-end;
      max-width: 60%;
      text-align: end;
      overflow-wrap: anywhere;
    }

    code {
      font-family: var(--ha-font-family-code);
      font-size: var(--ha-font-size-s);
      overflow-wrap: anywhere;
      white-space: pre-wrap;
    }

    code.raw {
      color: var(--secondary-text-color);
    }

    a {
      color: var(--primary-color);
      text-decoration: none;
    }

    .copy-success {
      color: var(--success-color);
    }

    .empty {
      color: var(--secondary-text-color);
      text-align: center;
      padding: var(--ha-space-3) var(--ha-space-4);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-entity-details": HaEntityDetails;
  }
}
