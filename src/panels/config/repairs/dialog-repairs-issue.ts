import { mdiOpenInNew } from "@mdi/js";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../common/dom/fire_event";
import { isNavigationClick } from "../../../common/dom/is-navigation-click";
import type { LocalizeFunc } from "../../../common/translations/localize";
import {
  isHomeAssistantUrl,
  sanitizeLinkUrl,
} from "../../../common/url/sanitize-http-url";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-dialog";
import "../../../components/ha-dialog-footer";
import "../../../components/ha-markdown";
import "../../../components/ha-svg-icon";
import { apiContext } from "../../../data/context";
import type { RepairsIssue } from "../../../data/repairs";
import { ignoreRepairsIssue } from "../../../data/repairs";
import "../../../dialogs/repairs-flow/dialog-repairs-issue-subtitle";
import { haStyleDialog } from "../../../resources/styles";
import type { HomeAssistantApi } from "../../../types";
import type { RepairsIssueDialogParams } from "./show-repair-issue-dialog";

@customElement("dialog-repairs-issue")
class DialogRepairsIssue extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state() private _issue?: RepairsIssue;

  @state() private _params?: RepairsIssueDialogParams;

  @state() private _open = false;

  public showDialog(params: RepairsIssueDialogParams): void {
    this._params = params;
    this._issue = this._params.issue;
    this._open = true;
  }

  private _dialogClosed() {
    if (this._params?.dialogClosedCallback) {
      this._params.dialogClosedCallback();
    }

    this._params = undefined;
    this._issue = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  public closeDialog() {
    this._open = false;
  }

  protected render() {
    if (!this._issue) {
      return nothing;
    }

    const learnMoreUrlIsHomeAssistant = isHomeAssistantUrl(
      this._issue.learn_more_url
    );
    const learnMoreUrl = sanitizeLinkUrl(this._issue.learn_more_url);

    const issueTitle = this._localize(
      `component.${this._issue.domain}.issues.${this._issue.translation_key || this._issue.issue_id}.title`,
      this._issue.translation_placeholders || {}
    );

    const shortIssueTitle = this._localize(
      `component.${this._issue.domain}.issues.${this._issue.translation_key || this._issue.issue_id}.short_title`,
      this._issue.translation_placeholders || {}
    );

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${shortIssueTitle || this._localize("ui.panel.config.repairs.dialog.title")}
        aria-describedby="dialog-repairs-issue-description"
        @closed=${this._dialogClosed}
      >
        <dialog-repairs-issue-subtitle
          slot="headerSubtitle"
          .issue=${this._issue}
        ></dialog-repairs-issue-subtitle>
        <div class="dialog-content">
          ${!shortIssueTitle ? html`<h2 class="issue-title">${issueTitle}</h2>` : nothing}
          ${
            this._issue.breaks_in_ha_version
              ? html`
                  <ha-alert alert-type="warning">
                    ${this._localize(
                      "ui.panel.config.repairs.dialog.breaks_in_version",
                      { version: this._issue.breaks_in_ha_version }
                    )}
                  </ha-alert>
                `
              : ""
          }
          <ha-markdown
            id="dialog-repairs-issue-description"
            allow-svg
            breaks
            @click=${this._clickHandler}
            .content=${
              this._localize(
                `component.${this._issue.domain}.issues.${
                  this._issue.translation_key || this._issue.issue_id
                }.description`,
                this._issue.translation_placeholders ?? undefined
              ) ||
              `${this._issue.domain}: ${this._issue.translation_key || this._issue.issue_id}`
            }
          ></ha-markdown>
          ${
            this._issue.dismissed_version
              ? html`
                  <br /><span class="dismissed">
                    ${this._localize(
                      "ui.panel.config.repairs.dialog.ignored_in_version",
                      { version: this._issue.dismissed_version }
                    )}</span
                  >
                `
              : ""
          }
        </div>
        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this._ignoreIssue}
          >
            ${
              this._issue!.ignored
                ? this._localize("ui.panel.config.repairs.dialog.unignore")
                : this._localize("ui.panel.config.repairs.dialog.ignore")
            }
          </ha-button>
          ${
            learnMoreUrl
              ? html`
                  <ha-button
                    slot="primaryAction"
                    appearance="filled"
                    rel="noopener noreferrer"
                    href=${learnMoreUrl}
                    .target=${learnMoreUrlIsHomeAssistant ? "" : "_blank"}
                    @click=${
                      learnMoreUrlIsHomeAssistant ? this.closeDialog : undefined
                    }
                  >
                    ${this._localize("ui.panel.config.repairs.dialog.learn")}
                    ${
                      learnMoreUrlIsHomeAssistant
                        ? nothing
                        : html`<ha-svg-icon
                            slot="end"
                            .path=${mdiOpenInNew}
                          ></ha-svg-icon>`
                    }
                  </ha-button>
                `
              : ""
          }
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _ignoreIssue() {
    ignoreRepairsIssue(this._api.callWS, this._issue!, !this._issue!.ignored);
    this.closeDialog();
  }

  private _clickHandler(ev: MouseEvent) {
    if (isNavigationClick(ev, false)) {
      this.closeDialog();
    }
  }

  static styles: CSSResultGroup = [
    haStyleDialog,
    css`
      .dialog-content {
        padding-top: 0;
      }
      .issue-title {
        margin: 0 0 var(--ha-space-4);
        font-size: var(--ha-font-size-xl);
        font-weight: var(--ha-font-weight-medium);
        line-height: var(--ha-line-height-condensed);
        overflow-wrap: anywhere;
      }
      ha-alert {
        margin-bottom: var(--ha-space-4);
        display: block;
      }
      .dismissed {
        font-style: italic;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-repairs-issue": DialogRepairsIssue;
  }
}
