import type { ContextType } from "@lit/context";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import "../../../components/ha-button";
import "../../../components/ha-dialog";
import "../../../components/ha-dialog-footer";
import type { SecurityFrontendSystemData } from "../../../data/frontend";
import {
  internationalizationContext,
  registriesContext,
  statesContext,
} from "../../../data/context";
import { DialogMixin } from "../../../dialogs/dialog-mixin";
import { DirtyStateProviderMixin } from "../../../mixins/dirty-state-provider-mixin";
import { haStyleDialog } from "../../../resources/styles";
import type { ValueChangedEvent } from "../../../types";
import "../../../components/entity/ha-favorites-editor";
import "../components/security-alerts-editor";
import { createSecurityEntityFilter } from "../security-entity-filter";
import type { EditSecurityDialogParams } from "./show-dialog-edit-security";

@customElement("dialog-edit-security")
export class DialogEditSecurity extends DirtyStateProviderMixin<SecurityFrontendSystemData>()(
  DialogMixin<EditSecurityDialogParams>(LitElement)
) {
  @state() private _state?: SecurityFrontendSystemData;

  @state() private _submitting = false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  public connectedCallback(): void {
    super.connectedCallback();
    if (!this.params) {
      return;
    }
    this._state = {
      ...this.params.config,
      favorite_entities: this.params.config.favorite_entities
        ? [...this.params.config.favorite_entities]
        : [],
      alert_entities: this.params.config.alert_entities
        ? [...this.params.config.alert_entities]
        : [],
    };
    this._initDirtyTracking({ type: "deep" }, this._state);
  }

  protected render() {
    if (!this.params || !this._state) {
      return nothing;
    }
    const favorites = this.params.section === "favorites";
    return html`
      <ha-dialog
        open
        width="medium"
        .headerTitle=${this._i18n.localize(
          favorites
            ? "ui.panel.security.editor.favorite_entities"
            : "ui.panel.security.editor.active_alert_entities"
        )}
        .headerSubtitle=${this._i18n.localize(
          favorites
            ? "ui.panel.security.editor.favorite_entities_description"
            : "ui.panel.security.editor.active_alert_entities_description"
        )}
        .preventScrimClose=${this.isDirtyState}
      >
        ${
          favorites
            ? html`
                <ha-favorites-editor
                  .favorites=${this._state.favorite_entities ?? []}
                  .entityFilter=${this._entityFilter}
                  .addButtonLabel=${this._i18n.localize(
                    "ui.panel.security.editor.add_favorite_entity"
                  )}
                  @value-changed=${this._favoriteEntitiesChanged}
                ></ha-favorites-editor>
              `
            : html`
                <p class="description">
                  ${this._i18n.localize(
                    "ui.panel.security.editor.active_alert_entities_home"
                  )}
                </p>
                <dl class="severities">
                  ${(["alert", "warning"] as const).map(
                    (severity) => html`
                      <dt>
                        ${this._i18n.localize(
                          `ui.panel.security.editor.severity.${severity}`
                        )}
                      </dt>
                      <dd>
                        ${this._i18n.localize(
                          `ui.panel.security.editor.severity.${severity}_description`
                        )}
                      </dd>
                    `
                  )}
                </dl>
                <security-alerts-editor
                  .alertEntities=${this._state.alert_entities ?? []}
                  @value-changed=${this._alertEntitiesChanged}
                ></security-alerts-editor>
              `
        }

        <ha-dialog-footer slot="footer">
          <ha-button
            autofocus
            appearance="plain"
            slot="secondaryAction"
            @click=${this.closeDialog}
            .disabled=${this._submitting}
          >
            ${this._i18n.localize("ui.common.cancel")}
          </ha-button>
          <ha-button
            slot="primaryAction"
            @click=${this._save}
            .disabled=${this._submitting || !this.isDirtyState}
          >
            ${this._i18n.localize("ui.common.save")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _alertEntitiesChanged(
    ev: ValueChangedEvent<SecurityFrontendSystemData["alert_entities"]>
  ): void {
    this._state = {
      ...this._state,
      alert_entities: ev.detail.value,
    };
    this._updateDirtyState(this._state);
  }

  private _favoriteEntitiesChanged(
    ev: ValueChangedEvent<SecurityFrontendSystemData["favorite_entities"]>
  ): void {
    this._state = {
      ...this._state,
      favorite_entities: ev.detail.value,
    };
    this._updateDirtyState(this._state);
  }

  private _entityFilter = createSecurityEntityFilter(
    () => this._states,
    () => this._registries
  );

  private async _save(): Promise<void> {
    if (!this.params || !this._state) return;

    this._submitting = true;

    try {
      await this.params.saveConfig(
        this.params.section === "favorites"
          ? {
              favorite_entities: this._state.favorite_entities?.length
                ? this._state.favorite_entities
                : undefined,
            }
          : {
              alert_entities: this._state.alert_entities?.length
                ? this._state.alert_entities
                : undefined,
            }
      );
      this._markDirtyStateClean();
      this.closeDialog();
    } catch {
      return;
    } finally {
      this._submitting = false;
    }
  }

  static styles = [
    haStyleDialog,
    css`
      ha-dialog {
        --dialog-content-padding: var(--ha-space-6);
      }

      .description {
        margin: 0 0 var(--ha-space-2);
      }

      .severities {
        display: grid;
        grid-template-columns: auto 1fr;
        gap: var(--ha-space-1) var(--ha-space-3);
        margin: 0 0 var(--ha-space-4);
        color: var(--secondary-text-color);
      }

      .severities dt {
        font-weight: var(--ha-font-weight-medium);
        color: var(--primary-text-color);
      }

      .severities dd {
        margin: 0;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-edit-security": DialogEditSecurity;
  }
}
