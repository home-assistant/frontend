import type { ContextType } from "@lit/context";
import type { PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { HASSDomCurrentTargetEvent } from "../../../../common/dom/fire_event";
import { stringCompare } from "../../../../common/string/compare";
import "../../../../components/item/ha-list-item-switch";
import type { HaListItemSwitch } from "../../../../components/item/ha-list-item-switch";
import "../../../../components/list/ha-list-base";
import "../../../../components/user/ha-user-badge";
import {
  apiContext,
  internationalizationContext,
} from "../../../../data/context";
import type {
  LovelaceViewConfig,
  ShowViewConfig,
} from "../../../../data/lovelace/config/view";
import type { User } from "../../../../data/user";
import { fetchUsers } from "../../../../data/user";

declare global {
  interface HASSDomEvents {
    "view-visibility-changed": {
      visible: ShowViewConfig[];
    };
  }
}

@customElement("hui-view-visibility-editor")
export class HuiViewVisibilityEditor extends LitElement {
  set config(config: LovelaceViewConfig) {
    this._config = config;
    this._visible =
      this._config.visible === undefined ? true : this._config.visible;
  }

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _config!: LovelaceViewConfig;

  @state() private _users!: User[];

  @state() private _visible!: boolean | ShowViewConfig[];

  private _sortedUsers = memoizeOne((users: User[], language: string) =>
    users.sort((a, b) => stringCompare(a.name, b.name, language))
  );

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);

    fetchUsers(this._api.callWS).then((users) => {
      this._users = users.filter((user) => !user.system_generated);
    });
  }

  protected render() {
    if (!this._users) {
      return nothing;
    }

    return html`
      <p>
        ${this._i18n.localize(
          "ui.panel.lovelace.editor.edit_view.visibility.select_users"
        )}
      </p>
      <ha-list-base>
        ${this._sortedUsers(this._users, this._i18n.locale.language).map(
          (user) => html`
            <ha-list-item-switch
              .userId=${user.id}
              @change=${this._valChange}
              .checked=${this.checkUser(user.id)}
            >
              <ha-user-badge slot="start" .user=${user}></ha-user-badge>
              <span slot="headline">${user.name}</span>
            </ha-list-item-switch>
          `
        )}
      </ha-list-base>
    `;
  }

  protected checkUser(userId: string): boolean {
    if (this._visible === undefined) {
      return true;
    }
    if (typeof this._visible === "boolean") {
      return this._visible as boolean;
    }
    return (this._visible as ShowViewConfig[]).some((u) => u.user === userId);
  }

  private _valChange(
    ev: HASSDomCurrentTargetEvent<HaListItemSwitch & { userId: string }>
  ): void {
    const userId = ev.currentTarget.userId;
    const checked = ev.currentTarget.checked;

    let newVisible: ShowViewConfig[] = [];

    if (typeof this._visible === "boolean") {
      const lastValue = this._visible as boolean;
      if (lastValue) {
        newVisible = this._users.map((u) => ({
          user: u.id,
        }));
      }
    } else {
      newVisible = [...this._visible];
    }

    if (checked === true) {
      const newEntry: ShowViewConfig = {
        user: userId,
      };
      newVisible.push(newEntry);
    } else {
      newVisible = (newVisible as ShowViewConfig[]).filter(
        (c) => c.user !== userId
      );
    }

    // this removes users that doesn't exists in system but had view permissions
    this._visible = newVisible.filter((c) =>
      this._users.some((u) => u.id === c.user)
    );

    fireEvent(this, "view-visibility-changed", { visible: this._visible });
  }

  static styles = css`
    :host {
      display: block;
    }
    ha-list-item-switch {
      --ha-row-item-padding-inline: 0;
      --ha-row-item-padding-block: var(--ha-space-1);
      --ha-row-item-min-height: 48px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-view-visibility-editor": HuiViewVisibilityEditor;
  }
}
