sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/ui/model/json/JSONModel"
], function (Controller, JSONModel) {
  "use strict";

  const WMS_BASE_URL = "https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0";
  const WMS_CAPABILITIES_URL = `${WMS_BASE_URL}?request=GetCapabilities&service=wms`;

  return Controller.extend("wmsapp.controller.App", {
    onInit: function () {
      const oModel = new JSONModel({
        layers: [],
        error: ""
      });
      this.getView().setModel(oModel, "layers");
      this._layersModel = oModel;
      this._mapInitialized = false;
      this._layersPanelSize = "320px";
      this._arcgisReady = this._loadArcgis();
      this._loadLayers();
    },

    onAfterRendering: function () {
      this._maybeInitializeMap();
    },

    onLayerSelectionChange: function (oEvent) {
      const oList = oEvent.getSource();
      const aItems = oList.getItems();
      const oModel = this.getView().getModel("layers");

      aItems.forEach(function (oItem) {
        const oContext = oItem.getBindingContext("layers");
        if (oContext) {
          oModel.setProperty(oContext.getPath() + "/selected", oItem.getSelected());
        }
      });

      if (this._wmsLayer && this._wmsLayer.sublayers) {
        const aLayers = oModel.getProperty("/layers") || [];
        this._wmsLayer.sublayers.forEach(function (oSubLayer) {
          const oLayerState = aLayers.find(function (oLayer) {
            return oLayer.name === oSubLayer.name;
          });
          if (oLayerState) {
            oSubLayer.visible = !!oLayerState.selected;
          }
        });
      }
    },

    onShowLayersPress: function () {
      const oPanel = this.byId("layersPanel");
      if (!oPanel) {
        return;
      }

      const bVisible = oPanel.getVisible();
      const oLayoutData = oPanel.getLayoutData();

      if (bVisible) {
        if (oLayoutData && oLayoutData.setSize) {
          oLayoutData.setSize("0px");
        }
        oPanel.setVisible(false);
      } else {
        oPanel.setVisible(true);
        if (oLayoutData && oLayoutData.setSize) {
          oLayoutData.setSize(this._layersPanelSize);
        }
      }
    },

    _loadLayers: async function () {
      try {
        const oResponse = await fetch(WMS_CAPABILITIES_URL);
        const sText = await oResponse.text();
        const oParser = new DOMParser();
        const oXml = oParser.parseFromString(sText, "text/xml");
        const aLayers = this._extractLayers(oXml);

        this._layersModel.setProperty("/layers", aLayers);
        this._maybeInitializeMap();
      } catch (oError) {
        this._layersModel.setProperty("/error", "Failed to load WMS capabilities.");
      }
    },

    _extractLayers: function (oXml) {
      const aLayerNodes = Array.from(oXml.getElementsByTagName("Layer"));
      const oUnique = new Map();

      aLayerNodes.forEach(function (oLayer) {
        const oNameNode = oLayer.getElementsByTagName("Name")[0];
        const oTitleNode = oLayer.getElementsByTagName("Title")[0];

        if (oNameNode && oNameNode.textContent) {
          const sName = oNameNode.textContent.trim();
          if (!oUnique.has(sName)) {
            oUnique.set(sName, {
              name: sName,
              title: oTitleNode ? oTitleNode.textContent.trim() : sName,
              selected: false
            });
          }
        }
      });

      return Array.from(oUnique.values());
    },

    _maybeInitializeMap: function () {
      if (this._mapInitialized) {
        return;
      }

      const oContainer = this.byId("mapContainer").getDomRef();
      const aLayers = this._layersModel.getProperty("/layers") || [];

      if (!oContainer || aLayers.length === 0) {
        return;
      }

      this._arcgisReady.then(() => {
        if (!window.require) {
          this._layersModel.setProperty("/error", "ArcGIS API failed to load.");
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
          const buildThumbnailUrl = function (sLayerName) {
            return (
              WMS_BASE_URL +
              "?service=WMS&request=GetMap&version=1.3.0" +
              "&layers=" + encodeURIComponent(sLayerName) +
              "&styles=&crs=EPSG:28992" +
              "&bbox=" + sNlBbox +
              "&width=160&height=120" +
              "&format=image/png&transparent=true"
            );
          };
          const oWmsLayer = new WMSLayer({
            url: WMS_BASE_URL,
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
                  url: WMS_BASE_URL,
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

          this._mapInitialized = true;
        });
      });
    },

    _loadArcgis: function () {
      if (this._arcgisPromise) {
        return this._arcgisPromise;
      }

      this._arcgisPromise = new Promise((resolve, reject) => {
        const oExistingScript = document.querySelector("script[data-arcgis]");
        if (oExistingScript) {
          oExistingScript.addEventListener("load", resolve);
          oExistingScript.addEventListener("error", reject);
          return;
        }

        const oLink = document.createElement("link");
        oLink.rel = "stylesheet";
        oLink.href = "https://js.arcgis.com/4.29/esri/themes/light/main.css";
        document.head.appendChild(oLink);

        const oScript = document.createElement("script");
        oScript.src = "https://js.arcgis.com/4.29/";
        oScript.async = true;
        oScript.setAttribute("data-arcgis", "true");
        oScript.onload = resolve;
        oScript.onerror = reject;
        document.head.appendChild(oScript);
      });

      return this._arcgisPromise;
    }
  });
});
