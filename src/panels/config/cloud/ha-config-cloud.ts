import type { PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { fireEvent } from "../../../common/dom/fire_event";
import { navigate } from "../../../common/navigate";
import type { CloudStatus } from "../../../data/cloud";
import { cancelCloudAutoLogin } from "../../../data/cloud";
import { apiContext } from "../../../data/context";
import type { RouterOptions } from "../../../layouts/hass-router-page";
import { HassRouterPage } from "../../../layouts/hass-router-page";
import type {
  HomeAssistantApi,
  Route,
  ValueChangedEvent,
} from "../../../types";
import "./account/cloud-account";
import "./start/cloud-start";

const LOGGED_IN_URLS = [
  "account",
  "remote",
  "backup",
  "voice-assistants",
  "companion",
  "webrtc",
  "webhooks",
] as const;

const NOT_LOGGED_IN_URLS = [
  "start",
  "login",
  "register",
  "forgot-password",
] as const;

type CloudPage =
  (typeof LOGGED_IN_URLS)[number] | (typeof NOT_LOGGED_IN_URLS)[number];

@customElement("ha-config-cloud")
class HaConfigCloud extends HassRouterPage {
  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @property({ attribute: false }) public cloudStatus!: CloudStatus;

  protected routerOptions: RouterOptions = {
    defaultPage: "start",
    showLoading: true,
    initialLoad: () => this._cloudStatusLoaded,
    // Guard the different pages based on if we're logged in.
    beforeRender: (page: string) => {
      if (this.cloudStatus.logged_in) {
        if (!LOGGED_IN_URLS.some((url) => url === page)) {
          return "account";
        }
        return undefined;
      }

      if (!NOT_LOGGED_IN_URLS.some((url) => url === page)) {
        return "start";
      }

      if (
        page !== "register" &&
        this.cloudStatus.auto_login &&
        !this._autoLoginCancelled
      ) {
        return "register";
      }

      return undefined;
    },
    routes: {
      start: {
        tag: "cloud-start",
      },
      login: {
        tag: "cloud-login-panel",
        load: () => import("./login/cloud-login-panel"),
      },
      register: {
        tag: "cloud-register",
        load: () => import("./register/cloud-register"),
      },
      "forgot-password": {
        tag: "cloud-forgot-password",
        load: () => import("./forgot-password/cloud-forgot-password"),
      },
      account: {
        tag: "cloud-account",
      },
      remote: {
        tag: "cloud-remote-pref",
        load: () => import("./account/cloud-remote-pref"),
      },
      backup: {
        tag: "cloud-backup-pref",
        load: () => import("./account/cloud-backup-pref"),
      },
      "voice-assistants": {
        tag: "cloud-tts-pref",
        load: () => import("./account/cloud-tts-pref"),
      },
      companion: {
        tag: "cloud-companion-pref",
        load: () => import("./account/cloud-companion-pref"),
      },
      webrtc: {
        tag: "cloud-ice-servers-pref",
        load: () => import("./account/cloud-ice-servers-pref"),
      },
      webhooks: {
        tag: "cloud-webhooks",
        load: () => import("./account/cloud-webhooks"),
      },
    } satisfies Record<CloudPage, RouterOptions["routes"][string]>,
  };

  @state() private _flashMessage = "";

  @state() private _loginEmail = "";

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  private _autoLoginCancelled = false;

  private _lastPage = "";

  private _resolveCloudStatusLoaded!: () => void;

  private _cloudStatusLoaded = new Promise<void>((resolve) => {
    this._resolveCloudStatusLoaded = resolve;
  });

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this.addEventListener("cloud-done", (ev) => {
      this._flashMessage = (ev as any).detail.flashMessage;
      navigate("/config/cloud/login");
    });
  }

  protected updated(changedProps: PropertyValues<this>) {
    super.updated(changedProps);

    if (changedProps.has("cloudStatus")) {
      const oldStatus = changedProps.get("cloudStatus") as
        CloudStatus | undefined;
      if (oldStatus === undefined) {
        this._resolveCloudStatusLoaded();
      } else if (oldStatus.logged_in !== this.cloudStatus.logged_in) {
        navigate(this.route.prefix, { replace: true });
      }
    }

    // A flash belongs to the page it was routed to. Cleared here rather than in
    // beforeRender, which runs inside update() where assigning state schedules a
    // second cycle.
    if (this._lastPage === "login" && this._currentPage !== "login") {
      this._flashMessage = "";
    }
    this._lastPage = this._currentPage;
  }

  protected createElement(tag: string) {
    const el = super.createElement(tag);
    el.addEventListener("cloud-email-changed", (ev) => {
      this._loginEmail = (ev as ValueChangedEvent<string>).detail.value;
    });
    el.addEventListener("flash-message-changed", (ev) => {
      this._flashMessage = (ev as ValueChangedEvent<string>).detail.value;
    });
    el.addEventListener("cloud-cancel-auto-login", () => {
      this._autoLoginCancelled = true;
      this._cancelAutoLogin();
    });
    el.addEventListener("cloud-auto-login-started", () => {
      this._autoLoginCancelled = false;
    });
    return el;
  }

  private async _cancelAutoLogin() {
    try {
      await cancelCloudAutoLogin(this._api.callWS);
    } catch (_err) {
      // Both callers are fire-and-forget navigations with nowhere to report
      // this; the refresh below still reconciles whatever the backend kept.
    } finally {
      fireEvent(this, "ha-refresh-cloud-status");
    }
  }

  protected updatePageEl(el) {
    // We are not going to update if the current page if we are not logged in
    // and the current page requires being logged in. Happens when we log out.
    if (
      this.cloudStatus &&
      !this.cloudStatus.logged_in &&
      LOGGED_IN_URLS.some((url) => url === this._currentPage)
    ) {
      return;
    }

    el.email = this._loginEmail;
    el.isWide = this.isWide;
    el.narrow = this.narrow;
    el.cloudStatus = this.cloudStatus;
    el.flashMessage = this._flashMessage;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-cloud": HaConfigCloud;
  }
}
