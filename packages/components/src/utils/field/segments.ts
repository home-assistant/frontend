interface SegmentBase {
  /** Key of the value, unique in the field. */
  key: string;
  /** Accessible name, like "Hours". */
  label: string;
}

/** A segment for a number, typed digit by digit. */
export interface NumberSegment extends SegmentBase {
  type: "number";
  min: number;
  /** Without it, there is no limit, and typing never moves on by itself. */
  max?: number;
  /** Largest number typing waits for, when it accepts more than `max`. */
  typeMax?: number;
  /** Number End goes to, when it isn't `max`. */
  end?: number;
  /** Shows zeros in front up to this many digits. */
  pad: number;
  /** Text next to the number, like "h". */
  unit?: { text: string; before: boolean };
}

/** A segment that switches between two texts, like AM and PM. */
export interface ToggleSegment extends SegmentBase {
  type: "toggle";
  /** The texts of the values 0 and 1. */
  texts: [string, string];
  /** What screen readers say instead of the texts, like "Minus" for "−". */
  names?: [string, string];
  /** Characters that pick the value 0 or 1, also typed in other segments. */
  keys: [string[], string[]];
  /** The value while none is set. Without it, the segment can be empty. */
  default?: 0 | 1;
}

export type Segment = NumberSegment | ToggleSegment;

/** Values by segment key. A toggle has 0 or 1. */
export type SegmentValues = Record<string, number | undefined>;

// The zeros of the digits people can type instead of 0-9: Arabic, Persian,
// Devanagari, Bengali and full width
const ZEROS = [0x0660, 0x06f0, 0x0966, 0x09e6, 0xff10];

/** Turns digits of other scripts into 0-9. */
export const latinDigits = (text: string): string =>
  Array.from(text, (char) => {
    const code = char.codePointAt(0)!;
    const zero = ZEROS.find((start) => code >= start && code < start + 10);
    return zero === undefined ? char : String(code - zero);
  }).join("");

/**
 * Reads the digits typed in a segment so far. `done` when no further digit
 * fits, so the focus can move on: 7 is a complete hour, 1 can become 12.
 */
export const readDigits = (
  digits: string,
  { max, typeMax = max }: Pick<NumberSegment, "max" | "typeMax">
): { digits: string; value: number; done: boolean } => {
  if (typeMax === undefined) {
    const kept = digits.slice(0, 6);
    return { digits: kept, value: Number(kept), done: false };
  }
  const length = String(typeMax).length;
  // A digit that doesn't fit anymore starts over
  const kept =
    digits.length > length || Number(digits) > typeMax
      ? digits.slice(-1)
      : digits;
  const value = Number(kept);
  return {
    digits: kept,
    value,
    done: kept.length === length || value * 10 > typeMax,
  };
};

/** One step up or down, from the last number on to the first. */
export const stepNumber = (
  { min, max = Infinity }: Pick<NumberSegment, "min" | "max">,
  value: number | undefined,
  direction: 1 | -1
): number => {
  if (value === undefined) {
    return direction > 0 || max === Infinity ? min : max;
  }
  const next = value + direction;
  if (next > max) {
    return min;
  }
  if (next < min) {
    return max === Infinity ? min : max;
  }
  return next;
};
