import type { ContextType } from "@lit/context";
import {
  mdiAccount,
  mdiFile,
  mdiOpenInNew,
  mdiPencilOutline,
  mdiWeb,
} from "@mdi/js";
import Fuse from "fuse.js";
import type { CSSResultGroup } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import type {
  HASSDomCurrentTargetEvent,
  HASSDomTargetEvent,
} from "../../../common/dom/fire_event";
import { stringCompare } from "../../../common/string/compare";
import "../../../components/ha-adaptive-dialog";
import "../../../components/ha-icon-next";
import "../../../components/ha-spinner";
import "../../../components/ha-tip";
import "../../../components/input/ha-input-search";
import "../../../components/item/ha-list-item-button";
import "../../../components/list/ha-list-base";
import type { HaInputSearch } from "../../../components/input/ha-input-search";
import { showAutomationEditor } from "../../../data/automation";
import type {
  Blueprint,
  BlueprintDomain,
  BlueprintSourceType,
  Blueprints,
} from "../../../data/blueprint";
import {
  fetchBlueprints,
  getBlueprintSourceType,
} from "../../../data/blueprint";
import {
  apiContext,
  configContext,
  internationalizationContext,
} from "../../../data/context";
import { showScriptEditor } from "../../../data/script";
import { DialogMixin } from "../../../dialogs/dialog-mixin";
import {
  type FuseWeightedKey,
  multiTermSearch,
} from "../../../resources/fuseMultiTerm";
import { mdiHomeAssistant } from "../../../resources/home-assistant-logo-svg";
import { haStyle, haStyleDialog } from "../../../resources/styles";
import { documentationUrl } from "../../../util/documentation-url";
import type { NewAutomationDialogParams } from "./show-dialog-new-automation";

const SOURCE_TYPE_ICONS: Record<BlueprintSourceType, string> = {
  local: mdiFile,
  community: mdiAccount,
  homeassistant: mdiHomeAssistant,
};

const BLUEPRINT_SEARCH_KEYS: FuseWeightedKey[] = [
  { name: "name", weight: 10 },
  { name: "description", weight: 7 },
  { name: "author", weight: 5 },
  { name: "sourceType", weight: 3 },
];

@customElement("ha-dialog-new-automation")
class DialogNewAutomation extends DialogMixin<NewAutomationDialogParams>(
  LitElement
) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _config!: ContextType<typeof configContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _mode: BlueprintDomain = "automation";

  @state() public blueprints?: Blueprints;

  @state() private _loadingBlueprints = false;

  @state() private _filter = "";

  public connectedCallback(): void {
    super.connectedCallback();
    this._mode = this.params?.mode || "automation";
    this._loadingBlueprints = true;

    fetchBlueprints(this._api.callWS, this._mode)
      .then((blueprints) => {
        this.blueprints = blueprints;
      })
      .finally(() => {
        this._loadingBlueprints = false;
      });
  }

  private _processedBlueprints = memoizeOne((blueprints?: Blueprints) => {
    if (!blueprints) {
      return [];
    }
    const result = Object.entries(blueprints)
      .filter((entry): entry is [string, Blueprint] => !("error" in entry[1]))
      .map(([path, blueprint]) => {
        const sourceType = getBlueprintSourceType(blueprint);

        return {
          ...blueprint.metadata,
          sourceType,
          path,
        };
      });
    return result.sort((a, b) =>
      stringCompare(a.name, b.name, this._i18n.locale.language)
    );
  });

  private _blueprintFuseIndex = memoizeOne(
    (blueprints: ReturnType<DialogNewAutomation["_processedBlueprints"]>) =>
      Fuse.createIndex(BLUEPRINT_SEARCH_KEYS, blueprints)
  );

  private _filteredBlueprints = memoizeOne(
    (
      blueprints: ReturnType<DialogNewAutomation["_processedBlueprints"]>,
      filter: string
    ) =>
      multiTermSearch(
        blueprints,
        filter,
        BLUEPRINT_SEARCH_KEYS,
        this._blueprintFuseIndex(blueprints)
      )
  );

  protected render() {
    if (!this.params) {
      return nothing;
    }

    const processedBlueprints = this._processedBlueprints(this.blueprints);
    const filteredBlueprints = this._filteredBlueprints(
      processedBlueprints,
      this._filter
    );

    return html`
      <ha-adaptive-dialog
        open
        flexcontent
        header-title=${this._i18n.localize(
          `ui.panel.config.${this._mode}.dialog_new.header`
        )}
      >
        <div class="content-wrapper">
          ${
            processedBlueprints.length > 5
              ? html`<ha-input-search
                  appearance="outlined"
                  autofocus
                  .value=${this._filter}
                  .placeholder=${this._i18n.localize("ui.common.search")}
                  @input=${this._handleSearchChange}
                ></ha-input-search>`
              : nothing
          }
          <ha-list-base>
            <ha-list-item-button
              .headline=${this._i18n.localize(
                `ui.panel.config.${this._mode}.dialog_new.create_empty`
              )}
              .supportingText=${this._i18n.localize(
                `ui.panel.config.${this._mode}.dialog_new.create_empty_description`
              )}
              @click=${this._blank}
            >
              <ha-svg-icon slot="start" .path=${mdiPencilOutline}></ha-svg-icon>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
          </ha-list-base>
          <div class="blueprints-container">
            <div class="blueprints-list ha-scrollbar">
              ${
                this._loadingBlueprints
                  ? html`<div class="spinner">
                      <ha-spinner></ha-spinner>
                    </div>`
                  : html`
                      <ha-list-base>
                        ${filteredBlueprints.map(
                          (blueprint) => html`
                            <ha-list-item-button
                              .headline=${blueprint.name}
                              .supportingText=${
                                blueprint.author
                                  ? this._i18n.localize(
                                      `ui.panel.config.${this._mode}.dialog_new.blueprint_source.author`,
                                      { author: blueprint.author }
                                    )
                                  : this._i18n.localize(
                                      `ui.panel.config.${this._mode}.dialog_new.blueprint_source.${blueprint.sourceType}`
                                    )
                              }
                              data-path=${blueprint.path}
                              @click=${this._blueprint}
                            >
                              <ha-svg-icon
                                slot="start"
                                .path=${SOURCE_TYPE_ICONS[blueprint.sourceType]}
                              ></ha-svg-icon>
                              <ha-icon-next slot="end"></ha-icon-next>
                            </ha-list-item-button>
                          `
                        )}
                        ${
                          processedBlueprints.length === 0
                            ? html`<ha-list-item-button
                                .href=${documentationUrl(
                                  this._config,
                                  "/get-blueprints"
                                )}
                                target="_blank"
                                rel="noreferrer noopener"
                                .headline=${this._i18n.localize(
                                  `ui.panel.config.${this._mode}.dialog_new.create_blueprint`
                                )}
                                .supportingText=${this._i18n.localize(
                                  `ui.panel.config.${this._mode}.dialog_new.create_blueprint_description`
                                )}
                              >
                                <ha-svg-icon
                                  slot="start"
                                  .path=${mdiWeb}
                                ></ha-svg-icon>
                                <ha-svg-icon
                                  slot="end"
                                  .path=${mdiOpenInNew}
                                ></ha-svg-icon>
                              </ha-list-item-button>`
                            : nothing
                        }
                      </ha-list-base>
                      ${
                        processedBlueprints.length > 0 &&
                        filteredBlueprints.length === 0
                          ? html`
                              <div class="empty-search">
                                ${this._i18n.localize(
                                  `ui.panel.config.${this._mode}.dialog_new.no_blueprints_match_search`
                                )}
                              </div>
                            `
                          : nothing
                      }
                      ${
                        processedBlueprints.length > 0
                          ? html`
                              <ha-tip>
                                <a
                                  href=${documentationUrl(
                                    this._config,
                                    "/get-blueprints"
                                  )}
                                  target="_blank"
                                  rel="noreferrer noopener"
                                >
                                  ${this._i18n.localize(
                                    `ui.panel.config.${this._mode}.dialog_new.discover_blueprint_tip`
                                  )}
                                </a>
                              </ha-tip>
                            `
                          : nothing
                      }
                    `
              }
            </div>
          </div>
        </div>
      </ha-adaptive-dialog>
    `;
  }

  private _handleSearchChange(ev: HASSDomTargetEvent<HaInputSearch>) {
    this._filter = ev.target.value ?? "";
  }

  private _blueprint(ev: HASSDomCurrentTargetEvent<HTMLElement>) {
    const path = ev.currentTarget.dataset.path!;
    if (this._mode === "script") {
      showScriptEditor({ use_blueprint: { path } });
    } else {
      showAutomationEditor({ use_blueprint: { path } });
    }
  }

  private _blank() {
    if (this._mode === "script") {
      showScriptEditor();
    } else {
      showAutomationEditor();
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        ha-adaptive-dialog {
          --dialog-content-padding: 0;
          --ha-dialog-min-height: min(
            720px,
            calc(
              100vh - max(
                  var(--safe-area-inset-bottom),
                  var(--ha-space-4)
                ) - max(var(--safe-area-inset-top), var(--ha-space-4))
            )
          );
          --ha-dialog-max-height: var(--ha-dialog-min-height);
        }
        :host {
          --ha-bottom-sheet-height: 85vh;
          --ha-bottom-sheet-max-height: 85vh;
        }

        /* A custom property takes any value, so it can't fall back to the
           declaration before it. */
        @supports (height: 1dvh) {
          ha-adaptive-dialog {
            --ha-dialog-min-height: min(
              720px,
              calc(
                100dvh - max(
                    var(--safe-area-inset-bottom),
                    var(--ha-space-4)
                  ) - max(var(--safe-area-inset-top), var(--ha-space-4))
              )
            );
          }

          :host {
            --ha-bottom-sheet-height: 85dvh;
            --ha-bottom-sheet-max-height: 85dvh;
          }
        }
        @media all and (min-width: 550px) {
          ha-adaptive-dialog {
            --mdc-dialog-min-width: 500px;
          }
        }
        .content-wrapper {
          display: flex;
          flex-direction: column;
          min-height: 0;
          height: 100%;
        }
        .blueprints-container {
          display: flex;
          flex-direction: column;
          flex: 1;
          min-height: 0;
          border-top: 1px solid var(--divider-color);
        }
        ha-input-search {
          padding: 0 var(--ha-space-3);
        }
        .blueprints-list {
          overflow-y: auto;
          min-height: 0;
          padding-bottom: var(--ha-space-2);
        }
        .spinner {
          display: flex;
          justify-content: center;
          padding: var(--ha-space-8) 0;
        }
        ha-list-base {
          --ha-list-padding: var(--ha-space-2) 0;
        }
        ha-list-item-button ha-icon-next,
        ha-list-item-button ha-svg-icon {
          color: var(--secondary-text-color);
        }
        ha-tip {
          margin: var(--ha-space-2) var(--ha-space-4);
        }
        .empty-search {
          color: var(--secondary-text-color);
          padding: var(--ha-space-4);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-dialog-new-automation": DialogNewAutomation;
  }
}
