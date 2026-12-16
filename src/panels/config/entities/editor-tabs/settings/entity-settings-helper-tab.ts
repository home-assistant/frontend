import type { ContextType } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeEntityState } from "../../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../../common/decorators/transform";
import { isComponentLoaded } from "../../../../../common/config/is_component_loaded";
import { dynamicElement } from "../../../../../common/dom/dynamic-element-directive";
import { fireEvent } from "../../../../../common/dom/fire_event";
import { computeEntityEntryName } from "../../../../../common/entity/compute_entity_name_display";
import "../../../../../components/ha-button";
import {
  apiContext,
  configContext,
  internationalizationContext,
} from "../../../../../data/context";
import {
  dirtyStateContext,
  type DirtyStateContext,
} from "../../../../../data/context/dirty-state";
import type { ExtEntityRegistryEntry } from "../../../../../data/entity/entity_registry";
import { removeEntityRegistryEntry } from "../../../../../data/entity/entity_registry";
import { HELPERS_CRUD } from "../../../../../data/helpers_crud";
import { showConfirmationDialog } from "../../../../../dialogs/generic/show-dialog-box";
import { haStyle } from "../../../../../resources/styles";
import type {
  HomeAssistantConfig,
  ValueChangedEvent,
} from "../../../../../types";
import type { Helper } from "../../../helpers/const";
import "../../../helpers/forms/ha-counter-form";
import "../../../helpers/forms/ha-input_boolean-form";
import "../../../helpers/forms/ha-input_button-form";
import "../../../helpers/forms/ha-input_datetime-form";
import "../../../helpers/forms/ha-input_number-form";
import "../../../helpers/forms/ha-input_select-form";
import "../../../helpers/forms/ha-input_text-form";
import "../../../helpers/forms/ha-timer-form";
import "../../entity-registry-settings-editor";
import type { EntityRegistrySettingsEditor } from "../../entity-registry-settings-editor";
import { getDeleteConfirmationText } from "../../get-delete-confirmation-text";

@customElement("entity-settings-helper-tab")
export class EntitySettingsHelperTab extends LitElement {
  @property({ attribute: false }) public entry!: ExtEntityRegistryEntry;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consumeEntityState({ entityIdPath: ["entry", "entity_id"] })
  private _stateObj?: HassEntityState;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, boolean>({
    transformer: function (this: EntitySettingsHelperTab, value) {
      return (
        !!value?.config &&
        !!this.entry &&
        isComponentLoaded(value.config, this.entry.platform)
      );
    },
    watch: ["entry"],
  })
  private _componentLoaded?: boolean;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: dirtyStateContext, subscribe: true })
  @state()
  private _dirtyState?: DirtyStateContext<Helper | null, "helper">;

  @state() private _error?: string;

  @state() private _item?: Helper | null;

  @state() private _submitting = false;

  @query("entity-registry-settings-editor")
  private _registryEditor?: EntityRegistrySettingsEditor;

  protected updated(changedProperties: PropertyValues<this>) {
    super.updated(changedProperties);
    if (changedProperties.has("entry")) {
      this._error = undefined;
      if (this.entry.unique_id !== changedProperties.get("entry")?.unique_id) {
        this._item = undefined;
      }
      this._getItem();
    }
  }

  protected render() {
    if (this._item === undefined) {
      return nothing;
    }
    const stateObj = this._stateObj;
    return html`
      <div class="form">
        ${
          this._error
            ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
            : ""
        }
        ${
          this._item === null
            ? html`<ha-alert alert-type="info"
                >${this._i18n.localize(
                  "ui.dialogs.helper_settings.yaml_not_editable"
                )}</ha-alert
              >`
            : nothing
        }
        ${
          !this._componentLoaded
            ? this._i18n.localize(
                "ui.dialogs.helper_settings.platform_not_loaded",
                { platform: this.entry.platform }
              )
            : html`
                <span @value-changed=${this._valueChanged}>
                  ${dynamicElement(`ha-${this.entry.platform}-form`, {
                    item: this._item,
                    entry: this.entry,
                    disabled: this._item === null,
                  })}
                </span>
              `
        }
        <entity-registry-settings-editor
          .entry=${this.entry}
          .disabled=${!!this._submitting}
          hide-name
          hide-icon
        ></entity-registry-settings-editor>
      </div>
      <div class="buttons">
        <ha-button
          variant="danger"
          appearance="plain"
          @click=${this._confirmDeleteItem}
          .disabled=${
            this._submitting || (!this._item && !stateObj?.attributes.restored)
          }
        >
          ${this._i18n.localize("ui.dialogs.entity_registry.editor.delete")}
        </ha-button>
        <ha-button
          @click=${this._updateItem}
          .disabled=${
            !this._dirtyState?.isDirty ||
            !!this._submitting ||
            !!(this._item && !this._item.name)
          }
        >
          ${this._i18n.localize("ui.dialogs.entity_registry.editor.update")}
        </ha-button>
      </div>
    `;
  }

  private _valueChanged(ev: ValueChangedEvent<Helper>): void {
    if (this._item === null) {
      return;
    }
    this._error = undefined;
    this._item = ev.detail.value;
    this._dirtyState?.setState(this._item, "helper");
  }

  private async _getItem() {
    const [items] = await Promise.all([
      HELPERS_CRUD[this.entry.platform].fetch(this._api.callWS),
      // Only schedules need FullCalendar, which some older browsers cannot
      // load. The form renders with the item, so it must be defined by then.
      this.entry.platform === "schedule"
        ? import("../../../helpers/forms/ha-schedule-form")
        : undefined,
    ]);
    const item =
      items.find((helper) => helper.id === this.entry.unique_id) || null;
    this._item = item;
    this._dirtyState?.setState(item, "helper");
  }

  private async _updateItem(): Promise<void> {
    this._submitting = true;
    this._error = undefined;
    try {
      if (this._componentLoaded && this._item) {
        await HELPERS_CRUD[this.entry.platform].update(
          this._api.callWS,
          this._item.id,
          this._item
        );
      }
      const result = await this._registryEditor!.updateEntry();
      if (!result) {
        return;
      }
      this._dirtyState?.markClean();
      if (result.close) {
        fireEvent(this, "close-dialog");
      }
    } catch (err: any) {
      this._error = err.message || "Unknown error";
    } finally {
      this._submitting = false;
    }
  }

  private async _confirmDeleteItem(): Promise<void> {
    const name = computeEntityEntryName(this.entry);
    const confirmationText = await getDeleteConfirmationText(
      this._api,
      this._i18n.localize,
      this._i18n.locale,
      this.entry,
      name
    );

    if (
      !(await showConfirmationDialog(this, {
        title: this._i18n.localize(
          "ui.dialogs.entity_registry.editor.confirm_delete_title"
        ),
        text: confirmationText,
        confirmText: this._i18n.localize("ui.common.delete"),
        dismissText: this._i18n.localize("ui.common.cancel"),
        destructive: true,
      }))
    ) {
      return;
    }

    this._submitting = true;

    try {
      if (this._componentLoaded && this._item) {
        await HELPERS_CRUD[this.entry.platform].delete(
          this._api.callWS,
          this._item.id
        );
      } else {
        if (!this._stateObj?.attributes.restored) {
          return;
        }
        await removeEntityRegistryEntry(this._api.callWS, this.entry.entity_id);
      }
      fireEvent(this, "close-dialog");
    } finally {
      this._submitting = false;
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host {
          display: block;
          padding: 0 !important;
        }
        ha-alert {
          display: block;
          margin-bottom: var(--ha-space-4);
        }
        .form {
          padding: 20px 24px;
          z-index: 0;
        }
        .buttons {
          box-sizing: border-box;
          display: flex;
          justify-content: space-between;
          padding: 16px;
          background-color: var(--mdc-theme-surface, #fff);
          position: sticky;
          bottom: 0px;
          z-index: 1;
        }
        .error {
          color: var(--error-color);
          margin-bottom: 8px;
        }
        .row {
          margin-top: 8px;
          color: var(--primary-text-color);
        }
        .secondary {
          color: var(--secondary-text-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "entity-settings-helper-tab": EntitySettingsHelperTab;
  }
}
