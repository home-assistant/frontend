import type { HassEntityState } from "home-assistant-js-websocket";
import { UNAVAILABLE } from "../../data/entity/entity";
import { computeDomain } from "./compute_domain";

const SELF_SERVED_PICTURE_DOMAINS = ["camera", "image"];

export const computeEntityPicture = (
  stateObj: HassEntityState
): string | undefined => {
  const domain = computeDomain(stateObj.entity_id);
  if (
    stateObj.state === UNAVAILABLE &&
    SELF_SERVED_PICTURE_DOMAINS.includes(domain)
  ) {
    return undefined;
  }
  return (
    stateObj.attributes.entity_picture_local ||
    stateObj.attributes.entity_picture
  );
};
