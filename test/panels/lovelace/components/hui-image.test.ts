import { ContextProvider } from "@lit/context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../../../src/panels/lovelace/components/hui-image";
import {
  apiContext,
  connectionContext,
  statesContext,
} from "../../../../src/data/context";
import type {
  HomeAssistantApi,
  HomeAssistantConnection,
} from "../../../../src/types";
import { createMockEntityState } from "../../../fixtures/hass";

const CAMERA = "camera.front";

// jsdom has no IntersectionObserver: report visibility by hand
let reportVisible: (visible: boolean) => void;
class FakeIntersectionObserver {
  constructor(callback: IntersectionObserverCallback) {
    reportVisible = (visible) =>
      callback(
        [{ isIntersecting: visible } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver
      );
  }

  observe() {
    // Reports come from reportVisible
  }

  disconnect() {
    // Reports come from reportVisible
  }
}

const connection = (connected: boolean) =>
  ({
    connected,
    hassUrl: (path?: string) => path ?? "",
  }) as unknown as HomeAssistantConnection;

const mount = async () => {
  const host = document.createElement("div");
  new ContextProvider(host, {
    context: apiContext,
    initialValue: {
      callWS: vi.fn(async () => ({ path: `/api/camera_proxy/${CAMERA}` })),
    } as unknown as HomeAssistantApi,
  });
  const connectionProvider = new ContextProvider(host, {
    context: connectionContext,
    initialValue: connection(true),
  });
  new ContextProvider(host, {
    context: statesContext,
    initialValue: { [CAMERA]: createMockEntityState(CAMERA, "idle") },
  });
  const el = document.createElement("hui-image") as HTMLElement & {
    cameraImage?: string;
    cameraView?: string;
    updateComplete: Promise<boolean>;
  };
  el.cameraImage = CAMERA;
  el.cameraView = "auto";
  host.append(el);
  document.body.append(host);
  await el.updateComplete;
  return { el, connectionProvider };
};

const settle = async (el: { updateComplete: Promise<boolean> }) => {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
  await el.updateComplete;
};

const imageSrc = (el: HTMLElement) =>
  el.shadowRoot!.querySelector("img")?.getAttribute("src");

describe("hui-image camera snapshot", () => {
  beforeEach(() => {
    vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("loads the snapshot again after the connection comes back", async () => {
    const { el, connectionProvider } = await mount();
    reportVisible(true);
    await settle(el);
    expect(imageSrc(el)).toContain(`/api/camera_proxy/${CAMERA}`);

    connectionProvider.setValue(connection(false));
    await settle(el);
    expect(imageSrc(el)).toBeUndefined();

    connectionProvider.setValue(connection(true));
    await settle(el);
    reportVisible(true);
    await settle(el);
    expect(imageSrc(el)).toContain(`/api/camera_proxy/${CAMERA}`);
  });
});
