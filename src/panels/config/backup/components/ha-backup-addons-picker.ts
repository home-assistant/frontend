import { mdiPuzzle } from "@mdi/js";
import { LitElement, css, html } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import { transform } from "../../../../common/decorators/transform";
import { fireEvent } from "../../../../common/dom/fire_event";
import { stringCompare } from "../../../../common/string/compare";
import "../../../../components/ha-app-icon";
import "../../../../components/ha-checkbox";
import type { HaCheckbox } from "../../../../components/ha-checkbox";
import "../../../../components/ha-svg-icon";
import { internationalizationContext } from "../../../../data/context";
import type { HomeAssistantInternationalization } from "../../../../types";
import "./ha-backup-formfield-label";

export interface BackupAddonItem {
  slug: string;
  name: string;
  version?: string;
  icon?: boolean;
  iconPath?: string;
}

@customElement("ha-backup-addons-picker")
export class HaBackupAddonsPicker extends LitElement {
  @property({ attribute: false }) public addons!: BackupAddonItem[];

  @property({ attribute: false }) public value?: string[];

  @property({ attribute: "hide-version", type: Boolean })
  public hideVersion = false;

  @property({ type: Boolean }) public disabled = false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  @transform<HomeAssistantInternationalization, string | undefined>({
    transformer: ({ locale }) => locale?.language,
  })
  private _language?: string;

  private _addons = memoizeOne(
    (addons: BackupAddonItem[], language: string | undefined) =>
      addons.sort((a, b) => stringCompare(a.name, b.name, language))
  );

  protected render() {
    return html`
      <div class="items">
        ${this._addons(this.addons, this._language).map(
          (item) => html`
            <ha-checkbox
              .id=${item.slug}
              .checked=${this.value?.includes(item.slug) || false}
              @change=${this._checkboxChanged}
              .disabled=${this.disabled}
            >
              <ha-backup-formfield-label
                .label=${item.name}
                .version=${this.hideVersion ? undefined : item.version}
              >
                <ha-app-icon
                  slot="icon"
                  .slug=${item.slug}
                  .hasIcon=${item.icon}
                  loading="lazy"
                >
                  <ha-svg-icon
                    .path=${item.iconPath || mdiPuzzle}
                  ></ha-svg-icon>
                </ha-app-icon>
              </ha-backup-formfield-label>
            </ha-checkbox>
          `
        )}
      </div>
    `;
  }

  private _checkboxChanged(ev: Event) {
    ev.stopPropagation();
    let value = this.value ?? [];

    const checkbox = ev.currentTarget as HaCheckbox;
    if (checkbox.checked) {
      value.push(checkbox.id);
    } else {
      value = value.filter((id) => id !== checkbox.id);
    }
    fireEvent(this, "value-changed", { value });
  }

  static styles = css`
    .items {
      display: flex;
      flex-direction: column;
      gap: var(--ha-space-2);
      padding-inline-start: var(--ha-space-2);
      padding-bottom: var(--ha-space-3);
    }

    ha-app-icon {
      --ha-app-icon-size: var(--ha-space-6);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-backup-addons-picker": HaBackupAddonsPicker;
  }
}
