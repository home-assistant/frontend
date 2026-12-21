import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../common/translations/localize";
import { domainToName } from "../../data/integration";
import type { RepairsIssue } from "../../data/repairs";

@customElement("dialog-repairs-issue-subtitle")
class DialogRepairsIssueSubtitle extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property({ type: Object }) public issue!: RepairsIssue;

  protected firstUpdated() {
    if (this.scrollWidth > this.offsetWidth) {
      this.title =
        (this.shadowRoot?.firstElementChild as HTMLElement)?.innerText || "";
    }
  }

  protected render() {
    const domainName = domainToName(this._localize, this.issue.domain);
    const reportedBy = domainName
      ? ` · ${this._localize("ui.panel.config.repairs.reported_by", {
          integration: domainName,
        })}`
      : "";

    const severity = this._localize(
      `ui.panel.config.repairs.${this.issue.severity}`
    );

    return html`
      <span>
        <span class=${this.issue.severity}> ${severity} </span>
        ${reportedBy}
      </span>
    `;
  }

  static styles = css`
    :host {
      display: block;
      font-size: var(--ha-font-size-m);
      color: var(--secondary-text-color);
      text-overflow: ellipsis;
      overflow: hidden;
    }
    .error,
    .critical {
      color: var(--error-color);
    }
    .warning {
      color: var(--warning-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-repairs-issue-subtitle": DialogRepairsIssueSubtitle;
  }
}
