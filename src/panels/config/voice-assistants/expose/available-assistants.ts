import memoizeOne from "memoize-one";
import type { CloudStatus } from "../../../../data/cloud";
import type { SharingPlatformId } from "../../../../data/expose";
import { isComponentLoaded } from "../../../../common/config/is_component_loaded";
import type { HomeAssistant } from "../../../../types";

export const getAvailableAssistants = memoizeOne(
  (cloudStatus: CloudStatus | undefined, hass: HomeAssistant) => {
    const showAssistants: string[] = [];

    if (isComponentLoaded(hass.config, "conversation")) {
      showAssistants.push("conversation");
    }

    if (cloudStatus?.logged_in) {
      if (cloudStatus.prefs.alexa_enabled) {
        showAssistants.push("cloud.alexa");
      }
      if (cloudStatus.prefs.google_enabled) {
        showAssistants.push("cloud.google_assistant");
      }
    }

    return showAssistants;
  }
);

/**
 * Everything an entity can be shared with: the available voice assistants,
 * and Apple Home once HomeKit is loaded. Apple Home shares through its own
 * integration instead of the expose system, so only pages that read the
 * HomeKit subscription list it.
 */
export const getSharingPlatforms = memoizeOne(
  (cloudStatus: CloudStatus | undefined, hass: HomeAssistant): string[] => {
    const assistants = getAvailableAssistants(cloudStatus, hass);
    return isComponentLoaded(hass.config, "homekit")
      ? [...assistants, "homekit" satisfies SharingPlatformId]
      : assistants;
  }
);
