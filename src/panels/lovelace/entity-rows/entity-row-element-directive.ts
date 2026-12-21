import { Directive, directive } from "lit/directive";
import { computeDomain } from "../../../common/entity/compute_domain";
import type { HuiErrorCard } from "../cards/hui-error-card";
import { createRowElement } from "../create-element/create-row-element";
import type { EntityConfig, LovelaceRow } from "./types";

const deviceRowConfig = (entity: string, name: string): EntityConfig => ({
  entity,
  name,
  // Use the update icon alongside the other device settings.
  image: computeDomain(entity) === "update" ? "" : undefined,
});

class EntityRowDirective extends Directive {
  private _element?: LovelaceRow | HuiErrorCard;

  private _entityId?: string;

  private _name?: string;

  render(entityId: string, name: string) {
    if (
      !this._element ||
      (this._entityId !== entityId &&
        computeDomain(entityId) !== computeDomain(this._entityId!))
    ) {
      this._element = createRowElement(deviceRowConfig(entityId, name));
    } else if (this._entityId !== entityId || this._name !== name) {
      (this._element as LovelaceRow).setConfig?.(
        deviceRowConfig(entityId, name)
      );
    }
    this._entityId = entityId;
    this._name = name;
    return this._element;
  }
}

export const entityRowElement = directive(EntityRowDirective);
