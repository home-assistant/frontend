import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { keyed } from "lit/directives/keyed";
import { live } from "lit/directives/live";
import { consume } from "../../../../common/decorators/consume";
import { fireEvent } from "../../../../common/dom/fire_event";
import { computeDomain } from "../../../../common/entity/compute_domain";
import "../../../../components/animation/ha-fade-in";
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-selector/ha-selector";
import "../../../../components/item/ha-list-item-switch";
import "../../../../components/item/ha-row-item";
import "../../../../components/ha-spinner";
import {
  apiContext,
  internationalizationContext,
} from "../../../../data/context";
import {
  dirtyStateContext,
  type DirtyStateContext,
} from "../../../../data/context/dirty-state";
import type { Selector } from "../../../../data/selector";
import type {
  HomeKitEntityOptionField,
  HomeKitEntityOptionGroup,
  HomeKitEntityOptions,
} from "../../../../data/homekit";
import {
  fetchHomeKitEntityOptions,
  updateHomeKitEntityOptions,
} from "../../../../data/homekit";
import type {
  HomeAssistantApi,
  HomeAssistantInternationalization,
} from "../../../../types";
import { appleHomeErrorMessage } from "./apple-home-helpers";

// The camera card shows these as switches, as the Apple Home page designs do
const CAMERA_SWITCHES = ["video_codec", "support_audio", "camera_mode"];

// Only do something with a battery linked
const BATTERY_OPTIONS = [
  "linked_battery_charging_sensor",
  "low_battery_threshold",
];

/**
 * HomeKit options of an entity as settings rows. Switches and lists save on
 * every change, text and numbers once the field is left or Enter pressed.
 * These replace the entity options that only YAML had.
 *
 * The page fetches the options, since several cards show options of the same
 * entity, like the HomeKit Secure Video switch and the motion sensor it
 * needs. After a save, `apple-home-options-changed` brings the new options.
 */
@customElement("ha-apple-home-option-rows")
export class HaAppleHomeOptionRows extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @property({ attribute: false }) public entityId!: string;

  @property({ attribute: false }) public options?: HomeKitEntityOptions;

  @property({ attribute: false }) public groups: HomeKitEntityOptionGroup[] = [
    "options",
    "linked",
  ];

  /** Options shown elsewhere on the page */
  @property({ attribute: false }) public exclude: string[] = [];

  /**
   * Collect changes until save() is called, for a page that is one form.
   * The changes go to the page's dirty state.
   */
  @property({ type: Boolean }) public form = false;

  /** The options could not be loaded, which the page shows */
  @property({ type: Boolean, attribute: "load-failed" }) public loadFailed =
    false;

  /** Changes not saved yet: in form mode, or typed into a field */
  @state() private _draft: Record<string, unknown> = {};

  // Bumped to set a field back to what is saved, after a rejected save
  @state() private _resets: Record<string, number> = {};

  @consume({ context: dirtyStateContext, subscribe: true })
  @state()
  private _dirtyState?: DirtyStateContext<Record<string, unknown>, "options">;

  @state() private _error?: string;

  protected willUpdate(changedProps: PropertyValues<this>) {
    if (changedProps.has("entityId")) {
      this._setDraft({});
    }
  }

  private get _isCamera() {
    return computeDomain(this.entityId) === "camera";
  }

  private _value(name: string) {
    if (name in this._draft) {
      return this._draft[name];
    }
    const options = this.options!;
    return (
      options.values[name] ?? options.detected[name] ?? options.defaults[name]
    );
  }

  /** Save the changes collected in form mode */
  public async save(): Promise<boolean> {
    if (await this._saveValues(this._draft)) {
      this._setDraft({});
      return true;
    }
    return false;
  }

  private _setDraft(draft: Record<string, unknown>) {
    this._draft = draft;
    if (this.form) {
      this._dirtyState?.setState(draft, "options");
    }
  }

  protected render() {
    if (!this.options) {
      return this.loadFailed
        ? nothing
        : html`<ha-fade-in class="loading" .delay=${500}>
            <ha-spinner></ha-spinner>
          </ha-fade-in>`;
    }
    const cameraSwitches = this._isCamera && this.groups.includes("options");
    const fields = this.options.fields.filter(
      (field) =>
        this.groups.includes(field.group) &&
        !this.exclude.includes(field.name) &&
        !(cameraSwitches && CAMERA_SWITCHES.includes(field.name))
    );
    if (this.options.conflict) {
      return html`<ha-alert alert-type="warning">
        ${this._i18n.localize("ui.panel.config.apple_home.options.conflict")}
        <ha-button
          slot="action"
          class="alert-action"
          href="/config/repairs"
          size="s"
          variant="warning"
          appearance="plain"
        >
          ${this._i18n.localize("ui.panel.config.apple_home.options.open_repairs")}
        </ha-button>
      </ha-alert>`;
    }
    return html`
      ${this._error ? html`<ha-alert alert-type="error">${this._error}</ha-alert>` : nothing}
      ${cameraSwitches ? this._renderCameraSwitches() : nothing}
      ${fields.map((field) => this._renderField(field))}
    `;
  }

  private _renderCameraSwitches() {
    const localize = this._i18n.localize;
    const hasMotion = Boolean(this._value("linked_motion_sensor"));
    const rows: [string, boolean, boolean][] = [
      ["copy_video", this._value("video_codec") === "copy", false],
      ["support_audio", Boolean(this._value("support_audio")), false],
    ];
    // Not offered for a camera on a bridge, which cannot record
    if (this.options!.fields.some((field) => field.name === "camera_mode")) {
      rows.push([
        "secure_video",
        this._value("camera_mode") === "secure_video",
        !hasMotion,
      ]);
    }
    return rows.map(
      ([name, checked, disabled]) => html`
        <ha-list-item-switch
          wrap-supporting-text
          .checked=${live(checked)}
          .disabled=${disabled}
          .option=${name}
          @change=${this._cameraSwitchChanged}
        >
          <span slot="headline"
            >${localize(
              `ui.panel.config.apple_home.options.fields.${name}` as any
            )}</span
          >
          <span slot="supporting-text"
            >${localize(
              disabled
                ? "ui.panel.config.apple_home.options.descriptions.secure_video_needs_motion"
                : (`ui.panel.config.apple_home.options.descriptions.${name}` as any)
            )}</span
          >
        </ha-list-item-switch>
      `
    );
  }

  private _renderField(field: HomeKitEntityOptionField) {
    const localize = this._i18n.localize;
    const disabled =
      BATTERY_OPTIONS.includes(field.name) &&
      !this._value("linked_battery_sensor");
    const description = localize(
      `ui.panel.config.apple_home.options.descriptions.${field.name}` as any
    );
    // A secret that is set stays hidden, and typing a new one replaces it
    const secretSet =
      this.options!.set_secrets.includes(field.name) &&
      !(field.name in this._draft);
    return html`
      <ha-row-item wrap-supporting-text class=${disabled ? "disabled" : ""}>
        <span slot="headline"
          >${
            localize(
              `ui.panel.config.apple_home.options.fields.${field.name}` as any
            ) || field.name
          }</span
        >
        ${
          description
            ? html`<span slot="supporting-text">${description}</span>`
            : nothing
        }
        ${keyed(
          this._resets[field.name] ?? 0,
          html`<ha-selector
            slot="end"
            .selector=${this._selector(field)}
            .value=${this._value(field.name)}
            .placeholder=${
              secretSet
                ? localize("ui.panel.config.apple_home.options.secret_set")
                : undefined
            }
            .localizeValue=${this._localizeValue}
            .disabled=${disabled}
            .required=${false}
            .option=${field.name}
            @value-changed=${this._fieldChanged}
            @focusout=${this._commitField}
            @keydown=${this._fieldKeydown}
          ></ha-selector>`
        )}
      </ha-row-item>
    `;
  }

  private _selector(field: HomeKitEntityOptionField): Selector {
    // Keeps password managers from filling in a lock code
    if (this._isSecret(field.name)) {
      return { text: { ...field.selector.text, autocomplete: "off" } };
    }
    return field.selector as Selector;
  }

  /** Saved once the field is left, not on every key */
  private _isTyped(name: string) {
    const selector = this.options!.fields.find(
      (option) => option.name === name
    )?.selector;
    return Boolean(selector?.text || selector?.number?.mode === "box");
  }

  private _localizeValue = (key: string) =>
    this._i18n.localize(`component.homekit.selector.${key}` as any);

  private _cameraSwitchChanged(ev) {
    const checked: boolean = ev.currentTarget.checked;
    switch (ev.currentTarget.option) {
      case "copy_video":
        this._save("video_codec", checked ? "copy" : undefined);
        break;
      case "support_audio":
        this._save("support_audio", checked);
        break;
      case "secure_video":
        this._save("camera_mode", checked ? "secure_video" : undefined);
        break;
    }
  }

  private _fieldChanged(ev) {
    ev.stopPropagation();
    const name: string = ev.currentTarget.option;
    if (this.form) {
      this._setDraft({ ...this._draft, [name]: ev.detail.value });
      return;
    }
    if (this._isTyped(name)) {
      this._draft = { ...this._draft, [name]: ev.detail.value };
      return;
    }
    this._save(name, ev.detail.value);
  }

  private _fieldKeydown(ev: KeyboardEvent) {
    if (ev.key === "Enter") {
      this._commitField(ev);
    }
  }

  private async _commitField(ev: Event) {
    const name: string = (ev.currentTarget as any).option;
    if (this.form || !(name in this._draft)) {
      return;
    }
    const value = this._draft[name];
    await this._save(name, value);
    // Kept until the options are back, so the field does not flash
    if (this._draft[name] === value) {
      const { [name]: _saved, ...draft } = this._draft;
      this._draft = draft;
    }
  }

  private _isSecret(name: string) {
    const field = this.options!.fields.find((option) => option.name === name);
    return field?.selector.text?.type === "password";
  }

  private _save(name: string, value: unknown) {
    return this._saveValues({ [name]: value });
  }

  private async _saveValues(changes: Record<string, unknown>) {
    const values = Object.fromEntries(
      Object.entries(changes).map(([name, value]) => [
        name,
        value === undefined || value === "" ? null : value,
      ])
    );
    this._error = undefined;
    let saved = true;
    try {
      await updateHomeKitEntityOptions(this._api, this.entityId, values);
    } catch (err: any) {
      this._error = appleHomeErrorMessage(this._i18n.localize, err);
      saved = false;
      if (!this.form) {
        const resets = { ...this._resets };
        Object.keys(changes).forEach((name) => {
          resets[name] = (resets[name] ?? 0) + 1;
        });
        this._resets = resets;
      }
    }
    // Also after an error, so the rows show what is saved
    try {
      fireEvent(this, "apple-home-options-changed", {
        options: await fetchHomeKitEntityOptions(this._api, this.entityId),
      });
    } catch (err: any) {
      this._error = appleHomeErrorMessage(this._i18n.localize, err);
    }
    return saved;
  }

  static styles = css`
    .loading {
      display: flex;
      justify-content: center;
      padding: var(--ha-space-4);
    }
    .alert-action::part(label) {
      white-space: nowrap;
    }
    :host {
      display: block;
    }
    ha-row-item.disabled::part(content) {
      opacity: 0.5;
    }
    ha-selector {
      display: block;
      width: 240px;
      max-width: 50vw;
    }
    ha-alert {
      display: block;
      margin: 0 var(--ha-space-4) var(--ha-space-2);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-apple-home-option-rows": HaAppleHomeOptionRows;
  }
  interface HASSDomEvents {
    "apple-home-options-changed": { options: HomeKitEntityOptions };
  }
}
