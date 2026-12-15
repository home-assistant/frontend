import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../common/decorators/transform";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-alert";
import { configContext } from "../../../../data/context";
import type { EnergyValidationIssue } from "../../../../data/energy";
import type { HomeAssistantConfig } from "../../../../types";
import { documentationUrlForVersion } from "../../../../util/documentation-url";

@customElement("ha-energy-validation-result")
class EnergyValidationMessage extends LitElement {
  @property({ attribute: false }) public issues!: EnergyValidationIssue[];

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: (value) => value?.config?.version,
  })
  private _haVersion?: string;

  public render() {
    if (this.issues.length === 0) {
      return nothing;
    }

    return this.issues.map(
      (issue) => html`
        <ha-alert
          alert-type="warning"
          .title=${
            this._localize(`component.energy.issues.${issue.type}.title`) ||
            issue.type
          }
        >
          ${this._localize(
            `component.energy.issues.${issue.type}.description`,
            issue.translation_placeholders ?? undefined
          )}
          ${
            issue.type === "recorder_untracked"
              ? html`(<a
                    href=${documentationUrlForVersion(
                      this._haVersion ?? "",
                      "/integrations/recorder#configure-filter"
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    >${this._localize("ui.panel.config.common.learn_more")}</a
                  >)`
              : ""
          }
          <ul>
            ${issue.affected_entities.map(
              ([entity, value]) =>
                html`<li>${entity}${value ? html` (${value})` : ""}</li>`
            )}
          </ul>
        </ha-alert>
      `
    );
  }

  static styles = css`
    ul {
      padding-left: 24px;
      padding-inline-start: 24px
      padding-inline-end: initial;
      margin: 4px 0;
    }
    a {
      color: var(--primary-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-energy-validation-result": EnergyValidationMessage;
  }
}
