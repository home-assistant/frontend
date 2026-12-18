import type {
  HassEntityState,
  HassEntityStateAttributeBase,
  HassEntityStateBase,
} from "home-assistant-js-websocket";
import { computeStateDomain } from "../common/entity/compute_state_domain";
import type { EntityStatesLookup } from "../common/entity/entity_state_lookup";
import {
  entityStateValues,
  getEntityState,
} from "../common/entity/entity_state_lookup";

import type { HomeAssistant } from "../types";

export interface BasePerson {
  name: string;
  picture?: string;
}

export interface Person extends BasePerson {
  id: string;
  user_id?: string;
  device_trackers?: string[];
}

export interface PersonMutableParams {
  name: string;
  user_id: string | null;
  device_trackers: string[];
  picture: string | null;
}

interface PersonEntityAttributes extends HassEntityStateAttributeBase {
  id?: string;
  user_id?: string;
  device_trackers?: string[];
  editable?: boolean;
  gps_accuracy?: number;
  latitude?: number;
  longitude?: number;
}

export interface PersonEntity extends HassEntityStateBase {
  attributes: PersonEntityAttributes;
}

export const fetchPersons = (callWS: HomeAssistant["callWS"]) =>
  callWS<{
    storage: Person[];
    config: Person[];
  }>({ type: "person/list" });

export const createPerson = (
  callWS: HomeAssistant["callWS"],
  values: PersonMutableParams
) =>
  callWS<Person>({
    type: "person/create",
    ...values,
  });

export const updatePerson = (
  callWS: HomeAssistant["callWS"],
  personId: string,
  updates: Partial<PersonMutableParams>
) =>
  callWS<Person>({
    type: "person/update",
    person_id: personId,
    ...updates,
  });

export const deletePerson = (
  callWS: HomeAssistant["callWS"],
  personId: string
) =>
  callWS({
    type: "person/delete",
    person_id: personId,
  });

export interface OwnProfileMutableParams {
  name: string;
  picture: string | null;
}

export const updateOwnProfile = (
  callWS: HomeAssistant["callWS"],
  updates: Partial<OwnProfileMutableParams>
) =>
  callWS<{ user_name: string; person: Person | null }>({
    type: "person/update_own_profile",
    ...updates,
  });

const cachedUserPerson: Record<string, string> = {};

export const getUserPerson = (
  userId: string | undefined,
  states: EntityStatesLookup
): undefined | HassEntityState => {
  if (!userId) {
    return undefined;
  }
  const cachedPersonEntityId = cachedUserPerson[userId];
  if (cachedPersonEntityId) {
    const stateObj = getEntityState(states, cachedPersonEntityId);
    if (stateObj && stateObj.attributes.user_id === userId) {
      return stateObj;
    }
  }

  for (const state of entityStateValues(states)) {
    if (
      state.attributes.user_id === userId &&
      computeStateDomain(state) === "person"
    ) {
      cachedUserPerson[userId] = state.entity_id;
      return state;
    }
  }
  return undefined;
};
