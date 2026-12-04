import type { PropertyValues } from "lit";
import { ReactiveElement, render, html } from "lit";
import { customElement, property, state } from "lit/decorators";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import hash from "object-hash";
import { consume } from "../common/decorators/consume";
import { transform } from "../common/decorators/transform";
import { fireEvent } from "../common/dom/fire_event";
import { rewriteHtmlUrls } from "../common/dom/rewrite-html-urls";
import { internationalizationContext } from "../data/context";
import type { FootnoteLabels } from "../resources/markdown-worker";
import {
  USER_CONTENT_PREFIX,
  userContentId,
} from "../resources/markdown-user-content";
import { renderMarkdown } from "../resources/render-markdown";
import type { HomeAssistantInternationalization } from "../types";
import { CacheManager } from "../util/cache-manager";

const h = (template: ReturnType<typeof unsafeHTML>) => html`${template}`;

const markdownCache = new CacheManager<string>(1000);

const _gitHubMarkdownAlerts = {
  reType:
    /(?<input>(\[!(?<type>caution|important|note|tip|warning)\])(?:\s|\\n)?)/i,
  typeToHaAlert: {
    caution: "error",
    important: "info",
    note: "info",
    tip: "success",
    warning: "warning",
  },
};

@customElement("ha-markdown-element")
class HaMarkdownElement extends ReactiveElement {
  @property() public content?;

  @property({ attribute: "allow-svg", type: Boolean }) public allowSvg = false;

  @property({ attribute: "allow-data-url", type: Boolean })
  public allowDataUrl = false;

  @property({ type: Boolean }) public breaks = false;

  @property({ type: Boolean, attribute: "lazy-images" }) public lazyImages =
    false;

  @property({ type: Boolean }) public cache = false;

  // For content whose relative addresses belong elsewhere, like a README
  @property({ attribute: false }) public rewriteUrl?: (url: string) => string;

  // Without translations, like on the auth pages, the worker uses English
  @state({
    hasChanged: (value?: FootnoteLabels, oldValue?: FootnoteLabels) =>
      value?.heading !== oldValue?.heading ||
      value?.backReference !== oldValue?.backReference,
  })
  @consume({ context: internationalizationContext, subscribe: true })
  @transform<HomeAssistantInternationalization, FootnoteLabels>({
    transformer: ({ localize }) => {
      const heading = localize("ui.components.markdown.footnotes");

      const backReference = localize(
        "ui.components.markdown.footnote_back_reference",
        { reference: "{0}" }
      );

      return heading && backReference ? { heading, backReference } : undefined;
    },
  })
  private _footnoteLabels?: FootnoteLabels;

  public connectedCallback() {
    super.connectedCallback();
    this.addEventListener("click", this._handleAnchorClick);
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener("click", this._handleAnchorClick);
    if (this.cache) {
      const key = this._computeCacheKey();
      markdownCache.set(key, this.innerHTML);
    }
  }

  protected createRenderRoot() {
    return this;
  }

  private _renderPromise: ReturnType<typeof this._render> = Promise.resolve();

  protected update(changedProps: PropertyValues<this>) {
    super.update(changedProps);
    if (this.content !== undefined) {
      this._renderPromise = this._render();
    }
  }

  protected async getUpdateComplete(): Promise<boolean> {
    await super.getUpdateComplete();
    await this._renderPromise;
    return true;
  }

  protected willUpdate(_changedProperties: PropertyValues<this>): void {
    if (!this.innerHTML && this.cache) {
      const key = this._computeCacheKey();
      if (markdownCache.has(key)) {
        render(h(unsafeHTML(markdownCache.get(key))), this.renderRoot);
        this._resize();
      }
    }
  }

  private _computeCacheKey() {
    return hash({
      content: this.content,
      allowSvg: this.allowSvg,
      allowDataUrl: this.allowDataUrl,
      breaks: this.breaks,
      rewriteUrl: Boolean(this.rewriteUrl),
      footnoteLabels: this._footnoteLabels,
    });
  }

  private async _render() {
    const elements = await renderMarkdown(
      String(this.content),
      {
        breaks: this.breaks,
        gfm: true,
      },
      {
        allowSvg: this.allowSvg,
        allowDataUrl: this.allowDataUrl,
        allowRelativeUrls: Boolean(this.rewriteUrl),
        footnoteLabels: this._footnoteLabels,
      }
    );

    const output = elements.join("");
    render(
      h(
        unsafeHTML(
          this.rewriteUrl ? rewriteHtmlUrls(output, this.rewriteUrl) : output
        )
      ),
      this.renderRoot
    );

    this._resize();

    const walker = document.createTreeWalker(
      this,
      NodeFilter.SHOW_ELEMENT,
      null
    );

    while (walker.nextNode()) {
      const node = walker.currentNode;

      // Open external links in a new window
      if (
        node instanceof HTMLAnchorElement &&
        node.host !== document.location.host
      ) {
        node.target = "_blank";

        // protect referrer on external links and deny window.opener access for security reasons
        // (see https://mathiasbynens.github.io/rel-noopener/)
        node.rel = "noreferrer noopener";

        // Fire a resize event when images loaded to notify content resized
      } else if (node instanceof HTMLImageElement) {
        if (this.lazyImages) {
          node.loading = "lazy";
        }
        node.addEventListener("load", this._resize);
      } else if (node instanceof HTMLQuoteElement) {
        /**
         * Map GitHub blockquote elements to our ha-alert element
         * https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax#alerts
         */
        const gitHubAlertMatch =
          node.firstElementChild?.firstChild?.textContent &&
          _gitHubMarkdownAlerts.reType.exec(
            node.firstElementChild.firstChild.textContent
          );

        if (gitHubAlertMatch) {
          const { type: alertType } = gitHubAlertMatch.groups!;
          const haAlertNode = document.createElement("ha-alert");
          haAlertNode.alertType =
            _gitHubMarkdownAlerts.typeToHaAlert[alertType.toLowerCase()];

          haAlertNode.append(
            ...Array.from(node.childNodes)
              .map((child) => {
                const arr = Array.from(child.childNodes);
                if (!this.breaks && arr.length) {
                  // When we are not breaking, the first line of the blockquote is not considered,
                  // so we need to adjust the first child text content
                  const firstChild = arr[0];
                  if (
                    firstChild.nodeType === Node.TEXT_NODE &&
                    firstChild.textContent === gitHubAlertMatch.input &&
                    firstChild.textContent?.includes("\n")
                  ) {
                    firstChild.textContent = firstChild.textContent
                      .split("\n")
                      .slice(1)
                      .join("\n");
                  }
                }
                return arr;
              })
              .reduce((acc, val) => acc.concat(val), [])
              .filter(
                (childNode) =>
                  childNode.textContent &&
                  childNode.textContent !== gitHubAlertMatch.input
              )
          );
          walker.parentNode()!.replaceChild(haAlertNode, node);
        }
      } else if (
        node instanceof HTMLElement &&
        [
          "ha-alert",
          "ha-qr-code",
          "ha-icon",
          "ha-svg-icon",
          "ha-mermaid-diagram",
        ].includes(node.localName)
      ) {
        import(
          /* webpackInclude: /(ha-alert)|(ha-qr-code)|(ha-icon)|(ha-svg-icon)|(ha-mermaid-diagram)/ */ `./${node.localName}`
        );
      }
    }
  }

  private _resize = () => fireEvent(this, "content-resize");

  // The content is in a shadow root, so the browser can't scroll to a `#` link
  // in it, and the app would navigate to it instead
  private _handleAnchorClick = (ev: MouseEvent) => {
    // Leave opening the link in a new tab or window to the browser
    if (
      ev.defaultPrevented ||
      ev.button !== 0 ||
      ev.metaKey ||
      ev.ctrlKey ||
      ev.shiftKey
    ) {
      return;
    }

    const anchor = ev
      .composedPath()
      .find((node) => node instanceof HTMLAnchorElement);

    // Or one the author set to open somewhere else
    if (anchor?.target && anchor.target !== "_self") {
      return;
    }

    const href = anchor?.getAttribute("href");

    // An anchor that isn't in the content does what it did before
    if (href && this.scrollToAnchor(href)) {
      ev.preventDefault();
    }
  };

  /**
   * Scrolls to what a `#` link points at in the content, for links the click
   * handler doesn't see, like the SVG ones in a diagram
   * @param href - The link's address, such as `#setup`
   * @returns Whether it's in the content, so the link shouldn't do more
   */
  public scrollToAnchor(href: string): boolean {
    if (!href.startsWith("#") || href.length === 1) {
      return false;
    }

    const fragment = href.slice(1);

    // Browsers take #top as the top of the page, READMEs use it for the top
    const target =
      this._findAnchorTarget(fragment) ??
      (fragment.toLowerCase() === "top" ? this : undefined);

    if (!target) {
      return false;
    }

    target.scrollIntoView({ block: "start" });

    // Move focus there too, like the browser does, so Tab carries on from
    // the target. -1 makes a heading focusable without adding it to Tab.
    if (target instanceof HTMLElement) {
      if (!target.hasAttribute("tabindex") && target.tabIndex < 0) {
        target.tabIndex = -1;
      }

      target.focus({ preventScroll: true });
    }

    return true;
  }

  // Links like `#Setup` and `#%C3%BCber` still find `user-content-setup` and
  // `user-content-über`, like on GitHub
  private _findAnchorTarget(fragment: string) {
    let decoded = fragment;

    try {
      decoded = decodeURIComponent(fragment);
    } catch {
      // Not encoded, look for it as written
    }

    const ids = [fragment, decoded, decoded.toLowerCase()].flatMap((id) => [
      userContentId(id),
      // Heading ids always get the prefix, so `## user-content-setup` has
      // `user-content-user-content-setup`
      `${USER_CONTENT_PREFIX}${id}`,
    ]);

    for (const id of new Set(ids)) {
      const target = this.querySelector(`[id="${CSS.escape(id)}"]`);

      if (target) {
        return target;
      }
    }

    return undefined;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-markdown-element": HaMarkdownElement;
  }
}
