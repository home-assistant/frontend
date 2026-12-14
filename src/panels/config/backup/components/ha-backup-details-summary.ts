import { css, html, LitElement, nothing } from "lit";
import type { ContextType } from "@lit/context";
import { customElement, property, state } from "lit/decorators";
import { formatDateTime } from "../../../../common/datetime/format_date_time";
import { consume } from "../../../../common/decorators/consume";
import { transform } from "../../../../common/decorators/transform";
import { capitalizeFirstLetter } from "../../../../common/string/capitalize-first-letter";
import "../../../../components/ha-alert";
import "../../../../components/ha-card";
import "../../../../components/item/ha-list-item-base";
import "../../../../components/list/ha-list-base";
import {
  computeBackupSize,
  computeBackupType,
  type BackupContentExtended,
} from "../../../../data/backup";
import {
  configContext,
  internationalizationContext,
} from "../../../../data/context";
import type { HomeAssistantConfig } from "../../../../types";
import { bytesToString } from "../../../../util/bytes-to-string";

@customElement("ha-backup-details-summary")
class HaBackupDetailsSummary extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HomeAssistantConfig["config"]>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HomeAssistantConfig["config"];

  @property({ type: Object }) public backup!: BackupContentExtended;

  @property({ type: Boolean, attribute: "hassio" }) public isHassio = false;

  render() {
    const backupDate = new Date(this.backup.date);
    const formattedDate = formatDateTime(
      backupDate,
      this._i18n.locale,
      this._hassConfig
    );

    const errors: { title: string; items: string[] }[] = [];
    if (this.backup.failed_addons?.length) {
      errors.push({
        title: this._i18n.localize(
          "ui.panel.config.backup.details.summary.error.failed_apps"
        ),
        items: this.backup.failed_addons.map(
          (addon) => `${addon.name || addon.slug} (${addon.version})`
        ),
      });
    }
    if (this.backup.failed_folders?.length) {
      errors.push({
        title: this._i18n.localize(
          "ui.panel.config.backup.details.summary.error.failed_folders"
        ),
        items: this.backup.failed_folders.map((folder) =>
          this._localizeFolder(folder)
        ),
      });
    }

    return html`
      <ha-card>
        <div class="card-header">
          ${this._i18n.localize("ui.panel.config.backup.details.summary.title")}
        </div>
        <div class="card-content">
          ${errors.length ? this._renderErrorSummary(errors) : nothing}
          <ha-list-base class="summary">
            <ha-list-item-base>
              <span slot="headline">
                ${this._i18n.localize("ui.panel.config.backup.backup_type")}
              </span>
              <span slot="supporting-text">
                ${this._i18n.localize(
                  `ui.panel.config.backup.type.${computeBackupType(this.backup, this.isHassio)}`
                )}
              </span>
            </ha-list-item-base>
            <ha-list-item-base>
              <span slot="headline">
                ${this._i18n.localize(
                  "ui.panel.config.backup.details.summary.size"
                )}
              </span>
              <span slot="supporting-text">
                ${bytesToString(computeBackupSize(this.backup))}
              </span>
            </ha-list-item-base>
            <ha-list-item-base>
              <span slot="headline">
                ${this._i18n.localize(
                  "ui.panel.config.backup.details.summary.created"
                )}
              </span>
              <span slot="supporting-text">${formattedDate}</span>
            </ha-list-item-base>
          </ha-list-base>
        </div>
      </ha-card>
    `;
  }

  private _renderErrorSummary(errors: { title: string; items: string[] }[]) {
    return html`
      <ha-alert
        alert-type="error"
        .title=${this._i18n.localize(
          "ui.panel.config.backup.details.summary.error.title"
        )}
      >
        ${errors.map(
          ({ title, items }) => html`
            <br />
            <b>${title}:</b>
            <ul>
              ${items.map((item) => html`<li>${item}</li>`)}
            </ul>
          `
        )}
      </ha-alert>
    `;
  }

  private _localizeFolder(folder: string): string {
    switch (folder) {
      case "media":
        return this._i18n.localize(`ui.panel.config.backup.data_picker.media`);
      case "share":
        return this._i18n.localize(
          `ui.panel.config.backup.data_picker.share_folder`
        );
      case "ssl":
        return this._i18n.localize(`ui.panel.config.backup.data_picker.ssl`);
      case "addons/local":
        return this._i18n.localize(
          `ui.panel.config.backup.data_picker.local_apps`
        );
    }
    return capitalizeFirstLetter(folder);
  }

  static styles = css`
    :host {
      max-width: var(--ha-content-width-narrow);
      width: 100%;
      margin: 0 auto;
      gap: var(--ha-space-6);
      display: grid;
    }
    .card-content {
      padding: 0 20px;
    }
    .card-actions {
      display: flex;
      justify-content: flex-end;
    }
    ha-list-base {
      --ha-row-item-padding-inline: 0;
      padding-bottom: var(--ha-space-3);
    }
    ha-list-base.summary ha-list-item-base::part(headline) {
      font-size: var(--ha-font-size-s);
      color: var(--ha-color-text-secondary);
    }
    ha-list-item-base [slot="supporting-text"] {
      font-size: var(--ha-font-size-m);
      color: var(--ha-color-text-primary);
      display: flex;
      align-items: center;
      flex-direction: row;
      gap: var(--ha-space-2);
      line-height: var(--ha-line-height-condensed);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-backup-details-summary": HaBackupDetailsSummary;
  }
}
