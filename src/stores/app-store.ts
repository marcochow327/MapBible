/**
 * App State Store - Reactive state management for MapBible
 * Manages global state: current mode, map instance, search state, Bible state, UI visibility
 */

export interface AppState {
  currentMode: string;
  map: any;
  searchQuery: string;
  bibleVersion: string;
  uiVisibility: {
    sidebarOpen: boolean;
    timelineVisible: boolean;
    mapMarkerCount: number;
  };
}

const initAppState: AppState = {
  currentMode: "default",
  map: null,
  searchQuery: "",
  bibleVersion: "cuv",
  uiVisibility: {
    sidebarOpen: false,
    timelineVisible: false,
    mapMarkerCount: 0,
  },
};

export type { AppState };

export enum AppAction {
  SET_MODE = "set-mode",
  SET_SEARCH = "set-search",
  SET_BIBLE_VERSION = "set-bible-version",
  TOGGLE_SIDEBAR = "toggle-sidebar",
  SET_MARKER_COUNT = "set-marker-count",
};

export interface AppStateUpdate {
  type: AppAction;
  payload?: any;
}

class AppStore {
  private state: AppState = initAppState;
  private listeners: ((state: AppState) => void)[] = [];

  subscribe(listener: (state: AppState) => void) {
    this.listeners.push(listener);
  }

  get state() {
    return this.state;
  }

  setState(partial: Partial<AppState>) {
    this.state = { ...this.state, ...partial };
    this.listeners.forEach(listener => listener(this.state));
  }
}

export const appStore = new AppStore();

export type { AppState };
