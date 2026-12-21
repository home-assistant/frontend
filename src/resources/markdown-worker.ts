import { expose } from "comlink";
import type { MarkedOptions } from "marked";
import { Marked, Renderer } from "marked";
import markedFootnote from "marked-footnote";
import { gfmHeadingId, resetHeadings } from "marked-gfm-heading-id";
import type { IWhiteList } from "xss";
import {
  escapeAttrValue,
  filterXSS,
  friendlyAttrValue,
  getDefaultWhiteList,
  safeAttrValue,
} from "xss";
import { URL_ATTRIBUTES } from "../common/dom/rewrite-html-urls";
import { USER_CONTENT_PREFIX, userContentId } from "./markdown-user-content";

export interface FootnoteLabels {
  // Read out by screen readers above the footnotes
  heading: string;
  // The label of the link back to a reference, "{0}" is its number
  backReference: string;
}

const DEFAULT_FOOTNOTE_LABELS: FootnoteLabels = {
  heading: "Footnotes",
  backReference: "Back to reference {0}",
};

// The footnote labels are set when the extension is created and an extension
// can't be removed again, so each language gets its own instance
const markedInstances = new Map<string, Marked>();

const markedFor = (labels: FootnoteLabels) => {
  const key = `${labels.heading}\n${labels.backReference}`;
  let instance = markedInstances.get(key);

  if (!instance) {
    instance = new Marked(
      {
        renderer: {
          table(...args) {
            const defaultRenderer = new Renderer();

            // Wrap the table with block element because the property 'overflow'
            // cannot be applied to elements of display type 'table'.
            // https://www.w3.org/TR/css-overflow-3/#overflow-control
            return `<div>${defaultRenderer.table.apply(this, args)}</div>`;
          },
          // xss drops the language class, so mark diagrams with their own tag.
          // false leaves every other code block to the default renderer.
          code({ text, lang }) {
            // The first word of the info string, like GitHub
            if (lang?.match(/^\S*/)?.[0].toLowerCase() !== "mermaid") {
              return false;
            }

            return `<div><ha-mermaid-diagram>${text
              .replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;")}</ha-mermaid-diagram></div>`;
          },
        },
      },
      gfmHeadingId({ prefix: USER_CONTENT_PREFIX }),
      markedFootnote({
        prefixId: `${USER_CONTENT_PREFIX}fn-`,
        description: labels.heading,
        backRefLabel: labels.backReference,
        // [1] like on GitHub, so references next to each other don't read as 12
        refMarkers: true,
        // xss drops classes, the styles use data-footnotes instead
        sectionClass: "",
        headingClass: "",
      })
    );
    markedInstances.set(key, instance);
  }

  return instance;
};

// Decode an attribute value like the browser would. friendlyAttrValue leaves
// `&amp;` as it is.
const decodeAttribute = (value: string) =>
  friendlyAttrValue(value).replace(/&amp;/g, "&");

// Write a decoded value back so the browser reads what was checked: escape `&`
// too, or the browser would decode it a second time
const attribute = (name: string, decoded: string) =>
  `${name}="${escapeAttrValue(decoded.replace(/&/g, "&amp;"))}"`;

let whiteListNormal: IWhiteList | undefined;
let whiteListSvg: IWhiteList | undefined;

// The CSS filter is only used for `style` attributes
const cssFilter = { process: (css: string) => css };

// xss only checks the protocol of `src` and `href`, so check every URL in
// `srcset` the same way. Returns the attribute to render, or "" to drop it.
const sanitizeSrcset = (value: string): string => {
  // Decode entities like xss does, and `&amp;` so query strings keep working
  const decoded = friendlyAttrValue(value).replace(/&amp;/g, "&");
  // Split at every comma and space. That is stricter than the browser (which
  // allows commas inside a URL), so every URL the browser reads starts with
  // one of these parts.
  const allowed = decoded.split(/[\s,]+/).every(
    (part) =>
      !part ||
      // A width or density descriptor such as `800w` or `2x`
      /^\d+(?:\.\d+)?[wx]$/.test(part) ||
      // `safeAttrValue` decodes again, so a part with entities left over
      // (`&#38;#58;` leaves `&#58;`) would be checked as text the browser
      // never sees. Drop it instead.
      (friendlyAttrValue(part) === part &&
        safeAttrValue("img", "src", part, cssFilter) !== "")
  );
  // xss would write the value back with `&` unescaped, so the browser would
  // decode it a second time. Escape it so the browser reads what was checked.
  return allowed
    ? `srcset="${escapeAttrValue(decoded.replace(/&/g, "&amp;"))}"`
    : "";
};

// Keep a relative address xss would empty as a path below the current one.
// Returns the attribute to render, or "" to drop it.
const sanitizeRelativeUrl = (tag: string, name: string, value: string) => {
  const decoded = friendlyAttrValue(value).replace(/&amp;/g, "&").trim();
  if (
    !decoded ||
    /^[a-z][a-z\d+.-]*:/i.test(decoded) ||
    friendlyAttrValue(decoded) !== decoded
  ) {
    return "";
  }
  const path = `./${decoded}`;
  return safeAttrValue(tag, name, path, cssFilter)
    ? `${name}="${escapeAttrValue(path.replace(/&/g, "&amp;"))}"`
    : "";
};

const renderMarkdown = async (
  content: string,
  markedOptions: MarkedOptions,
  hassOptions: {
    // Do not allow SVG on untrusted content, it allows XSS.
    allowSvg?: boolean;
    allowDataUrl?: boolean;
    allowRelativeUrls?: boolean;
    footnoteLabels?: FootnoteLabels;
  } = {}
): Promise<string[]> => {
  if (!whiteListNormal) {
    const defaultWhiteList = getDefaultWhiteList();

    // READMEs centre their logo and badges with align
    const withAlign = (tag: string) => [
      ...(defaultWhiteList[tag] ?? []),
      "align",
    ];

    whiteListNormal = {
      ...defaultWhiteList,
      ...Object.fromEntries(
        ["p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "img"].map((tag) => [
          tag,
          withAlign(tag),
        ])
      ),
      table: [...(defaultWhiteList.table ?? []), "role"],
      input: ["type", "disabled", "checked"],
      // Allows <picture>, and <video>/<audio> that have <source> children.
      picture: [],
      source: ["src", "srcset", "sizes", "media", "type"],
      "ha-icon": ["icon"],
      "ha-svg-icon": ["path"],
      "ha-alert": ["alert-type", "title"],
      "ha-qr-code": [
        "data",
        "scale",
        "width",
        "margin",
        "error-correction-level",
        "center-image",
      ],
      "ha-mermaid-diagram": [],
    };
  }

  let whiteList: IWhiteList | undefined;

  if (hassOptions.allowSvg) {
    if (!whiteListSvg) {
      whiteListSvg = {
        ...whiteListNormal,
        svg: ["xmlns", "height", "width"],
        path: ["transform", "stroke", "d"],
        img: ["src", "align"],
      };
    }
    whiteList = whiteListSvg;
  } else {
    whiteList = whiteListNormal;
  }
  if (hassOptions.allowDataUrl) {
    // Copy it, the cached list is also used without data URLs
    whiteList = { ...whiteList, a: [...(whiteList.a ?? []), "download"] };
  }

  const marked = markedFor(
    hassOptions.footnoteLabels ?? DEFAULT_FOOTNOTE_LABELS
  );

  marked.setOptions(markedOptions);

  // The blocks are parsed one by one, which skips what marked's own parse()
  // runs around them: the heading ids would keep counting up from the last
  // render, and the footnotes would stay at the top and break the next render
  resetHeadings();

  const tokens = marked.lexer(content);

  if (marked.defaults.walkTokens) {
    marked.walkTokens(tokens, marked.defaults.walkTokens);
  }

  return tokens.map((token) =>
    filterXSS(marked.parser([token]), {
      whiteList,
      onTagAttr: (
        tag: string,
        name: string,
        value: string
      ): string | undefined => {
        // Override the default `onTagAttr` behavior to only render
        // our markdown checkboxes.
        // Returning undefined causes the default measure to be taken
        // in the xss library.
        if (tag === "input") {
          if (
            (name === "type" && value === "checkbox") ||
            name === "checked" ||
            name === "disabled"
          ) {
            return undefined;
          }
          return "";
        }
        if (tag === "source" && name === "srcset") {
          return sanitizeSrcset(value);
        }

        // Ids keep the user-content- prefix, which a raw id or <a name> gets
        // too, so links written for GitHub work and can't clash with the page
        if (name === "id" || (tag === "a" && name === "name")) {
          const id = decodeAttribute(value).trim();

          return id && !/\s/.test(id) ? attribute("id", userContentId(id)) : "";
        }

        // What the footnotes extension writes, for styles and screen readers
        if (tag === "section" && name === "data-footnotes") {
          return "data-footnotes";
        }

        if (
          tag === "a" &&
          (name === "aria-describedby" || name === "aria-label")
        ) {
          return attribute(name, decodeAttribute(value));
        }

        if (
          hassOptions.allowDataUrl &&
          tag === "a" &&
          name === "href" &&
          value.startsWith("data:")
        ) {
          return `href="${escapeAttrValue(value)}"`;
        }
        if (
          hassOptions.allowRelativeUrls &&
          URL_ATTRIBUTES.some(([t, a]) => t === tag && a === name) &&
          safeAttrValue(tag, name, value, cssFilter) === ""
        ) {
          return sanitizeRelativeUrl(tag, name, value);
        }
        return undefined;
      },
    })
  );
};

const api = {
  renderMarkdown,
};

export type Api = typeof api;

expose(api);
