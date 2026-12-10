import type { HassEntityStates } from "home-assistant-js-websocket";
import { css, html } from "lit";
import type { LocalizeFunc } from "../../common/translations/localize";
import type { EntityRegistryEntry } from "../../data/entity/entity_registry";
import type { TraceId } from "../../data/trace";
import { getTraceUrl } from "../../data/trace";
import type { HomeAssistantFormatters } from "../../types";

// The child is a script or automation; both are registered with their config
// id as unique id. A removed script or an automation without an id has no
// name to show.
export const computeChildTraceName = (
  states: HassEntityStates,
  formatEntityName: HomeAssistantFormatters["formatEntityName"],
  entityReg: EntityRegistryEntry[],
  childId: TraceId
): string | undefined => {
  const entityId = entityReg.find(
    (entry) =>
      entry.platform === childId.domain && entry.unique_id === childId.item_id
  )?.entity_id;
  const stateObj = entityId ? states[entityId] : undefined;
  return stateObj ? formatEntityName(stateObj) : entityId;
};

// A link from a step to the run of the script or automation it started.
export const renderChildTraceLink = (
  localize: LocalizeFunc,
  states: HassEntityStates,
  formatEntityName: HomeAssistantFormatters["formatEntityName"],
  entityReg: EntityRegistryEntry[],
  childId: TraceId
) => {
  const name = computeChildTraceName(
    states,
    formatEntityName,
    entityReg,
    childId
  );
  return html`<a class="trace-link" href=${getTraceUrl(childId)}
    >${
      name
        ? localize("ui.panel.config.automation.trace.path.view_child_trace", {
            name,
          })
        : localize(
            "ui.panel.config.automation.trace.path.view_child_trace_unnamed"
          )
    }</a
  >`;
};

export const childTraceLinkStyles = css`
  .trace-link {
    display: inline-block;
    padding-block: var(--ha-space-1);
    color: var(--primary-color);
    text-decoration: none;
  }
  .trace-link:hover {
    text-decoration: underline;
  }
`;
