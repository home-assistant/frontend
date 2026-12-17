import type { ContextType } from "@lit/context";
import { html, LitElement, nothing, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { ensureArray } from "../../../common/array/ensure-array";
import { consume } from "../../../common/decorators/consume";
import { consumeEntityStates } from "../../../common/decorators/consume-context-entry";
import { createDurationData } from "../../../common/datetime/create_duration_data";
import { formatDurationNarrow } from "../../../common/datetime/format_duration";
import { normalizeDuration } from "../../../common/datetime/normalize_duration";
import { hasTemplate } from "../../../common/string/has-template";
import type { ForDict, PlatformCondition } from "../../../data/automation";
import type { ConditionDescription } from "../../../data/condition";
import type { TriggerDescription } from "../../../data/trigger";
import {
  formattersContext,
  internationalizationContext,
  registriesContext,
  statesContext,
} from "../../../data/context";
import { resolveEntityIDs, type Selector } from "../../../data/selector";
import { formatSelectorValue } from "../../../data/selector/format_selector_value";
import { rowSummaryStyles } from "./styles";

const EMPTY_TARGET_IDS: string[] = [];

const SUMMARY_UNITS = {
  enableDay: true,
  enableSecond: true,
  enableMillisecond: true,
};

interface HaAutomationRowOptionsConfig {
  target?: PlatformCondition["target"];
  options?: {
    [key: string]: unknown;
    for?: string | number | ForDict;
    offset?: string | number | ForDict;
  };
  timeout?: string | number | ForDict;
}

const collectEntityIds = (selector: Selector, value: unknown): string[] => {
  if (value == null) {
    return [];
  }
  if ("entity" in selector) {
    return ensureArray(value).filter(
      (id): id is string => typeof id === "string"
    );
  }
  if ("object" in selector && selector.object?.fields) {
    return ensureArray(value).flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      return Object.entries(selector.object!.fields!).flatMap(([key, field]) =>
        field.selector && key in item
          ? collectEntityIds(
              field.selector,
              (item as Record<string, unknown>)[key]
            )
          : []
      );
    });
  }
  return [];
};

@customElement("ha-automation-row-options")
export class HaAutomationRowOptions extends LitElement {
  @property({ attribute: false }) public config!: HaAutomationRowOptionsConfig;

  @property({ attribute: false }) public description?:
    ConditionDescription | TriggerDescription;

  @property({ attribute: false }) public translationDomain?: string;

  @property({ attribute: false })
  public translationKey?: `component.${string}.${"conditions" | "triggers"}.${string}`;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  private _targetResolver = memoizeOne(
    (
      config: HaAutomationRowOptionsConfig | undefined,
      description: typeof this.description,
      registries: typeof this._registries | undefined
    ) => {
      const target = config?.target;
      if (
        !target ||
        !registries ||
        !Object.entries(description?.fields || {}).some(
          ([name, field]) =>
            config.options?.[name] != null &&
            field.selector &&
            "state" in field.selector &&
            field.selector.state?.entity_id === undefined
        )
      ) {
        return undefined;
      }

      type States = NonNullable<ContextType<typeof statesContext>>;
      let dependencies: Map<string, States[string] | undefined> | undefined;
      let ids = EMPTY_TARGET_IDS;

      return (states: States): string[] => {
        if (dependencies) {
          let changed = false;
          for (const [id, previousState] of dependencies) {
            if (states[id] !== previousState) {
              changed = true;
              break;
            }
          }
          if (!changed) {
            return ids;
          }
        }

        // Include missing states and rejected candidates so they can become
        // eligible when their state changes.
        const reads = new Map<string, States[string] | undefined>();
        const trackedStates = new Proxy(states, {
          get(record, id) {
            if (typeof id !== "string") {
              return Reflect.get(record, id);
            }
            const entityState = record[id];
            reads.set(id, entityState);
            return entityState;
          },
        });
        const resolved = resolveEntityIDs(
          trackedStates,
          target,
          registries.entities,
          registries.devices,
          registries.areas,
          { target: description?.target || {} }
        );
        dependencies = reads;
        if (
          resolved.length !== ids.length ||
          resolved.some((id, index) => id !== ids[index])
        ) {
          ids = resolved;
        }
        return ids;
      };
    }
  );

  @state()
  @consume({
    context: statesContext,
    subscribe: true,
    watch: ["config", "description", "_registries"],
    transform(this: HaAutomationRowOptions, states) {
      const resolve = this._targetResolver(
        this.config,
        this.description,
        this._registries
      );
      return states && resolve ? resolve(states) : EMPTY_TARGET_IDS;
    },
  })
  private _targetIds = EMPTY_TARGET_IDS;

  @state() private _entityIds: string[] = [];

  @state()
  @consumeEntityStates({ entityIdPath: ["_entityIds"] })
  private _states?: ContextType<typeof statesContext>;

  private _syncEntityIds(): void {
    const fields = Object.entries(this.description?.fields || {});
    const ids = [...this._targetIds];
    for (const [name, field] of fields) {
      const selector = field.selector;
      const value = this.config.options?.[name];
      if (!selector || value == null) continue;
      if ("state" in selector) {
        const contextEntity = field.context?.filter_entity;
        const entityId =
          selector.state?.entity_id ??
          (contextEntity ? this.config.options?.[contextEntity] : undefined);
        ids.push(
          ...ensureArray(entityId || []).filter(
            (id): id is string => typeof id === "string"
          )
        );
      } else {
        ids.push(...collectEntityIds(selector, value));
      }
    }
    if (
      ids.length !== this._entityIds.length ||
      ids.some((id, index) => id !== this._entityIds[index])
    ) {
      this._entityIds = ids;
    }
  }

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  protected render() {
    const supportedOptions = this._getLabels();

    if (!supportedOptions.length) {
      return nothing;
    }

    return html`<span class="dot-separator"></span
      >${supportedOptions.join(", ")}`;
  }

  protected updated(changedProperties: PropertyValues): void {
    super.updated(changedProperties);
    this._syncEntityIds();
    // Collapse the host when empty so the parent flex gap is not reserved.
    this.toggleAttribute("hidden", !this._getLabels().length);
  }

  private _getLabels(): string[] {
    return [
      ...this._formatFields(),
      ...this._formatOptions(this.config, this._i18n),
    ];
  }

  private _formatOptions = memoizeOne(
    (
      config: HaAutomationRowOptionsConfig,
      _i18n: typeof this._i18n
    ): string[] => {
      const parts: string[] = [];

      if ("options" in config && config.options) {
        const options = config.options;

        const forDuration = this._duration(options.for);
        if (forDuration) {
          parts.push(
            this._i18n.localize(
              "ui.panel.config.automation.editor.row_options.for",
              {
                duration: forDuration.text,
              }
            )
          );
        }

        const offset = this._duration(options.offset);
        if (offset) {
          parts.push(
            this._i18n.localize(
              `ui.panel.config.automation.editor.row_options.offset_${offset.negative ? "before" : "after"}`,
              { offset: offset.text }
            )
          );
        }
      }

      if ("timeout" in config) {
        const timeoutDuration = this._duration(config.timeout);
        if (timeoutDuration) {
          parts.push(
            this._i18n.localize(
              "ui.panel.config.automation.editor.row_options.timeout",
              { duration: timeoutDuration.text }
            )
          );
        }
      }

      return parts;
    }
  );

  private _formatFields(): string[] {
    if (!this.description) {
      return [];
    }
    const fields = Object.entries(this.description?.fields || {}).filter(
      ([name, field]) =>
        field.selector &&
        !("numeric_threshold" in field.selector) &&
        !("automation_behavior" in field.selector) &&
        name !== "for" &&
        name !== "offset"
    );
    return fields.flatMap(([name, field]) => {
      const value = this.config.options?.[name];
      const selector = field.selector!;
      if (value == null) {
        return [];
      }
      const contextEntity = field.context?.filter_entity;
      const entityIds = contextEntity
        ? this.config.options?.[contextEntity]
        : undefined;
      const contextIds = ensureArray(entityIds || []).filter(
        (id): id is string => typeof id === "string"
      );
      const label = formatSelectorValue(
        {
          ...this._i18n,
          ...this._registries,
          ...this._formatters,
          states: this._states || {},
          translationDomain: this.translationDomain,
          stateListDisjunction: true,
          entityId: contextIds.length ? contextIds : this._targetIds,
        },
        value,
        selector
      );
      if (!label) {
        return [];
      }
      const fieldLabel =
        fields.length > 1 && this.translationKey
          ? this._i18n.localize(`${this.translationKey}.fields.${name}.name`) ||
            name
          : undefined;
      return [fieldLabel ? `${fieldLabel}: ${label}` : label];
    });
  }

  private _duration(
    value: unknown
  ): { negative: boolean; text: string } | undefined {
    if (value === undefined || hasTemplate(value)) {
      return undefined;
    }
    const duration = createDurationData(
      value as string | number | ForDict | undefined
    );
    if (
      !duration ||
      Object.values(duration).some(
        (part) => part !== undefined && !Number.isFinite(part)
      )
    ) {
      return undefined;
    }
    const normalized = normalizeDuration(duration, SUMMARY_UNITS);
    const text = formatDurationNarrow(this._i18n.locale, normalized.duration);
    return text ? { negative: normalized.negative, text } : undefined;
  }

  static styles = rowSummaryStyles;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-row-options": HaAutomationRowOptions;
  }
}
