import type { ContextType } from "@lit/context";
import type { TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { stringCompare } from "../../../../common/string/compare";
import { fireEvent } from "../../../../common/dom/fire_event";
import {
  apiContext,
  internationalizationContext,
} from "../../../../data/context";

interface EventListenerCount {
  event: string;
  listener_count: number;
}

@customElement("events-list")
class EventsList extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @property({ attribute: false }) public events: EventListenerCount[] = [];

  protected render(): TemplateResult {
    return html`
      <ul>
        ${this.events.map(
          (event) => html`
            <li>
              <a href="#" @click=${this._eventSelected} .event=${event.event}
                >${event.event}</a
              >
              <span>
                ${this._i18n.localize(
                  "ui.panel.config.tools.tabs.events.count_listeners",
                  {
                    count: event.listener_count,
                  }
                )}</span
              >
            </li>
          `
        )}
      </ul>
    `;
  }

  protected async firstUpdated() {
    const events = await this._api.callApi<EventListenerCount[]>(
      "GET",
      "events"
    );
    this.events = events.sort((e1, e2) =>
      stringCompare(e1.event, e2.event, this._i18n.locale.language)
    );
  }

  private _eventSelected(ev: Event) {
    ev.preventDefault();
    const event: string = (ev.currentTarget! as any).event;
    fireEvent(this, "event-selected", { eventType: event });
  }

  static styles = css`
    ul {
      margin: 0;
      padding: 0;
    }

    li {
      list-style: none;
      line-height: var(--ha-line-height-expanded);
    }

    a {
      color: var(--primary-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "events-list": EventsList;
  }
  interface HASSDomEvents {
    "event-selected": { eventType: string };
  }
}
