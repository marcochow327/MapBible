/**
 * Event Bus - Typed event system to replace direct function calls (window.highlightFamilyNode, etc.)
 * Provides a centralized event system for inter-component communication
 */

export enum EventType {
  MODE_SWITCH = 'mode-switch',
  SEARCH_START = 'search-start',
  SEARCH_RESULT = 'search-result',
  SEARCH_CLEAR = 'search-clear',
  DATA_LOAD_START = 'data-load-start',
  DATA_LOAD_SUCCESS = 'data-load-success',
  DATA_LOAD_ERROR = 'data-load-error',
  VERSE_SELECT = 'verse-select',
  BIBLE_VERSION_CHANGE = 'bible-version-change',
  FAMILY_NODE_SELECT = 'family-node-select',
  FAMILY_SYNC_STATUS = 'family-sync-status',
  MAP_CENTER_CHANGE = 'map-center-change',
  MAP_ZOOM_CHANGE = 'map-zoom-change',
  MARKER_CLICK = 'marker-click',
  JOURNEY_STEP_CHANGE = 'journey-step-change',
  JOURNEY_PLAYBACK_CONTROL = 'journey-playback-control',
  SIDEBAR_TOGGLE = 'sidebar-toggle',
  TOAST_SHOW = 'toast-show',
  TOAST_HIDE = 'toast-hide',
  EXPORT_START = 'export-start',
  EXPORT_COMPLETE = 'export-complete',
}

// Event type to handler map
type EventHandlerMap = {
  [key: string]: ((...args: any[]) => void)[];
}

// Event bus class
export class EventBus {
  private handlers: EventHandlerMap = {};

  // Subscribe to an event type
  on(eventType: EventType | string, handler: (...args: any[]) => void) {
    if (!this.handlers[eventType]) {
      this.handlers[eventType] = [];
    }
    this.handlers[eventType].push(handler);
  }

  // Unsubscribe from an event type
  off(eventType: EventType | string, handler: (...args: any[]) => void) {
    if (!this.handlers[eventType]) return;
    this.handlers[eventType] = this.handlers[eventType].filter(h => h !== handler);
  }

  // Dispatch an event to all subscribers
  emit(eventType: EventType | string, ...args: any[]) {
    if (!this.handlers[eventType]) return;
    this.handlers[eventType].forEach(handler => handler(...args));
  }

  // Check if there are subscribers for an event type
  has(eventType: EventType | string): boolean {
    return !!this.handlers[eventType] && this.handlers[eventType].length > 0;
  }
}

// Singleton event bus instance
export const eventBus = new EventBus();

// Export all event types for convenience
export const enum Events {
  ModeSwitch = 'mode-switch',
  SearchStart = 'search-start',
  SearchResult = 'search-result',
  SearchClear = 'search-clear',
  DataLoadStart = 'data-load-start',
  DataLoadSuccess = 'data-load-success',
  DataLoadError = 'data-load-error',
  VerseSelect = 'verse-select',
  BibleVersionChange = 'bible-version-change',
  FamilyNodeSelect = 'family-node-select',
  FamilySyncStatus = 'family-sync-status',
  MapCenterChange = 'map-center-change',
  MapZoomChange = 'map-zoom-change',
  MarkerClick = 'marker-click',
  JourneyStepChange = 'journey-step-change',
  JourneyPlaybackControl = 'journey-playback-control',
  SidebarToggle = 'sidebar-toggle',
  ToastShow = 'toast-show',
  ToastHide = 'toast-hide',
  ExportStart = 'export-start',
  ExportComplete = 'export-complete',
}

// Export types for use in components
export type { EventType, EventHandlerMap, EventBus };
