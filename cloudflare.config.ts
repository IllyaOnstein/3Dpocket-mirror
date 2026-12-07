import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    "name": "3dpocket-mirror",
    "compatibilityDate": "2026-12-06",
    "observability": {
      "enabled": true,
      "traces": {
        "enabled": true
      }
    },
    "assets": {
      "notFoundHandling": "single-page-application"
    }
  }
});
