import { css, html, LitElement, nothing } from "lit";
import { customElement, property } from "lit/decorators";
import { ensureArray } from "../../common/array/ensure-array";
import type {
  HASSDomCurrentTargetEvent,
  HASSDomEvent,
} from "../../common/dom/fire_event";
import { fireEvent } from "../../common/dom/fire_event";
import "../../components/ha-selector/ha-selector";
import type { ESPHomeWizardPage } from "../../data/esphome";
import {
  getESPHomeWizardInputSelector,
  getESPHomeWizardPageEntities,
} from "../../data/esphome_setup";
import type { HaSelector } from "../../components/ha-selector/ha-selector";
import type { ValueChangedEvent } from "../../types";
import { entityRowElement } from "../../panels/lovelace/entity-rows/entity-row-element-directive";

/** The entities of the wizard pages and a picker for each input a device asks for. */
@customElement("ha-esphome-wizard-pages")
export class HaESPHomeWizardPages extends LitElement {
  /** The wizard pages that have inputs. */
  @property({ attribute: false }) public pages: ESPHomeWizardPage[] = [];

  protected render() {
    return this.pages.map(
      (page) => html`
        <section>
          ${page.title ? html`<h3>${page.title}</h3>` : nothing}
          ${page.description ? html`<p>${page.description}</p>` : nothing}
          ${getESPHomeWizardPageEntities(page).map(
            (entity) =>
              html`${entityRowElement(entity.entity_id, entity.description)}`
          )}
          ${page.inputs?.map(
            (input) => html`
              <ha-selector
                .selector=${getESPHomeWizardInputSelector(input)}
                .label=${input.description || page.title || undefined}
                .value=${input.multiple ? input.entity_ids : input.entity_ids[0]}
                .required=${false}
                data-key=${input.key}
                @value-changed=${this._changed}
              ></ha-selector>
            `
          )}
        </section>
      `
    );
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
    section {
      display: flex;
      flex-direction: column;
      gap: var(--ha-space-3);
    }
    section + section {
      margin-block-start: var(--ha-space-6);
    }
    h3 {
      margin: 0;
      font-size: var(--ha-font-size-l);
      font-weight: var(--ha-font-weight-medium);
    }
    p {
      margin: 0;
      color: var(--secondary-text-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-esphome-wizard-pages": HaESPHomeWizardPages;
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
