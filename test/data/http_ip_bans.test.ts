import { describe, expect, it } from "vitest";

import { parseUserAgent } from "../../src/data/http_ip_bans";

describe("parseUserAgent", () => {
  it.each([
    [
      "Home Assistant/2026.11.0 (io.robbie.HomeAssistant; build:2026.1234; iOS 18.1.0) Alamofire/5.10.2",
      { type: "app", os: "iOS" },
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Home Assistant/2026.11.0 (io.robbie.HomeAssistant; build:2026.1234; iOS 18.1.0) Mobile/HomeAssistant, like Safari",
      { type: "app", os: "iOS" },
    ],
    [
      "HomeAssistant/Android 2026.11.1-full (Android 15; Pixel 8)",
      { type: "app", os: "Android" },
    ],
    [
      "Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 io.homeassistant.companion.android",
      { type: "app", os: "Android" },
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
      { type: "browser", browser: "Edge", os: "Windows" },
    ],
    [
      "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      { type: "browser", browser: "Chrome", os: "Android" },
    ],
    [
      "Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
      { type: "browser", browser: "Firefox", os: "Linux" },
    ],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
      { type: "browser", browser: "Safari", os: "macOS" },
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1",
      { type: "browser", browser: "Chrome", os: "iOS" },
    ],
  ])("recognises %s", (userAgent, expected) => {
    expect(parseUserAgent(userAgent)).toEqual(expected);
  });

  it.each(["curl/8.5.0", "Python/3.14 aiohttp/3.14.5", ""])(
    "returns undefined for %j",
    (userAgent) => {
      expect(parseUserAgent(userAgent)).toBeUndefined();
    }
  );
});
