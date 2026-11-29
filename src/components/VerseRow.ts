/**
 * VerseRow - Reusable verse display component for Bible reading mode
 */
export interface VerseRowConfig {
  verse: { ref: string; text: string };
  showReference: boolean;
  showText: boolean;
}

export const defaultVerseConfig: VerseRowConfig = {
  verse: { ref: '', text: '' },
  showReference: true,
  showText: true,
};

export class VerseRow {
  private config: VerseRowConfig;
  private element: HTMLDivElement;

  constructor(config: VerseRowConfig = defaultVerseConfig) {
    this.config = config;
    this.element = document.createElement('div');
    this.element.className = 'verse-row';
    this.render();
  }

  private render() {
    this.element.innerHTML = '';
    if (this.config.verse.ref) {
      const refEl = document.createElement('div');
      refEl.className = 'verse-ref';
      refEl.textContent = this.config.verse.ref;
      this.element.appendChild(refEl);
    }
    if (this.config.showText && this.config.verse.text) {
      const textEl = document.createElement('div');
      textEl.className = 'verse-text';
      textEl.textContent = this.config.verse.text.substring(0, 100) + (this.config.verse.text.length > 100 ? '...' : '');
      this.element.appendChild(textEl);
    }
  }

  updateVerse(verse: { ref: string; text: string }) {
    this.config.verse = verse;
    this.render();
  }
}

export { VerseRow, defaultVerseConfig }
