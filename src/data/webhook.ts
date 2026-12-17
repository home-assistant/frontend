import type { HomeAssistant } from "../types";

export interface Webhook {
  webhook_id: string;
  domain: string;
  name: string;
  local_only: boolean;
  allowed_methods: string[];
}
export interface WebhookError {
  code: number;
  message: string;
}

export const fetchWebhooks = (
  callWS: HomeAssistant["callWS"]
): Promise<Webhook[]> =>
  callWS({
    type: "webhook/list",
  });

export const isActiveCloudWebhook = (hook: Webhook): boolean =>
  !hook.local_only &&
  (hook.domain !== "mobile_app" || hook.name !== "Deleted Webhook");
