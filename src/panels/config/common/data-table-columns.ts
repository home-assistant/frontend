import { html, nothing } from "lit";
import { differenceInDays } from "date-fns";
import { mdiPencilOff } from "@mdi/js";
import type { HassConfig } from "home-assistant-js-websocket";
import type { FrontendLocaleData } from "../../../data/translation";
import type { LocalizeFunc } from "../../../common/translations/localize";
import type { DataTableColumnData } from "../../../components/data-table/ha-data-table";
import { slugify } from "../../../common/string/slugify";
import { relativeTime } from "../../../common/datetime/relative_time";
import { formatShortDateTimeWithConditionalYear } from "../../../common/datetime/format_date_time";
import { UNAVAILABLE, UNKNOWN } from "../../../data/entity/entity";
import "../../../components/ha-tooltip";
import "../../../components/ha-svg-icon";
import "../../../components/ha-entity-id-state";

export function getEntityIdHiddenTableColumn<T>(): DataTableColumnData<T> {
  return {
    title: "",
    hidden: true,
    filterable: true,
  };
}

export function getEntityIdTableColumn<T>(
  localize: LocalizeFunc,
  defaultHidden?: boolean
): DataTableColumnData<T> {
  return {
    title: localize("ui.panel.config.generic.headers.entity_id"),
    defaultHidden: defaultHidden,
    filterable: true,
    sortable: true,
  };
}

export function getStateTableColumn<T extends { entity_id: string }>(
  localize: LocalizeFunc
): DataTableColumnData<T> {
  return {
    title: localize("ui.panel.config.generic.headers.state"),
    defaultHidden: true,
    // The cell subscribes to its own entity, so the state never reaches the row
    // data that the sort and filter worker operates on.
    sortable: false,
    groupable: false,
    filterable: false,
    minWidth: "120px",
    template: (entry) =>
      html`<ha-entity-id-state
        .entityId=${entry.entity_id}
      ></ha-entity-id-state>`,
  };
}

export function getDomainTableColumn<T>(
  localize: LocalizeFunc
): DataTableColumnData<T> {
  return {
    title: localize("ui.panel.config.generic.headers.domain"),
    hidden: true,
    groupable: true,
    urlName: "entity_domain",
    filterable: true,
    sortable: false,
  };
}

export function getAreaTableColumn<T>(
  localize: LocalizeFunc
): DataTableColumnData<T> {
  return {
    title: localize("ui.panel.config.generic.headers.area"),
    groupable: true,
    urlName: "area",
    filterable: true,
    sortable: true,
    minWidth: "120px",
  };
}

export function getFloorTableColumn<T>(
  localize: LocalizeFunc
): DataTableColumnData<T> {
  return {
    title: localize("ui.panel.config.generic.headers.floor"),
    defaultHidden: true,
    groupable: true,
    urlName: "floor",
    filterable: true,
    sortable: true,
    minWidth: "120px",
  };
}

export function getCategoryTableColumn<T>(
  localize: LocalizeFunc
): DataTableColumnData<T> {
  return {
    title: localize("ui.panel.config.generic.headers.category"),
    defaultHidden: true,
    groupable: true,
    urlName: "category",
    filterable: true,
    sortable: true,
  };
}

export function getEditableTableColumn<T>(
  localize: LocalizeFunc,
  tooltip: string
): DataTableColumnData<T> {
  return {
    title: localize("ui.panel.config.generic.headers.editable"),
    type: "icon",
    showNarrow: true,
    sortable: true,
    minWidth: "88px",
    maxWidth: "88px",
    template: (entry: any) => html`
      ${
        !entry.editable
          ? html`
              <ha-svg-icon
                .id="icon-edit-${slugify(entry.entity_id)}"
                .path=${mdiPencilOff}
                role="img"
                aria-label=${tooltip}
                style="color: var(--secondary-text-color)"
              ></ha-svg-icon>
              <ha-tooltip
                .for="icon-edit-${slugify(entry.entity_id)}"
                placement="left"
              >
                ${tooltip}
              </ha-tooltip>
            `
          : nothing
      }
    `,
  };
}

export function getLabelsTableColumn<T>(): DataTableColumnData<T> {
  return {
    title: "",
    hidden: true,
    filterable: true,
    template: (entry: any) =>
      entry.label_entries.map((lbl) => lbl.name).join(" "),
  };
}

export function getTriggeredAtTableColumn<T>(
  localize: LocalizeFunc,
  locale: FrontendLocaleData,
  config: HassConfig
): DataTableColumnData<T> {
  return {
    title: localize("ui.card.automation.last_triggered"),
    sortable: true,
    template: (entry: any) =>
      renderRelativeTimeColumn(
        entry.last_triggered,
        "last-triggered",
        entry.entity_id,
        localize,
        locale,
        config
      ),
  };
}

export const renderRelativeTimeColumn = (
  valueRelativeTime: string,
  valueName: string,
  entity_id: string,
  localize: LocalizeFunc,
  locale: FrontendLocaleData,
  config: HassConfig
) => {
  if (
    !valueRelativeTime ||
    valueRelativeTime === UNAVAILABLE ||
    valueRelativeTime === UNKNOWN
  ) {
    return localize("ui.components.relative_time.never");
  }
  const date = new Date(valueRelativeTime);
  const now = new Date();
  const dayDifference = differenceInDays(now, date);
  const formattedTime = formatShortDateTimeWithConditionalYear(
    date,
    locale,
    config
  );
  const elementId = valueName + "-" + slugify(entity_id);
  return html`
    ${
      dayDifference > 3
        ? formattedTime
        : html`
            <ha-tooltip for=${elementId}>${formattedTime}</ha-tooltip>
            <span id=${elementId}>${relativeTime(date, locale)}</span>
          `
    }
  `;
};

export function getCreatedAtTableColumn<T>(
  localize: LocalizeFunc,
  locale: FrontendLocaleData,
  config: HassConfig
): DataTableColumnData<T> {
  return {
    title: localize("ui.panel.config.generic.headers.created_at"),
    defaultHidden: true,
    sortable: true,
    minWidth: "128px",
    template: (entry: any) =>
      renderDateTimeColumn(entry.created_at, locale, config),
  };
}

export function getModifiedAtTableColumn<T>(
  localize: LocalizeFunc,
  locale: FrontendLocaleData,
  config: HassConfig
): DataTableColumnData<T> {
  return {
    title: localize("ui.panel.config.generic.headers.modified_at"),
    defaultHidden: true,
    sortable: true,
    minWidth: "128px",
    template: (entry: any) =>
      renderDateTimeColumn(entry.modified_at, locale, config),
  };
}

const renderDateTimeColumn = (
  valueDateTime: number,
  locale: FrontendLocaleData,
  config: HassConfig
) =>
  valueDateTime
    ? formatShortDateTimeWithConditionalYear(
        new Date(valueDateTime * 1000),
        locale,
        config
      )
    : nothing;
