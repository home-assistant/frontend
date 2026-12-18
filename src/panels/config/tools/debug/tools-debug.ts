import type { ContextType } from "@lit/context";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { computeDomain } from "../../../../common/entity/compute_domain";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/entity/ha-entity-picker";
import "../../../../components/ha-card";
import "../../../../components/ha-yaml-editor";
import "../../../../components/list/ha-list-base";
import {
  apiContext,
  devicesContext,
  statesContext,
} from "../../../../data/context";
import type { ExtEntityRegistryEntry } from "../../../../data/entity/entity_registry";
import { getExtendedEntityRegistryEntry } from "../../../../data/entity/entity_registry";
import {
  getStatisticMetadata,
  validateStatistics,
} from "../../../../data/recorder";
import { haStyle } from "../../../../resources/styles";
import type { ValueChangedEvent } from "../../../../types";
import "./ha-debug-connection-row";
import "./ha-debug-disable-view-transition-row";
import "./ha-debug-safe-area-tool-row";
import "./ha-debug-viewport-environment-card";

@customElement("tools-debug")
class HaPanelDevDebug extends LitElement {
  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @consume({ context: devicesContext, subscribe: true })
  private _devices!: ContextType<typeof devicesContext>;

  @state() private _entityId?: string;

  @state() private _entityDiagnostic?: Record<string, unknown>;

  protected render() {
    return html`
      <div class="content">
        <ha-card
          .header=${this._localize("ui.panel.config.tools.tabs.debug.title")}
        >
          <ha-list-base>
            <ha-debug-safe-area-tool-row></ha-debug-safe-area-tool-row>
            <ha-debug-connection-row></ha-debug-connection-row>
            <ha-debug-disable-view-transition-row></ha-debug-disable-view-transition-row>
          </ha-list-base>
        </ha-card>
        <ha-card
          .header=${this._localize(
            "ui.panel.config.tools.tabs.debug.entity_diagnostic.title"
          )}
        >
          <div class="card-content">
            <ha-entity-picker
              .helper=${this._localize(
                "ui.panel.config.tools.tabs.debug.entity_diagnostic.description"
              )}
              @value-changed=${this._entityPicked}
            ></ha-entity-picker>
          </div>
          ${
            this._entityDiagnostic
              ? html`<ha-yaml-editor
                  .value=${this._entityDiagnostic}
                  read-only
                  auto-update
                  copy-clipboard
                ></ha-yaml-editor>`
              : nothing
          }
        </ha-card>
        <ha-debug-viewport-environment-card></ha-debug-viewport-environment-card>
      </div>
    `;
  }

  private async _entityPicked(ev: ValueChangedEvent<string | undefined>) {
    const id = ev.detail.value;
    this._entityId = id;
    this._entityDiagnostic = undefined;
    if (!id) {
      return;
    }
    let statistic;
    if (computeDomain(id) === "sensor") {
      const [metadata, issues] = await Promise.all([
        getStatisticMetadata(this._api.callWS, [id]),
        validateStatistics(this._api.callWS),
      ]);
      const issue = issues[id];
      if (metadata || issue) {
        statistic = {
          metadata,
          issue,
        };
      }
    }
    let entity: ExtEntityRegistryEntry | undefined;
    try {
      entity = await getExtendedEntityRegistryEntry(this._api.callWS, id);
    } catch {
      // not in the registry
    }
    if (this._entityId !== id) {
      // A different entity was picked while loading
      return;
    }
    const device = entity?.device_id && this._devices?.[entity.device_id];

    this._entityDiagnostic = {
      state: this._states?.[id],
      entity,
      device,
      statistic,
    };
  }

  static styles = [
    haStyle,
    css`
      ha-card {
        margin-bottom: var(--ha-space-4);
      }
      .card-content {
        padding: var(--ha-space-2);
      }
      .content {
        padding: var(--ha-space-7) var(--ha-content-gutter) var(--ha-space-4);
        display: block;
        max-width: var(--ha-content-width-narrow);
        margin: 0 auto;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "tools-debug": HaPanelDevDebug;
  }
}
