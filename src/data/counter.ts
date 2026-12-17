import type { HomeAssistantApi } from "../types";

export interface Counter {
  id: string;
  name: string;
  icon?: string;
  initial?: number;
  restore?: boolean;
  minimum?: number | null;
  maximum?: number | null;
  step?: number;
}

export interface CounterMutableParams {
  name: string;
  icon: string;
  initial: number;
  restore: boolean;
  minimum: number;
  maximum: number;
  step: number;
}

export const fetchCounter = (callWS: HomeAssistantApi["callWS"]) =>
  callWS<Counter[]>({ type: "counter/list" });

export const createCounter = (
  callWS: HomeAssistantApi["callWS"],
  values: CounterMutableParams
) =>
  callWS<Counter>({
    type: "counter/create",
    ...values,
  });

export const updateCounter = (
  callWS: HomeAssistantApi["callWS"],
  id: string,
  updates: Partial<CounterMutableParams>
) =>
  callWS<Counter>({
    type: "counter/update",
    counter_id: id,
    ...updates,
  });

export const deleteCounter = (callWS: HomeAssistantApi["callWS"], id: string) =>
  callWS({
    type: "counter/delete",
    counter_id: id,
  });
