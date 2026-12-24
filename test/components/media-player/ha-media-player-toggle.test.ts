import { ContextProvider } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  areasContext,
  devicesContext,
  entitiesContext,
  entityStatesHubContext,
  floorsContext,
  internationalizationContext,
} from "../../../src/data/context";
import { EntityStatesHub } from "../../../src/state/entity-states-hub";
import "../../../src/components/media-player/ha-media-player-toggle";
import { createMockEntityStatesStore } from "../../state/mock-entity-states-store";

// The row's own logic is under test, so the switch is a plain element whose
// checked property a click would set
vi.mock("../../../src/components/ha-switch", () => ({}));
vi.mock("../../../src/components/ha-svg-icon", () => ({}));
vi.mock(
  "../../../src/components/media-player/ha-media-player-volume",
  () => ({})
);

const ENTITY_ID = "media_player.kitchen";

let hosts: HTMLElement[] = [];

const mount = async () => {
  const host = document.createElement("div");
  const provide = (context: unknown, initialValue: unknown) =>
    new ContextProvider(host, { context: context as never, initialValue });
  provide(
    entityStatesHubContext,
    new EntityStatesHub(
      createMockEntityStatesStore({
        [ENTITY_ID]: {
          entity_id: ENTITY_ID,
          state: "playing",
          attributes: { friendly_name: "Kitchen" },
          last_changed: "2024-01-01T00:00:00Z",
          last_updated: "2024-01-01T00:00:00Z",
          context: { id: "", parent_id: null, user_id: null },
        } as HassEntityState,
      })
    )
  );
  provide(entitiesContext, {});
  provide(devicesContext, {});
  provide(areasContext, {});
  provide(floorsContext, {});
  provide(internationalizationContext, {
    localize: (key: string) => key,
    language: "en",
    translationMetadata: { fragments: [], translations: {} },
  });

  const element = document.createElement("ha-media-player-toggle");
  element.entityId = ENTITY_ID;
  host.append(element);
  document.body.append(host);
  hosts.push(host);
  await element.updateComplete;

  const toggle = element.shadowRoot!.querySelector<
    HTMLElement & { checked: boolean }
  >("ha-switch")!;
  return { element, toggle };
};

describe("ha-media-player-toggle", () => {
  afterEach(() => {
    hosts.forEach((host) => host.remove());
    hosts = [];
  });

  // The join dialog does this to ignore a flip while a call runs
  it("resets the switch when checked is set back during the change event", async () => {
    const { element, toggle } = await mount();
    expect(toggle.checked).toBe(false);
    element.addEventListener("change", () => {
      element.checked = false;
    });

    toggle.checked = true;
    toggle.dispatchEvent(new Event("change"));
    await element.updateComplete;

    expect(element.checked).toBe(false);
    expect(toggle.checked).toBe(false);
  });
});
