/**
 * BibleModeController - Handles the Bible Reading Mode logic
 * Extracted from main.js to enable modularization and testability
 */
export interface BibleModeConfig {
  showSearch: boolean;
  showTimeline: boolean;
  showMap: boolean;
  bodyClass: string;
}

export const defaultBibleConfig: BibleModeConfig = {
  showSearch: true,
  showTimeline: false,
  showMap: false,
  bodyClass: '',
};

export interface BibleState {
  map: any;
  currentBook: string;
  currentChapter: number;
  currentVerse: number;
  bibleVersion: string;
}

export class BibleModeController {
  private config: BibleModeConfig;
  private bibleState: BibleState;

  constructor(config: BibleModeConfig = defaultBibleConfig) {
    this.config = config;
    this.bibleState = {
      map: null,
      currentBook: '',
      currentChapter: 1,
      currentVerse: 1,
      bibleVersion: 'cuv',
    };
  }

  // Initialize bible state
  initBible(map: any, bibleVersion: string) {
    this.bibleState.map = map;
    this.bibleState.bibleVersion = bibleVersion;
  }

  // Get mode configuration
  getConfig(): BibleModeConfig {
    return this.config;
  }

  // Set current book
  setCurrentBook(book: string) {
    this.bibleState.currentBook = book;
  }

  // Get current book
  getCurrentBook(): string {
    return this.bibleState.currentBook;
  }

  // Set current chapter
  setCurrentChapter(chapter: number) {
    this.bibleState.currentChapter = chapter;
  }

  // Get current chapter
  getCurrentChapter(): number {
    return this.bibleState.currentChapter;
  }

  // Set current verse
  setCurrentVerse(verse: number) {
    this.bibleState.currentVerse = verse;
  }

  // Get current verse
  getCurrentVerse(): number {
    return this.bibleState.currentVerse;
  }

  // Set bible version
  setBibleVersion(version: string) {
    this.bibleState.bibleVersion = version;
  }

  // Get bible version
  getBibleVersion(): string {
    return this.bibleState.bibleVersion;
  }
}

export { BibleModeConfig, BibleState }
