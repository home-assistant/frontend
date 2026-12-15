import type { CallWS } from "../../types";

type HassioDockerRegistries = Record<string, { username: string }>;

type HassioDockerRegistryCredentials = Record<
  string,
  { username: string; password: string }
>;

export const fetchHassioDockerRegistries = async (
  callWS: CallWS
): Promise<{ registries: HassioDockerRegistries }> =>
  callWS({
    type: "supervisor/api",
    endpoint: `/docker/registries`,
    method: "get",
  });

export const addHassioDockerRegistry = async (
  callWS: CallWS,
  data: HassioDockerRegistryCredentials
) => {
  await callWS({
    type: "supervisor/api",
    endpoint: `/docker/registries`,
    method: "post",
    data,
  });
};

export const removeHassioDockerRegistry = async (
  callWS: CallWS,
  registry: string
) => {
  await callWS({
    type: "supervisor/api",
    endpoint: `/docker/registries/${registry}`,
    method: "delete",
  });
};
