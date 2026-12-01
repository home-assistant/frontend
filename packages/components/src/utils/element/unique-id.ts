let counter = 0;

/** An id that is unique within the page, for linking elements with ARIA. */
export const uniqueId = (prefix: string): string => {
  counter += 1;
  return `${prefix}-${counter}`;
};
