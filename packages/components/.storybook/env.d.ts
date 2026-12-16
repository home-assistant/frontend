// Defined in main.ts for the app's font faces
// eslint-disable-next-line @typescript-eslint/naming-convention
declare const __STATIC_PATH__: string;

// Generated into dist/ when Storybook starts, so it doesn't exist for a type
// check before the first build
declare module "@home-assistant/components/custom-elements.json" {
  const manifest: object;
  export default manifest;
}
