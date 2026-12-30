import type {
  Connection,
  HassEntityStates,
  HassEntityStateAttributeBase,
  HassEntityStateBase,
  HassEvent,
} from "home-assistant-js-websocket";
import { html } from "lit";
import memoizeOne from "memoize-one";
import { BINARY_STATE_OFF, BINARY_STATE_ON } from "../common/const";
import { computeDomain } from "../common/entity/compute_domain";
import { computeStateDomain } from "../common/entity/compute_state_domain";
import { getEntityIds } from "../common/entity/get_entity_ids";
import { supportsFeature } from "../common/entity/supports-feature";
import { formatNumber } from "../common/number/format_number";
import { caseInsensitiveStringCompare } from "../common/string/compare";
import type { LocalizeFunc } from "../common/translations/localize";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../dialogs/generic/show-dialog-box";
import type { HomeAssistant, HomeAssistantFormatters } from "../types";
import { showToast } from "../util/toast";
import type { EntitySources } from "./entity/entity_sources";
import type { FrontendLocaleData } from "./translation";

export enum UpdateEntityFeature {
  INSTALL = 1,
  SPECIFIC_VERSION = 2,
  PROGRESS = 4,
  BACKUP = 8,
  RELEASE_NOTES = 16,
}

export type UpdateInstallPhase =
  | "preparing"
  | "backing_up"
  | "waiting"
  | "waiting_for_user"
  | "downloading"
  | "installing"
  | "restarting"
  | "finishing";

export interface UpdateManualAction {
  translation_domain: string;
  translation_key: string;
  translation_placeholders: Record<string, string>;
}

interface UpdateEntityAttributes extends HassEntityStateAttributeBase {
  auto_update: boolean | null;
  display_precision: number;
  installed_version: string | null;
  install_phase: UpdateInstallPhase | null;
  in_progress: boolean;
  latest_version: string | null;
  manual_action: UpdateManualAction | null;
  release_summary: string | null;
  release_url: string | null;
  skipped_version: string | null;
  title: string | null;
  update_percentage: number | null;
}

export interface UpdateEntity extends HassEntityStateBase {
  attributes: UpdateEntityAttributes;
}

export const updateUsesProgress = (entity: UpdateEntity): boolean =>
  supportsFeature(entity, UpdateEntityFeature.PROGRESS) &&
  entity.attributes.update_percentage !== null;

export const updateAvailable = (
  entity: UpdateEntity,
  showSkipped = false
): boolean =>
  entity.state === BINARY_STATE_ON ||
  (showSkipped && Boolean(entity.attributes.skipped_version));

export const updateCanInstall = (
  entity: UpdateEntity,
  showSkipped = false
): boolean =>
  updateAvailable(entity, showSkipped) &&
  supportsFeature(entity, UpdateEntityFeature.INSTALL);

export const updateCanNotInstall = (
  entity: UpdateEntity,
  showSkipped = false
): boolean =>
  updateAvailable(entity, showSkipped) &&
  !supportsFeature(entity, UpdateEntityFeature.INSTALL);

export const latestVersionIsSkipped = (entity: UpdateEntity): boolean =>
  !!(
    entity.attributes.latest_version &&
    entity.attributes.skipped_version === entity.attributes.latest_version
  );

export const updateButtonIsDisabled = (entity: UpdateEntity): boolean =>
  entity.state === BINARY_STATE_OFF && !latestVersionIsSkipped(entity);

export const updateIsInstalling = (entity: UpdateEntity): boolean =>
  !!entity.attributes.in_progress;

export const localizeUpdateInstallPhase = (
  localize: LocalizeFunc,
  phase: UpdateInstallPhase
): string =>
  localize(
    `component.update.entity_component._.state_attributes.install_phase.state.${phase}`
  );

// The description says what someone will have to do, the instruction what to
// do now, while the install phase is waiting_for_user.
export const localizeUpdateManualAction = (
  localize: LocalizeFunc,
  action: UpdateManualAction,
  text: "description" | "instruction"
): string =>
  localize(
    `component.${action.translation_domain}.entity.update.manual_actions.${action.translation_key}.${text}`,
    action.translation_placeholders
  );

// Resolves to true when the install can go ahead. Pass formatEntityName to
// name each update.
export const confirmUpdateManualActions = async (
  element: HTMLElement,
  localize: LocalizeFunc,
  entities: UpdateEntity[],
  formatEntityName?: HomeAssistantFormatters["formatEntityName"]
): Promise<boolean> => {
  const needAction = entities.filter(
    (entity) => entity.attributes.manual_action
  );
  if (!needAction.length) {
    return true;
  }
  const count = needAction.length;
  return showConfirmationDialog(element, {
    title: localize("ui.dialogs.update_manual_action.title", { count }),
    text: html`${needAction.map((entity) => {
      const description = localizeUpdateManualAction(
        localize,
        entity.attributes.manual_action!,
        "description"
      );
      return html`${
          formatEntityName
            ? localize("ui.dialogs.update_manual_action.item", {
                name: formatEntityName(entity),
                description,
              })
            : description
        }<br /><br />`;
    })}${localize("ui.dialogs.update_manual_action.warning", { count })}`,
    confirmText: localize("ui.common.update"),
    warning: true,
  });
};

export interface UpdateReleaseNotesMessage {
  severity: "info" | "warning" | "error";
  message: string;
}

export interface UpdateReleaseNotes {
  release_notes: string | null;
  messages: UpdateReleaseNotesMessage[];
}

export const updateReleaseNotes = (
  hass: Pick<HomeAssistant, "callWS">,
  entityId: string,
  language: string
) =>
  hass.callWS<UpdateReleaseNotes>({
    type: "update/release_notes",
    entity_id: entityId,
    language,
  });

const HOME_ASSISTANT_CORE_TITLE = "Home Assistant Core";
const HOME_ASSISTANT_SUPERVISOR_TITLE = "Home Assistant Supervisor";
const HOME_ASSISTANT_OS_TITLE = "Home Assistant Operating System";

// The hassio integration sets these as hard-coded `_attr_title` on the Core,
// Operating System, and Supervisor update entities. They are not translated,
// so a title comparison is the reliable way to identify them without depending
// on the (lazily-fetched) entity sources.
export const isSystemUpdate = (entity: UpdateEntity): boolean => {
  const title = entity.attributes.title || "";
  return (
    title === HOME_ASSISTANT_CORE_TITLE ||
    title === HOME_ASSISTANT_OS_TITLE ||
    title === HOME_ASSISTANT_SUPERVISOR_TITLE
  );
};

export const filterUpdateEntities = (
  entities: HassEntityStates,
  formatEntityName: HomeAssistant["formatEntityName"],
  language?: string
) =>
  (
    Object.values(entities).filter(
      (entity) => computeStateDomain(entity) === "update"
    ) as UpdateEntity[]
  ).sort((a, b) => {
    if (a.attributes.title === HOME_ASSISTANT_CORE_TITLE) {
      return -3;
    }
    if (b.attributes.title === HOME_ASSISTANT_CORE_TITLE) {
      return 3;
    }
    if (a.attributes.title === HOME_ASSISTANT_OS_TITLE) {
      return -2;
    }
    if (b.attributes.title === HOME_ASSISTANT_OS_TITLE) {
      return 2;
    }
    if (a.attributes.title === HOME_ASSISTANT_SUPERVISOR_TITLE) {
      return -1;
    }
    if (b.attributes.title === HOME_ASSISTANT_SUPERVISOR_TITLE) {
      return 1;
    }
    return caseInsensitiveStringCompare(
      a.attributes.title || formatEntityName(a),
      b.attributes.title || formatEntityName(b),
      language
    );
  });

const findUpdateEntityIds = memoizeOne((entityIds: string[]) =>
  entityIds.filter((entityId) => computeDomain(entityId) === "update")
);

export const countInstallableUpdates = (
  states: HassEntityStates,
  entities?: HomeAssistant["entities"]
): number =>
  findUpdateEntityIds(getEntityIds(states)).filter(
    (entityId) =>
      !entities?.[entityId]?.hidden &&
      updateCanInstall(states[entityId] as UpdateEntity)
  ).length;

export const filterUpdateEntitiesParameterized = (
  entities: HassEntityStates,
  formatEntityName: HomeAssistant["formatEntityName"],
  showSkipped = false,
  showNotInstallable = false
) =>
  filterUpdateEntities(entities, formatEntityName).filter((entity) => {
    if (showNotInstallable) {
      return updateCanNotInstall(entity, showSkipped);
    }
    return updateCanInstall(entity, showSkipped);
  });

export const installUpdates = (
  callService: HomeAssistant["callService"],
  entityIds: string[],
  notifyOnError = true
) =>
  callService(
    "update",
    "install",
    {
      entity_id: entityIds,
    },
    undefined,
    notifyOnError
  );

export const checkForEntityUpdates = async (
  element: HTMLElement,
  states: HassEntityStates,
  localize: LocalizeFunc,
  connection: Connection,
  callService: HomeAssistant["callService"]
) => {
  const updateEntities = Object.values(states).filter(
    (entity) => computeStateDomain(entity) === "update"
  );
  const entities = updateEntities
    .filter((entity) => !entity.attributes.restored)
    .map((entity) => entity.entity_id);

  if (!entities.length) {
    const messageKey = updateEntities.length
      ? "update_integrations_not_loaded"
      : "no_update_entities";
    showAlertDialog(element, {
      title: localize(`ui.panel.config.updates.${messageKey}.title`),
      text: localize(`ui.panel.config.updates.${messageKey}.description`),
      warning: true,
    });
    return;
  }

  showToast(element, {
    id: "check-updates",
    message: localize("ui.panel.config.updates.checking_updates"),
  });

  let updated = 0;

  const unsubscribeEvents = await connection.subscribeEvents<HassEvent>(
    (event) => {
      if (computeDomain(event.data.entity_id) === "update") {
        updated++;
        showToast(element, {
          id: "check-updates",
          message: localize("ui.panel.config.updates.updates_refreshed", {
            count: updated,
          }),
        });
      }
    },
    "state_changed"
  );

  await callService("homeassistant", "update_entity", {
    entity_id: entities,
  });

  // there is no reliable way to know if all the updates are done updating, so we just wait a bit for now...
  await new Promise((r) => {
    setTimeout(r, 15000);
  });

  unsubscribeEvents();

  if (updated === 0) {
    showToast(element, {
      id: "check-updates",
      message: localize("ui.panel.config.updates.no_new_updates"),
    });
  }
};

// When updating, and entity does not support % show "Installing"
// When updating, and entity reports a phase show the phase, with "(xx%)" if it reports %
// When updating, and entity does support % but has not reported it yet, show "Preparing"
// When updating, and entity does support % show "Installing (xx%)"
// When update available, show "Update available"
// When the latest version is skipped, show the latest version
// When update is not available, show "Up-to-date"
// When update is not available and there is no latest_version show "Unavailable"
export const computeUpdateStateDisplay = (
  stateObj: UpdateEntity,
  localize: LocalizeFunc,
  locale: FrontendLocaleData,
  formatEntityState: HomeAssistant["formatEntityState"]
): string => {
  const state = stateObj.state;
  const attributes = stateObj.attributes;

  // An install can be in progress even when the state is "off", e.g. when
  // downgrading firmware (installed_version is newer than latest_version).
  // Show the installing status regardless of state in that case.
  if (updateIsInstalling(stateObj)) {
    if (!supportsFeature(stateObj, UpdateEntityFeature.PROGRESS)) {
      return localize("ui.card.update.installing");
    }
    const phase = attributes.install_phase
      ? localizeUpdateInstallPhase(localize, attributes.install_phase)
      : undefined;
    if (attributes.update_percentage == null) {
      // Without a phase, the install has not started yet, for example while
      // a backup is created before the update.
      return phase || localize("ui.card.update.preparing");
    }
    const progress = formatNumber(attributes.update_percentage, locale, {
      maximumFractionDigits: attributes.display_precision,
      minimumFractionDigits: attributes.display_precision,
    });
    return phase
      ? localize("ui.card.update.phase_with_progress", { phase, progress })
      : localize("ui.card.update.installing_with_progress", { progress });
  }

  if (state === "off") {
    const isSkipped =
      attributes.latest_version &&
      attributes.skipped_version === attributes.latest_version;
    if (isSkipped) {
      return attributes.latest_version!;
    }
    return formatEntityState(stateObj);
  }

  return formatEntityState(stateObj);
};

export type UpdateType =
  "addon" | "home_assistant" | "home_assistant_os" | "generic";

export const getUpdateType = (
  stateObj: UpdateEntity,
  entitySources: EntitySources
): UpdateType => {
  const entity_id = stateObj.entity_id;
  const domain = entitySources[entity_id]?.domain;

  if (domain !== "hassio") {
    return "generic";
  }

  const title = stateObj.attributes.title || "";
  if (title === HOME_ASSISTANT_CORE_TITLE) {
    return "home_assistant";
  }

  if (title === HOME_ASSISTANT_OS_TITLE) {
    return "home_assistant_os";
  }

  if (title !== HOME_ASSISTANT_SUPERVISOR_TITLE) {
    return "addon";
  }
  return "generic";
};
