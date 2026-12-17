import type { HomeAssistantApi } from "../types";

export const weekdays = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

export interface ScheduleDay {
  from: string;
  to: string;
  data?: Record<string, boolean | string | number>;
}

type ScheduleDays = Partial<Record<(typeof weekdays)[number], ScheduleDay[]>>;

export interface Schedule extends ScheduleDays {
  id: string;
  name: string;
  icon?: string;
}

export interface ScheduleMutableParams {
  name: string;
  icon: string;
}

export const fetchSchedule = (callWS: HomeAssistantApi["callWS"]) =>
  callWS<Schedule[]>({ type: "schedule/list" });

export const createSchedule = (
  callWS: HomeAssistantApi["callWS"],
  values: ScheduleMutableParams
) =>
  callWS<Schedule>({
    type: "schedule/create",
    ...values,
  });

export const updateSchedule = (
  callWS: HomeAssistantApi["callWS"],
  id: string,
  updates: Partial<ScheduleMutableParams>
) =>
  callWS<Schedule>({
    type: "schedule/update",
    schedule_id: id,
    ...updates,
  });

export const deleteSchedule = (
  callWS: HomeAssistantApi["callWS"],
  id: string
) =>
  callWS({
    type: "schedule/delete",
    schedule_id: id,
  });

export const getScheduleTime = (date: Date): string =>
  `${("0" + date.getHours()).slice(-2)}:${("0" + date.getMinutes()).slice(-2)}`;
