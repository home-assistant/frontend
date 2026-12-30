import { getStorage } from "../../../../../common/decorators/storage";
import type { EnergyResourceType } from "../../../../../data/energy";

// Electricity keeps the keys it had before the cards took a resource
const storageKey = (resource: EnergyResourceType, name: string) =>
  `${resource === "electricity" ? "energy" : resource}-${name}`;

export const loadResourceSetting = <T>(
  resource: EnergyResourceType,
  name: string
): T | undefined => getStorage().getValue<T>(storageKey(resource, name));

export const saveResourceSetting = <T>(
  resource: EnergyResourceType,
  name: string,
  value: T
): void => getStorage().setValue(storageKey(resource, name), value);
