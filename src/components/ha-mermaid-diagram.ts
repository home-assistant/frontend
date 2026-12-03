import { formatHex, parse } from "culori";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, queryAll, state } from "lit/decorators";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { hex2rgb, rgb2hex } from "../common/color/convert-color";
import { consume } from "../common/decorators/consume";
import { transform } from "../common/decorators/transform";
import { fireEvent } from "../common/dom/fire_event";
import { navigate } from "../common/navigate";
import type { LocalizeFunc } from "../common/translations/localize";
import { internationalizationContext, uiContext } from "../data/context";
import type {
  HomeAssistantInternationalization,
  HomeAssistantUI,
} from "../types";
import "./ha-alert";

type Rgb = [number, number, number];

// How much of the primary colour tints the boxes, so their text stays readable
const PRIMARY_TINT = 0.15;

const MAX_CACHED_DIAGRAMS = 50;

// The drawn SVG for each theme and source, so a card that renders its markdown
// again, like on every template update, doesn't redraw and flicker
const svgCache = new Map<string, string>();

let mermaidQueue: Promise<unknown> = Promise.resolve();
let diagramCount = 0;

// mermaid.initialize() sets global options, so diagrams are drawn one at a
// time, or two with different theme colours would pick up each other's.
// Resolves to undefined when the diagram isn't wanted any more by its turn.
const drawDiagram = (
  source: string,
  themeVariables: Record<string, string | boolean>,
  isWanted: () => boolean
): Promise<string | undefined> => {
  const result = mermaidQueue.then(async () => {
    const key = `${JSON.stringify(themeVariables)}\n${source}`;
    const cached = svgCache.get(key);

    if (cached) {
      return cached;
    }

    // Like a template that changed again, or a card taken off the page, while
    // Mermaid loaded or drew the diagrams before it
    if (!isWanted()) {
      return undefined;
    }

    const { default: mermaid } = await import("mermaid");

    mermaid.initialize({
      startOnLoad: false,
      // Sanitises the SVG, encodes HTML in labels and turns off click handlers.
      // Templates can put entity names and states in the source.
      securityLevel: "strict",
      // Show our own error instead of Mermaid's error picture
      suppressErrorRendering: true,
      // Mermaid 12 lays diagrams out with ELK by default. ELK is copyleft and
      // left out of the build (see pnpm-workspace.yaml), so use dagre.
      layout: "dagre",
      theme: "base",
      themeVariables,
    });

    diagramCount++;

    // Mermaid draws in the page to measure text, at the end of the body
    // without a container, where the drawing could show below the app or
    // make the page taller for a moment
    const container = document.createElement("div");

    container.style.cssText =
      "position: fixed; top: 0; left: 0; width: 100%; visibility: hidden; pointer-events: none;";
    document.body.append(container);

    let svg: string;

    try {
      ({ svg } = await mermaid.render(
        `ha-mermaid-${diagramCount}`,
        source,
        container
      ));
    } finally {
      container.remove();
    }

    // Fill the cache before the next queued diagram starts, so one waiting
    // with the same key uses this
    svgCache.set(key, svg);

    // A Map keeps insertion order, so the first key is the oldest
    const oldest = svgCache.keys().next().value;

    if (svgCache.size > MAX_CACHED_DIAGRAMS && oldest !== undefined) {
      svgCache.delete(oldest);
    }

    return svg;
  });

  // A diagram that fails must not stop the ones after it
  mermaidQueue = result.catch(() => undefined);

  return result;
};

// Mix an amount of one colour into another
const mix = (from: Rgb, to: Rgb, amount: number): Rgb => [
  Math.round(from[0] + (to[0] - from[0]) * amount),
  Math.round(from[1] + (to[1] - from[1]) * amount),
  Math.round(from[2] + (to[2] - from[2]) * amount),
];

interface ThemeState {
  theme?: string;
  darkMode?: boolean;
}

@customElement("ha-mermaid-diagram")
export class HaMermaidDiagram extends LitElement {
  // The markdown is rendered again as a whole when it changes, so the source
  // of one element never changes
  @state() private _source?: string;

  @state() private _svg?: string;

  @state() private _error?: string;

  // The themes are replaced whenever a theme is applied: a theme or dark mode
  // switch, a new primary colour or a theme reload. Draw the diagram again in
  // the new colours each time.
  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, ThemeState>({
    transformer: ({ themes }) => themes,
  })
  private _theme?: ThemeState;

  // Without translations, like on the auth pages, the error has no title
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  @transform<HomeAssistantInternationalization, LocalizeFunc>({
    transformer: ({ localize }) => localize,
  })
  private _localize?: LocalizeFunc;

  // What the latest draw is for, so an older one that finishes later doesn't
  // replace it
  private _drawKey?: string;

  @queryAll("svg a") private _links?: NodeListOf<SVGAElement>;

  public connectedCallback() {
    super.connectedCallback();
    this._source ??= this.textContent ?? "";
    this.addEventListener("click", this._handleLinkClick);

    // A card hidden by a visibility condition is taken off the page, and the
    // theme may have changed meanwhile. The cache makes this free otherwise.
    if (this.hasUpdated) {
      this._draw();
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener("click", this._handleLinkClick);
  }

  protected updated(changedProperties: PropertyValues) {
    super.updated(changedProperties);

    if (changedProperties.has("_source") || changedProperties.has("_theme")) {
      this._draw();
    }

    if (changedProperties.has("_svg")) {
      this._applyLinkPolicy();
    }

    if (changedProperties.has("_svg") || changedProperties.has("_error")) {
      fireEvent(this, "content-resize");
    }
  }

  // Mermaid links a node with an SVG <a>, which neither ha-markdown-element
  // nor the app's link handling sees, so give these links the same rules: an
  // address in a README points into its repository, and other sites open in a
  // new tab. Done on the drawn SVG, so the cache keeps Mermaid's addresses.
  private _applyLinkPolicy() {
    const rewriteUrl = this.closest("ha-markdown-element")?.rewriteUrl;

    for (const anchor of this._links ?? []) {
      // Either href or xlink:href, which Mermaid sets
      const href = anchor.href.baseVal;

      if (!href) {
        continue;
      }

      anchor.removeAttribute("xlink:href");
      anchor.setAttribute("href", rewriteUrl ? rewriteUrl(href) : href);

      let url: URL;

      try {
        url = new URL(anchor.href.baseVal, document.baseURI);
      } catch {
        continue;
      }

      if (url.host !== document.location.host) {
        anchor.setAttribute("target", "_blank");
        anchor.setAttribute("rel", "noreferrer noopener");
      }
    }
  }

  // Open the app's own pages in the app, like other links. The app only
  // handles HTML links, and these are SVG.
  private _handleLinkClick = (ev: MouseEvent) => {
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
      .find((node) => node instanceof SVGAElement);

    // Links to other sites have a target by now, and some set their own
    if (
      !anchor ||
      (anchor.target.baseVal && anchor.target.baseVal !== "_self")
    ) {
      return;
    }

    // A `#` link scrolls to a heading in the markdown, like its other links
    if (
      this.closest("ha-markdown-element")?.scrollToAnchor(anchor.href.baseVal)
    ) {
      ev.preventDefault();
      return;
    }

    let url: URL;

    try {
      url = new URL(anchor.href.baseVal, document.baseURI);
    } catch {
      return;
    }

    if (url.origin !== window.location.origin) {
      return;
    }

    ev.preventDefault();
    navigate(url.pathname + url.search + url.hash);
  };

  private async _draw() {
    const source = this._source;

    if (!source?.trim()) {
      return;
    }

    const themeVariables = this._themeVariables();
    const key = `${JSON.stringify(themeVariables)}\n${source}`;
    const cached = svgCache.get(key);

    this._drawKey = key;

    if (cached) {
      this._svg = cached;
      this._error = undefined;

      return;
    }

    try {
      const svg = await drawDiagram(
        source,
        themeVariables,
        () => this.isConnected && this._drawKey === key
      );

      // Only show the latest draw: the theme may have changed since this one
      // started. A skipped one draws again when the element is back.
      if (svg === undefined || this._drawKey !== key) {
        return;
      }

      this._svg = svg;
      this._error = undefined;
    } catch (err) {
      if (this._drawKey !== key) {
        return;
      }

      this._svg = undefined;
      this._error = err instanceof Error ? err.message : String(err);
    }
  }

  // Mermaid works out its other colours from these, but not the edge label
  // background. It can't read var(), and a theme can set a colour as hex,
  // rgb() or var(), so read the colours the browser works out. They come from
  // this element, so a card or view theme applies too.
  private _themeVariables() {
    const style = getComputedStyle(this);

    const probe = document.createElement("span");

    probe.hidden = true;
    this.renderRoot.appendChild(probe);

    // Transparent when the variable isn't set, or the element is off the page
    const readColour = (name: string) => {
      probe.style.color = `var(${name}, transparent)`;

      const colour = parse(getComputedStyle(probe).color);

      return colour && (colour.alpha ?? 1) > 0
        ? { rgb: hex2rgb(formatHex(colour)), alpha: colour.alpha ?? 1 }
        : undefined;
    };

    const themeColour = (name: string, fallback: Rgb): Rgb =>
      readColour(name)?.rgb ?? fallback;

    // Cards can be see-through, like in glass themes, so the diagram sits on
    // the card mixed with the page behind it
    const page = themeColour("--primary-background-color", [250, 250, 250]);

    const card = readColour("--card-background-color");

    const background = card ? mix(page, card.rgb, card.alpha) : page;

    const primary = themeColour("--primary-color", [0, 154, 199]);

    const text = themeColour("--primary-text-color", [33, 33, 33]);

    const secondaryText = themeColour(
      "--secondary-text-color",
      [114, 114, 114]
    );

    probe.remove();

    const boxes = mix(background, primary, PRIMARY_TINT);

    return {
      darkMode: Boolean(this._theme?.darkMode),
      background: rgb2hex(background),
      edgeLabelBackground: rgb2hex(background),
      mainBkg: rgb2hex(boxes),
      primaryColor: rgb2hex(boxes),
      primaryBorderColor: rgb2hex(primary),
      primaryTextColor: rgb2hex(text),
      textColor: rgb2hex(text),
      lineColor: rgb2hex(secondaryText),
      fontFamily: style.fontFamily,
    };
  }

  protected render() {
    if (this._error) {
      return html`
        <ha-alert
          alert-type="warning"
          .title=${
            this._localize?.("ui.components.markdown.diagram_error") ?? ""
          }
        >
          <span class="error">${this._error}</span>
        </ha-alert>
        <pre><code>${this._source}</code></pre>
      `;
    }

    return this._svg ? unsafeHTML(this._svg) : nothing;
  }

  static styles = css`
    :host {
      display: block;
      overflow-x: auto;
    }
    svg {
      display: block;
      margin: 0 auto;
    }
    /* Mermaid points at the error with a ^ under the line, which only lines
       up in a monospace font */
    .error {
      white-space: pre-wrap;
      font-family: var(--ha-font-family-code);
      font-size: var(--ha-font-size-s);
    }
    pre {
      background-color: var(--markdown-code-background-color, none);
      border-radius: var(--ha-border-radius-sm);
      color: var(--markdown-code-text-color, inherit);
      padding: var(--ha-space-4);
      overflow: auto;
      line-height: var(--ha-line-height-condensed);
      font-family: var(--ha-font-family-code);
    }
    code {
      font-size: var(--ha-font-size-s);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-mermaid-diagram": HaMermaidDiagram;
  }
}
