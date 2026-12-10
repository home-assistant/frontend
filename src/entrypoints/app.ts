import "@webcomponents/scoped-custom-element-registry/scoped-custom-element-registry.min";
import "../resources/scoped-registry-ready";
import "../layouts/home-assistant";

// Custom cards and plugins can reach the helpers on any page, not only once a
// dashboard has loaded.
Object.assign(window, {
  loadCardHelpers: () => import("../panels/lovelace/custom-card-helpers"),
});

import("../resources/append-ha-style");
