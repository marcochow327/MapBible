/**
 * Virtual Scroll - High-performance virtual scrolling for long lists
 * Only renders visible items, improving performance for hundreds of nodes
 */
export interface VirtualScrollConfig {
  items: any[];
  itemHeight: number;
  containerHeight: number;
  onItemRender: (item: any, index: number) => void;
  onScroll?: (scrollTop: number) => void;
}

export const defaultVirtualScrollConfig: VirtualScrollConfig = {
  items: [],
  itemHeight: 30,
  containerHeight: 400,
  onItemRender: () => {},
};

export class VirtualScroll {
  private config: VirtualScrollConfig;
  private container!: HTMLDivElement;
  private content!: HTMLDivElement;
  private visibleStart: number = 0;
  private visibleEnd: number = 0;
  private renderedItems: Map<number, HTMLElement> = new Map();

  constructor(config: VirtualScrollConfig) {
    this.config = { ...defaultVirtualScrollConfig, ...config };
    this.init();
  }

  private init() {
    // Create container
    this.container = document.createElement('div');
    this.container.className = 'virtual-scroll-container';
    this.container.style.height = this.config.containerHeight + 'px';
    this.container.style.overflow = 'auto';
    this.container.style.position = 'relative';

    // Create spacer element for proper height calculation
    const spacer = document.createElement('div');
    spacer.style.position = 'absolute';
    spacer.style.top = '0';
    spacer.style.left = '0';
    spacer.style.width = '100%';
    spacer.style.height = this.config.items.length * this.config.itemHeight + 'px';
    this.container.appendChild(spacer);

    // Add content wrapper
    this.content = document.createElement('div');
    this.content.style.position = 'absolute';
    this.content.style.top = '0';
    this.content.style.left = '0';
    this.content.style.width = '100%';
    this.container.appendChild(this.content);

    // Add scroll event listener
    this.container.addEventListener('scroll', () => this.onScroll());
    document.body.appendChild(this.container);
  }

  private onScroll() {
    const scrollTop = this.container.scrollTop;
    const itemHeight = this.config.itemHeight;
    const containerHeight = this.config.containerHeight;

    // Calculate visible range
    const visibleStart = Math.max(0, Math.floor(scrollTop / itemHeight));
    const visibleEnd = Math.min(
      this.config.items.length,
      Math.ceil((scrollTop + containerHeight) / itemHeight) + 1
    );

    // Only re-render if visible range changed
    if (visibleStart !== this.visibleStart || visibleEnd !== this.visibleEnd) {
      this.renderRange(visibleStart, visibleEnd);
      this.visibleStart = visibleStart;
      this.visibleEnd = visibleEnd;

      // Trigger onScroll callback if provided
      if (this.config.onScroll) {
        this.config.onScroll(scrollTop);
      }
    }
  }

  private renderRange(start: number, end: number) {
    // Remove previously rendered items outside the new range
    this.renderedItems.forEach((element, index) => {
      if (index < start || index >= end) {
        this.container.removeChild(element);
        this.renderedItems.delete(index);
      }
    });

    // Render new items in the range
    for (let i = start; i < end; i++) {
      const item = this.config.items[i];
      if (!this.renderedItems.has(i)) {
        const element = document.createElement('div');
        element.className = 'virtual-scroll-item';
        element.style.position = 'absolute';
        element.style.top = i * this.config.itemHeight + 'px';
        element.style.width = '100%';

        // Call the render callback
        if (this.config.onItemRender) {
          this.config.onItemRender(item, i);
        }
        this.container.appendChild(element);
        this.renderedItems.set(i, element);
      }
    }
  }

  // Update the items list
  updateItems(items: any[]) {
    this.config.items = items;
    // Recalculate spacer height
    const spacer = this.container.firstElementChild as HTMLElement;
    if (spacer) {
      spacer.style.height = this.config.items.length * this.config.itemHeight + 'px';
    }
    // Reset to top and re-render
    this.container.scrollTop = 0;
    this.visibleStart = 0;
    this.visibleEnd = 0;
    this.renderedItems.clear();
    this.renderRange(
      0,
      Math.min(this.config.items.length, this.config.containerHeight / this.config.itemHeight + 2)
    );
  }
}
