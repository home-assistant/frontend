import {
  mdiChartBox,
  mdiCog,
  mdiFolder,
  mdiPlayBoxMultiple,
  mdiPuzzle,
  mdiShieldCheck,
} from "@mdi/js";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../../../../common/config/is_component_loaded";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../common/decorators/transform";
import { fireEvent } from "../../../../common/dom/fire_event";
import { capitalizeFirstLetter } from "../../../../common/string/capitalize-first-letter";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-checkbox";
import type { HaCheckbox } from "../../../../components/ha-checkbox";
import type { BackupData } from "../../../../data/backup";
import { apiContext, configContext } from "../../../../data/context";
import { fetchHassioAddonsInfo } from "../../../../data/hassio/addon";
import { mdiHomeAssistant } from "../../../../resources/home-assistant-logo-svg";
import type { HomeAssistantApi, HomeAssistantConfig } from "../../../../types";
import "./ha-backup-addons-picker";
import type { BackupAddonItem } from "./ha-backup-addons-picker";
import "./ha-backup-formfield-label";

interface CheckBoxItem {
  label: string;
  id: string;
  version?: string | null;
}

const ITEM_ICONS = {
  config: mdiCog,
  database: mdiChartBox,
  media: mdiPlayBoxMultiple,
  share: mdiFolder,
  ssl: mdiShieldCheck,
};

interface SelectedItems {
  homeassistant: string[];
  addons: string[];
}

@customElement("ha-backup-data-picker")
export class HaBackupDataPicker extends LitElement {
  @property({ attribute: false }) public data!: BackupData;

  @property({ attribute: false }) public value?: BackupData;

  @property({ type: Array, attribute: "required-items" })
  public requiredItems: string[] = [];

  @property({ attribute: "translation-key-panel" }) public translationKeyPanel:
    "page-onboarding.restore" | "config.backup" = "config.backup";

  @property({ attribute: false }) public addonsDisabled = false;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  // Not provided during onboarding
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig | undefined, boolean>({
    transformer: (value) =>
      !!value?.config && isComponentLoaded(value.config, "hassio"),
  })
  private _isHassio?: boolean;

  @consume({ context: apiContext, subscribe: true })
  private _api?: HomeAssistantApi;

  @state() public _addonIcons: Record<string, boolean> = {};

  protected firstUpdated(changedProps: PropertyValues<this>): void {
    super.firstUpdated(changedProps);
    if (this._isHassio && this._api) {
      this._fetchAddonInfo(this._api.callWS);
    }
  }

  private async _fetchAddonInfo(callWS: HomeAssistantApi["callWS"]) {
    const { addons } = await fetchHassioAddonsInfo(callWS);
    this._addonIcons = addons.reduce<Record<string, boolean>>(
      (acc, addon) => ({
        ...acc,
        [addon.slug]: addon.icon,
      }),
      {}
    );
  }

  private _homeAssistantItems = memoizeOne(
    (data: BackupData, localize: LocalizeFunc) => {
      const items: CheckBoxItem[] = [];

      if (data.homeassistant_included) {
        items.push({
          label: localize(
            `ui.panel.${this.translationKeyPanel}.data_picker.${data.database_included ? "settings_and_history" : "settings"}`
          ),
          id: "config",
          version: data.homeassistant_version,
        });
      }
      items.push(
        ...data.folders.map<CheckBoxItem>((folder) => ({
          label: this._localizeFolder(folder),
          id: folder,
        }))
      );
      return items;
    }
  );

  private _localizeFolder(folder: string): string {
    switch (folder) {
      case "media":
        return this._localize(
          `ui.panel.${this.translationKeyPanel}.data_picker.media`
        );
      case "share":
        return this._localize(
          `ui.panel.${this.translationKeyPanel}.data_picker.share_folder`
        );
      case "ssl":
        return this._localize(
          `ui.panel.${this.translationKeyPanel}.data_picker.ssl`
        );
      case "addons/local":
        return this._localize(
          `ui.panel.${this.translationKeyPanel}.data_picker.local_apps`
        );
    }
    return capitalizeFirstLetter(folder);
  }

  private _addonsItems = memoizeOne(
    (
      data: BackupData,
      _localize: LocalizeFunc,
      addonIcons: Record<string, boolean>
    ) =>
      data.addons.map<BackupAddonItem>((addon) => ({
        name: addon.name,
        slug: addon.slug,
        version: addon.version,
        icon: addonIcons[addon.slug],
      }))
  );

  private _parseValue = memoizeOne((value?: BackupData): SelectedItems => {
    if (!value) {
      return {
        homeassistant: [],
        addons: [],
      };
    }
    const homeassistant: string[] = [];
    const addons: string[] = [];

    if (value.homeassistant_included) {
      homeassistant.push("config");
    }

    const folders = value.folders;
    homeassistant.push(...folders);
    const addonsList = value.addons.map((addon) => addon.slug);
    addons.push(...addonsList);

    return {
      homeassistant,
      addons,
    };
  });

  private _formatValue = memoizeOne(
    (selectedItems: SelectedItems, data: BackupData): BackupData => ({
      homeassistant_version: data.homeassistant_version,
      homeassistant_included: selectedItems.homeassistant.includes("config"),
      database_included:
        data.database_included &&
        selectedItems.homeassistant.includes("config"),
      addons: data.addons.filter((addon) =>
        selectedItems.addons.includes(addon.slug)
      ),
      folders: data.folders.filter((folder) =>
        selectedItems.homeassistant.includes(folder)
      ),
    })
  );

  private _homeassistantChanged(ev: Event) {
    const itemValues = this._parseValue(this.value);

    const checkbox = ev.currentTarget as HaCheckbox;
    if (checkbox.checked) {
      itemValues.homeassistant.push(checkbox.id);
    } else {
      itemValues.homeassistant = itemValues.homeassistant.filter(
        (id) => id !== checkbox.id
      );
    }

    const newValue = this._formatValue(itemValues, this.data);
    fireEvent(this, "value-changed", { value: newValue });
  }

  private _addonsChanged(ev: CustomEvent) {
    ev.stopPropagation();
    const itemValues = this._parseValue(this.value);

    const addons = ev.detail.value;
    itemValues.addons = addons;

    const newValue = this._formatValue(itemValues, this.data);
    fireEvent(this, "value-changed", { value: newValue });
  }

  private _sectionChanged(ev: Event) {
    const itemValues = this._parseValue(this.value);
    const allValues = this._parseValue(this.data);

    const checkbox = ev.currentTarget as HaCheckbox;
    const id = checkbox.id;
    if (checkbox.checked) {
      itemValues[id] = allValues[id];
    } else {
      itemValues[id] = [];
    }

    const newValue = this._formatValue(itemValues, this.data);
    fireEvent(this, "value-changed", { value: newValue });
  }

  protected render() {
    const homeAssistantItems = this._homeAssistantItems(
      this.data,
      this._localize
    );

    const addonsItems = this._addonsItems(
      this.data,
      this._localize,
      this._addonIcons
    );

    const selectedItems = this._parseValue(this.value);

    return html`
      ${
        homeAssistantItems.length
          ? html`
              <div class="section">
                <ha-checkbox
                  .id=${"homeassistant"}
                  .checked=${
                    selectedItems.homeassistant.length ===
                    homeAssistantItems.length
                  }
                  .indeterminate=${
                    selectedItems.homeassistant.length > 0 &&
                    selectedItems.homeassistant.length <
                      homeAssistantItems.length
                  }
                  @change=${this._sectionChanged}
                  ?disabled=${this.requiredItems.length > 0}
                >
                  <ha-backup-formfield-label
                    label="Home Assistant"
                    .iconPath=${mdiHomeAssistant}
                  >
                  </ha-backup-formfield-label>
                </ha-checkbox>
                <div class="items">
                  ${homeAssistantItems.map(
                    (item) => html`
                      <ha-checkbox
                        .id=${item.id}
                        .checked=${selectedItems.homeassistant.includes(item.id)}
                        @change=${this._homeassistantChanged}
                        .disabled=${this.requiredItems.includes(item.id)}
                      >
                        <ha-backup-formfield-label
                          .label=${item.label}
                          .version=${item.version}
                          .iconPath=${ITEM_ICONS[item.id] || mdiFolder}
                        >
                        </ha-backup-formfield-label>
                      </ha-checkbox>
                    `
                  )}
                </div>
              </div>
            `
          : nothing
      }
      ${
        addonsItems.length
          ? html`
              <div class="section">
                <ha-checkbox
                  .id=${"addons"}
                  .checked=${selectedItems.addons.length === addonsItems.length}
                  .indeterminate=${
                    selectedItems.addons.length > 0 &&
                    selectedItems.addons.length < addonsItems.length
                  }
                  @change=${this._sectionChanged}
                  .disabled=${this.addonsDisabled}
                >
                  <ha-backup-formfield-label
                    .label=${this._localize(
                      `ui.panel.${this.translationKeyPanel}.data_picker.apps`
                    )}
                    .iconPath=${mdiPuzzle}
                  >
                  </ha-backup-formfield-label>
                </ha-checkbox>
                <ha-backup-addons-picker
                  .value=${selectedItems.addons}
                  @value-changed=${this._addonsChanged}
                  .addons=${addonsItems}
                  .disabled=${this.addonsDisabled}
                >
                </ha-backup-addons-picker>
              </div>
            `
          : nothing
      }
    `;
  }

  static styles = css`
    .section {
      margin-left: -16px;
      margin-inline-start: -16px;
      margin-inline-end: initial;
    }
    .items {
      padding-inline-start: 52px;
      padding-inline-end: initial;
      display: flex;
      flex-direction: column;
      gap: var(--ha-space-2);
      margin-bottom: var(--ha-space-3);
    }
    ha-backup-addons-picker {
      display: block;
      padding-inline-start: 42px;
      padding-inline-end: initial;
    }
    ha-checkbox {
      justify-content: center;
    }
    .section > ha-checkbox {
      min-height: 40px;
      padding-inline-start: var(--ha-space-5);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-backup-data-picker": HaBackupDataPicker;
  }
}
