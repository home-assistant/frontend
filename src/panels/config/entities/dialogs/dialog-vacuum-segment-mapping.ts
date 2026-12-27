import type { ContextType } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { html, LitElement, nothing } from "lit";
import { customElement, query, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { consumeEntityState } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import {
  computeEntityEntryNameParts,
  computeEntityNameParts,
  type EntityNameType,
} from "../../../../common/entity/compute_entity_name_display";
import { computeRTL } from "../../../../common/util/compute_rtl";
import "../../../../components/ha-button";
import "../../../../components/ha-dialog-footer";
import "../../../../components/ha-vacuum-segment-area-mapper";
import type { HaVacuumSegmentAreaMapper } from "../../../../components/ha-vacuum-segment-area-mapper";
import "../../../../components/ha-dialog";
import {
  apiContext,
  internationalizationContext,
  registriesContext,
} from "../../../../data/context";
import type {
  ExtEntityRegistryEntry,
  VacuumEntityOptions,
} from "../../../../data/entity/entity_registry";
import {
  getExtendedEntityRegistryEntry,
  updateEntityRegistryEntry,
} from "../../../../data/entity/entity_registry";
import type { HassDialog } from "../../../../dialogs/make-dialog-manager";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import { haStyleDialog } from "../../../../resources/styles";
import type { VacuumSegmentMappingDialogParams } from "./show-dialog-vacuum-segment-mapping";

const BREADCRUMB_NAME: EntityNameType[] = [
  "area",
  "parent_device",
  "device",
  "entity",
];

interface VacuumSegmentMappingState {
  areaMapping: Record<string, string[]>;
}

@customElement("dialog-vacuum-segment-mapping")
export class DialogVacuumSegmentMapping
  extends DirtyStateProviderMixin<VacuumSegmentMappingState>()(LitElement)
  implements HassDialog<VacuumSegmentMappingDialogParams>
{
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _params?: VacuumSegmentMappingDialogParams;

  @state()
  @consumeEntityState({ entityIdPath: ["_params", "entityId"] })
  private _stateObj?: HassEntityState | null;

  @state() private _open = false;

  @state() private _areaMapping?: Record<string, string[]>;

  @state() private _submitting = false;

  @query("ha-vacuum-segment-area-mapper")
  private _mapper?: HaVacuumSegmentAreaMapper;

  private _entry?: ExtEntityRegistryEntry;

  public showDialog(params: VacuumSegmentMappingDialogParams): void {
    this._params = params;
    this._open = true;
  }

  protected willUpdate(changedProps: PropertyValues): void {
    super.willUpdate(changedProps);
    if (changedProps.has("_params") && this._params) {
      this._loadCurrentMapping();
    }
  }

  public closeDialog(): boolean {
    this._open = false;
    this._params = undefined;
    this._areaMapping = undefined;
    return true;
  }

  private async _loadCurrentMapping() {
    if (!this._params) return;

    const entityId = this._params.entityId;
    this._entry = await getExtendedEntityRegistryEntry(
      this._api.callWS,
      entityId
    );

    if (this._entry?.options?.vacuum) {
      this._areaMapping = this._entry.options.vacuum.area_mapping || {};
    } else {
      this._areaMapping = {};
    }
    this._initDirtyTracking(
      { type: "deep" },
      { areaMapping: this._areaMapping }
    );
  }

  private _dialogClosed(): void {
    this._params = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  private _valueChanged(ev: CustomEvent) {
    this._areaMapping = ev.detail.value;
    this._updateDirtyState({ areaMapping: ev.detail.value });
  }

  private async _save() {
    if (!this._params || !this._areaMapping) return;

    this._submitting = true;

    try {
      const mapper = this._mapper!;

      const options: VacuumEntityOptions = {
        ...(this._entry?.options?.vacuum ?? {}),
        area_mapping: this._areaMapping,
        last_seen_segments: mapper.lastSeenSegments,
      };

      await updateEntityRegistryEntry(this._api.callWS, this._params.entityId, {
        options_domain: "vacuum",
        options: options,
      });

      this._markDirtyStateClean();
      this.closeDialog();
    } catch (_err: any) {
      // Error will be shown by the system
    } finally {
      this._submitting = false;
    }
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }

    const nameParts = this._stateObj
      ? computeEntityNameParts(this._stateObj, this._registries)
      : this._entry
        ? computeEntityEntryNameParts(this._entry, this._registries)
        : undefined;
    const breadcrumb = (
      nameParts
        ? BREADCRUMB_NAME.map((type) => nameParts[type])
        : [this._params.entityId]
    ).filter((v): v is string => Boolean(v));

    return html`
      <ha-dialog
        .open=${this._open}
        @closed=${this._dialogClosed}
        .preventScrimClose=${this.isDirtyState}
        .headerTitle=${this._i18n.localize(
          "ui.dialogs.vacuum_segment_mapping.title"
        )}
        .headerSubtitle=${breadcrumb.join(
          computeRTL(
            this._i18n.language,
            this._i18n.translationMetadata.translations
          )
            ? " ◂ "
            : " ▸ "
        )}
      >
        <ha-vacuum-segment-area-mapper
          entity-id=${this._params.entityId}
          .value=${this._areaMapping}
          @value-changed=${this._valueChanged}
        ></ha-vacuum-segment-area-mapper>

        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this.closeDialog}
          >
            ${this._i18n.localize("ui.common.cancel")}
          </ha-button>
          <ha-button
            slot="primaryAction"
            @click=${this._save}
            .disabled=${this._submitting}
          >
            ${this._i18n.localize("ui.common.save")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  static styles: CSSResultGroup = [haStyleDialog];
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-vacuum-segment-mapping": DialogVacuumSegmentMapping;
  }
}
