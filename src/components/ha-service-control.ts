import type { ContextType } from "@lit/context";
import { mdiHelpCircleOutline } from "@mdi/js";
import type { HassService, HassServices } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { ensureArray } from "../common/array/ensure-array";
import { consume } from "../common/decorators/consume";
import { transform } from "../common/decorators/transform";
import {
  fireEvent,
  type HASSDomCurrentTargetEvent,
  type HASSDomEvent,
} from "../common/dom/fire_event";
import { computeDomain } from "../common/entity/compute_domain";
import { computeObjectId } from "../common/entity/compute_object_id";
import { supportsFeature } from "../common/entity/supports-feature";
import { hasTemplate } from "../common/string/has-template";
import {
  apiContext,
  configContext,
  internationalizationContext,
  registriesContext,
  servicesContext,
  statesContext,
} from "../data/context";
import {
  fetchIntegrationManifest,
  type IntegrationManifest,
} from "../data/integration";
import {
  expandAreaTarget,
  expandDeviceTarget,
  expandFloorTarget,
  expandLabelTarget,
  filterTargetForSelector,
  resolveEntityIDs,
  type Selector,
  type TargetSelector,
} from "../data/selector";
import {
  applyServiceFieldVisibility,
  fillServiceFieldDefaults,
  getService,
  getServiceFieldDefaults,
  getServiceFieldVisibility,
  getServiceHiddenFields,
  type ServiceField,
} from "../data/service";
import type { HassServiceTargetWithExclude } from "../data/target";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantRegistries,
  ValueChangedEvent,
} from "../types";
import { documentationUrlForVersion } from "../util/documentation-url";
import { getSelectorFallbackValue } from "./ha-form/get-selector-fallback-value";
import type { HaFormDataContainer, HaFormVisible } from "./ha-form/types";
import "./ha-checkbox";
import type { HaCheckbox } from "./ha-checkbox";
import "./ha-icon-button";
import "./ha-markdown";
import "./ha-selector/ha-selector";
import type { HaSelector } from "./ha-selector/ha-selector";
import "./ha-service-picker";
import "./ha-service-section-icon";
import "./ha-input-helper-text";
import "./ha-settings-row";
import "./ha-yaml-editor";
import type { HaYamlEditor } from "./ha-yaml-editor";

const attributeFilter = (values: any[], attribute: any) => {
  if (typeof attribute === "object") {
    if (Array.isArray(attribute)) {
      return attribute.some((item) => values.includes(item));
    }
    return false;
  }
  return values.includes(attribute);
};

const showOptionalToggle = (field) =>
  field.selector &&
  !field.required &&
  !("boolean" in field.selector && field.default);

const FULL_WIDTH_SELECTOR_TYPES = new Set([
  "action",
  "area",
  "device",
  "entity",
  "floor",
  "label",
  "target",
]);

const isFullWidthSelector = (selector?: Selector): boolean =>
  !!selector &&
  Object.keys(selector).some((selectorType) =>
    FULL_WIDTH_SELECTOR_TYPES.has(selectorType)
  );

// A switch fits next to its label, even when the editor is narrow.
const isBooleanSelector = (selector?: Selector): boolean =>
  !!selector && "boolean" in selector;

interface Field extends ServiceField {
  key: string;
}

interface ExtHassService extends Omit<HassService, "fields"> {
  fields: Field[];
  flatFields: Field[];
  hasSelector: string[];
  fieldVisibility: [string, HaFormVisible | undefined][];
  fieldDefaults: HaFormDataContainer;
}

@customElement("ha-service-control")
export class HaServiceControl extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false }) public value?: {
    action: string;
    target?: HassServiceTargetWithExclude;
    data?: Record<string, any>;
  };

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "show-service-id", type: Boolean })
  public showServiceId = false;

  @property({ attribute: "hide-picker", type: Boolean, reflect: true })
  public hidePicker = false;

  @property({ attribute: "hide-description", type: Boolean })
  public hideDescription = false;

  /** Error shown below the target picker. */
  @property({ attribute: false }) public targetError?: string;

  /** Errors shown below the data fields, keyed by field. */
  @property({ attribute: false }) public dataErrors?: Record<string, string>;

  /** Error of the data as a whole. */
  @property({ attribute: false }) public dataError?: string;

  @state() private _value!: this["value"];

  @state() private _checkedKeys = new Set();

  @state() private _manifest?: IntegrationManifest;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n?: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: servicesContext, subscribe: true })
  private _services?: ContextType<typeof servicesContext>;

  @consume({ context: statesContext, subscribe: true })
  private _states?: ContextType<typeof statesContext>;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries?: ContextType<typeof registriesContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: (value) => value?.config?.version,
  })
  private _haVersion?: string;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @query("ha-yaml-editor") private _yamlEditor?: HaYamlEditor;

  private _stickySelector: Record<string, Selector> = {};

  protected willUpdate(changedProperties: PropertyValues) {
    if (changedProperties.has("_i18n") && !changedProperties.get("_i18n")) {
      this._i18n?.loadBackendTranslation("services");
      this._i18n?.loadBackendTranslation("selector");
    }
    if (!changedProperties.has("value")) {
      return;
    }
    const oldValue = changedProperties.get("value") as
      undefined | this["value"];

    if (oldValue?.action !== this.value?.action) {
      this._checkedKeys = new Set();
    }

    const serviceData = this._getServiceInfo(
      this.value?.action,
      this._services
    );

    // Fetch the manifest if we have a service selected and the service domain changed.
    // If no service is selected, clear the manifest.
    if (this.value?.action) {
      if (
        !oldValue?.action ||
        computeDomain(this.value.action) !== computeDomain(oldValue.action)
      ) {
        this._fetchManifest(computeDomain(this.value?.action));
      }
    } else {
      this._manifest = undefined;
    }

    if (
      serviceData &&
      "target" in serviceData &&
      (this.value?.data?.entity_id ||
        this.value?.data?.area_id ||
        this.value?.data?.device_id)
    ) {
      const target = {
        ...this.value.target,
      };

      if (this.value.data.entity_id && !this.value.target?.entity_id) {
        target.entity_id = this.value.data.entity_id;
      }
      if (this.value.data.area_id && !this.value.target?.area_id) {
        target.area_id = this.value.data.area_id;
      }
      if (this.value.data.device_id && !this.value.target?.device_id) {
        target.device_id = this.value.data.device_id;
      }

      this._value = {
        ...this.value,
        target,
        data: { ...this.value.data },
      };

      delete this._value.data!.entity_id;
      delete this._value.data!.device_id;
      delete this._value.data!.area_id;
    } else {
      this._value = this.value;
    }

    if (oldValue?.action !== this.value?.action) {
      let updatedDefaultValue = false;
      const service = this._services
        ? getService(this._services, this._value?.action)
        : undefined;
      if (this._value && service) {
        const loadDefaults = this.value && !("data" in this.value);
        if (!this._value.data) {
          this._value.data = {};
        }
        const filled = fillServiceFieldDefaults(
          service.fields,
          this._value.data,
          !!loadDefaults
        );
        if (filled.changed) {
          updatedDefaultValue = true;
          this._value.data = filled.values;
        }
      }
      if (updatedDefaultValue) {
        fireEvent(this, "value-changed", {
          value: {
            ...this._value,
          },
        });
      }
    }

    if (this._value?.data) {
      const yamlEditor = this._yamlEditor;
      if (yamlEditor && yamlEditor.value !== this._value.data) {
        yamlEditor.setValue(this._value.data);
      }
    }
  }

  private _getServiceInfo = memoizeOne(
    (
      service?: string,
      serviceDomains?: HassServices
    ): ExtHassService | undefined => {
      if (!service || !serviceDomains) {
        return undefined;
      }
      const domain = computeDomain(service);
      const serviceName = computeObjectId(service);
      if (!(domain in serviceDomains)) {
        return undefined;
      }
      if (!(serviceName in serviceDomains[domain])) {
        return undefined;
      }

      const fields = Object.entries(
        serviceDomains[domain][serviceName].fields
      ).map(([key, value]) => ({
        key,
        ...value,
        selector: value.selector as Selector | undefined,
      }));

      const flatFields: Field[] = [];
      const hasSelector: string[] = [];
      fields.forEach((field) => {
        if ((field as any).fields) {
          Object.entries((field as any).fields).forEach(([key, subField]) => {
            flatFields.push({ ...(subField as Field), key });
            if ((subField as any).selector) {
              hasSelector.push(key);
            }
          });
        } else {
          flatFields.push(field);
          if (field.selector) {
            hasSelector.push(field.key);
          }
        }
      });

      return {
        ...serviceDomains[domain][serviceName],
        fields,
        flatFields,
        hasSelector,
        fieldVisibility: getServiceFieldVisibility(
          serviceDomains[domain][serviceName].fields
        ),
        fieldDefaults: getServiceFieldDefaults(
          serviceDomains[domain][serviceName].fields
        ),
      };
    }
  );

  private _hiddenFields = memoizeOne(
    (
      serviceData: ExtHassService | undefined,
      data: Record<string, any> | undefined
    ): Set<string> =>
      serviceData
        ? getServiceHiddenFields(
            serviceData.fieldVisibility,
            serviceData.fieldDefaults,
            data
          )
        : new Set()
  );

  private _applyFieldVisibility(data: Record<string, any>) {
    const service = this._services
      ? getService(this._services, this._value?.action)
      : undefined;
    if (!service) {
      return data;
    }
    const result = applyServiceFieldVisibility(
      service.fields,
      this._value?.data,
      data
    );
    result.hidden.forEach((key) => {
      delete this._stickySelector[key];
      this._checkedKeys.delete(key);
    });
    return result.data;
  }

  private _getTargetedEntities = memoizeOne((target, value, registries) => {
    const states = this._states;
    if (!registries || !states) {
      return null;
    }
    const { entities, devices, areas }: HomeAssistantRegistries = registries;
    const targetSelector = target ? { target } : { target: {} };
    if (
      hasTemplate(value?.target) ||
      hasTemplate(value?.data?.entity_id) ||
      hasTemplate(value?.data?.device_id) ||
      hasTemplate(value?.data?.area_id) ||
      hasTemplate(value?.data?.floor_id) ||
      hasTemplate(value?.data?.label_id)
    ) {
      return null;
    }
    const isPrimaryEntity = (entityId: string) => {
      const entity = entities[entityId];
      return !entity?.entity_category && !entity?.hidden;
    };
    const targetEntities =
      ensureArray(
        value?.target?.entity_id || value?.data?.entity_id
      )?.slice() || [];
    const targetDevices =
      ensureArray(
        value?.target?.device_id || value?.data?.device_id
      )?.slice() || [];
    const targetAreas =
      ensureArray(value?.target?.area_id || value?.data?.area_id)?.slice() ||
      [];
    const targetFloors = ensureArray(
      value?.target?.floor_id || value?.data?.floor_id
    )?.slice();
    const targetLabels = ensureArray(
      value?.target?.label_id || value?.data?.label_id
    )?.slice();
    if (targetLabels) {
      targetLabels.forEach((labelId) => {
        const expanded = expandLabelTarget(
          states,
          labelId,
          areas,
          devices,
          entities,
          targetSelector
        );
        targetDevices.push(...expanded.devices);
        const primaryEntities = expanded.entities.filter(isPrimaryEntity);
        targetEntities.push(...primaryEntities);
        targetAreas.push(...expanded.areas);
      });
    }
    if (targetFloors) {
      targetFloors.forEach((floorId) => {
        const expanded = expandFloorTarget(
          states,
          floorId,
          areas,
          devices,
          entities,
          targetSelector
        );
        targetAreas.push(...expanded.areas);
      });
    }
    if (targetAreas.length) {
      targetAreas.forEach((areaId) => {
        const expanded = expandAreaTarget(
          states,
          areaId,
          devices,
          entities,
          targetSelector
        );
        const primaryEntities = expanded.entities.filter(isPrimaryEntity);
        targetEntities.push(...primaryEntities);
        targetDevices.push(...expanded.devices);
      });
    }
    if (targetDevices.length) {
      targetDevices.forEach((deviceId) => {
        const expanded = expandDeviceTarget(
          states,
          deviceId,
          devices,
          entities,
          targetSelector
        );
        const primaryEntities = expanded.entities.filter(isPrimaryEntity);
        targetEntities.push(...primaryEntities);
      });
    }
    const exclude = value?.target?.exclude;
    if (exclude) {
      const excluded = new Set(
        resolveEntityIDs(states, exclude, entities, devices, areas)
      );
      return targetEntities.filter((entityId) => !excluded.has(entityId));
    }
    return targetEntities;
  });

  private _targetEntitiesForService(
    serviceData: ExtHassService | undefined
  ): string[] | null {
    if (
      !serviceData ||
      !(
        "target" in serviceData ||
        serviceData.flatFields.some((field) => field.key === "entity_id")
      )
    ) {
      return null;
    }
    return this._getTargetedEntities(
      serviceData.target,
      this._value,
      this._registries
    );
  }

  private _filterField(
    filter: ExtHassService["fields"][number]["filter"],
    targetEntities: string[] | null
  ) {
    if (targetEntities === null) {
      return true; // Target is a template, show all fields
    }
    if (!targetEntities.length) {
      return false;
    }
    if (
      targetEntities.some((entityId) => {
        const entityState = this._states?.[entityId];
        if (!entityState) {
          return false;
        }
        if (
          filter!.supported_features?.some((feature) =>
            supportsFeature(entityState, feature)
          )
        ) {
          return true;
        }
        if (
          filter!.attribute &&
          Object.entries(filter!.attribute).some(
            ([attribute, values]) =>
              attribute in entityState.attributes &&
              attributeFilter(values, entityState.attributes[attribute])
          )
        ) {
          return true;
        }
        return false;
      })
    ) {
      return true;
    }
    return false;
  }

  private _targetSelector = memoizeOne(
    (targetSelector: TargetSelector | null | undefined, value) => {
      if (!value || (typeof value === "object" && !Object.keys(value).length)) {
        delete this._stickySelector.target;
      } else if (hasTemplate(value)) {
        if (typeof value === "string") {
          this._stickySelector.target = { template: null };
        } else {
          this._stickySelector.target = { object: null };
        }
      }
      return (
        this._stickySelector.target ??
        (targetSelector ? { target: { ...targetSelector } } : { target: {} })
      );
    }
  );

  protected render() {
    const serviceData = this._getServiceInfo(
      this._value?.action,
      this._services
    );

    const shouldRenderServiceDataYaml =
      (serviceData?.fields.length && !serviceData.hasSelector.length) ||
      (serviceData &&
        Object.keys(this._value?.data || {}).some(
          (key) => !serviceData!.hasSelector.includes(key)
        ));

    const entityId =
      shouldRenderServiceDataYaml &&
      serviceData?.fields.find((field) => field.key === "entity_id");

    const hasOptional = Boolean(
      !shouldRenderServiceDataYaml &&
      serviceData?.flatFields.some((field) => showOptionalToggle(field))
    );

    // Actions that can never have targets get null, like template targets
    const targetEntities = this._targetEntitiesForService(serviceData);

    const hiddenFields = this._hiddenFields(serviceData, this._value?.data);

    const domain = this._value?.action
      ? computeDomain(this._value.action)
      : undefined;
    const serviceName = this._value?.action
      ? computeObjectId(this._value.action)
      : undefined;

    const descriptionPlaceholders =
      domain && serviceName
        ? this._services?.[domain]?.[serviceName]?.description_placeholders
        : undefined;

    const description =
      (serviceName &&
        this._i18n?.localize(
          `component.${domain}.services.${serviceName}.description`,
          descriptionPlaceholders
        )) ||
      serviceData?.description;

    const documentationLink =
      this._manifest?.is_built_in && this._value?.action && this._haVersion
        ? documentationUrlForVersion(
            this._haVersion,
            `/actions/${this._value.action}`
          )
        : this._manifest?.documentation;

    const targetSelector =
      serviceData && "target" in serviceData
        ? this._targetSelector(
            serviceData.target as TargetSelector,
            this._value?.target
          )
        : undefined;

    return html`${
      this.hidePicker
        ? nothing
        : html`<ha-service-picker
            .value=${this._value?.action}
            .disabled=${this.disabled}
            @value-changed=${this._serviceChanged}
            .showServiceId=${this.showServiceId}
          ></ha-service-picker>`
    }
    ${
      this.hideDescription
        ? nothing
        : html`
            <div class="description">
              ${description ? html`<p>${description}</p>` : ""}
              ${
                documentationLink
                  ? html` <a
                      href=${documentationLink}
                      title=${
                        this._i18n?.localize(
                          "ui.components.service-control.integration_doc"
                        ) ?? ""
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ha-icon-button
                        .path=${mdiHelpCircleOutline}
                        .label=${this._i18n?.localize(
                          "ui.components.service-control.integration_doc"
                        )}
                        class="help-icon"
                      ></ha-icon-button>
                    </a>`
                  : nothing
              }
            </div>
          `
    }
    ${
      serviceData && "target" in serviceData
        ? html`<ha-selector
              class="target-selector"
              .hass=${this.hass}
              .selector=${targetSelector}
              .disabled=${this.disabled}
              @value-changed=${this._targetChanged}
              .value=${this._value?.target}
            ></ha-selector>
            ${this._renderError(this.targetError)}`
        : entityId
          ? html`<ha-entity-picker
              .disabled=${this.disabled}
              .value=${this._value?.data?.entity_id}
              .label=${
                this._i18n?.localize(
                  `component.${domain}.services.${serviceName}.fields.entity_id.description`,
                  descriptionPlaceholders
                ) || entityId.description
              }
              @value-changed=${this._entityPicked}
              allow-custom-entity
            ></ha-entity-picker>`
          : ""
    }
    ${
      shouldRenderServiceDataYaml
        ? html`<ha-yaml-editor
            .label=${this._i18n?.localize(
              "ui.components.service-control.action_data"
            )}
            .name=${"data"}
            .readOnly=${this.disabled}
            .defaultValue=${this._value?.data}
            @value-changed=${this._dataChanged}
          ></ha-yaml-editor>`
        : serviceData?.fields.map((dataField) => {
            if (!dataField.fields) {
              return hiddenFields.has(dataField.key)
                ? nothing
                : this._renderField(
                    dataField,
                    hasOptional,
                    domain,
                    serviceName,
                    targetEntities
                  );
            }

            const fields = Object.entries(dataField.fields)
              .map(([key, field]) => ({ key, ...field }))
              .filter((field) => !hiddenFields.has(field.key));

            return fields.length &&
              this._hasFilteredFields(fields, targetEntities)
              ? html`<ha-expansion-panel
                  left-chevron
                  .expanded=${
                    !dataField.collapsed ||
                    fields.some((field) => this.dataErrors?.[field.key])
                  }
                  .header=${
                    this._i18n?.localize(
                      `component.${domain}.services.${serviceName}.sections.${dataField.key}.name`,
                      descriptionPlaceholders
                    ) ||
                    dataField.name ||
                    dataField.key
                  }
                  .secondary=${this._getSectionDescription(
                    dataField,
                    domain,
                    serviceName
                  )}
                >
                  <ha-service-section-icon
                    slot="icons"
                    .service=${this._value!.action}
                    .section=${dataField.key}
                  ></ha-service-section-icon>
                  ${fields.map((field) =>
                    this._renderField(
                      field,
                      hasOptional,
                      domain,
                      serviceName,
                      targetEntities
                    )
                  )}
                </ha-expansion-panel>`
              : nothing;
          })
    }
    ${this._unshownErrors(
      serviceData,
      targetEntities,
      Boolean(shouldRenderServiceDataYaml)
    ).map((error) => this._renderError(error))}`;
  }

  private _getSectionDescription(
    dataField: ExtHassService["fields"][number],
    domain: string | undefined,
    serviceName: string | undefined
  ) {
    return this._i18n?.localize(
      `component.${domain}.services.${serviceName}.sections.${dataField.key}.description`,
      domain && serviceName
        ? this._services?.[domain]?.[serviceName]?.description_placeholders
        : undefined
    );
  }

  private _hasFilteredFields(
    dataFields: ExtHassService["fields"],
    targetEntities: string[] | null
  ) {
    return dataFields.some(
      (dataField) =>
        !dataField.filter || this._filterField(dataField.filter, targetEntities)
    );
  }

  private _renderField = (
    dataField: ExtHassService["fields"][number],
    hasOptional: boolean,
    domain: string | undefined,
    serviceName: string | undefined,
    targetEntities: string[] | null
  ) => {
    if (
      dataField.filter &&
      !this._filterField(dataField.filter, targetEntities)
    ) {
      return nothing;
    }

    const fieldDataHasTemplate =
      this._value?.data && hasTemplate(this._value.data[dataField.key]);

    const selector =
      fieldDataHasTemplate &&
      typeof this._value!.data![dataField.key] === "string"
        ? { template: null }
        : fieldDataHasTemplate &&
            typeof this._value!.data![dataField.key] === "object"
          ? { object: null }
          : (this._stickySelector[dataField.key] ??
            dataField?.selector ?? { text: null });

    if (fieldDataHasTemplate) {
      // Hold this selector type until the field is cleared
      this._stickySelector[dataField.key] = selector;
    }

    const showOptional = showOptionalToggle(dataField);
    const descriptionPlaceholders =
      domain && serviceName
        ? this._services?.[domain]?.[serviceName]?.description_placeholders
        : undefined;
    const fieldName =
      this._i18n?.localize(
        `component.${domain}.services.${serviceName}.fields.${dataField.key}.name`,
        descriptionPlaceholders
      ) ||
      dataField.name ||
      dataField.key;

    return dataField.selector
      ? html`<ha-settings-row
          .narrow=${
            (this.narrow && !isBooleanSelector(selector)) ||
            isFullWidthSelector(selector)
          }
        >
          ${
            !showOptional
              ? hasOptional
                ? html`<div slot="prefix" class="checkbox-spacer"></div>`
                : ""
              : html`<ha-checkbox
                  .key=${dataField.key}
                  .accessibleLabel=${fieldName}
                  .checked=${
                    this._checkedKeys.has(dataField.key) ||
                    (!!this._value?.data &&
                      this._value.data[dataField.key] !== undefined)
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
            >${fieldName}</span
          >
          <span
            slot="description"
            class=${showOptional ? "clickable" : ""}
            @click=${showOptional ? this._toggleCheckbox : undefined}
            ><ha-markdown
              breaks
              allow-svg
              .content=${
                this._i18n?.localize(
                  `component.${domain}.services.${serviceName}.fields.${dataField.key}.description`,
                  descriptionPlaceholders
                ) || dataField?.description
              }
            ></ha-markdown>
          </span>
          <div class="field">
            <ha-selector
              .context=${this._selectorContext(targetEntities)}
              .disabled=${
                this.disabled ||
                (showOptional &&
                  !this._checkedKeys.has(dataField.key) &&
                  (!this._value?.data ||
                    this._value.data[dataField.key] === undefined))
              }
              .hass=${this.hass}
              .selector=${selector}
              .key=${dataField.key}
              @value-changed=${this._serviceDataChanged}
              .value=${
                this._value?.data ? this._value.data[dataField.key] : undefined
              }
              .placeholder=${dataField.default}
              .localizeValue=${this._localizeValueCallback}
              .required=${dataField.required}
            ></ha-selector>
            ${this._renderError(this.dataErrors?.[dataField.key])}
          </div>
        </ha-settings-row>`
      : "";
  };

  // Errors without a field to show them on, e.g. of a field no target
  // supports or of a target the action doesn't have a picker for
  private _unshownErrors(
    serviceData: ExtHassService | undefined,
    targetEntities: string[] | null,
    dataYaml: boolean
  ): string[] {
    const targetShown = Boolean(serviceData && "target" in serviceData);
    const hiddenFields = this._hiddenFields(serviceData, this._value?.data);
    const shownFields = new Set(
      dataYaml
        ? []
        : (serviceData?.flatFields ?? [])
            .filter(
              (field) =>
                field.selector &&
                !hiddenFields.has(field.key) &&
                (!field.filter ||
                  this._filterField(field.filter, targetEntities))
            )
            .map((field) => field.key)
    );
    return [
      ...(this.targetError && !targetShown ? [this.targetError] : []),
      ...(this.dataError ? [this.dataError] : []),
      ...Object.entries(this.dataErrors ?? {})
        .filter(([key]) => !shownFields.has(key))
        .map(([key, error]) => `${key}: ${error}`),
    ];
  }

  private _renderError(error: string | undefined) {
    return error
      ? html`<ha-input-helper-text class="error"
          >${error}</ha-input-helper-text
        >`
      : nothing;
  }

  private _selectorContext = memoizeOne((targetEntities: string[] | null) => ({
    filter_entity: targetEntities || undefined,
  }));

  private _localizeValueCallback = (
    key: string,
    values?: Record<string, string>
  ) => {
    if (!this._value?.action) {
      return "";
    }
    return (
      this._i18n?.localize(
        `component.${computeDomain(this._value.action)}.selector.${key}`,
        values
      ) ?? ""
    );
  };

  private _toggleCheckbox(ev: HASSDomCurrentTargetEvent<HTMLElement>) {
    const checkbox = (
      ev.currentTarget as HTMLElement
    )?.parentElement?.querySelector("ha-checkbox");
    checkbox?.click();
  }

  private _checkboxChanged(
    ev: HASSDomCurrentTargetEvent<HaCheckbox & { key: string }>
  ) {
    const checked = ev.currentTarget.checked;
    const key = ev.currentTarget.key;
    let data;

    if (checked) {
      this._checkedKeys.add(key);
      const serviceData = this._getServiceInfo(
        this._value?.action,
        this._services
      );
      const field = serviceData?.flatFields.find(
        (_field) => _field.key === key
      );

      let defaultValue = field?.default;

      if (defaultValue == null && field?.selector) {
        const entityIds = this._targetEntitiesForService(serviceData);
        defaultValue = getSelectorFallbackValue(
          field.selector,
          entityIds
            ? Object.fromEntries(
                entityIds.map((entityId) => [
                  entityId,
                  this._states?.[entityId],
                ])
              )
            : undefined
        );
      }

      if (defaultValue != null) {
        data = {
          ...this._value?.data,
          [key]: defaultValue,
        };
      }
    } else {
      this._checkedKeys.delete(key);
      data = { ...this._value?.data };
      delete data[key];
      delete this._stickySelector[key];
    }
    if (data) {
      fireEvent(this, "value-changed", {
        value: {
          ...this._value,
          data: this._applyFieldVisibility(data),
        },
      });
    }
    this.requestUpdate("_checkedKeys");
  }

  private _serviceChanged(ev: ValueChangedEvent<string>) {
    ev.stopPropagation();
    if (ev.detail.value === this._value?.action) {
      return;
    }

    const newService = ev.detail.value || "";
    let target: HassServiceTargetWithExclude | undefined;

    if (newService) {
      const serviceData = this._getServiceInfo(newService, this._services);
      const currentTarget = this._value?.target;
      if (currentTarget && serviceData?.target) {
        const data = this._value!.data;
        target = filterTargetForSelector(
          {
            entity_id: currentTarget.entity_id || data?.entity_id,
            device_id: currentTarget.device_id || data?.device_id,
            area_id: currentTarget.area_id || data?.area_id,
            floor_id: currentTarget.floor_id || data?.floor_id,
            label_id: currentTarget.label_id || data?.label_id,
            exclude: currentTarget.exclude,
          },
          { target: { ...serviceData.target } },
          this._states!,
          this._registries!.entities,
          this._registries!.devices,
          this._registries!.areas
        );
      }
    }

    const value = {
      action: newService,
      target,
    };

    fireEvent(this, "value-changed", {
      value,
    });
  }

  private _entityPicked(ev: HASSDomEvent<{ value: string | undefined }>) {
    ev.stopPropagation();
    const newValue = ev.detail.value;
    if (this._value?.data?.entity_id === newValue) {
      return;
    }
    let value;
    if (!newValue && this._value?.data) {
      value = { ...this._value };
      delete value.data.entity_id;
    } else {
      value = {
        ...this._value,
        data: { ...this._value?.data, entity_id: ev.detail.value },
      };
    }
    fireEvent(this, "value-changed", {
      value,
    });
  }

  private _targetChanged(
    ev: HASSDomEvent<{
      value: HassServiceTargetWithExclude | undefined;
      isValid?: boolean;
    }>
  ) {
    ev.stopPropagation();
    if (ev.detail.isValid === false) {
      // Don't clear an object selector that returns invalid YAML
      return;
    }
    const newValue = ev.detail.value;
    if (this._value?.target === newValue) {
      return;
    }
    let value;
    if (!newValue) {
      value = { ...this._value };
      delete value.target;
    } else {
      value = { ...this._value, target: ev.detail.value };
    }
    fireEvent(this, "value-changed", {
      value,
    });
  }

  private _serviceDataChanged(
    ev: HASSDomEvent<{ value: unknown; isValid?: boolean }> &
      HASSDomCurrentTargetEvent<HaSelector & { key: string }>
  ) {
    ev.stopPropagation();
    if (ev.detail.isValid === false) {
      // Don't clear an object selector that returns invalid YAML
      return;
    }
    const key = ev.currentTarget.key;
    const value = ev.detail.value;
    if (
      this._value?.data?.[key] === value ||
      ((!this._value?.data || !(key in this._value.data)) &&
        (value === "" || value === undefined))
    ) {
      return;
    }

    const data = { ...this._value?.data, [key]: value };

    if (
      value === "" ||
      value === undefined ||
      (value !== null &&
        typeof value === "object" &&
        !Object.keys(value).length)
    ) {
      delete data[key];
      delete this._stickySelector[key];
    }

    fireEvent(this, "value-changed", {
      value: {
        ...this._value,
        data: this._applyFieldVisibility(data),
      },
    });
  }

  private _dataChanged(
    ev: HASSDomEvent<{
      value: NonNullable<HaServiceControl["value"]>["data"];
      isValid?: boolean;
    }>
  ) {
    ev.stopPropagation();
    if (!ev.detail.isValid) {
      return;
    }
    fireEvent(this, "value-changed", {
      value: {
        ...this._value,
        data: ev.detail.value,
      },
    });
  }

  private async _fetchManifest(integration: string) {
    this._manifest = undefined;
    try {
      this._manifest = await fetchIntegrationManifest(this._api, integration);
    } catch (_err: any) {
      // Ignore if loading manifest fails. Probably bad JSON in manifest
    }
  }

  static styles = css`
    ha-settings-row {
      padding: var(--service-control-padding, 0 var(--ha-space-4));
    }
    /* Every field has this wrapper, so the selector isn't rebuilt when its
       error comes or goes */
    .field {
      display: flex;
      flex-direction: column;
    }
    ha-input-helper-text.error {
      color: var(--ha-color-on-danger-quiet);
      padding-top: var(--ha-space-1);
      padding-bottom: var(--ha-space-2);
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
      margin: var(--service-control-padding, 0 var(--ha-space-4));
    }
    ha-selector.target-selector {
      display: block;
      padding: var(--ha-space-2) var(--ha-space-4);
      border-top: var(
        --service-control-items-border-top,
        1px solid var(--divider-color)
      );
    }
    ha-yaml-editor {
      padding: var(--ha-space-4) 0;
    }
    p {
      margin: var(--service-control-padding, 0 var(--ha-space-4));
      padding: var(--ha-space-4) 0;
    }
    :host([hide-picker]) p {
      padding-top: 0;
    }
    .checkbox-spacer {
      width: var(--ha-space-8);
    }
    .clickable {
      cursor: pointer;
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
    ha-expansion-panel {
      --ha-card-border-radius: var(--ha-border-radius-square);
      --expansion-panel-summary-padding: 0 var(--ha-space-4);
      --expansion-panel-content-padding: 0;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-service-control": HaServiceControl;
  }
}
