import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { blankBeforePercent } from "../../common/translations/blank_before_percent";
import "../../components/ha-spinner";
import "../../components/progress/ha-progress-ring";
import type { DataEntryFlowStepProgress } from "../../data/data_entry_flow";
import { internationalizationContext } from "../../data/context";
import type { HomeAssistantInternationalization } from "../../types";
import type { FlowConfig } from "./show-dialog-data-entry-flow";
import { configFlowContentStyles } from "./styles";

@customElement("step-flow-progress")
class StepFlowProgress extends LitElement {
  @property({ attribute: false })
  public flowConfig!: FlowConfig;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @property({ attribute: false })
  public step!: DataEntryFlowStepProgress;

  @property({ type: Number })
  public progress?: number;

  protected render(): TemplateResult {
    return html`
      <div class="content">
        ${
          this.progress
            ? html`
                <ha-progress-ring .value=${this.progress} size="large"
                  >${this.progress}${blankBeforePercent(
                    this._i18n.locale
                  )}%</ha-progress-ring
                >
              `
            : html`<ha-spinner size="large"></ha-spinner>`
        }
        ${this.flowConfig.renderShowFormProgressDescription(
          this._i18n.localize,
          this.step
        )}
      </div>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      configFlowContentStyles,
      css`
        .content {
          margin-top: 0;
          padding: 50px 100px;
          text-align: center;
        }
        ha-spinner {
          margin-bottom: var(--ha-space-4);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "step-flow-progress": StepFlowProgress;
  }
}
