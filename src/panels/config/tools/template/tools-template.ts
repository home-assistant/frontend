import "@home-assistant/webawesome/dist/components/divider/divider";
import {
  mdiContentCopy,
  mdiRestore,
  mdiTrashCanOutline,
  mdiViewSplitHorizontal,
  mdiViewSplitVertical,
} from "@mdi/js";
import memoizeOne from "memoize-one";
import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type {
  HASSDomEvent,
  HASSDomTargetEvent,
} from "../../../../common/dom/fire_event";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../../../common/translations/localize";
import { copyToClipboard } from "../../../../common/util/copy-clipboard";
import { debounce } from "../../../../common/util/debounce";
import "../../../../components/ha-alert";
import "../../../../components/ha-card";
import "../../../../components/ha-code-editor";
import "../../../../components/ha-dropdown-item";
import "../../../../components/ha-expansion-panel";
import "../../../../components/ha-icon-button";
import type { HaIconButtonToolbarItem } from "../../../../components/ha-icon-button-toolbar";
import "../../../../components/ha-spinner";
import "../../../../components/ha-split-panel";
import type { HaSplitPanel } from "../../../../components/ha-split-panel";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-tip";
import type {
  RenderTemplateResult,
  TemplateListeners,
} from "../../../../data/ws-templates";
import { configContext, connectionContext } from "../../../../data/context";
import { subscribeRenderTemplate } from "../../../../data/ws-templates";
import { showConfirmationDialog } from "../../../../dialogs/generic/show-dialog-box";
import { haStyle, haStyleScrollbar } from "../../../../resources/styles";
import { documentationUrlForVersion } from "../../../../util/documentation-url";
import { showToast } from "../../../../util/toast";

const DEMO_TEMPLATE = `{## Imitate available variables: ##}
{% set my_test_json = {
  "temperature": 25,
  "unit": "°C"
} %}

The temperature is {{ my_test_json.temperature }} {{ my_test_json.unit }}.

{% if is_state("sun.sun", "above_horizon") -%}
  The sun rose {{ relative_time(states.sun.sun.last_changed) }} ago.
{%- else -%}
  The sun will rise at {{ as_timestamp(state_attr("sun.sun", "next_rising")) | timestamp_local }}.
{%- endif %}

For loop example getting entity values in the weather domain:

{% for state in states.weather -%}
  {%- if loop.first %}The {% elif loop.last %} and the {% else %}, the {% endif -%}
  {{ state.name | lower }} is {{state.state_with_unit}}
{%- endfor %}.`;

// key resolves the label/description translation keys; path is passed through
// documentationUrlForVersion().
const TEMPLATE_DOCS_LINKS: { key: string; path: string }[] = [
  { key: "docs_introduction", path: "/docs/templating/introduction/" },
  { key: "docs_states", path: "/docs/templating/states/" },
  { key: "docs_debugging", path: "/docs/templating/debugging/" },
  { key: "docs_functions", path: "/template-functions/" },
];

const STORAGE_KEY_TEMPLATE = "panel-dev-template-template";
const STORAGE_KEY_SPLIT_POSITION = "panel-dev-template-split-position";
const STORAGE_KEY_SPLIT_ORIENTATION = "panel-dev-template-split-orientation";
const DEFAULT_SPLIT_POSITION = 50;

type SplitOrientation = "horizontal" | "vertical";

@customElement("tools-template")
class HaPanelDevTemplate extends LitElement {
  @property({ type: Boolean, reflect: true }) public narrow = false;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => value?.config?.version,
  })
  private _haVersion?: string;

  @consume({
    context: connectionContext,
    subscribe: true,
    transform: (value) => value?.connection,
  })
  private _connection!: Connection;

  @state() private _error?: string;

  @state() private _errorLevel?: "ERROR" | "WARNING";

  @state() private _rendering = false;

  @state() private _templateResult?: RenderTemplateResult;

  @state() private _unsubRenderTemplate?: Promise<UnsubscribeFunc>;

  @state() private _splitPosition = DEFAULT_SPLIT_POSITION;

  @state() private _splitOrientation: SplitOrientation = "horizontal";

  private _template = "";

  private _inited = false;

  // Bumped on every (re)subscribe so a superseded render can be detected and
  // its late-arriving results discarded.
  private _subscribeRequestId = 0;

  public connectedCallback() {
    super.connectedCallback();
    if (this._template && !this._unsubRenderTemplate) {
      this._subscribeTemplate();
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribeTemplate();
  }

  protected firstUpdated() {
    if (localStorage && localStorage[STORAGE_KEY_TEMPLATE]) {
      this._template = localStorage[STORAGE_KEY_TEMPLATE];
    } else {
      this._template = DEMO_TEMPLATE;
    }
    const storedPosition = localStorage?.[STORAGE_KEY_SPLIT_POSITION];
    if (storedPosition) {
      const parsed = parseFloat(storedPosition);
      if (!isNaN(parsed) && parsed >= 0 && parsed <= 100) {
        this._splitPosition = parsed;
      }
    }
    if (localStorage?.[STORAGE_KEY_SPLIT_ORIENTATION] === "vertical") {
      this._splitOrientation = "vertical";
    }
    this._subscribeTemplate();
    this._inited = true;
  }

  protected render() {
    const type = typeof this._templateResult?.result;
    const resultType =
      type === "object"
        ? Array.isArray(this._templateResult?.result)
          ? "list"
          : "dict"
        : type;

    const editorCard = this._renderEditorCard();
    const resultCard = this._renderResultCard(resultType);

    // On narrow viewports side-by-side is too cramped, so force the stacked
    // layout and hide the orientation toggle.
    const orientation = this.narrow ? "vertical" : this._splitOrientation;

    return html`
      <div class="about">
        <ha-expansion-panel
          .header=${this._localize(
            "ui.panel.config.tools.tabs.templates.about"
          )}
          outlined
        >
          <div class="description">
            <p>
              ${this._localize(
                "ui.panel.config.tools.tabs.templates.description"
              )}
            </p>
            <p>
              ${this._localize(
                "ui.panel.config.tools.tabs.templates.engine_info"
              )}
            </p>
            <h3>
              ${this._localize(
                "ui.panel.config.tools.tabs.templates.learn_more"
              )}
            </h3>
            <ul>
              ${TEMPLATE_DOCS_LINKS.map(
                (link) => html`
                  <li>
                    <a
                      href=${documentationUrlForVersion(this._haVersion ?? "", link.path)}
                      target="_blank"
                      rel="noreferrer"
                      >${this._localize(
                        `ui.panel.config.tools.tabs.templates.${link.key}` as LocalizeKeys
                      )}</a
                    >
                    <span class="link-description"
                      >${this._localize(
                        `ui.panel.config.tools.tabs.templates.${link.key}_description` as LocalizeKeys
                      )}</span
                    >
                  </li>
                `
              )}
            </ul>
          </div>
        </ha-expansion-panel>
      </div>

      <ha-split-panel
        class="panes ${orientation === "vertical" ? "vertical" : ""}"
        .position=${this._splitPosition}
        .defaultPosition=${DEFAULT_SPLIT_POSITION}
        .orientation=${orientation}
        snap="50%"
        @wa-reposition=${this._splitRepositioned}
        @resize-action=${this._handleSplitResizeAction}
      >
        <div slot="start" class="pane">${editorCard}</div>
        <div slot="end" class="pane">${resultCard}</div>
        ${
          this.narrow
            ? nothing
            : html`
                ${this._renderOrientationToggle()}
                <ha-dropdown-item slot="menu-top" value="toggle-orientation">
                  <ha-svg-icon
                    slot="icon"
                    .path=${
                      this._splitOrientation === "vertical"
                        ? mdiViewSplitVertical
                        : mdiViewSplitHorizontal
                    }
                  ></ha-svg-icon>
                  ${this._localize(
                    this._splitOrientation === "vertical"
                      ? "ui.panel.config.tools.tabs.templates.side_by_side_view"
                      : "ui.panel.config.tools.tabs.templates.stacked_view"
                  )}
                </ha-dropdown-item>
                <wa-divider slot="menu-top"></wa-divider>
              `
        }
      </ha-split-panel>
    `;
  }

  private _renderOrientationToggle() {
    const label = this._localize(
      this._splitOrientation === "vertical"
        ? "ui.panel.config.tools.tabs.templates.layout_side_by_side"
        : "ui.panel.config.tools.tabs.templates.layout_stacked"
    );
    return html`
      <button
        type="button"
        slot="divider"
        class="divider-toggle"
        .title=${label}
        aria-label=${label}
        @click=${this._toggleOrientation}
      >
        <ha-svg-icon
          .path=${
            this._splitOrientation === "vertical"
              ? mdiViewSplitVertical
              : mdiViewSplitHorizontal
          }
        ></ha-svg-icon>
      </button>
    `;
  }

  // Reset/clear live in the editor toolbar next to the built-in undo/redo,
  // copy, search and fullscreen buttons; the trailing divider separates them.
  private _editorToolbarItems = memoizeOne(
    (localize: LocalizeFunc): (HaIconButtonToolbarItem | string)[] => [
      {
        id: "restore-demo",
        label: localize("ui.panel.config.tools.tabs.templates.reset"),
        path: mdiRestore,
        action: () => this._restoreDemo(),
      },
      {
        id: "clear",
        label: localize("ui.common.clear"),
        path: mdiTrashCanOutline,
        action: () => this._clear(),
      },
      "divider",
    ]
  );

  private _renderEditorCard() {
    return html`
      <ha-card
        class="edit-pane"
        header=${this._localize("ui.panel.config.tools.tabs.templates.editor")}
      >
        <div class="card-content">
          <ha-code-editor
            mode="jinja2"
            .value=${this._template}
            .error=${this._error}
            .toolbarItems=${this._editorToolbarItems(this._localize)}
            autofocus
            autocomplete-entities
            autocomplete-icons
            @value-changed=${this._templateChanged}
            dir="ltr"
          ></ha-code-editor>
        </div>
        ${
          this.narrow
            ? nothing
            : html`
                <ha-tip>
                  ${this._localize(
                    "ui.panel.config.tools.tabs.templates.keyboard_tip",
                    {
                      autocomplete: html`<kbd
                          >${this._localize(
                            "ui.dialogs.shortcuts.keys.ctrl"
                          )}</kbd
                        >+<kbd>Space</kbd>`,
                    }
                  )}
                </ha-tip>
              `
        }
      </ha-card>
    `;
  }

  private _renderResultCard(resultType: string) {
    const showEmptyState =
      !this._error && !this._rendering && !this._template?.trim();

    return html`
      <ha-card
        class="render-pane"
        header=${this._localize("ui.panel.config.tools.tabs.templates.result")}
      >
        <div class="card-content ha-scrollbar">
          ${
            this._rendering
              ? html`<ha-spinner
                  class="render-spinner"
                  size="small"
                ></ha-spinner>`
              : ""
          }
          ${
            this._error
              ? html`<ha-alert
                  alert-type=${this._errorLevel?.toLowerCase() || "error"}
                  >${this._error}</ha-alert
                >`
              : nothing
          }
          ${
            showEmptyState
              ? html`<div class="empty">
                  ${this._localize(
                    "ui.panel.config.tools.tabs.templates.result_placeholder"
                  )}
                </div>`
              : this._templateResult
                ? html`
                    <div class="result-output">
                      <div class="result-header">
                        <span class="result-type">
                          ${this._localize(
                            "ui.panel.config.tools.tabs.templates.result_type"
                          )}:
                          ${resultType}
                        </span>
                        <ha-icon-button
                          .path=${mdiContentCopy}
                          .label=${this._localize(
                            "ui.panel.config.tools.tabs.templates.copy_result"
                          )}
                          @click=${this._copyResult}
                        ></ha-icon-button>
                      </div>
                      <!-- prettier-ignore -->
                      <pre class="rendered">${this._resultText()}</pre>
                    </div>
                    ${this._renderListeners(this._templateResult.listeners)}
                  `
                : nothing
          }
        </div>
      </ha-card>
    `;
  }

  private _renderListeners(listeners?: TemplateListeners) {
    if (!listeners) {
      return nothing;
    }

    const watched = [
      {
        key: "ui.panel.config.tools.tabs.templates.domain" as const,
        values: [...listeners.domains].sort(),
      },
      {
        key: "ui.panel.config.tools.tabs.templates.entity" as const,
        values: [...listeners.entities].sort(),
      },
    ].filter((group) => group.values.length);

    return html`
      <div class="listeners">
        ${
          listeners.time
            ? html`<p>
                ${this._localize("ui.panel.config.tools.tabs.templates.time")}
              </p>`
            : nothing
        }
        ${
          listeners.all
            ? html`<ha-alert alert-type="warning">
                ${this._localize(
                  "ui.panel.config.tools.tabs.templates.all_listeners"
                )}
              </ha-alert>`
            : watched.length
              ? html`
                  <p>
                    ${this._localize(
                      "ui.panel.config.tools.tabs.templates.listeners"
                    )}
                  </p>
                  <dl class="listener-list">
                    ${watched.map(
                      (group) => html`
                        <dt>${this._localize(group.key)}</dt>
                        <dd>
                          ${group.values.map(
                            (value) => html`<code>${value}</code>`
                          )}
                        </dd>
                      `
                    )}
                  </dl>
                `
              : listeners.time
                ? nothing
                : html`<ha-alert alert-type="info">
                    ${this._localize(
                      "ui.panel.config.tools.tabs.templates.no_listeners"
                    )}
                  </ha-alert>`
        }
      </div>
    `;
  }

  private _resultText() {
    const result: unknown = this._templateResult?.result;

    return typeof result === "object"
      ? JSON.stringify(result, null, 2)
      : String(result);
  }

  private async _copyResult() {
    await copyToClipboard(this._resultText());
    showToast(this, {
      message: this._localize("ui.common.copied_clipboard"),
    });
  }

  private _splitRepositioned(ev: HASSDomTargetEvent<HaSplitPanel>) {
    this._splitPosition = (ev.target as HaSplitPanel).position;
    this._storeSplitPosition();
  }

  private _handleSplitResizeAction(
    ev: HASSDomEvent<HASSDomEvents["resize-action"]>
  ) {
    if (ev.detail.action === "toggle-orientation") {
      this._toggleOrientation();
    }
  }

  private _toggleOrientation() {
    this._splitOrientation =
      this._splitOrientation === "vertical" ? "horizontal" : "vertical";
    if (this._inited) {
      localStorage[STORAGE_KEY_SPLIT_ORIENTATION] = this._splitOrientation;
    }
  }

  private _storeSplitPosition = debounce(
    () => {
      if (!this._inited) {
        return;
      }
      localStorage[STORAGE_KEY_SPLIT_POSITION] = String(this._splitPosition);
    },
    500,
    false
  );

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleScrollbar,
      css`
        :host {
          display: flex;
          flex-direction: column;
          height: 100%;
        }

        .about {
          flex: none;
          padding: var(--ha-space-4);
          padding-bottom: 0;
        }

        .about a {
          color: var(--primary-color);
        }

        .panes {
          flex: 1;
          min-height: 0;
          box-sizing: border-box;
          padding: var(--ha-space-4);
          --ha-split-panel-min: 20%;
          --ha-split-panel-max: 80%;
          --ha-split-panel-divider-hit-area: var(--ha-space-4);
          /* The orientation toggle is slotted into the divider as its handle */
          --ha-split-panel-grip-display: none;
        }

        /* Orientation toggle that lives on the divider. Clicking it toggles
           orientation; resizing is done by dragging the divider elsewhere. */
        .divider-toggle {
          position: relative;
          z-index: 1;
          flex: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-sizing: border-box;
          width: 24px;
          height: 24px;
          margin: 0;
          padding: 0;
          border: 1px solid var(--divider-color);
          border-radius: 50%;
          background-color: var(--card-background-color);
          color: var(--secondary-text-color);
          cursor: pointer;
          --mdc-icon-size: 16px;
          transition:
            color var(--ha-animation-duration-fast) ease-out,
            border-color var(--ha-animation-duration-fast) ease-out;
        }

        @media (hover: hover) {
          .divider-toggle:hover {
            color: var(--primary-color);
            border-color: var(--primary-color);
          }
        }

        .divider-toggle:focus-visible {
          outline: none;
          color: var(--primary-color);
          border-color: var(--primary-color);
        }

        .pane {
          display: flex;
          min-width: 0;
          height: 100%;
          box-sizing: border-box;
          contain: size;
        }

        .pane[slot="start"] {
          padding-inline-end: var(--ha-space-4);
        }

        .pane[slot="end"] {
          padding-inline-start: var(--ha-space-4);
        }

        .panes.vertical .pane[slot="start"] {
          padding-inline-end: 0;
          padding-block-end: var(--ha-space-4);
        }

        .panes.vertical .pane[slot="end"] {
          padding-inline-start: 0;
          padding-block-start: var(--ha-space-4);
        }

        .pane ha-card {
          flex: 1;
          min-width: 0;
        }

        ha-card {
          display: flex;
          flex-direction: column;
          height: 100%;
          margin: 0;
        }

        .edit-pane .card-content {
          flex: 1;
          min-height: 0;
          display: flex;
        }

        .edit-pane ha-code-editor {
          flex: 1;
          min-width: 0;
          min-height: 0;
          --code-mirror-height: 100%;
        }

        .render-pane .card-content {
          flex: 1;
          min-height: 0;
          overflow: auto;
          display: flex;
          flex-direction: column;
          gap: var(--ha-space-4);
        }

        .edit-pane {
          direction: var(--direction);
        }

        .render-spinner {
          position: absolute;
          top: var(--ha-space-2);
          right: var(--ha-space-2);
          inset-inline-end: var(--ha-space-2);
          inset-inline-start: initial;
        }

        ha-alert {
          display: block;
        }

        .result-output {
          flex: none;
          border: 1px solid var(--divider-color);
          border-radius: var(--ha-border-radius-sm);
          overflow: hidden;
          background-color: var(--ha-color-fill-neutral-quiet-resting);
        }

        .result-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: var(--ha-space-2);
          height: 28px;
          padding-inline: var(--ha-space-3) var(--ha-space-1);
          border-bottom: 1px solid var(--divider-color);
          background-color: var(
            --code-editor-gutter-color,
            var(--secondary-background-color)
          );
        }

        .result-type {
          color: var(--secondary-text-color);
          font-size: var(--ha-font-size-s);
          font-weight: var(--ha-font-weight-medium);
        }

        .result-header ha-icon-button {
          --ha-icon-button-size: 24px;
          --mdc-icon-size: 18px;
          color: var(--secondary-text-color);
        }

        /* Splitting the viewport leaves no room to edit once the on-screen
           keyboard opens, so let the cards grow and the page scroll. */
        :host([narrow]) {
          height: auto;
        }

        :host([narrow]) .panes {
          display: block;
        }

        :host([narrow]) .panes::part(divider) {
          display: none;
        }

        :host([narrow]) .pane {
          height: auto;
          contain: none;
        }

        :host([narrow]) .panes .pane[slot="start"] {
          padding-block-end: 0;
        }

        :host([narrow]) .edit-pane ha-code-editor {
          --code-mirror-height: auto;
        }

        .empty {
          display: flex;
          align-items: center;
          justify-content: center;
          height: 100%;
          min-height: 120px;
          padding: var(--ha-space-4);
          text-align: center;
          color: var(--secondary-text-color);
        }

        .rendered {
          font-family: var(--ha-font-family-code);
          -webkit-font-smoothing: var(--ha-font-smoothing);
          -moz-osx-font-smoothing: var(--ha-moz-osx-font-smoothing);
          white-space: pre-wrap;
          overflow-wrap: anywhere;
          padding: var(--ha-space-3);
          margin: 0;
          direction: ltr;
        }

        p {
          margin-block: 0;
        }

        .listeners {
          display: flex;
          flex-direction: column;
          gap: var(--ha-space-2);
          color: var(--secondary-text-color);
          font-size: var(--ha-font-size-s);
        }

        .listener-list {
          display: grid;
          grid-template-columns: auto minmax(0, 1fr);
          gap: var(--ha-space-3) var(--ha-space-4);
          margin: 0;
        }

        .listener-list dt {
          font-weight: var(--ha-font-weight-medium);
        }

        .listener-list dd {
          display: flex;
          flex-direction: column;
          gap: var(--ha-space-1);
          margin: 0;
        }

        .listener-list code {
          font-family: var(--ha-font-family-code);
          color: var(--primary-text-color);
          overflow-wrap: anywhere;
        }

        ul {
          margin-block: 0;
        }
        .description > p {
          margin-block-start: 0;
        }
        .description > ul {
          margin-block-start: var(--ha-space-1);
          margin-block-end: var(--ha-space-1);
        }
        .description > h3 {
          font-size: var(--ha-font-size-m);
          font-weight: var(--ha-font-weight-medium);
          margin-block-end: var(--ha-space-1);
        }
        .description li {
          margin-block-end: var(--ha-space-1);
        }
        .description .link-description {
          color: var(--secondary-text-color);
        }

        ha-tip {
          padding: 0 var(--ha-space-4) var(--ha-space-4);
          display: block;
        }

        kbd {
          display: inline-block;
          font-family: var(--ha-font-family-code);
          font-size: 0.85em;
          padding: 1px 5px;
          border: 1px solid var(--divider-color);
          border-radius: var(--ha-border-radius-xs);
          background-color: var(--secondary-background-color);
          white-space: nowrap;
        }
      `,
    ];
  }

  private _debounceRender = debounce(
    () => {
      this._subscribeTemplate();
      this._storeTemplate();
    },
    500,
    false
  );

  private _templateChanged(ev) {
    this._template = ev.detail.value;
    if (this._error) {
      this._error = undefined;
      this._errorLevel = undefined;
    }
    this._debounceRender();
  }

  private async _subscribeTemplate() {
    const requestId = ++this._subscribeRequestId;
    this._rendering = true;
    await this._unsubscribeTemplate();
    // A newer render started while we were unsubscribing; let it win so we do
    // not leave a stale subscription running that overwrites the result.
    if (requestId !== this._subscribeRequestId) {
      return;
    }
    this._error = undefined;
    this._errorLevel = undefined;
    this._templateResult = undefined;
    try {
      this._unsubRenderTemplate = subscribeRenderTemplate(
        this._connection,
        (result) => {
          // Ignore results from a render that has since been superseded.
          if (requestId !== this._subscribeRequestId) {
            return;
          }
          if ("error" in result) {
            // We show the latest error, or a warning if there are no errors
            if (result.level === "ERROR" || this._errorLevel !== "ERROR") {
              this._error = result.error;
              this._errorLevel = result.level;
            }
          } else {
            this._templateResult = result;
          }
        },
        {
          template: this._template,
          timeout: 3,
          report_errors: true,
        }
      );
      await this._unsubRenderTemplate;
    } catch (err: any) {
      this._error = "Unknown error";
      this._errorLevel = undefined;
      if (err.message) {
        this._error = err.message;
        this._errorLevel = undefined;
        this._templateResult = undefined;
      }
      this._unsubRenderTemplate = undefined;
    } finally {
      this._rendering = false;
    }
  }

  private async _unsubscribeTemplate(): Promise<void> {
    if (!this._unsubRenderTemplate) {
      return;
    }

    try {
      const unsub = await this._unsubRenderTemplate;
      unsub();
      this._unsubRenderTemplate = undefined;
    } catch (err: any) {
      if (err.code === "not_found") {
        // If we get here, the connection was probably already closed. Ignore.
      } else {
        throw err;
      }
    }
  }

  private _storeTemplate() {
    if (!this._inited) {
      return;
    }
    localStorage[STORAGE_KEY_TEMPLATE] = this._template;
  }

  private async _restoreDemo() {
    if (
      !(await showConfirmationDialog(this, {
        text: this._localize(
          "ui.panel.config.tools.tabs.templates.confirm_reset"
        ),
        warning: true,
      }))
    ) {
      return;
    }
    this._template = DEMO_TEMPLATE;
    this._subscribeTemplate();
    delete localStorage[STORAGE_KEY_TEMPLATE];
  }

  private async _clear() {
    if (
      !(await showConfirmationDialog(this, {
        text: this._localize(
          "ui.panel.config.tools.tabs.templates.confirm_clear"
        ),
        warning: true,
      }))
    ) {
      return;
    }
    this._unsubscribeTemplate();
    this._template = "";
    // An empty template shows the placeholder empty state.
    this._templateResult = undefined;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "tools-template": HaPanelDevTemplate;
  }
}
