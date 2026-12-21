import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import "../../../../../components/buttons/ha-progress-button";
import "../../../../../components/ha-card";
import "../../../../../components/ha-form/ha-form";
import {
  apiContext,
  internationalizationContext,
} from "../../../../../data/context";
import type { ZHAConfiguration } from "../../../../../data/zha";
import {
  fetchZHAConfiguration,
  updateZHAConfiguration,
} from "../../../../../data/zha";
import "../../../../../layouts/hass-subpage";
import { haStyle } from "../../../../../resources/styles";
import type { Route } from "../../../../../types";

@customElement("zha-config-section-page")
class ZHAConfigSectionPage extends LitElement {
  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: "section-id" }) public sectionId!: string;

  @state() private _configuration?: ZHAConfiguration;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  protected firstUpdated(changedProperties: PropertyValues<this>) {
    super.firstUpdated(changedProperties);
    this._i18n.loadBackendTranslation("config_panel", "zha", false);
    this._fetchConfiguration();
  }

  private async _fetchConfiguration(): Promise<void> {
    this._configuration = await fetchZHAConfiguration(this._api.callWS);
  }

  protected render(): TemplateResult {
    const schema = this._configuration?.schemas[this.sectionId];
    const data = this._configuration?.data[this.sectionId];

    return html`
      <hass-subpage
        .narrow=${this.narrow}
        .header=${
          this._i18n.localize(
            `component.zha.config_panel.${this.sectionId}.title`
          ) || this.sectionId
        }
        back-path="/config/zha/dashboard"
      >
        <div class="container">
          <ha-card>
            ${
              schema && data
                ? html`
                    <div class="card-content">
                      <ha-form
                        .schema=${schema}
                        .data=${data}
                        @value-changed=${this._dataChanged}
                        .computeLabel=${this._computeLabelCallback(
                          this._i18n.localize,
                          this.sectionId
                        )}
                      ></ha-form>
                    </div>
                    <div class="card-actions">
                      <ha-progress-button
                        appearance="filled"
                        variant="brand"
                        @click=${this._updateConfiguration}
                      >
                        ${this._i18n.localize(
                          "ui.panel.config.zha.configuration_page.update_button"
                        )}
                      </ha-progress-button>
                    </div>
                  `
                : nothing
            }
          </ha-card>
        </div>
      </hass-subpage>
    `;
  }

  private _dataChanged(ev) {
    this._configuration!.data[this.sectionId] = ev.detail.value;
  }

  private async _updateConfiguration(ev: Event): Promise<void> {
    const button = ev.currentTarget as HTMLElement & {
      progress: boolean;
      actionSuccess: () => void;
      actionError: () => void;
    };
    button.progress = true;
    try {
      await updateZHAConfiguration(this._api.callWS, this._configuration!.data);
      button.actionSuccess();
    } catch (_err: any) {
      button.actionError();
    } finally {
      button.progress = false;
    }
  }

  private _computeLabelCallback(localize, section: string) {
    return (schema) =>
      localize(`component.zha.config_panel.${section}.${schema.name}`) ||
      schema.name;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .container {
          padding: var(--ha-space-2) var(--ha-content-gutter) var(--ha-space-4);
        }

        ha-card {
          max-width: var(--ha-content-width-narrow);
          margin: auto;
        }

        .card-actions {
          display: flex;
          justify-content: flex-end;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "zha-config-section-page": ZHAConfigSectionPage;
  }
}
