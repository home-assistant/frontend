import "@home-assistant/webawesome/dist/components/divider/divider";
import type { CSSResultGroup, TemplateResult } from "lit";
import { LitElement, css, html } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../common/decorators/consume";
import { consumeLocalize } from "../common/decorators/consume-context-entry";
import { fireEvent } from "../common/dom/fire_event";
import type { LocalizeFunc } from "../common/translations/localize";
import "../components/ha-button";
import "../components/ha-icon-next";
import "../components/item/ha-list-item-button";
import "../components/list/ha-list-base";
import { skeletonOr } from "../components/skeleton/skeleton-arrival";
import { translationsReadyContext } from "../mixins/lit-localize-lite-mixin";
import { renderSkeleton, skeletonStyles } from "./render-skeleton";
import { onBoardingStyles } from "./styles";

@customElement("onboarding-welcome")
class OnboardingWelcome extends LitElement {
  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state()
  @consume({ context: translationsReadyContext, subscribe: true })
  private _translationsReady!: boolean;

  protected render(): TemplateResult {
    const ready = this._translationsReady;
    return html`
      <h1>
        ${skeletonOr(!ready, renderSkeleton("title"), () =>
          this._localize("ui.panel.page-onboarding.welcome.header")
        )}
      </h1>
      <p>
        ${skeletonOr(!ready, renderSkeleton("line"), () =>
          this._localize("ui.panel.page-onboarding.intro")
        )}
      </p>

      <ha-button @click=${this._start} class="start" .disabled=${!ready}>
        ${skeletonOr(!ready, renderSkeleton("button"), () =>
          this._localize("ui.panel.page-onboarding.welcome.start")
        )}
      </ha-button>

      <div class="divider">
        <wa-divider></wa-divider>
        <div>
          ${skeletonOr(
            !ready,
            html`<span>${renderSkeleton("chip")}</span>`,
            // One padded span either way, as skeletonOr would wrap bare text
            () =>
              html`<span
                >${this._localize(
                  "ui.panel.page-onboarding.welcome.or_restore"
                )}</span
              >`
          )}
        </div>
      </div>

      <ha-list-base>
        <ha-list-item-button
          @click=${this._restoreBackupUpload}
          .disabled=${!ready}
        >
          <div slot="headline">
            ${skeletonOr(!ready, renderSkeleton("headline"), () =>
              this._localize("ui.panel.page-onboarding.restore.upload_backup")
            )}
          </div>
          <div slot="supporting-text">
            ${skeletonOr(!ready, renderSkeleton("line"), () =>
              this._localize(
                "ui.panel.page-onboarding.restore.options.upload_description"
              )
            )}
          </div>
          <ha-icon-next slot="end"></ha-icon-next>
        </ha-list-item-button>
        <ha-list-item-button
          @click=${this._restoreBackupCloud}
          .disabled=${!ready}
        >
          <div slot="headline">
            ${skeletonOr(
              !ready,
              renderSkeleton("headline"),
              () => "Home Assistant Link"
            )}
          </div>
          <div slot="supporting-text">
            ${skeletonOr(!ready, renderSkeleton("line"), () =>
              this._localize(
                "ui.panel.page-onboarding.restore.ha-cloud.description"
              )
            )}
          </div>
          <ha-icon-next slot="end"></ha-icon-next>
        </ha-list-item-button>
      </ha-list-base>
    `;
  }

  private _start(): void {
    fireEvent(this, "onboarding-step", {
      type: "init",
    });
  }

  private _restoreBackupUpload(): void {
    fireEvent(this, "onboarding-step", {
      type: "init",
      result: { restore: "upload" },
    });
  }

  private _restoreBackupCloud(): void {
    fireEvent(this, "onboarding-step", {
      type: "init",
      result: { restore: "cloud" },
    });
  }

  static get styles(): CSSResultGroup {
    return [
      onBoardingStyles,
      css`
        :host {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          margin-bottom: calc(var(--ha-space-4) * -1);
        }
        h1 {
          width: 100%;
          margin-top: var(--ha-space-4);
          margin-bottom: var(--ha-space-2);
        }
        p {
          width: 100%;
          margin: 0;
        }
        .start {
          margin: var(--ha-space-8) 0;
          width: 100%;
        }
        .divider {
          width: calc(100% + var(--ha-space-16));
          position: relative;
          margin-left: calc(var(--ha-space-8) * -1);
          margin-right: calc(var(--ha-space-8) * -1);
        }
        .divider div {
          position: absolute;
          display: flex;
          justify-content: center;
          align-items: center;
          top: 0;
          bottom: 0;
          width: 100%;
        }
        .divider div span {
          background-color: var(--card-background-color);
          padding: 0 var(--ha-space-4);
        }

        ha-list-base {
          align-self: stretch;
          margin-inline: calc(var(--ha-space-4) * -1);
          padding-bottom: 0;
        }
      `,
      skeletonStyles,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "onboarding-welcome": OnboardingWelcome;
  }
}
