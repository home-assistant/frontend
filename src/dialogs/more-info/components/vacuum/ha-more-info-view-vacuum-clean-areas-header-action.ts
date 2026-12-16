import type { ContextType } from "@lit/context";
import { mdiCogOutline } from "@mdi/js";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../common/decorators/transform";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-icon-button";
import {
  apiContext,
  areasContext,
  configContext,
} from "../../../../data/context";
import { getExtendedEntityRegistryEntry } from "../../../../data/entity/entity_registry";
import { showVacuumSegmentMappingView } from "./show-view-vacuum-segment-mapping";

@customElement("ha-more-info-view-vacuum-clean-areas-header-action")
export class HaMoreInfoViewVacuumCleanAreasHeaderAction extends LitElement {
  @property({ attribute: false }) public params!: { entityId: string };

  @state() private _hasMapping = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<ContextType<typeof configContext>, boolean>({
    transformer: ({ user }) => Boolean(user?.is_admin),
  })
  private _isAdmin = false;

  @consume({ context: areasContext, subscribe: true })
  private _areas?: ContextType<typeof areasContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  protected firstUpdated() {
    this._loadMapping();
  }

  private async _loadMapping() {
    if (!this.params.entityId || !this._isAdmin) return;
    try {
      const entry = await getExtendedEntityRegistryEntry(
        this._api.callWS,
        this.params.entityId
      );
      const areaMapping = entry?.options?.vacuum?.area_mapping;
      this._hasMapping =
        !!areaMapping &&
        Object.keys(areaMapping).some((areaId) => this._areas?.[areaId]);
    } catch (err) {
      this._hasMapping = false;
      // eslint-disable-next-line no-console
      console.error("Failed to load area mapping", err);
    }
  }

  protected render() {
    if (!this._isAdmin || !this._hasMapping) {
      return nothing;
    }
    return html`
      <ha-icon-button
        .label=${this._localize(
          "ui.dialogs.more_info_control.vacuum.configure_area_mapping"
        )}
        .path=${mdiCogOutline}
        @click=${this._handleClick}
      ></ha-icon-button>
    `;
  }

  private _handleClick() {
    showVacuumSegmentMappingView(this, this._localize, this.params.entityId);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-more-info-view-vacuum-clean-areas-header-action": HaMoreInfoViewVacuumCleanAreasHeaderAction;
  }
}
