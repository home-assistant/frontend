import type { ContextType } from "@lit/context";
import { mdiHelpCircleOutline } from "@mdi/js";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/buttons/ha-progress-button";
import type { HaProgressButton } from "../../../components/buttons/ha-progress-button";
import "../../../components/ha-dialog-footer";
import "../../../components/ha-form/ha-form";
import type {
  HaFormSchema,
  SchemaUnion,
} from "../../../components/ha-form/types";
import "../../../components/ha-icon-button";
import "../../../components/ha-dialog";
import {
  apiContext,
  configContext,
  internationalizationContext,
} from "../../../data/context";
import { extractApiErrorMessage } from "../../../data/hassio/common";
import { fetchHostDisks } from "../../../data/hassio/host";
import type {
  CIFSVersion,
  MountableDiskPartition,
  SupervisorMountRequestParams,
} from "../../../data/supervisor/mounts";
import {
  createSupervisorMount,
  mountableDiskPartitions,
  removeSupervisorMount,
  SupervisorMountType,
  SupervisorMountUsage,
  updateSupervisorMount,
} from "../../../data/supervisor/mounts";
import { bytesToString } from "../../../util/bytes-to-string";
import { DialogMixin } from "../../../dialogs/dialog-mixin";
import { DirtyStateProviderMixin } from "../../../mixins/dirty-state-provider-mixin";
import { haStyle, haStyleDialog } from "../../../resources/styles";
import { documentationUrl } from "../../../util/documentation-url";
import type { MountViewDialogParams } from "./show-dialog-view-mount";

interface MountFormData {
  name: string;
  type: SupervisorMountType;
  usage?: SupervisorMountUsage | null;
  read_only?: boolean;
  server?: string;
  port?: number;
  path?: string;
  share?: string;
  version?: CIFSVersion | null;
  device?: string;
  uuid?: string;
  username?: string;
  password?: string;
}

// Disk vendor/model, then partition label and device path, then size. The
// device path tells same-labelled partitions on identical disks apart.
const mountPartitionLabel = ({
  disk,
  partition,
}: MountableDiskPartition): string => {
  const drive = [disk.vendor, disk.model].filter(Boolean).join(" ");
  const identity = partition.label
    ? `${partition.label} (${partition.device})`
    : partition.device;
  const size = bytesToString(partition.size);
  return drive ? `${drive} — ${identity}, ${size}` : `${identity}, ${size}`;
};

// Supervisor accepts only ASCII letters, digits and underscores.
const mountNameFromLabel = (label?: string): string =>
  (label ?? "").replace(/^\W+|\W+$/g, "").replace(/\W+/g, "_");

const requiredFieldsFilled = (
  schema: readonly HaFormSchema[],
  data?: MountFormData
): boolean =>
  schema.every((field) => {
    if (!field.required) {
      return true;
    }
    const value = data?.[field.name as keyof MountFormData];
    return value !== undefined && value !== null && value !== "";
  });

const mountSchema = memoizeOne(
  (
    localize: LocalizeFunc,
    existing?: boolean,
    mountType?: SupervisorMountType,
    showCIFSVersion?: boolean,
    showDisk?: boolean,
    partitions?: MountableDiskPartition[],
    diskIdentity?: string,
    readOnlyForced?: boolean,
    allowBackupUsage = true
  ) => {
    // Supervisor rejects read-only backup mounts.
    const usageOptions: [string, string][] = allowBackupUsage
      ? [
          [
            SupervisorMountUsage.BACKUP,
            localize(
              "ui.panel.config.storage.network_mounts.mount_usage.backup"
            ),
          ],
        ]
      : [];
    usageOptions.push(
      [
        SupervisorMountUsage.MEDIA,
        localize("ui.panel.config.storage.network_mounts.mount_usage.media"),
      ],
      [
        SupervisorMountUsage.SHARE,
        localize("ui.panel.config.storage.network_mounts.mount_usage.share"),
      ]
    );

    const typeOptions: [string, string][] = [
      [
        SupervisorMountType.CIFS,
        localize("ui.panel.config.storage.network_mounts.mount_type.cifs"),
      ],
      [
        SupervisorMountType.NFS,
        localize("ui.panel.config.storage.network_mounts.mount_type.nfs"),
      ],
    ];
    // Offered when creating on a Supervisor with disk mounts, and kept while
    // editing a disk mount, even after another type is picked. An existing
    // network mount cannot become a disk mount: the edit form has no device
    // picker to identify the disk with.
    if ((showDisk && !existing) || diskIdentity !== undefined) {
      typeOptions.push([
        SupervisorMountType.DISK,
        localize("ui.panel.config.storage.network_mounts.mount_type.disk"),
      ]);
    }

    return [
      {
        name: "name",
        required: true,
        disabled: existing,
        selector: { text: {} },
      },
      {
        name: "usage",
        required: true,
        type: "select",
        options: usageOptions,
      },
      {
        name: "type",
        required: true,
        type: "select",
        options: typeOptions,
      },
      ...(mountType === SupervisorMountType.NFS
        ? ([
            {
              name: "server",
              required: true,
              selector: { text: {} },
            },
            {
              name: "path",
              required: true,
              selector: { text: {} },
            },
          ] as const)
        : mountType === SupervisorMountType.CIFS
          ? ([
              {
                name: "server",
                required: true,
                selector: { text: {} },
              },
              ...(showCIFSVersion
                ? ([
                    {
                      name: "version",
                      required: true,
                      selector: {
                        select: {
                          options: [
                            {
                              label: localize(
                                "ui.panel.config.storage.network_mounts.cifs_versions.auto"
                              ),
                              value: "auto",
                            },
                            {
                              label: localize(
                                "ui.panel.config.storage.network_mounts.cifs_versions.legacy",
                                { version: "2.0" }
                              ),
                              value: "2.0",
                            },
                            {
                              label: localize(
                                "ui.panel.config.storage.network_mounts.cifs_versions.legacy",
                                { version: "1.0" }
                              ),
                              value: "1.0",
                            },
                          ],
                          mode: "dropdown",
                        },
                      },
                    },
                  ] as const)
                : ([] as const)),
              {
                name: "share",
                required: true,
                selector: { text: {} },
              },
              {
                name: "username",
                required: false,
                selector: { text: {} },
              },
              {
                name: "password",
                required: false,
                selector: { text: { type: "password" } },
              },
            ] as const)
          : mountType === SupervisorMountType.DISK
            ? existing
              ? // Mounted partitions are not listed; show what was resolved.
                ([
                  {
                    name: "device_identity",
                    type: "constant",
                    value: diskIdentity,
                  },
                  {
                    name: "read_only",
                    selector: { boolean: {} },
                  },
                ] as const)
              : ([
                  {
                    name: "device",
                    required: true,
                    selector: {
                      select: {
                        options: (partitions ?? []).map((entry) => ({
                          value: entry.partition.device,
                          label: mountPartitionLabel(entry),
                        })),
                        mode: "dropdown",
                      },
                    },
                  },
                  {
                    name: "read_only",
                    disabled: readOnlyForced,
                    selector: { boolean: {} },
                  },
                ] as const)
            : ([] as const)),
    ] as const;
  }
);

@customElement("dialog-mount-view")
class ViewMountDialog extends DirtyStateProviderMixin<
  Partial<SupervisorMountRequestParams>
>()(DialogMixin<MountViewDialogParams>(LitElement)) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _config!: ContextType<typeof configContext>;

  @state() private _data?: MountFormData;

  @state() private _waiting?: boolean;

  @state() private _error?: string;

  @state() private _validationError?: Record<string, string>;

  @state() private _validationWarning?: Record<string, string>;

  @state() private _existing?: boolean;

  @state() private _showCIFSVersion?: boolean;

  @state() private _partitions?: MountableDiskPartition[];

  @state() private _diskSupported = false;

  private _originalType?: SupervisorMountType;

  private _suggestedName?: string;

  @state() private _diskIdentity?: string;

  public connectedCallback(): void {
    super.connectedCallback();
    if (!this.params) {
      return;
    }
    const { mount } = this.params;
    this._data = mount;
    this._existing = mount !== undefined;
    this._originalType = mount?.type;
    if (mount?.type === "cifs" && mount.version && mount.version !== "auto") {
      this._showCIFSVersion = true;
    }
    if (mount?.type === SupervisorMountType.DISK) {
      this._diskIdentity = [mount.filesystem, mount.uuid]
        .filter(Boolean)
        .join(" • ");
    }
    this._initDirtyTracking(
      { type: "deep" },
      (this._data ?? {}) as Partial<SupervisorMountRequestParams>
    );
  }

  protected firstUpdated(): void {
    // Disks only matter when picking one for a new mount.
    if (this.params && !this._existing) {
      this._loadDisks();
    }
  }

  private async _loadDisks(): Promise<void> {
    try {
      const { disks } = await fetchHostDisks(this._api.callWS);
      // The dialog can be closed while waiting for the backend.
      if (!this.isConnected) {
        return;
      }
      this._partitions = mountableDiskPartitions(disks);
      this._diskSupported = true;
    } catch (_err: any) {
      if (!this.isConnected) {
        return;
      }
      // Older Supervisors lack the endpoint, and the relayed error carries no
      // status to tell that apart. Hide the option rather than block network
      // storage with an error.
      this._partitions = [];
      this._diskSupported = false;
    }
  }

  protected render() {
    if (!this.params) {
      return nothing;
    }
    const schema = mountSchema(
      this._i18n.localize,
      this._existing,
      this._data?.type,
      this._showCIFSVersion,
      this._diskSupported,
      this._partitions,
      this._diskIdentity,
      this._readOnlyForced,
      this._allowBackupUsage
    );
    return html`
      <ha-dialog
        open
        header-title=${
          this._existing
            ? this._i18n.localize(
                "ui.panel.config.storage.network_mounts.update_title"
              )
            : this._i18n.localize(
                "ui.panel.config.storage.network_mounts.add_title"
              )
        }
        .preventScrimClose=${this.isDirtyState}
      >
        <a
          slot="headerActionItems"
          class="header_button"
          href=${documentationUrl(
            this._config,
            "/common-tasks/os#network-storage"
          )}
          title=${this._i18n.localize(
            "ui.panel.config.storage.network_mounts.documentation"
          )}
          target="_blank"
          rel="noreferrer"
        >
          <ha-icon-button
            .path=${mdiHelpCircleOutline}
            .label=${this._i18n.localize(
              "ui.panel.config.storage.network_mounts.documentation"
            )}
          ></ha-icon-button>
        </a>
        ${
          this._error
            ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
            : nothing
        }
        ${
          this._showNoPartitions
            ? html`<ha-alert alert-type="info">
                ${this._i18n.localize(
                  "ui.panel.config.storage.network_mounts.no_disks"
                )}
              </ha-alert>`
            : nothing
        }
        <ha-form
          autofocus
          .data=${this._data}
          .schema=${schema}
          .error=${this._validationError}
          .warning=${this._validationWarning}
          .computeLabel=${this._computeLabelCallback}
          .computeHelper=${this._computeHelperCallback}
          .computeError=${this._computeErrorCallback}
          .computeWarning=${this._computeWarningCallback}
          @value-changed=${this._valueChanged}
        ></ha-form>

        <ha-dialog-footer slot="footer">
          ${
            this._existing
              ? html`<ha-button
                  @click=${this._deleteMount}
                  variant="danger"
                  slot="secondaryAction"
                  appearance="plain"
                >
                  ${this._i18n.localize("ui.common.delete")}
                </ha-button>`
              : nothing
          }
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this.closeDialog}
          >
            ${this._i18n.localize("ui.common.cancel")}
          </ha-button>
          <ha-progress-button
            slot="primaryAction"
            .progress=${!!this._waiting}
            .disabled=${
              !this.isDirtyState || !requiredFieldsFilled(schema, this._data)
            }
            @click=${this._connectMount}
          >
            ${
              this._existing
                ? this._i18n.localize(
                    "ui.panel.config.storage.network_mounts.update"
                  )
                : this._i18n.localize(
                    "ui.panel.config.storage.network_mounts.connect"
                  )
            }
          </ha-progress-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  // An empty partition list is only relevant while creating a mount.
  private get _showNoPartitions(): boolean {
    return (
      !this._existing &&
      this._data?.type === SupervisorMountType.DISK &&
      this._partitions?.length === 0
    );
  }

  private get _readOnlyForced(): boolean {
    if (this._existing || this._data?.type !== SupervisorMountType.DISK) {
      return false;
    }
    const { device } = this._data;
    return !!this._partitions?.find(
      (entry) => entry.partition.device === device
    )?.partition.read_only;
  }

  // Backup usage is impossible for a read-only mount.
  private get _allowBackupUsage(): boolean {
    return !(
      this._data?.type === SupervisorMountType.DISK && this._data.read_only
    );
  }

  private _computeLabelCallback = (
    // @ts-ignore
    schema: SchemaUnion<ReturnType<typeof mountSchema>>
  ): string =>
    this._i18n.localize(
      `ui.panel.config.storage.network_mounts.options.${schema.name}.title`
    );

  private _computeHelperCallback = (
    // @ts-ignore
    schema: SchemaUnion<ReturnType<typeof mountSchema>>
  ): string =>
    this._i18n.localize(
      `ui.panel.config.storage.network_mounts.options.${schema.name}.description`
    );

  private _computeErrorCallback = (error: string): string =>
    this._i18n.localize(
      // @ts-ignore
      `ui.panel.config.storage.network_mounts.errors.${error}`
    ) || error;

  private _computeWarningCallback = (warning: string): string =>
    this._i18n.localize(
      // @ts-ignore
      `ui.panel.config.storage.network_mounts.warnings.${warning}`
    ) || warning;

  private _valueChanged(ev: CustomEvent) {
    this._validationError = {};
    this._validationWarning = {};
    const previous = this._data;
    this._data = ev.detail.value;
    this._suggestName(previous);
    if (this._data?.name && !/^\w+$/.test(this._data.name)) {
      this._validationError.name = "invalid_name";
    }
    if (this._data?.type === "cifs" && !this._data.version) {
      this._data.version = "auto";
    }
    if (
      this._data?.type === "cifs" &&
      this._data.version &&
      ["1.0", "2.0"].includes(this._data.version)
    ) {
      this._validationWarning.version = "not_recomeded_cifs_version";
    }
    // Host reports this device as read-only.
    if (this._readOnlyForced) {
      this._data!.read_only = true;
    }
    // Read-only plus backup is invalid; drop usage so the user picks again.
    if (!this._allowBackupUsage && this._data?.usage === "backup") {
      delete (this._data as Partial<SupervisorMountRequestParams>).usage;
    }
    this._updateDirtyState(
      (this._data ?? {}) as Partial<SupervisorMountRequestParams>
    );
  }

  // Name a new disk mount after the partition's volume label, unless the user
  // typed a name of their own.
  private _suggestName(previous?: MountFormData) {
    const data = this._data;
    if (data?.name !== previous?.name) {
      this._suggestedName = undefined;
    }
    if (
      this._existing ||
      data?.type !== SupervisorMountType.DISK ||
      (data.device === previous?.device &&
        previous?.type === SupervisorMountType.DISK) ||
      (data.name && data.name !== this._suggestedName)
    ) {
      return;
    }
    const name = mountNameFromLabel(
      this._partitions?.find((entry) => entry.partition.device === data.device)
        ?.partition.label
    );
    if (name !== (data.name ?? "")) {
      data.name = name;
    }
    this._suggestedName = name;
  }

  private async _connectMount(ev) {
    const progressButton = ev.target as HaProgressButton;
    this._error = undefined;
    this._waiting = true;
    const mountData = { ...this._data! };
    if (mountData.type === "cifs" && mountData.version === "auto") {
      mountData.version = undefined;
    }
    // Network forms have no read-only control, so a disk's read-only value
    // must not reach a network mount. One that was already read-only keeps
    // it. Only the request drops it, so switching back to Local disk keeps it.
    if (
      mountData.type !== SupervisorMountType.DISK &&
      (!this._existing || this._originalType === SupervisorMountType.DISK)
    ) {
      delete mountData.read_only;
    }
    // Send the partition's uuid alongside its device path: Supervisor resolves
    // by uuid and rejects the request if the path now names a different disk.
    if (mountData.type === SupervisorMountType.DISK && !this._existing) {
      const partition = this._partitions?.find(
        (entry) => entry.partition.device === mountData.device
      )?.partition;
      if (partition) {
        mountData.uuid = partition.uuid;
      }
    }
    try {
      if (this._existing) {
        await updateSupervisorMount(
          this._api.callWS,
          mountData as Partial<SupervisorMountRequestParams>
        );
      } else {
        await createSupervisorMount(
          this._api.callWS,
          mountData as SupervisorMountRequestParams
        );
      }
    } catch (err: any) {
      if (!this.isConnected) {
        return;
      }
      this._error = extractApiErrorMessage(err, this._i18n.localize);
      this._waiting = false;
      progressButton.actionError();
      if (this._data!.type === "cifs" && !this._showCIFSVersion) {
        this._showCIFSVersion = true;
      }
      return;
    }
    this.params?.reloadMounts();
    if (!this.isConnected) {
      return;
    }
    this._markDirtyStateClean();
    this.closeDialog();
  }

  private async _deleteMount() {
    this._error = undefined;
    this._waiting = true;
    try {
      await removeSupervisorMount(this._api.callWS, this._data!.name);
    } catch (err: any) {
      if (!this.isConnected) {
        return;
      }
      this._error = extractApiErrorMessage(err, this._i18n.localize);
      this._waiting = false;
      return;
    }
    this.params?.reloadMounts();
    if (!this.isConnected) {
      return;
    }
    this.closeDialog();
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        ha-icon-button {
          color: var(--primary-text-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-mount-view": ViewMountDialog;
  }
}
