import type { HomeAssistant } from "../../types";

/** Return an array of domains with the service. */
export const componentsWithService = (
  services: HomeAssistant["services"],
  service: string
): string[] => Object.keys(services).filter((key) => service in services[key]);
