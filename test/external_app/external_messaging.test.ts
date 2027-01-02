import { assert, describe, it, beforeEach } from "vitest";

import {
  ExternalMessaging,
  type EMMessage,
} from "../../src/external_app/external_messaging";

// @ts-ignore
global.__DEV__ = true;

class MockExternalMessaging extends ExternalMessaging {
  public mockSent: EMMessage[] = [];

  protected _sendExternal(msg: EMMessage) {
    this.mockSent.push(msg);
  }
}

describe("ExternalMessaging", () => {
  let bus: MockExternalMessaging;

  beforeEach(() => {
    bus = new MockExternalMessaging();
  });

  it("Send success results", async () => {
    const sendMessageProm = bus.sendMessage({
      type: "config/get",
    });

    assert.equal(bus.mockSent.length, 1);
    assert.deepEqual(bus.mockSent[0], {
      id: 1,
      type: "config/get",
    });

    bus.receiveMessage({
      id: 1,
      type: "result",
      success: true,
      result: {
        hello: "world",
      },
    });

    const result = await sendMessageProm;
    assert.deepEqual(result, {
      hello: "world",
    } as any);
  });

  it("Send fail results", async () => {
    const sendMessageProm = bus.sendMessage({
      type: "config/get",
    });

    bus.receiveMessage({
      id: 1,
      type: "result",
      success: false,
      error: {
        code: "no_auth",
        message: "There is no authentication.",
      },
    });

    try {
      await sendMessageProm;
      assert.fail("Should have raised");
    } catch (err: any) {
      assert.deepEqual(err, {
        code: "no_auth",
        message: "There is no authentication.",
      });
    }
  });

  it("persists native audio preference changes in external config", async () => {
    const attaching = bus.attach();
    window.dispatchEvent(
      new CustomEvent("companion-native-audio-preference-change", {
        detail: {
          preferNativePlayer: true,
          allowRemoteControl: true,
        },
      })
    );
    bus.receiveMessage({
      id: 1,
      type: "result",
      success: true,
      result: {
        nativeAudio: {
          version: 1,
          queue: true,
          remote_control: true,
          prefer_native_player: false,
          allow_remote_control: false,
        },
      },
    });
    await attaching;

    assert.deepEqual(bus.config.nativeAudio, {
      version: 1,
      queue: true,
      remote_control: true,
      prefer_native_player: true,
      allow_remote_control: true,
    });
  });
});
