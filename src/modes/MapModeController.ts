/**
 * MapModeController - Handles the Full Map Mode logic
 * Extracted from main.js to enable modularization and testability
 */
export interface MapModeConfig {
  showSearch: boolean;
  showTimeline: boolean;
  showMap: boolean;
  bodyClass: string;
}

export const defaultMapConfig: MapModeConfig = {
  showSearch: true,
  showTimeline: false,
  showMap: true,
  bodyClass: '',
};

export interface MapState {
  map: any;
  markerCluster: any;
  allMarkers: any[];
  bibleLocations: any[];
}

export class MapModeController {
  private config: MapModeConfig;
  private mapState: MapState;

  constructor(config: MapModeConfig = defaultMapConfig) {
    this.config = config;
    this.mapState = {
      map: null,
      markerCluster: null,
      allMarkers: [],
      bibleLocations: [],
    };
  }

  // Initialize map state
  initMap(map: any, markerCluster: any, bibleLocations: any[]) {
    this.mapState.map = map;
    this.mapState.markerCluster = markerCluster;
    this.mapState.bibleLocations = bibleLocations;
  }

  // Get mode configuration
  getConfig(): MapModeConfig {
    return this.config;
  }

  // Update map state
  updateMarkers(markers: any[]) {
    this.mapState.allMarkers = markers;
  }

  // Show/hide map container
  setMapVisibility(visible: boolean) {
    if (this.mapState.map) {
      this.mapState.map.style.display = visible ? 'block' : 'none';
      this.mapState.map.style.opacity = visible ? '1' : '0';
      this.mapState.map.style.visibility = visible ? 'visible' : 'hidden';
      this.mapState.map.style.pointerEvents = visible ? 'auto' : 'none';
    }
  }

  // Update timeline visibility
  setTimelineVisibility(visible: boolean) {
    const timeline = document.getElementById('historyTimeline');
    if (timeline) {
      timeline.style.display = visible ? 'block' : 'none';
    }
  }

  // Update search container visibility
  setSearchVisibility(visible: boolean) {
    const search = document.getElementById('searchContainer');
    if (search) {
      search.style.display = visible ? 'block' : 'none';
    }
  }

  // Update body class
  setBodyClass(className: string) {
    document.body.className = document.body.className.replace(/\b\S+-active\b/g, '');
    if (this.config.bodyClass) {
      document.body.classList.add(this.config.bodyClass);
    }
  }

  // Reset map state (shared logic)
  resetMapState() {
    // Reset timeline animation
    const indicator = document.getElementById('timelineIndicator');
    const progress = document.getElementById('timelineProgress');
    [indicator, progress].forEach(el => {
      if (el) {
        el.style.transition = "none";
        el.style.left = "0%";
        if (el.id === 'timelineProgress') el.style.width = "0%";
      }
    });

    // Reset geo timer
    if (window.geoTimer) {
      clearInterval(window.geoTimer);
      window.geoTimer = null;
    }

    // Reset all geo layers
    if (window.geoLayerGroup) window.geoLayerGroup.clearLayers();
    if (window.forcesLayerGroup) window.forcesLayerGroup.clearLayers();

    // Reset journey
    if (typeof window.clearJourney === 'function') window.clearJourney();

    // Reset family mode
    if (typeof window.closeFamilyMode === 'function') window.closeFamilyMode();
  }
}

export { MapModeConfig, MapState }
