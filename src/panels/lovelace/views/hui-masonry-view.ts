import { mdiPlus } from "@mdi/js";
import type { PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import type { ConfigPath } from "../../../common/util/config-path";
import { fireEvent } from "../../../common/dom/fire_event";
import { nextRender } from "../../../common/util/render-status";
import "../../../components/ha-button";
import "../../../components/ha-svg-icon";
import { uiContext } from "../../../data/context";
import type { LovelaceViewElement } from "../../../data/lovelace";
import type { LovelaceViewConfig } from "../../../data/lovelace/config/view";
import type { HomeAssistantUI } from "../../../types";
import type { HuiBadge } from "../badges/hui-badge";
import "../badges/hui-view-badges";
import type { HuiCard } from "../cards/hui-card";
import { computeCardSize } from "../common/compute-card-size";
import type { Lovelace } from "../types";

// Find column with < 5 size, else smallest column
const getColumnIndex = (columnSizes: number[], size: number) => {
  let minIndex = 0;
  for (let i = 0; i < columnSizes.length; i++) {
    if (columnSizes[i] < 5) {
      minIndex = i;
      break;
    }
    if (columnSizes[i] < columnSizes[minIndex]) {
      minIndex = i;
    }
  }

  columnSizes[minIndex] += size;

  return minIndex;
};

@customElement("hui-masonry-view")
export class MasonryView extends LitElement implements LovelaceViewElement {
  @property({ attribute: false }) public lovelace?: Lovelace;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public path?: ConfigPath;

  @property({ attribute: false }) public isStrategy = false;

  @property({ attribute: false }) public cards: HuiCard[] = [];

  @property({ attribute: false }) public badges: HuiBadge[] = [];

  @state() private _columns?: number;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: ({ dockedSidebar }) => dockedSidebar,
  })
  private _dockedSidebar?: HomeAssistantUI["dockedSidebar"];

  private _createColumnsIteration = 0;

  private _renderedColumns?: number;

  private _mqls?: MediaQueryList[];

  private _mqlListenerRef?: () => void;

  private _resolveInitialRender?: () => void;

  public initialRenderComplete = new Promise<void>((resolve) => {
    this._resolveInitialRender = resolve;
  });

  public connectedCallback() {
    super.connectedCallback();
    this._initMqls();
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._mqls?.forEach((mql) => {
      mql.removeEventListener("change", this._mqlListenerRef!);
    });
    this._mqlListenerRef = undefined;
    this._mqls = undefined;
  }

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  public setConfig(_config: LovelaceViewConfig): void {}

  protected render(): TemplateResult {
    const editMode = Boolean(this.lovelace?.editMode) && !this.isStrategy;
    return html`
      <hui-view-badges
        .badges=${this.badges}
        .lovelace=${this.lovelace}
        .editMode=${editMode}
        .path=${[...this.path!, "badges"]}
        show-add-label
      ></hui-view-badges>
      <div id="columns" class=${editMode ? "edit-mode" : ""}></div>
      ${
        editMode
          ? html`
              <ha-button size="l" @click=${this._addCard}>
                <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
                ${this._localize("ui.panel.lovelace.editor.edit_card.add")}
              </ha-button>
            `
          : ""
      }
    `;
  }

  private _initMqls() {
    this._mqls = [300, 600, 900, 1200].map((width) => {
      const mql = window.matchMedia(`(min-width: ${width}px)`);
      if (!this._mqlListenerRef) {
        this._mqlListenerRef = this._updateColumns.bind(this);
      }
      mql.addEventListener("change", this._mqlListenerRef);
      return mql;
    });
  }

  private get mqls(): MediaQueryList[] {
    if (!this._mqls) {
      this._initMqls();
    }
    return this._mqls!;
  }

  public willUpdate(changedProperties: PropertyValues) {
    super.willUpdate(changedProperties);

    if (this.lovelace?.editMode) {
      import("./default-view-editable");
    }

    if (
      changedProperties.has("_dockedSidebar") ||
      changedProperties.has("narrow")
    ) {
      this._updateColumns();
      return;
    }

    const oldLovelace = changedProperties.get("lovelace") as
      Lovelace | undefined;

    if (
      changedProperties.has("cards") ||
      (changedProperties.has("lovelace") &&
        oldLovelace &&
        (oldLovelace.config !== this.lovelace!.config ||
          oldLovelace.editMode !== this.lovelace!.editMode))
    ) {
      this._createColumns();
    }
  }

  private _addCard(): void {
    fireEvent(this, "ll-create-card", { path: [...this.path!, "cards"] });
  }

  private async _createColumns() {
    if (!this._columns) {
      return;
    }

    this._createColumnsIteration++;
    const iteration = this._createColumnsIteration;

    await this.updateComplete;
    if (iteration !== this._createColumnsIteration) {
      return;
    }

    const root = this.shadowRoot!.getElementById("columns") as HTMLDivElement;

    // Remove old columns, unless only card sizes changed. Then the columns are
    // reused, so cards that keep their place are not removed from the DOM.
    if (this.lovelace!.editMode || this._columns !== this._renderedColumns) {
      while (root.lastChild) {
        root.removeChild(root.lastChild);
      }
      // Keep all columns at full width until every card is placed
      root.classList.add("placing");
    }
    this._renderedColumns = this._columns;

    // Remove cards that are no longer in the view, and edit mode wrappers
    const cards = new Set<Element>(this.cards);
    for (const column of root.children) {
      for (const child of Array.from(column.children)) {
        if (!cards.has(child)) {
          child.remove();
        }
      }
    }

    // Track the total height of cards in a columns
    const columnSizes: number[] = [];
    const columnElements: HTMLDivElement[] = [];
    // Track the number of cards placed in a column
    const columnCardCounts: number[] = [];
    // Add columns to DOM, limit number of columns to the number of cards
    for (let i = 0; i < Math.min(this._columns, this.cards.length); i++) {
      let columnEl = root.children[i] as HTMLDivElement | undefined;
      if (!columnEl) {
        columnEl = document.createElement("div");
        columnEl.classList.add("column");
        root.appendChild(columnEl);
      }
      columnSizes.push(0);
      columnElements.push(columnEl);
      columnCardCounts.push(0);
    }

    if (
      this.cards.length === 0 ||
      columnElements.some((column) => column.lastChild)
    ) {
      this._resolveInitialRender?.();
      this._resolveInitialRender = undefined;
    }

    let tillNextRender: Promise<unknown> | undefined;
    let start: Date | undefined;

    // Calculate the size of every card and determine in what column it should go
    for (const [index, el] of this.cards.entries()) {
      if (tillNextRender === undefined) {
        tillNextRender = nextRender().then(() => {
          tillNextRender = undefined;
          start = undefined;
        });
      }

      let waitProm: Promise<unknown> | undefined;

      // We should work for max 16ms (60fps) before allowing a frame to render
      if (start === undefined) {
        // Save the time we start for this frame, no need to wait yet
        start = new Date();
      } else if (new Date().getTime() - start.getTime() > 16) {
        // We are working too long, we will prevent a render, wait to allow for a render
        waitProm = tillNextRender;
      }

      const cardSizeProm = computeCardSize(el);
      // @ts-ignore
      // eslint-disable-next-line no-await-in-loop
      const [cardSize] = await Promise.all([cardSizeProm, waitProm]);

      if (iteration !== this._createColumnsIteration) {
        // An other create columns is started, abort this one
        return;
      }
      // Calculate in which column the card should go based on the size and the cards already in there
      const columnIndex = getColumnIndex(columnSizes, cardSize as number);
      this._addCardToColumn(
        columnElements[columnIndex],
        index,
        this.lovelace!.editMode,
        columnCardCounts[columnIndex]++
      );
      if (columnElements.some((column) => column.isConnected)) {
        this._resolveInitialRender?.();
        this._resolveInitialRender = undefined;
      }
    }

    // Remove empty columns
    Array.from(root.children).forEach((column) => {
      if (!column.lastChild) {
        root.removeChild(column);
      }
    });
    root.classList.remove("placing");
  }

  private _addCardToColumn(columnEl, index, preview, position) {
    const card: HuiCard = this.cards[index];
    if (!preview || this.isStrategy) {
      card.preview = false;
      // Only move the card when it is not already in place
      const before = columnEl.children[position] ?? null;
      if (before !== card) {
        columnEl.insertBefore(card, before);
      }
    } else {
      const wrapper = document.createElement("hui-card-options");
      wrapper.lovelace = this.lovelace;
      wrapper.path = [...this.path!, "cards", index];
      card.preview = true;
      wrapper.appendChild(card);
      columnEl.appendChild(wrapper);
    }
  }

  private _updateColumns() {
    const matchColumns = this.mqls.reduce(
      (cols, mql) => cols + Number(mql.matches),
      0
    );
    // Do -1 column if the menu is docked and open
    const newColumns = Math.max(
      1,
      matchColumns - Number(!this.narrow && this._dockedSidebar === "docked")
    );
    if (newColumns === this._columns) {
      return;
    }
    this._columns = newColumns;
    this._createColumns();
  }

  static styles = css`
    :host {
      display: block;
      padding-top: 4px;
    }

    hui-view-badges {
      display: block;
      margin: 4px 8px 4px 8px;
      font-size: var(--ha-font-size-s);
    }

    #columns {
      display: flex;
      flex-direction: row;
      justify-content: center;
      margin-left: 4px;
      margin-right: 4px;
    }

    #columns.edit-mode {
      margin-bottom: 72px;
    }

    .column {
      flex: 1 0 0;
      max-width: 500px;
      min-width: 0;
    }

    /* Changes nothing on its own (flex-grow is already 1), but makes Safari
       re-evaluate the :not(:has()) rule below. Don't remove it as a no-op. */
    .column:has(> *) {
      flex-grow: 1;
    }

    .column:not(:has(> *:not([hidden]))) {
      flex-grow: 0;
    }

    #columns.placing > .column {
      flex-grow: 1;
    }

    .column > *:not([hidden]) {
      display: block;
      margin: var(--masonry-view-card-margin, 4px 4px 8px);
    }

    ha-button {
      position: fixed;
      right: calc(16px + var(--safe-area-inset-right));
      bottom: calc(16px + var(--safe-area-inset-bottom));
      inset-inline-end: calc(16px + var(--safe-area-inset-right));
      inset-inline-start: initial;
      z-index: 1;
      --ha-button-box-shadow: var(--ha-box-shadow-l);
    }

    @media (max-width: 500px) {
      .column > * {
        margin-left: 0;
        margin-right: 0;
      }
    }

    @media (max-width: 599px) {
      .column {
        max-width: 600px;
      }
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-masonry-view": MasonryView;
  }
}
