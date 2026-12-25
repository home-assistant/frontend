import type { ContextType } from "@lit/context";
import type { TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { fireEvent } from "../../common/dom/fire_event";
import "../../components/ha-domain-icon";
import "../../components/ha-icon-next";
import "../../components/item/ha-list-item-button";
import "../../components/list/ha-list-base";
import type { DataEntryFlowStepMenu } from "../../data/data_entry_flow";
import { apiContext, internationalizationContext } from "../../data/context";
import type { HomeAssistantInternationalization } from "../../types";
import type { FlowConfig } from "./show-dialog-data-entry-flow";
import { configFlowContentStyles } from "./styles";
import { stringCompare } from "../../common/string/compare";

const DOMAIN_MENU_HANDLERS = ["group", "template"];
@customElement("step-flow-menu")
class StepFlowMenu extends LitElement {
  @property({ attribute: false }) public flowConfig!: FlowConfig;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @property({ attribute: false }) public step!: DataEntryFlowStepMenu;

  protected render(): TemplateResult {
    let options: string[];
    let translations: Record<string, string>;
    let optionDescriptions: Record<string, string> = {};

    if (Array.isArray(this.step.menu_options)) {
      options = this.step.menu_options;
      translations = {};
      for (const option of options) {
        translations[option] = this.flowConfig.renderMenuOption(
          this._i18n.localize,
          this.step,
          option
        );
        optionDescriptions[option] =
          this.flowConfig.renderMenuOptionDescription(
            this._i18n.localize,
            this.step,
            option
          );
      }
    } else {
      options = Object.keys(this.step.menu_options);
      translations = this.step.menu_options;
      optionDescriptions = Object.fromEntries(
        options.map((key) => [
          key,
          this.flowConfig.renderMenuOptionDescription(
            this._i18n.localize,
            this.step,
            key
          ),
        ])
      );
    }

    if (this.step.sort) {
      options = options.sort((a, b) =>
        stringCompare(
          translations[a]!,
          translations[b]!,
          this._i18n.locale.language
        )
      );
    }

    const description = this.flowConfig.renderMenuDescription(
      this._i18n.localize,
      this.step
    );

    const showIcons =
      this.step.step_id === "user" &&
      DOMAIN_MENU_HANDLERS.includes(this.step.handler);

    return html`
      ${description ? html`<div class="content">${description}</div>` : nothing}
      <ha-list-base
        class="options"
        aria-label=${this.flowConfig.renderMenuHeader(
          this._i18n.localize,
          this.step
        )}
      >
        ${options.map((option) => {
          const optionDescription = optionDescriptions[option];
          return html`
            <ha-list-item-button
              .headline=${translations[option]}
              .step=${option}
              @click=${this._handleStep}
            >
              ${
                showIcons
                  ? html`<ha-domain-icon
                      slot="start"
                      .domain=${option}
                    ></ha-domain-icon>`
                  : nothing
              }
              ${
                optionDescription
                  ? html`<span slot="supporting-text" class="description"
                      >${optionDescription}</span
                    >`
                  : nothing
              }
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
          `;
        })}
      </ha-list-base>
    `;
  }

  private _handleStep(ev) {
    fireEvent(this, "flow-update", {
      stepPromise: this.flowConfig.handleFlowStep(
        this._api.callApi,
        this._i18n.loadBackendTranslation,
        this.step.flow_id,
        {
          next_step_id: ev.currentTarget.step,
        }
      ),
    });
  }

  static styles = [
    configFlowContentStyles,
    css`
      .options {
        margin-top: var(--ha-space-5);
        margin-bottom: var(--ha-space-4);
      }
      .content {
        padding-bottom: var(--ha-space-4);
      }
      .content + .options {
        margin-top: var(--ha-space-2);
      }
      ha-list-item-button {
        --ha-row-item-padding-inline: var(--ha-space-6);
      }
      .description {
        white-space: normal;
      }
      ha-domain-icon,
      ha-icon-next {
        color: var(--secondary-text-color);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "step-flow-menu": StepFlowMenu;
  }
}
