import type { ContextType } from "@lit/context";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { ensureArray } from "../../common/array/ensure-array";
import { consume } from "../../common/decorators/consume";
import type {
  HASSDomCurrentTargetEvent,
  HASSDomEvent,
} from "../../common/dom/fire_event";
import { fireEvent } from "../../common/dom/fire_event";
import "../../components/ha-selector/ha-selector";
import { entitiesContext } from "../../data/context";
import type { ESPHomeWizardPage } from "../../data/esphome";
import {
  getESPHomeWizardInputSelector,
  getESPHomeWizardPageEntities,
} from "../../data/esphome_setup";
import type { HaSelector } from "../../components/ha-selector/ha-selector";
import type { ValueChangedEvent } from "../../types";
import { entityRowElement } from "../../panels/lovelace/entity-rows/entity-row-element-directive";

/** The entities of a wizard page and a picker for each input the page asks for. */
@customElement("ha-esphome-wizard-page")
export class HaESPHomeWizardPage extends LitElement {
  @property({ attribute: false }) public page!: ESPHomeWizardPage;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities?: ContextType<typeof entitiesContext>;

  protected render() {
    return html`
      ${getESPHomeWizardPageEntities(
        this.page,
        this._entities ? Object.values(this._entities) : []
      ).map(
        (entity) =>
          html`${entityRowElement(entity.entity_id, entity.description)}`
      )}
      ${this.page.inputs?.map(
        (input) => html`
          <ha-selector
            .selector=${getESPHomeWizardInputSelector(input)}
            .label=${input.description || this.page.title || undefined}
            .value=${input.multiple ? input.entity_ids : input.entity_ids[0]}
            .required=${false}
            data-key=${input.key}
            @value-changed=${this._changed}
          ></ha-selector>
        `
      )}
    `;
  }

  private _changed(
    ev: ValueChangedEvent<string | string[] | undefined> &
      HASSDomCurrentTargetEvent<HaSelector>
  ) {
    ev.stopPropagation();
    fireEvent(this, "esphome-wizard-input-changed", {
      key: Number(ev.currentTarget.dataset.key),
      entityIds: ev.detail.value ? ensureArray(ev.detail.value) : [],
    });
  }

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--ha-space-3);
      /* The device names its entities, so a name can be long */
      --ha-entity-row-info-white-space: normal;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-esphome-wizard-page": HaESPHomeWizardPage;
  }

  interface HASSDomEvents {
    "esphome-wizard-input-changed": { key: number; entityIds: string[] };
  }

  interface HTMLElementEventMap {
    "esphome-wizard-input-changed": HASSDomEvent<
      HASSDomEvents["esphome-wizard-input-changed"]
    >;
  }
}
