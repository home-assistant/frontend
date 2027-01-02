import { mdiImageOffOutline } from "@mdi/js";
import type { HassEntityState } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { live } from "lit/directives/live";
import { styleMap } from "lit/directives/style-map";
import { STATES_OFF } from "../../../common/const";
import { consume } from "../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import type {
  HASSDomCurrentTargetEvent,
  HASSDomTargetEvent,
} from "../../../common/dom/fire_event";
import { computeDomain } from "../../../common/entity/compute_domain";
import type { LocalizeFunc } from "../../../common/translations/localize";
import parseAspectRatio from "../../../common/util/parse-aspect-ratio";
import "../../../components/camera/ha-camera-placeholder";
import "../../../components/ha-camera-stream";
import type { HaCameraStream } from "../../../components/ha-camera-stream";
import "../../../components/ha-svg-icon";
import "../../../components/animation/ha-fade-in";
import "../../../components/skeleton/ha-skeleton";
import { fadeInArrival } from "../../../components/skeleton/skeleton-arrival";
import type { CameraEntity } from "../../../data/camera";
import { fetchThumbnailUrlWithCache } from "../../../data/camera";
import {
  apiContext,
  connectionContext,
  uiContext,
} from "../../../data/context";
import { UNAVAILABLE } from "../../../data/entity/entity";
import type { ImageEntity } from "../../../data/image";
import { computeImageUrl } from "../../../data/image";
import {
  isMediaSourceContentId,
  isStreamingMedia,
  resolveMediaSource,
} from "../../../data/media_source";
import type { HomeAssistantApi, HomeAssistantConnection } from "../../../types";

const UPDATE_INTERVAL = 10000;
const DEFAULT_FILTER = "grayscale(100%)";

const MAX_IMAGE_WIDTH = 640;
const ASPECT_RATIO_DEFAULT = 9 / 16;

const enum LoadState {
  Loading = 1,
  Loaded = 2,
  Error = 3,
}

export type StateSpecificConfig = Record<string, string>;

@customElement("hui-image")
export class HuiImage extends LitElement {
  @property() public entity?: string;

  @property() public image?: string;

  @property({ attribute: false }) public stateImage?: StateSpecificConfig;

  @property({ attribute: false }) public cameraImage?: string;

  @property({ attribute: false }) public cameraView?: "live" | "auto";

  @property({ attribute: false }) public aspectRatio?: string;

  @property() public filter?: string;

  @property({ attribute: false }) public stateFilter?: StateSpecificConfig;

  @property({ attribute: false }) public darkModeImage?: string;

  @property({ attribute: false }) public darkModeFilter?: string;

  @property({ attribute: "fit-mode", type: String }) public fitMode?:
    "cover" | "contain" | "fill";

  @state()
  @consumeEntityState({ entityIdPath: ["entity"] })
  private _stateObj?: HassEntityState | null;

  @state()
  @consumeEntityState({ entityIdPath: ["cameraImage"] })
  private _cameraObj?: CameraEntity | null;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  private _connection?: HomeAssistantConnection;

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: ({ themes }) => themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state()
  @consume({ context: apiContext, subscribe: true })
  private _api?: HomeAssistantApi;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state() private _imageVisible? = false;

  @state() private _loadState?: LoadState;

  @query("#image") private _img?: HTMLImageElement;

  @query(".container") private _container?: HTMLDivElement;

  private _reconnectImg = false;

  @state() private _cameraImageSrc?: string;

  @state() private _loadedImageSrc?: string;

  @state() private _resolvedImageSrc?: string;

  @state() private _resolvedDarkModeImageSrc?: string;

  @state() private _resolvedStateImages: Record<string, string> = {};

  @state() private _lastImageHeight?: number;

  private _intersectionObserver?: IntersectionObserver;

  private _cameraUpdater?: number;

  private _ratio: {
    w: number;
    h: number;
  } | null = null;

  public connectedCallback(): void {
    super.connectedCallback();
    if (this._reconnectImg) {
      this.requestUpdate();
    }
    if (this._loadState === undefined) {
      this._loadState = LoadState.Loading;
    }
    if (this.cameraImage && this.cameraView !== "live") {
      this._startIntersectionObserver();
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stopUpdateCameraInterval();
    this._stopIntersectionObserver();
    this._imageVisible = undefined;
    // A detached <img> keeps an MJPEG stream open, which can tie up the
    // connection. Drop the source and set it again when reconnected.
    if (isStreamingMedia(this._img?.getAttribute("src") || "")) {
      this._reconnectImg = true;
      this._img?.removeAttribute("src");
    }
  }

  protected handleIntersectionCallback(entries: IntersectionObserverEntry[]) {
    this._imageVisible = entries[0].isIntersecting;
  }

  public willUpdate(changedProps: PropertyValues): void {
    if (this.isConnected) {
      this._reconnectImg = false;
    }
    if (changedProps.has("_connection")) {
      const oldConnection = changedProps.get("_connection") as
        HomeAssistantConnection | undefined;
      if (this._shouldStartCameraUpdates(oldConnection?.connected)) {
        this._startIntersectionObserver();
      } else if (!this._connection?.connected) {
        this._stopUpdateCameraInterval();
        this._stopIntersectionObserver();
        // The observer reports the visibility again on reconnect; the image
        // only refreshes when that is a change.
        this._imageVisible = undefined;
        this._loadState = LoadState.Loading;
        this._cameraImageSrc = undefined;
        this._loadedImageSrc = undefined;
      }
    }
    if (
      changedProps.has("_cameraObj") &&
      (changedProps.get("_cameraObj") as CameraEntity | null | undefined)
        ?.state === UNAVAILABLE &&
      !this._cameraUnavailable() &&
      this._imageVisible &&
      this.cameraView !== "live"
    ) {
      this._updateCameraImageSrc();
    }
    if (changedProps.has("_imageVisible")) {
      if (this._imageVisible) {
        if (this._shouldStartCameraUpdates()) {
          this._startUpdateCameraInterval();
        }
      } else {
        this._stopUpdateCameraInterval();
      }
    }
    if (changedProps.has("aspectRatio")) {
      this._ratio = this.aspectRatio
        ? parseAspectRatio(this.aspectRatio)
        : null;
    }
    if (this._loadState === LoadState.Loading && !this.cameraImage) {
      this._loadState = LoadState.Loaded;
    }

    const firstApi = changedProps.has("_api") && !changedProps.get("_api");
    if (this._api && (changedProps.has("image") || firstApi)) {
      if (this.image && isMediaSourceContentId(this.image)) {
        resolveMediaSource(this._api.callWS, this.image).then((result) => {
          this._resolvedImageSrc = result.url;
        });
      } else {
        this._resolvedImageSrc = this.image;
      }
    }
    if (this._api && (changedProps.has("darkModeImage") || firstApi)) {
      if (this.darkModeImage && isMediaSourceContentId(this.darkModeImage)) {
        resolveMediaSource(this._api.callWS, this.darkModeImage).then(
          (result) => {
            this._resolvedDarkModeImageSrc = result.url;
          }
        );
      } else {
        this._resolvedDarkModeImageSrc = this.darkModeImage;
      }
    }
    if (this._api && (changedProps.has("stateImage") || firstApi)) {
      this._resolvedStateImages = {};
      Object.entries(this.stateImage || {}).forEach((entry) => {
        const key = entry[0] as string;
        const value = entry[1] as any;
        const image =
          (typeof value === "object" && value.media_content_id) ||
          (value as string | undefined);
        if (isMediaSourceContentId(image)) {
          resolveMediaSource(this._api!.callWS, image).then((result) => {
            this._resolvedStateImages = {
              ...this._resolvedStateImages,
              [key]: result.url,
            };
          });
        } else {
          this._resolvedStateImages![key] = image;
        }
      });
    }
  }

  protected render() {
    const useRatio = Boolean(
      this._ratio && this._ratio.w > 0 && this._ratio.h > 0
    );
    const stateObj = this._stateObj;
    const entityState = stateObj ? stateObj.state : UNAVAILABLE;

    // Figure out image source to use
    let imageSrc: string | undefined;
    let cameraObj: CameraEntity | undefined;
    let imageUnavailable = false;
    // Track if we are we using a fallback image, used for filter.
    let imageFallback = !this.stateImage;

    if (this.cameraImage) {
      if (this.cameraView === "live") {
        cameraObj = this._cameraObj ?? undefined;
      } else {
        imageSrc = this._cameraImageSrc;
      }
    } else if (this.stateImage) {
      const stateImage = this._resolvedStateImages[entityState];

      if (stateImage) {
        imageSrc = stateImage;
      } else {
        imageSrc = this._resolvedImageSrc;
        imageFallback = true;
      }
    } else if (this.darkModeImage && this._darkMode) {
      imageSrc = this._resolvedDarkModeImageSrc;
    } else if (stateObj && computeDomain(stateObj.entity_id) === "image") {
      imageSrc = computeImageUrl(stateObj as ImageEntity);
      imageUnavailable = imageSrc === undefined;
    } else {
      imageSrc = this._resolvedImageSrc;
      imageUnavailable = !this.image;
    }

    if (imageSrc) {
      imageSrc = this._connection?.hassUrl(imageSrc);
    }

    // Figure out filter to use
    let filter = this.filter || "";

    if (this._darkMode && this.darkModeFilter) {
      filter += this.darkModeFilter;
    }

    if (this.stateFilter && this.stateFilter[entityState]) {
      filter += this.stateFilter[entityState];
    }

    if (!filter && this.entity) {
      const isOff = !stateObj || STATES_OFF.includes(entityState);
      filter = isOff && imageFallback ? DEFAULT_FILTER : "";
    }

    // Snapshots load only once the card is on screen; skip the skeleton until then.
    const showSkeleton = !this.cameraImage || this._imageVisible;

    const cameraUnavailable = this._cameraUnavailable();
    const placeholderHeight = !useRatio
      ? this._lastImageHeight
        ? `${this._lastImageHeight}px`
        : "100%"
      : undefined;

    return html`
      <div
        style=${styleMap({
          paddingBottom: useRatio
            ? `${((100 * this._ratio!.h) / this._ratio!.w).toFixed(2)}%`
            : undefined,
          backgroundImage:
            useRatio && this._loadedImageSrc
              ? `url("${this._loadedImageSrc}")`
              : undefined,
          filter:
            this._loadState === LoadState.Loaded || this.cameraView === "live"
              ? filter
              : undefined,
        })}
        class="container ${classMap({
          ratio: useRatio,
          unsized: !useRatio && this._lastImageHeight === undefined,
          contain: this.fitMode === "contain",
          fill: this.fitMode === "fill",
        })}"
      >
        ${
          cameraUnavailable
            ? nothing
            : this.cameraImage && this.cameraView === "live"
              ? html`
                  <ha-camera-stream
                    muted
                    .stateObj=${cameraObj}
                    .fitMode=${this.fitMode}
                    .aspectRatio=${
                      this._ratio ? this._ratio.w / this._ratio.h : undefined
                    }
                    @load=${this._onVideoLoad}
                  ></ha-camera-stream>
                `
              : imageSrc === undefined
                ? nothing
                : html`
                    <img
                      id="image"
                      src=${this._reconnectImg ? nothing : live(imageSrc)}
                      alt=${this.entity || ""}
                      @error=${this._onImageError}
                      @load=${this._onImageLoad}
                      style=${styleMap({
                        display:
                          useRatio || this._loadState === LoadState.Loaded
                            ? "block"
                            : "none",
                      })}
                    />
                  `
        }
        ${
          this.cameraImage &&
          (cameraUnavailable || this._loadState === LoadState.Error)
            ? html`<ha-camera-placeholder
                style=${styleMap({ height: placeholderHeight })}
              ></ha-camera-placeholder>`
            : imageUnavailable
              ? html`<div
                  class="unavailable"
                  role="img"
                  aria-label=${this._localize("state.default.unavailable")}
                  style=${styleMap({ height: placeholderHeight })}
                >
                  <ha-svg-icon .path=${mdiImageOffOutline}></ha-svg-icon>
                </div>`
              : this._loadState === LoadState.Error
                ? html`<div
                    id="brokenImage"
                    style=${styleMap({ height: placeholderHeight })}
                  ></div>`
                : this.cameraView !== "live" &&
                    (imageSrc === undefined ||
                      this._loadState === LoadState.Loading)
                  ? html`<div
                      class="loading"
                      role="progressbar"
                      aria-label=${this._localize("ui.common.loading")}
                      style=${styleMap({ height: placeholderHeight })}
                    >
                      ${
                        showSkeleton
                          ? html`<ha-fade-in .duration=${300} easing="ease-in">
                              <ha-skeleton></ha-skeleton>
                            </ha-fade-in>`
                          : nothing
                      }
                    </div>`
                  : ""
        }
      </div>
    `;
  }

  protected _shouldStartCameraUpdates(oldConnected?: boolean): boolean {
    return Boolean(
      oldConnected !== this._connection?.connected &&
      this._connection?.connected &&
      this.cameraView !== "live"
    );
  }

  private _cameraUnavailable(): boolean {
    return this._cameraObj?.state === UNAVAILABLE;
  }

  private _startIntersectionObserver(): void {
    if (!this._intersectionObserver) {
      this._intersectionObserver = new IntersectionObserver(
        this.handleIntersectionCallback.bind(this)
      );
    }
    this._intersectionObserver.observe(this);
  }

  private _stopIntersectionObserver(): void {
    if (this._intersectionObserver) {
      this._intersectionObserver.disconnect();
    }
  }

  private _startUpdateCameraInterval(): void {
    this._stopUpdateCameraInterval();
    this._updateCameraImageSrc();
    if (this.cameraImage && this.isConnected) {
      this._cameraUpdater = window.setInterval(
        () => this._updateCameraImageSrcAtInterval(),
        UPDATE_INTERVAL
      );
    }
  }

  private _stopUpdateCameraInterval(): void {
    if (this._cameraUpdater) {
      clearInterval(this._cameraUpdater);
      this._cameraUpdater = undefined;
    }
  }

  private _onImageError(): void {
    this._loadState = LoadState.Error;
  }

  private async _onImageLoad(
    ev: HASSDomTargetEvent<HTMLImageElement>
  ): Promise<void> {
    const arriving = this._loadState === LoadState.Loading;
    this._loadState = LoadState.Loaded;
    const imgEl = ev.target;
    if (this._ratio && this._ratio.w > 0 && this._ratio.h > 0) {
      this._loadedImageSrc = imgEl.src;
    }
    await this.updateComplete;
    this._lastImageHeight = imgEl.offsetHeight;

    // The picture takes the skeleton's place, so it fades in
    if (arriving && this._container) {
      fadeInArrival(this._container);
    }
  }

  private async _onVideoLoad(
    ev: HASSDomCurrentTargetEvent<HaCameraStream>
  ): Promise<void> {
    this._loadState = LoadState.Loaded;
    const videoEl = ev.currentTarget;
    await this.updateComplete;
    this._lastImageHeight = videoEl.offsetHeight;
  }

  private async _updateCameraImageSrcAtInterval(): Promise<void> {
    // If we hit the interval and it was still loading
    // it means we timed out so we should show the error.
    if (this._loadState === LoadState.Loading) {
      this._onImageError();
    }
    return this._updateCameraImageSrc();
  }

  private async _updateCameraImageSrc(): Promise<void> {
    // Its picture can't load, a placeholder shows instead
    if (
      !this._api ||
      !this._connection ||
      !this.cameraImage ||
      this._cameraUnavailable()
    ) {
      return;
    }

    if (!this._cameraObj) {
      this._onImageError();
      return;
    }

    const element_width = this.clientWidth || MAX_IMAGE_WIDTH;
    let width = Math.ceil(element_width * devicePixelRatio);
    let height: number;
    // If the image has not rendered yet we have no height
    if (!this._lastImageHeight) {
      if (this._ratio && this._ratio.w > 0 && this._ratio.h > 0) {
        height = Math.ceil(width * (this._ratio.h / this._ratio.w));
      } else {
        // If we don't have a ratio and we don't have a height
        // we ask for 200% of what we need because the aspect
        // ratio might result in a smaller image
        width *= 2;
        height = Math.ceil(width * ASPECT_RATIO_DEFAULT);
      }
    } else {
      height = Math.ceil(this._lastImageHeight * devicePixelRatio);
    }
    this._cameraImageSrc = await fetchThumbnailUrlWithCache(
      this._api.callWS,
      this._connection.hassUrl,
      this.cameraImage,
      width,
      height
    );
    if (this._cameraImageSrc === undefined) {
      this._onImageError();
    }
  }

  static styles = css`
    :host {
      display: block;
    }

    .container {
      transition: filter 0.2s linear;
      height: 100%;
    }

    img {
      display: block;
      height: 100%;
      width: 100%;
      object-fit: cover;
    }

    ha-camera-stream {
      display: block;
      height: 100%;
      width: 100%;
    }

    ha-skeleton {
      --ha-skeleton-border-radius: 0;
    }

    .ratio {
      position: relative;
      width: 100%;
      height: 0;
      background-position: center;
      background-size: cover;
    }
    .ratio.fill {
      background-size: 100% 100%;
    }
    .ratio.contain {
      background-size: contain;
      background-repeat: no-repeat;
    }
    .fill img {
      object-fit: fill;
    }
    .contain img {
      object-fit: contain;
    }

    .unsized {
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 9;
    }

    .ratio img,
    .ratio div,
    .ratio ha-camera-placeholder,
    .unsized img,
    .unsized div,
    .unsized ha-camera-placeholder {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
    }

    .ratio img,
    .unsized img {
      visibility: hidden;
    }

    ha-camera-placeholder,
    .unavailable {
      background-color: var(--ha-color-fill-neutral-normal-resting);
    }

    .unavailable {
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--secondary-text-color);
      --mdc-icon-size: 40px;
    }

    #brokenImage {
      background: grey url("/static/images/image-broken.svg") center/36px
        no-repeat;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-image": HuiImage;
  }
}
