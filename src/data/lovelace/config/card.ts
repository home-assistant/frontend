import type { VisibilityCondition } from "../../../panels/lovelace/common/validate-condition";
import type {
  LovelaceGridOptions,
  LovelaceLayoutOptions,
} from "../../../panels/lovelace/types";

/**
 * Set by a strategy on the cards it generates in edit mode, for the controls
 * the panel showing them applies: `hideable` adds a show/hide toggle that
 * fires `item-visibility-changed` with `id`, and `interactive` keeps the
 * card usable, for edit controls the card carries itself.
 */
export interface LovelaceItemMetadata {
  id: string;
  hideable?: boolean;
  interactive?: boolean;
}

export interface LovelaceCardConfig {
  index?: number;
  view_index?: number;
  view_layout?: any;
  /** @deprecated Use `grid_options` instead */
  layout_options?: LovelaceLayoutOptions;
  grid_options?: LovelaceGridOptions;
  type: string;
  [key: string]: any;
  visibility?: VisibilityCondition[];
  disabled?: boolean;
  metadata?: LovelaceItemMetadata;
}
