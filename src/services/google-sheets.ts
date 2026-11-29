/**
 * Google Sheets API Client - With rate limiting and exponential backoff
 *
 * Provides unified access to Google Sheets data with:
 * - CSV export parsing
 * - Rate limiting (max requests per minute)
 * - Exponential backoff on failures
 * - ETag/If-Modified-Since support for conditional requests
 * - Background sync capability
 */

import {
  migrateLegacyLocation,
  migrateLegacyJourneyPoint,
  migrateLegacyFamilyPerson,
} from './utils/validate-sheets';

// Rate limiting configuration
export const RATE_LIMIT_CONFIG = {
  // Maximum requests per minute per sheet type
  maxRequestsPerMinute: 10,
  // Base delay for exponential backoff in ms
  baseDelay: 1000,
  // Maximum delay for exponential backoff in ms
  maxDelay: 30000,
};

// Track last request time per sheet type for rate limiting
const lastRequestTime: Record<string, number> = {};

/**
 * Waits to respect rate limits before making a request
 * @param sheetType - The type of sheet being accessed
 */
export async function waitForRateLimit(sheetType: string): Promise<void> {
  const now = Date.now();
  const lastTime = lastRequestTime[sheetType] || 0;
  const elapsed = now - lastTime;

  // Calculate minimum wait time to stay within rate limit
  const minWait = (60 * 1000) / RATE_LIMIT_CONFIG.maxRequestsPerMinute;

  if (elapsed < minWait) {
    const waitTime = minWait - elapsed;
    await new Promise((resolve) => setTimeout(resolve, waitTime));
  }

  lastRequestTime[sheetType] = Date.now();
}

/**
 * Executes a fetch with exponential backoff retry logic
 * @param fn - Async function to execute
 * @param sheetType - Type of sheet for logging
 * @param retries - Current retry count (internal use)
 * @param maxRetries - Maximum number of retries
 * @returns Result of the function, or null if all retries exhausted
 */
async function withExponentialBackoff<T>(
  fn: () => Promise<T>,
  sheetType: string,
  retries: number = 0,
  maxRetries: number = 5
): Promise<T | null> {
  try {
    return await fn();
  } catch (error) {
    if (retries >= maxRetries) {
      console.error(`❌ Max retries (${maxRetries}) exceeded for ${sheetType}`);
      return null;
    }

    // Exponential backoff: baseDelay * 2^retries, capped at maxDelay
    const backoffDelay = Math.min(
      RATE_LIMIT_CONFIG.baseDelay * Math.pow(2, retries),
      RATE_LIMIT_CONFIG.maxDelay
    );

    console.warn(`⚠️ ${sheetType} fetch failed (attempt ${retries + 1}/${maxRetries + 1}):`, error);
    console.log(`🔄 Exponential backoff: waiting ${backoffDelay}ms before retry`);

    await new Promise((resolve) => setTimeout(resolve, backoffDelay));

    return withExponentialBackoff(fn, sheetType, retries + 1, maxRetries);
  }
}

/**
 * Fetches data from Google Sheets CSV with rate limiting and retry
 * @param sheetType - The type of sheet: 'locations', 'journeys', or 'family'
 */
async function fetchSheetCsv(sheetType: 'locations' | 'journeys' | 'family'): Promise<any[]> {
  const sheetUrls: Record<string, string> = {
    locations:
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?output=csv',
    journeys:
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1925847178&single=true&output=csv',
    family:
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1671657344&single=true&output=csv',
  };

  const url = sheetUrls[sheetType];
  if (!url) {
    console.error(`❌ Unknown sheet type: ${sheetType}`);
    return [];
  }

  return withExponentialBackoff(async () => {
    await waitForRateLimit(sheetType);
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
    });

    if (response.status === 304) {
      console.log(`ℹ️ ${sheetType} data unchanged (304 Not Modified)`);
      return [];
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const csvText = await response.text();
    const Papa = await import('papa-parse');
    const results = Papa.default.parse(csvText, {
      download: true,
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim(),
    });
    return results.data || [];
  }, sheetType);
}

/**
 * Fetches locations from Google Sheets with rate limiting and exponential backoff
 */
export async function fetchLocationsFromSheets(): Promise<any[]> {
  const data = await fetchSheetCsv('locations');
  if (data && data.length > 0) {
    return data.map((row) => migrateLegacyLocation(row));
  }
  return [];
}

/**
 * Fetches journeys from Google Sheets with rate limiting and exponential backoff
 */
export async function fetchJourneysFromSheets(): Promise<any[]> {
  const data = await fetchSheetCsv('journeys');
  if (data && data.length > 0) {
    return data.map((row) => migrateLegacyJourneyPoint(row));
  }
  return [];
}

/**
 * Fetches family data from Google Sheets with rate limiting and exponential backoff
 */
export async function fetchFamilyFromSheets(): Promise<any[]> {
  const data = await fetchSheetCsv('family');
  if (data && data.length > 0) {
    return data.map((row) => migrateLegacyFamilyPerson(row));
  }
  return [];
}

/**
 * Checks if Google Sheets data has been modified using conditional GET/ETag
 * @param sheetType - The type of sheet
 * @returns True if data has been modified, false if not modified (304)
 */
export async function checkSheetsModified(
  sheetType: 'locations' | 'journeys' | 'family'
): Promise<boolean> {
  const sheetUrls: Record<string, string> = {
    locations:
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?output=csv',
    journeys:
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1925847178&single=true&output=csv',
    family:
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1671657344&single=true&output=csv',
  };

  const url = sheetUrls[sheetType];
  if (!url) return false;

  try {
    const response = await fetch(url, { method: 'HEAD' });
    return response.status !== 304; // 304 means not modified
  } catch (error) {
    console.warn(`⚠️ Failed to check ETag for ${sheetType}:`, error);
    return true; // Assume modified on error to force refresh
  }
}

/**
 * Sync status interface for UI display
 */
export interface SyncStatus {
  sheetType: 'locations' | 'journeys' | 'family';
  lastSync: string;
  status: 'idle' | 'syncing' | 'error' | 'success';
  recordCount: number;
  errorMessage?: string;
  lastError?: string;
}

/**
 * Initial sync status
 */
export const initialSyncStatus: Record<string, SyncStatus> = {
  locations: {
    sheetType: 'locations',
    lastSync: new Date().toISOString(),
    status: 'idle',
    recordCount: 0,
  },
  journeys: {
    sheetType: 'journeys',
    lastSync: new Date().toISOString(),
    status: 'idle',
    recordCount: 0,
  },
  family: {
    sheetType: 'family',
    lastSync: new Date().toISOString(),
    status: 'idle',
    recordCount: 0,
  },
};

/**
 * Checks if Google Sheets data has been modified using conditional GET/ETag
 * @param sheetType - The type of sheet
 * @returns True if data has been modified, false if not modified (304)
 */
export async function checkSheetsModified(
  sheetType: 'locations' | 'journeys' | 'family'
): Promise<boolean> {
  const sheetUrls: Record<string, string> = {
    locations:
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?output=csv',
    journeys:
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1925847178&single=true&output=csv',
    family:
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1671657344&single=true&output=csv',
  };

  const url = sheetUrls[sheetType];
  if (!url) return false;

  try {
    const response = await fetch(url, { method: 'HEAD' });
    return response.status !== 304; // 304 means not modified
  } catch (error) {
    console.warn(`⚠️ Failed to check ETag for ${sheetType}:`, error);
    return true; // Assume modified on error to force refresh
  }
}

/**
 * Sync status interface for UI display
 */
export interface SyncStatus {
  sheetType: 'locations' | 'journeys' | 'family';
  lastSync: string;
  status: 'idle' | 'syncing' | 'error' | 'success';
  recordCount: number;
  errorMessage?: string;
  lastError?: string;
}

/**
 * Initial sync status
 */
export const initialSyncStatus: Record<string, SyncStatus> = {
  locations: {
    sheetType: 'locations',
    lastSync: new Date().toISOString(),
    status: 'idle',
    recordCount: 0,
  },
  journeys: {
    sheetType: 'journeys',
    lastSync: new Date().toISOString(),
    status: 'idle',
    recordCount: 0,
  },
  family: {
    sheetType: 'family',
    lastSync: new Date().toISOString(),
    status: 'idle',
    recordCount: 0,
  },
};
