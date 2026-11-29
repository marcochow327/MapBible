/**
 * JourneyNav - Reusable journey navigation component
 */
export interface JourneyNavConfig {
  currentStep: number;
  totalSteps: number;
  showControls: boolean;
}

export const defaultJourneyNavConfig: JourneyNavConfig = {
  currentStep: 1,
  totalSteps: 1,
  showControls: true,
};

export class JourneyNav {
  private config: JourneyNavConfig;
  private element: HTMLDivElement;

  constructor(config: JourneyNavConfig = defaultJourneyNavConfig) {
    this.config = config;
    this.element = document.createElement('div');
    this.element.className = 'journey-nav';
    this.render();
  }

  private render() {
    this.element.innerHTML = '';
    const prevBtn = document.createElement('button');
    prevBtn.textContent = '上一步';
    prevBtn.disabled = this.config.currentStep <= 1;
    prevBtn.addEventListener('click', () => this.prevStep());

    const nextBtn = document.createElement('button');
    nextBtn.textContent = '下一步';
    nextBtn.disabled = this.config.currentStep >= this.config.totalSteps;
    nextBtn.addEventListener('click', () => this.nextStep());

    const stepDisplay = document.createElement('span');
    stepDisplay.textContent = `第 ${this.config.currentStep} 步 / 第 ${this.config.totalSteps} 步`;

    this.element.appendChild(prevBtn);
    this.element.appendChild(stepDisplay);
    this.element.appendChild(nextBtn);
    document.body.appendChild(this.element);
  }

  private prevStep() {
    if (this.config.currentStep > 1) {
      this.config.currentStep--;
      this.render();
      const event = new CustomEvent('journey-prev', { detail: this.config.currentStep });
      document.dispatchEvent(event);
    }
  }

  private nextStep() {
    if (this.config.currentStep < this.config.totalSteps) {
      this.config.currentStep++;
      this.render();
      const event = new CustomEvent('journey-next', { detail: this.config.currentStep });
      document.dispatchEvent(event);
    }
  }

  getCurrentStep(): number {
    return this.config.currentStep;
  }

  getTotalSteps(): number {
    return this.config.totalSteps;
  }
}

export { JourneyNav, defaultJourneyNavConfig }
