/**
 * JourneyModeController - Handles the Journey Mode logic
 * Extracted from main.js to enable modularization and testability
 */
export interface JourneyModeConfig {
  showSearch: boolean;
  showTimeline: boolean;
  showMap: boolean;
  bodyClass: string;
}

export const defaultJourneyConfig: JourneyModeConfig = {
  showSearch: false,
  showTimeline: true,
  showMap: true,
  bodyClass: 'journey-active',
};

export interface JourneyState {
  map: any;
  journeyLayers: any[];
  journeyId: number;
  currentStep: number;
}

export class JourneyModeController {
  private config: JourneyModeConfig;
  private journeyState: JourneyState;

  constructor(config: JourneyModeConfig = defaultJourneyConfig) {
    this.config = config;
    this.journeyState = {
      map: null,
      journeyLayers: [],
      journeyId: 0,
      currentStep: 0,
    };
  }

  // Initialize journey state
  initJourney(map: any, journeyId: number, journeyLayers: any[]) {
    this.journeyState.map = map;
    this.journeyState.journeyId = journeyId;
    this.journeyState.journeyLayers = journeyLayers;
  }

  // Get mode configuration
  getConfig(): JourneyModeConfig {
    return this.config;
  }

  // Update journey step
  setStep(step: number) {
    this.journeyState.currentStep = step;
  }

  // Add a journey layer
  addLayer(layer: any) {
    this.journeyState.journeyLayers.push(layer);
  }

  // Remove all layers
  clearLayers() {
    this.journeyState.journeyLayers = [];
  }

  // Get current journey ID
  getJourneyId(): number {
    return this.journeyState.journeyId;
  }

  // Get current step
  getStep(): number {
    return this.journeyState.currentStep;
  }
}

export { JourneyModeConfig, JourneyState }
