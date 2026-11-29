/**
 * GeoModeController - Handles the Sphere of Influence Mode logic
 * Extracted from main.js to enable modularization and testability
 */
export interface GeoModeConfig {
  showSearch: boolean;
  showTimeline: boolean;
  showMap: boolean;
  bodyClass: string;
}

export const defaultGeoConfig: GeoModeConfig = {
  showSearch: false,
  showTimeline: true,
  showMap: true,
  bodyClass: 'geo-active',
};

export interface GeoState {
  map: any;
  geoLayerGroup: any;
  forcesLayerGroup: any;
  geoTimer: any;
}

export class GeoModeController {
  private config: GeoModeConfig;
  private geoState: GeoState;

  constructor(config: GeoModeConfig = defaultGeoConfig) {
    this.config = config;
    this.geoState = {
      map: null,
      geoLayerGroup: null,
      forcesLayerGroup: null,
      geoTimer: null,
    };
  }

  // Initialize geo state
  initGeo(map: any, geoLayerGroup: any, forcesLayerGroup: any) {
    this.geoState.map = map;
    this.geoState.geoLayerGroup = geoLayerGroup;
    this.geoState.forcesLayerGroup = forcesLayerGroup;
  }

  // Get mode configuration
  getConfig(): GeoModeConfig {
    return this.config;
  }

  // Start geo timer
  startGeoTimer(duration: number) {
    if (this.geoState.geoTimer) {
      clearInterval(this.geoState.geoTimer);
    }
    this.geoState.geoTimer = setInterval(() => {
      // Timer logic would be implemented here
    }, duration);
  }

  // Clear geo timer
  clearGeoTimer() {
    if (this.geoState.geoTimer) {
      clearInterval(this.geoState.geoTimer);
      this.geoState.geoTimer = null;
    }
  }

  // Add geo layer
  addGeoLayer(layer: any) {
    if (this.geoState.geoLayerGroup) {
      this.geoState.geoLayerGroup.addLayer(layer);
    }
  }

  // Remove all geo layers
  clearAllLayers() {
    if (this.geoState.geoLayerGroup) this.geoState.geoLayerGroup.clearLayers();
    if (window.forcesLayerGroup) window.forcesLayerGroup.clearLayers();
  }

  // Get configuration
  getConfig(): GeoModeConfig {
    return this.config;
  }
}

export { GeoModeConfig, GeoState }
