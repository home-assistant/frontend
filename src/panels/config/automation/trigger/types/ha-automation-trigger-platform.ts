import type { ContextType } from "@lit/context";
import { provide } from "@lit/context";
import { mdiHelpCircleOutline } from "@mdi/js";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import {
  apiContext,
  configContext,
  internationalizationContext,
} from "../../../../../data/context";
import { consume } from "../../../../../common/decorators/consume";
import { fireEvent } from "../../../../../common/dom/fire_event";
import { afterNextRender } from "../../../../../common/util/render-status";
import "../../../../../components/ha-checkbox";
import { getSelectorFallbackValue } from "../../../../../components/ha-form/get-selector-fallback-value";
import "../../../../../components/ha-selector/ha-selector";
import "../../../../../components/ha-settings-row";
import type { PlatformTrigger } from "../../../../../data/automation";
import { TRIGGER_ROW_CONFIG_KEYS } from "../../../../../data/automation";
import type { IntegrationManifest } from "../../../../../data/integration";
import { fetchIntegrationManifest } from "../../../../../data/integration";
import type { TargetSelector } from "../../../../../data/selector";
import { getTargetEntityCount } from "../../../../../data/target";
import {
  fetchTriggerDescription,
  getTriggerDomain,
  getTriggerObjectId,
  type TriggerDescription,
} from "../../../../../data/trigger";
import { documentationUrl } from "../../../../../util/documentation-url";
import "../../../../../components/ha-input-helper-text";
import { targetErrorText } from "../../automation-errors";
import { AutomationFieldErrorsController } from "../../automation-field-errors";
import { targetExpandGroupContext } from "../../../../../components/target-picker/target-expand-group-context";

const showOptionalToggle = (field: TriggerDescription["fields"][string]) =>
  field.selector &&
  !field.required &&
  !("boolean" in field.selector && field.default);

const DEFAULT_KEYS: (keyof PlatformTrigger)[] = [
  ...TRIGGER_ROW_CONFIG_KEYS,
  "trigger",
  "target",
  "options",
];

@customElement("ha-automation-trigger-platform")
export class HaPlatformTrigger extends LitElement {
  // Triggers and conditions don't expand the groups their targets name.
  @provide({ context: targetExpandGroupContext })
  protected _targetExpandGroup = false;

  private readonly _fieldErrors = new AutomationFieldErrorsController(this, {
    inlineFields: ["target"],
  });

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _config!: ContextType<typeof configContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @property({ attribute: false }) public trigger!: PlatformTrigger;

  @property({ attribute: false }) public description?: TriggerDescription;

  @property({ type: Boolean }) public disabled = false;

  @state() private _checkedKeys = new Set();

  @state() private _manifest?: IntegrationManifest;

  @state() private _resolvedTargetEntityCount?: number;

  // Description with the fields the integration amends at runtime. Unset while
  // loading, when the trigger has no dynamic fields or when fetching failed.
  @state() private _dynamicDescription?: TriggerDescription;

  private _dynamicDescriptionKey?: string;

  private _dynamicDescriptionFetchId = 0;

  public static get defaultConfig(): PlatformTrigger {
    return { trigger: "" };
  }

  private get _effectiveDescription(): TriggerDescription | undefined {
    return this._dynamicDescription ?? this.description;
  }

  protected willUpdate(changedProperties: PropertyValues<this>) {
    super.willUpdate(changedProperties);
    if (!this.hasUpdated) {
      this._i18n.loadBackendTranslation("triggers");
      this._i18n.loadBackendTranslation("selector");
    }
    if (
      changedProperties.has("trigger") ||
      changedProperties.has("description")
    ) {
      this._updateDynamicDescription();
    }
    if (!changedProperties.has("trigger")) {
      return;
    }

    let newValue: PlatformTrigger | undefined;

    for (const key in this.trigger) {
      // Migrate old options to `options`
      if (DEFAULT_KEYS.includes(key as keyof PlatformTrigger)) {
        continue;
      }
      if (newValue === undefined) {
        newValue = {
          ...this.trigger,
          options: { [key]: this.trigger[key] },
        };
      } else {
        newValue.options![key] = this.trigger[key];
      }
      delete newValue[key];
    }
    if (newValue !== undefined) {
      fireEvent(this, "value-changed", {
        value: newValue,
      });
      this.trigger = newValue;
    }

    const oldValue = changedProperties.get("trigger") as
      undefined | this["trigger"];

    // Fetch the manifest if we have a trigger selected and the trigger domain changed.
    // If no trigger is selected, clear the manifest.
    if (this.trigger?.trigger) {
      const domain = getTriggerDomain(this.trigger.trigger);

      const oldDomain = getTriggerDomain(oldValue?.trigger || "");

      if (domain !== oldDomain) {
        this._fetchManifest(domain);
      }
    } else {
      this._manifest = undefined;
    }

    if (
      this.trigger &&
      oldValue?.trigger !== this.trigger.trigger &&
      this.description?.fields &&
      // Triggers with dynamic fields apply defaults once those are fetched
      !this.description.has_dynamic_fields
    ) {
      this._applyFieldDefaults();
    }

    if (oldValue?.target !== this.trigger?.target) {
      this._updateTargetEntityCount();
      this._setDefaultBehavior();
    }
  }

  private _applyFieldDefaults() {
    const description = this._effectiveDescription;
    if (!this.trigger || !description?.fields) {
      return;
    }
    const hadOptions = "options" in this.trigger;
    const updatedOptions = this.trigger.options
      ? { ...this.trigger.options }
      : {};
    const loadDefaults = !hadOptions;
    let updatedDefaultValue = false;
    // Set mandatory bools without a default value to false
    Object.entries(description.fields).forEach(([key, field]) => {
      if (
        field.selector &&
        field.required &&
        field.default === undefined &&
        "boolean" in field.selector &&
        updatedOptions[key] === undefined
      ) {
        updatedDefaultValue = true;
        updatedOptions[key] = false;
      } else if (
        loadDefaults &&
        field.selector &&
        field.default !== undefined &&
        updatedOptions[key] === undefined &&
        !(
          field.selector &&
          "automation_behavior" in field.selector &&
          description.target &&
          !this.trigger?.target
        )
      ) {
        updatedDefaultValue = true;
        updatedOptions[key] = field.default;
      }
    });

    if (!hadOptions || updatedDefaultValue) {
      fireEvent(this, "value-changed", {
        value: {
          ...this.trigger,
          options: updatedOptions,
        },
      });
    }
  }

  private _updateDynamicDescription() {
    const triggerKey = this.trigger?.trigger;
    if (!triggerKey || !this.description?.has_dynamic_fields) {
      if (this._dynamicDescriptionKey !== undefined) {
        // Drop an in-flight response for the previous trigger
        this._dynamicDescriptionFetchId++;
        this._dynamicDescriptionKey = undefined;
        this._dynamicDescription = undefined;
      }
      return;
    }
    // Dynamic fields depend on the integration, not on this trigger's config
    if (triggerKey === this._dynamicDescriptionKey) {
      return;
    }
    this._dynamicDescriptionKey = triggerKey;
    this._dynamicDescription = undefined;
    this._fetchDynamicDescription(triggerKey);
  }

  private async _fetchDynamicDescription(triggerKey: string) {
    const fetchId = ++this._dynamicDescriptionFetchId;
    let dynamicDescription: TriggerDescription | undefined;
    try {
      dynamicDescription = await fetchTriggerDescription(
        this.hass.callWS,
        triggerKey
      );
    } catch (_err) {
      // Unknown trigger or an older core: keep the static description
    }
    if (fetchId !== this._dynamicDescriptionFetchId || !this.isConnected) {
      return;
    }
    this._dynamicDescription = dynamicDescription;
    this._applyFieldDefaults();
    this._setDefaultBehavior();
  }

  protected render() {
    const domain = getTriggerDomain(this.trigger.trigger);
    const triggerName = getTriggerObjectId(this.trigger.trigger);

    const description = this._i18n.localize(
      `component.${domain}.triggers.${triggerName}.description`
    );

    const triggerDesc = this._effectiveDescription;

    const shouldRenderDataYaml = !triggerDesc?.fields;

    const hasOptional = Boolean(
      triggerDesc?.fields &&
      Object.values(triggerDesc.fields).some((field) =>
        showOptionalToggle(field)
      )
    );

    const documentationLink = this._manifest?.is_built_in
      ? documentationUrl(this._config, `/triggers/${this.trigger.trigger}`)
      : this._manifest?.documentation;

    return html`
      <div class="description">
        ${description ? html`<p>${description}</p>` : nothing}
        ${
          documentationLink
            ? html`<a
                href=${documentationLink}
                title=${this._i18n.localize(
                  "ui.components.service-control.integration_doc"
                )}
                target="_blank"
                rel="noreferrer"
              >
                <ha-icon-button
                  .path=${mdiHelpCircleOutline}
                  class="help-icon"
                  .label=${this._i18n.localize(
                    "ui.components.service-control.integration_doc"
                  )}
                ></ha-icon-button>
              </a>`
            : nothing
        }
      </div>
      ${
        triggerDesc && "target" in triggerDesc
          ? html`<ha-selector
              class="target-selector"
              .selector=${this._targetSelector(triggerDesc.target)}
              .disabled=${this.disabled}
              @value-changed=${this._targetChanged}
              .value=${this.trigger?.target}
            ></ha-selector>`
          : nothing
      }
      ${this._renderTargetError()}
      ${
        shouldRenderDataYaml
          ? html`<ha-yaml-editor
              .label=${this._i18n.localize(
                "ui.components.service-control.action_data"
              )}
              .name=${"data"}
              .readOnly=${this.disabled}
              .defaultValue=${this.trigger?.options}
              @value-changed=${this._dataChanged}
            ></ha-yaml-editor>`
          : Object.entries(triggerDesc.fields).map(([fieldName, dataField]) =>
              this._renderField(
                fieldName,
                dataField,
                hasOptional,
                domain,
                triggerName
              )
            )
      }
    `;
  }

  private _renderTargetError() {
    const error = this._fieldErrors.fieldError("target");
    return error
      ? html`<ha-input-helper-text class="target-error">
          ${targetErrorText(this._i18n.localize, error)}
        </ha-input-helper-text>`
      : nothing;
  }

  private _targetSelector = memoizeOne(
    (targetSelector: TargetSelector["target"] | null | undefined) =>
      targetSelector ? { target: { ...targetSelector } } : { target: {} }
  );

  private _renderField = (
    fieldName: string,
    dataField: TriggerDescription["fields"][string],
    hasOptional: boolean,
    domain: string | undefined,
    triggerName: string | undefined
  ) => {
    const selector = dataField?.selector ?? { text: null };

    const showOptional = showOptionalToggle(dataField);

    if (!dataField.selector) {
      return nothing;
    }

    if (
      "automation_behavior" in selector &&
      this._effectiveDescription?.target &&
      (!this.trigger?.target ||
        (this._resolvedTargetEntityCount !== undefined &&
          this._resolvedTargetEntityCount <= 1))
    ) {
      return nothing;
    }

    const description = this._i18n.localize(
      `component.${domain}.triggers.${triggerName}.fields.${fieldName}.description`
    );
    const label =
      this._i18n.localize(
        `component.${domain}.triggers.${triggerName}.fields.${fieldName}.name`
      ) || fieldName;

    return html`<ha-settings-row narrow>
      ${
        !showOptional
          ? hasOptional
            ? html`<div slot="prefix" class="checkbox-spacer"></div>`
            : nothing
          : html`<ha-checkbox
              .key=${fieldName}
              .accessibleLabel=${label}
              .checked=${
                this._checkedKeys.has(fieldName) ||
                (this.trigger?.options &&
                  this.trigger.options[fieldName] !== undefined)
              }
              .disabled=${this.disabled}
              @change=${this._checkboxChanged}
              slot="prefix"
            ></ha-checkbox>`
      }
      <span
        slot="heading"
        class=${showOptional ? "clickable" : ""}
        @click=${showOptional ? this._toggleCheckbox : undefined}
        >${label}</span
      >
      ${
        description
          ? html`<span
              class=${showOptional ? "clickable" : ""}
              @click=${showOptional ? this._toggleCheckbox : undefined}
              slot="description"
              >${description}</span
            >`
          : nothing
      }
      <ha-selector
        .disabled=${
          this.disabled ||
          (showOptional &&
            !this._checkedKeys.has(fieldName) &&
            (!this.trigger?.options ||
              this.trigger.options[fieldName] === undefined))
        }
        .selector=${selector}
        .context=${this._generateContext(dataField)}
        .key=${fieldName}
        @value-changed=${this._dataChanged}
        .value=${
          this.trigger?.options ? this.trigger.options[fieldName] : undefined
        }
        .placeholder=${dataField.default}
        .localizeValue=${this._localizeValueCallback}
        .required=${dataField.required}
      ></ha-selector>
    </ha-settings-row>`;
  };

  private _generateContext(
    field: TriggerDescription["fields"][string]
  ): Record<string, any> | undefined {
    if (!field.context) {
      return undefined;
    }

    const context: Record<string, any> = {};
    const description = this._effectiveDescription;
    for (const [context_key, data_key] of Object.entries(field.context)) {
      if (data_key === "target" && description?.target) {
        context.target_selector = this._targetSelector(description.target);
      }
      context[context_key] =
        data_key === "target"
          ? this.trigger.target
          : this.trigger.options?.[data_key];
    }
    return context;
  }

  private _dataChanged(ev: CustomEvent) {
    ev.stopPropagation();
    if (ev.detail.isValid === false) {
      // Don't clear an object selector that returns invalid YAML
      return;
    }
    const key = (ev.currentTarget as any).key;
    const value = ev.detail.value;
    if (
      this.trigger?.options?.[key] === value ||
      ((!this.trigger?.options || !(key in this.trigger.options)) &&
        (value === "" || value === undefined))
    ) {
      return;
    }

    const options = { ...this.trigger?.options, [key]: value };

    if (
      value === "" ||
      value === undefined ||
      (typeof value === "object" && !Object.keys(value).length)
    ) {
      delete options[key];
    }

    fireEvent(this, "value-changed", {
      value: {
        ...this.trigger,
        options,
      },
    });
  }

  private _targetChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    fireEvent(this, "value-changed", {
      value: {
        ...this.trigger,
        target: ev.detail.value,
      },
    });
  }

  private _toggleCheckbox(ev: Event) {
    const checkbox = (
      ev.currentTarget as HTMLElement
    )?.parentElement?.querySelector("ha-checkbox");
    checkbox?.click();
  }

  private _checkboxChanged(ev) {
    const checked = ev.currentTarget.checked;
    const key = ev.currentTarget.key;
    let options;

    if (checked) {
      this._checkedKeys.add(key);
      const field = this._effectiveDescription?.fields[key];
      let defaultValue = field?.default;

      if (defaultValue == null && field?.selector) {
        defaultValue = getSelectorFallbackValue(field.selector);
      }

      if (defaultValue != null) {
        options = {
          ...this.trigger?.options,
          [key]: defaultValue,
        };
      }
    } else {
      this._checkedKeys.delete(key);
      options = { ...this.trigger?.options };
      delete options[key];
    }
    if (options) {
      fireEvent(this, "value-changed", {
        value: {
          ...this.trigger,
          options,
        },
      });
    }
    this.requestUpdate("_checkedKeys");
  }

  private _localizeValueCallback = (
    key: string,
    values?: Record<string, string>
  ) => {
    if (!this.trigger?.trigger) {
      return "";
    }
    return this._i18n.localize(
      `component.${getTriggerDomain(this.trigger.trigger)}.selector.${key}`,
      values
    );
  };

  private async _fetchManifest(integration: string) {
    this._manifest = undefined;
    try {
      this._manifest = await fetchIntegrationManifest(this._api, integration);
    } catch (_err: any) {
      // eslint-disable-next-line no-console
      console.log(`Unable to fetch integration manifest for ${integration}`);
      // Ignore if loading manifest fails. Probably bad JSON in manifest
    }
  }

  private _updateTargetEntityCount() {
    const target = this.trigger?.target;
    this._resolvedTargetEntityCount = getTargetEntityCount(target);
  }

  private _setDefaultBehavior() {
    // set default behavior after next render to prevent race conditions with the initial render
    afterNextRender(() => {
      if (!this.isConnected) {
        return;
      }

      const behaviorFieldEntry = Object.entries(
        this._effectiveDescription?.fields ?? {}
      ).find(
        ([, field]) => field.selector && "automation_behavior" in field.selector
      );

      if (
        !behaviorFieldEntry ||
        this._resolvedTargetEntityCount === undefined
      ) {
        return;
      }

      const [behaviorFieldName, behaviorField] = behaviorFieldEntry;
      if (
        this.trigger?.target &&
        this._resolvedTargetEntityCount > 1 &&
        this.trigger.options?.[behaviorFieldName] === undefined
      ) {
        const behaviorDefault = behaviorField.default;
        if (behaviorDefault !== undefined) {
          fireEvent(this, "value-changed", {
            value: {
              ...this.trigger,
              options: {
                ...this.trigger.options,
                [behaviorFieldName]: behaviorDefault,
              },
            },
          });
        }
      }
    });
  }

  static styles = css`
    :host {
      display: block;
      margin: 0px calc(-1 * var(--ha-space-4));
    }
    ha-settings-row {
      padding: 0 var(--ha-space-4);
    }
    ha-settings-row[narrow] {
      padding-bottom: var(--ha-space-2);
    }
    ha-settings-row {
      --settings-row-content-width: 100%;
      --settings-row-prefix-display: contents;
      border-top: var(
        --service-control-items-border-top,
        1px solid var(--divider-color)
      );
    }
    ha-service-picker,
    ha-entity-picker,
    ha-yaml-editor {
      display: block;
      margin: 0 var(--ha-space-4);
    }
    ha-selector.target-selector {
      display: block;
      padding: var(--ha-space-2) var(--ha-space-4);
      border-top: var(
        --service-control-items-border-top,
        1px solid var(--divider-color)
      );
    }
    .target-error {
      color: var(--ha-color-on-danger-quiet);
      padding-bottom: var(--ha-space-2);
    }
    ha-yaml-editor {
      padding: var(--ha-space-4) 0;
    }
    p {
      margin: 0 var(--ha-space-4);
      padding: var(--ha-space-4) 0;
    }
    :host([hide-picker]) p {
      padding-top: 0;
    }
    .checkbox-spacer {
      width: 32px;
    }
    .help-icon {
      color: var(--secondary-text-color);
    }
    .description {
      justify-content: space-between;
      display: flex;
      align-items: center;
      padding-right: 2px;
      padding-inline-end: 2px;
      padding-inline-start: initial;
    }
    .description p {
      direction: ltr;
    }
    .clickable {
      cursor: pointer;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-trigger-platform": HaPlatformTrigger;
  }
}
