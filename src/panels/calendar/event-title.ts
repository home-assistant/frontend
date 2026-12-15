import { normalizeCalendarUntitledEventLabel } from "../../data/calendar";

export const getCalendarEventTitle = (
  title: string | null | undefined,
  fallback: string,
  customLabel?: unknown
): string =>
  title?.trim()
    ? title
    : (normalizeCalendarUntitledEventLabel(customLabel) ?? fallback);
