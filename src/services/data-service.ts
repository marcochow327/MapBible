/**
 * Unified Data Service - Single class handling locations, journeys, family, Bible versions
 * with caching, retries, and fallback chain (Sheets → GitHub → local → offline)
 */

export interface Location {
  id: number;
  name: string;
  name_also: string;
  exclusions: string;
  en: string;
  pos: [number, number]; // [lat, lng]
  history: string;
  verse_confirm: string;
  verse: { ref: string; text: string };
}

export interface JourneyPoint {
  id: number;
  name: string;
  description: string;
  locations: Location[];
}

export interface FamilyPerson {
  id: number;
  name: string;
  relationship: string;
  image: string;
}

export class DataService {
  private cache: Map<string, any> = new Map();
  private retryCount = 0;
  private maxRetries = 3;

  async fetchLocations(): Promise<Location[]> {
    const cached = this.cache.get("locations");
    if (cached) return cached;
    try {
      const sheetData = await this.fetchFromSheets("locations");
      if (sheetData && sheetData.length > 0) {
        this.cache.set("locations", sheetData);
        return sheetData;
      }
    } catch (e) {
      console.warn("Locations from Sheets failed");
    }
    try {
      const githubData = await this.fetchFromGitHub("locations");
      if (githubData && githubData.length > 0) {
        this.cache.set("locations", githubData);
        return githubData;
      }
    } catch (e) {
      console.warn("Locations from GitHub failed");
    }
    return [];
  }

  async fetchJourneys(): Promise<JourneyPoint[]> {
    const cached = this.cache.get("journeys");
    if (cached) return cached;
    try {
      const sheetData = await this.fetchFromSheets("journeys");
      if (sheetData && sheetData.length > 0) {
        this.cache.set("journeys", sheetData);
        return sheetData;
      }
    } catch (e) {
      console.warn("Journeys from Sheets failed");
    }
    try {
      const githubData = await this.fetchFromGitHub("journeys");
      if (githubData && githubData.length > 0) {
        this.cache.set("journeys", githubData);
        return githubData;
      }
    } catch (e) {
      console.warn("Journeys from GitHub failed");
    }
    return [];
  }

  async fetchFamily(): Promise<FamilyPerson[]> {
    const cached = this.cache.get("family");
    if (cached) return cached;
    try {
      const sheetData = await this.fetchFromSheets("family");
      if (sheetData && sheetData.length > 0) {
        this.cache.set("family", sheetData);
        return sheetData;
      }
    } catch (e) {
      console.warn("Family from Sheets failed");
    }
    try {
      const githubData = await this.fetchFromGitHub("family");
      if (githubData && githubData.length > 0) {
        this.cache.set("family", githubData);
        return githubData;
      }
    } catch (e) {
      console.warn("Family from GitHub failed");
    }
    return [];
  }

  private async fetchFromSheets(sheetType: "locations" | "journeys" | "family"): Promise<any[]> {
    throw new Error("Sheets fetch not fully implemented");
  }

  private async fetchFromGitHub(sheetType: "locations" | "journeys" | "family"): Promise<any[]> {
    const filename = sheetType === "locations" ? "locations.json" :
                     sheetType === "journeys" ? "journey-data.json" : "family.json";
    const url = "https://raw.githubusercontent.com/marcochow327/MapBible/main/src/json/" + filename + "?t=" + Date.now();
    const response = await fetch(url, {
      headers: { "Cache-Control": "no-cache" },
    });
    if (response.status !== 200) throw new Error("GitHub fetch failed: " + response.status);
    return response.json();
  }
}

export const dataService = new DataService();
/**
 * Unified Data Service - Single class handling locations, journeys, family, Bible versions
 * with caching, retries, and fallback chain (Sheets → GitHub → local → offline)
 */

export interface Location {
  id: number;
  name: string;
  name_also: string;
  exclusions: string;
  en: string;
  pos: [number, number]; // [lat, lng]
  history: string;
  verse_confirm: string;
  verse: { ref: string; text: string };
}

export interface JourneyPoint {
  id: number;
  name: string;
  description: string;
  locations: Location[];
}

export interface FamilyPerson {
  id: number;
  name: string;
  relationship: string;
  image: string;
}

export class DataService {
  private cache: Map<string, any> = new Map();
  private retryCount = 0;
  private maxRetries = 3;

  async fetchLocations(): Promise<Location[]> {
    const cached = this.cache.get("locations");
    if (cached) return cached;
    try {
      const sheetData = await this.fetchFromSheets("locations");
      if (sheetData && sheetData.length > 0) {
        this.cache.set("locations", sheetData);
        return sheetData;
      }
    } catch (e) {
      console.warn("Locations from Sheets failed");
    }
    try {
      const githubData = await this.fetchFromGitHub("locations");
      if (githubData && githubData.length > 0) {
        this.cache.set("locations", githubData);
        return githubData;
      }
    } catch (e) {
      console.warn("Locations from GitHub failed");
    }
    return [];
  }

  async fetchJourneys(): Promise<JourneyPoint[]> {
    const cached = this.cache.get("journeys");
    if (cached) return cached;
    try {
      const sheetData = await this.fetchFromSheets("journeys");
      if (sheetData && sheetData.length > 0) {
        this.cache.set("journeys", sheetData);
        return sheetData;
      }
    } catch (e) {
      console.warn("Journeys from Sheets failed");
    }
    try {
      const githubData = await this.fetchFromGitHub("journeys");
      if (githubData && githubData.length > 0) {
        this.cache.set("journeys", githubData);
        return githubData;
      }
    } catch (e) {
      console.warn("Journeys from GitHub failed");
    }
    return [];
  }

  async fetchFamily(): Promise<FamilyPerson[]> {
    const cached = this.cache.get("family");
    if (cached) return cached;
    try {
      const sheetData = await this.fetchFromSheets("family");
      if (sheetData && sheetData.length > 0) {
        this.cache.set("family", sheetData);
        return sheetData;
      }
    } catch (e) {
      console.warn("Family from Sheets failed");
    }
    try {
      const githubData = await this.fetchFromGitHub("family");
      if (githubData && githubData.length > 0) {
        this.cache.set("family", githubData);
        return githubData;
      }
    } catch (e) {
      console.warn("Family from GitHub failed");
    }
    return [];
  }

  private async fetchFromSheets(sheetType: "locations" | "journeys" | "family"): Promise<any[]> {
    throw new Error("Sheets fetch not fully implemented");
  }

  private async fetchFromGitHub(sheetType: "locations" | "journeys" | "family"): Promise<any[]> {
    const filename = sheetType === "locations" ? "locations.json" :
                     sheetType === "journeys" ? "journey-data.json" : "family.json";
    const url = "https://raw.githubusercontent.com/marcochow327/MapBible/main/src/json/" + filename + "?t=" + Date.now();
    const response = await fetch(url, {
      headers: { "Cache-Control": "no-cache" },
    });
    if (response.status !== 200) throw new Error("GitHub fetch failed: " + response.status);
    return response.json();
  }
}

export const dataService = new DataService();
/**
 * Unified Data Service - Single class handling locations, journeys, family, Bible versions
 * with caching, retries, and fallback chain (Sheets → GitHub → local → offline)
 */

export interface Location {
  id: number;
  name: string;
  name_also: string;
  exclusions: string;
  en: string;
  pos: [number, number]; // [lat, lng]
  history: string;
  verse_confirm: string;
  verse: { ref: string; text: string };
}

export interface JourneyPoint {
  id: number;
  name: string;
  description: string;
  locations: Location[];
}

export interface FamilyPerson {
  id: number;
  name: string;
  relationship: string;
  image: string;
}

export class DataService {
  private cache: Map<string, any> = new Map();
  private retryCount = 0;
  private maxRetries = 3;

  async fetchLocations(): Promise<Location[]> {
    const cached = this.cache.get("locations");
    if (cached) return cached;
    try {
      const sheetData = await this.fetchFromSheets("locations");
      if (sheetData && sheetData.length > 0) {
        this.cache.set("locations", sheetData);
        return sheetData;
      }
    } catch (e) {
      console.warn("Locations from Sheets failed");
    }
    try {
      const githubData = await this.fetchFromGitHub("locations");
      if (githubData && githubData.length > 0) {
        this.cache.set("locations", githubData);
        return githubData;
      }
    } catch (e) {
      console.warn("Locations from GitHub failed");
    }
    return [];
  }

  async fetchJourneys(): Promise<JourneyPoint[]> {
    const cached = this.cache.get("journeys");
    if (cached) return cached;
    try {
      const sheetData = await this.fetchFromSheets("journeys");
      if (sheetData && sheetData.length > 0) {
        this.cache.set("journeys", sheetData);
        return sheetData;
      }
    } catch (e) {
      console.warn("Journeys from Sheets failed");
    }
    try {
      const githubData = await this.fetchFromGitHub("journeys");
      if (githubData && githubData.length > 0) {
        this.cache.set("journeys", githubData);
        return githubData;
      }
    } catch (e) {
      console.warn("Journeys from GitHub failed");
    }
    return [];
  }

  async fetchFamily(): Promise<FamilyPerson[]> {
    const cached = this.cache.get("family");
    if (cached) return cached;
    try {
      const sheetData = await this.fetchFromSheets("family");
      if (sheetData && sheetData.length > 0) {
        this.cache.set("family", sheetData);
        return sheetData;
      }
    } catch (e) {
      console.warn("Family from Sheets failed");
    }
    try {
      const githubData = await this.fetchFromGitHub("family");
      if (githubData && githubData.length > 0) {
        this.cache.set("family", githubData);
        return githubData;
      }
    } catch (e) {
      console.warn("Family from GitHub failed");
    }
    return [];
  }

  private async fetchFromSheets(sheetType: "locations" | "journeys" | "family"): Promise<any[]> {
    throw new Error("Sheets fetch not fully implemented");
  }

  private async fetchFromGitHub(sheetType: "locations" | "journeys" | "family"): Promise<any[]> {
    const filename = sheetType === "locations" ? "locations.json" :
                     sheetType === "journeys" ? "journey-data.json" : "family.json";
    const url = "https://raw.githubusercontent.com/marcochow327/MapBible/main/src/json/" + filename + "?t=" + Date.now();
    const response = await fetch(url, {
      headers: { "Cache-Control": "no-cache" },
    });
    if (response.status !== 200) throw new Error("GitHub fetch failed: " + response.status);
    return response.json();
  }
}

export const dataService = new DataService();
/**
 * Unified Data Service - Single class handling locations, journeys, family, Bible versions
 * with caching, retries, and fallback chain (Sheets → GitHub → local → offline)
 */

import { GOOGLE_SHEETS, GITHUB } from './config.ts';
import { escapeHTML } from './utils.js';

// Type-safe data models
export interface Location {
  id: number;
  name: string;
  name_also: string;
  exclusions: string;
  en: string;
  pos: [number, number]; // [lat, lng]
  history: string;
  verse_confirm: string;
  verse: { ref: string; text: string };
}

export interface JourneyPoint {
  id: number;
  name: string;
  description: string;
  locations: Location[];
}

export interface FamilyPerson {
  id: number;
  name: string;
  relationship: string;
  image: string;
}

export class DataService {
  private cache: Map<string, any> = new Map();
  private retryCount = 0;
  private maxRetries = 3;

  async fetchLocations(): Promise<Location[]> {
    const cached = this.cache.get("locations");
    if (cached) return cached;
    try {
      const sheetData = await this.fetchFromSheets("locations");
      if (sheetData && sheetData.length > 0) {
        this.cache.set("locations", sheetData);
        return sheetData;
      }
    } catch (e) {
      console.warn("Locations from Sheets failed");
    }
    try {
      const githubData = await this.fetchFromGitHub("locations");
      if (githubData && githubData.length > 0) {
        this.cache.set("locations", githubData);
        return githubData;
      }
    } catch (e) {
      console.warn("Locations from GitHub failed");
    }
    return [];
  }

  async fetchJourneys(): Promise<JourneyPoint[]> {
    const cached = this.cache.get("journeys");
    if (cached) return cached;
    try {
      const sheetData = await this.fetchFromSheets("journeys");
      if (sheetData && sheetData.length > 0) {
        this.cache.set("journeys", sheetData);
        return sheetData;
      }
    } catch (e) {
      console.warn("Journeys from Sheets failed");
    }
    try {
      const githubData = await this.fetchFromGitHub("journeys");
      if (githubData && githubData.length > 0) {
        this.cache.set("journeys", githubData);
        return githubData;
      }
    } catch (e) {
      console.warn("Journeys from GitHub failed");
    }
    return [];
  }

  async fetchFamily(): Promise<FamilyPerson[]> {
    const cached = this.cache.get("family");
    if (cached) return cached;
    try {
      const sheetData = await this.fetchFromSheets("family");
      if (sheetData && sheetData.length > 0) {
        this.cache.set("family", sheetData);
        return sheetData;
      }
    } catch (e) {
      console.warn("Family from Sheets failed");
    }
    try {
      const githubData = await this.fetchFromGitHub("family");
      if (githubData && githubData.length > 0) {
        this.cache.set("family", githubData);
        return githubData;
      }
    } catch (e) {
      console.warn("Family from GitHub failed");
    }
    return [];
  }

  private async fetchFromSheets(sheetType: "locations" | "journeys" | "family"): Promise<any[]> {
    throw new Error("Sheets fetch not fully implemented");
  }

  private async fetchFromGitHub(sheetType: "locations" | "journeys" | "family"): Promise<any[]> {
    const filename = sheetType === "locations" ? "locations.json" :
                     sheetType === "journeys" ? "journey-data.json" : "family.json";
    const url = "https://raw.githubusercontent.com/marcochow327/MapBible/main/src/json/" + filename + "?t=" + Date.now();
    const response = await fetch(url, {
      headers: { "Cache-Control": "no-cache" },
    });
    if (!response.ok) throw new Error("GitHub fetch failed: " + response.status);
    return response.json();
  }
}

export const dataService = new DataService();

export class DataService {
  private cache: Map<string, any> = new Map();
  private retryCount = 0;
  private maxRetries = 3;

  async fetchLocations(): Promise<Location[]> {
    // Try cache first
    const cached = this.cache.get('locations');
    if (cached) return cached;

    // Try Google Sheets
    try {
      const sheetData = await this.fetchFromSheets('locations');
      if (sheetData && sheetData.length > 0) {
        this.cache.set('locations', sheetData);
        return sheetData;
      }
    } catch (e) {
      console.warn('Locations from Sheets failed');
    }

    // Try GitHub
    try {
      const githubData = await this.fetchFromGitHub('locations');
      if (githubData && githubData.length > 0) {
        this.cache.set('locations', githubData);
        return githubData;
      }
    } catch (e) {
      console.warn('Locations from GitHub failed');
    }

    // Return empty as placeholder - offline data would be loaded here
    return [];
  }

  async fetchJourneys(): Promise<JourneyPoint[]> {
    const cached = this.cache.get('journeys');
    if (cached) return cached;

    try {
      const sheetData = await this.fetchFromSheets('journeys');
      if (sheetData && sheetData.length > 0) {
        this.cache.set('journeys', sheetData);
        return sheetData;
      }
    } catch (e) {
      console.warn('Journeys from Sheets failed');
    }

    try {
      const githubData = await this.fetchFromGitHub('journeys');
      if (githubData && githubData.length > 0) {
        this.cache.set('journeys', githubData);
        return githubData;
      }
    } catch (e) {
      console.warn('Journeys from GitHub failed');
    }

    return [];
  }

  async fetchFamily(): Promise<FamilyPerson[]> {
    const cached = this.cache.get('family');
    if (cached) return cached;

    try {
      const sheetData = await this.fetchFromSheets('family');
      if (sheetData && sheetData.length > 0) {
        this.cache.set('family', sheetData);
        return sheetData;
      }
    } catch (e) {
      console.warn('Family from Sheets failed');
    }

    try {
      const githubData = await this.fetchFromGitHub('family');
      if (githubData && githubData.length > 0) {
        this.cache.set('family', githubData);
        return githubData;
      }
    } catch (e) {
      console.warn('Family from GitHub failed');
    }

    return [];
  }

  private async fetchFromSheets(sheetType: 'locations' | 'journeys' | 'family'): Promise<any[]> {
    // Will be implemented with actual Google Sheets API access
    throw new Error('Sheets fetch not fully implemented');
  }

  private async fetchFromGitHub(sheetType: 'locations' | 'journeys' | 'family'): Promise<any[]> {
    const filename = sheetType === 'locations' ? 'locations.json' :
                     sheetType === 'journeys' ? 'journey-data.json' : 'family.json';
    const url = `${GITHUB.baseUrl}/src/json/${filename}?t=${Date.now()}`;

    const response = await fetch(url, {
      headers: {
        'Cache-Control': 'no-cache',
      },
    });

    if (!response.ok) {
      throw new Error(`GitHub fetch failed: ${response.status}`);
    }

    return response.json();
  }
}

export const dataService = new DataService();