import type { HomeAssistant } from "../types";

export interface IpBan {
  ip_address: string;
  // Entries from older ip_bans.yaml files may lack a ban time.
  banned_at: string | null;
  // Unknown for imported bans or when the reverse lookup failed.
  hostname?: string | null;
  // Sent by the client, so untrusted; only render it as text.
  user_agent?: string | null;
}

export type UserAgentClient =
  | { type: "app"; os?: string }
  | { type: "browser"; browser: string; os?: string };

const OPERATING_SYSTEMS: [RegExp, string][] = [
  [/Android/, "Android"],
  [/iPhone|iPad|iPod|; iOS /, "iOS"],
  [/CrOS/, "ChromeOS"],
  [/Windows/, "Windows"],
  [/Mac OS X|macOS/, "macOS"],
  [/Linux/, "Linux"],
];

const BROWSERS: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\//, "Opera"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];

const matchName = (userAgent: string, names: [RegExp, string][]) =>
  names.find(([pattern]) => pattern.test(userAgent))?.[1];

export const parseUserAgent = (
  userAgent: string
): UserAgentClient | undefined => {
  const os = matchName(userAgent, OPERATING_SYSTEMS);
  if (
    userAgent.includes("io.homeassistant.companion.android") ||
    userAgent.includes("io.robbie.HomeAssistant") ||
    /\bHome ?Assistant\//.test(userAgent)
  ) {
    return { type: "app", os };
  }
  const browser = matchName(userAgent, BROWSERS);
  return browser ? { type: "browser", browser, os } : undefined;
};

export const fetchIpBans = (hass: HomeAssistant) =>
  hass.callWS<{ ip_bans: IpBan[] }>({ type: "http/ip_bans/list" });

export const removeIpBan = (hass: HomeAssistant, ipAddress: string) =>
  hass.callWS<null>({ type: "http/ip_bans/remove", ip_address: ipAddress });
