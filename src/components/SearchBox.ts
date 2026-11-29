/**
 * SearchBox - Reusable search component for all modes
 * Handles search input, result display, and navigation
 */
export interface SearchBoxConfig {
  placeholder: string;
  showRecent: boolean;
  recentItems: string[];
}

export const defaultSearchConfig: SearchBoxConfig = {
  placeholder: '搜尋地點...',
  showRecent: true,
  recentItems: [],
};

export class SearchBox {
  private config: SearchBoxConfig;
  private input: HTMLInputElement;
  private resultBox: HTMLDivElement;
  private clearBtn: HTMLButtonElement;
  private onSelect: ((name: string) => void) | null = null;

  constructor(config: SearchBoxConfig = defaultSearchConfig) {
    this.config = config;
    this.input = document.createElement('input');
    this.resultBox = document.createElement('div');
    this.clearBtn = document.createElement('button');
    this.init();
  }

  private init() {
    // Input setup
    this.input.type = 'text';
    this.input.placeholder = this.config.placeholder;
    this.input.className = 'search-input';
    this.input.addEventListener('input', (e) => this.onSearch(e.target.value));
    this.input.addEventListener('keydown', (e) => this.onKeyDown(e));

    // Result box setup
    this.resultBox.className = 'search-results';
    this.resultBox.style.display = 'none';

    // Clear button setup
    this.clearBtn.textContent = '清除';
    this.clearBtn.className = 'clear-btn';
    this.clearBtn.style.display = 'none';
    this.clearBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.clearSearch();
    });

    // Append to document
    document.body.appendChild(this.input);
    document.body.appendChild(this.resultBox);
    document.body.appendChild(this.clearBtn);
  }

  private onSearch(value: string) {
    if (value.trim() === '') {
      this.showRecent(this.config.recentItems || []);
      this.clearBtn.style.display = 'none';
    } else {
      this.clearBtn.style.display = 'block';
      // Trigger custom event with search term
      const event = new CustomEvent('search', { detail: value });
      document.dispatchEvent(event);
    }
  }

  private onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      this.hideResults();
    }
  }

  showResults(items: string[]) {
    this.resultBox.innerHTML = '';
    if (items.length === 0) {
      this.resultBox.innerHTML = '<div class="no-results">無搜尋結果</div>';
      this.resultBox.style.display = 'block';
      return;
    }
    items.forEach(item => {
      const div = document.createElement('div');
      div.className = 'result-item';
      div.textContent = item;
      div.addEventListener('click', () => {
        this.selectItem(item);
      });
      this.resultBox.appendChild(div);
    });
    this.resultBox.style.display = 'block';
  }

  hideResults() {
    this.resultBox.style.display = 'none';
  }

  selectItem(name: string) {
    this.hideResults();
    this.input.value = name;
    this.clearBtn.style.display = 'none';
    if (this.onSelect) {
      this.onSelect(name);
    }
    const event = new CustomEvent('search-select', { detail: name });
    document.dispatchEvent(event);
  }

  clearSearch() {
    this.input.value = '';
    this.hideResults();
    this.clearBtn.style.display = 'none';
    const event = new CustomEvent('search-clear');
    document.dispatchEvent(event);
  }

  // Event getter for external listeners
  get onSelectEvent() {
    return this.onSelect;
  }

  getSearchValue(): string {
    return this.input.value;
  }
}

export { SearchBox, defaultSearchConfig }
