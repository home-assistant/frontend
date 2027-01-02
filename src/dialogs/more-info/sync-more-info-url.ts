import {
  getHistoryState,
  replaceCurrentUrl,
  setRefreshUrl,
} from "../../common/navigate";
import {
  createMoreInfoUrl,
  type CreateMoreInfoUrlData,
} from "../../common/url/more-info-query-params";

export const syncMoreInfoUrl = (
  returnUrl: string,
  data: CreateMoreInfoUrlData
) => {
  // Another dialog may have taken over the entry while More Info loaded.
  if (getHistoryState()?.dialog !== "ha-more-info-dialog") {
    return;
  }
  const url = createMoreInfoUrl(returnUrl, data);
  replaceCurrentUrl(url);
  setRefreshUrl(url);
};
