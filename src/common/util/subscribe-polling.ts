export const subscribePollingCollection = (
  updateData: () => Promise<void> | void,
  interval: number
) => {
  let timeout: number | undefined;
  let cancelled = false;
  const fetchData = async () => {
    try {
      await updateData();
    } finally {
      if (!cancelled) {
        timeout = window.setTimeout(() => fetchData(), interval);
      }
    }
  };
  fetchData();
  return () => {
    cancelled = true;
    clearTimeout(timeout);
  };
};
