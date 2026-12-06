import { expose } from "comlink";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Api } from "../../src/resources/markdown-worker";

vi.mock("comlink", () => ({ expose: vi.fn() }));

let renderMarkdown: Api["renderMarkdown"];

const render = async (content: string, allowSvg = false) =>
  (await renderMarkdown(content, {}, { allowSvg })).join("");

// Parse HTML like the browser does, so tests see decoded attribute values
const parse = (html: string) => {
  const template = document.createElement("template");
  template.innerHTML = html;
  return template.content;
};

beforeAll(async () => {
  await import("../../src/resources/markdown-worker");
  renderMarkdown = vi.mocked(expose).mock.calls[0][0].renderMarkdown;
});

describe("renderMarkdown", () => {
  describe("picture", () => {
    it("renders picture and source elements", async () => {
      const html = await render(
        [
          "<picture>",
          '  <source media="(prefers-color-scheme: dark)" srcset="https://example.com/dark.jpg">',
          '  <img src="https://example.com/light.jpg" alt="Chart" width="800">',
          "</picture>",
        ].join("\n")
      );
      const source = parse(html).querySelector("picture > source");
      expect(source?.getAttribute("media")).toBe(
        "(prefers-color-scheme: dark)"
      );
      expect(source?.getAttribute("srcset")).toBe(
        "https://example.com/dark.jpg"
      );
      expect(
        parse(html).querySelector("picture > img")?.getAttribute("src")
      ).toBe("https://example.com/light.jpg");
      expect(html).not.toContain("&lt;");
    });

    it("keeps type and sizes on source", async () => {
      const source = parse(
        await render(
          '<picture><source type="image/webp" sizes="50vw" srcset="https://example.com/a.webp 1x, https://example.com/b.webp 2x"><img src="https://example.com/a.png"></picture>'
        )
      ).querySelector("picture > source");
      expect(source?.getAttribute("type")).toBe("image/webp");
      expect(source?.getAttribute("sizes")).toBe("50vw");
      expect(source?.getAttribute("srcset")).toBe(
        "https://example.com/a.webp 1x, https://example.com/b.webp 2x"
      );
    });

    it("does not allow other attributes on source", async () => {
      const source = parse(
        await render(
          '<picture><source srcset="https://example.com/a.jpg" onerror="alert(1)"></picture>'
        )
      ).querySelector("picture > source");
      expect(source?.getAttributeNames()).toEqual(["srcset"]);
    });
  });

  describe.each([false, true])("srcset (allowSvg: %s)", (allowSvg) => {
    // The <source> the browser gets for a srcset
    const renderSource = async (srcset: string) => {
      const source = parse(
        await render(
          `<picture><source srcset="${srcset}"><img src="https://example.com/fallback.png"></picture>`,
          allowSvg
        )
      ).querySelector("picture > source");
      // Don't let a test pass because the whole element was escaped
      expect(source).not.toBeNull();
      return source!;
    };

    it.each([
      "https://example.com/dark.png",
      "https://example.com/a.jpg 1x, https://example.com/b.jpg 2x",
      "https://example.com/a.jpg 1x,https://example.com/b.jpg 2x",
      "https://example.com/a.jpg 400w,https://example.com/b.jpg 800w",
      "https://example.com/a.jpg 1x,, https://example.com/b.jpg 2x",
      "https://example.com/a.jpg 1.5x",
      "/local/a.jpg 1x,./b.jpg 2x",
      "//example.com/a.jpg 1x,../b.jpg 2x",
      "https://example.com/a.jpg?x=1&amp;y=2 1x, https://example.com/b.jpg?x=1&y=2 2x",
      "https://example.com/a.jpg 1x&#44; https://example.com/b.jpg 2x",
      "https://example.com/javascript:logo.svg 1x",
    ])("keeps %s", async (srcset) => {
      // What the browser reads from the markup as written
      const expected = parse(`<source srcset="${srcset}">`)
        .querySelector("source")!
        .getAttribute("srcset");
      expect((await renderSource(srcset)).getAttribute("srcset")).toBe(
        expected
      );
    });

    it.each([
      // eslint-disable-next-line no-script-url
      "javascript:alert(1)",
      " JaVaScRiPt:alert(1)",
      "&#106;avascript:alert(1)",
      "vbscript:msgbox(1)",
      "https://example.com/a.jpg 1x, javascript:alert(1) 2x",
      "https://example.com/a.jpg 1x,javascript:alert(1) 2x",
      "https://example.com/a.jpg 1x&#44; javascript:alert(1) 2x",
      "https://example.com/a.jpg 1x,&#1;javascript:alert(1) 2x",
      "https://example.com/a.jpg 1x,blob:https://example.com/id 2x",
      // xss decodes these once and the browser would decode them again
      "https://example.com/a.jpg 1x&#38;#44;java&#38;#115;cript:alert(1) 2x",
      "https://example.com/a.jpg 1x&comma;java&#38;#115;cript:alert(1) 2x",
      "https://example.com/a.jpg 1x&comma;data:text/html&comma;x 2x",
      "data:&#38;#105;mage/png 1x",
      // A comma inside parentheses does not end a descriptor
      "https://example.com/a.jpg 1x(,https://example.com/b)x,data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg== 2x",
    ])("drops srcset with a disallowed URL: %s", async (srcset) => {
      expect((await renderSource(srcset)).hasAttribute("srcset")).toBe(false);
    });

    // Splitting at every comma and space is stricter than the browser, so
    // these valid but rare forms are dropped and the <img> fallback shows.
    it.each([
      // A comma inside a URL
      "https://res.cloudinary.com/demo/image/upload/w_400,c_fill/a.jpg 1x",
      "data:image/png;base64,aGVsbG8= 1x",
      // A comma inside a parenthesized descriptor
      "https://example.com/a.jpg (ignored, x),https://example.com/b.jpg 2x",
      // Named references other than `&amp;` are not decoded
      "https://example.com/a.jpg 1x&comma;https://example.com/b.jpg 2x",
    ])("drops srcset the strict check can't split: %s", async (srcset) => {
      expect((await renderSource(srcset)).hasAttribute("srcset")).toBe(false);
    });

    it("keeps an undecoded named reference as text", async () => {
      // If `&comma;` became a comma here, the browser would see two URLs
      expect(
        (
          await renderSource(
            "https://example.com/a.jpg&comma;javascript:alert(1) 1x"
          )
        ).getAttribute("srcset")
      ).toBe("https://example.com/a.jpg&comma;javascript:alert(1) 1x");
    });

    it("keeps quotes and angle brackets inside the attribute", async () => {
      const content = parse(
        await render(
          '<picture><source srcset="https://example.com/a.jpg?q=&quot;&#62;&#60;b&#62; 1x"></picture>',
          allowSvg
        )
      );
      const source = content.querySelector("picture > source");
      expect(source?.getAttributeNames()).toEqual(["srcset"]);
      expect(source?.getAttribute("srcset")).toBe(
        'https://example.com/a.jpg?q="><b> 1x'
      );
      expect(content.querySelector("b")).toBeNull();
    });

    it("does not let an encoded quote add an attribute", async () => {
      const source = await renderSource(
        "https://example.com/a.jpg&quot; onerror=&quot;alert(1)"
      );
      expect(source.hasAttribute("onerror")).toBe(false);
    });
  });

  describe("relative addresses", () => {
    const renderImageSrc = async (src: string, allowRelativeUrls: boolean) =>
      parse(
        (
          await renderMarkdown(`<img src="${src}">`, {}, { allowRelativeUrls })
        ).join("")
      )
        .querySelector("img")
        ?.getAttribute("src");

    it("keeps a plain relative path for a caller that rewrites it", async () => {
      expect(await renderImageSrc("images/logo.png", true)).toBe(
        "./images/logo.png"
      );
    });

    it("keeps a padded relative path without the spaces", async () => {
      expect(await renderImageSrc("&#32;images/logo.png&#32;", true)).toBe(
        "./images/logo.png"
      );
    });

    it("keeps the query string of a relative path", async () => {
      expect(await renderImageSrc("images/logo.png?v=1&amp;size=2", true)).toBe(
        "./images/logo.png?v=1&size=2"
      );
    });

    it("keeps a quote in a relative path", async () => {
      expect(await renderImageSrc("images/a&quot;b.png", true)).toBe(
        './images/a"b.png'
      );
    });

    it("drops a relative path with entities left after decoding", async () => {
      expect(await renderImageSrc("&#38;#105;mages/logo.png", true)).toBeNull();
    });

    it("keeps an allowed data link as it is", async () => {
      const html = (
        await renderMarkdown(
          '<a href="data:text/plain,hello" download="hello.txt">Hello</a>',
          {},
          { allowDataUrl: true, allowRelativeUrls: true }
        )
      ).join("");
      expect(parse(html).querySelector("a")?.getAttribute("href")).toBe(
        "data:text/plain,hello"
      );
    });

    it("empties a plain relative path otherwise", async () => {
      expect(await renderImageSrc("images/logo.png", false)).toBe("");
    });

    it("keeps an address xss allows as it is", async () => {
      expect(await renderImageSrc("https://example.com/a.png", true)).toBe(
        "https://example.com/a.png"
      );
    });

    it.each([
      // eslint-disable-next-line no-script-url
      "javascript:alert(1)",
      "&#106;avascript:alert(1)",
      "data:text/html,x",
      "HTTPS://example.com/a.png",
      "&#0000106avascript:alert(1)",
    ])("drops an address with a scheme: %s", async (src) => {
      expect(await renderImageSrc(src, true)).toBeNull();
    });

    it("drops an empty address", async () => {
      expect(await renderImageSrc("", true)).toBeNull();
    });

    it("keeps relative addresses only for links and images", async () => {
      const html = (
        await renderMarkdown(
          '<a href="docs/setup.md">Setup</a><video src="clip.mp4"></video>',
          {},
          { allowRelativeUrls: true }
        )
      ).join("");
      expect(parse(html).querySelector("a")?.getAttribute("href")).toBe(
        "./docs/setup.md"
      );
      expect(parse(html).querySelector("video")?.getAttribute("src")).toBe("");
    });
  });

  describe.each(["audio", "video"])("source src in %s", (tag) => {
    const renderSrc = async (src: string) =>
      parse(await render(`<${tag} controls><source src="${src}"></${tag}>`))
        .querySelector(`${tag} > source`)
        ?.getAttribute("src");

    it("keeps an https src", async () => {
      expect(await renderSrc("https://example.com/a.mp4")).toBe(
        "https://example.com/a.mp4"
      );
    });

    it.each([
      // eslint-disable-next-line no-script-url
      "javascript:alert(1)",
      "vbscript:msgbox(1)",
      "data:text/html,x",
      "blob:https://example.com/id",
    ])("empties a disallowed src: %s", async (src) => {
      expect(await renderSrc(src)).toBe("");
    });
  });

  describe("footnotes", () => {
    const content = ["Text with a note[^note].", "", "[^note]: The note."].join(
      "\n"
    );

    // Twice, because the second render breaks if the first one leaves the
    // footnotes extension's state behind
    it.each([1, 2])("renders footnotes at the end (render %s)", async () => {
      const fragment = parse(await render(content));
      const ref = fragment.querySelector("sup > a");
      expect(ref?.getAttribute("id")).toBe("user-content-fn-ref-note");
      expect(ref?.getAttribute("href")).toBe("#user-content-fn-note");
      expect(ref?.getAttribute("aria-describedby")).toBe(
        "user-content-fn-label"
      );

      const section = fragment.lastElementChild;
      expect(section?.matches("section[data-footnotes]")).toBe(true);
      expect(section?.querySelector("li")?.getAttribute("id")).toBe(
        "user-content-fn-note"
      );
      const backReference = section?.querySelector("li a");
      expect(backReference?.getAttribute("href")).toBe(
        "#user-content-fn-ref-note"
      );
      expect(backReference?.getAttribute("aria-label")).toBe(
        "Back to reference note"
      );
    });

    it("uses the labels it's given", async () => {
      const fragment = parse(
        (
          await renderMarkdown(
            content,
            {},
            {
              footnoteLabels: {
                heading: "Fußnoten",
                backReference: "Zurück zu {0}",
              },
            }
          )
        ).join("")
      );

      expect(fragment.querySelector("section h2")?.textContent).toBe(
        "Fußnoten"
      );
      expect(
        fragment.querySelector("section li a")?.getAttribute("aria-label")
      ).toBe("Zurück zu note");
    });

    it("leaves a reference without a footnote as text", async () => {
      const html = await render("Text[^missing].");

      expect(parse(html).querySelector("section, sup")).toBeNull();
      expect(html).toContain("[^missing]");
    });
  });

  describe("ids", () => {
    const ids = async (content: string) =>
      Array.from(parse(await render(content)).querySelectorAll("[id]")).map(
        (element) => element.id
      );

    it("gives headings ids like GitHub", async () => {
      expect(await ids("# Setup\n\n## Setup\n\n## Über uns")).toEqual([
        "user-content-setup",
        "user-content-setup-1",
        "user-content-über-uns",
      ]);
    });

    it("starts the heading ids again on every render", async () => {
      await render("# Setup");
      expect(await ids("# Setup")).toEqual(["user-content-setup"]);
    });

    it("adds the prefix to an id or a link name in the content", async () => {
      expect(
        await ids(
          '<a name="top"></a><span id="location">x</span><span id="user-content-kept">x</span>'
        )
      ).toEqual([
        "user-content-top",
        "user-content-location",
        "user-content-kept",
      ]);
    });

    // A link to #a&b has to find it, so the id can't keep the entity
    it("decodes an ampersand in an id once", async () => {
      expect(await ids('<span id="a&amp;b">x</span>')).toEqual([
        "user-content-a&b",
      ]);
    });

    it("drops an id with a space", async () => {
      expect(await ids('<span id="a b">x</span>')).toEqual([]);
    });
  });

  describe("align", () => {
    it.each(["p", "div", "h1", "h6"])("keeps align on %s", async (tag) => {
      const element = parse(
        await render(`<${tag} align="center" onclick="alert(1)">x</${tag}>`)
      ).querySelector(tag);

      expect(element?.getAttributeNames()).toEqual(["align"]);
      expect(element?.getAttribute("align")).toBe("center");
    });

    // SVG content has its own allowlist for img
    it.each([false, true])(
      "keeps align on img with allowSvg %s",
      async (allowSvg) => {
        expect(
          parse(
            await render(
              '<img src="https://example.com/a.png" align="right">',
              allowSvg
            )
          )
            .querySelector("img")
            ?.getAttribute("align")
        ).toBe("right");
      }
    );
  });

  describe("mermaid", () => {
    // The element reads its source back as text, so raw HTML in the source
    // must stay text and the source must come back exactly as written
    it("turns a mermaid block into a diagram with its source as text", async () => {
      const source = 'flowchart LR\n  A["<b onclick=alert(1)>&amp;</b>"] --> B';

      const content = parse(
        await render(`\`\`\`mermaid title\n${source}\n\`\`\``)
      );

      const diagram = content.querySelector("ha-mermaid-diagram");

      expect(diagram?.getAttributeNames()).toEqual([]);
      expect(diagram?.children).toHaveLength(0);
      expect(diagram?.textContent).toBe(source);
      expect(content.querySelector("pre")).toBeNull();
    });

    it("leaves other code blocks alone", async () => {
      const content = parse(await render("```js\nconst a = 1;\n```"));

      expect(content.querySelector("ha-mermaid-diagram")).toBeNull();
      expect(content.querySelector("pre code")?.textContent).toBe(
        "const a = 1;\n"
      );
    });
  });

  describe("data URLs", () => {
    const renderLink = async (
      content: string,
      hassOptions: { allowDataUrl?: boolean; allowSvg?: boolean }
    ) => {
      const link = parse(
        (await renderMarkdown(content, {}, hassOptions)).join("")
      ).querySelector("a");
      expect(link).not.toBeNull();
      return link!;
    };

    it("keeps a data URL and download on a link when allowed", async () => {
      const link = await renderLink(
        '<a href="data:application/octet-stream;base64,aGVsbG8=" download="backup.bin">Download</a>',
        { allowDataUrl: true }
      );
      expect(link.getAttribute("href")).toBe(
        "data:application/octet-stream;base64,aGVsbG8="
      );
      expect(link.getAttribute("download")).toBe("backup.bin");
    });

    it("does not let a quote in a data URL add an attribute", async () => {
      const link = await renderLink(
        `<a href='data:text/plain,x" onmouseover="alert(1)'>Download</a>`,
        { allowDataUrl: true }
      );
      expect(link.getAttributeNames()).toEqual(["href"]);
      expect(link.getAttribute("href")).toBe(
        'data:text/plain,x" onmouseover="alert(1)'
      );
    });

    it.each([false, true])(
      "does not allow data URLs or download in other content (allowSvg: %s)",
      async (allowSvg) => {
        const content =
          '<a href="data:text/plain,x" download="x.txt">Download</a>';
        // Render with data URLs first, so the cached whitelist is in use
        await renderLink(content, { allowDataUrl: true, allowSvg });
        const link = await renderLink(content, { allowSvg });
        expect(link.getAttribute("href")).toBe("");
        expect(link.hasAttribute("download")).toBe(false);
      }
    );
  });
});
