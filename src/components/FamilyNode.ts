/**
 * FamilyNode - Reusable family tree node component
 */
export interface FamilyNodeConfig {
  id: number;
  name: string;
  relationship: string;
  selected: boolean;
}

export const defaultFamilyNodeConfig: FamilyNodeConfig = {
  id: 0,
  name: '',
  relationship: '',
  selected: false,
};

export class FamilyNode {
  private config: FamilyNodeConfig;
  private element: HTMLDivElement;
  private selectedClass = 'node-selected';

  constructor(config: FamilyNodeConfig = defaultFamilyNodeConfig) {
    this.config = config;
    this.element = document.createElement('div');
    this.element.className = 'family-node';
    this.render();
  }

  private render() {
    this.element.innerHTML = '';
    const nameEl = document.createElement('span');
    nameEl.textContent = this.config.name;
    this.element.appendChild(nameEl);
    const relEl = document.createElement('span');
    relEl.textContent = this.config.relationship;
    this.element.appendChild(relEl);
    this.element.addEventListener('click', () => {
      this.config.selected = !this.config.selected;
      this.element.classList.toggle(this.selectedClass, this.config.selected);
      const event = new CustomEvent('family-node-select', {
        detail: { id: this.config.id, name: this.config.name },
      });
      document.dispatchEvent(event);
    });
  }

  updateConfig(config: FamilyNodeConfig) {
    this.config = config;
    this.render();
  }

  isSelected(): boolean {
    return this.config.selected;
  }
}

export { FamilyNode, defaultFamilyNodeConfig }
