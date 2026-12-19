import { ContextProvider } from "@lit/context";
import {
  getEntityStatesStore,
  type HassEntityStates,
  type HassEntityState,
} from "home-assistant-js-websocket";
import {
  applyThemesOnElement,
  invalidateThemeCache,
} from "../common/dom/apply_themes_on_element";
import { fireEvent } from "../common/dom/fire_event";
import { computeDeviceName } from "../common/entity/compute_device_name";
import { computeEntityNameDisplayWithoutContext } from "../common/entity/compute_entity_name_display";
import { computeFormatFunctions } from "../common/translations/entity-state";
import { computeLocalize } from "../common/translations/localize";
import {
  apiContext,
  areasContext,
  configContext,
  connectionContext,
  devicesContext,
  entitiesContext,
  entityStatesHubContext,
  floorsContext,
  formattersContext,
  internationalizationContext,
  registriesContext,
  servicesContext,
  statesContext,
  uiContext,
} from "../data/context";
import { EntityStatesHub } from "../state/entity-states-hub";
import { updateHassGroups } from "../data/context/updateContext";
import type { IconCategory } from "../data/icons";
import type { EntityRegistryDisplayEntry } from "../data/entity/entity_registry";
import { evaluateConditionsLocally } from "../common/condition/evaluate-locally";
import {
  isLogicalCondition,
  logicalChildren,
} from "../common/condition/translate";
import type { VisibilityCondition } from "../panels/lovelace/common/validate-condition";
import {
  DateFormat,
  FirstWeekday,
  NumberFormat,
  TimeFormat,
  TimeZone,
} from "../data/translation";
import { translationMetadata } from "../resources/translations-metadata";
import type {
  HomeAssistant,
  Resources,
  ThemeSettings,
  ValuePart,
} from "../types";
import { getLocalLanguage, getTranslation } from "../util/common-translation";
import { demoConfig } from "./demo_config";
import { demoPanels } from "./demo_panels";
import { demoServices } from "./demo_services";
import { ENTITY_COMPONENT_ICONS } from "./entity_component_icons";
import { getEntity } from "./entities/registry";
import type { MockBaseEntity } from "./entities/base-entity";
import type { EntityInput } from "./entities/types";

const ensureArray = <T>(val: T | T[]): T[] =>
  Array.isArray(val) ? val : [val];

// Core's `not` passes when none of its conditions pass, and the frontend's
// unless all of them pass, so each `not` gets one `or` of its conditions
const withCoreNot = (condition: VisibilityCondition): VisibilityCondition => {
  if (!isLogicalCondition(condition) || condition.conditions === undefined) {
    return condition;
  }

  const conditions = logicalChildren(condition).map(withCoreNot);

  return {
    ...condition,
    conditions:
      condition.condition === "not"
        ? [{ condition: "or", conditions }]
        : conditions,
  };
};

type MockServiceCallback = (
  data: Record<string, any> | undefined,
  target: Record<string, any> | undefined,
  hass: MockHomeAssistant
) => any;

type MockRestCallback = (
  hass: MockHomeAssistant,
  method: string,
  path: string,
  parameters: Record<string, any> | undefined
) => any;

interface MockGetIconsMessage {
  type: "frontend/get_icons";
  category: IconCategory;
  integration?: string;
}

export interface MockHomeAssistant extends HomeAssistant {
  mockEntities: any;
  updateHass(obj: Partial<MockHomeAssistant>);
  updateStates(newStates: HassEntityStates);
  addEntities(entities: EntityInput | EntityInput[], replace?: boolean);
  // Recomputes the format functions, such as after the areas change.
  updateFormatFunctions(): Promise<void>;
  updateTranslations(fragment: null | string, language?: string);
  addTranslations(translations: Record<string, string>, language?: string);
  mockWS<T extends (...args) => any = any>(
    type: string,
    callback: (
      msg: any,
      hass: MockHomeAssistant,
      onChange?: (response: any) => void
    ) => Awaited<ReturnType<T>>
  );
  mockAPI(path: string | RegExp, callback: MockRestCallback);
  // Registers a service that answers with data, for `callService(..., true)`.
  mockService(domain: string, service: string, callback: MockServiceCallback);
  // Register a loader that is run (once) the first time an unmocked WS command
  // or REST path matching `shouldLoad` is received, allowing mocks to be
  // code-split into a dynamically imported chunk. The loader registers the
  // missing mocks; the command is then retried.
  mockLazyLoad(
    shouldLoad: (commandOrPath: string) => boolean,
    loader: () => Promise<unknown>
  );
  mockEvent(event);
  mockTheme(
    theme: Record<string, unknown> | null,
    selectedTheme?: ThemeSettings
  );
  formatEntityState(stateObj: HassEntityState, state?: string): string;
  formatEntityStateToParts(
    stateObj: HassEntityState,
    state?: string
  ): ValuePart[];
  formatEntityAttributeValue(
    stateObj: HassEntityState,
    attribute: string,
    value?: any
  ): string;
  formatEntityAttributeValueToParts(
    stateObj: HassEntityState,
    attribute: string,
    value?: any
  ): ValuePart[];
  formatEntityAttributeName(
    stateObj: HassEntityState,
    attribute: string
  ): string;
}

export const provideHass = (
  elements,
  overrideData: Partial<HomeAssistant> = {},
  setHassProperty = false,
  // Provide the grouped Lit contexts (registries, internationalization, api,
  // connection, ui, config, formatters) that the real app's root element
  // provides via `contextMixin`. On by default so that any standalone hass root
  // (e.g. a gallery demo) automatically feeds context-consuming components the
  // same way the real app does, instead of each demo wiring up a partial set by
  // hand. Pass `false` for hosts that already provide these contexts themselves
  // via `contextMixin` (the full app shell — `ha-demo`, `ha-test`), to avoid
  // registering duplicate providers on the same element.
  provideContexts = true
): MockHomeAssistant => {
  elements = ensureArray(elements);
  // Can happen because we store sidebar, more info etc on hass.
  const baseEl = () => elements[0];
  const hass = (): MockHomeAssistant => baseEl().hass;

  const contextProviders = provideContexts
    ? {
        registries: new ContextProvider(baseEl(), {
          context: registriesContext,
        }),
        internationalization: new ContextProvider(baseEl(), {
          context: internationalizationContext,
        }),
        api: new ContextProvider(baseEl(), { context: apiContext }),
        connection: new ContextProvider(baseEl(), {
          context: connectionContext,
        }),
        ui: new ContextProvider(baseEl(), { context: uiContext }),
        config: new ContextProvider(baseEl(), { context: configContext }),
        formatters: new ContextProvider(baseEl(), {
          context: formattersContext,
        }),
      }
    : undefined;

  // The individual (non-grouped) contexts that contextMixin also provides.
  // Components such as ha-area-picker / ha-entity-picker consume these directly
  // (e.g. `Object.values(areas)`), so they must be provided alongside the
  // grouped contexts or those components throw once they render.
  const singleContextProviders = provideContexts
    ? {
        states: new ContextProvider(baseEl(), { context: statesContext }),
        services: new ContextProvider(baseEl(), { context: servicesContext }),
        entities: new ContextProvider(baseEl(), { context: entitiesContext }),
        devices: new ContextProvider(baseEl(), { context: devicesContext }),
        areas: new ContextProvider(baseEl(), { context: areasContext }),
        floors: new ContextProvider(baseEl(), { context: floorsContext }),
      }
    : undefined;

  const updateContextProviders = (newHass: HomeAssistant) => {
    if (contextProviders) {
      (
        Object.keys(contextProviders) as (keyof typeof contextProviders)[]
      ).forEach((group) => {
        const provider = contextProviders[group];
        provider.setValue(
          (updateHassGroups[group] as (h: HomeAssistant, v?: any) => any)(
            newHass,
            provider.value
          )
        );
      });
    }
    if (singleContextProviders) {
      (
        Object.keys(
          singleContextProviders
        ) as (keyof typeof singleContextProviders)[]
      ).forEach((key) => {
        (singleContextProviders[key] as ContextProvider<any>).setValue(
          newHass[key]
        );
      });
    }
  };

  const wsCommands = {};
  const restResponses: [string | RegExp, MockRestCallback][] = [];

  // Services that answer with data, keyed by "<domain>.<service>". Without one
  // registered, a call that asks for a response gets none and callers that read
  // it straight back throw.
  const serviceMocks: Record<string, MockServiceCallback> = {};
  const context = { id: "mock-context", user_id: null, parent_id: null };

  // Optional loader to lazily register mocks on first matching unmocked command.
  let lazyMatcher: ((commandOrPath: string) => boolean) | undefined;
  let lazyLoader: (() => Promise<unknown>) | undefined;
  let lazyLoaderPromise: Promise<unknown> | undefined;
  const ensureLazyLoaded = () => {
    if (!lazyLoaderPromise) {
      lazyLoaderPromise = lazyLoader!();
    }
    return lazyLoaderPromise;
  };
  const eventListeners: Record<string, ((event) => void)[]> = {};
  // Checks each subscribed condition again, for when the states change.
  const conditionChecks = new Set<() => void>();
  const entities = {};
  let localResources: Resources = {};

  async function updateTranslations(
    fragment: null | string,
    language?: string
  ) {
    const lang = language || getLocalLanguage();
    const translation = await getTranslation(fragment, lang);
    await addTranslations(translation.data, lang);
    updateFormatFunctions();
  }

  async function addTranslations(
    translations: Record<string, string>,
    language?: string
  ) {
    const lang = language || getLocalLanguage();
    const base = baseEl();
    const baseHasResources = Object.prototype.hasOwnProperty.call(
      base,
      "__resources"
    );
    let resources: Resources;
    if (baseHasResources) {
      resources = base.__resources as Resources;
    } else {
      resources = localResources;
    }
    resources = {
      [lang]: {
        ...resources[lang],
        ...translations,
      },
    };
    if (baseHasResources) {
      base.__resources = resources;
    } else {
      localResources = resources;
    }

    hass().updateHass({
      localize: await computeLocalize(elements[0], lang, resources),
    });
    fireEvent(window, "translations-updated");
  }

  function updateStates(newStates: HassEntityStates) {
    hass().updateHass({
      states: { ...hass().states, ...newStates },
    });
  }

  async function updateFormatFunctions() {
    const {
      formatEntityState,
      formatEntityStateToParts,
      formatEntityAttributeName,
      formatEntityAttributeValue,
      formatEntityAttributeValueToParts,
      formatEntityName,
    } = await computeFormatFunctions(
      hass().localize,
      hass().locale,
      hass().config,
      hass().entities,
      hass().devices,
      hass().areas,
      hass().floors
    );
    hass().updateHass({
      formatEntityState,
      formatEntityStateToParts,
      formatEntityAttributeName,
      formatEntityAttributeValue,
      formatEntityAttributeValueToParts,
      formatEntityName,
    });
  }

  // Like Core, an entity of a device has only its own name, which follows the
  // name of the device in its friendly name. An entity named like its device
  // has no name of its own.
  const registryName = (
    ent: MockBaseEntity
  ): Pick<EntityRegistryDisplayEntry, "name" | "has_entity_name"> => {
    const friendlyName: string | undefined =
      ent.attributes.friendly_name || undefined;
    const device = ent.deviceId ? hass().devices[ent.deviceId] : undefined;
    const deviceName = device ? computeDeviceName(device) : undefined;

    if (
      !deviceName ||
      !friendlyName ||
      (friendlyName !== deviceName &&
        !friendlyName.startsWith(`${deviceName} `))
    ) {
      return { name: friendlyName };
    }

    return {
      name: friendlyName.slice(deviceName.length).trim() || undefined,
      has_entity_name: true,
    };
  };

  function addEntities(
    newEntities: EntityInput | EntityInput[],
    replace = false
  ) {
    if (replace) {
      // Drop the old mock entities too, so that services cannot bring them back.
      for (const entityId of Object.keys(entities)) {
        delete entities[entityId];
      }
    }

    const states = {};

    // A new object, so that registry consumers see the change
    const registry: HomeAssistant["entities"] = replace
      ? {}
      : { ...hass().entities };
    ensureArray(newEntities).forEach((input) => {
      const ent = getEntity(input);
      ent.hass = hass();
      entities[ent.entityId] = ent;
      states[ent.entityId] = ent.toState();

      const name = registryName(ent);
      registry[ent.entityId] = {
        entity_id: ent.entityId,
        ...name,
        icon: undefined,
        platform: ent.platform ?? "demo",
        labels: [],
        area_id: ent.areaId,
        device_id: ent.deviceId,
        // Only follow the device when its name was split off, so a friendly
        // name that doesn't start with it is shown as it is
        next_name_part: ent.areaId
          ? "area"
          : name.has_entity_name
            ? "device"
            : undefined,
      } satisfies EntityRegistryDisplayEntry;
    });
    hass().updateHass({
      entities: registry,
      states: replace ? states : { ...hass().states, ...states },
    });

    updateFormatFunctions();
  }

  function mockAPI(path, callback) {
    restResponses.push([path, callback]);
  }

  mockAPI(/states\/.+/, (_method, path, parameters) => {
    const entityId = path.slice(7);
    if (!entityId.includes(".")) {
      return;
    }
    addEntities({
      entity_id: entityId,
      state: parameters.state,
      attributes: parameters.attributes,
    });
  });

  const localLanguage = getLocalLanguage();
  const noop = () => undefined;
  const auth = {
    data: {
      hassUrl: location.origin,
    },
  } as any;

  const mockConnection = {
    // The map reads the URL of Home Assistant from here
    options: { auth },
    addEventListener: noop,
    removeEventListener: noop,
    sendMessage: (msg) => {
      const callback = wsCommands[msg.type];

      if (callback) {
        callback(msg, hass());
      } else {
        // eslint-disable-next-line
        console.error(`Unknown WS command: ${msg.type}`);
      }
    },
    sendMessagePromise: async (msg) => {
      let callback = wsCommands[msg.type];
      if (!callback && lazyMatcher?.(msg.type)) {
        await ensureLazyLoaded();
        callback = wsCommands[msg.type];
      }
      return callback
        ? callback(msg, hass())
        : Promise.reject({
            code: "command_not_mocked",
            message: `WS Command ${msg.type} is not implemented in provide_hass.`,
          });
    },
    subscribeMessage: async (onChange, msg) => {
      let callback = wsCommands[msg.type];
      if (!callback && lazyMatcher?.(msg.type)) {
        await ensureLazyLoaded();
        callback = wsCommands[msg.type];
      }
      return callback
        ? callback(msg, hass(), onChange)
        : Promise.reject({
            code: "command_not_mocked",
            message: `WS Command ${msg.type} is not implemented in provide_hass.`,
          });
    },
    subscribeEvents: async (
      // @ts-ignore
      callback,
      event
    ) => {
      if (!(event in eventListeners)) {
        eventListeners[event] = [];
      }
      eventListeners[event].push(callback);
      return () => {
        eventListeners[event] = eventListeners[event].filter(
          (cb) => cb !== callback
        );
      };
    },
    suspendReconnectUntil: noop,
    suspend: noop,
    ping: noop,
    socket: {
      readyState: WebSocket.OPEN,
    },
    // Must be >= 2022.4.0 so getEntityStatesStore uses subscribe_entities
    // instead of falling back to unmocked get_states.
    haVersion: `${new Date().getFullYear()}.${new Date().getMonth() + 1}.0`,
  } as any;

  const hassObj: MockHomeAssistant = {
    // Home Assistant properties
    auth,
    connection: mockConnection,
    connected: true,
    states: {},
    config: demoConfig,
    themes: {
      default_theme: "default",
      default_dark_theme: null,
      themes: {},
      darkMode: false,
      theme: "default",
    },
    selectedTheme: {
      theme: "default",
      dark: false,
    },
    panels: demoPanels,
    services: demoServices,
    user: {
      credentials: [],
      id: "abcd",
      is_admin: true,
      is_owner: true,
      mfa_modules: [],
      name: "Demo User",
    },
    panelUrl: "lovelace",
    systemData: {
      default_panel: "lovelace",
    },
    language: localLanguage,
    selectedLanguage: localLanguage,
    locale: {
      language: localLanguage,
      number_format: NumberFormat.language,
      time_format: TimeFormat.language,
      date_format: DateFormat.language,
      time_zone: TimeZone.local,
      first_weekday: FirstWeekday.language,
    },
    localize: () => "",

    translationMetadata: translationMetadata as any,
    async loadBackendTranslation() {
      return hass().localize;
    },
    dockedSidebar: "auto",
    vibrate: true,
    debugConnection: false,
    kioskMode: false,
    suspendWhenHidden: false,
    // @ts-ignore
    async callService(domain, service, data, target, _notify, returnResponse) {
      const mock = serviceMocks[`${domain}.${service}`];
      if (mock) {
        const response = await mock(data, target, hass());
        return returnResponse ? { context, response } : { context };
      }
      const entityIds =
        data && "entity_id" in data ? data.entity_id : target?.entity_id;
      // The service data is optional, but the entities read straight from it.
      const serviceData = data ?? {};
      if (entityIds) {
        // eslint-disable-next-line
        console.log("Entity service call", domain, service, serviceData);
        await Promise.all(
          ensureArray(entityIds).map((ent) =>
            entities[ent]?.handleService(domain, service, serviceData)
          )
        );
      } else {
        // eslint-disable-next-line
        console.log("unmocked callService", domain, service, serviceData);
      }
      return { context };
    },
    async callApi(method, path, parameters) {
      const findResponse = () =>
        restResponses.find(([resPath]) =>
          typeof resPath === "string" ? path === resPath : resPath.test(path)
        );

      let response = findResponse();
      if (!response && lazyMatcher?.(path)) {
        await ensureLazyLoaded();
        response = findResponse();
      }

      return response
        ? response[1](hass(), method, path, parameters)
        : Promise.reject(`API Mock for ${path} is not implemented`);
    },
    // Mocks return a plain body; wrap it so callers can stream it like a fetch
    // Response. Callbacks may return a Response themselves to set headers.
    async callApiRaw(method, path, parameters, headers) {
      const result = await hassObj.callApi<any>(
        method,
        path,
        parameters,
        headers
      );
      return result instanceof Response ? result : new Response(result);
    },
    hassUrl: (path?) => path,
    fetchWithAuth: () => Promise.reject("Not implemented"),
    sendWS: (msg) => hassObj.connection.sendMessage(msg),
    callWS: (msg) => hassObj.connection.sendMessagePromise(msg),

    // Mock stuff
    mockEntities: entities,
    updateHass(obj: Partial<MockHomeAssistant>) {
      const newHass = { ...hass(), ...obj };
      elements.forEach((el) => {
        el.hass = newHass;
      });
      updateContextProviders(newHass);
    },
    updateStates,
    updateTranslations,
    addTranslations,
    loadFragmentTranslation: async (fragment: string) => {
      await updateTranslations(fragment);
      return hass().localize;
    },
    addEntities,
    updateFormatFunctions,
    mockWS(type, callback) {
      wsCommands[type] = callback;
    },
    mockLazyLoad(shouldLoad, loader) {
      lazyMatcher = shouldLoad;
      lazyLoader = loader;
    },
    mockAPI,
    mockService(domain, service, callback) {
      serviceMocks[`${domain}.${service}`] = callback;
    },
    mockEvent(event) {
      (eventListeners[event] || []).forEach((fn) => {
        fn(event);
      });
    },
    mockTheme(theme, selectedTheme) {
      invalidateThemeCache();
      selectedTheme ??= {
        theme: theme ? "fake-data" : "default",
        dark: false,
      };
      const themeName = selectedTheme.theme;
      const darkMode =
        selectedTheme.dark ??
        matchMedia("(prefers-color-scheme: dark)").matches;
      hass().updateHass({
        selectedTheme,
        themes: {
          ...hass().themes,
          darkMode,
          theme: themeName,
          themes: theme ? { [themeName]: theme as any } : {},
        },
      });
      const { themes } = hass();
      applyThemesOnElement(
        document.documentElement,
        themes,
        themeName,
        { ...selectedTheme, dark: darkMode },
        true
      );
    },
    areas: {},
    devices: {},
    entities: {},
    floors: {},
    formatEntityState: (stateObj, state) =>
      (state !== null ? state : stateObj.state) ?? "",
    formatEntityStateToParts: (stateObj, state) => [
      {
        type: "value",
        value: (state !== null ? state : stateObj.state) ?? "",
      },
    ],
    formatEntityAttributeName: (_stateObj, attribute) => attribute,
    // Formatters return strings: Intl.ListFormat and others reject numbers.
    formatEntityAttributeValue: (stateObj, attribute, value) =>
      String(value ?? stateObj.attributes[attribute] ?? ""),
    formatEntityAttributeValueToParts: (stateObj, attribute, value) => [
      {
        type: "value",
        value: value !== null ? value : (stateObj.attributes[attribute] ?? ""),
      },
    ],
    formatEntityName: computeEntityNameDisplayWithoutContext,
    ...overrideData,
  };

  hassObj.mockWS("frontend/get_icons", ({ category }: MockGetIconsMessage) => ({
    resources: category === "entity_component" ? ENTITY_COMPONENT_ICONS : {},
  }));

  // Core answers the visibility conditions of cards and rows that depend on
  // states. Here they are checked against the mock states, as the frontend
  // does itself before Core answers, and again each time the states change.
  // A condition only Core can check, such as a template, gets an error, so
  // a `not` around it can't show the card.
  hassObj.mockWS(
    "subscribe_condition",
    ({ condition }: { condition: VisibilityCondition }, _hass, onChange) => {
      const check = () => {
        const result = evaluateConditionsLocally(
          [withCoreNot(condition)],
          hass(),
          {}
        );

        onChange?.(
          result === undefined
            ? {
                error: {
                  code: "not_supported",
                  message: "The demo can't check this condition",
                },
              }
            : { result }
        );
      };

      conditionChecks.add(check);
      check();

      return () => conditionChecks.delete(check);
    }
  );

  const toCompressedState = (stateObj: HassEntityState) => {
    const lc = Date.parse(stateObj.last_changed) / 1000 || 0;
    return {
      s: stateObj.state,
      a: stateObj.attributes ?? {},
      c: stateObj.context ?? context,
      lc,
      lu: Date.parse(stateObj.last_updated) / 1000 || lc,
    };
  };

  let syncedStates: HassEntityStates = {};
  const entityStateSubscribers = new Set<(updates: unknown) => void>();

  hassObj.mockWS("subscribe_entities", (_msg, currentHass, onChange) => {
    const current = (currentHass ?? hassObj).states ?? {};
    const a: Record<string, ReturnType<typeof toCompressedState>> = {};
    for (const [id, stateObj] of Object.entries(current)) {
      if (stateObj) {
        a[id] = toCompressedState(stateObj);
      }
    }
    syncedStates = { ...current };
    if (onChange) {
      entityStateSubscribers.add(onChange);
      onChange({ a });
    }
    return () => {
      if (onChange) {
        entityStateSubscribers.delete(onChange);
      }
    };
  });

  const syncEntityStateSubscribers = (nextStates: HassEntityStates) => {
    if (!entityStateSubscribers.size) {
      return;
    }
    const storeStates = getEntityStatesStore(mockConnection).states;
    let a: Record<string, ReturnType<typeof toCompressedState>> | undefined;
    let r: string[] | undefined;
    for (const [id, next] of Object.entries(nextStates)) {
      // connection-mixin writes the store's reconstructed objects back into
      // hass.states in Demo, so skip entries already matching storeStates.
      if (next && syncedStates[id] !== next && storeStates.get(id) !== next) {
        (a ??= {})[id] = toCompressedState(next);
      }
    }
    for (const id of Object.keys(syncedStates)) {
      if (!Object.prototype.hasOwnProperty.call(nextStates, id)) {
        (r ??= []).push(id);
      }
    }
    syncedStates = { ...nextStates };
    if (!a && !r) {
      return;
    }
    const updates: { a?: typeof a; r?: string[] } = {};
    if (a) {
      updates.a = a;
    }
    if (r) {
      updates.r = r;
    }
    entityStateSubscribers.forEach((cb) => cb(updates));
  };

  if (provideContexts) {
    new ContextProvider(baseEl(), {
      context: entityStatesHubContext,
      initialValue: new EntityStatesHub(getEntityStatesStore(mockConnection)),
    });
  }

  // Check the conditions again after each state update, also when the host
  // passed its own updateHass, as the demo does
  const applyUpdate = hassObj.updateHass;
  hassObj.updateHass = (obj: Partial<MockHomeAssistant>) => {
    applyUpdate(obj);

    if (obj.states) {
      syncEntityStateSubscribers(obj.states);
      conditionChecks.forEach((check) => check());
    }
  };

  // Set hass if required
  if (setHassProperty) {
    elements.forEach((el) => {
      el.hass = hassObj;
    });
  }

  // Update the elements. Note, we call it on hassObj so that if it was
  // overridden (like in the demo), it will still work.
  hassObj.updateHass(hassObj);

  // @ts-ignore
  return hassObj;
};
