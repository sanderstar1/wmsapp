sap.ui.define([
  "sap/ui/core/ComponentContainer"
], function (ComponentContainer) {
  "use strict";

  const oBootMessage = document.getElementById("bootMessage");
  if (oBootMessage) {
    oBootMessage.style.display = "none";
  }

  new ComponentContainer({
    name: "wmsapp",
    settings: {
      id: "wmsapp"
    },
    async: true,
    height: "100%"
  }).placeAt("content");
});
