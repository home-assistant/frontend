import type { ContextType } from "@lit/context";
import type {
  Connection,
  HassConfig,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators";
import { isComponentLoaded } from "../../common/config/is_component_loaded";
import { consume } from "../../common/decorators/consume";
import type { HASSDomEvent } from "../../common/dom/fire_event";
import { listenMediaQuery } from "../../common/dom/media_query";
import type { CloudStatus } from "../../data/cloud";
import { fetchCloudStatus, subscribeCloudEvents } from "../../data/cloud";
import {
  apiContext,
  configContext,
  connectionContext,
  internationalizationContext,
  uiContext,
} from "../../data/context";
import {
  entityRegistryByEntityId,
  entityRegistryById,
} from "../../data/entity/entity_registry";
import type { RouterOptions } from "../../layouts/hass-router-page";
import { HassRouterPage } from "../../layouts/hass-router-page";
import type { HomeAssistant, HomeAssistantUI, Route } from "../../types";
import { KeyboardShortcutMixin } from "../../mixins/keyboard-shortcut-mixin";
import { navigate } from "../../common/navigate";

declare global {
  // for fire event
  interface HASSDomEvents {
    "ha-refresh-cloud-status": undefined;
  }

  interface GlobalEventHandlersEventMap {
    "ha-refresh-cloud-status": HASSDomEvent<
      HASSDomEvents["ha-refresh-cloud-status"]
    >;
  }
}

const EDITOR_SECTIONS = new Set(["automation", "script", "scene"]);

const findFab = (root: ParentNode): HTMLElement | null => {
  const fab = root.querySelector<HTMLElement>('[slot="fab"]:not(slot)');
  if (fab) {
    return fab.querySelector<HTMLElement>('[slot="trigger"]') ?? fab;
  }
  for (const el of root.querySelectorAll("*")) {
    const found = el.shadowRoot && findFab(el.shadowRoot);
    if (found) {
      return found;
    }
  }
  return null;
};

@customElement("ha-panel-config")
class HaPanelConfig extends KeyboardShortcutMixin(HassRouterPage) {
  private _hass!: HomeAssistant;

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant {
    return this._hass;
  }

  public set hass(hass: HomeAssistant) {
    this._hass = hass;
    const page = this.lastChild as
      (HTMLElement & { hass?: HomeAssistant }) | null;
    if (page?.localName === "ha-config-lovelace") {
      page.hass = hass;
    }
  }

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({
    context: connectionContext,
    subscribe: true,
    transform: ({ connection }) => connection,
  })
  private _connection!: Connection;

  @consume({
    context: configContext,
    subscribe: true,
    transform: ({ config }) => config ?? undefined,
  })
  private _hassConfig?: HassConfig;

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: ({ dockedSidebar }) => dockedSidebar,
  })
  private _dockedSidebar?: HomeAssistantUI["dockedSidebar"];

  protected routerOptions: RouterOptions = {
    defaultPage: "dashboard",
    routes: {
      analytics: {
        tag: "ha-config-section-analytics",
        load: () => import("./core/ha-config-section-analytics"),
      },
      areas: {
        tag: "ha-config-areas",
        load: () => import("./areas/ha-config-areas"),
      },
      "voice-assistants": {
        tag: "ha-config-voice-assistants",
        load: () => import("./voice-assistants/ha-config-voice-assistants"),
      },
      automation: {
        tag: "ha-config-automation",
        load: () => import("./automation/ha-config-automation"),
      },
      backup: {
        tag: "ha-config-backup",
        load: () => import("./backup/ha-config-backup"),
      },
      blueprint: {
        tag: "ha-config-blueprint",
        load: () => import("./blueprint/ha-config-blueprint"),
      },
      tags: {
        tag: "ha-config-tags",
        load: () => import("./tags/ha-config-tags"),
      },
      cloud: {
        tag: "ha-config-cloud",
        load: () => import("./cloud/ha-config-cloud"),
      },
      connectivity: {
        tag: "ha-config-connectivity",
        load: () => import("./connectivity/ha-config-connectivity"),
        waitForReady: true,
      },
      devices: {
        tag: "ha-config-devices",
        load: () => import("./devices/ha-config-devices"),
      },
      system: {
        tag: "ha-config-system-navigation",
        load: () => import("./core/ha-config-system-navigation"),
      },
      tools: {
        tag: "ha-panel-tools",
        load: () => import("./tools/ha-panel-tools"),
        cache: true,
      },
      logs: {
        tag: "ha-config-logs",
        load: () => import("./logs/ha-config-logs"),
      },
      info: {
        tag: "ha-config-info",
        load: () => import("./info/ha-config-info"),
        waitForReady: true,
      },
      // customize was removed in 2021.12, fallback to dashboard
      customize: "dashboard",
      dashboard: {
        tag: "ha-config-dashboard",
        load: () => import("./dashboard/ha-config-dashboard"),
        waitForReady: true,
      },
      entities: {
        tag: "ha-config-entities",
        load: () => import("./entities/ha-config-entities"),
      },
      energy: {
        tag: "ha-config-energy",
        load: () => import("./energy/ha-config-energy"),
      },
      hardware: {
        tag: "ha-config-hardware",
        load: () => import("./hardware/ha-config-hardware"),
      },
      integrations: {
        tag: "ha-config-integrations",
        load: () => import("./integrations/ha-config-integrations"),
        waitForReady: true,
      },
      labels: {
        tag: "ha-config-labels",
        load: () => import("./labels/ha-config-labels"),
      },
      lovelace: {
        tag: "ha-config-lovelace",
        load: () => import("./lovelace/ha-config-lovelace"),
      },
      network: {
        tag: "ha-config-section-network",
        load: () => import("./network/ha-config-section-network"),
      },
      person: {
        tag: "ha-config-person",
        load: () => import("./person/ha-config-person"),
      },
      script: {
        tag: "ha-config-script",
        load: () => import("./script/ha-config-script"),
      },
      scene: {
        tag: "ha-config-scene",
        load: () => import("./scene/ha-config-scene"),
      },
      helpers: {
        tag: "ha-config-helpers",
        load: () => import("./helpers/ha-config-helpers"),
      },
      storage: {
        tag: "ha-config-section-storage",
        load: () => import("./storage/ha-config-section-storage"),
        waitForReady: true,
      },
      updates: {
        tag: "ha-config-section-updates",
        load: () => import("./core/ha-config-section-updates"),
      },
      "radio-frequency": {
        tag: "radio-frequency-config-dashboard-router",
        load: () =>
          import("./integrations/integration-panels/radio_frequency/radio-frequency-config-dashboard-router"),
      },
      repairs: {
        tag: "ha-config-repairs-dashboard",
        load: () => import("./repairs/ha-config-repairs-dashboard"),
      },
      users: {
        tag: "ha-config-users",
        load: () => import("./users/ha-config-users"),
      },
      zone: {
        tag: "ha-config-zone",
        load: () => import("./zone/ha-config-zone"),
      },
      general: {
        tag: "ha-config-section-general",
        load: () => import("./core/ha-config-section-general"),
      },
      labs: {
        tag: "ha-config-labs",
        load: () => import("./labs/ha-config-labs"),
      },
      ai: {
        tag: "ha-config-section-ai",
        load: () => import("./core/ha-config-section-ai"),
      },
      "entity-id-format": {
        tag: "ha-config-section-entity-id-format",
        load: () => import("./core/ha-config-section-entity-id-format"),
      },
      zha: {
        tag: "zha-config-dashboard-router",
        load: () =>
          import("./integrations/integration-panels/zha/zha-config-dashboard-router"),
      },
      lorawan: {
        tag: "lorawan-router",
        load: () =>
          import("./integrations/integration-panels/lorawan/lorawan-router"),
      },
      mqtt: {
        tag: "mqtt-config-router",
        load: () =>
          import("./integrations/integration-panels/mqtt/mqtt-config-router"),
      },
      zwave_js: {
        tag: "zwave_js-config-router",
        load: () =>
          import("./integrations/integration-panels/zwave_js/zwave_js-config-router"),
      },
      matter: {
        tag: "matter-config-panel",
        load: () =>
          import("./integrations/integration-panels/matter/matter-config-panel"),
      },
      thread: {
        tag: "thread-config-dashboard-router",
        load: () =>
          import("./integrations/integration-panels/thread/thread-config-dashboard-router"),
      },
      bluetooth: {
        tag: "bluetooth-config-dashboard-router",
        load: () =>
          import("./integrations/integration-panels/bluetooth/bluetooth-config-dashboard-router"),
      },
      infrared: {
        tag: "infrared-config-dashboard-router",
        load: () =>
          import("./integrations/integration-panels/infrared/infrared-config-dashboard-router"),
      },
      serial: {
        tag: "serial-config-dashboard",
        load: () =>
          import("./integrations/integration-panels/serial/serial-config-dashboard"),
        waitForReady: true,
      },
      modbus: {
        tag: "modbus-config-dashboard",
        load: () =>
          import("./integrations/integration-panels/modbus/modbus-config-dashboard"),
        waitForReady: true,
      },
      dhcp: {
        tag: "dhcp-config-panel",
        load: () =>
          import("./integrations/integration-panels/dhcp/dhcp-config-panel"),
      },
      ssdp: {
        tag: "ssdp-config-panel",
        load: () =>
          import("./integrations/integration-panels/ssdp/ssdp-config-panel"),
      },
      zeroconf: {
        tag: "zeroconf-config-panel",
        load: () =>
          import("./integrations/integration-panels/zeroconf/zeroconf-config-panel"),
      },
      application_credentials: {
        tag: "ha-config-application-credentials",
        load: () =>
          import("./application_credentials/ha-config-application-credentials"),
      },
      apps: {
        tag: "ha-config-apps",
        load: () => import("./apps/ha-config-apps"),
      },
      app: {
        tag: "ha-config-app-dashboard",
        load: () => import("./apps/ha-config-app-dashboard"),
      },
    },
  };

  @state() private _wideSidebar = false;

  @state() private _wide = false;

  @state() private _cloudStatus?: CloudStatus;

  private _listeners: (() => void)[] = [];

  private _unsubCloudEvents?: Promise<UnsubscribeFunc>;

  private _cloudStatusRequestId = 0;

  private _cloudStatusTimeout?: number;

  public connectedCallback() {
    super.connectedCallback();
    this._listeners.push(
      listenMediaQuery("(min-width: 1040px)", (matches) => {
        this._wide = matches;
      })
    );
    this._listeners.push(
      listenMediaQuery("(min-width: 1296px)", (matches) => {
        this._wideSidebar = matches;
      })
    );
    this._listenOnWindow("ha-refresh-cloud-status", () => {
      if (this._cloudLoaded()) {
        this._updateCloudStatus();
      }
    });
    this._listenOnWindow("connection-status", (ev) => {
      if (ev.detail === "connected" && this._cloudLoaded()) {
        this._updateCloudStatus();
        this._subscribeCloudEvents();
      }
    });

    if (this._cloudLoaded()) {
      this._subscribeCloudEvents();
      this._updateCloudStatus();
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    while (this._listeners.length) {
      this._listeners.pop()!();
    }
    this._unsubCloudEvents?.then((unsub) => unsub()).catch(() => undefined);
    this._unsubCloudEvents = undefined;
    this._clearCloudStatusTimeout();
    entityRegistryByEntityId.clear();
    entityRegistryById.clear();
  }

  private _cloudLoaded(): boolean {
    return !!this._hassConfig && isComponentLoaded(this._hassConfig, "cloud");
  }

  private _listenOnWindow<EventName extends keyof GlobalEventHandlersEventMap>(
    type: EventName,
    listener: (ev: GlobalEventHandlersEventMap[EventName]) => void
  ) {
    window.addEventListener(type, listener);
    this._listeners.push(() => window.removeEventListener(type, listener));
  }

  private _subscribeCloudEvents() {
    if (this._unsubCloudEvents || !this._cloudLoaded()) {
      return;
    }

    const subscription = subscribeCloudEvents(this._connection, () => {
      this._updateCloudStatus();
    });
    this._unsubCloudEvents = subscription;

    subscription.catch(() => {
      if (this._unsubCloudEvents === subscription) {
        this._unsubCloudEvents = undefined;
      }
    });
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this._i18n.loadBackendTranslation("title");
    this._i18n.loadBackendTranslation("services");
    this.style.setProperty(
      "--app-header-background-color",
      "var(--sidebar-background-color)"
    );
    this.style.setProperty(
      "--app-header-text-color",
      "var(--sidebar-text-color)"
    );
    this.style.setProperty(
      "--app-header-border-bottom",
      "1px solid var(--divider-color)"
    );
  }

  protected updatePageEl(el) {
    const isWide =
      this._dockedSidebar === "docked" ? this._wideSidebar : this._wide;

    el.route = this.routeTail;
    if (el.localName === "ha-config-lovelace") {
      el.hass = this._hass;
    }
    el.isWide = isWide;
    el.narrow = this.narrow;
    el.cloudStatus = this._cloudStatus;
  }

  protected supportedAltShortcuts(): SupportedShortcuts {
    if (!this.hass?.enableShortcuts) {
      return {};
    }
    return {
      N: () => {
        const [, , section, page] = location.pathname.split("/");
        if (EDITOR_SECTIONS.has(section) && page && page !== "dashboard") {
          return;
        }
        const fab = findFab(this.shadowRoot ?? this) as
          (HTMLElement & { disabled?: boolean; loading?: boolean }) | null;
        if (
          !fab ||
          fab.disabled ||
          fab.loading ||
          fab.hasAttribute("disabled")
        ) {
          return;
        }
        const href = fab.getAttribute("href");
        if (href) {
          navigate(href);
        } else {
          fab.click();
        }
      },
    };
  }

  private async _updateCloudStatus() {
    this._clearCloudStatusTimeout();
    const requestId = ++this._cloudStatusRequestId;
    const status = await fetchCloudStatus(this._api.callWS);

    if (requestId !== this._cloudStatusRequestId || !this.isConnected) {
      return;
    }
    this._cloudStatus = status;

    if (
      // Relayer connecting
      this._cloudStatus.cloud === "connecting" ||
      // Remote connecting
      (this._cloudStatus.logged_in &&
        this._cloudStatus.prefs.remote_enabled &&
        !this._cloudStatus.remote_connected)
    ) {
      this._cloudStatusTimeout = window.setTimeout(
        () => this._updateCloudStatus(),
        5000
      );
    }
  }

  private _clearCloudStatusTimeout() {
    clearTimeout(this._cloudStatusTimeout);
    this._cloudStatusTimeout = undefined;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-panel-config": HaPanelConfig;
  }
}
