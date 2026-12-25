// Every id in rendered markdown starts with this, like on GitHub, so it can't
// clash with the ids of the page around it
export const USER_CONTENT_PREFIX = "user-content-";

export const userContentId = (id: string) =>
  id.startsWith(USER_CONTENT_PREFIX) ? id : `${USER_CONTENT_PREFIX}${id}`;
