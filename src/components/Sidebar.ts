/**
 * Sidebar - Reusable sidebar component for mode switching and controls
 */
export interface SidebarConfig {
  collapsed: boolean;
  mode: string;
  width: number;
}

export const defaultSidebarConfig: SidebarConfig = {
  collapsed: false,
  mode: 'default',
  width: 250,
};

export class Sidebar {
  private config: SidebarConfig;
  private element: HTMLDivElement;
  private toggleBtn: HTMLButtonElement;

  constructor(config: SidebarConfig = defaultSidebarConfig) {
    this.config = config;
    this.element = document.createElement('div');
    this.toggleBtn = document.createElement('button');
    this.init();
  }

  private init() {
    this.element.className = 'sidebar';
    this.element.style.width = this.config.width + 'px';
    this.element.style.display = this.config.collapsed ? 'none' : 'block';

    this.toggleBtn.textContent = '切換側邊欄';
    this.toggleBtn.addEventListener('click', () => {
      this.toggleSidebar();
    });

    this.element.appendChild(this.toggleBtn);
    document.body.appendChild(this.element);
  }

  toggleSidebar() {
    this.config.collapsed = !this.config.collapsed;
    this.element.style.display = this.config.collapsed ? 'none' : 'block';
    this.toggleBtn.textContent = this.config.collapsed ? '顯示側邊欄' : '切換側邊欄';
  }

  setMode(mode: string) {
    this.config.mode = mode;
    const event = new CustomEvent('mode-change', { detail: mode });
    document.dispatchEvent(event);
  }

  getMode(): string {
    return this.config.mode;
  }

  collapse() {
    this.config.collapsed = true;
    this.element.style.display = 'none';
    this.toggleBtn.textContent = '顯示側邊欄';
  }

  expand() {
    this.config.collapsed = false;
    this.element.style.display = 'block';
    this.toggleBtn.textContent = '切換側邊欄';
  }
}

export { Sidebar, defaultSidebarConfig }
