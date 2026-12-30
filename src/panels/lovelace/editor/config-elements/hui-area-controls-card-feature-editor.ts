import type { ContextType } from "@lit/context";
import { mdiDragHorizontalVariant } from "@mdi/js";
import type {
  HassEntityStates,
  HassEntityState,
} from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { repeat } from "lit/directives/repeat";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import {
  consumeEntityStates,
  consumeLocalize,
} from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-area-controls-picker";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import "../../../../components/chips/ha-input-chip";
import "../../../../components/ha-sortable";
import "../../../../components/ha-svg-icon";
import {
  formattersContext,
  registriesContext,
  statesContext,
} from "../../../../data/context";
import type { HomeAssistant } from "../../../../types";
import {
  getAreaControlEntities,
  getAreaEntityIds,
  MAX_DEFAULT_AREA_CONTROLS,
} from "../../../../data/area/area_controls";
import {
  AREA_CONTROL_DOMAINS,
  type AreaControl,
  type AreaControlDomain,
  type AreaControlsCardFeatureConfig,
} from "../../card-features/types";
import type { AreaCardFeatureContext } from "../../cards/hui-area-card";
import type { LovelaceCardFeatureEditor } from "../../types";
import { editorTranslations } from "../editor-translations";

type AreaControlsCardFeatureData = AreaControlsCardFeatureConfig & {
  customize_controls: boolean;
};

@customElement("hui-area-controls-card-feature-editor")
export class HuiAreaControlsCardFeatureEditor
  extends LitElement
  implements LovelaceCardFeatureEditor
{
  @property({ attribute: false }) public context?: AreaCardFeatureContext;

  @state() private _config?: AreaControlsCardFeatureConfig;

  @consume({ context: statesContext, subscribe: true })
  private _states?: HassEntityStates;

  @state() protected _controlEntityIds: string[] = [];

  @state()
  @consumeEntityStates({ entityIdPath: ["_controlEntityIds"] })
  private _controlEntityStates?: Record<string, HassEntityState> | null;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  public setConfig(config: AreaControlsCardFeatureConfig): void {
    this._config = config;
    this._controlEntityIds = (config.controls ?? []).flatMap((control) =>
      typeof control === "object" && "entity_id" in control
        ? [control.entity_id]
        : []
    );
  }

  private _schema = [
    {
      name: "customize_controls",
      selector: {
        boolean: {},
      },
    },
  ] as const satisfies readonly HaFormSchema[];

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.features.types.area-controls"
    )
  );

  private _supportedControls = memoizeOne(
    (
      areaId: string,
      excludeEntities: string[] | undefined,
      entities: HomeAssistant["entities"],
      devices: HomeAssistant["devices"],
      areas: HomeAssistant["areas"],
      floors: HomeAssistant["floors"]
    ) => {
      const areaEntities = getAreaEntityIds(
        entities,
        devices,
        areaId,
        excludeEntities
      );
      const controlEntities = getAreaControlEntities(
        areaEntities,
        this._states!,
        entities,
        devices,
        areas,
        floors,
        AREA_CONTROL_DOMAINS
      );
      return (
        Object.keys(controlEntities) as (keyof typeof controlEntities)[]
      ).filter((control) => controlEntities[control].length > 0);
    }
  );

  protected render() {
    if (!this._states || !this._config || !this.context?.area_id) {
      return nothing;
    }

    const supportedControls = this._supportedControls(
      this.context.area_id,
      this.context.exclude_entities,
      this._registries.entities,
      this._registries.devices,
      this._registries.areas,
      this._registries.floors
    );

    if (supportedControls.length === 0) {
      return html`
        <ha-alert alert-type="warning">
          ${this._localize(
            "ui.panel.lovelace.editor.features.types.area-controls.no_compatible_controls"
          )}
        </ha-alert>
      `;
    }

    const data: AreaControlsCardFeatureData = {
      ...this._config,
      customize_controls: this._config.controls !== undefined,
    };

    const value = this._config.controls || [];
    const translations = this._translations(this._localize);
    const excludeValues = value.map((control) =>
      typeof control === "string" ? control : control.entity_id
    );

    return html`
      <ha-form
        .data=${data}
        .schema=${this._schema}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>
      ${
        data.customize_controls
          ? html`
              ${
                value.length
                  ? html`
                      <ha-sortable
                        no-style
                        @item-moved=${this._itemMoved}
                        handle-selector="button.primary.action"
                      >
                        <ha-chip-set>
                          ${repeat(
                            value,
                            (item) =>
                              typeof item === "string" ? item : item.entity_id,
                            (item, idx) => {
                              const label = this._getItemLabel(item);
                              return html`
                                <ha-input-chip
                                  .idx=${idx}
                                  @remove=${this._removeItem}
                                  .label=${label}
                                  selected
                                >
                                  <ha-svg-icon
                                    slot="icon"
                                    .path=${mdiDragHorizontalVariant}
                                  ></ha-svg-icon>
                                  ${label}
                                </ha-input-chip>
                              `;
                            }
                          )}
                        </ha-chip-set>
                      </ha-sortable>
                    `
                  : nothing
              }
              <ha-area-controls-picker
                .areaId=${this.context.area_id}
                .excludeEntities=${this.context.exclude_entities}
                .excludeValues=${excludeValues}
                .value=${""}
                .addButtonLabel=${this._localize(
                  "ui.panel.lovelace.editor.features.types.area-controls.controls"
                )}
                @value-changed=${this._controlChanged}
              ></ha-area-controls-picker>
            `
          : nothing
      }
    `;
  }

  private _getItemLabel(item: AreaControl): string {
    if (typeof item === "string") {
      if (AREA_CONTROL_DOMAINS.includes(item as AreaControlDomain)) {
        return this._localize(
          `ui.panel.lovelace.editor.features.types.area-controls.controls_options.${item}`
        );
      }
      // Invalid/unknown domain string
      return item;
    }

    if ("entity_id" in item) {
      const entityState = this._controlEntityStates?.[item.entity_id];
      if (entityState) {
        return this._formatters.formatEntityName(entityState);
      }
      return item.entity_id;
    }

    return JSON.stringify(item);
  }

  private _itemMoved(ev: CustomEvent): void {
    ev.stopPropagation();
    const { oldIndex, newIndex } = ev.detail;
    const controls = [...(this._config!.controls || [])];
    const item = controls.splice(oldIndex, 1)[0];
    controls.splice(newIndex, 0, item);
    this._updateControls(controls);
  }

  private _removeItem(ev: CustomEvent): void {
    const index = (ev.currentTarget as any).idx;
    const controls = [...(this._config!.controls || [])];
    controls.splice(index, 1);
    this._updateControls(controls);
  }

  private _controlChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    const value = ev.detail.value;
    if (!value) {
      return;
    }
    // If it's a domain control (in AREA_CONTROL_DOMAINS), save as string for backwards compatibility
    // If it's an entity, save in explicit format
    const control = AREA_CONTROL_DOMAINS.includes(value as AreaControlDomain)
      ? value
      : { entity_id: value };
    const controls = [...(this._config!.controls || []), control];
    this._updateControls(controls);
  }

  private _updateControls(controls: AreaControl[]): void {
    const config = { ...this._config!, controls };
    fireEvent(this, "config-changed", { config });
  }

  private _valueChanged(ev: CustomEvent): void {
    const { customize_controls, ...config } = ev.detail
      .value as AreaControlsCardFeatureData;

    if (customize_controls && !config.controls) {
      config.controls = this._supportedControls(
        this.context!.area_id!,
        this.context!.exclude_entities,
        this._registries.entities,
        this._registries.devices,
        this._registries.areas,
        this._registries.floors
      ).slice(0, MAX_DEFAULT_AREA_CONTROLS); // Limit to max default controls
    }

    if (!customize_controls && config.controls) {
      delete config.controls;
    }

    fireEvent(this, "config-changed", { config: config });
  }

  static styles = css`
    ha-sortable {
      display: block;
      margin-bottom: var(--ha-space-2);
    }
    ha-chip-set {
      margin-bottom: var(--ha-space-2);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-area-controls-card-feature-editor": HuiAreaControlsCardFeatureEditor;
  }
}
