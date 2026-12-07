import type { AuthData } from "home-assistant-js-websocket";
import { enableWrite, saveTokens } from "../common/auth/token_storage";
import type { HomeAssistant } from "../types";

const IMPERSONATOR_TOKENS_KEY = "hassImpersonatorTokens";

interface ImpersonationTokens {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

export const impersonateUser = async (hass: HomeAssistant, userId: string) => {
  const tokens = await hass.callWS<ImpersonationTokens>({
    type: "config/auth/impersonate",
    user_id: userId,
    client_id: hass.auth.data.clientId,
  });
  window.localStorage.setItem(
    IMPERSONATOR_TOKENS_KEY,
    JSON.stringify(hass.auth.data)
  );
  saveTokens({
    hassUrl: hass.auth.data.hassUrl,
    clientId: hass.auth.data.clientId,
    expires: Date.now() + tokens.expires_in * 1000,
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expires_in: tokens.expires_in,
  });
  enableWrite();
  window.location.assign("/");
};

export const stopImpersonation = async (hass: HomeAssistant) => {
  const stored = window.localStorage.getItem(IMPERSONATOR_TOKENS_KEY);
  await hass.auth.revoke();
  window.localStorage.removeItem(IMPERSONATOR_TOKENS_KEY);
  if (stored) {
    saveTokens(JSON.parse(stored) as AuthData);
  }
  window.location.reload();
};
