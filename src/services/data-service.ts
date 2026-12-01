/**
 * Unified Data Service - Single class handling locations, journeys, family, Bible versions
 * with caching, retries, and fallback chain (Sheets → GitHub → local → offline)
 */

// Offline fallback data from consolidated offline-data.json
import offlineData from '../offline-data.json' assert { type: 'json' };
import {
  fetchLocationsFromSheets,
  fetchJourneysFromSheets,
  fetchFamilyFromSheets,
  checkSheetsModified,
} from './google-sheets';
import {
  migrateLegacyFamilyPerson,
  migrateLegacyJourneyPoint,
  migrateLegacyLocation,
} from '../utils/validate-sheets';
import { GITHUB } from '../config';

// Export type-safe interfaces
export interface Location {
  id: number;
  name: string;
  name_also: string;
  exclusions: string;
  en: string;
  pos: [number, number]; // [lat, lng]
  history: string;
  verse?: { ref: string; text: string };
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

// Convenient accessors for offline data
export const fallbackLocations = (offlineData.locations || []).map(migrateLegacyLocation);
const locationsById = new Map(fallbackLocations.map((location) => [location.id, location]));
export const fallbackJourneys = (offlineData.journeys || []).map((journey) =>
  migrateLegacyJourneyPoint({
    ...journey,
    locations: (journey.locations || [])
      .map((location) => (typeof location === 'number' ? locationsById.get(location) : location))
      .filter((location) => location !== undefined),
  })
);
export const fallbackFamily = (offlineData.family || []).map(migrateLegacyFamilyPerson);

// Zod schemas for validation (re-exported from validate-sheets)
export { locationSchema, journeyPointSchema, familyPersonSchema } from '../utils/validate-sheets';

export class DataService {
  private cache: Map<string, any> = new Map();
  private retryCount = 0;
  private maxRetries = 3;

  private async fetchFromGitHub(sheetType: 'locations' | 'journeys' | 'family'): Promise<any[]> {
    const filenames = {
      locations: 'locations.json',
      journeys: 'journey-data.json',
      family: 'family.json',
    };
    const url = `${GITHUB.baseUrl}/src/json/${filenames[sheetType]}?t=${Date.now()}`;
    const response = await fetch(url, {
      headers: { 'Cache-Control': 'no-cache' },
    });

    if (!response.ok) {
      throw new Error(`GitHub fetch failed: ${response.status}`);
    }

    const data: unknown = await response.json();
    if (!Array.isArray(data)) {
      throw new Error(`GitHub returned invalid ${sheetType} data`);
    }

    return data;
  }

  async fetchLocations(): Promise<Location[]> {
    const cached = this.cache.get('locations');
    if (cached) return cached;

    // Try Google Sheets first with rate limiting and exponential backoff
    try {
      const sheetData = await fetchLocationsFromSheets();
      if (sheetData && sheetData.length > 0) {
        // Validate and migrate each row using Zod schemas
        const validated = sheetData.map((row) => migrateLegacyLocation(row));
        this.cache.set('locations', validated);
        return validated;
      }
      // Check if data was modified (304 Not Modified)
      const modified = await checkSheetsModified('locations');
      if (modified) {
        console.log('🔄 Google Sheets locations data has been updated');
      }
    } catch (e) {
      console.warn('Locations from Sheets failed', e);
    }

    // Try GitHub next
    try {
      const githubData = await this.fetchFromGitHub('locations');
      if (githubData && githubData.length > 0) {
        this.cache.set('locations', githubData as Location[]);
        return githubData as Location[];
      }
    } catch (e) {
      console.warn('Locations from GitHub failed', e);
    }

    // Fallback to offline data (consolidated offline-data.json)
    console.info('Using offline data for locations');
    return fallbackLocations as Location[];
  }

  async fetchJourneys(): Promise<JourneyPoint[]> {
    const cached = this.cache.get('journeys');
    if (cached) return cached;

    // Try Google Sheets first with rate limiting and exponential backoff
    try {
      const sheetData = await fetchJourneysFromSheets();
      if (sheetData && sheetData.length > 0) {
        // Validate and migrate each row using Zod schemas
        const validated = sheetData.map((row) => migrateLegacyJourneyPoint(row));
        this.cache.set('journeys', validated);
        return validated;
      }
      // Check if data was modified (304 Not Modified)
      const modified = await checkSheetsModified('journeys');
      if (modified) {
        console.log('🔄 Google Sheets journeys data has been updated');
      }
    } catch (e) {
      console.warn('Journeys from Sheets failed', e);
    }

    // Try GitHub next
    try {
      const githubData = await this.fetchFromGitHub('journeys');
      if (githubData && githubData.length > 0) {
        this.cache.set('journeys', githubData as JourneyPoint[]);
        return githubData as JourneyPoint[];
      }
    } catch (e) {
      console.warn('Journeys from GitHub failed', e);
    }

    // Fallback to offline data
    console.info('Using offline data for journeys');
    return fallbackJourneys as JourneyPoint[];
  }

  async fetchFamily(): Promise<FamilyPerson[]> {
    const cached = this.cache.get('family');
    if (cached) return cached;

    // Try Google Sheets first with rate limiting and exponential backoff
    try {
      const sheetData = await fetchFamilyFromSheets();
      if (sheetData && sheetData.length > 0) {
        // Validate and migrate each row using Zod schemas
        const validated = sheetData.map((row) => migrateLegacyFamilyPerson(row));
        this.cache.set('family', validated);
        return validated;
      }
      // Check if data was modified (304 Not Modified)
      const modified = await checkSheetsModified('family');
      if (modified) {
        console.log('🔄 Google Sheets family data has been updated');
      }
    } catch (e) {
      console.warn('Family from Sheets failed', e);
    }

    // Try GitHub next
    try {
      const githubData = await this.fetchFromGitHub('family');
      if (githubData && githubData.length > 0) {
        this.cache.set('family', githubData as FamilyPerson[]);
        return githubData as FamilyPerson[];
      }
    } catch (e) {
      console.warn('Family from GitHub failed', e);
    }

    // Fallback to offline data
    console.info('Using offline data for family');
    return fallbackFamily as FamilyPerson[];
  }
}
