import type { ContextType } from "@lit/context";
import { mdiAlert, mdiLinkVariantOff } from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../../common/decorators/consume";
import { ensureArray } from "../../../../../common/array/ensure-array";
import { fireEvent } from "../../../../../common/dom/fire_event";
import { capitalizeFirstLetter } from "../../../../../common/string/capitalize-first-letter";
import "../../../../../components/animation/ha-fade-in";
import "../../../../../components/ha-alert";
import "../../../../../components/ha-button";
import "../../../../../components/ha-spinner";
import "../../../../../components/ha-svg-icon";
import "../../../../../components/ha-trigger-icon";
import "../../../../../components/item/ha-list-item-option";
import type { HaListSelectable } from "../../../../../components/list/ha-list-selectable";
import "../../../../../components/list/ha-list-selectable";
import type { TriggerCondition } from "../../../../../data/automation";
import {
  automationTriggerContext,
  hasCustomTriggerId,
  triggerOptionsResolved,
  type AutomationTriggerContext,
  type TriggerIdOption,
} from "../../trigger/automation-trigger-id";
import {
  describeHassFromContexts,
  describeTrigger,
} from "../../../../../data/automation_i18n";
import {
  configContext,
  entitiesContext,
  formattersContext,
  fullEntitiesContext,
  internationalizationContext,
  statesContext,
} from "../../../../../data/context";
import type { EntityRegistryEntry } from "../../../../../data/entity/entity_registry";
import { rowStyles } from "../../styles";

@customElement("ha-automation-condition-trigger")
export class HaTriggerCondition extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: ContextType<typeof entitiesContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _config!: ContextType<typeof configContext>;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  @property({ attribute: false }) public condition!: TriggerCondition;

  @property({ type: Boolean }) public disabled = false;

  @state()
  @consume({ context: automationTriggerContext, subscribe: true })
  private _triggers?: AutomationTriggerContext;

  @state()
  @consume({ context: fullEntitiesContext, subscribe: true })
  private _entityReg: EntityRegistryEntry[] = [];

  public static get defaultConfig(): TriggerCondition {
    return {
      condition: "trigger",
      id: "",
    };
  }

  private get _describeHass() {
    return describeHassFromContexts(
      this._i18n,
      this._states,
      this._entities,
      this._config,
      this._formatters
    );
  }

  protected render() {
    const selectedIds = (ensureArray(this.condition.id) ?? []).filter(Boolean);
    const triggerIdOptions = this._triggers?.options ?? [];
    const missingIds = this._missingIds(this.condition.id, triggerIdOptions);
    const status = this._triggers?.blueprintStatus;
    const resolved = triggerOptionsResolved(this._triggers);

    if (!triggerIdOptions.length && !selectedIds.length) {
      switch (status) {
        case "loading":
          return html`<ha-fade-in .delay=${500}>
            <ha-spinner size="small"></ha-spinner>
          </ha-fade-in>`;
        case "failed":
          return this._i18n.localize(
            "ui.panel.config.automation.editor.conditions.type.trigger.blueprint_triggers_unavailable"
          );
        case "loaded":
          return this._i18n.localize(
            "ui.panel.config.automation.editor.conditions.type.trigger.blueprint_no_trigger_ids"
          );
        case undefined:
          return this._i18n.localize(
            "ui.panel.config.automation.editor.conditions.type.trigger.no_triggers"
          );
      }
    }

    return html`
      ${
        resolved && missingIds.length
          ? html`<ha-alert alert-type="warning">
              ${this._i18n.localize(
                "ui.panel.config.automation.editor.conditions.type.trigger.missing_triggers"
              )}
            </ha-alert>`
          : nothing
      }
      ${
        triggerIdOptions.some((option) => option.duplicate)
          ? html`<ha-alert alert-type="warning">
              ${this._i18n.localize(
                "ui.panel.config.automation.editor.conditions.type.trigger.duplicate_ids"
              )}
              <ha-button
                slot="action"
                size="s"
                variant="warning"
                appearance="filled"
                .disabled=${this.disabled}
                @click=${this._fixDuplicateIds}
              >
                ${this._i18n.localize(
                  "ui.panel.config.automation.editor.conditions.type.trigger.duplicate_ids_fix"
                )}
              </ha-button>
            </ha-alert>`
          : nothing
      }
      <ha-list-selectable
        multi
        controlled
        @ha-list-item-selected=${this._handleSelected}
        @ha-list-item-deselected=${this._handleDeselected}
      >
        ${triggerIdOptions.map(
          (option) => html`
            <ha-list-item-option
              .value=${option.id}
              .selected=${selectedIds.includes(option.id)}
              .disabled=${this.disabled}
              appearance="checkbox"
            >
              <span slot="start" class="trigger-row-leading">
                ${
                  this._triggers?.showIndices
                    ? html`<span class="trigger-index-badge"
                        >${option.index + 1}</span
                      >`
                    : nothing
                }
                <ha-trigger-icon
                  .trigger=${
                    "trigger" in option.trigger ? option.trigger.trigger : ""
                  }
                ></ha-trigger-icon>
              </span>
              <span slot="headline">
                ${capitalizeFirstLetter(
                  describeTrigger(
                    option.trigger,
                    this._describeHass,
                    this._entityReg
                  )
                )}
              </span>
              ${
                option.duplicate ||
                hasCustomTriggerId(option) ||
                !this._triggers?.showIndices
                  ? html`<span
                      slot="supporting-text"
                      class="trigger-id ${option.duplicate ? "duplicate" : ""}"
                    >
                      ${
                        option.duplicate
                          ? html`<ha-svg-icon
                              .path=${mdiAlert}
                              role="img"
                              aria-label=${this._i18n.localize(
                                "ui.panel.config.automation.editor.conditions.type.trigger.duplicate_id"
                              )}
                            ></ha-svg-icon>`
                          : nothing
                      }
                      <span class="trigger-id-text" title=${option.id}
                        >${option.id}</span
                      >
                    </span>`
                  : nothing
              }
            </ha-list-item-option>
          `
        )}
        ${missingIds.map(
          (id) => html`
            <ha-list-item-option
              .value=${id}
              .selected=${true}
              .disabled=${this.disabled}
              appearance="checkbox"
            >
              ${
                resolved
                  ? html`<span slot="start" class="missing-trigger-badge">
                      <ha-svg-icon .path=${mdiLinkVariantOff}></ha-svg-icon>
                      <span class="missing-trigger-id">${id}</span>
                    </span>`
                  : nothing
              }
              <span slot="headline">
                ${
                  resolved
                    ? this._i18n.localize(
                        "ui.panel.config.automation.editor.conditions.type.trigger.missing_trigger"
                      )
                    : id
                }
              </span>
            </ha-list-item-option>
          `
        )}
      </ha-list-selectable>
    `;
  }

  private _handleSelected = (ev: CustomEvent<number>) => {
    ev.stopPropagation();
    const list = ev.currentTarget as HaListSelectable;
    const item = list.items[ev.detail] as HTMLElement & { value?: string };
    const id = item?.value;
    if (!id) {
      return;
    }
    this._selectId(id, true);
  };

  private _handleDeselected = (ev: CustomEvent<number>) => {
    ev.stopPropagation();
    const list = ev.currentTarget as HaListSelectable;
    const item = list.items[ev.detail] as HTMLElement & { value?: string };
    const id = item?.value;
    if (!id) {
      return;
    }
    this._selectId(id, false);
  };

  private _selectId(id: string, checked: boolean) {
    const ids = (ensureArray(this.condition.id) ?? []).filter(Boolean);
    const selectedIds = checked
      ? ids.includes(id)
        ? ids
        : [...ids, id]
      : ids.filter((_id) => _id !== id);
    if (this._triggers?.select(this.condition, selectedIds)) {
      return;
    }
    fireEvent(this, "value-changed", {
      value: {
        ...this.condition,
        id: selectedIds.length ? selectedIds : "",
      },
    });
  }

  private _fixDuplicateIds = () => {
    if (!this.disabled) {
      return this._triggers?.fixDuplicateIds();
    }
    return undefined;
  };

  private _missingIds = memoizeOne(
    (ids: TriggerCondition["id"], triggerIdOptions: TriggerIdOption[]) => {
      const availableIds = new Set(triggerIdOptions.map((option) => option.id));
      return (ensureArray(ids) ?? []).filter(
        (id) => id && !availableIds.has(id)
      );
    }
  );

  static styles = [
    rowStyles,
    css`
      ha-alert {
        display: block;
        margin-bottom: var(--ha-space-4);
      }
      ha-list-selectable {
        --ha-list-gap: var(--ha-space-2);
        --ha-list-padding: 0;
        margin-inline: calc(var(--ha-space-4) * -1);
      }
      .trigger-row-leading {
        display: inline-flex;
        align-items: center;
      }
      ha-trigger-icon {
        color: var(--ha-color-on-neutral-quiet);
      }
      .missing-trigger-badge {
        display: inline-flex;
        align-items: center;
        gap: var(--ha-space-1);
        padding: 2px var(--ha-space-2);
        border-radius: var(--ha-border-radius-md);
        background: var(--ha-color-fill-warning-normal-resting);
        color: var(--ha-color-on-warning-normal);
        line-height: 18px;
      }
      .missing-trigger-badge ha-svg-icon {
        --mdc-icon-size: 18px;
        flex-shrink: 0;
      }
      .missing-trigger-id {
        font-family: var(--ha-font-family-code);
        font-size: var(--ha-font-size-s);
        max-width: 120px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .trigger-id {
        display: flex;
        align-items: center;
        gap: var(--ha-space-1);
        min-width: 0;
      }
      .trigger-id.duplicate {
        color: var(--ha-color-on-warning-normal);
      }
      .trigger-id ha-svg-icon {
        --mdc-icon-size: 16px;
        flex-shrink: 0;
      }
      .trigger-id-text {
        flex: 1 1 auto;
        min-width: 0;
        font-family: var(--ha-font-family-code);
        font-size: var(--ha-font-size-s);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      /* Reveal the full ID to keyboard users, who cannot hover for the title. */
      ha-list-item-option:focus-visible .trigger-id-text {
        white-space: normal;
        overflow-wrap: anywhere;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-condition-trigger": HaTriggerCondition;
  }
}
