import type { LocalizeFunc } from "../common/translations/localize";
import type { IntegrationConnectivityIcons } from "./icons";

// The name of a connectivity, like `zigbee`. Empty for one this Home Assistant
// doesn't know.
export const integrationConnectivityName = (
  localize: LocalizeFunc,
  slug: string
): string =>
  localize(`component.homeassistant.integration_connectivity.${slug}.name`);

export const integrationConnectivityIcon = (
  icons: IntegrationConnectivityIcons | undefined,
  slug: string
): string | undefined => icons?.[slug]?.default;
