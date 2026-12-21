export const getCalendarEventTitle = (
  title: string | null | undefined,
  fallback: string
): string => (title?.trim() ? title : fallback);
