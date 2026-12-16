import type { ContextType } from "@lit/context";
import {
  mdiCheck,
  mdiPlus,
  mdiSwapHorizontal,
  mdiTextureBox,
  mdiUnfoldMoreHorizontal,
} from "@mdi/js";
import Fuse from "fuse.js";
import { css, html, LitElement, nothing, type PropertyValues } from "lit";
import {
  customElement,
  eventOptions,
  property,
  query,
  state,
} from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { tinykeys } from "tinykeys";
import { findSectionTitle } from "../../../../components/list/find-section-title";
import { consume } from "../../../../common/decorators/consume";
import { transform } from "../../../../common/decorators/transform";
import {
  fireEvent,
  type HASSDomEvent,
} from "../../../../common/dom/fire_event";
import { ignoreRepeatedActivation } from "../../../../common/keyboard/ignore-repeated-activation";
import {
  sortRelatedFirst,
  type RelatedIdSets,
} from "../../../../common/search/related-context";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../../../common/translations/localize";
import { computeRTL } from "../../../../common/util/compute_rtl";
import "../../../../components/chips/ha-chip-set";
import "../../../../components/chips/ha-filter-chip";
import "../../../../components/entity/state-badge";
import "../../../../components/ha-combo-box-item";
import "../../../../components/ha-domain-icon";
import "../../../../components/ha-floor-icon";
import "../../../../components/ha-icon-next";
import type { PickerComboBoxItem } from "../../../../components/ha-picker-combo-box";
import "../../../../components/ha-section-title";
import "../../../../components/ha-tree-indicator";
import "../../../../components/item/ha-list-item-button";
import "../../../../components/list/ha-list-virtualized";
import type {
  HaListVirtualized,
  HaListVirtualizedItem,
} from "../../../../components/list/ha-list-virtualized";
import type { HaListVisibilityChangedDetail } from "../../../../components/list/types";
import {
  areaFloorComboBoxKeys,
  getAreasAndFloors,
  type AreaFloorValue,
  type FloorComboBoxItem,
} from "../../../../data/area_floor_picker";
import type { ConfigEntry } from "../../../../data/config_entries";
import {
  configContext,
  configEntriesContext,
  internationalizationContext,
  labelsContext,
  registriesContext,
  relatedContext,
  statesContext,
} from "../../../../data/context";
import {
  deviceComboBoxKeys,
  getDevices,
  type DevicePickerItem,
} from "../../../../data/device/device_picker";
import {
  entityComboBoxKeys,
  getEntities,
  type EntityComboBoxItem,
} from "../../../../data/entity/entity_picker";
import {
  getLabels,
  labelComboBoxKeys,
} from "../../../../data/label/label_picker";
import type { LabelRegistryEntry } from "../../../../data/label/label_registry";
import {
  getTargetComboBoxItemType,
  TARGET_SEPARATOR,
} from "../../../../data/target";
import {
  multiTermSearch,
  multiTermSortedSearch,
  type FuseWeightedKey,
} from "../../../../resources/fuseMultiTerm";
import { loadVirtualizer } from "../../../../resources/virtualizer";
import type { HomeAssistant } from "../../../../types";
import { BUILDING_BLOCKS } from "./constants";
import { convertToItem } from "./element-items";
import type {
  AddAutomationElementListItem,
  AddElementType,
  AutomationItemComboBoxItem,
} from "./types";

const TARGET_SEARCH_SECTIONS = [
  "separator",
  "entity",
  "device",
  "area",
  "separator",
  "label",
] as const;

export const ITEM_SEARCH_KEYS: FuseWeightedKey[] = [
  {
    name: "primary",
    weight: 10,
  },
  {
    name: "secondary",
    weight: 3,
  },
];

const MAX_SEARCH_ITEMS_PER_SECTION = 5;

const NO_CONFIG_ENTRIES: Record<string, ConfigEntry> = {};

type SearchSection = "item" | "block" | "entity" | "device" | "area" | "label";

interface SearchMoreComboBoxItem extends PickerComboBoxItem {
  type: "more";
  section: "entity" | "device" | "item";
  label: string;
}

type SearchResultItem =
  | PickerComboBoxItem
  | (FloorComboBoxItem & { last?: boolean | undefined })
  | EntityComboBoxItem
  | DevicePickerItem
  | AutomationItemComboBoxItem
  | SearchMoreComboBoxItem;

interface SearchResultRow extends HaListVirtualizedItem {
  value: SearchResultItem | string;
}

@customElement("ha-automation-add-search")
export class HaAutomationAddSearch extends LitElement {
  @property() public filter!: string;

  @property({ attribute: false }) public items!: AddAutomationElementListItem[];

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public replacingItemKey?: string;

  @property({ attribute: "add-element-type" })
  public addElementType!: AddElementType;

  @property({ type: Boolean, attribute: "hide-blocks" }) public hideBlocks =
    false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  // The search results are built when the search changes, registry and state
  // changes don't rebuild them
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<ContextType<typeof configContext>, boolean | undefined>({
    transformer: ({ userData }) => userData?.showEntityIdPicker,
  })
  private _showEntityId?: boolean;

  @state()
  @consume({ context: configEntriesContext, subscribe: true })
  @transform<ConfigEntry[], Record<string, ConfigEntry>>({
    transformer: function (value) {
      return value
        ? Object.fromEntries(value.map((entry) => [entry.entry_id, entry]))
        : undefined;
    },
  })
  private _configEntryLookup?: Record<string, ConfigEntry>;

  @state()
  @consume({ context: relatedContext, subscribe: true })
  private _relatedIdSets?: RelatedIdSets;

  @state() private _searchSectionTitle?: string;

  @state() private _selectedSearchSection?: SearchSection;

  @state()
  @consume({ context: labelsContext, subscribe: true })
  private _labelRegistry!: LabelRegistryEntry[];

  @query("ha-list-virtualized") private _list?: HaListVirtualized;

  private _getDevicesMemoized = memoizeOne(
    (
      states: HomeAssistant["states"],
      registries: ContextType<typeof registriesContext>,
      i18n: ContextType<typeof internationalizationContext>,
      configEntryLookup: Record<string, ConfigEntry>,
      idPrefix: string
    ) =>
      getDevices({
        states,
        areas: registries.areas,
        devices: registries.devices,
        entities: registries.entities,
        localize: i18n.localize,
        language: i18n.locale.language,
        translationMetadata: i18n.translationMetadata,
        configEntryLookup,
        idPrefix,
      })
  );

  private _getLabelsMemoized = memoizeOne(getLabels);

  private _getEntitiesMemoized = memoizeOne(
    (
      states: HomeAssistant["states"],
      registries: ContextType<typeof registriesContext>,
      i18n: ContextType<typeof internationalizationContext>,
      idPrefix: string
    ) =>
      getEntities({
        states,
        entities: registries.entities,
        devices: registries.devices,
        areas: registries.areas,
        floors: registries.floors,
        localize: i18n.localize,
        language: i18n.language,
        translationMetadata: i18n.translationMetadata,
        idPrefix,
      })
  );

  private _getAreasAndFloorsMemoized = memoizeOne(getAreasAndFloors);

  private _formatAreaFloorId = (value: AreaFloorValue): string =>
    [value.type, value.id].join(TARGET_SEPARATOR);

  private _removeKeyboardShortcuts?: () => void;

  protected willUpdate(changedProps: PropertyValues<this>) {
    if (!this.hasUpdated) {
      loadVirtualizer();
    }

    if (!this.hasUpdated || changedProps.has("filter")) {
      if (this._removeKeyboardShortcuts) {
        if (!this.filter) {
          this._removeKeyboardShortcuts();
          this._removeKeyboardShortcuts = undefined;
        }
        return;
      }

      this._removeKeyboardShortcuts = tinykeys(
        window,
        {
          ArrowUp: this._selectPreviousSearchItem,
          ArrowDown: this._selectNextSearchItem,
          Home: this._selectFirstSearchItem,
          End: this._selectLastSearchItem,
          PageUp: this._selectPreviousPageSearchItem,
          PageDown: this._selectNextPageSearchItem,
          Enter: this._pickSelectedSearchItem,
        },
        // Held arrow keys keep moving, like in lists.
        { ignore: ignoreRepeatedActivation }
      );
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._removeKeyboardShortcuts?.();
  }

  protected render() {
    const items = this._currentItems;

    let emptySearchTranslation: string | undefined;

    if (!items.length) {
      emptySearchTranslation = !this._selectedSearchSection
        ? `ui.panel.config.automation.editor.${this.addElementType}s.empty_search.global`
        : this._selectedSearchSection === "item"
          ? `ui.panel.config.automation.editor.${this.addElementType}s.empty_search.item`
          : `ui.panel.config.automation.editor.empty_section_search.${this._selectedSearchSection}`;
    }

    return html`
      ${this._renderSections()}
      ${
        emptySearchTranslation
          ? html`<div class="empty-search">
              ${this._i18n.localize(emptySearchTranslation as LocalizeKeys, {
                term: html`<b>‘${this.filter}’</b>`,
              })}
            </div>`
          : html`
              <div class="search-results">
                <div class="section-title-wrapper">
                  ${
                    !this._selectedSearchSection && this._searchSectionTitle
                      ? html`<ha-section-title>
                          ${this._searchSectionTitle}
                        </ha-section-title>`
                      : nothing
                  }
                </div>
                <ha-list-virtualized
                  virtual-focus
                  tabindex="0"
                  .rows=${this._getRows(items, this.replacingItemKey)}
                  .rowRenderer=${this._getRowRenderer(
                    this._showEntityId,
                    this.narrow
                  )}
                  @focus=${this._focusSearchList}
                  @ha-list-visibility-changed=${this._visibilityChanged}
                >
                </ha-list-virtualized>
              </div>
            `
      }
    `;
  }

  private _renderSections() {
    const searchSections: ("separator" | SearchSection)[] = ["item"];

    if (this.addElementType !== "trigger" && !this.hideBlocks) {
      searchSections.push("block");
    }

    searchSections.push(...TARGET_SEARCH_SECTIONS);
    return html`
      <ha-chip-set class="sections">
        ${searchSections.map((section) =>
          section === "separator"
            ? html`<div class="separator"></div>`
            : html`<ha-filter-chip
                @click=${this._toggleSection}
                .section-id=${section}
                .selected=${this._selectedSearchSection === section}
                .label=${this._getSearchSectionLabel(section)}
              >
              </ha-filter-chip>`
        )}
      </ha-chip-set>
    `;
  }

  private _getRows = memoizeOne(
    (
      items: (SearchResultItem | string)[],
      _replacingItemKey?: string
    ): SearchResultRow[] =>
      items.map((item) =>
        typeof item === "string"
          ? { id: `___title___${item}`, value: item }
          : {
              id: item.id,
              interactive: true,
              disabled: this._isCurrent(item),
              value: item,
            }
      )
  );

  private _isCurrent(item: SearchResultItem) {
    return (
      ["trigger", "condition", "action", "block"].includes(
        (item as AutomationItemComboBoxItem).type
      ) && item.id === this.replacingItemKey
    );
  }

  private _getRowRenderer = memoizeOne(
    (_showEntityId?: boolean, _narrow?: boolean) =>
      (row: HaListVirtualizedItem) =>
        this._renderSearchResultRow((row as SearchResultRow).value)
  );

  private _renderSearchResultRow(item: SearchResultItem | string) {
    if (typeof item === "string") {
      return html`<ha-section-title>${item}</ha-section-title>`;
    }

    if ("type" in item && item.type === "more") {
      return html`<ha-list-item-button
        .section-id=${item.section}
        @click=${this._toggleSection}
      >
        <ha-combo-box-item slot="content">
          <ha-svg-icon
            slot="start"
            .path=${mdiUnfoldMoreHorizontal}
          ></ha-svg-icon>
          <span slot="headline"></span>
          <span slot="supporting-text">${item.label}</span>
        </ha-combo-box-item>
      </ha-list-item-button>`;
    }

    const type = ["trigger", "condition", "action", "block"].includes(
      (item as AutomationItemComboBoxItem).type
    )
      ? "item"
      : getTargetComboBoxItemType(item);
    let hasFloor = false;
    let rtl = false;
    let showEntityId = false;

    if (type === "area" || type === "floor") {
      rtl = computeRTL(
        this._i18n.language,
        this._i18n.translationMetadata.translations
      );
      hasFloor =
        type === "area" && !!(item as FloorComboBoxItem).area?.floor_id;
    }

    if (type === "entity") {
      showEntityId = !!this._showEntityId;
    }

    const current = this._isCurrent(item);

    return html`<ha-list-item-button
      .value=${item}
      style=${
        current
          ? "--disabled-text-color: var(--primary-text-color); background-color: var(--ha-color-fill-primary-quiet-resting);"
          : ""
      }
      .disabled=${current}
      aria-current=${current ? "true" : nothing}
      @click=${this._selectSearchResult}
    >
      <ha-combo-box-item
        slot="content"
        style=${
          (item as FloorComboBoxItem).type === "area" && hasFloor
            ? "--ha-combo-box-item-padding-inline-start: var(--ha-space-12);"
            : ""
        }
      >
        ${
          (item as FloorComboBoxItem).type === "area" && hasFloor
            ? html`
                <ha-tree-indicator
                  style=${styleMap({
                    width: "var(--ha-space-12)",
                    position: "absolute",
                    top: "0",
                    height: "100%",
                    left: rtl ? undefined : "var(--ha-space-1)",
                    right: rtl ? "var(--ha-space-1)" : undefined,
                    transform: rtl ? "scaleX(-1)" : "",
                  })}
                  .end=${
                    (item as FloorComboBoxItem & { last?: boolean | undefined })
                      .last
                  }
                  slot="start"
                ></ha-tree-indicator>
              `
            : nothing
        }
        ${
          (item as AutomationItemComboBoxItem).renderedIcon
            ? html`<div slot="start">
                ${(item as AutomationItemComboBoxItem).renderedIcon}
              </div>`
            : item.icon
              ? html`<ha-icon slot="start" .icon=${item.icon}></ha-icon>`
              : item.icon_path || type === "area"
                ? html`<ha-svg-icon
                    slot="start"
                    .path=${item.icon_path || mdiTextureBox}
                  ></ha-svg-icon>`
                : type === "entity" && (item as EntityComboBoxItem).stateObj
                  ? html`
                      <state-badge
                        slot="start"
                        .stateObj=${(item as EntityComboBoxItem).stateObj}
                      ></state-badge>
                    `
                  : type === "device" && (item as DevicePickerItem).domain
                    ? html`
                        <ha-domain-icon
                          slot="start"
                          .domain=${(item as DevicePickerItem).domain!}
                          brand-fallback
                        ></ha-domain-icon>
                      `
                    : type === "floor"
                      ? html`<ha-floor-icon
                          slot="start"
                          .floor=${(item as FloorComboBoxItem).floor!}
                        ></ha-floor-icon>`
                      : nothing
        }
        <span slot="headline">${item.primary}</span>
        ${
          item.secondary
            ? html`<span slot="supporting-text">${item.secondary}</span>`
            : nothing
        }
        ${
          (item as EntityComboBoxItem).stateObj && showEntityId
            ? html`
                <span slot="supporting-text" class="code">
                  ${(item as EntityComboBoxItem).stateObj?.entity_id}
                </span>
              `
            : nothing
        }
        ${
          (item as EntityComboBoxItem).domain_name &&
          (type !== "entity" || !showEntityId)
            ? html`
                <div slot="trailing-supporting-text" class="domain">
                  ${(item as EntityComboBoxItem).domain_name}
                </div>
              `
            : nothing
        }
        ${
          type === "item"
            ? html`<ha-svg-icon
                slot="end"
                style="color: var(--primary-color);"
                .path=${current ? mdiCheck : this.replacingItemKey ? mdiSwapHorizontal : mdiPlus}
              ></ha-svg-icon>`
            : this.narrow
              ? html`<ha-icon-next slot="end"></ha-icon-next>`
              : nothing
        }
      </ha-combo-box-item>
    </ha-list-item-button>`;
  }

  private get _currentItems(): (SearchResultItem | string)[] {
    return this._getFilteredItems(
      this.addElementType,
      this._i18n.localize,
      this.filter,
      this._configEntryLookup ?? NO_CONFIG_ENTRIES,
      this.items,
      this.hideBlocks,
      this._selectedSearchSection,
      this._relatedIdSets
    );
  }

  @eventOptions({ passive: true })
  private _visibilityChanged(ev: HASSDomEvent<HaListVisibilityChangedDetail>) {
    this._searchSectionTitle = !this._selectedSearchSection
      ? findSectionTitle(this._currentItems, ev.detail.first)
      : undefined;
  }

  private _createFuseIndex = (
    states: PickerComboBoxItem[],
    keys: FuseWeightedKey[]
  ) => Fuse.createIndex(keys, states);

  private _fuseIndexes = {
    area: memoizeOne((states: PickerComboBoxItem[]) =>
      this._createFuseIndex(states, areaFloorComboBoxKeys)
    ),
    entity: memoizeOne((states: PickerComboBoxItem[]) =>
      this._createFuseIndex(states, entityComboBoxKeys)
    ),
    device: memoizeOne((states: PickerComboBoxItem[]) =>
      this._createFuseIndex(states, deviceComboBoxKeys)
    ),
    label: memoizeOne((states: PickerComboBoxItem[]) =>
      this._createFuseIndex(states, labelComboBoxKeys)
    ),
    item: memoizeOne((states: PickerComboBoxItem[]) =>
      this._createFuseIndex(states, ITEM_SEARCH_KEYS)
    ),
    block: memoizeOne((states: PickerComboBoxItem[]) =>
      this._createFuseIndex(states, ITEM_SEARCH_KEYS)
    ),
  };

  private _getFilteredItems = memoizeOne(
    (
      type: AddElementType,
      localize: LocalizeFunc,
      searchTerm: string,
      configEntryLookup: Record<string, ConfigEntry>,
      automationItems: AddAutomationElementListItem[],
      hideBlocks: boolean,
      selectedSection?: SearchSection,
      relatedIdSets?: RelatedIdSets
    ) => {
      type ResultItem =
        | string
        | FloorComboBoxItem
        | EntityComboBoxItem
        | PickerComboBoxItem
        | SearchMoreComboBoxItem;
      const resultSections: {
        title: string;
        type: string;
        items: ResultItem[];
      }[] = [];
      if (!selectedSection || selectedSection === "item") {
        let items = this._convertItemsToComboBoxItems(automationItems, type);
        if (searchTerm) {
          items = this._filterGroup(
            "item",
            items,
            searchTerm,
            ITEM_SEARCH_KEYS
          ) as AutomationItemComboBoxItem[];
        }
        if (items.length) {
          resultSections.push({
            title: localize(`ui.panel.config.automation.editor.${type}s.name`),
            type: "item",
            items: items,
          });
        }
      }

      if (
        type !== "trigger" &&
        !hideBlocks &&
        (!selectedSection || selectedSection === "block")
      ) {
        let blocks = this._convertItemsToComboBoxItems(
          Object.keys(BUILDING_BLOCKS[type]).map((key) =>
            convertToItem(key, {}, type, localize)
          ),
          "block"
        );

        if (searchTerm) {
          blocks = this._filterGroup(
            "block",
            blocks,
            searchTerm,
            ITEM_SEARCH_KEYS
          ) as AutomationItemComboBoxItem[];
        }

        if (blocks.length) {
          resultSections.push({
            title: localize("ui.panel.config.automation.editor.blocks"),
            type: "block",
            items: blocks,
          });
        }
      }

      if (!selectedSection || selectedSection === "entity") {
        let entityItems = this._getEntitiesMemoized(
          this._states,
          this._registries,
          this._i18n,
          `entity${TARGET_SEPARATOR}`
        );

        if (relatedIdSets?.entities.size) {
          entityItems = entityItems.map((item) => ({
            ...item,
            isRelated: relatedIdSets.entities.has(
              (item as EntityComboBoxItem).stateObj?.entity_id || ""
            ),
          })) as EntityComboBoxItem[];
        }

        if (searchTerm) {
          entityItems = sortRelatedFirst(
            this._filterGroup(
              "entity",
              entityItems,
              searchTerm,
              entityComboBoxKeys
            )
          ) as EntityComboBoxItem[];
        } else if (relatedIdSets?.entities.size) {
          entityItems = sortRelatedFirst(entityItems) as EntityComboBoxItem[];
        }

        if (entityItems.length) {
          resultSections.push({
            title: localize("ui.components.target-picker.type.entities"),
            type: "entity",
            items: entityItems,
          });
        }
      }

      if (!selectedSection || selectedSection === "device") {
        let deviceItems = this._getDevicesMemoized(
          this._states,
          this._registries,
          this._i18n,
          configEntryLookup,
          `device${TARGET_SEPARATOR}`
        );

        if (relatedIdSets?.devices.size) {
          deviceItems = deviceItems.map((item) => ({
            ...item,
            isRelated: relatedIdSets.devices.has(
              item.id.split(TARGET_SEPARATOR)[1] || ""
            ),
          }));
        }

        if (searchTerm) {
          deviceItems = sortRelatedFirst(
            this._filterGroup(
              "device",
              deviceItems,
              searchTerm,
              deviceComboBoxKeys
            )
          );
        } else if (relatedIdSets?.devices.size) {
          deviceItems = sortRelatedFirst(deviceItems);
        }

        if (deviceItems.length) {
          resultSections.push({
            title: localize("ui.components.target-picker.type.devices"),
            type: "device",
            items: deviceItems,
          });
        }
      }

      if (!selectedSection || selectedSection === "area") {
        let areasAndFloors = this._getAreasAndFloorsMemoized(
          this._states,
          this._registries.floors,
          this._registries.areas,
          this._registries.devices,
          this._registries.entities,
          this._formatAreaFloorId,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined
        );

        if (relatedIdSets?.areas.size) {
          areasAndFloors = areasAndFloors.map((item) => ({
            ...item,
            isRelated:
              item.type === "area"
                ? relatedIdSets.areas.has(
                    item.id.split(TARGET_SEPARATOR)[1] || ""
                  )
                : false,
          })) as FloorComboBoxItem[];
        }

        if (searchTerm) {
          areasAndFloors = sortRelatedFirst(
            this._filterGroup(
              "area",
              areasAndFloors,
              searchTerm,
              areaFloorComboBoxKeys,
              false
            )
          ) as FloorComboBoxItem[];
        } else if (relatedIdSets?.areas.size) {
          areasAndFloors = sortRelatedFirst(
            areasAndFloors
          ) as FloorComboBoxItem[];
        }

        if (areasAndFloors.length) {
          const areaItems = areasAndFloors.map((item, index) => {
            const nextItem = areasAndFloors[index + 1];
            if (
              !nextItem ||
              (item.type === "area" && nextItem.type === "floor")
            ) {
              return {
                ...item,
                last: true,
              };
            }
            return item;
          });

          resultSections.push({
            title: localize("ui.components.target-picker.type.areas"),
            type: "area",
            items: areaItems,
          });
        }
      }

      if (!selectedSection || selectedSection === "label") {
        let labels = this._getLabelsMemoized(
          this._states,
          this._registries.areas,
          this._registries.devices,
          this._registries.entities,
          this._labelRegistry,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          `label${TARGET_SEPARATOR}`
        );

        if (searchTerm) {
          labels = this._filterGroup(
            "label",
            labels,
            searchTerm,
            labelComboBoxKeys
          );
        }

        if (labels.length) {
          resultSections.push({
            title: localize("ui.components.target-picker.type.labels"),
            type: "label",
            items: labels,
          });
        }
      }

      const resultItems: ResultItem[] = [];
      resultSections.forEach((section, index) => {
        if (selectedSection) {
          resultItems.push(...section.items);
          return;
        }
        resultItems.push(section.title);
        if (
          index !== resultSections.length - 1 &&
          (section.type === "item" ||
            section.type === "entity" ||
            section.type === "device") &&
          section.items.length > MAX_SEARCH_ITEMS_PER_SECTION + 1
        ) {
          resultItems.push(
            ...section.items.slice(0, MAX_SEARCH_ITEMS_PER_SECTION)
          );
          const typeKey = section.type === "item" ? type : section.type;
          resultItems.push({
            primary: "",
            id: `search-more-${section.type}`,
            type: "more",
            section: section.type,
            label: localize(
              `ui.panel.config.automation.editor.show_more_search.${typeKey}`,
              { count: section.items.length - MAX_SEARCH_ITEMS_PER_SECTION }
            ),
          });
        } else {
          resultItems.push(...section.items);
        }
      });

      return resultItems;
    }
  );

  private _filterGroup(
    type: SearchSection,
    items: (
      | FloorComboBoxItem
      | PickerComboBoxItem
      | EntityComboBoxItem
      | AutomationItemComboBoxItem
    )[],
    searchTerm: string,
    searchKeys: FuseWeightedKey[],
    sort = true
  ) {
    const fuseIndex = this._fuseIndexes[type](items);

    if (sort) {
      return multiTermSortedSearch<PickerComboBoxItem>(
        items,
        searchTerm,
        (item) => item.id,
        fuseIndex
      );
    }

    return multiTermSearch<PickerComboBoxItem>(
      items,
      searchTerm,
      searchKeys,
      fuseIndex,
      { ignoreLocation: true }
    );
  }

  private _toggleSection = (ev: Event) => {
    ev.stopPropagation();
    // this._resetSelectedItem();
    this._searchSectionTitle = undefined;
    const section = (ev.currentTarget as HTMLElement)["section-id"] as string;
    if (!section) {
      return;
    }
    this._toggleSectionType(section);
  };

  private _toggleSectionType(type: string) {
    if (this._selectedSearchSection === type) {
      this._selectedSearchSection = undefined;
    } else {
      this._selectedSearchSection = type as SearchSection;
    }

    // Reset scroll position when filter changes
    this._list?.scrollToIndex(0);
  }

  private _getSearchSectionLabel(section: SearchSection) {
    if (section === "block") {
      return this._i18n.localize("ui.panel.config.automation.editor.blocks");
    }

    if (
      section === "item" ||
      ["trigger", "condition", "action"].includes(section)
    ) {
      return this._i18n.localize(
        `ui.panel.config.automation.editor.${this.addElementType}s.name`
      );
    }

    return this._i18n.localize(
      `ui.components.target-picker.type.${section === "entity" ? "entities" : `${section as "area" | "device" | "floor"}s`}` as LocalizeKeys
    );
  }

  private _convertItemsToComboBoxItems = (
    items: AddAutomationElementListItem[],
    type: "trigger" | "condition" | "action" | "block"
  ): AutomationItemComboBoxItem[] =>
    items.map(({ key, name, description, iconPath, icon }) => ({
      id: key,
      primary: name,
      secondary: description,
      icon_path: iconPath,
      renderedIcon: icon,
      type,
      search_labels: {
        key,
        name,
        description,
      },
    }));

  private _focusSearchList = () => {
    if (this._list?.getActiveItemIndex() === -1) {
      this._list.moveActiveItem("next");
    }
  };

  private _selectSearchResult = (ev: Event) => {
    ev.stopPropagation();
    const value = (ev.currentTarget as any).value as
      | PickerComboBoxItem
      | FloorComboBoxItem
      | EntityComboBoxItem
      | DevicePickerItem
      | AutomationItemComboBoxItem;

    if (!value) {
      return;
    }

    this._selectSearchItem(value);
  };

  private _selectNextSearchItem = (ev?: KeyboardEvent) => {
    ev?.stopPropagation();
    ev?.preventDefault();
    this._list?.moveActiveItem("next");
  };

  private _selectPreviousSearchItem = (ev: KeyboardEvent) => {
    ev.stopPropagation();
    ev.preventDefault();
    this._list?.moveActiveItem("previous");
  };

  private _selectNextPageSearchItem = (ev: KeyboardEvent) => {
    ev.stopPropagation();
    ev.preventDefault();
    this._list?.moveActiveItem("next-page");
  };

  private _selectPreviousPageSearchItem = (ev: KeyboardEvent) => {
    ev.stopPropagation();
    ev.preventDefault();
    this._list?.moveActiveItem("previous-page");
  };

  private _selectFirstSearchItem = (ev: KeyboardEvent) => {
    ev.stopPropagation();
    this._list?.moveActiveItem("first");
  };

  private _selectLastSearchItem = (ev: KeyboardEvent) => {
    ev.stopPropagation();
    this._list?.moveActiveItem("last");
  };

  private _pickSelectedSearchItem = (ev: KeyboardEvent) => {
    ev.stopPropagation();

    const items = this._currentItems;
    const filteredItems = items.filter((item) => typeof item !== "string");

    if (filteredItems.length === 1) {
      this._selectSearchItem(filteredItems[0] as PickerComboBoxItem);
      return;
    }

    const index = this._list?.getActiveItemIndex() ?? -1;
    if (index === -1) {
      return;
    }

    // if filter button is focused
    ev.preventDefault();

    const item = items[index];
    if (item && typeof item !== "string") {
      if ("type" in item && item.type === "more") {
        this._toggleSectionType((item as SearchMoreComboBoxItem).section);
      } else {
        this._selectSearchItem(item as PickerComboBoxItem);
      }
    }
  };

  private _selectSearchItem(
    item:
      | PickerComboBoxItem
      | FloorComboBoxItem
      | EntityComboBoxItem
      | DevicePickerItem
      | AutomationItemComboBoxItem
  ) {
    if (this._isCurrent(item)) {
      return;
    }
    fireEvent(this, "search-element-picked", item);
  }

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
    }
    .empty-search {
      display: flex;
      flex-direction: column;
      flex: 1;
      padding: var(--ha-space-3);
      border-radius: var(--ha-border-radius-xl);
      background-color: var(--ha-color-surface-default);
      align-items: center;
      color: var(--ha-color-text-secondary);
      margin: var(--ha-space-3) var(--ha-space-4)
        max(var(--safe-area-inset-bottom), var(--ha-space-3));
      line-height: var(--ha-line-height-expanded);
      padding-top: var(--ha-space-6);
      justify-content: start;
    }

    .sections {
      display: flex;
      flex-wrap: nowrap;
      gap: var(--ha-space-2);
      padding: var(--ha-space-3);
      margin-bottom: calc(var(--ha-space-3) * -1);
      overflow: auto;
      overflow-x: auto;
      overflow-y: hidden;
    }

    .sections ha-filter-chip {
      flex-shrink: 0;
      --ha-filter-chip-selected-container-color: var(
        --ha-color-fill-primary-normal-hover
      );
      color: var(--primary-color);
    }

    .sections .separator {
      height: var(--ha-space-8);
      width: 0;
      border: 1px solid var(--ha-color-border-neutral-quiet);
    }

    .search-results {
      border-radius: var(--ha-border-radius-xl);
      border: 1px solid var(--ha-color-border-neutral-quiet);
      margin: var(--ha-space-3);
      overflow: hidden;
      flex: 1;
      display: flex;
      flex-direction: column;
    }

    /* Rows render in the list's shadow root, so they are styled through
       inherited custom properties. */
    ha-list-virtualized {
      flex: 1;
      min-height: 0;
      --ha-row-item-padding-block: 0;
      --ha-row-item-padding-inline: 0;
      --ha-row-item-gap: 0;
      --ha-list-item-focus-radius: 0;
      --ha-list-item-active-background: var(
        --ha-color-fill-neutral-quiet-hover
      );
    }

    @media (prefers-color-scheme: dark) {
      ha-list-virtualized {
        --ha-list-item-active-background: var(
          --ha-color-fill-neutral-normal-hover
        );
      }
    }

    ha-list-virtualized:focus-visible {
      outline: none;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-add-search": HaAutomationAddSearch;
  }

  interface HASSDomEvents {
    "search-element-picked":
      PickerComboBoxItem | FloorComboBoxItem | EntityComboBoxItem;
  }
}
