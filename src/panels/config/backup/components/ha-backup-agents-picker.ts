import { mdiHarddisk, mdiNas } from "@mdi/js";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../common/decorators/transform";
import { fireEvent } from "../../../../common/dom/fire_event";
import { computeDomain } from "../../../../common/entity/compute_domain";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-checkbox";
import "../../../../components/ha-svg-icon";
import type { BackupAgent } from "../../../../data/backup";
import {
  computeBackupAgentName,
  isLocalAgent,
  isNetworkMountAgent,
} from "../../../../data/backup";
import {
  brandsAccessTokenContext,
  configContext,
  uiContext,
} from "../../../../data/context";
import type { HomeAssistantConfig, HomeAssistantUI } from "../../../../types";
import { brandsUrl } from "../../../../util/brands-url";

@customElement("ha-backup-agents-picker")
class HaBackupAgentsPicker extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean | undefined>({
    transformer: ({ themes }) => themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string>({
    transformer: ({ auth }) => auth.data.hassUrl,
  })
  private _hassUrl!: string;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @property({ type: Boolean })
  public disabled = false;

  @property({ attribute: false })
  public agents!: BackupAgent[];

  @property({ attribute: false })
  public disabledAgentIds?: string[];

  @property({ attribute: false })
  public value!: string[];

  render() {
    return html`
      <div class="agents">
        ${this.agents.map((agent) => this._renderAgent(agent))}
      </div>
    `;
  }

  private _renderAgent(agent: BackupAgent) {
    const domain = computeDomain(agent.agent_id);
    const name = computeBackupAgentName(
      this._localize,
      agent.agent_id,
      this.agents
    );

    const disabled =
      this.disabled || this.disabledAgentIds?.includes(agent.agent_id) || false;

    return html`
      <ha-checkbox
        .checked=${this.value.includes(agent.agent_id)}
        .value=${agent.agent_id}
        .disabled=${disabled}
        @change=${this._checkboxChanged}
      >
        <span class="label ${classMap({ disabled })}">
          ${
            isLocalAgent(agent.agent_id)
              ? html` <ha-svg-icon .path=${mdiHarddisk}> </ha-svg-icon> `
              : isNetworkMountAgent(agent.agent_id)
                ? html` <ha-svg-icon .path=${mdiNas}></ha-svg-icon> `
                : html`
                    <img
                      .src=${brandsUrl(
                        {
                          domain,
                          type: "icon",
                          darkOptimized: this._darkMode,
                        },
                        this._hassUrl
                      )}
                      crossorigin="anonymous"
                      referrerpolicy="no-referrer"
                      alt=""
                    />
                  `
          }
          ${name}
        </span>
      </ha-checkbox>
    `;
  }

  private _checkboxChanged(ev: Event) {
    const checkbox = ev.target as HTMLInputElement;
    const value = checkbox.value;
    const index = this.value.indexOf(value);
    if (checkbox.checked && index === -1) {
      this.value = [...this.value, value];
    } else if (!checkbox.checked && index !== -1) {
      this.value = [
        ...this.value.slice(0, index),
        ...this.value.slice(index + 1),
      ];
    }
    fireEvent(this, "value-changed", { value: this.value });
  }

  static styles = css`
    img {
      height: 24px;
      width: 24px;
    }
    ha-svg-icon {
      --mdc-icon-size: 24px;
      color: var(--primary-text-color);
    }
    .agents {
      display: flex;
      flex-direction: column;
      gap: var(--ha-space-2);
      padding-inline-start: var(--ha-space-2);
      padding-bottom: var(--ha-space-3);
    }
    .label {
      display: flex;
      flex-direction: row;
      align-items: center;
      gap: var(--ha-space-4);
      font-size: var(--ha-font-size-l);
      font-weight: var(--ha-font-weight-normal);
      line-height: var(--ha-line-height-normal);
      letter-spacing: 0.5px;
    }
    span.disabled {
      color: var(--disabled-text-color);
    }
    span.disabled ha-svg-icon {
      color: var(--disabled-text-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-backup-agents-picker": HaBackupAgentsPicker;
  }
}
