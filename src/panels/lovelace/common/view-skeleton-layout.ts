/* Where a dashboard view's cards and badges were last time it loaded, so
   while the dashboard's config loads again, a skeleton can show them where
   they'll be. Views lay out differently at other widths, so each width is
   remembered on its own. */

import { widthKey } from "../../../components/skeleton/skeleton-sizes";
import { HuiCard } from "../cards/hui-card";

const STORAGE_KEY = "skeletonViewLayouts";

/* The most recently shown are kept, the oldest dropped: a few kilobytes each */
const MAX_LAYOUTS = 30;

/* More than fill the first two screens isn't worth keeping */
const MAX_BLOCKS = 100;

const KINDS = ["card", "badge", "heading"] as const;

export type ViewSkeletonBlockKind = (typeof KINDS)[number];

export interface ViewSkeletonBlock {
  kind: ViewSkeletonBlockKind;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ViewSkeletonLayout {
  /* How tall the view was, as far as the blocks reach */
  height: number;
  blocks: ViewSkeletonBlock[];
}

/* Stored as [kind, x, y, width, height] to keep it small */
type StoredBlock = [number, number, number, number, number];

let layouts: Map<string, StoredBlock[]> | undefined;

const isStoredBlock = (block: unknown): block is StoredBlock =>
  Array.isArray(block) &&
  block.length === 5 &&
  block.every((value) => Number.isFinite(value)) &&
  KINDS[block[0]] !== undefined;

const loadLayouts = (): Map<string, StoredBlock[]> => {
  if (layouts) {
    return layouts;
  }

  const read = new Map<string, StoredBlock[]>();
  layouts = read;

  try {
    const stored: unknown = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) ?? "{}"
    );

    if (stored instanceof Object && !Array.isArray(stored)) {
      Object.entries(stored).forEach(([key, blocks]) => {
        if (Array.isArray(blocks) && blocks.every(isStoredBlock)) {
          read.set(key, blocks);
        }
      });
    }
  } catch {
    // Unreadable layouts are only lost hints
  }

  return read;
};

/* A loaded view scrolls the document, but the loading screen scrolls inside
   itself, so only the view loses width to the document's scrollbar. It's
   given back, so both look up the same width. */
const layoutWidthKey = (key: string, width: number) =>
  widthKey(
    key,
    width + window.innerWidth - document.documentElement.clientWidth
  );

export const rememberedViewLayout = (
  key: string,
  width: number
): ViewSkeletonLayout | undefined => {
  const stored = loadLayouts().get(layoutWidthKey(key, width));

  if (!stored?.length) {
    return undefined;
  }

  const blocks = stored.map(([kind, x, y, blockWidth, height]) => ({
    kind: KINDS[kind],
    x,
    y,
    width: blockWidth,
    height,
  }));

  return {
    height: Math.max(...blocks.map((block) => block.y + block.height)),
    blocks,
  };
};

export const rememberViewLayout = (
  keys: string[],
  width: number,
  blocks: ViewSkeletonBlock[]
) => {
  const stored = loadLayouts();

  const value = blocks.map((block): StoredBlock => [
    KINDS.indexOf(block.kind),
    block.x,
    block.y,
    block.width,
    block.height,
  ]);

  keys.forEach((key) => {
    const entryKey = layoutWidthKey(key, width);
    // Moved to the end, as the most recently shown
    stored.delete(entryKey);
    stored.set(entryKey, value);
  });

  while (stored.size > MAX_LAYOUTS) {
    const [oldest] = stored.keys();
    stored.delete(oldest);
  }

  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(Object.fromEntries(stored))
    );
  } catch {
    // Private mode or full storage: the dashboard just shows a spinner
  }
};

/* The outermost cards and badges in a view, through shadow roots: a stack's
   own cards are part of the stack's block */
const findBlockElements = (node: Element | ShadowRoot): Element[] =>
  [...node.children].flatMap((child) =>
    child.localName === "hui-card" || child.localName === "hui-badge"
      ? [child]
      : [
          ...(child.shadowRoot ? findBlockElements(child.shadowRoot) : []),
          ...findBlockElements(child),
        ]
  );

/* Cards and badges are inline, and browsers differ in what they measure for
   an inline element around blocks, so the overlay inside, which holds the
   card or badge, is measured instead */
const measuredElement = (element: Element): Element =>
  element.querySelector(":scope > ha-skeleton-overlay") ?? element;

/**
 * The elements whose size is a view's cards and badges, to watch for changes
 * inside a view that leave the view's own size alone.
 */
export const viewBlockElements = (view: Element): Element[] =>
  findBlockElements(view).map(measuredElement);

/**
 * Read where the cards and badges in a view are, relative to `origin`, the
 * top left corner of the area the view is drawn in, down to `maxHeight`.
 */
export const readViewLayout = (
  view: Element,
  origin: { x: number; y: number },
  maxHeight: number
): ViewSkeletonBlock[] =>
  findBlockElements(view)
    .map((element): ViewSkeletonBlock => {
      const rect = measuredElement(element).getBoundingClientRect();

      const kind: ViewSkeletonBlockKind = !(element instanceof HuiCard)
        ? "badge"
        : element.config?.type === "heading"
          ? "heading"
          : "card";

      return {
        kind,
        x: Math.round(rect.left - origin.x),
        y: Math.round(rect.top - origin.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
    })
    // Hidden ones, such as a card a condition hides, have no size
    .filter(
      (block) => block.width > 0 && block.height > 0 && block.y < maxHeight
    )
    .slice(0, MAX_BLOCKS);
