import { DEFAULT_NAME_PARTS } from "../../../common/entity/entity_content";
import type { EntityBadgeConfig } from "../badges/types";
import type { BadgeSuggestion, BadgeSuggestionProvider } from "./types";

export const entityBadgeSuggestions: BadgeSuggestionProvider<EntityBadgeConfig> =
  {
    getEntitySuggestion(hass, entityId) {
      const suggestions: BadgeSuggestion<EntityBadgeConfig>[] = [
        {
          config: { type: "entity", entity: entityId },
        },
        {
          label: hass.localize(
            "ui.panel.lovelace.editor.badge_picker.with_name"
          ),
          config: {
            type: "entity",
            entity: entityId,
            label: DEFAULT_NAME_PARTS,
          },
        },
      ];
      return suggestions;
    },
  };
