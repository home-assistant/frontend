import { mdiPlus } from "@mdi/js";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { keyed } from "lit/directives/keyed";
import { consume } from "../../../../common/decorators/consume";
import type { HASSDomEvent } from "../../../../common/dom/fire_event";
import { fireEvent } from "../../../../common/dom/fire_event";
import { deepEqual } from "../../../../common/util/deep-equal";
import "../../../../components/animation/ha-fade-in";
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-icon-picker";
import "../../../../components/ha-schedule-timeline";
import "../../../../components/ha-spinner";
import "../../../../components/ha-svg-icon";
import "../../../../components/input/ha-input";
import type { HaButton } from "../../../../components/ha-button";
import type { HaInput } from "../../../../components/input/ha-input";
import {
  apiContext,
  internationalizationContext,
} from "../../../../data/context";
import type { DirtyStateContext } from "../../../../data/context/dirty-state";
import { dirtyStateContext } from "../../../../data/context/dirty-state";
import type { EntityRegistryEntry } from "../../../../data/entity/entity_registry";
import type {
  Schedule,
  ScheduleBlock,
  ScheduleBlockPreview,
  ScheduleBlockRef,
  ScheduleWeek,
  ScheduleWeekday,
} from "../../../../data/schedule";
import {
  applyScheduleBlock,
  copyScheduleDay,
  fetchScheduleEntityWeek,
  formatScheduleWeekday,
  getScheduleWeek,
  removeScheduleBlock,
} from "../../../../data/schedule";
import { showConfirmationDialog } from "../../../../dialogs/generic/show-dialog-box";
import { haStyle } from "../../../../resources/styles";
import type {
  HomeAssistantApi,
  HomeAssistantInternationalization,
  ValueChangedEvent,
} from "../../../../types";
import type { HelperFormElement } from "../const";
import "./ha-schedule-block-editor";
import "./ha-schedule-weekday-picker";

type SchedulePanel =
  | {
      type: "block";
      source?: ScheduleBlockRef;
      /** The editor's draft, shown on the timeline until it is applied. */
      preview?: ScheduleBlockPreview;
      /** Whether the editor has changes that are not applied yet. */
      dirty?: boolean;
      /** Whether the draft can be applied. */
      valid?: boolean;
    }
  | { type: "copy"; day: ScheduleWeekday; targets: ScheduleWeekday[] };

/** Not set while no panel is open. */
const panelKind = (panel?: SchedulePanel) => {
  if (!panel) {
    return undefined;
  }
  return panel.type === "copy" ? "copy" : panel.source ? "edit" : "new";
};

/** Whether the panel has changes that are not applied to the week yet. */
const hasPanelChanges = (panel: SchedulePanel) =>
  panel.type === "block" ? !!panel.dirty : panel.targets.length > 0;

const NEW_BLOCK: ScheduleBlock = { from: "08:00", to: "17:00" };

const NEW_BLOCK_PANEL: SchedulePanel = { type: "block" };

const DRAFT_DIRTY_KEY = "schedule-block-draft";

/**
 * @slot area - An area picker, shown with the name and icon.
 */
@customElement("ha-schedule-form")
class HaScheduleForm extends LitElement implements HelperFormElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  /** Without an `id` when creating or duplicating a schedule. */
  @property({ attribute: false }) public item?: Partial<Schedule>;

  /** Set when shown in the entity settings, used to show YAML schedules. */
  @property({ attribute: false }) public entry?: EntityRegistryEntry;

  @property({ type: Boolean }) public new = false;

  @property({ type: Boolean }) public disabled = false;

  @state() private _week: ScheduleWeek = getScheduleWeek({});

  /**
   * A new block, the selected block, or a day being copied. Not set while
   * nothing is selected, then the New time block button shows instead.
   */
  @state() private _panel?: SchedulePanel;

  /** Read-only week of a schedule that cannot be edited in the UI. */
  @state() private _readonlyWeek?: ScheduleWeek;

  @state() private _readonlyError = false;

  /** Counts read-only week requests, so only the latest one is shown. */
  private _readonlyRequest = 0;

  // Hosts warn before closing with unsaved changes, including block drafts.
  @consume({ context: dirtyStateContext, subscribe: true })
  @state()
  private _dirtyState?: DirtyStateContext<number, typeof DRAFT_DIRTY_KEY>;

  private _draftDirty = false;

  /**
   * The draft slice holds a number: `_cleanDraftValue` while there is no
   * unapplied draft, a different one while there is. Hosts reset baselines
   * with `markClean` after saving, which can make a dirty value the new clean
   * one, so the values are not fixed.
   */
  private _cleanDraftValue = 0;

  private _draftValue = 0;

  @query("[dialogInitialFocus]") private _focusElement?: HaInput;

  @query(".panel") private _panelElement?: HTMLElement;

  @query(".panel .heading") private _panelHeading?: HTMLElement;

  @query(".new-block") private _newBlockButton?: HaButton;

  /** Whether the panel holds a valid time block that saving applies. */
  private _pendingBlock = false;

  /** The panel or button with focus, while an update may remove it. */
  private _focusedArea?: HTMLElement;

  public focus() {
    this.updateComplete.then(() => this._focusElement?.focus());
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._reportDraftDirty(false);
    this._reportPendingBlock(false);
  }

  protected willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);
    if (changedProps.has("item")) {
      if (this.item?.id !== changedProps.get("item")?.id) {
        this._panel = undefined;
      }
      // Hosts pass back the emitted value, and the settings tab re-fetches
      // the item. Only an actual change replaces the week, which resets an
      // open block editor.
      const week = getScheduleWeek(this.item ?? {});
      if (!deepEqual(week, this._week)) {
        this._week = week;
        if (panelKind(this._panel) === "edit") {
          this._panel = undefined;
        }
      }
    }
    if (
      (changedProps.has("entry") || changedProps.has("disabled")) &&
      this.disabled &&
      this.entry
    ) {
      this._fetchReadonlyWeek(this.entry.entity_id);
    }
    if ((changedProps as PropertyValues).has("_panel")) {
      this._focusedArea = [this._panelElement, this._newBlockButton].find(
        (element) => element?.matches(":focus-within")
      );
    }
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (
      changedProps.has("_dirtyState") &&
      this._dirtyState &&
      !this._dirtyState.isDirty &&
      this._draftValue !== this._cleanDraftValue
    ) {
      // The host saved without the draft and took its value as clean. The
      // draft is still not applied, so it has to count as a change again.
      this._cleanDraftValue = this._draftValue;
      this._pushDraftState();
    }
    if (!changedProps.has("_panel")) {
      return;
    }
    this._reportDraftDirty(!!this._panel && hasPanelChanges(this._panel));
    this._reportPendingBlock(
      this._panel?.type === "block" && !!this._panel.valid
    );
    // Opening or closing the panel removes the element with focus, so the
    // one in its place takes it and keyboard users keep their place.
    if (this._focusedArea && !this._focusedArea.isConnected) {
      const button = this._newBlockButton;
      if (this._panelHeading) {
        this._panelHeading.focus();
      } else if (button) {
        // The new button can only take focus once it has rendered.
        button.updateComplete.then(() => button.focus());
      }
    }
    this._focusedArea = undefined;
    const oldPanel = changedProps.get("_panel") as SchedulePanel | undefined;
    if (this._panel && panelKind(this._panel) !== panelKind(oldPanel)) {
      this._panelElement?.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    }
  }

  private _reportPendingBlock(pending: boolean) {
    if (pending === this._pendingBlock) {
      return;
    }
    this._pendingBlock = pending;
    fireEvent(this, "schedule-pending-block-changed", { pending });
  }

  private _reportDraftDirty(dirty: boolean) {
    if (dirty === this._draftDirty) {
      return;
    }
    this._draftDirty = dirty;
    this._pushDraftState();
  }

  private _pushDraftState() {
    // The first value of a slice is its baseline, so it has to be clean.
    this._dirtyState?.setState(this._cleanDraftValue, DRAFT_DIRTY_KEY);
    this._draftValue = this._draftDirty
      ? this._cleanDraftValue + 1
      : this._cleanDraftValue;
    if (this._draftDirty) {
      this._dirtyState?.setState(this._draftValue, DRAFT_DIRTY_KEY);
    }
  }

  private _retryReadonlyWeek() {
    if (this.entry) {
      this._fetchReadonlyWeek(this.entry.entity_id);
    }
  }

  private async _fetchReadonlyWeek(entityId: string) {
    const request = ++this._readonlyRequest;
    // Show loading, not the week of a previous entry.
    this._readonlyWeek = undefined;
    this._readonlyError = false;
    try {
      const week = await fetchScheduleEntityWeek(
        this._api.callService,
        entityId
      );
      if (request === this._readonlyRequest) {
        this._readonlyWeek = week;
      }
    } catch (_err) {
      if (request === this._readonlyRequest) {
        this._readonlyError = true;
      }
    }
  }

  protected render() {
    if (!this._i18n) {
      return nothing;
    }

    return html`
      <div class="form">
        ${
          this.disabled
            ? html`${this._renderIdentity()}${this._renderReadonly()}`
            : this._renderEditor()
        }
      </div>
    `;
  }

  private _renderIdentity() {
    return html`
      <div class="identity">
        <ha-input
          .value=${this.item?.name || ""}
          .configValue=${"name"}
          @input=${this._valueChanged}
          .label=${this._i18n.localize("ui.dialogs.helper_settings.generic.name")}
          auto-validate
          required
          .validationMessage=${this._i18n.localize(
            "ui.dialogs.helper_settings.required_error_msg"
          )}
          dialogInitialFocus
          .disabled=${this.disabled}
        ></ha-input>
        <ha-icon-picker
          .value=${this.item?.icon || ""}
          .configValue=${"icon"}
          @value-changed=${this._valueChanged}
          .label=${this._i18n.localize("ui.dialogs.helper_settings.generic.icon")}
          .disabled=${this.disabled}
        ></ha-icon-picker>
        <slot name="area"></slot>
      </div>
    `;
  }

  private _renderReadonly() {
    if (this._readonlyError) {
      return html`<ha-alert alert-type="error">
        ${this._i18n.localize("ui.dialogs.helper_settings.schedule.error_load")}
        <ha-button slot="action" @click=${this._retryReadonlyWeek}>
          ${this._i18n.localize("ui.common.retry")}
        </ha-button>
      </ha-alert>`;
    }
    if (!this._readonlyWeek) {
      return html`<ha-fade-in .delay=${500}>
        <ha-spinner size="small"></ha-spinner>
      </ha-fade-in>`;
    }
    return html`
      <ha-schedule-timeline
        readonly
        .value=${this._readonlyWeek}
      ></ha-schedule-timeline>
      <p class="note">
        ${this._i18n.localize("ui.dialogs.helper_settings.schedule.readonly_yaml")}
      </p>
    `;
  }

  private _renderEditor() {
    const panel = this._panel;
    // On wide screens the identity and the panel form a column beside the
    // schedule; on narrow ones everything stacks in DOM order.
    return html`
      <div class="layout">
        ${this._renderIdentity()}
        <div class="main">
          <h3 class="heading">
            ${this._i18n.localize("ui.dialogs.helper_settings.schedule.schedule")}
          </h3>
          <p class="note">
            ${this._i18n.localize(
              "ui.dialogs.helper_settings.schedule.timeline_hint"
            )}
          </p>
          <ha-schedule-timeline
            .value=${this._week}
            .selected=${panel?.type === "block" ? panel.source : undefined}
            .preview=${panel?.type === "block" ? panel.preview : undefined}
            .confirmChange=${this._confirmTimelineChange}
            @value-changed=${this._weekChanged}
            @schedule-block-selected=${this._blockSelected}
            @schedule-day-copy=${this._copyDay}
          ></ha-schedule-timeline>
        </div>
        ${
          panel
            ? this._renderPanel(panel)
            : html`<ha-button class="new-block" @click=${this._newBlock}>
                  <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
                  ${this._i18n.localize(
                    "ui.dialogs.helper_settings.schedule.new_block"
                  )}
                </ha-button>
                ${this._renderPanelPlaceholder()}`
        }
      </div>
    `;
  }

  private _renderPanel(panel: SchedulePanel) {
    return keyed(
      // A new panel element for each kind of panel replays the fade-in,
      // while switching between blocks keeps it.
      panelKind(panel),
      html`<div
        class="panel"
        @schedule-block-draft-changed=${this._draftChanged}
      >
        ${this._renderPanelContent(panel)}
      </div>`
    );
  }

  /**
   * An invisible new time block panel that keeps its room on wide screens,
   * so opening the panel does not resize the form.
   */
  private _renderPanelPlaceholder() {
    return html`<div class="panel-placeholder" inert>
      ${this._renderPanelContent(NEW_BLOCK_PANEL)}
    </div>`;
  }

  /** The panel's content, followed by its actions. */
  private _renderPanelContent(panel: SchedulePanel) {
    return html`<div class="panel-content">
        <h3 class="heading" tabindex="-1">${this._panelTitle(panel)}</h3>
        ${
          panel.type === "block"
            ? html`<ha-schedule-block-editor
                .week=${this._week}
                .block=${
                  panel.source
                    ? this._week[panel.source.day][panel.source.index]
                    : NEW_BLOCK
                }
                .source=${panel.source}
              ></ha-schedule-block-editor>`
            : this._renderCopyPanel(panel)
        }
      </div>
      ${this._renderActions(panel)}`;
  }

  private _panelTitle(panel: SchedulePanel) {
    const localize = this._i18n.localize;
    if (panel.type === "copy") {
      return localize("ui.dialogs.helper_settings.schedule.copy_day_title", {
        day: formatScheduleWeekday(panel.day, this._i18n.locale),
      });
    }
    return localize(
      panel.source
        ? "ui.dialogs.helper_settings.schedule.edit_block"
        : "ui.dialogs.helper_settings.schedule.new_block"
    );
  }

  private _renderCopyPanel(panel: Extract<SchedulePanel, { type: "copy" }>) {
    const localize = this._i18n.localize;
    return html`
      <ha-schedule-weekday-picker
        .label=${localize("ui.dialogs.helper_settings.schedule.copy_day_to")}
        .value=${panel.targets}
        .exclude=${panel.day}
        @value-changed=${this._copyTargetsChanged}
      ></ha-schedule-weekday-picker>
      <p class="note">
        ${localize("ui.dialogs.helper_settings.schedule.copy_day_replace")}
      </p>
    `;
  }

  private _renderActions(panel: SchedulePanel) {
    const localize = this._i18n.localize;
    return html`
      <div class="actions">
        ${
          panel.type === "block" && panel.source
            ? html`<ha-button
                appearance="plain"
                variant="danger"
                @click=${this._deleteBlock}
              >
                ${localize("ui.common.delete")}
              </ha-button>`
            : nothing
        }
        <span class="spacer"></span>
        <ha-button appearance="plain" @click=${this._closePanel}>
          ${localize("ui.common.cancel")}
        </ha-button>
        ${
          panel.type === "block"
            ? html`<ha-button
                .disabled=${!panel.valid}
                @click=${this._applyBlock}
              >
                ${localize(panel.source ? "ui.common.apply" : "ui.common.add")}
              </ha-button>`
            : html`<ha-button
                .disabled=${!panel.targets.length}
                @click=${this._applyCopy}
              >
                ${localize("ui.common.copy")}
              </ha-button>`
        }
      </div>
    `;
  }

  private _weekChanged(ev: ValueChangedEvent<ScheduleWeek>) {
    ev.stopPropagation();
    this._setWeek(ev.detail.value);
  }

  private async _blockSelected(
    ev: HASSDomEvent<HASSDomEvents["schedule-block-selected"]>
  ) {
    ev.stopPropagation();
    const source = ev.detail.block;
    const current =
      this._panel?.type === "block" ? this._panel.source : undefined;
    // Selecting the block being edited again keeps its unsaved changes.
    const sameBlock =
      current?.day === source?.day && current?.index === source?.index;
    const week = this._week;
    if ((!source && !current) || sameBlock || !(await this._confirmDiscard())) {
      return;
    }
    // A block selected on a week that was replaced while confirming may be
    // gone or be another block now, so then the editor only closes.
    this._panel =
      source && this._week === week ? { type: "block", source } : undefined;
  }

  private _draftChanged(
    ev: HASSDomEvent<HASSDomEvents["schedule-block-draft-changed"]>
  ) {
    ev.stopPropagation();
    if (this._panel?.type === "block") {
      this._panel = { ...this._panel, ...ev.detail };
    }
  }

  /**
   * Changes on the timeline replace or reset the block editor, so ask first
   * and only make them once its unapplied changes are discarded.
   */
  private _confirmTimelineChange = async (): Promise<boolean> => {
    if (!(await this._confirmDiscard())) {
      return false;
    }
    if (this._panel && hasPanelChanges(this._panel)) {
      this._panel = undefined;
    }
    return true;
  };

  /** Ask before replacing a panel that has changes not applied. */
  private async _confirmDiscard(): Promise<boolean> {
    const panel = this._panel;
    if (!panel || !hasPanelChanges(panel)) {
      return true;
    }
    const localize = this._i18n.localize;
    return showConfirmationDialog(this, {
      title:
        panel.type === "copy"
          ? localize("ui.dialogs.helper_settings.schedule.discard_copy_title", {
              day: formatScheduleWeekday(panel.day, this._i18n.locale),
            })
          : localize("ui.dialogs.helper_settings.schedule.discard_title"),
      text: localize("ui.dialogs.helper_settings.schedule.discard_text"),
      confirmText: localize("ui.dialogs.helper_settings.schedule.discard"),
      dismissText: localize("ui.dialogs.helper_settings.schedule.keep_editing"),
      destructive: true,
    });
  }

  private _newBlock() {
    this._panel = NEW_BLOCK_PANEL;
  }

  private async _copyDay(ev: HASSDomEvent<HASSDomEvents["schedule-day-copy"]>) {
    ev.stopPropagation();
    const day = ev.detail.day;
    if (await this._confirmDiscard()) {
      this._panel = { type: "copy", day, targets: [] };
    }
  }

  private _copyTargetsChanged(ev: ValueChangedEvent<ScheduleWeekday[]>) {
    ev.stopPropagation();
    if (this._panel?.type === "copy") {
      this._panel = { ...this._panel, targets: ev.detail.value };
    }
  }

  private _applyCopy() {
    if (this._panel?.type !== "copy") {
      return;
    }
    this._setWeek(
      copyScheduleDay(this._week, this._panel.day, this._panel.targets)
    );
    this._panel = undefined;
  }

  /**
   * Applies a valid time block draft or a copy with selected days, so saving
   * the schedule keeps it. Any other draft with changes is only dropped once
   * the user confirms.
   */
  public async applyPendingChanges(): Promise<boolean> {
    if (this._panel?.type === "block" && this._panel.valid) {
      this._applyBlock();
      return true;
    }
    if (this._panel?.type === "copy" && this._panel.targets.length) {
      this._applyCopy();
      return true;
    }
    if (!(await this._confirmDiscard())) {
      return false;
    }
    if (this._panel?.type === "block") {
      this._panel = undefined;
    }
    return true;
  }

  private _applyBlock() {
    if (
      this._panel?.type !== "block" ||
      !this._panel.valid ||
      !this._panel.preview
    ) {
      return;
    }
    const { block, days, source } = this._panel.preview;
    this._setWeek(applyScheduleBlock(this._week, block, days, source));
    this._panel = undefined;
  }

  private _deleteBlock() {
    if (this._panel?.type !== "block" || !this._panel.source) {
      return;
    }
    this._setWeek(removeScheduleBlock(this._week, this._panel.source));
    this._panel = undefined;
  }

  private _closePanel() {
    this._panel = undefined;
  }

  private _setWeek(week: ScheduleWeek) {
    this._week = week;
    // Close the block editor if its block is gone.
    const source = this._panel?.type === "block" && this._panel.source;
    if (source && !week[source.day][source.index]) {
      this._panel = undefined;
    }
    this._fireChanged({ ...this.item, ...week });
  }

  private _valueChanged(ev: CustomEvent) {
    ev.stopPropagation();
    const target = ev.target as HTMLElement & {
      configValue: "name" | "icon";
      value?: string;
    };
    const configValue = target.configValue;
    const value = ev.detail?.value || target.value;
    if ((this.item?.[configValue] || "") === (value || "")) {
      return;
    }
    const newValue: Partial<Schedule> = { ...this.item, [configValue]: value };
    if (!value) {
      delete newValue[configValue];
    }
    this._fireChanged(newValue);
  }

  private _fireChanged(value: Partial<Schedule>) {
    if (!this.new && !this.item) {
      return;
    }
    fireEvent(this, "value-changed", { value });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .form {
          container-type: inline-size;
          display: flex;
          flex-direction: column;
          gap: var(--ha-space-4);
          color: var(--primary-text-color);
        }

        ha-input {
          --ha-input-padding-bottom: 0;
        }

        /* No gap: the name keeps room for its required error below it,
           which already separates it from the icon. */
        .identity {
          display: flex;
          flex-direction: column;
        }

        ::slotted([slot="area"]) {
          display: block;
          margin-top: var(--ha-space-4);
        }

        .layout {
          display: flex;
          flex-direction: column;
          gap: var(--ha-space-4);
        }

        .heading {
          margin: 0;
          font-size: var(--ha-font-size-l);
          font-weight: var(--ha-font-weight-medium);
          line-height: var(--ha-line-height-condensed);
        }

        .main {
          display: flex;
          flex-direction: column;
          gap: var(--ha-space-3);
        }

        .panel,
        .panel-content {
          display: flex;
          flex-direction: column;
          gap: var(--ha-space-4);
        }

        .panel-placeholder {
          display: none;
        }

        .panel {
          animation: panel-in var(--ha-animation-duration-normal, 250ms)
            ease-out;
        }

        /* With enough room, the identity and the panel sit beside the
           schedule, so both stay in view while editing. The schedule fills
           the height of the panel's content, and the panel's actions get a
           row below it. */
        @container (min-width: 840px) {
          .layout {
            display: grid;
            grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
            grid-template-rows: auto 1fr auto;
            grid-template-areas:
              "identity main"
              "panel main"
              "panel .";
            column-gap: var(--ha-space-6);
            row-gap: var(--ha-space-4);
            align-items: start;
          }

          .identity {
            grid-area: identity;
          }

          .main {
            grid-area: main;
            align-self: stretch;
          }

          .main ha-schedule-timeline {
            flex: 1;
          }

          .panel,
          .panel-placeholder,
          .new-block {
            grid-area: panel;
          }

          .panel,
          .panel-placeholder {
            display: grid;
            grid-template-rows: subgrid;
            align-self: stretch;
          }

          .panel-placeholder {
            visibility: hidden;
          }
        }

        .new-block {
          align-self: start;
          justify-self: start;
        }

        /* Only focused to keep the place of keyboard users, not to edit. */
        .panel .heading:focus {
          outline: none;
        }

        .form > ha-fade-in {
          align-self: center;
        }

        @keyframes panel-in {
          from {
            opacity: 0;
            transform: translateY(calc(-1 * var(--ha-space-2)));
          }
        }

        .note {
          margin: 0;
          color: var(--secondary-text-color);
          font-size: var(--ha-font-size-s);
        }

        .actions {
          display: flex;
          align-items: center;
          gap: var(--ha-space-2);
        }

        .spacer {
          flex: 1;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-schedule-form": HaScheduleForm;
  }

  interface HASSDomEvents {
    "schedule-pending-block-changed": { pending: boolean };
  }
}
