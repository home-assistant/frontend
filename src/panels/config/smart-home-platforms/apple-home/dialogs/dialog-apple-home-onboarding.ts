import type { ContextType } from "@lit/context";
import { mdiArrowLeft, mdiClose } from "@mdi/js";
import type { HassEntity, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeEntityState } from "../../../../../common/decorators/consume-context-entry";
import { computeDomain } from "../../../../../common/entity/compute_domain";
import { computeStateName } from "../../../../../common/entity/compute_state_name";
import { navigate } from "../../../../../common/navigate";
import "../../../../../components/ha-alert";
import "../../../../../components/ha-button";
import "../../../../../components/ha-dialog";
import "../../../../../components/ha-dialog-footer";
import "../../../../../components/ha-icon-button";
import "../../../../../components/ha-spinner";
import "../../../../../components/ha-select-box";
import {
  apiContext,
  connectionContext,
  internationalizationContext,
} from "../../../../../data/context";
import { deleteConfigEntry } from "../../../../../data/config_entries";
import {
  createConfigFlow,
  handleConfigFlowStep,
} from "../../../../../data/config_flow";
import type { DataEntryFlowStep } from "../../../../../data/data_entry_flow";
import type { HomeKitOverview } from "../../../../../data/homekit";
import {
  createHomeKitAccessory,
  subscribeHomeKit,
} from "../../../../../data/homekit";
import { DialogMixin } from "../../../../../dialogs/dialog-mixin";
import { haStyleDialog } from "../../../../../resources/styles";
import { APPLE_HOME_PATH, appleHomeErrorMessage } from "../apple-home-helpers";
import "../ha-apple-home-pairing";
import type { AppleHomeOnboardingDialogParams } from "./show-dialog-apple-home-onboarding";

type Step =
  | { step: "choose" }
  | { step: "creating" }
  | { step: "bridge" }
  | { step: "accessory"; index: number }
  | { step: "done" };

/** Set up Apple Home: one bridge, then one step per TV, camera or lock. */
@customElement("dialog-apple-home-onboarding")
class DialogAppleHomeOnboarding extends DialogMixin<AppleHomeOnboardingDialogParams>(
  LitElement
) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  /** The accessory the current step pairs, read by @consumeEntityState */
  @state() protected _accessoryEntityId?: string;

  @state()
  @consumeEntityState({ entityIdPath: ["_accessoryEntityId"] })
  private _accessoryState?: HassEntity;

  @state() private _step: Step = { step: "choose" };

  @state() private _share: "recommended" | "empty" = "recommended";

  @state() private _overview?: HomeKitOverview;

  @state() private _bridgeId?: string;

  @state() private _accessoryIds: string[] = [];

  @state() private _error?: string;

  private _unsub?: UnsubscribeFunc;

  // Closed while it set things up, which then stops and cleans up
  private _gone = false;

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsub?.();
    this._unsub = undefined;
  }

  protected willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);
    const step = this._step;
    this._accessoryEntityId =
      step.step === "accessory"
        ? (this._overview?.accessories.find(
            (a) => a.entry_id === this._accessoryIds[step.index]
          )?.entity_id ?? undefined)
        : undefined;
  }

  protected render() {
    if (!this.params) {
      return nothing;
    }
    const localize = this._i18n.localize;
    const step = this._step;
    const showBack = step.step === "accessory";
    return html`
      <ha-dialog
        open
        width="medium"
        .headerTitle=${
          step.step === "accessory"
            ? localize(
                "ui.panel.config.apple_home.onboarding.accessory_title",
                {
                  name: this._accessoryName(),
                }
              )
            : localize(
                `ui.panel.config.apple_home.onboarding.${step.step}_title`
              )
        }
        .headerSubtitle=${
          step.step === "accessory"
            ? localize(
                "ui.panel.config.apple_home.onboarding.accessory_count",
                {
                  index: step.index + 1,
                  count: this._accessoryIds.length,
                }
              )
            : undefined
        }
        .preventScrimClose=${step.step === "creating"}
        @closed=${this._closed}
      >
        ${
          showBack
            ? html`<ha-icon-button
                  slot="headerNavigationIcon"
                  .path=${mdiArrowLeft}
                  .label=${localize("ui.common.back")}
                  @click=${this._back}
                ></ha-icon-button>
                <ha-icon-button
                  slot="headerActionItems"
                  .path=${mdiClose}
                  .label=${localize("ui.common.close")}
                  @click=${this._close}
                ></ha-icon-button>`
            : nothing
        }
        ${this._error ? html`<ha-alert alert-type="error">${this._error}</ha-alert>` : nothing}
        ${this._renderStep()}
        <ha-dialog-footer slot="footer"
          >${this._renderActions()}</ha-dialog-footer
        >
      </ha-dialog>
    `;
  }

  private _renderStep() {
    const localize = this._i18n.localize;
    const step = this._step;
    switch (step.step) {
      case "choose":
        return html`
          <p>
            ${localize("ui.panel.config.apple_home.onboarding.choose_text")}
          </p>
          <ha-select-box
            max_columns="1"
            .options=${(["recommended", "empty"] as const).map((share) => ({
              value: share,
              label: localize(`ui.panel.config.apple_home.onboarding.${share}`),
              description: localize(
                `ui.panel.config.apple_home.onboarding.${share}_text`
              ),
            }))}
            .value=${this._share}
            @value-changed=${this._pickShare}
          ></ha-select-box>
        `;
      case "creating":
        return html`<div class="center"><ha-spinner></ha-spinner></div>`;
      case "bridge": {
        const bridge = this._overview?.bridges.find(
          (b) => b.entry_id === this._bridgeId
        );
        return html`
          <p>
            ${localize("ui.panel.config.apple_home.onboarding.bridge_text")}
          </p>
          ${
            bridge
              ? html`<ha-apple-home-pairing
                  .entry=${bridge}
                ></ha-apple-home-pairing>`
              : html`<div class="center"><ha-spinner></ha-spinner></div>`
          }
        `;
      }
      case "accessory": {
        const accessory = this._overview?.accessories.find(
          (a) => a.entry_id === this._accessoryIds[step.index]
        );
        const domain = accessory?.entity_id
          ? computeDomain(accessory.entity_id)
          : undefined;
        const kind =
          domain === "camera" || domain === "lock" || domain === "remote"
            ? domain
            : "tv";
        return html`
          <p>
            ${localize(
              `ui.panel.config.apple_home.onboarding.accessory_text_${kind}`
            )}
          </p>
          ${
            accessory
              ? html`<ha-apple-home-pairing
                  .entry=${accessory}
                ></ha-apple-home-pairing>`
              : html`<div class="center"><ha-spinner></ha-spinner></div>`
          }
        `;
      }
      case "done": {
        if (this._share === "empty") {
          return html`<p>
            ${localize("ui.panel.config.apple_home.onboarding.done_empty")}
          </p>`;
        }
        const bridge = this._overview?.bridges.find(
          (b) => b.entry_id === this._bridgeId
        );
        const bridged = bridge?.entity_count ?? 0;
        const accessories = this._accessoryIds.length;
        return html`<p>
          ${localize("ui.panel.config.apple_home.onboarding.done_text", {
            total: bridged + accessories,
            bridged,
            bridge: bridge?.title ?? "",
            accessories,
          })}
        </p>`;
      }
    }
    return nothing;
  }

  private _renderActions() {
    const localize = this._i18n.localize;
    switch (this._step.step) {
      case "choose":
        return html`<ha-button slot="primaryAction" @click=${this._create}>
          ${localize("ui.common.next")}
        </ha-button>`;
      case "bridge":
      case "accessory":
        return html`
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this._close}
          >
            ${localize("ui.panel.config.apple_home.onboarding.skip")}
          </ha-button>
          <ha-button slot="primaryAction" @click=${this._next}>
            ${localize("ui.common.next")}
          </ha-button>
        `;
      case "done":
        return html`<ha-button slot="primaryAction" @click=${this._finish}>
          ${localize("ui.panel.config.apple_home.onboarding.open")}
        </ha-button>`;
    }
    return nothing;
  }

  private _pickShare(ev: CustomEvent<{ value: "recommended" | "empty" }>) {
    this._share = ev.detail.value;
  }

  /**
   * The config flow adds the first bridge, which also loads the HomeKit
   * integration and its API. Suggested TVs, cameras and locks are paired
   * on their own right away, so their codes show without an extra click.
   */
  private async _create() {
    const localize = this._i18n.localize;
    this._step = { step: "creating" };
    this._error = undefined;
    this._gone = false;
    let flow: DataEntryFlowStep;
    try {
      flow = await createConfigFlow(this._api.callApi, "homekit");
      if (flow.type === "form") {
        flow = await handleConfigFlowStep(this._api.callApi, flow.flow_id, {
          share: this._share,
        });
      }
    } catch (err: any) {
      this._error = appleHomeErrorMessage(localize, err);
      this._step = { step: "choose" };
      return;
    }
    if (flow.type !== "create_entry") {
      const reason = flow.type === "abort" ? flow.reason : "not_created";
      this._error = appleHomeErrorMessage(localize, {
        code: reason,
        message: localize(`component.homekit.config.abort.${reason}` as any),
      });
      this._step = { step: "choose" };
      return;
    }
    // Closed meanwhile: the bridge stays, and its code is on the Apple Home page
    if (this._gone || !this.isConnected) {
      return;
    }
    const overview = await this._subscribe();
    this._bridgeId = overview.bridges[0]?.entry_id;
    if (this._share === "recommended") {
      for (const suggestion of overview.suggestions) {
        if (this._gone) {
          break;
        }
        if (suggestion.reason !== "not_shared") {
          continue;
        }
        let entryId: string | null;
        try {
          // One at a time, so closing the dialog stops before the next
          // eslint-disable-next-line no-await-in-loop
          const result = await createHomeKitAccessory(
            this._api,
            suggestion.entity_id
          );
          entryId = result.entry_id;
        } catch (err: any) {
          // The bridge is there, so pair it and the accessories added so far
          this._error = appleHomeErrorMessage(localize, err);
          break;
        }
        if (entryId) {
          this._accessoryIds = [...this._accessoryIds, entryId];
        }
      }
    }
    if (this._gone) {
      this._removeUnpaired();
      return;
    }
    this._step = { step: "bridge" };
  }

  /** Follow Apple Home, resolving once the first bridge shows up */
  private _subscribe(): Promise<HomeKitOverview> {
    this._unsub?.();
    return new Promise((resolve) => {
      this._unsub = subscribeHomeKit(this._connection.connection, (data) => {
        this._overview = data.overview;
        if (data.overview.bridges.length) {
          resolve(data.overview);
        }
      });
      // Gone meanwhile, so nothing follows it any more
      if (!this.isConnected) {
        this._unsub();
        this._unsub = undefined;
      }
    });
  }

  private _next() {
    const step = this._step;
    const index = step.step === "accessory" ? step.index + 1 : 0;
    this._step =
      index < this._accessoryIds.length
        ? { step: "accessory", index }
        : { step: "done" };
  }

  private _back() {
    const step = this._step;
    if (step.step !== "accessory") {
      return;
    }
    this._step =
      step.index === 0
        ? { step: "bridge" }
        : { step: "accessory", index: step.index - 1 };
  }

  private _accessoryName(): string {
    const step = this._step;
    if (step.step !== "accessory") {
      return "";
    }
    const stateObj = this._accessoryState;
    return stateObj
      ? computeStateName(stateObj)
      : (this._overview?.accessories.find(
          (a) => a.entry_id === this._accessoryIds[step.index]
        )?.title ?? "");
  }

  private _isPaired(entryId: string) {
    return (
      this._overview?.accessories.find((a) => a.entry_id === entryId)?.paired ??
      false
    );
  }

  private _close() {
    this.closeDialog();
  }

  /**
   * Leaving before the end puts the accessories that are not paired yet back
   * under Suggested, so they stop announcing themselves; one still being
   * added goes once it is there.
   */
  private _closed() {
    const step = this._step.step;
    if (step === "done" || step === "choose") {
      return;
    }
    this._gone = true;
    if (step !== "creating") {
      this._removeUnpaired();
    }
  }

  private _removeUnpaired() {
    for (const entryId of this._accessoryIds) {
      if (!this._isPaired(entryId)) {
        deleteConfigEntry(this._api, entryId);
      }
    }
  }

  private _finish() {
    this.closeDialog();
    navigate(APPLE_HOME_PATH);
  }

  static styles = [
    haStyleDialog,
    css`
      .center {
        display: flex;
        justify-content: center;
        padding: var(--ha-space-6);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-apple-home-onboarding": DialogAppleHomeOnboarding;
  }
}
