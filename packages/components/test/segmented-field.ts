import type { SegmentedFieldBase } from "../src/utils/field/segmented-field-base";

/** Renders a field made of segments, with helpers to use it like a person. */
export const mountSegmentedField = async <T extends SegmentedFieldBase>(
  tag: string,
  markup: string
) => {
  document.body.innerHTML = markup;
  const field = document.querySelector(tag) as unknown as T;
  const root = field.shadowRoot!;
  // Validity is read after a render and can cause one more
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      // eslint-disable-next-line no-await-in-loop
      await field.updateComplete;
    }
  };
  await settle();
  const segments = () =>
    Array.from(root.querySelectorAll<HTMLElement>(".segment"));
  const events: string[] = [];
  for (const name of ["input", "change"]) {
    field.addEventListener(name, () => events.push(`${name}:${field.value}`));
  }
  return {
    field,
    segments,
    settle,
    events,
    texts: () =>
      segments().map((element) =>
        element instanceof HTMLInputElement
          ? element.value
          : element.textContent!.trim()
      ),
    active: () => segments().indexOf(root.activeElement as HTMLElement),
    error: () =>
      root.querySelector(".error:not(.screen-reader-only)")?.textContent.trim(),
    // Replaces the selection like a browser does for each key
    type: async (keys: string) => {
      for (const key of keys) {
        const input = root.activeElement as HTMLInputElement;
        input.setRangeText(
          key,
          input.selectionStart!,
          input.selectionEnd!,
          "end"
        );
        input.dispatchEvent(
          new InputEvent("input", { bubbles: true, composed: true })
        );
        // eslint-disable-next-line no-await-in-loop
        await settle();
      }
    },
    // jsdom has no ClipboardEvent
    paste: async (text: string) => {
      root.activeElement!.dispatchEvent(
        Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
          clipboardData: { getData: () => text },
        })
      );
      await settle();
    },
    press: async (key: string) => {
      root.activeElement!.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })
      );
      await settle();
    },
  };
};
