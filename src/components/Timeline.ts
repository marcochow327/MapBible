/**
 * Timeline - Reusable timeline component for journey/history visualization
 */
export interface TimelineConfig {
  data: any[];
  showCurrent: boolean;
  currentTime: number;
}

export const defaultTimelineConfig: TimelineConfig = {
  data: [],
  showCurrent: true,
  currentTime: 0,
};

export class Timeline {
  private config: TimelineConfig;
  private element: HTMLDivElement;
  private timelineSvg: SVGSVGElement;
  private timelinePath: SVGPathElement;
  private timelineMarker: SVGCircleElement;

  constructor(config: TimelineConfig = defaultTimelineConfig) {
    this.config = config;
    this.element = document.createElement('div');
    this.initSvg();
  }

  private initSvg() {
    this.element.className = 'timeline';
    this.timelineSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.timelineSvg.setAttribute('width', '100%');
    this.timelineSvg.setAttribute('height', '100');
    this.timelinePath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    this.timelineMarker = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    this.timelineMarker.setAttribute('r', '5');
    this.timelineMarker.setAttribute('fill', 'orange');

    this.element.appendChild(this.timelineSvg);
    this.timelineSvg.appendChild(this.timelinePath);
    this.timelineSvg.appendChild(this.timelineMarker);
    document.body.appendChild(this.element);
  }

  updateTimeline(data: any[]) {
    this.config.data = data;
    // Simplified timeline update - would need proper SVG path generation
    const totalLength = data.length * 10;
    this.timelinePath.setAttribute('d', `M0,50 L${totalLength},50`);
    this.timelineMarker.setAttribute('cx', `${this.config.currentTime * 10 || 0}`);
  }

  setCurrentTime(time: number) {
    this.config.currentTime = time;
    if (this.timelineMarker) {
      this.timelineMarker.setAttribute('cx', `${time * 10}`);
    }
  }
}

export { Timeline, defaultTimelineConfig }
