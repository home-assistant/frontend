/**
 * A lightweight outline of the block structure of a YAML document: which keys
 * and list items exist, how they nest, and where they are.
 *
 * The YAML editor uses it to know where the cursor is while the user types.
 * The Lezer YAML tree is not enough for that: it gives no usable node after
 * `key: ` or on an empty indented line, which are exactly the places where
 * completions are wanted. The outline is built from indentation, line by line,
 * so a half-typed line still lands in the right mapping.
 *
 * Only block style is outlined. Flow collections and multi-line scalars are
 * kept as the raw value text of their key or item.
 */

/** A key of a block mapping. */
export interface YamlOutlineEntry {
  kind: "entry";
  /** The key, without quotes. */
  key: string;
  keyFrom: number;
  keyTo: number;
  /** The value on the key's own line, without comment. Empty if none. */
  value: string;
  valueFrom: number;
  valueTo: number;
  /** Whether the colon is followed by a space or the end of the line. */
  separated: boolean;
  /**
   * A key that is still being typed, without its colon. Only set for the
   * cursor line.
   */
  partial?: boolean;
  /** The block mapping or sequence on the following lines. */
  child?: YamlOutlineNode;
  parent: YamlOutlineMapping;
}

/** An item of a block sequence. */
export interface YamlOutlineItem {
  kind: "item";
  dashFrom: number;
  /** The scalar on the item's own line, without comment. Empty if none. */
  value: string;
  valueFrom: number;
  valueTo: number;
  /** The block mapping or sequence held by the item. */
  child?: YamlOutlineNode;
  parent: YamlOutlineSequence;
}

export interface YamlOutlineMapping {
  kind: "mapping";
  col: number;
  entries: YamlOutlineEntry[];
  /** The key or item holding the mapping, undefined at the root. */
  owner?: YamlOutlineEntry | YamlOutlineItem;
}

export interface YamlOutlineSequence {
  kind: "sequence";
  col: number;
  items: YamlOutlineItem[];
  owner?: YamlOutlineEntry | YamlOutlineItem;
}

export type YamlOutlineNode = YamlOutlineMapping | YamlOutlineSequence;

export type YamlOutlineToken = YamlOutlineEntry | YamlOutlineItem;

export interface YamlOutline {
  root?: YamlOutlineNode;
  /** Every key and item, in document order. */
  tokens: YamlOutlineToken[];
  /**
   * The last key or item on the cursor line, when parsed with a cursor.
   * Undefined when the cursor is not at a key or item, such as inside a
   * multi-line scalar.
   */
  cursorToken?: YamlOutlineToken;
}

export interface YamlOutlineCursor {
  /** Zero-based line of the cursor. */
  line: number;
  /** Column of the cursor on that line. */
  col: number;
}

const last = <T>(items: readonly T[]): T | undefined => items[items.length - 1];

const QUOTED_DOUBLE_KEY = /^"((?:[^"\\]|\\.)*)"[ \t]*:(?=[ \t]|$)/;
const QUOTED_SINGLE_KEY = /^'((?:[^']|'')*)'[ \t]*:(?=[ \t]|$)/;
const PLAIN_KEY = /^([^\s#'"[\]{}|>&*!%@`,][^#]*?)[ \t]*:(?=[ \t]|$)/;
// What can be typed as the start of a key before its colon.
const PARTIAL_KEY = /^[^\s:#'"[\]{}|>&*!%@`,]*$/;
// A value that holds only an anchor or tag still leaves room for a block
// value on the next lines.
const PROPERTIES_ONLY = /^(?:[&!]\S*(?:\s+|$))*$/;

/**
 * Remove a trailing comment, leaving `#` inside quotes and inside plain
 * scalars alone.
 */
export const stripYamlComment = (text: string): string => {
  let quote: '"' | "'" | undefined;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quote === '"') {
      if (char === "\\") {
        i++;
      } else if (char === '"') {
        quote = undefined;
      }
    } else if (quote === "'") {
      if (char === "'") {
        if (text[i + 1] === "'") {
          i++;
        } else {
          quote = undefined;
        }
      }
    } else if (char === '"' || char === "'") {
      if (i === 0 || /[\s[{,]/.test(text[i - 1])) {
        quote = char;
      }
    } else if (char === "#" && (i === 0 || /\s/.test(text[i - 1]))) {
      return text.slice(0, i).trimEnd();
    }
  }
  return text.trimEnd();
};

/** The text of a scalar without its quotes. */
export const unquoteYamlScalar = (text: string): string => {
  if (text.length >= 2 && text[0] === '"' && text.endsWith('"')) {
    return text.slice(1, -1).replace(/\\(.)/g, "$1");
  }
  if (text.length >= 2 && text[0] === "'" && text.endsWith("'")) {
    return text.slice(1, -1).replace(/''/g, "'");
  }
  return text;
};

/** The scalars of a one-line flow sequence such as `[a, "b"]`. */
export const splitYamlFlowSequence = (
  text: string
): { text: string; offset: number }[] => {
  if (!text.startsWith("[")) return [];
  const end = text.endsWith("]") ? text.length - 1 : text.length;
  const result: { text: string; offset: number }[] = [];
  let start = 1;
  let quote: string | undefined;
  for (let i = 1; i <= end; i++) {
    const char = text[i];
    // Commas inside quotes don't separate items.
    if (quote && i < end) {
      if (char === "\\" && quote === '"') {
        i++;
      } else if (char === quote) {
        quote = undefined;
      }
    } else if (
      i < end &&
      (char === '"' || char === "'") &&
      !text.slice(start, i).trim()
    ) {
      quote = char;
    } else if (i === end || char === ",") {
      const raw = text.slice(start, i);
      const trimmedStart = raw.length - raw.trimStart().length;
      const value = raw.trim();
      if (value) {
        result.push({ text: value, offset: start + trimmedStart });
      }
      start = i + 1;
    }
  }
  return result;
};

const isEmptyValue = (value: string) => PROPERTIES_ONLY.test(value);

const leadingSpaces = (text: string) => text.length - text.trimStart().length;

interface ParsedKey {
  key: string;
  length: number;
}

const parseKey = (rest: string): ParsedKey | undefined => {
  let match = QUOTED_DOUBLE_KEY.exec(rest);
  if (match) {
    return { key: match[1].replace(/\\(.)/g, "$1"), length: match[0].length };
  }
  match = QUOTED_SINGLE_KEY.exec(rest);
  if (match) {
    return { key: match[1].replace(/''/g, "'"), length: match[0].length };
  }
  match = PLAIN_KEY.exec(rest);
  if (match) {
    return { key: match[1], length: match[0].length };
  }
  return undefined;
};

/**
 * Build the outline of a YAML document.
 *
 * With a cursor, the cursor line is cut at the cursor, and `cursorToken`
 * tells what is being typed there: a key (`partial` while it has no colon
 * yet), the value of a key, or a list item.
 */
export const parseYamlOutline = (
  lines: readonly string[],
  cursor?: YamlOutlineCursor
): YamlOutline => {
  const outline: YamlOutline = { tokens: [] };
  const stack: YamlOutlineNode[] = [];
  // Lines deeper than this column belong to a scalar that started above.
  let scalarCol: number | undefined;
  let lineFrom = 0;

  const lastOf = (node: YamlOutlineNode): YamlOutlineToken | undefined =>
    node.kind === "mapping" ? last(node.entries) : last(node.items);

  // Attach a new block node to the key or item it belongs to.
  const adopt = (node: YamlOutlineNode) => {
    const top = last(stack);
    const owner = top ? lastOf(top) : undefined;
    if (owner) {
      node.owner = owner;
      if (!owner.child) {
        owner.child = node;
      }
    } else if (!outline.root) {
      outline.root = node;
    }
    stack.push(node);
  };

  const mappingAt = (col: number): YamlOutlineMapping => {
    while (stack.length) {
      const top = last(stack)!;
      // A compact sequence (items at the column of its key) ends at the
      // next key on that column.
      if (top.col > col || (top.kind === "sequence" && top.col === col)) {
        stack.pop();
      } else {
        break;
      }
    }
    const top = last(stack);
    if (top?.kind === "mapping" && top.col === col) {
      return top;
    }
    const mapping: YamlOutlineMapping = { kind: "mapping", col, entries: [] };
    adopt(mapping);
    return mapping;
  };

  const sequenceAt = (col: number): YamlOutlineSequence => {
    while (stack.length && last(stack)!.col > col) {
      stack.pop();
    }
    const top = last(stack);
    if (top?.kind === "sequence" && top.col === col) {
      return top;
    }
    const sequence: YamlOutlineSequence = { kind: "sequence", col, items: [] };
    if (top?.kind === "mapping" && top.col === col) {
      // A compact sequence: its items sit at the column of its key.
      const owner = last(top.entries);
      if (owner) {
        sequence.owner = owner;
        owner.child ??= sequence;
      }
      stack.push(sequence);
    } else {
      adopt(sequence);
    }
    return sequence;
  };

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const fullText = lines[lineIndex];
    const from = lineFrom;
    lineFrom += fullText.length + 1;

    const isCursorLine = cursor?.line === lineIndex;
    const text = isCursorLine ? fullText.slice(0, cursor.col) : fullText;
    const indent = leadingSpaces(text);

    if (isCursorLine && indent === text.length) {
      // An empty line, or only indentation before the cursor: a key is about
      // to be typed at the cursor column.
      if (scalarCol !== undefined && cursor.col > scalarCol) {
        continue;
      }
      scalarCol = undefined;
      const mapping = mappingAt(cursor.col);
      const entry: YamlOutlineEntry = {
        kind: "entry",
        key: "",
        keyFrom: from + cursor.col,
        keyTo: from + cursor.col,
        value: "",
        valueFrom: from + cursor.col,
        valueTo: from + cursor.col,
        separated: false,
        partial: true,
        parent: mapping,
      };
      mapping.entries.push(entry);
      outline.tokens.push(entry);
      outline.cursorToken = entry;
      continue;
    }

    const content = text.slice(indent);
    if (!content || content.startsWith("#")) {
      continue;
    }
    if (scalarCol !== undefined) {
      if (indent > scalarCol) {
        continue;
      }
      scalarCol = undefined;
    }
    if (indent === 0 && /^(---|\.\.\.)(\s|$)/.test(content)) {
      // A document marker: start over, only the first document is outlined.
      if (outline.root) break;
      continue;
    }

    let col = indent;
    let lastToken: YamlOutlineToken | undefined;

    // Sequence items, possibly nested on one line: `- - value`.
    while (
      text[col] === "-" &&
      (col + 1 === text.length || text[col + 1] === " ")
    ) {
      const sequence = sequenceAt(col);
      const item: YamlOutlineItem = {
        kind: "item",
        dashFrom: from + col,
        value: "",
        valueFrom: from + text.length,
        valueTo: from + text.length,
        parent: sequence,
      };
      sequence.items.push(item);
      outline.tokens.push(item);
      lastToken = item;
      col += 1;
      col += leadingSpaces(text.slice(col));
    }

    const rest = text.slice(col);
    const parsedKey = rest ? parseKey(rest) : undefined;

    if (parsedKey) {
      const mapping = mappingAt(col);
      const afterColon = rest.slice(parsedKey.length);
      const valueOffset = col + parsedKey.length + leadingSpaces(afterColon);
      const value = isCursorLine
        ? text.slice(valueOffset)
        : stripYamlComment(text.slice(valueOffset));
      const keyText = rest.slice(0, parsedKey.length).replace(/[ \t]*:$/, "");
      const entry: YamlOutlineEntry = {
        kind: "entry",
        key: parsedKey.key,
        keyFrom: from + col,
        keyTo: from + col + keyText.length,
        value,
        valueFrom: from + valueOffset,
        valueTo: from + valueOffset + value.length,
        separated: afterColon.length > 0 || !isCursorLine,
        parent: mapping,
      };
      mapping.entries.push(entry);
      outline.tokens.push(entry);
      lastToken = entry;
      if (!isEmptyValue(stripYamlComment(value))) {
        scalarCol = col;
      }
    } else if (isCursorLine && !lastToken && PARTIAL_KEY.test(rest)) {
      // A key being typed, before its colon.
      const mapping = mappingAt(col);
      const entry: YamlOutlineEntry = {
        kind: "entry",
        key: rest,
        keyFrom: from + col,
        keyTo: from + col + rest.length,
        value: "",
        valueFrom: from + col + rest.length,
        valueTo: from + col + rest.length,
        separated: false,
        partial: true,
        parent: mapping,
      };
      mapping.entries.push(entry);
      outline.tokens.push(entry);
      lastToken = entry;
    } else if (lastToken?.kind === "item" && rest) {
      // The scalar of a list item.
      const value = isCursorLine ? rest : stripYamlComment(rest);
      lastToken.value = value;
      lastToken.valueFrom = from + col;
      lastToken.valueTo = from + col + value.length;
      // On the cursor line it can also be the first key of a mapping that goes
      // on below.
      if (
        !isEmptyValue(stripYamlComment(value)) &&
        !(isCursorLine && PARTIAL_KEY.test(rest))
      ) {
        scalarCol = lastToken.dashFrom - from;
      }
    }

    if (isCursorLine) {
      outline.cursorToken = lastToken;
    }
  }

  return outline;
};
