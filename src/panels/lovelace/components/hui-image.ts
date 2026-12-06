import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { live } from "lit/directives/live";
import { styleMap } from "lit/directives/style-map";
import { STATES_OFF } from "../../../common/const";
import type {
  HASSDomCurrentTargetEvent,
  HASSDomTargetEvent,
} from "../../../common/dom/fire_event";
import { computeDomain } from "../../../common/entity/compute_domain";
import parseAspectRatio from "../../../common/util/parse-aspect-ratio";
import "../../../components/camera/ha-camera-placeholder";
import "../../../components/ha-camera-stream";
import type { HaCameraStream } from "../../../components/ha-camera-stream";
import "../../../components/animation/ha-fade-in";
import "../../../components/skeleton/ha-skeleton";
import { fadeInArrival } from "../../../components/skeleton/skeleton-arrival";
import type { CameraEntity } from "../../../data/camera";
import { fetchThumbnailUrlWithCache } from "../../../data/camera";
import { UNAVAILABLE } from "../../../data/entity/entity";
import type { ImageEntity } from "../../../data/image";
import { computeImageUrl } from "../../../data/image";
import {
  isMediaSourceContentId,
  isStreamingMedia,
  resolveMediaSource,
} from "../../../data/media_source";
import type { HomeAssistant } from "../../../types";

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
  @property({ attribute: false }) public hass?: HomeAssistant;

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
    if (changedProps.has("hass")) {
      const oldHass = changedProps.get("hass") as HomeAssistant | undefined;

      if (this._shouldStartCameraUpdates(oldHass)) {
        this._startIntersectionObserver();
      } else if (
        this._cameraBecameAvailable(oldHass) &&
        this._imageVisible &&
        this.cameraView !== "live"
      ) {
        this._updateCameraImageSrc();
      } else if (!this.hass!.connected) {
        this._stopUpdateCameraInterval();
        this._stopIntersectionObserver();
        this._loadState = LoadState.Loading;
        this._cameraImageSrc = undefined;
        this._loadedImageSrc = undefined;
      }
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

    const firstHass = changedProps.has("hass") && !changedProps.get("hass");
    if (this.hass && (changedProps.has("image") || firstHass)) {
      if (this.image && isMediaSourceContentId(this.image)) {
        resolveMediaSource(this.hass, this.image).then((result) => {
          this._resolvedImageSrc = result.url;
        });
      } else {
        this._resolvedImageSrc = this.image;
      }
    }
    if (this.hass && (changedProps.has("darkModeImage") || firstHass)) {
      if (this.darkModeImage && isMediaSourceContentId(this.darkModeImage)) {
        resolveMediaSource(this.hass, this.darkModeImage).then((result) => {
          this._resolvedDarkModeImageSrc = result.url;
        });
      } else {
        this._resolvedDarkModeImageSrc = this.darkModeImage;
      }
    }
    if (changedProps.has("stateImage") || firstHass) {
      this._resolvedStateImages = {};
      Object.entries(this.stateImage || {}).forEach((entry) => {
        const key = entry[0] as string;
        const value = entry[1] as any;
        const image =
          (typeof value === "object" && value.media_content_id) ||
          (value as string | undefined);
        if (isMediaSourceContentId(image)) {
          resolveMediaSource(this.hass!, image).then((result) => {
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
    if (!this.hass) {
      return nothing;
    }
    const useRatio = Boolean(
      this._ratio && this._ratio.w > 0 && this._ratio.h > 0
    );
    const stateObj = this.entity ? this.hass.states[this.entity] : undefined;
    const entityState = stateObj ? stateObj.state : UNAVAILABLE;

    // Figure out image source to use
    let imageSrc: string | undefined;
    let cameraObj: CameraEntity | undefined;
    // Track if we are we using a fallback image, used for filter.
    let imageFallback = !this.stateImage;

    if (this.cameraImage) {
      if (this.cameraView === "live") {
        cameraObj = this.hass.states[this.cameraImage] as CameraEntity;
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
    } else if (this.darkModeImage && this.hass.themes.darkMode) {
      imageSrc = this._resolvedDarkModeImageSrc;
    } else if (stateObj && computeDomain(stateObj.entity_id) === "image") {
      imageSrc = computeImageUrl(stateObj as ImageEntity);
    } else {
      imageSrc = this._resolvedImageSrc;
    }

    if (imageSrc) {
      imageSrc = this.hass.hassUrl(imageSrc);
    }

    // Figure out filter to use
    let filter = this.filter || "";

    if (this.hass.themes.darkMode && this.darkModeFilter) {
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
            : this._lastImageHeight === undefined
              ? "56.25%"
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
          ratio: useRatio || this._lastImageHeight === undefined,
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
                    aria-label=${this.hass.localize("ui.common.loading")}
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

  protected _shouldStartCameraUpdates(oldHass?: HomeAssistant): boolean {
    return !!(
      (!oldHass || oldHass.connected !== this.hass!.connected) &&
      this.hass!.connected &&
      this.cameraView !== "live"
    );
  }

  private _cameraUnavailable(hass = this.hass): boolean {
    return Boolean(
      this.cameraImage && hass?.states[this.cameraImage]?.state === UNAVAILABLE
    );
  }

  private _cameraBecameAvailable(oldHass?: HomeAssistant): boolean {
    return Boolean(
      oldHass && this._cameraUnavailable(oldHass) && !this._cameraUnavailable()
    );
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
    if (!this.hass || !this.cameraImage || this._cameraUnavailable()) {
      return;
    }

    const cameraState = this.hass.states[this.cameraImage] as
      CameraEntity | undefined;

    if (!cameraState) {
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
      this.hass,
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

    .ratio img,
    .ratio div,
    .ratio ha-camera-placeholder {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
    }

    .ratio img {
      visibility: hidden;
    }

    ha-camera-placeholder {
      background-color: var(--ha-color-fill-neutral-normal-resting);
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
