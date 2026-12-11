/**
 * Centralized configuration for MapBible
 * All URLs, constants, and feature flags are defined here
 * to avoid hardcoded values scattered across the codebase.
 */

// Google Sheets configuration
export const GOOGLE_SHEETS = {
  // Main spreadsheet with locations, journeys, and family data
  // These IDs are read from the shared spreadsheet
  locationsSheetId: '', // Will be set via environment variable
  journeysSheetId: '', // Will be set via environment variable
  familySheetId: '', // Will be set via environment variable

  // Published CSV URLs (generated from Sheet IDs)
  // Format: https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?output=csv
  // With gid parameters for different sheets
  locationCsvUrl: '',
  journeyCsvUrl: '',
  familyCsvUrl: '',
};

// GitHub repository configuration for Bible data
export const GITHUB = {
  username: 'marcochow327',
  repoName: 'MapBible',
  branch: 'main',
  baseUrl: `https://raw.githubusercontent.com/${'marcochow327'}/${'MapBible'}/${'main'}`,
};

// Bible version configuration
export const BIBLE_VERSIONS = {
  defaultVersion: 'cuv' as 'cuv' | 'ncv' | 'kjv' | 'bbe' | 'wlc' | 'ognt',
  versions: ['cuv', 'ncv', 'kjv', 'bbe', 'wlc', 'ognt'],
  displayNames: {
    cuv: '和合本',
    ncv: '新譯本',
    kjv: 'KJV',
    bbe: 'BBE',
    wlc: 'WLC 希伯來文',
    ognt: 'OpenGNT 希臘文',
  },
};

// Application configuration
export const APP = {
  // Mode configurations for the 5 modes
  modes: {
    default: {
      showSearch: true,
      showTimeline: false,
      showMap: true,
      bodyClass: '',
    },
    journey: {
      showSearch: false,
      showTimeline: true,
      showMap: true,
      bodyClass: 'journey-active',
    },
    geo: {
      showSearch: false,
      showTimeline: true,
      showMap: true,
      bodyClass: 'geo-active',
    },
    family: {
      showSearch: true,
      showTimeline: false,
      showMap: false,
      bodyClass: '',
    },
    bible: {
      showSearch: true,
      showTimeline: false,
      showMap: false,
      bodyClass: '',
    },
  },

  // Breakpoints for responsive design
  breakpoints: {
    sm: 640,
    md: 768,
    lg: 1024,
    xl: 1280,
  },

  // Default map view settings
  defaultMapView: {
    center: [31.5, 35],
    zoom: 5,
  },

  // Timeline constants
  timeline: {
    historicalStart: -4004, // BC 4004
    historicalEnd: 2026, // AD 2026
  },
};

// Export type utilities
export type ModeKey = keyof typeof APP.modes;
export type BibleVersion = typeof BIBLE_VERSIONS.defaultVersion;
