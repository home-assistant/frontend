import { getStorybookHelpers } from "@wc-toolkit/storybook-helpers";
import manifest from "@home-assistant/components/custom-elements.json";

interface ManifestAttribute {
  name: string;
  fieldName?: string;
}

interface ManifestEvent {
  name: string;
}

interface ManifestDeclaration {
  tagName?: string;
  attributes?: ManifestAttribute[];
  events?: ManifestEvent[];
}

// Logged with the whole event, target element included, which makes typing
// lag in Firefox when it happens on every keystroke
const UNLOGGED_EVENTS = new Set(["input"]);

/**
 * `getStorybookHelpers` with two fixes:
 *
 * - No property args for members that have an attribute with another name,
 *   like `accessibleLabel` for `accessible-label`. The template binds those
 *   properties after the attributes, so their empty defaults would overwrite
 *   the attribute args. Their rows stay in the API table, without a control.
 * - No action log for `input` events. They stay in the API table.
 */
export const getHelpers = <T>(tagName: string) => {
  const helpers = getStorybookHelpers<T>(tagName);
  const { modules } = manifest as {
    modules: { declarations?: ManifestDeclaration[] }[];
  };
  const declaration = modules
    .flatMap((module) => module.declarations ?? [])
    .find((item) => item.tagName === tagName);
  for (const attribute of declaration?.attributes ?? []) {
    const field = attribute.fieldName;
    if (field && field !== attribute.name) {
      delete (helpers.args as Record<string, unknown>)[field];
      // Still documented, but without a control that would overwrite it
      const argType = (
        helpers.argTypes as Record<string, { control?: unknown }>
      )[field];
      if (argType) {
        argType.control = false;
      }
    }
  }
  // The template reads the events from the manifest on every render, while
  // the arg types above already list them
  if (declaration?.events) {
    declaration.events = declaration.events.filter(
      (event) => !UNLOGGED_EVENTS.has(event.name)
    );
  }
  return helpers;
};
