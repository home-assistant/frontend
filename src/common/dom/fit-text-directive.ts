import { nothing } from "lit";
import { AsyncDirective } from "lit/async-directive.js";
import type { ElementPart, PartInfo } from "lit/directive";
import { directive, PartType } from "lit/directive";

/**
 * Shrinks the font size of a single-line element (`white-space: nowrap`)
 * until its text fits its width. The element's width must not depend on its
 * text, such as a percentage of its parent: the parent is what gets observed
 * for size changes.
 */
class FitTextDirective extends AsyncDirective {
  private _element?: HTMLElement;

  private _resizeObserver?: ResizeObserver;

  private _mutationObserver?: MutationObserver;

  constructor(partInfo: PartInfo) {
    super(partInfo);
    if (partInfo.type !== PartType.ELEMENT) {
      throw new Error("fitText can only be used on an element");
    }
  }

  public render() {
    return nothing;
  }

  public update(part: ElementPart) {
    if (part.element !== this._element) {
      this._unobserve();
      this._element = part.element as HTMLElement;
      if (this.isConnected) {
        this._observe();
      }
    }
    return nothing;
  }

  protected disconnected() {
    this._unobserve();
  }

  protected reconnected() {
    this._observe();
  }

  private _observe() {
    const element = this._element;
    queueMicrotask(() => {
      const parent = element?.parentElement;
      if (
        !this.isConnected ||
        !element ||
        element !== this._element ||
        !parent
      ) {
        return;
      }
      this._resizeObserver ??= new ResizeObserver(this._fit);
      this._resizeObserver.observe(parent);
      this._mutationObserver ??= new MutationObserver(this._fit);
      this._mutationObserver.observe(element, {
        characterData: true,
        childList: true,
        subtree: true,
      });
      document.fonts.addEventListener("loadingdone", this._fit);
    });
  }

  private _unobserve() {
    this._resizeObserver?.disconnect();
    this._mutationObserver?.disconnect();
    document.fonts.removeEventListener("loadingdone", this._fit);
  }

  private _fit = () => {
    const element = this._element;
    if (!element) {
      return;
    }
    element.style.removeProperty("font-size");
    const available = element.getBoundingClientRect().width;
    if (!available) {
      return;
    }
    const range = document.createRange();
    range.selectNodeContents(element);
    let size = parseFloat(getComputedStyle(element).fontSize);
    for (let pass = 0; pass < 3; pass++) {
      const needed = range.getBoundingClientRect().width;
      if (needed <= available) {
        return;
      }
      size = Math.floor((size * available * 10) / needed) / 10;
      element.style.fontSize = `${size}px`;
    }
  };
}

export const fitText = directive(FitTextDirective);
