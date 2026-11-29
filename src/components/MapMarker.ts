/**
 * MapMarker - Reusable map marker component for Leaflet
 */
export interface MapMarkerConfig {
  position: [number, number];
  radius: number;
  color: string;
  label: string;
}

export const defaultMapMarkerConfig: MapMarkerConfig = {
  position: [25, 25],
  radius: 5,
  color: '#ff7800',
  label: '',
};

export class MapMarker {
  private config: MapMarkerConfig;
  private icon: any;
  private hitArea: any;
  private map: any;

  constructor(map: any, config: MapMarkerConfig = defaultMapMarkerConfig) {
    this.map = map;
    this.config = config;
    this.init();
  }

  private init() {
    // Create main marker icon
    this.icon = L.circleMarker(this.config.position, {
      radius: this.config.radius,
      color: this.config.color,
      fillOpacity: 1
    });

    // Create hit area (larger transparent area for click detection)
    this.hitArea = L.circleMarker(this.config.position, {
      radius: this.config.radius + 10,
      stroke: false,
      fillColor: 'transparent',
      fillOpacity: 0
    });

    this.hitArea.on('click', (e) => {
      const event = new CustomEvent('marker-click', {
        detail: { position: this.config.position, label: this.config.label },
      });
      document.dispatchEvent(event);
    });

    this.icon.addTo(this.map);
    this.hitArea.addTo(this.map);
  }

  updatePosition(position: [number, number]) {
    this.config.position = position;
    if (this.icon) {
      this.icon.setLatLng(position);
    }
    if (this.hitArea) {
      this.hitArea.setLatLng(position);
    }
  }

  setLabel(label: string) {
    this.config.label = label;
    // Note: Leaflet circle markers don't natively support labels,
    // but this provides the interface for future implementation
  }
}

export { MapMarker, defaultMapMarkerConfig }
