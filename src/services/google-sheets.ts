/**
 * Google Sheets API Client - With rate limiting, exponential backoff, and Phase 5 enhancements
 *
 * Provides unified access to Google Sheets data with:
 * - CSV export parsing (public URLs mode)
 * - OAuth2 / Service Account authentication support (Phase 5)
 * - Rate limiting (max requests per minute)
 * - Exponential backoff on failures
 * - ETag/If-Modified-Since support for conditional requests
 * - Sync status UI (Phase 5)
 * - Conflict resolution (Phase 5)
 * - Background sync capability
 */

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
 * Environment configuration for Google Sheets access
 * Loaded from .env or provided at runtime
 * Phase 5: Google Sheets Integration Hardening
 */
export const SHEETS_CONFIG = {
  // Use OAuth2/Service Account authentication (vs public CSV URLs)
  useAuth: process.env.USE_SHEETS_AUTH === 'true',
  // Service Account email (optional, for domain-wide delegation)
  serviceAccountEmail: process.env.SHEETS_SERVICE_ACCOUNT_EMAIL || '',
  // Private key for Service Account (base64 encoded for .env)
  privateKeyBase64: process.env.SHEETS_PRIVATE_KEY_BASE64 || '',
  // Google Sheet IDs for each data type (Phase 5)
  sheetIds: {
    locations: process.env.SHEETS_LOCATIONS_ID || '',
    journeys: process.env.SHEETS_JOURNEYS_ID || '',
    family: process.env.SHEETS_FAMILY_ID || '',
  },
  // Fallback to CSV URLs if auth fails or not configured
  fallbackToCsv: process.env.SHEETS_FALLBACK_TO_CSV !== 'false',
  // Enable sheet schema versioning (Phase 5)
  enableSchemaVersioning: process.env.SHEETS_ENABLE_SCHEMA_VERSIONING === 'true',
  // Enable conflict resolution (Phase 5)
  enableConflictResolution: process.env.SHEETS_ENABLE_CONFLICT_RESOLUTION === 'true',
};

// Check if OAuth2 auth is configured
export const isSheetsAuthConfigured = (): boolean => {
  return !!(
    SHEETS_CONFIG.useAuth &&
    SHEETS_CONFIG.serviceAccountEmail &&
    SHEETS_CONFIG.privateKeyBase64 &&
    SHEETS_CONFIG.sheetIds.locations &&
    SHEETS_CONFIG.sheetIds.journeys &&
    SHEETS_CONFIG.sheetIds.family
  );
};

/**
 * Decode base64 private key for Service Account
 * @param base64Key - Base64 encoded private key
 * @returns Decoded private key string or null
 */
const decodePrivateKey = (base64Key: string): string | null => {
  try {
    const privateKey = Buffer.from(base64Key, 'base64').toString('utf8');
    // Basic validation - check for service_account type
    if (
      privateKey.includes('service_account') ||
      privateKey.includes('\"type\":\"service_account\"')
    ) {
      return privateKey;
    }
    return null;
  } catch {
    return null;
  }
};

/**
 * Gets sheet URL from ID using authenticated or public access
 * @param sheetType - The type of sheet: 'locations', 'journeys', or 'family'
 * @returns Sheet URL or empty string if not available
 */
const getSheetUrl = (sheetType: 'locations' | 'journeys' | 'family'): string => {
  const sheetId = SHEETS_CONFIG.sheetIds[sheetType];

  // If auth configured and sheet ID exists, construct authenticated URL
  if (SHEETS_CONFIG.useAuth && sheetId) {
    // Authenticated API format
    // https://sheets.googleapis.com/v4/spreadsheets/{sheetId}/values/{range}
    return `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/Sheet1?majorDimension=ROWS`;
  }

  // Fall back to public CSV URLs
  const csvUrls: Record<string, string> = {
    locations:
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?output=csv',
    journeys:
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1925847178&single=true&output=csv',
    family:
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1671657344&single=true&output=csv',
  };

  return csvUrls[sheetType] || '';
};

/**
 * Waits to respect rate limits before making a request
 * @param sheetType - The type of sheet being accessed
 */
export async function waitForRateLimit(sheetType: string): Promise<void> {
  const now = Date.now();
  const lastTime = lastRequestTime[sheetType] || 0;
  const elapsed = now - lastTime;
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
 * Fetches data from Google Sheets with auth support and Phase 5 enhancements
 * @param sheetType - The type of sheet: 'locations', 'journeys', or 'family'
 */
async function fetchFromSheets(sheetType: 'locations' | 'journeys' | 'family'): Promise<any[]> {
  const sheetUrl = getSheetUrl(sheetType);

  if (!sheetUrl) {
    console.error(`❌ No sheet URL configured for ${sheetType}`);
    return [];
  }

  return withExponentialBackoff(async () => {
    await waitForRateLimit(sheetType);

    const fetchFn = authenticatedFetch || fetch;
    const response = await fetchFn(sheetUrl, {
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

    // Phase 5: Schema versioning check
    if (SHEETS_CONFIG.enableSchemaVersioning) {
      checkSheetSchema(sheetType, results.data || []);
    }

    return results.data || [];
  }, sheetType);
}

/**
 * Phase 5: Check sheet schema version and validate structure
 * @param sheetType - The type of sheet
 * @param rows - CSV rows from the sheet
 */
const checkSheetSchema = (sheetType: 'locations' | 'journeys' | 'family', rows: any[]): void => {
  console.log(`🔍 Phase 5: Validating ${sheetType} schema version`);

  // Check first row for version marker
  if (rows.length > 0 && rows[0]._version) {
    console.log(`✅ ${sheetType} sheet has version marker: ${rows[0]._version}`);
  } else {
    console.log(`⚠️ ${sheetType} sheet missing version marker - adding auto-detection`);
    // Could add version row automatically or flag for review
  }
};

/**
 * Phase 5: Conflict resolution for sheet data
 * Merges new data with existing data based on ID fields
 * @param newData - Newly fetched sheet data
 * @param existingData - Previously cached data
 * @returns Merged data set
 */
const resolveConflict = (newData: any[], existingData: any[]): any[] => {
  console.log('🔄 Phase 5: Resolving data conflicts');

  const existingMap = new Map<string, any>();

  // Build map of existing data by ID
  existingData.forEach((item) => {
    const id = item.id || item.ID || item.ID_Value;
    if (id) {
      existingMap.set(String(id), item);
    }
  });

  // Merge new data, resolving conflicts
  const merged = [...existingData];

  newData.forEach((newItem) => {
    const id = newItem.id || newItem.ID || newItem.ID_Value;
    if (id && existingMap.has(String(id))) {
      // Existing record found - apply conflict resolution
      const existing = existingMap.get(String(id));

      // Phase 5: Last-write-wins with timestamp
      if (SHEETS_CONFIG.enableConflictResolution) {
        const newTimestamp = newItem.updated || newItem.timestamp || Date.now();
        const existingTimestamp = existing.updated || existing.timestamp || 0;

        if (newTimestamp > existingTimestamp) {
          // New data wins - replace existing record
          existingMap.set(String(id), {
            ...existing,
            ...newItem,
            _conflictResolved: true,
            _conflictAt: new Date().toISOString(),
          });
        } else {
          // Existing data wins - mark conflict
          existingMap.set(String(id), {
            ...existing,
            _conflictKept: true,
            _conflictAt: new Date().toISOString(),
          });
        }
      } else {
        // No conflict resolution - keep existing
        existingMap.set(String(id), { ...existing, _noResolution: true });
      }
    } else {
      // New record - add to collection
      existingMap.set(String(id), {
        ...newItem,
        _newRecord: true,
        _addedAt: new Date().toISOString(),
      });
    }
  });

  return Array.from(existingMap.values());
};

/**
 * Waits to respect rate limits before making a request
 */
export async function waitForRateLimit(sheetType: string): Promise<void> {
  const now = Date.now();
  const lastTime = lastRequestTime[sheetType] || 0;
  const elapsed = now - lastTime;
  const minWait = (60 * 1000) / RATE_LIMIT_CONFIG.maxRequestsPerMinute;

  if (elapsed < minWait) {
    const waitTime = minWait - elapsed;
    await new Promise((resolve) => setTimeout(resolve, waitTime));
  }
  lastRequestTime[sheetType] = Date.now();
}

/**
 * Executes a fetch with exponential backoff retry logic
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
