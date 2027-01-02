import type { ContextType } from "@lit/context";
import { mdiLinkVariantOff } from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { ensureArray } from "../../../../common/array/ensure-array";
import { capitalizeFirstLetter } from "../../../../common/string/capitalize-first-letter";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-tooltip";
import "../../../../components/ha-trigger-icon";
import type { TriggerCondition } from "../../../../data/automation";
import { describeTrigger } from "../../../../data/automation_i18n";
import {
  configContext,
  entitiesContext,
  formattersContext,
  fullEntitiesContext,
  internationalizationContext,
  statesContext,
} from "../../../../data/context";
import type { EntityRegistryEntry } from "../../../../data/entity/entity_registry";
import {
  automationTriggerContext,
  hasCustomTriggerId,
  triggerOptionsResolved,
  type AutomationTriggerContext,
} from "./automation-trigger-id";

@customElement("ha-automation-trigger-references")
export class HaAutomationTriggerReferences extends LitElement {
  @property({ attribute: false }) public condition!: TriggerCondition;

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

  @state()
  @consume({ context: fullEntitiesContext, subscribe: true })
  private _entityReg: EntityRegistryEntry[] = [];

  @state()
  @consume({ context: automationTriggerContext, subscribe: true })
  private _triggers?: AutomationTriggerContext;

  protected render() {
    const options = this._triggers?.options ?? [];
    const showIndices = this._triggers?.showIndices ?? false;
    const selectedIds = (ensureArray(this.condition.id) ?? []).filter(Boolean);
    const selectedTriggers = options.filter((option) =>
      selectedIds.includes(option.id)
    );
    const missingIds = selectedIds.filter(
      (id) => !options.some((option) => option.id === id)
    );
    const resolved = triggerOptionsResolved(this._triggers);

    if (options.length && !selectedIds.length) {
      return html`<span class="trigger-reference no-selection">
        ${this._i18n.localize(
          "ui.panel.config.automation.editor.conditions.type.trigger.no_triggers_selected"
        )}
      </span>`;
    }

    return [
      selectedTriggers.map(
        (option) => html`
          <span class="trigger-reference">
            <span
              id="trigger-index-badge-${option.index}"
              tabindex=${showIndices ? "0" : "-1"}
              class="trigger-index-badge ${showIndices ? "" : "hidden"}"
              aria-label=${this._i18n.localize(
                "ui.panel.config.automation.editor.triggers.trigger_index_aria_label",
                { number: option.index + 1 }
              )}
              aria-hidden=${showIndices ? "false" : "true"}
              >${option.index + 1}</span
            >
            ${
              showIndices
                ? html`<ha-tooltip for="trigger-index-badge-${option.index}"
                    ><p>
                      ${this._i18n.localize(
                        "ui.panel.config.automation.editor.triggers.trigger_index_tooltip"
                      )}
                    </p></ha-tooltip
                  >`
                : nothing
            }
            <ha-trigger-icon
              .trigger=${"trigger" in option.trigger ? option.trigger.trigger : ""}
            ></ha-trigger-icon>
            <span class="trigger-reference-label">
              ${capitalizeFirstLetter(
                describeTrigger(
                  option.trigger,
                  this._entityReg,
                  this._i18n.localize,
                  this._i18n.locale,
                  this._config.config,
                  this._states,
                  this._entities,
                  this._formatters
                )
              )}
            </span>
            ${
              hasCustomTriggerId(option)
                ? html`<span class="trigger-id" title=${option.id}
                    >${option.id}</span
                  >`
                : nothing
            }
          </span>
        `
      ),
      missingIds.map((id) =>
        resolved
          ? html`
              <span class="trigger-reference missing">
                <ha-svg-icon .path=${mdiLinkVariantOff}></ha-svg-icon>
                <span>
                  ${this._i18n.localize(
                    "ui.panel.config.automation.editor.conditions.type.trigger.missing_trigger"
                  )}
                </span>
              </span>
            `
          : html`<span class="trigger-reference">
              <span class="trigger-reference-label">${id}</span>
            </span>`
      ),
    ];
  }

  static styles = css`
    :host {
      display: inline-flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--ha-space-2);
    }

    .trigger-reference {
      display: inline-flex;
      align-items: center;
      gap: var(--ha-space-2);
      min-width: 0;
      max-width: 100%;
      padding: var(--ha-space-1) var(--ha-space-2);
      border-radius: var(--ha-border-radius-md);
      background: var(--ha-color-fill-neutral-normal-resting);
      color: var(--ha-color-text-secondary);
    }

    .trigger-reference.missing,
    .trigger-reference.no-selection {
      background: var(--ha-color-fill-warning-normal-resting);
      color: var(--ha-color-on-warning-normal);
    }

    ha-trigger-icon,
    ha-svg-icon {
      --mdc-icon-size: 20px;
      flex-shrink: 0;
    }

    .trigger-reference-label {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .trigger-id {
      min-width: 0;
      font-family: var(--ha-font-family-code);
      font-size: var(--ha-font-size-s);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .trigger-index-badge {
      display: inline-flex;
      justify-content: center;
      align-items: center;
      width: 22px;
      height: 22px;
      border: 2px dotted var(--ha-color-border-neutral-normal);
      border-radius: var(--ha-border-radius-circle);
      box-sizing: border-box;
      color: var(--ha-color-text-secondary);
      font-size: var(--ha-font-size-s);
      line-height: 1;
      text-box-trim: both;
      text-box-edge: cap alphabetic;
      overflow: hidden;
      transition:
        opacity var(--ha-animation-duration-fast) ease-out,
        transform var(--ha-animation-duration-fast) ease-out,
        width var(--ha-animation-duration-fast) ease-out,
        margin-inline-end var(--ha-animation-duration-fast) ease-out,
        border-width var(--ha-animation-duration-fast) ease-out;
    }

    .trigger-index-badge.hidden {
      opacity: 0;
      transform: translateX(calc(-8px * var(--scale-direction)));
      width: 0;
      margin-inline-end: calc(var(--ha-space-2) * -1);
      border-width: 0;
      pointer-events: none;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-trigger-references": HaAutomationTriggerReferences;
  }
}
