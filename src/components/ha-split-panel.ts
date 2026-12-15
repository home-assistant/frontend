import SplitPanel from "@home-assistant/webawesome/dist/components/split-panel/split-panel";
import type { ContextType } from "@lit/context";
import {
  mdiArrowExpandDown,
  mdiArrowExpandLeft,
  mdiArrowExpandRight,
  mdiArrowExpandUp,
  mdiRestore,
} from "@mdi/js";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../common/decorators/consume";
import type { HASSDomEvent } from "../common/dom/fire_event";
import type { LocalizeFunc } from "../common/translations/localize";
import { internationalizationContext } from "../data/context";
import {
  animateResize,
  type HaResizeHandle,
  type HaResizeMenuItem,
} from "./ha-resize-handle";

const SPLIT_KEY_STEP = 1;
const SPLIT_KEY_BIG_STEP = 10;
const SPLIT_MENU_STEP = 5;

const clampPosition = (value: number) => Math.min(100, Math.max(0, value));

@customElement("ha-split-panel")
export class HaSplitPanel extends SplitPanel {
  /** Default position (0-100) restored by double-clicking or Reset size. */
  @property({ type: Number, attribute: "default-position" })
  public defaultPosition?: number;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n?: ContextType<typeof internationalizationContext>;

  @query("ha-resize-handle.divider") private _resizeHandle?: HaResizeHandle;

  private _dragStartPosition = 50;

  private _positionBeforeDrag = 50;

  private _cancelAnim?: () => void;

  private _animationTarget?: number;

  public override disconnectedCallback() {
    super.disconnectedCallback();
    this._cancelAnimation();
  }

  // Turned off mid-animation, the position is the page's to set
  public override willUpdate(changedProperties: PropertyValues<this>) {
    super.willUpdate(changedProperties);
    if (changedProperties.has("disabled") && this.disabled) {
      this._cancelAnimation();
    }
  }

  private _menuItems = memoizeOne(
    (
      localize: LocalizeFunc | undefined,
      vertical: boolean,
      hasDefault: boolean
    ): HaResizeMenuItem[] => {
      const items: HaResizeMenuItem[] = vertical
        ? [
            {
              action: "move-up",
              label:
                localize?.("ui.components.resize-handle.move_up") ?? "Move up",
              iconPath: mdiArrowExpandUp,
              keepOpen: true,
              shortcut: "I",
            },
            {
              action: "move-down",
              label:
                localize?.("ui.components.resize-handle.move_down") ??
                "Move down",
              iconPath: mdiArrowExpandDown,
              keepOpen: true,
              shortcut: "K",
            },
          ]
        : [
            {
              action: "move-left",
              label:
                localize?.("ui.components.resize-handle.move_left") ??
                "Move left",
              iconPath: mdiArrowExpandLeft,
              keepOpen: true,
              shortcut: "J",
            },
            {
              action: "move-right",
              label:
                localize?.("ui.components.resize-handle.move_right") ??
                "Move right",
              iconPath: mdiArrowExpandRight,
              keepOpen: true,
              shortcut: "L",
            },
          ];

      if (hasDefault) {
        items.push("divider", {
          action: "reset",
          label:
            localize?.("ui.components.resize-handle.reset_size") ??
            "Reset size",
          iconPath: mdiRestore,
          shortcut: "0",
        });
      }

      return items;
    }
  );

  public override render() {
    super.render();
    const localize = this._i18n?.localize;
    const vertical = this.orientation === "vertical";
    const hasDefault = this.defaultPosition !== undefined;

    return html`
      <slot name="start" part="panel start" class="start"></slot>
      <ha-resize-handle
        part="divider"
        class="divider"
        appearance="divider"
        .orientation=${vertical ? "horizontal" : "vertical"}
        .disabled=${this.disabled}
        .label=${localize?.("ui.components.resize-handle.resize") ?? "Resize"}
        .valueNow=${Math.round(this.position)}
        .valueMin=${0}
        .valueMax=${100}
        .menuItems=${this._menuItems(localize, vertical, hasDefault)}
        .doubleClickAction=${hasDefault ? "reset" : undefined}
        anchor-at-pointer
        .placement=${vertical ? "bottom" : "right-start"}
        @resize-start=${this._handleResizeStart}
        @resize-move=${this._handleResizeMove}
        @resize-end=${this._handleResizeEnd}
        @resize-step=${this._handleResizeStep}
        @resize-jump=${this._handleResizeJump}
        @resize-action=${this._handleResizeAction}
      >
        <slot name="divider"></slot>
        <slot name="menu-top" slot="menu-top"></slot>
        <slot name="menu-bottom" slot="menu-bottom"></slot>
      </ha-resize-handle>
      <slot name="end" part="panel end" class="end"></slot>
    `;
  }

  private _contentAxis() {
    const rect = this.getBoundingClientRect();
    const style = getComputedStyle(this);

    if (this.orientation === "vertical") {
      const start =
        (parseFloat(style.borderTopWidth) || 0) +
        (parseFloat(style.paddingTop) || 0);

      const end =
        (parseFloat(style.borderBottomWidth) || 0) +
        (parseFloat(style.paddingBottom) || 0);

      return {
        origin: rect.top + start,
        size: Math.max(0, rect.height - start - end),
      };
    }

    const start =
      (parseFloat(style.borderLeftWidth) || 0) +
      (parseFloat(style.paddingLeft) || 0);

    const end =
      (parseFloat(style.borderRightWidth) || 0) +
      (parseFloat(style.paddingRight) || 0);

    return {
      origin: rect.left + start,
      size: Math.max(0, rect.width - start - end),
    };
  }

  private _drawnPosition(): number {
    const { origin, size } = this._contentAxis();

    if (!this._resizeHandle || !size) {
      return this.position;
    }

    const bar = this._resizeHandle.getBoundingClientRect();

    const center =
      (this.orientation === "vertical"
        ? bar.top + bar.height / 2
        : bar.left + bar.width / 2) - origin;

    const fromPrimary = this.primary === "end" ? size - center : center;

    return clampPosition((fromPrimary / size) * 100);
  }

  private _cancelAnimation() {
    this._cancelAnim?.();
    this._cancelAnim = undefined;
    this._animationTarget = undefined;
  }

  private _animateTo(target: number) {
    const clamped = clampPosition(target);
    this._cancelAnimation();

    const apply = (value: number) => {
      this.position = value;
      this.updateComplete.then(() => this._resizeHandle?.repositionMenu());
    };

    const cancel = animateResize({
      from: this._drawnPosition(),
      to: clamped,
      onFrame: apply,
      onDone: (value) => {
        this._cancelAnim = undefined;
        this._animationTarget = undefined;
        apply(value);
      },
    });

    if (cancel) {
      this._cancelAnim = cancel;
      this._animationTarget = clamped;
    }
  }

  private _stepBy(amount: number) {
    const dir = this.primary === "end" ? -1 : 1;
    const base = this._animationTarget ?? this._drawnPosition();

    this._animateTo(base + amount * dir);
  }

  private _applySnap(pixels: number, size: number): number {
    if (!this.snap) {
      return pixels;
    }

    const isRtl =
      this.orientation === "horizontal" &&
      getComputedStyle(this).direction === "rtl";

    for (const token of this.snap.split(" ")) {
      if (!token) {
        continue;
      }

      let point = token.endsWith("%")
        ? size * (parseFloat(token) / 100)
        : parseFloat(token);

      if (Number.isNaN(point)) {
        continue;
      }

      if (isRtl) {
        point = size - point;
      }

      if (Math.abs(pixels - point) <= this.snapThreshold) {
        return point;
      }
    }

    return pixels;
  }

  private _handleResizeStart() {
    this._cancelAnimation();
    this._positionBeforeDrag = this.position;
    this._dragStartPosition = this._drawnPosition();
  }

  private _handleResizeMove(ev: HASSDomEvent<HASSDomEvents["resize-move"]>) {
    const { size } = this._contentAxis();

    if (!size) {
      return;
    }

    const dir = this.primary === "end" ? -1 : 1;

    const raw = (this._dragStartPosition / 100) * size + ev.detail.delta * dir;

    this.position = clampPosition((this._applySnap(raw, size) / size) * 100);
  }

  private _handleResizeEnd(ev: HASSDomEvent<HASSDomEvents["resize-end"]>) {
    // Turning the panel off ends a drag as cancelled, after the page has set
    // the position it wants, so that one stays
    if (ev.detail.cancelled && !this.disabled) {
      this.position = this._positionBeforeDrag;
    }
  }

  private _handleResizeStep(ev: HASSDomEvent<HASSDomEvents["resize-step"]>) {
    this._stepBy(
      (ev.detail.large ? SPLIT_KEY_BIG_STEP : SPLIT_KEY_STEP) *
        ev.detail.direction
    );
  }

  private _handleResizeJump(ev: HASSDomEvent<HASSDomEvents["resize-jump"]>) {
    const toStart = ev.detail.edge === "start";

    this._animateTo((this.primary === "end") === toStart ? 100 : 0);
  }

  private _handleResizeAction(
    ev: HASSDomEvent<HASSDomEvents["resize-action"]>
  ) {
    const { action } = ev.detail;

    if (action === "reset" && this.defaultPosition !== undefined) {
      this._animateTo(this.defaultPosition);
    } else if (action === "move-left" || action === "move-up") {
      this._stepBy(-SPLIT_MENU_STEP);
    } else if (action === "move-right" || action === "move-down") {
      this._stepBy(SPLIT_MENU_STEP);
    }
  }

  static get styles(): CSSResultGroup {
    return [
      SplitPanel.styles,
      css`
        :host {
          --divider-width: var(--ha-split-panel-divider-width, 2px);
          --divider-hit-area: var(--ha-split-panel-divider-hit-area, 24px);
          --min: var(--ha-split-panel-min, 0);
          --max: var(--ha-split-panel-max, 100%);
        }

        .divider {
          background-color: transparent;
          --ha-resize-handle-size: var(--divider-hit-area);
          --ha-resize-handle-grip-display: var(
            --ha-split-panel-grip-display,
            block
          );
        }

        /* ha-resize-handle owns the expanded hit area inside its shadow root */
        :host(:not([orientation="vertical"])) .divider::after,
        :host([orientation="vertical"]) .divider::after {
          content: none;
          display: none;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-split-panel": HaSplitPanel;
  }
}
