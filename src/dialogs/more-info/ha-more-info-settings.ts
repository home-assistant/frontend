import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { transform } from "../../common/decorators/transform";
import { dynamicElement } from "../../common/dom/dynamic-element-directive";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../../components/ha-alert";
import { configContext } from "../../data/context";
import type {
  EntityRegistryEntry,
  ExtEntityRegistryEntry,
} from "../../data/entity/entity_registry";
import { PLATFORMS_WITH_SETTINGS_TAB } from "../../panels/config/entities/const";
import "../../panels/config/entities/entity-registry-settings";
import type { HomeAssistantConfig } from "../../types";
import { documentationUrlForVersion } from "../../util/documentation-url";

@customElement("ha-more-info-settings")
export class HaMoreInfoSettings extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: (value) => value?.config?.version,
  })
  private _haVersion?: string;

  @property({ attribute: false }) public entityId!: string;

  @state() private entry?: EntityRegistryEntry | ExtEntityRegistryEntry | null;

  @state() private _settingsElementTag?: string;

  protected render() {
    // loading.
    if (this.entry === undefined) {
      return nothing;
    }

    // No unique ID
    if (this.entry === null) {
      return html`
        <div class="content">
          <ha-alert alert-type="warning">
            ${this._localize("ui.dialogs.entity_registry.no_unique_id", {
              entity_id: this.entityId,
              faq_link: html`<a
                href=${documentationUrlForVersion(
                  this._haVersion ?? "",
                  "/faq/unique_id"
                )}
                target="_blank"
                rel="noreferrer"
                >${this._localize("ui.dialogs.entity_registry.faq")}</a
              >`,
            })}
          </ha-alert>
        </div>
      `;
    }

    if (!this._settingsElementTag) {
      return nothing;
    }

    return html`
      ${dynamicElement(this._settingsElementTag, {
        entry: this.entry,
        entityId: this.entityId,
      })}
    `;
  }

  public willUpdate(changedProps: PropertyValues) {
    if (changedProps.has("entry")) {
      this._loadPlatformSettingTabs();
    }
  }

  private async _loadPlatformSettingTabs(): Promise<void> {
    if (!this.entry) {
      return;
    }
    if (!(this.entry.platform in PLATFORMS_WITH_SETTINGS_TAB)) {
      this._settingsElementTag = "entity-registry-settings";
      return;
    }
    const tag = PLATFORMS_WITH_SETTINGS_TAB[this.entry.platform];
    await import(`../../panels/config/entities/editor-tabs/settings/${tag}`);
    this._settingsElementTag = tag;
  }

  static get styles(): CSSResultGroup {
    return [
      css`
        .content {
          padding: var(--ha-space-2) var(--ha-space-6) var(--ha-space-6)
            var(--ha-space-6);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-more-info-settings": HaMoreInfoSettings;
  }
}
