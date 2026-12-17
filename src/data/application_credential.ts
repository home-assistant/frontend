import type { HomeAssistant } from "../types";

export interface ApplicationCredentialsDomainConfig {
  description_placeholders?: Record<string, string>;
}

export interface ApplicationCredentialsConfig {
  domains: string[];
  integrations: Record<string, ApplicationCredentialsDomainConfig>;
}

export interface ApplicationCredentialsConfigEntry {
  application_credentials_id?: string;
}

export interface ApplicationCredential {
  id: string;
  domain: string;
  client_id: string;
  client_secret: string;
  name?: string;
  auth_domain?: string;
}

export const fetchApplicationCredentialsConfig = async (
  callWS: HomeAssistant["callWS"]
) =>
  callWS<ApplicationCredentialsConfig>({
    type: "application_credentials/config",
  });

export const fetchApplicationCredentialsConfigEntry = async (
  callWS: HomeAssistant["callWS"],
  configEntryId: string
) =>
  callWS<ApplicationCredentialsConfigEntry>({
    type: "application_credentials/config_entry",
    config_entry_id: configEntryId,
  });

export const fetchApplicationCredentials = async (
  callWS: HomeAssistant["callWS"]
) =>
  callWS<ApplicationCredential[]>({
    type: "application_credentials/list",
  });

export const createApplicationCredential = async (
  callWS: HomeAssistant["callWS"],
  domain: string,
  clientId: string,
  clientSecret: string,
  name?: string
) =>
  callWS<ApplicationCredential>({
    type: "application_credentials/create",
    domain,
    client_id: clientId,
    client_secret: clientSecret,
    name,
  });

export const deleteApplicationCredential = async (
  callWS: HomeAssistant["callWS"],
  applicationCredentialsId: string
) =>
  callWS<undefined>({
    type: "application_credentials/delete",
    application_credentials_id: applicationCredentialsId,
  });
