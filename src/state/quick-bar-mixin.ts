import type { PropertyValues } from "lit";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../common/config/is_component_loaded";
import { canOverrideAlphanumericInput } from "../common/dom/can-override-input";
import type { HASSDomEvent } from "../common/dom/fire_event";
import { mainWindow } from "../common/dom/get_main_window";
import { ShortcutManager } from "../common/keyboard/shortcuts";
import { extractSearchParamsObject } from "../common/url/search-params";
import type { QuickBarSection } from "../dialogs/quick-bar/show-dialog-quick-bar";
import {
  closeQuickBar,
  showQuickBar,
} from "../dialogs/quick-bar/show-dialog-quick-bar";
import { showShortcutsDialog } from "../dialogs/shortcuts/show-shortcuts-dialog";
import { showVoiceCommandDialog } from "../dialogs/voice-command-dialog/show-ha-voice-command-dialog";
import type { Constructor, HomeAssistant } from "../types";
import { storeState } from "../util/ha-pref-storage";
import { showToast } from "../util/toast";
import type { HassElement } from "./hass-element";

declare global {
  interface HASSDomEvents {
    "hass-quick-bar-trigger": KeyboardEvent;
    "hass-enable-shortcuts": HomeAssistant["enableShortcuts"];
  }
}

export default <T extends Constructor<HassElement>>(superClass: T) =>
  class extends superClass {
    private _quickBarOpen = false;

    protected firstUpdated(changedProps: PropertyValues<this>) {
      super.firstUpdated(changedProps);

      this.addEventListener("hass-enable-shortcuts", (ev) => {
        this._updateHass({ enableShortcuts: ev.detail });
        storeState(this.hass!);
      });

      this.addEventListener(
        "show-dialog",
        (ev) => {
          if (
            (ev as HASSDomEvent<HASSDomEvents["show-dialog"]>).detail
              .dialogTag === "ha-quick-bar"
          ) {
            // If quick bar is already open, prevent opening it again
            if (this._quickBarOpen) {
              ev.stopPropagation();
              ev.preventDefault();
              return;
            }
            this._quickBarOpen = true;
          }
        },
        { capture: true }
      );

      this.addEventListener("dialog-closed", (ev) => {
        if (
          (ev as HASSDomEvent<HASSDomEvents["dialog-closed"]>).detail.dialog ===
          "ha-quick-bar"
        ) {
          this._quickBarOpen = false;
        }
      });

      mainWindow.addEventListener("hass-quick-bar-trigger", (ev) => {
        switch (ev.detail.key) {
          case "e":
            this._showQuickBar(ev.detail, "entity");
            break;
          case "c":
            this._showQuickBar(ev.detail, "command");
            break;
          case "d":
            this._showQuickBar(ev.detail, "device");
            break;
          case "m":
            this._createMyLink(ev.detail);
            break;
          case "a":
            this._showVoiceCommandDialog(ev.detail);
            break;
          case "?":
            this._showShortcutDialog(ev.detail);
        }
      });

      this._registerShortcut();
    }

    protected updated(changedProperties: PropertyValues<this>): void {
      super.updated(changedProperties);

      if (
        changedProperties.has("hass") &&
        changedProperties.get("hass")?.user !== this.hass?.user
      ) {
        this._registerShortcut();
      }
    }

    private _registerShortcut() {
      const shortcutManager = new ShortcutManager();
      shortcutManager.add({
        // These are for latin keyboards that have e, c, m keys
        e: { handler: (ev) => this._showQuickBar(ev, "entity") },
        m: { handler: (ev) => this._createMyLink(ev) },
        a: { handler: (ev) => this._showVoiceCommandDialog(ev) },
        "$mod+k": {
          handler: (ev) => this._toggleQuickBar(ev),
          allowWhenTextSelected: true,
          allowInInput: true,
        },
        // Workaround see https://github.com/jamiebuilds/tinykeys/issues/130
        "Shift+?": { handler: (ev) => this._showShortcutDialog(ev) },
        // These are fallbacks for non-latin keyboards that don't have e, c, m keys (qwerty-based shortcuts)
        KeyE: { handler: (ev) => this._showQuickBar(ev, "entity") },
        KeyM: { handler: (ev) => this._createMyLink(ev) },
        KeyA: { handler: (ev) => this._showVoiceCommandDialog(ev) },
        "$mod+KeyK": {
          handler: (ev) => this._toggleQuickBar(ev),
          allowWhenTextSelected: true,
          allowInInput: true,
        },
      });

      if (this.hass?.user?.is_admin) {
        shortcutManager.add({
          // Latin keyboards
          c: { handler: (ev) => this._showQuickBar(ev, "command") },
          d: { handler: (ev) => this._showQuickBar(ev, "device") },
          // Non-latin keyboards
          KeyC: { handler: (ev) => this._showQuickBar(ev, "command") },
          KeyD: { handler: (ev) => this._showQuickBar(ev, "device") },
        });
      }
    }

    private _conversation = memoizeOne((_components) =>
      isComponentLoaded(this.hass!.config, "conversation")
    );

    private _showVoiceCommandDialog(e: KeyboardEvent) {
      if (
        !this.hass?.enableShortcuts ||
        !canOverrideAlphanumericInput(e.composedPath()) ||
        !this._conversation(this.hass.config.components)
      ) {
        return;
      }

      if (e.defaultPrevented) {
        return;
      }
      e.preventDefault();

      showVoiceCommandDialog(this, this.hass!.auth.external, {
        pipeline_id: "last_used",
      });
    }

    private _showQuickBar(e: KeyboardEvent, mode?: QuickBarSection) {
      if (!this._canShowQuickBar(e)) {
        return;
      }

      if (e.defaultPrevented) {
        return;
      }
      e.preventDefault();

      showQuickBar(this, { mode });
    }

    private _toggleQuickBar(e: KeyboardEvent, mode?: QuickBarSection) {
      if (!this.hass?.enableShortcuts) {
        return;
      }

      if (e.defaultPrevented) {
        return;
      }
      e.preventDefault();

      if (!this._quickBarOpen) {
        showQuickBar(this, { mode });
        return;
      }
      closeQuickBar();
    }

    private _showShortcutDialog(e: KeyboardEvent) {
      if (!this._canShowQuickBar(e)) {
        return;
      }

      if (e.defaultPrevented) {
        return;
      }
      e.preventDefault();

      showShortcutsDialog(this);
    }

    private async _createMyLink(e: KeyboardEvent) {
      if (
        !this.hass?.enableShortcuts ||
        !canOverrideAlphanumericInput(e.composedPath())
      ) {
        return;
      }

      if (e.defaultPrevented) {
        return;
      }
      e.preventDefault();

      const targetPath = mainWindow.location.pathname;
      const myParams = new URLSearchParams();

      const myPanel = await import("../panels/my/ha-panel-my");
      const redirects = myPanel.getMyRedirects();

      const redirectEntry = Object.entries(redirects).find(([_, redirect]) =>
        targetPath.startsWith(redirect.redirect)
      );

      const openCreateLink = () =>
        window.open(
          `https://my.home-assistant.io/create-link/?${myParams.toString()}`,
          "_blank"
        );

      if (!redirectEntry && targetPath.startsWith("/marketplace/repository/")) {
        // Marketplace repository pages are addressed by id, the My link by name.
        // Looked up in the list, asking for one repository refreshes it from GitHub
        const { fetchMarketplaceRepositories } =
          await import("../data/marketplace/repository");
        try {
          const repositoryId = targetPath.split("/")[3];
          const repository = (
            await fetchMarketplaceRepositories(this.hass)
          ).find((item) => String(item.id) === repositoryId);
          if (repository) {
            // On another forge than GitHub its host goes with the owner
            const nameStart = repository.full_name.lastIndexOf("/");
            myParams.append("redirect", "marketplace_repository");
            myParams.append("owner", repository.full_name.slice(0, nameStart));
            myParams.append(
              "repository",
              repository.full_name.slice(nameStart + 1)
            );
            myParams.append("category", repository.category);
            openCreateLink();
            return;
          }
        } catch (err: unknown) {
          // The Marketplace says why, for example when it is not loaded
          const message = (err as { message?: string } | null)?.message;
          if (message) {
            showToast(this, { message });
            return;
          }
        }
      }

      if (!redirectEntry) {
        showToast(this, {
          message: this.hass.localize(
            "ui.notification_toast.no_matching_link_found",
            {
              path: targetPath,
            }
          ),
        });
        return;
      }

      const [slug, redirect] = redirectEntry;

      myParams.append("redirect", slug);

      if (redirect.params) {
        const params = extractSearchParamsObject();
        for (const key of Object.keys(redirect.params)) {
          if (key in params) {
            myParams.append(key, params[key]);
          }
        }
      }
      if (redirect.redirect === "/config/integrations/integration") {
        myParams.append("domain", targetPath.split("/")[4]);
      } else if (redirect.redirect === "/config/app") {
        myParams.append("app", targetPath.split("/")[3]);
        const [{ fetchHassioAddonInfo }, { fetchStoreRepositories }] =
          await Promise.all([
            import("../data/hassio/addon"),
            import("../data/supervisor/store"),
          ]);
        const [info, repos] = await Promise.all([
          fetchHassioAddonInfo(this.hass!.callWS, myParams.get("app")!),
          fetchStoreRepositories(this.hass!.callWS),
        ]);
        const repo = repos.find((r) => r.slug === info.repository);

        if (repo && repo.source !== "local") {
          myParams.append("repository_url", repo.source);
        }
      }
      openCreateLink();
    }

    private _canShowQuickBar(e: KeyboardEvent) {
      return (
        !this._quickBarOpen &&
        !!this.hass?.enableShortcuts &&
        canOverrideAlphanumericInput(e.composedPath())
      );
    }
  };
