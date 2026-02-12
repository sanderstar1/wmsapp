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
      this._layersPanelSize = "320px";
      this._loadLayers();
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
    }
  });
});
