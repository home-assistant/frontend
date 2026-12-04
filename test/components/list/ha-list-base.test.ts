import { afterEach, describe, expect, it, vi } from "vitest";
import "../../../src/components/item/ha-list-item-base";
import "../../../src/components/item/ha-list-item-button";
import type { HaListItemBase } from "../../../src/components/item/ha-list-item-base";
import "../../../src/components/list/ha-list-base";
import type { HaListBase } from "../../../src/components/list/ha-list-base";

const renderList = async (count: number) => {
  const list = document.createElement("ha-list-base");
  const items = Array.from({ length: count }, () => {
    const item = document.createElement("ha-list-item-base");
    item.interactive = true;
    list.appendChild(item);
    return item;
  });
  document.body.appendChild(list);
  await list.updateComplete;
  await Promise.all(items.map((item) => item.updateComplete));
  return { list, items };
};

const setDisabled = async (items: HaListItemBase[], disabled: boolean) => {
  items.forEach((item) => {
    item.disabled = disabled;
  });
  await Promise.all(items.map((item) => item.updateComplete));
  // Let the batched list update run
  await Promise.resolve();
};

describe("ha-list-base", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("follows rows that change their focusability", async () => {
    const { list, items } = await renderList(3);
    expect(items.map((item) => item.tabIndex)).toEqual([0, -1, -1]);

    const update = vi.spyOn(list as HaListBase, "updateListItems");

    // Rows removed while all are disabled, like during a delete
    await setDisabled(items, true);
    items[0].remove();
    await Promise.resolve();
    expect(items.map((item) => item.hasAttribute("tabindex"))).toEqual([
      false,
      false,
      false,
    ]);

    update.mockClear();
    await setDisabled(items.slice(1), false);
    expect(update).toHaveBeenCalledTimes(1);
    expect(items.slice(1).map((item) => item.tabIndex)).toEqual([0, -1]);
  });

  it("moves the Tab stop off an active row that gets disabled", async () => {
    const { items } = await renderList(2);

    await setDisabled([items[0]], true);
    expect(items[0].hasAttribute("tabindex")).toBe(false);
    expect(items[1].tabIndex).toBe(0);
  });

  // Screen readers announce the focused element, so button rows must put
  // focus on their inner button, not on the list item around it
  it("puts the Tab stop and focus on the inner control of button rows", async () => {
    const list = document.createElement("ha-list-base");
    const rows = [0, 1].map(() => {
      const row = document.createElement("ha-list-item-button");
      list.appendChild(row);
      return row;
    });
    document.body.appendChild(list);
    await list.updateComplete;
    await Promise.all(rows.map((row) => row.updateComplete));

    const controls = rows.map((row) =>
      row.shadowRoot!.querySelector<HTMLElement>("#item")!
    );
    // A negative tabindex on a host takes the row out of the Tab order with
    // everything in it, so only the other rows have one
    expect(rows.map((row) => row.getAttribute("tabindex"))).toEqual([
      null,
      "-1",
    ]);
    expect(controls.map((control) => control.tabIndex)).toEqual([0, -1]);
    // Tab follows the DOM, so the control comes before controls in the start
    // slot, like a play button
    expect(rows[0].shadowRoot!.querySelector(".base")!.firstElementChild).toBe(
      controls[0]
    );

    list.focus();
    expect(rows[0].shadowRoot!.activeElement).toBe(controls[0]);

    const click = vi.fn();
    rows[0].addEventListener("click", click);
    controls[0].dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        code: "Enter",
        bubbles: true,
        composed: true,
      })
    );
    expect(click).toHaveBeenCalledTimes(1);

    // A held key repeats, and the native button would click on every repeat
    const repeat = new KeyboardEvent("keydown", {
      key: "Enter",
      code: "Enter",
      repeat: true,
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    controls[0].dispatchEvent(repeat);
    expect(repeat.defaultPrevented).toBe(true);
    expect(click).toHaveBeenCalledTimes(1);

    controls[0].dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "ArrowDown",
        code: "ArrowDown",
        bubbles: true,
        composed: true,
      })
    );
    await rows[1].updateComplete;
    expect(rows[1].shadowRoot!.activeElement).toBe(controls[1]);
    expect(controls.map((control) => control.tabIndex)).toEqual([-1, 0]);
    expect(rows.map((row) => row.getAttribute("tabindex"))).toEqual([
      "-1",
      null,
    ]);
  });

  it("sets the ARIA of button rows on the inner control", async () => {
    const row = document.createElement("ha-list-item-button");
    const aria = {
      "aria-label": "Living room",
      "aria-current": "page",
      "aria-expanded": "true",
      "aria-keyshortcuts": "Alt+ArrowUp Alt+ArrowDown",
    };
    Object.entries(aria).forEach(([name, value]) =>
      row.setAttribute(name, value)
    );
    document.body.appendChild(row);
    await row.updateComplete;

    // The inner control has focus, so screen readers announce its ARIA
    const control = row.shadowRoot!.querySelector("#item")!;
    Object.entries(aria).forEach(([name, value]) =>
      expect(control.getAttribute(name)).toBe(value)
    );
  });
});
