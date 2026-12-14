import type { ContextType } from "@lit/context";
import type { HassServiceTarget } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import {
  array,
  assert,
  assign,
  enums,
  number,
  object,
  optional,
  string,
} from "superstruct";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import "../../../../components/ha-form/ha-form";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import "../../../../components/ha-target-picker";
import { registriesContext, statesContext } from "../../../../data/context";
import type { HaEntityPickerEntityFilterFunc } from "../../../../data/entity/entity";
import { filterLogbookCompatibleEntities } from "../../../../data/logbook";
import { targetStruct } from "../../../../data/script";
import { resolveEntityIDs } from "../../../../data/selector";
import type { HomeAssistant } from "../../../../types";
import { DEFAULT_HOURS_TO_SHOW } from "../../cards/hui-logbook-card";
import type { LogbookCardConfig } from "../../cards/types";
import type { LovelaceCardEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";

const NAME_DETAILS = ["auto", "none", "entity", "device", "area"] as const;

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    entities: optional(array(string())),
    title: optional(string()),
    hours_to_show: optional(number()),
    theme: optional(string()),
    target: optional(targetStruct),
    state_filter: optional(array(string())),
    name_detail: optional(enums(NAME_DETAILS)),
  })
);

const SCHEMA = [
  { name: "title", selector: { text: {} } },
  {
    name: "",
    type: "grid",
    schema: [
      { name: "theme", selector: { theme: {} } },
      {
        name: "hours_to_show",
        default: DEFAULT_HOURS_TO_SHOW,
        selector: { number: { mode: "box", min: 1 } },
      },
    ],
  },
  {
    name: "name_detail",
    required: true,
    selector: {
      select: {
        mode: "dropdown",
        translation_key: "name_detail",
        options: [...NAME_DETAILS],
      },
    },
  },
  {
    name: "state_filter",
    context: { filter_entity: "context_entities" },
    selector: { state: { multiple: true } },
  },
] as const satisfies readonly HaFormSchema[];

@customElement("hui-logbook-card-editor")
export class HuiLogbookCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries?: ContextType<typeof registriesContext>;

  @consume({ context: statesContext, subscribe: true })
  private _states?: ContextType<typeof statesContext>;

  @state() private _config?: LogbookCardConfig;

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(localize, "ui.panel.lovelace.editor.card.logbook")
  );

  public setConfig(config: LogbookCardConfig): void {
    assert(config, cardConfigStruct);
    this._config = config;
  }

  get _targetPicker(): HassServiceTarget {
    const entities = this._config!.entities || [];
    if (this._config!.entities) {
      this._config = {
        ...this._config!,
        entities: undefined,
        target: { entity_id: entities },
      };
    }
    return (
      this._config!.target || {
        entity_id: entities,
      }
    );
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const translations = this._translations(this._localize);

    return html`
      <ha-form
        .data=${this._data(
          this._config,
          this._targetPicker,
          this._registries?.entities,
          this._registries?.devices,
          this._registries?.areas
        )}
        .schema=${SCHEMA}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>

      <ha-target-picker
        .entityFilter=${this._filterFunc}
        .value=${this._targetPicker}
        @value-changed=${this._entitiesChanged}
      ></ha-target-picker>
    `;
  }

  private _data = memoizeOne(
    (
      config: LogbookCardConfig,
      target: HassServiceTarget,
      entities: HomeAssistant["entities"] | undefined,
      devices: HomeAssistant["devices"] | undefined,
      areas: HomeAssistant["areas"] | undefined
    ) => ({
      ...config,
      name_detail: config.name_detail ?? "auto",
      context_entities:
        this._states && entities && devices && areas
          ? resolveEntityIDs(this._states, target, entities, devices, areas)
          : [],
    })
  );

  private _filterFunc: HaEntityPickerEntityFilterFunc = (entity) =>
    filterLogbookCompatibleEntities(entity);

  private _entitiesChanged(ev: CustomEvent): void {
    this._config = { ...this._config!, target: ev.detail.value };
    fireEvent(this, "config-changed", { config: this._config });
  }

  private _valueChanged(ev: CustomEvent): void {
    const newConfig = { ...ev.detail.value };
    delete newConfig.context_entities;
    fireEvent(this, "config-changed", { config: newConfig });
  }

  static styles = css`
    ha-target-picker {
      display: block;
      margin-top: var(--ha-space-4);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-logbook-card-editor": HuiLogbookCardEditor;
  }
}
