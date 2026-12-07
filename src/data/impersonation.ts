import type { AuthData } from "home-assistant-js-websocket";
import { IMPERSONATION_KEY } from "../common/auth/token_storage";
import type { HomeAssistant } from "../types";
import type { User } from "./user";
import { userCollection } from "./ws-user";

interface ImpersonationTokens {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

export const canImpersonate = (hass: HomeAssistant, user: User) =>
  user.id !== hass.user?.id &&
  !user.is_owner &&
  !user.system_generated &&
  user.is_active &&
  !hass.user?.impersonator_user_id &&
  !hass.auth.external;

export const impersonateUser = async (hass: HomeAssistant, userId: string) => {
  const win = window.open("", "_blank");
  if (!win) {
    throw new Error(
      hass.localize("ui.panel.config.users.picker.impersonate_popup_blocked")
    );
  }
  let tokens: ImpersonationTokens;
  try {
    tokens = await hass.callWS<ImpersonationTokens>({
      type: "config/auth/impersonate",
      user_id: userId,
    });
  } catch (err) {
    win.close();
    throw err;
  }
  const data: AuthData = {
    hassUrl: hass.auth.data.hassUrl,
    clientId: hass.auth.data.clientId,
    expires: Date.now() + tokens.expires_in * 1000,
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expires_in: tokens.expires_in,
  };
  win.sessionStorage.setItem(IMPERSONATION_KEY, userId);
  win.sessionStorage.setItem("hassTokens", JSON.stringify(data));
  win.location.href = "/";
};

export const renewImpersonation = async (hass: HomeAssistant) => {
  await hass.callWS({ type: "auth/renew_impersonation" });
  await userCollection(hass.connection).refresh();
};

export const closeImpersonation = () => {
  if (window.opener) {
    window.sessionStorage.clear();
    window.close();
  } else {
    window.sessionStorage.removeItem("hassTokens");
    window.location.assign("/");
  }
};

export const stopImpersonation = async (hass: HomeAssistant) => {
  await hass.auth.revoke();
  closeImpersonation();
};
