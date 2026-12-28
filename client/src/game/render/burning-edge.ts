/**
 * The first-person screen's fire glow: a DOM layer over the canvas, drawn by CSS from two numbers, its level and the lava's
 * pulse. It is built on the first burn and only its two custom properties change after that.
 */
export class BurnEdge {
  private readonly element: HTMLElement;
  private level = -1;
  private pulse = -1;

  constructor(parent: HTMLElement) {
    this.element = document.createElement('div');
    this.element.className = 'burn-edge';
    this.element.setAttribute('aria-hidden', 'true');
    parent.append(this.element);
  }

  /** Both values are 0 to 1. A value that rounds to the last one written costs nothing. */
  set(level: number, pulse: number): void {
    const l = Math.round(level * 100) / 100;
    const p = Math.round(pulse * 20) / 20;
    if (l === this.level && p === this.pulse) return;
    this.level = l;
    this.pulse = p;
    this.element.style.setProperty('--burn', String(l));
    this.element.style.setProperty('--pulse', String(p));
  }

  dispose(): void {
    this.element.remove();
  }
}
