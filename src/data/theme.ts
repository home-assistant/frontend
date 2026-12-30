import type { Connection } from "home-assistant-js-websocket";
import type { ThemeSettings } from "../types";
import { saveFrontendUserData, subscribeFrontendUserData } from "./frontend";

declare global {
  interface FrontendUserData {
    theme: ThemeSettings;
  }
}

export const subscribeThemePreferences = (
  connection: Connection,
  callback: (data: { value: ThemeSettings | null }) => void
) => subscribeFrontendUserData(connection, "theme", callback);

export const saveThemePreferences = (
  connection: Connection,
  data: ThemeSettings
) => saveFrontendUserData(connection, "theme", data);
