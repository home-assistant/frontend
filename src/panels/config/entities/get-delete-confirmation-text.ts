import type { TemplateResult } from "lit";
import { html } from "lit";
import { formatListWithAnds } from "../../../common/string/format-list";
import type { ExtEntityRegistryEntry } from "../../../data/entity/entity_registry";
import { findRelated } from "../../../data/search";
import type { LocalizeFunc } from "../../../common/translations/localize";
import type { FrontendLocaleData } from "../../../data/translation";
import type { HomeAssistantApi } from "../../../types";

const RELATED_ENTITY_DOMAINS = ["automation", "script", "group", "scene"];

export const getDeleteConfirmationText = async (
  api: HomeAssistantApi,
  localize: LocalizeFunc,
  locale: FrontendLocaleData,
  entry: ExtEntityRegistryEntry,
  name: string | undefined
): Promise<string | TemplateResult> => {
  const mainText = localize(
    "ui.dialogs.entity_registry.editor.confirm_delete",
    { entity_name: name }
  );

  try {
    const related = await findRelated(api, "entity", entry.entity_id);

    const relatedItems = RELATED_ENTITY_DOMAINS.map((domain) => {
      const count = related[domain]?.length || 0;
      if (count === 0) {
        return undefined;
      }
      return localize(
        `ui.dialogs.entity_registry.editor.confirm_delete_count.${domain}`,
        { count }
      );
    }).filter((item): item is string => Boolean(item));

    if (relatedItems.length === 0) {
      return mainText;
    }

    return html`${mainText} <br /><br />
      ${localize("ui.dialogs.entity_registry.editor.confirm_delete_related", {
        items: formatListWithAnds(locale, relatedItems),
      })}`;
  } catch (_err) {
    return mainText;
  }
};
