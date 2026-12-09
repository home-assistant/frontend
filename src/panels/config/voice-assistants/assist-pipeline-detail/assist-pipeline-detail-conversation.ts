import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeKeys } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { AssistPipeline } from "../../../../data/assist_pipeline";
import type { HomeAssistant } from "../../../../types";

@customElement("assist-pipeline-detail-conversation")
export class AssistPipelineDetailConversation extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false }) public data?: Partial<AssistPipeline>;

  @property({ type: Boolean, attribute: "agent-handles-audio" })
  public agentHandlesAudio = false;

  @state() private _supportedLanguages?: "*" | string[];

  private _schema = memoizeOne(
    (
      engine?: string,
      language?: string,
      supportedLanguages?: "*" | string[],
      agentHandlesAudio?: boolean
    ) => {
      const fields: any = [
        {
          name: "",
          type: "grid",
          schema: [
            {
              name: "conversation_engine",
              required: true,
              selector: {
                conversation_agent: {
                  language,
                },
              },
            },
          ],
        },
      ];

      if (supportedLanguages !== "*" && supportedLanguages?.length) {
        fields[0].schema.push({
          name: "conversation_language",
          required: true,
          selector: {
            language: { languages: supportedLanguages, no_sort: true },
          },
        });
      }

      // Core skips local intents when the conversation entity handles audio
      if (engine !== "conversation.home_assistant" && !agentHandlesAudio) {
        fields.push({
          name: "prefer_local_intents",
          default: true,
          selector: {
            boolean: {},
          },
        });
      }

      return fields;
    }
  );

  private _computeLabel = (schema): string =>
    schema.name
      ? this.hass.localize(
          `ui.panel.config.voice_assistants.assistants.pipeline.detail.form.${schema.name}` as LocalizeKeys
        )
      : "";

  private _computeHelper = (schema): string =>
    schema.name
      ? this.hass.localize(
          `ui.panel.config.voice_assistants.assistants.pipeline.detail.form.${schema.name}_description` as LocalizeKeys
        )
      : "";

  protected render() {
    return html`
      <div class="section">
        <div class="intro">
          <h3>
            ${this.hass.localize(
              `ui.panel.config.voice_assistants.assistants.pipeline.detail.steps.conversation.title`
            )}
          </h3>
          <p>
            ${this.hass.localize(
              `ui.panel.config.voice_assistants.assistants.pipeline.detail.steps.conversation.description`
            )}
          </p>
        </div>
        <ha-form
          .schema=${this._schema(
            this.data?.conversation_engine,
            this.data?.language,
            this._supportedLanguages,
            this.agentHandlesAudio
          )}
          .data=${this.data}
          .hass=${this.hass}
          .computeLabel=${this._computeLabel}
          .computeHelper=${this._computeHelper}
          @supported-languages-changed=${this._supportedLanguagesChanged}
        ></ha-form>
      </div>
    `;
  }

  private _supportedLanguagesChanged(ev) {
    this._supportedLanguages = ev.detail.value;

    if (
      this._supportedLanguages === "*" ||
      !this._supportedLanguages?.includes(
        this.data?.conversation_language || ""
      ) ||
      !this.data?.conversation_language
    ) {
      // wait for update of conversation_engine
      setTimeout(() => {
        const value = { ...this.data };
        if (this._supportedLanguages === "*") {
          value.conversation_language = "*";
        } else {
          value.conversation_language = this._supportedLanguages?.[0] ?? null;
        }
        fireEvent(this, "value-changed", { value });
      }, 0);
    }
  }

  static styles = css`
    .section {
      border: 1px solid var(--divider-color);
      border-radius: var(--ha-border-radius-md);
      box-sizing: border-box;
      padding: 16px;
    }
    .intro {
      margin-bottom: 16px;
    }
    h3 {
      font-size: var(--ha-font-size-xl);
      font-weight: var(--ha-font-weight-normal);
      line-height: var(--ha-line-height-condensed);
      margin-top: 0;
      margin-bottom: 4px;
    }
    p {
      color: var(--secondary-text-color);
      font-size: var(--ha-font-size-s);
      margin-top: 0;
      margin-bottom: 0;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "assist-pipeline-detail-conversation": AssistPipelineDetailConversation;
  }
}
