import { css, html, LitElement } from "lit";
import "../../../../src/components/ha-card";
import "../../../../src/components/ha-markdown";

import { customElement } from "lit/decorators";

interface MarkdownContent {
  content: string;
  breaks: boolean;
  allowSvg: boolean;
  lazyImages: boolean;
}

const mdContentwithDefaults = (md: Partial<MarkdownContent>) =>
  ({
    breaks: false,
    allowSvg: false,
    lazyImages: false,
    ...md,
  }) as MarkdownContent;

const generateContent = (md) => `
\`\`\`json
${JSON.stringify({ ...md, content: undefined })}
\`\`\`

---

${md.content}
`;

const markdownContents: MarkdownContent[] = [
  mdContentwithDefaults({
    content: "_Hello_ **there** 👋, ~~nice~~ of you ||to|| show up.",
  }),
  ...[true, false].map((breaks) =>
    mdContentwithDefaults({
      breaks,
      content: `
![image](https://img.shields.io/badge/markdown-rendering-brightgreen)
![image](https://img.shields.io/badge/markdown-rendering-blue)

> [!TIP]
> Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer dictum quis ante eu eleifend. Integer sed [consectetur est, nec elementum magna](#). Fusce lobortis lectus ac rutrum tincidunt. Quisque suscipit gravida ante, in convallis risus vulputate non.

key | description
--  | --
lorem | ipsum

- list item 1
- list item 2


    `,
    })
  ),
  mdContentwithDefaults({
    content: `
<p align="center">
  <img src="https://img.shields.io/badge/markdown-rendering-brightgreen" alt="Centred badge">
</p>

- [Installation](#installation)
- [Configuration](#configuration)

## Installation

Install it from the Marketplace[^marketplace] and restart Home Assistant.[^restart]

## Configuration

Add the integration from the integrations page.

[Back to the top](#installation)

[^marketplace]: Settings > Marketplace.
[^restart]: Only needed the first time.
`,
  }),
  mdContentwithDefaults({
    content: `
\`\`\`mermaid
flowchart LR
  router[Router] --> switch[Switch]
  switch --> nas[(NAS)]
  switch --> ha[[Home Assistant]]
  ha -. Zigbee .-> lights([Lights])
\`\`\`

\`\`\`mermaid
sequenceDiagram
  Door sensor->>Home Assistant: Opened
  Home Assistant->>Hallway light: Turn on
  Hallway light-->>Home Assistant: On
\`\`\`
`,
  }),
  mdContentwithDefaults({
    content: `
A diagram that doesn't parse shows the error and its source:

\`\`\`mermaid
flowchart LR
  A -->
\`\`\`
`,
  }),
];

@customElement("demo-misc-ha-markdown")
export class DemoMiscMarkdown extends LitElement {
  protected render() {
    return html`
      <div class="container">
        ${markdownContents.map(
          (md) =>
            html`<ha-card>
              <ha-markdown
                .content=${generateContent(md)}
                .breaks=${md.breaks}
                .allowSvg=${md.allowSvg}
                .lazyImages=${md.lazyImages}
              ></ha-markdown>
            </ha-card>`
        )}
      </div>
    `;
  }

  static styles = css`
    ha-card {
      margin: 12px;
      padding: 12px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "demo-misc-ha-markdown": DemoMiscMarkdown;
  }
}
