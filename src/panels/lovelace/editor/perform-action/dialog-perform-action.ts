import type { ContextType } from "@lit/context";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import { computeDomain } from "../../../../common/entity/compute_domain";
import { computeObjectId } from "../../../../common/entity/compute_object_id";
import { isTemplate } from "../../../../common/string/has-template";
import "../../../../components/ha-adaptive-dialog";
import "../../../../components/ha-service-control";
import {
  internationalizationContext,
  manifestsContext,
  servicesContext,
} from "../../../../data/context";
import type { DomainManifestLookup } from "../../../../data/integration";
import type { CallServiceActionConfig } from "../../../../data/lovelace/config/action";
import type { ServiceAction } from "../../../../data/script";
import { describeServiceAction } from "../../../../data/script_i18n";
import { DialogMixin } from "../../../../dialogs/dialog-mixin";
import type { ValueChangedEvent } from "../../../../types";
import {
  getPerformActionService,
  performActionToServiceAction,
  serviceActionToPerformAction,
} from "./perform-action-config";
import type { PerformActionDialogParams } from "./show-dialog-perform-action";

/**
 * @element dialog-perform-action
 *
 * @summary
 * Edits a dashboard action that performs a service. Every change is passed on
 * right away, there is nothing to save.
 */
@customElement("dialog-perform-action")
export class DialogPerformAction extends DialogMixin<PerformActionDialogParams>(
  LitElement
) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: servicesContext, subscribe: true })
  private _services!: ContextType<typeof servicesContext>;

  @state()
  @consume({ context: manifestsContext, subscribe: true })
  private _manifests?: DomainManifestLookup;

  @state() private _config?: CallServiceActionConfig;

  @state() private _showPicker = false;

  private _serviceAction = memoizeOne(performActionToServiceAction);

  public connectedCallback() {
    super.connectedCallback();
    if (!this.params) {
      return;
    }
    this._config = this.params.config;
    // A broken action keeps its picker, so another service can be picked
    const service = getPerformActionService(this._config);
    this._showPicker =
      !service ||
      isTemplate(service) ||
      !this._services?.[computeDomain(service)]?.[computeObjectId(service)];
  }

  protected firstUpdated() {
    // The descriptions of templates are in the config fragment
    this._i18n.loadFragmentTranslation("config");
  }

  protected render() {
    if (!this.params || !this._config) {
      return nothing;
    }
    const { localize, locale } = this._i18n;
    const serviceAction = this._serviceAction(this._config);

    return html`
      <ha-adaptive-dialog
        open
        width="medium"
        .headerTitle=${describeServiceAction(
          serviceAction,
          localize,
          locale,
          this._services,
          this._manifests
        )}
        .headerSubtitle=${
          this.params.subtitle ||
          localize(
            "ui.panel.lovelace.editor.action-editor.actions.perform-action"
          )
        }
      >
        <ha-service-control
          narrow
          .value=${serviceAction}
          .hidePicker=${!this._showPicker}
          @value-changed=${this._serviceChanged}
        ></ha-service-control>
      </ha-adaptive-dialog>
    `;
  }

  private _serviceChanged(ev: ValueChangedEvent<ServiceAction>) {
    ev.stopPropagation();
    this._config = serviceActionToPerformAction(ev.detail.value, this._config);
    this.params!.valueChanged(this._config);
  }

  static styles = css`
    ha-adaptive-dialog {
      --dialog-content-padding: 0;
    }
    ha-service-control {
      display: block;
      padding-bottom: var(--ha-space-4);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-perform-action": DialogPerformAction;
  }
}
