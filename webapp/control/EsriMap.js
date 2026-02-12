sap.ui.define([
  "sap/ui/core/Control"
], function (Control) {
  "use strict";

  const DEFAULT_WMS_BASE_URL = "https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0";
  let arcgisPromise = null;

  const loadArcgis = function () {
    if (arcgisPromise) {
      return arcgisPromise;
    }

    arcgisPromise = new Promise(function (resolve, reject) {
      const existingScript = document.querySelector("script[data-arcgis]");
      if (existingScript) {
        if (window.require) {
          resolve();
          return;
        }
        existingScript.addEventListener("load", resolve, { once: true });
        existingScript.addEventListener("error", reject, { once: true });
        return;
      }

      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "https://js.arcgis.com/4.29/esri/themes/light/main.css";
      document.head.appendChild(link);

      const script = document.createElement("script");
      script.src = "https://js.arcgis.com/4.29/";
      script.async = true;
      script.setAttribute("data-arcgis", "true");
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });

    return arcgisPromise;
  };

  return Control.extend("wmsapp.control.EsriMap", {
    metadata: {
      properties: {
        layers: { type: "object[]", defaultValue: [] },
        wmsBaseUrl: { type: "string", defaultValue: DEFAULT_WMS_BASE_URL },
        width: { type: "sap.ui.core.CSSSize", defaultValue: "100%" },
        height: { type: "sap.ui.core.CSSSize", defaultValue: "100%" }
      },
      events: {
        mapClick: {
          parameters: {
            x: { type: "float" },
            y: { type: "float" },
            spatialReference: { type: "object" }
          }
        },
        wmsLayerLoaded: {}
      }
    },

    renderer: function (oRm, oControl) {
      oRm.openStart("div", oControl);
      oRm.class("mapContainer");
      oRm.style("width", oControl.getWidth());
      oRm.style("height", oControl.getHeight());
      oRm.openEnd();
      oRm.close("div");
    },

    onAfterRendering: function () {
      this._maybeInitializeMap();
    },

    exit: function () {
      if (this._mapClickHandle) {
        this._mapClickHandle.remove();
        this._mapClickHandle = null;
      }
      if (this._mapView) {
        this._mapView.destroy();
        this._mapView = null;
      }
      this._wmsLayer = null;
    },

    setLayers: function (aLayers) {
      this.setProperty("layers", aLayers, true);
      this._syncWmsSublayers();
      this._maybeInitializeMap();
      return this;
    },

    setCenter: function (oCenter) {
      if (!oCenter) {
        return this;
      }

      const oParsed = this._parseCenter(oCenter);
      if (this._mapView) {
        this._mapView.center = oParsed;
      } else {
        this._pendingCenter = oParsed;
      }

      return this;
    },

    setZoom: function (iZoom) {
      if (typeof iZoom !== "number") {
        return this;
      }

      if (this._mapView) {
        this._mapView.zoom = iZoom;
      } else {
        this._pendingZoom = iZoom;
      }

      return this;
    },

    _parseCenter: function (oCenter) {
      if (Array.isArray(oCenter) && oCenter.length >= 2) {
        return { x: oCenter[0], y: oCenter[1] };
      }

      if (oCenter && typeof oCenter === "object") {
        if (typeof oCenter.x === "number" && typeof oCenter.y === "number") {
          return oCenter;
        }

        if (typeof oCenter.longitude === "number" && typeof oCenter.latitude === "number") {
          return { longitude: oCenter.longitude, latitude: oCenter.latitude };
        }
      }

      return oCenter;
    },

    _maybeInitializeMap: function () {
      if (this._mapInitialized) {
        return;
      }

      const oContainer = this.getDomRef();
      const aLayers = this.getLayers() || [];
      if (!oContainer || aLayers.length === 0) {
        return;
      }

      loadArcgis().then(() => {
        if (!window.require) {
          return;
        }

        window.require([
          "esri/Map",
          "esri/views/MapView",
          "esri/layers/WMSLayer",
          "esri/Basemap",
          "esri/geometry/SpatialReference",
          "esri/widgets/BasemapGallery",
          "esri/widgets/Expand"
        ], (Map, MapView, WMSLayer, Basemap, SpatialReference, BasemapGallery, Expand) => {
          const oRdSpatialReference = new SpatialReference({ wkid: 28992 });
          const sNlBbox = "0,300000,300000,620000";
          const sWmsBaseUrl = this.getWmsBaseUrl();
          const buildThumbnailUrl = function (sLayerName) {
            return (
              sWmsBaseUrl +
              "?service=WMS&request=GetMap&version=1.3.0" +
              "&layers=" + encodeURIComponent(sLayerName) +
              "&styles=&crs=EPSG:28992" +
              "&bbox=" + sNlBbox +
              "&width=160&height=120" +
              "&format=image/png&transparent=true"
            );
          };

          const oWmsLayer = new WMSLayer({
            url: sWmsBaseUrl,
            title: "WMS Layers",
            sublayers: aLayers.map(function (oLayer) {
              return {
                name: oLayer.name,
                title: oLayer.title,
                visible: oLayer.selected
              };
            })
          });

          const aWmsBasemaps = aLayers.map(function (oLayer) {
            return new Basemap({
              title: oLayer.title,
              thumbnailUrl: buildThumbnailUrl(oLayer.name),
              spatialReference: oRdSpatialReference,
              baseLayers: [
                new WMSLayer({
                  url: sWmsBaseUrl,
                  sublayers: [
                    {
                      name: oLayer.name,
                      title: oLayer.title,
                      visible: true
                    }
                  ]
                })
              ]
            });
          });

          const oMap = new Map({
            basemap: aWmsBasemaps[0] || "streets-vector",
            layers: [oWmsLayer]
          });

          this._wmsLayer = oWmsLayer;
          this._mapView = new MapView({
            container: oContainer,
            map: oMap,
            spatialReference: oRdSpatialReference,
            extent: {
              xmin: 0,
              ymin: 300000,
              xmax: 300000,
              ymax: 620000,
              spatialReference: oRdSpatialReference
            }
          });

          const oBasemapGallery = new BasemapGallery({
            view: this._mapView,
            source: aWmsBasemaps
          });

          const oExpand = new Expand({
            view: this._mapView,
            content: oBasemapGallery,
            expandIcon: "basemap"
          });

          this._mapView.ui.add(oExpand, "top-right");

          this._mapClickHandle = this._mapView.on("click", (oEvent) => {
            const oPoint = oEvent.mapPoint;
            this.fireMapClick({
              x: oPoint ? oPoint.x : null,
              y: oPoint ? oPoint.y : null,
              spatialReference: oPoint ? oPoint.spatialReference : null
            });
          });

          oWmsLayer.when(() => {
            this.fireWmsLayerLoaded();
          });

          this._mapInitialized = true;
          this._applyPendingViewState();
        });
      });
    },

    _applyPendingViewState: function () {
      if (!this._mapView) {
        return;
      }

      if (this._pendingCenter) {
        this._mapView.center = this._pendingCenter;
        this._pendingCenter = null;
      }

      if (typeof this._pendingZoom === "number") {
        this._mapView.zoom = this._pendingZoom;
        this._pendingZoom = null;
      }
    },

    _syncWmsSublayers: function () {
      if (!this._wmsLayer || !this._wmsLayer.sublayers) {
        return;
      }

      const aLayers = this.getLayers() || [];
      this._wmsLayer.sublayers.forEach(function (oSubLayer) {
        const oLayerState = aLayers.find(function (oLayer) {
          return oLayer.name === oSubLayer.name;
        });
        if (oLayerState) {
          oSubLayer.visible = !!oLayerState.selected;
        }
      });
    }
  });
});
