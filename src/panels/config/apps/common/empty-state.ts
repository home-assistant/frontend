// Popular apps from the repositories the Supervisor adds by default
export const FEATURED_APPS = [
  "5c53de3b_esphome",
  "core_mosquitto",
  "core_speech-to-phrase",
  "d5369777_music_assistant",
  "core_configurator",
  "core_matter_server",
  "a0d7b954_vscode",
  "core_samba",
  "core_openthread_border_router",
  "a0d7b954_adguard",
  "core_mariadb",
  "core_ssh",
];

// Never used to fill up the featured apps
export const HIDDEN_APPS = ["core_whisper", "a0d7b954_nodered"];

export interface ScatterSlot {
  // Center in percent of the empty state
  x: number;
  y: number;
  size: number;
  tilt: number;
  // How far the app drifts around its center, varied so no two move alike
  dx: number;
  dy: number;
  // Beside the text, so only shown on wide screens
  side?: boolean;
}

// Ordered so that apps fading in one after another land far apart
export const SCATTER_SLOTS: ScatterSlot[] = [
  { x: 14, y: 18, size: 64, tilt: -6, dx: 16, dy: -12 },
  { x: 84, y: 62, size: 60, tilt: 5, dx: -21, dy: 19, side: true },
  { x: 46, y: 10, size: 48, tilt: 4, dx: 18, dy: 17 },
  { x: 20, y: 80, size: 56, tilt: 7, dx: -20, dy: -15 },
  { x: 78, y: 20, size: 52, tilt: -4, dx: 17, dy: 13 },
  { x: 8, y: 50, size: 48, tilt: 3, dx: -22, dy: 20, side: true },
  { x: 62, y: 88, size: 56, tilt: -5, dx: 19, dy: -18 },
  { x: 30, y: 24, size: 44, tilt: 6, dx: -16, dy: 16, side: true },
  { x: 92, y: 36, size: 44, tilt: -7, dx: 22, dy: 14, side: true },
  { x: 40, y: 86, size: 48, tilt: -3, dx: -18, dy: -12 },
  { x: 66, y: 8, size: 44, tilt: 8, dx: 15, dy: 19 },
  { x: 6, y: 88, size: 52, tilt: -8, dx: -20, dy: 17 },
  { x: 22, y: 58, size: 40, tilt: 5, dx: 18, dy: -15, side: true },
  { x: 86, y: 82, size: 48, tilt: 4, dx: -17, dy: 13 },
];

// Matches the media query in the styles that hides the slots beside the text
export const SCATTER_NARROW_QUERY = "(max-width: 600px)";

// Minimum time between two apps fading in, so cached icons still cascade
export const SCATTER_REVEAL_INTERVAL = 400;

// Apps that load together and show without waiting for each other
export const SCATTER_INSTANT_COUNT = 2;
