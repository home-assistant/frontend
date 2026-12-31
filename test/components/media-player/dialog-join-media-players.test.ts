import { ContextProvider } from "@lit/context";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  apiContext,
  entitiesContext,
  internationalizationContext,
  statesContext,
} from "../../../src/data/context";
import { MediaPlayerEntityFeature } from "../../../src/data/media-player";
import "../../../src/components/media-player/dialog-join-media-players";

// The dialog's own logic is under test, not the elements it renders.
vi.mock("../../../src/components/ha-alert", () => ({}));
vi.mock("../../../src/components/ha-button", () => ({}));
vi.mock("../../../src/components/ha-dialog", () => ({}));
vi.mock("../../../src/components/ha-dialog-footer", () => ({}));
vi.mock("../../../src/components/ha-dialog-header", () => ({}));
vi.mock(
  "../../../src/components/media-player/ha-media-player-toggle",
  () => ({})
);

const ENTITY_ID = "media_player.living";
const KITCHEN = "media_player.kitchen";
const BEDROOM = "media_player.bedroom";
const OFFICE = "media_player.office";
// In the group, but not a player the dialog lists
const UNLISTED = "media_player.unlisted";

const stateFor = (entity_id: string, group_members?: string[]) => ({
  entity_id,
  state: "playing",
  attributes: {
    supported_features: MediaPlayerEntityFeature.GROUPING,
    group_members,
  },
});

const statesWithMembers = (members: string[]) =>
  ({
    [ENTITY_ID]: stateFor(ENTITY_ID, members),
    [KITCHEN]: stateFor(KITCHEN, members),
    [BEDROOM]: stateFor(BEDROOM),
    [OFFICE]: stateFor(OFFICE),
  }) as never;

let hosts: HTMLElement[] = [];

const mount = async (
  callService = vi.fn().mockResolvedValue({}),
  members = [ENTITY_ID, KITCHEN]
) => {
  const ids = [ENTITY_ID, KITCHEN, BEDROOM, OFFICE];

  const host = document.createElement("div");
  new ContextProvider(host, {
    context: internationalizationContext,
    initialValue: { localize: (key: string) => key } as never,
  });
  new ContextProvider(host, {
    context: apiContext,
    initialValue: { callService } as never,
  });
  new ContextProvider(host, {
    context: entitiesContext,
    initialValue: Object.fromEntries(
      ids.map((entity_id) => [entity_id, { entity_id, platform: "demo" }])
    ) as never,
  });
  const states = new ContextProvider(host, {
    context: statesContext,
    initialValue: statesWithMembers(members),
  });

  const dialog = document.createElement("dialog-join-media-players");
  host.append(dialog);
  document.body.append(host);
  hosts.push(host);
  await dialog.updateComplete;
  dialog.showDialog({ entityId: ENTITY_ID });
  await dialog.updateComplete;

  const row = (entityId: string) =>
    [...dialog.shadowRoot!.querySelectorAll("ha-media-player-toggle")].find(
      (toggle) => toggle.entityId === entityId
    )!;

  const rowOrder = () =>
    [...dialog.shadowRoot!.querySelectorAll("ha-media-player-toggle")].map(
      (toggle) => toggle.entityId
    );

  // Waits for the running call to finish
  const settle = async () => {
    await vi.waitFor(() =>
      expect(
        dialog.shadowRoot!.querySelector(".content")!.getAttribute("aria-busy")
      ).toBe("false")
    );
    await dialog.updateComplete;
  };

  const flip = async (entityId: string, checked: boolean) => {
    const toggle = row(entityId);
    toggle.checked = checked;
    toggle.dispatchEvent(new Event("change"));
    await dialog.updateComplete;
  };

  const setMembers = async (newMembers: string[]) => {
    states.setValue(statesWithMembers(newMembers));
    await dialog.updateComplete;
  };

  return { dialog, row, rowOrder, flip, settle, setMembers, callService };
};

describe("dialog-join-media-players", () => {
  afterEach(() => {
    hosts.forEach((host) => host.remove());
    hosts = [];
  });

  // Sonos, HEOS, and MusicCast drop members that aren't sent when the target
  // isn't the group leader.
  it("sends every member when joining a speaker", async () => {
    const { flip, settle, callService } = await mount();

    await flip(BEDROOM, true);
    await settle();

    expect(callService).toHaveBeenCalledExactlyOnceWith(
      "media_player",
      "join",
      { group_members: [KITCHEN, BEDROOM] },
      { entity_id: ENTITY_ID }
    );
  });

  it("joins through the group leader when opened on a follower", async () => {
    const { flip, settle, callService } = await mount(undefined, [
      KITCHEN,
      ENTITY_ID,
    ]);

    await flip(BEDROOM, true);
    await settle();

    expect(callService).toHaveBeenCalledExactlyOnceWith(
      "media_player",
      "join",
      { group_members: [ENTITY_ID, BEDROOM] },
      { entity_id: KITCHEN }
    );
  });

  it("lists the group first with its leader on top and marked", async () => {
    const { row, rowOrder } = await mount(undefined, [KITCHEN, ENTITY_ID]);

    expect(rowOrder()).toEqual([KITCHEN, ENTITY_ID, BEDROOM, OFFICE]);
    expect(rowOrder().filter((id) => row(id).leader)).toEqual([KITCHEN]);
  });

  it("unjoins the leader when it is switched off", async () => {
    const { flip, settle, callService } = await mount(undefined, [
      KITCHEN,
      ENTITY_ID,
    ]);

    await flip(KITCHEN, false);
    await settle();

    expect(callService).toHaveBeenCalledExactlyOnceWith(
      "media_player",
      "unjoin",
      {},
      { entity_id: KITCHEN }
    );
  });

  it("lets the opened player leave its group", async () => {
    const { flip, settle, row, callService } = await mount();

    expect(row(ENTITY_ID).disabled).toBe(false);
    await flip(ENTITY_ID, false);
    await settle();

    expect(callService).toHaveBeenCalledExactlyOnceWith(
      "media_player",
      "unjoin",
      {},
      { entity_id: ENTITY_ID }
    );
  });

  it("locks the opened player while it is alone", async () => {
    const { row, rowOrder } = await mount(undefined, [ENTITY_ID]);

    expect(rowOrder()[0]).toBe(ENTITY_ID);
    expect(row(ENTITY_ID).checked).toBe(true);
    expect(row(ENTITY_ID).disabled).toBe(true);
    expect(row(ENTITY_ID).leader).toBe(false);
  });

  it("unjoins the speaker that was switched off", async () => {
    const { flip, settle, callService } = await mount();

    await flip(KITCHEN, false);
    await settle();

    expect(callService).toHaveBeenCalledExactlyOnceWith(
      "media_player",
      "unjoin",
      {},
      { entity_id: KITCHEN }
    );
  });

  it("keeps members the dialog doesn't list when selecting all", async () => {
    const { dialog, settle, callService } = await mount(undefined, [
      ENTITY_ID,
      KITCHEN,
      UNLISTED,
    ]);

    dialog
      .shadowRoot!.querySelector<HTMLElement>('[slot="actionItems"]')!
      .click();
    await dialog.updateComplete;
    await settle();

    expect(callService).toHaveBeenCalledExactlyOnceWith(
      "media_player",
      "join",
      { group_members: [KITCHEN, UNLISTED, BEDROOM, OFFICE] },
      { entity_id: ENTITY_ID }
    );
  });

  it("follows group changes made while it is open", async () => {
    const { row, setMembers } = await mount();

    await setMembers([ENTITY_ID, BEDROOM]);

    expect(row(KITCHEN).checked).toBe(false);
    expect(row(KITCHEN).showVolume).toBe(false);
    expect(row(BEDROOM).checked).toBe(true);
    expect(row(BEDROOM).showVolume).toBe(true);
  });

  // The integration often updates the state before the call returns
  it("follows a group change that arrives before the call returns", async () => {
    let finish!: () => void;
    const callService = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        })
    );
    const { flip, settle, row, setMembers } = await mount(callService as never);

    await flip(ENTITY_ID, false);
    await setMembers([ENTITY_ID]);
    finish();
    await settle();

    expect(row(ENTITY_ID).checked).toBe(true);
    expect(row(ENTITY_ID).disabled).toBe(true);
    expect(row(KITCHEN).checked).toBe(false);
  });

  // The leader stays first in group_members until its state updates
  it("joins through a remaining member after the leader left", async () => {
    const { flip, settle, callService } = await mount();

    await flip(ENTITY_ID, false);
    await settle();
    await flip(BEDROOM, true);
    await settle();

    expect(callService).toHaveBeenLastCalledWith(
      "media_player",
      "join",
      { group_members: [BEDROOM] },
      { entity_id: KITCHEN }
    );
  });

  // Music Assistant's group players list only their members
  it("leads the group when the player isn't in its own members", async () => {
    const { flip, settle, row, rowOrder, callService } = await mount(
      undefined,
      [KITCHEN, OFFICE]
    );

    expect(rowOrder()).toEqual([ENTITY_ID, KITCHEN, OFFICE, BEDROOM]);
    expect(row(ENTITY_ID).leader).toBe(true);
    expect(row(ENTITY_ID).disabled).toBe(true);
    expect(row(KITCHEN).checked).toBe(true);
    expect(row(KITCHEN).disabled).toBe(false);

    await flip(BEDROOM, true);
    await settle();

    expect(callService).toHaveBeenCalledExactlyOnceWith(
      "media_player",
      "join",
      { group_members: [KITCHEN, OFFICE, BEDROOM] },
      { entity_id: ENTITY_ID }
    );
  });

  // Disabling the switch during the call would drop keyboard focus
  it("ignores switches flipped during a call without disabling them", async () => {
    let finish!: () => void;
    const callService = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        })
    );
    const { flip, settle, row } = await mount(callService as never);

    await flip(BEDROOM, true);
    expect(row(BEDROOM).disabled).toBe(false);
    await flip(OFFICE, true);

    expect(row(OFFICE).checked).toBe(false);
    expect(row(OFFICE).disabled).toBe(false);
    expect(callService).toHaveBeenCalledOnce();
    finish();
    await settle();
  });

  it("keeps focus on a row when the rows reorder", async () => {
    const { dialog, row, rowOrder, setMembers } = await mount();
    // Office joins and moves above Bedroom. Lit does that by moving Bedroom.
    const bedroom = row(BEDROOM);
    bedroom.tabIndex = 0;
    bedroom.focus();

    // Browsers drop focus from an element that is moved, jsdom doesn't
    const insertBefore = Node.prototype.insertBefore;
    const spy = vi
      .spyOn(Node.prototype, "insertBefore")
      .mockImplementation(function <T extends Node>(
        this: Node,
        node: T,
        child: Node | null
      ): T {
        if (node instanceof HTMLElement && node.isConnected) {
          node.blur();
        }
        return insertBefore.call(this, node, child) as T;
      });
    try {
      await setMembers([ENTITY_ID, KITCHEN, OFFICE]);
    } finally {
      spy.mockRestore();
    }

    expect(rowOrder()).toEqual([ENTITY_ID, KITCHEN, OFFICE, BEDROOM]);
    expect(dialog.shadowRoot!.activeElement).toBe(bedroom);
  });

  // Some integrations return without an error when nothing changed
  it("goes back to the real group when a call changes nothing", async () => {
    const { flip, settle, row } = await mount();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      await flip(BEDROOM, true);
      await settle();
      expect(row(BEDROOM).checked).toBe(true);

      vi.advanceTimersByTime(5000);
      await row(BEDROOM).updateComplete;
      await settle();

      expect(row(BEDROOM).checked).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the switches when the group changes after a call", async () => {
    const { flip, settle, row, setMembers } = await mount();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      await flip(BEDROOM, true);
      await settle();
      await setMembers([ENTITY_ID, KITCHEN, BEDROOM]);

      vi.advanceTimersByTime(5000);
      await settle();

      expect(row(BEDROOM).checked).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("restores the real members and shows the error on failure", async () => {
    const callService = vi.fn().mockRejectedValue(new Error("Offline"));
    const { dialog, flip, settle, row } = await mount(callService);

    await flip(BEDROOM, true);
    await settle();

    expect(row(BEDROOM).checked).toBe(false);
    expect(row(KITCHEN).checked).toBe(true);
    expect(dialog.shadowRoot!.querySelector("ha-alert")?.textContent).toContain(
      "Offline"
    );
  });

  it("sends nothing until a call from a closed dialog finishes", async () => {
    let fail!: (err: Error) => void;
    const callService = vi.fn(
      () =>
        new Promise<void>((_resolve, reject) => {
          fail = reject;
        })
    );
    const { dialog, flip, settle, row } = await mount(callService as never);

    await flip(BEDROOM, true);
    dialog
      .shadowRoot!.querySelector("ha-dialog")!
      .dispatchEvent(new Event("closed"));
    await dialog.updateComplete;
    dialog.showDialog({ entityId: ENTITY_ID });
    await dialog.updateComplete;

    await flip(OFFICE, true);
    expect(row(OFFICE).checked).toBe(false);
    expect(callService).toHaveBeenCalledOnce();
    fail(new Error("Offline"));
    await settle();
    expect(row(KITCHEN).checked).toBe(true);
    expect(row(BEDROOM).checked).toBe(false);
    // The error belongs to the dialog that was closed
    expect(dialog.shadowRoot!.querySelector("ha-alert")).toBeNull();
  });
});
