import type { ContextType } from "@lit/context";
import type { HassEntityStates } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import { transform } from "../../../../common/decorators/transform";
import type { HASSDomEvent } from "../../../../common/dom/fire_event";
import { fireEvent } from "../../../../common/dom/fire_event";
import { computeDomain } from "../../../../common/entity/compute_domain";
import {
  computeEntityPickerDisplay,
  computeEntitySearchLabels,
} from "../../../../common/entity/compute_entity_name_display";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/data-table/ha-data-table";
import type {
  DataTableColumnContainer,
  DataTableRowData,
  SelectionChangedEvent,
} from "../../../../components/data-table/ha-data-table";
import "../../../../components/entity/state-badge";
import "../../../../components/ha-relative-time";
import {
  configContext,
  internationalizationContext,
  registriesContext,
  statesContext,
} from "../../../../data/context";
import { domainToName } from "../../../../data/integration";
import type { HomeAssistant, HomeAssistantConfig } from "../../../../types";

const ENTITY_ID_STYLE = styleMap({
  fontFamily: "var(--ha-font-family-code)",
  fontSize: "var(--ha-font-size-xs)",
});

interface EntityPickerTableRowData extends DataTableRowData {
  icon: string;
  entity_id: string;
  stateObj: any;
  name: string;
  entity_name: string | null;
  device_name: string | null;
  parent_device_name: string | null;
  area_name: string | null;
  domain_name: string;
  last_changed: string;
}

@customElement("hui-entity-picker-table")
export class HuiEntityPickerTable extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @property({ type: Array }) public entities?: string[];

  @state()
  @consume({ context: statesContext, subscribe: true })
  private _states?: HassEntityStates;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, boolean>({
    transformer: (value) => Boolean(value?.userData?.showEntityIdPicker),
  })
  private _showEntityId = false;

  protected firstUpdated(_changedProperties: PropertyValues<this>): void {
    super.firstUpdated(_changedProperties);
    this._i18n.loadBackendTranslation("title");
  }

  private _data = memoizeOne(
    (
      states: HomeAssistant["states"],
      entityRegistry: HomeAssistant["entities"],
      devices: HomeAssistant["devices"],
      areas: HomeAssistant["areas"],
      floors: HomeAssistant["floors"],
      localize: LocalizeFunc,
      entities?: string[]
    ): EntityPickerTableRowData[] =>
      (entities || Object.keys(states)).map<EntityPickerTableRowData>(
        (entity) => {
          const stateObj = states[entity];

          const { entityName, deviceName, parentDeviceName, areaName } =
            computeEntitySearchLabels(stateObj, {
              entities: entityRegistry,
              devices,
              areas,
              floors,
            });
          const name = [deviceName, entityName].filter(Boolean).join(" ");
          const domain = computeDomain(entity);

          return {
            icon: "",
            entity_id: entity,
            stateObj,
            name: name,
            entity_name: entityName,
            device_name: deviceName,
            parent_device_name: parentDeviceName,
            area_name: areaName,
            domain_name: domainToName(localize, domain),
            last_changed: stateObj!.last_changed,
          } satisfies EntityPickerTableRowData;
        }
      )
  );

  protected render() {
    if (!this._states) {
      return nothing;
    }

    const data = this._data(
      this._states,
      this._registries.entities,
      this._registries.devices,
      this._registries.areas,
      this._registries.floors,
      this._i18n.localize,
      this.entities
    );

    const columns = this._columns(
      this.narrow,
      this._showEntityId,
      this._i18n.localize
    );

    return html`
      <ha-data-table
        class=${this._showEntityId ? "show-entity-id" : ""}
        selectable
        .id=${"entity_id"}
        .columns=${columns}
        .data=${data}
        .searchLabel=${this._i18n.localize(
          "ui.panel.lovelace.unused_entities.search"
        )}
        .noDataText=${this._i18n.localize(
          "ui.panel.lovelace.unused_entities.no_data"
        )}
        @selection-changed=${this._handleSelectionChanged}
      ></ha-data-table>
    `;
  }

  private _columns = memoizeOne(
    (narrow: boolean, showEntityId: boolean, localize: LocalizeFunc) => {
      const columns: DataTableColumnContainer = {
        icon: {
          title: "",
          label: localize("ui.panel.lovelace.unused_entities.state_icon"),
          type: "icon",
          template: (entity) => html`
            <state-badge
              @click=${this._handleEntityClicked}
              .stateObj=${entity.stateObj}
            ></state-badge>
          `,
        },
        name: {
          title: localize("ui.panel.lovelace.unused_entities.entity"),
          sortable: true,
          filterable: true,
          flex: 2,
          main: true,
          direction: "asc",
          template: (entity: any) => {
            const { primary, secondary } = computeEntityPickerDisplay(
              {
                entities: this._registries.entities,
                devices: this._registries.devices,
                areas: this._registries.areas,
                floors: this._registries.floors,
                language: this._i18n.language,
                translationMetadata: this._i18n.translationMetadata,
              },
              entity.stateObj
            );
            return html`
              <div @click=${this._handleEntityClicked} style="cursor: pointer;">
                ${primary}
                ${
                  secondary
                    ? html`<div class="secondary">${secondary}</div>`
                    : nothing
                }
                ${
                  narrow && showEntityId
                    ? html`
                        <div class="secondary" style=${ENTITY_ID_STYLE}>
                          ${entity.entity_id}
                        </div>
                      `
                    : nothing
                }
              </div>
            `;
          },
        },
      };

      columns.entity_name = {
        title: "entity_name",
        filterable: true,
        hidden: true,
      };

      columns.device_name = {
        title: "device_name",
        filterable: true,
        hidden: true,
      };

      columns.parent_device_name = {
        title: "parent_device_name",
        filterable: true,
        hidden: true,
      };

      columns.area_name = {
        title: "area_name",
        filterable: true,
        hidden: true,
      };

      columns.entity_id = {
        title: localize("ui.panel.lovelace.unused_entities.entity_id"),
        sortable: true,
        filterable: true,
        hidden: narrow || !showEntityId,
      };

      columns.domain_name = {
        title: localize("ui.panel.lovelace.unused_entities.domain"),
        sortable: true,
        filterable: true,
        hidden: narrow || showEntityId,
      };

      columns.last_changed = {
        title: localize("ui.panel.lovelace.unused_entities.last_changed"),
        type: "numeric",
        sortable: true,
        hidden: narrow,
        template: (entity) => html`
          <ha-relative-time
            .datetime=${entity.last_changed}
            capitalize
          ></ha-relative-time>
        `,
      };

      return columns;
    }
  );

  private _handleSelectionChanged(
    ev: HASSDomEvent<SelectionChangedEvent>
  ): void {
    const selectedEntities = ev.detail.value;

    fireEvent(this, "selected-changed", { selectedEntities });
  }

  private _handleEntityClicked(ev: Event) {
    const entityId = (
      (ev.target as HTMLElement).closest(".mdc-data-table__row") as any
    ).rowId;
    fireEvent(this, "hass-more-info", {
      entityId,
    });
  }

  static styles = css`
    ha-data-table {
      --data-table-border-width: 0;
      height: 100%;
    }
    ha-data-table.show-entity-id {
      --data-table-row-height: 64px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-entity-picker-table": HuiEntityPickerTable;
  }
  interface HASSDomEvents {
    "selected-changed": { selectedEntities: string[] };
  }
}
