/// <reference types="leaflet.markercluster" />
import type {
  Circle,
  CircleMarker,
  Control,
  DivIcon,
  Map,
  Marker,
  MarkerCluster,
  MarkerClusterGroup,
  MarkerClusterGroupOptions,
  Polyline,
} from "leaflet";
import type { LeafletModuleType } from "../base-layer";
import { createRasterLayer, MAP_MAX_ZOOM, MAP_MIN_ZOOM } from "../base-layer";
import { DecoratedMarker } from "../decorated_marker";
import { isTouch } from "../../../util/is_touch";
import type {
  MapClusterOptions,
  MapCircleHandle,
  MapCircleOptions,
  MapControlPosition,
  MapEngine,
  MapEngineOptions,
  MapFitOptions,
  MapLatLng,
  MapMarkerHandle,
  MapMarkerOptions,
  MapPath,
  MapPathHandle,
  MapView,
} from "../map-engine";
import { nearestWorldCopy } from "../map-engine";
import { setMarkerAccessibility } from "../marker-accessibility";

/** A leaflet marker that knows the engine handle it was created for */
interface HandledMarker extends DecoratedMarker {
  engineHandle?: LeafletMarkerHandle;
}

interface LeafletMarkerHandle extends MapMarkerHandle {
  marker: HandledMarker;
  title?: string;
}

// v2 option the 1.x types don't know yet
interface ClusterGroupOptions extends MarkerClusterGroupOptions {
  clusterLabel?(cluster: MarkerCluster): string;
}

// Stands in for getAnimations on browsers without it (Chrome before 84),
// which markercluster calls whenever the map zooms
const noAnimations = (): Animation[] => [];

/** The Leaflet engine: raster viewing fallback without WebGL2, no editing */
export class LeafletMapEngine implements MapEngine {
  /** For the ha-map jsdom tests only */
  public leafletMap?: Map;

  public Leaflet?: LeafletModuleType;

  private _clusterable: HandledMarker[] = [];

  private _MarkerClusterGroup?: typeof MarkerClusterGroup;

  private _cluster?: MarkerClusterGroup;

  private _clusterOptions: MapClusterOptions | null = null;

  private _animateClusters = true;

  private _scaleControl?: Control.Scale;

  public async init(
    container: HTMLElement,
    options: MapEngineOptions
  ): Promise<void> {
    const root = container.parentNode;
    if (!root) {
      throw new Error("Cannot set up a Leaflet map on a detached element");
    }
    // eslint-disable-next-line
    const Leaflet = (await import("leaflet")).default as LeafletModuleType;
    Leaflet.Icon.Default.imagePath = "/static/images/leaflet/images/";
    // The package's own types are for Leaflet 2; on our Leaflet 1.9,
    // @types/leaflet.markercluster describes it
    this._MarkerClusterGroup = (await import("leaflet.markercluster"))
      .MarkerClusterGroup as unknown as typeof MarkerClusterGroup;
    // Without a native getAnimations, markercluster can't cancel the
    // animations a zoom interrupts, so clusters don't animate there
    this._animateClusters =
      "getAnimations" in Element.prototype &&
      Element.prototype.getAnimations !== noAnimations;
    Element.prototype.getAnimations ??= noAnimations;

    const map = Leaflet.map(container, {
      minZoom: MAP_MIN_ZOOM,
      maxZoom: MAP_MAX_ZOOM,
    });
    map.attributionControl.setPrefix("");
    const style = document.createElement("link");
    style.setAttribute("href", "/static/images/leaflet/leaflet.css");
    style.setAttribute("rel", "stylesheet");
    root.appendChild(style);
    map.setView(options.center, options.zoom);

    createRasterLayer(Leaflet, map, options.token);
    this.leafletMap = map;
    this.Leaflet = Leaflet;
    map.zoomControl?.setPosition(options.zoomControlPosition);

    const { events } = options;
    if (events.click) {
      map.on("click", (ev) => {
        events.click!([ev.latlng.lat, ev.latlng.lng]);
      });
    }
    if (events.zoomStart) {
      map.on("zoomstart", () => events.zoomStart!());
    }
    if (events.moveStart) {
      map.on("movestart", () => events.moveStart!());
    }
    // Leaflet draws a layer at its literal longitude only, so one across ±180°
    // from the center would be missing from the world copy in view
    map.on("moveend", () => this._wrapToView());
    // Leaflet draws its container as soon as the layer is on it, and fills the
    // tiles in over an opaque background from there
    events.drawn?.();
  }

  public destroy(): void {
    this.leafletMap?.remove();
    this.leafletMap = undefined;
    this.Leaflet = undefined;
    this._cluster = undefined;
    this._clusterable = [];
    this._scaleControl = undefined;
  }

  public invalidateSize(): void {
    this.leafletMap?.invalidateSize({ debounceMoveend: true });
  }

  public hasUsableSize(): boolean {
    if (!this.leafletMap) {
      return false;
    }
    const size = this.leafletMap.getSize();
    if (size.x > 0 && size.y > 0) {
      return true;
    }
    const container = this.leafletMap.getContainer();
    if (container.clientWidth > 0 && container.clientHeight > 0) {
      // The container was laid out since Leaflet last measured it
      this.leafletMap.invalidateSize(false);
      return true;
    }
    return false;
  }

  public setMapStyle(): void {
    // Raster has no styles; ha-map inverts it for dark mode
  }

  public setZoomControlPosition(position: MapControlPosition): void {
    this.leafletMap?.zoomControl?.setPosition(position);
  }

  public setScaleRuler(options: { metric: boolean } | null): void {
    if (this._scaleControl) {
      this.leafletMap?.removeControl(this._scaleControl);
      this._scaleControl = undefined;
    }
    if (!options || !this.leafletMap || !this.Leaflet) {
      return;
    }
    this._scaleControl = this.Leaflet.control.scale({
      position: "bottomleft",
      metric: options.metric,
      imperial: !options.metric,
    });
    this._scaleControl.addTo(this.leafletMap!);
  }

  public setView(center: MapLatLng, zoom?: number): void {
    this.leafletMap?.setView(center, zoom);
  }

  public getView(): MapView | undefined {
    if (!this.leafletMap) {
      return undefined;
    }
    const center = this.leafletMap.getCenter();
    return { center: [center.lat, center.lng], zoom: this._getZoom() };
  }

  public setZoom(zoom: number): void {
    this.leafletMap?.setZoom(zoom);
  }

  private _getZoom(): number {
    return this.leafletMap?.getZoom() ?? 0;
  }

  private _project(location: MapLatLng): { x: number; y: number } {
    const point = this.leafletMap!.project(location, this._getZoom());
    return { x: point.x, y: point.y };
  }

  public fitBounds(points: MapLatLng[], options?: MapFitOptions): void {
    if (!this.leafletMap || !this.Leaflet || !points.length) {
      return;
    }
    // Leaflet animates to literal longitudes, the long way round from a view
    // on another world copy, so animated fits land on the copy nearest the
    // view, as fits animate unless told not to. A first fit jumps, and stays
    // on the literal copy where history paths are drawn. A whole turn keeps
    // the intervals of zones and radii.
    const centerLng = this.Leaflet.latLngBounds(points).getCenter().lng;
    const shift =
      options?.animate !== false
        ? nearestWorldCopy(centerLng, this.leafletMap.getCenter().lng) -
          centerLng
        : 0;
    const bounds = this.Leaflet.latLngBounds(
      points.map(([lat, lng]): MapLatLng => [lat, lng + shift])
    ).pad(options?.pad ?? 0.5);
    const fit = options?.fly
      ? this.leafletMap.flyToBounds
      : this.leafletMap.fitBounds;
    fit.call(this.leafletMap, bounds, {
      maxZoom: options?.maxZoom,
      animate: options?.animate,
      paddingTopLeft: [options?.padding?.left ?? 0, options?.padding?.top ?? 0],
      paddingBottomRight: [
        options?.padding?.right ?? 0,
        options?.padding?.bottom ?? 0,
      ],
    });
  }

  public panTo(location: MapLatLng): void {
    this.leafletMap?.panTo(location);
  }

  public containsLocation(location: MapLatLng): boolean {
    // Checked on the world copy in view, where layers are drawn
    return (
      this.leafletMap?.getBounds().contains(this._nearView(location)) ?? false
    );
  }

  /** A location on the world copy nearest the view center */
  private _nearView([lat, lng]: MapLatLng): MapLatLng {
    return [lat, nearestWorldCopy(lng, this.leafletMap!.getCenter().lng)];
  }

  /** Moves the markers and circles to the world copy nearest the view center */
  private _wrapToView(): void {
    // A debounced moveend can still come after destroy
    const map = this.leafletMap;
    if (!map) {
      return;
    }
    const centerLng = map.getCenter().lng;
    const wrap = (layer: Marker | Circle) => {
      const { lat, lng } = layer.getLatLng();
      const wrappedLng = nearestWorldCopy(lng, centerLng);
      if (wrappedLng !== lng) {
        layer.setLatLng([lat, wrappedLng]);
      }
    };
    // Clustered markers and their decorations are off the map until shown
    const markers = new Set<HandledMarker>(this._clusterable);
    map.eachLayer((layer) => {
      if (layer instanceof DecoratedMarker) {
        markers.add(layer);
      } else if (layer instanceof this.Leaflet!.Circle) {
        wrap(layer);
      }
    });
    markers.forEach((marker) => {
      wrap(marker);
      if (marker.decorationLayer instanceof this.Leaflet!.Circle) {
        wrap(marker.decorationLayer);
      }
    });
  }

  public addMarker(
    element: HTMLElement,
    location: MapLatLng,
    options: MapMarkerOptions
  ): MapMarkerHandle {
    const drawn = this._nearView(location);
    const decoration = options.decoration
      ? this.Leaflet!.circle(drawn, {
          interactive: false,
          color: options.decoration.color,
          stroke: options.decoration.outline !== false,
          radius: options.decoration.radius,
        })
      : undefined;

    // Leaflet's keyboard support focuses its own wrapper, where the element's
    // activation handlers never hear a key; the element itself takes focus
    const interactive = options.interactive ?? true;
    const focusable = options.focusable ?? interactive;
    if (options.title && options.nativeTitle !== false) {
      element.title = options.title;
    }
    setMarkerAccessibility(element, options.title, focusable);
    const marker: HandledMarker = new DecoratedMarker(drawn, decoration, {
      zIndexOffset: options.raised ? 1000 : 0,
      icon: this.Leaflet!.divIcon({
        html: element,
        iconSize: options.size,
        iconAnchor: options.anchor,
        className: "",
      }),
      interactive,
      keyboard: false,
    });

    const handle: LeafletMarkerHandle = {
      marker,
      location,
      title: options.title,
      clusterData: options.clusterData,
      remove: () => {
        this._cluster?.removeLayer(marker);
        marker.remove();
        const index = this._clusterable.indexOf(marker);
        if (index !== -1) {
          this._clusterable.splice(index, 1);
        }
      },
    };
    marker.engineHandle = handle;

    if (options.cluster) {
      // Placed on the map by the next setClustering call
      this._clusterable.push(marker);
    } else {
      marker.addTo(this.leafletMap!);
    }
    return handle;
  }

  public addCircle(
    center: MapLatLng,
    options: MapCircleOptions
  ): MapCircleHandle {
    const circle = this.Leaflet!.circle(this._nearView(center), {
      interactive: false,
      color: options.color,
      stroke: options.outline !== false,
      radius: options.radius,
    }).addTo(this.leafletMap!);
    return {
      update: (newCenter, newOptions) => {
        circle
          .setLatLng(this._nearView(newCenter))
          .setRadius(newOptions.radius)
          .setStyle({
            color: newOptions.color,
            stroke: newOptions.outline !== false,
          });
      },
      remove: () => circle.remove(),
    };
  }

  public addPath(path: MapPath): MapPathHandle {
    let items = this._drawPath(path);
    return {
      update: (next) => {
        items.forEach((item) => item.remove());
        items = this._drawPath(next);
      },
      remove: () => items.forEach((item) => item.remove()),
    };
  }

  private _drawPath(path: MapPath): (Polyline | CircleMarker)[] {
    const items: (Polyline | CircleMarker)[] = [];
    for (const segment of path.segments) {
      items.push(
        this.Leaflet!.polyline(segment.points, {
          color: path.color,
          opacity: segment.opacity,
          interactive: false,
        })
      );
    }
    for (const pathMarker of path.markers) {
      items.push(
        this.Leaflet!.circleMarker(pathMarker.location, {
          radius: isTouch ? 8 : 3,
          color: path.color,
          opacity: pathMarker.opacity,
          fillOpacity: pathMarker.opacity,
          interactive: true,
        }).bindTooltip(pathMarker.tooltipHtml, { direction: "top" })
      );
    }
    items.forEach((item) => item.addTo(this.leafletMap!));
    return items;
  }

  public setClustering(options: MapClusterOptions | null): void {
    if (this._cluster) {
      this._cluster.remove();
      this._cluster = undefined;
    }
    this._clusterOptions = options;

    if (!this.leafletMap || !this.Leaflet || !this._MarkerClusterGroup) {
      return;
    }
    if (!options) {
      this._clusterable.forEach((marker) => marker.addTo(this.leafletMap!));
      return;
    }

    // markercluster groups by proximity only; groupKey is not supported here
    const clusterOptions: ClusterGroupOptions = {
      showCoverageOnHover: false,
      removeOutsideVisibleBounds: false,
      animate: this._animateClusters,
      maxClusterRadius: options.radius,
      // The members' names, as the MapLibre engine labels its clusters
      clusterLabel: (cluster) =>
        (cluster.getAllChildMarkers() as HandledMarker[])
          .map((marker) => marker.engineHandle?.title)
          .filter(Boolean)
          .join(", "),
      iconCreateFunction: (cluster) => {
        const build = () => {
          const members = (cluster.getAllChildMarkers() as HandledMarker[]).map(
            (marker) => marker.engineHandle!
          );
          const latLng = cluster.getLatLng();
          const icon = this._clusterOptions!.iconBuilder(members, [
            latLng.lat,
            latLng.lng,
          ]);
          // The element fills the divIcon wrapper, which gets the size
          icon.element.style.width = `${icon.size[0]}px`;
          icon.element.style.height = `${icon.size[1]}px`;
          // markercluster pins icons to the cluster, so a location override becomes an anchor shift
          let anchor = icon.anchor;
          if (icon.location) {
            const clusterPoint = this._project([latLng.lat, latLng.lng]);
            const targetPoint = this._project(icon.location);
            const base = anchor ?? [icon.size[0] / 2, icon.size[1] / 2];
            anchor = [
              base[0] - (targetPoint.x - clusterPoint.x),
              base[1] - (targetPoint.y - clusterPoint.y),
            ];
          }
          return this.Leaflet!.divIcon({
            html: icon.element,
            iconSize: icon.size,
            iconAnchor: anchor,
            className: "",
          });
        };
        // markercluster keeps a cluster's icon and re-adds it when zooming
        // back out; building on every createIcon keeps reused avatars in the
        // bubble that is shown
        return {
          options: {},
          createIcon: () => build().createIcon(),
          createShadow: () => null,
        } as unknown as DivIcon;
      },
    };

    this._cluster = new this._MarkerClusterGroup(clusterOptions);
    this._cluster.addLayers(this._clusterable);
    this.leafletMap!.addLayer(this._cluster!);
  }

  public refreshClusters(): void {
    this._cluster?.refreshClusters();
  }
}
