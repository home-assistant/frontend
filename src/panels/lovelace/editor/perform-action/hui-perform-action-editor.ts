import type { ContextType } from "@lit/context";
import {
  mdiContentCopy,
  mdiDotsVertical,
  mdiPencil,
  mdiPlay,
  mdiPlus,
  mdiSwapHorizontal,
} from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import { preventDefaultStopPropagation } from "../../../../common/dom/prevent_default_stop_propagation";
import { stopPropagation } from "../../../../common/dom/stop_propagation";
import { fireEvent } from "../../../../common/dom/fire_event";
import { computeDomain } from "../../../../common/entity/compute_domain";
import { computeObjectId } from "../../../../common/entity/compute_object_id";
import "../../../../components/automation/ha-automation-row";
import "../../../../components/ha-button";
import "../../../../components/ha-card";
import "../../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../../components/ha-dropdown";
import "../../../../components/ha-dropdown-item";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-service-icon";
import "../../../../components/ha-svg-icon";
import {
  internationalizationContext,
  manifestsContext,
  servicesContext,
} from "../../../../data/context";
import type { DomainManifestLookup } from "../../../../data/integration";
import type { CallServiceActionConfig } from "../../../../data/lovelace/config/action";
import { describeServiceAction } from "../../../../data/script_i18n";
import type { TargetSelector } from "../../../../data/selector";
import "../../../config/automation/target/ha-automation-row-targets";
import type { ActionRelatedContext } from "../../components/hui-action-editor";
import {
  getPerformActionService,
  getServiceActionTarget,
  performActionToServiceAction,
  type PerformActionConfig,
} from "./perform-action-config";
import { PerformActionController } from "./perform-action-controller";

type MenuAction = "edit" | "replace" | "copy" | "run";

/**
 * @element hui-perform-action-editor
 *
 * @summary
 * Shows the service of a dashboard action that performs one as a row that
 * opens its edit dialog, or a button to add one while it has none.
 *
 * @fires value-changed - When the action changes. `detail.value` is the new `CallServiceActionConfig`.
 */
@customElement("hui-perform-action-editor")
export class HuiPerformActionEditor extends LitElement {
  @property({ attribute: false }) public config!: PerformActionConfig;

  /** The entity or area of the card, the target to start with when adding. */
  @property({ attribute: false }) public context?: ActionRelatedContext;

  /** Name of the interaction, like the tap behavior. */
  @property({ attribute: false }) public label?: string;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: servicesContext, subscribe: true })
  private _services!: ContextType<typeof servicesContext>;

  @state()
  @consume({ context: manifestsContext, subscribe: true })
  private _manifests?: DomainManifestLookup;

  private _performAction = new PerformActionController(this, {
    context: () => this.context,
    label: () => this.label,
    valueChanged: (value) => fireEvent(this, "value-changed", { value }),
  });

  private _serviceAction = memoizeOne(performActionToServiceAction);

  private _target = memoizeOne(getServiceActionTarget);

  private _targetSelector = memoizeOne(
    (targetSpec?: TargetSelector["target"]): TargetSelector | undefined =>
      targetSpec ? { target: targetSpec } : undefined
  );

  protected firstUpdated() {
    this._i18n.loadBackendTranslation("services");
    // The target chips use the automation editor's strings
    this._i18n.loadFragmentTranslation("config");
  }

  protected render() {
    const { localize, locale } = this._i18n;
    const service = getPerformActionService(this.config);

    if (!service) {
      return html`
        <ha-button appearance="filled" size="s" @click=${this._add}>
          <ha-svg-icon .path=${mdiPlus} slot="start"></ha-svg-icon>
          ${localize("ui.panel.lovelace.editor.action-editor.add_action")}
        </ha-button>
      `;
    }

    const serviceAction = this._serviceAction(this.config);
    const target = this._target(serviceAction);
    const targetSpec =
      this._services[computeDomain(service)]?.[computeObjectId(service)]
        ?.target;

    return html`
      <ha-card outlined>
        <ha-automation-row @click=${this._edit}>
          <ha-service-icon
            slot="leading-icon"
            .service=${service}
          ></ha-service-icon>
          <h3 slot="header">
            ${describeServiceAction(
              serviceAction,
              localize,
              locale,
              this._services,
              this._manifests
            )}
            ${
              targetSpec || Object.keys(target).length
                ? html`<ha-automation-row-targets
                    .target=${target}
                    .targetRequired=${!!targetSpec}
                    .selector=${this._targetSelector(targetSpec)}
                    interactive
                  ></ha-automation-row-targets>`
                : nothing
            }
          </h3>
          <ha-dropdown
            slot="icons"
            placement="bottom-end"
            @click=${preventDefaultStopPropagation}
            @keydown=${stopPropagation}
            @wa-select=${this._menuSelected}
          >
            <ha-icon-button
              slot="trigger"
              .label=${localize("ui.common.menu")}
              .path=${mdiDotsVertical}
            ></ha-icon-button>
            <ha-dropdown-item value="edit">
              <ha-svg-icon slot="icon" .path=${mdiPencil}></ha-svg-icon>
              ${localize("ui.common.edit")}
            </ha-dropdown-item>
            <ha-dropdown-item value="replace">
              <ha-svg-icon slot="icon" .path=${mdiSwapHorizontal}></ha-svg-icon>
              ${localize("ui.common.replace")}
            </ha-dropdown-item>
            <ha-dropdown-item value="copy">
              <ha-svg-icon slot="icon" .path=${mdiContentCopy}></ha-svg-icon>
              ${localize("ui.common.copy")}
            </ha-dropdown-item>
            <ha-dropdown-item value="run">
              <ha-svg-icon slot="icon" .path=${mdiPlay}></ha-svg-icon>
              ${localize("ui.panel.lovelace.editor.action-editor.run_action")}
            </ha-dropdown-item>
          </ha-dropdown>
        </ha-automation-row>
      </ha-card>
    `;
  }

  private _add() {
    this._performAction.add(this.config);
  }

  private _edit() {
    this._performAction.edit(this.config as CallServiceActionConfig);
  }

  private _menuSelected(ev: HaDropdownSelectEvent<MenuAction>) {
    const config = this.config as CallServiceActionConfig;
    switch (ev.detail.item.value) {
      case "edit":
        this._performAction.edit(config);
        break;
      case "replace":
        this._performAction.replace(config);
        break;
      case "copy":
        this._performAction.copy(config);
        break;
      case "run":
        this._performAction.run(config);
        break;
    }
  }

  static styles = css`
    ha-card {
      margin-top: var(--ha-space-2);
    }
    ha-button {
      margin-top: var(--ha-space-2);
    }
    h3 {
      font-size: inherit;
      font-weight: inherit;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--ha-space-2);
      padding: var(--ha-space-2) 0;
      min-height: 32px;
      max-width: 100%;
    }
    ha-service-icon {
      display: block;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-perform-action-editor": HuiPerformActionEditor;
  }
}
