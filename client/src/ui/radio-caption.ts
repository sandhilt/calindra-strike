/**
 * The radio's caption: the line on the air, with who speaks and a border in the speaker's colour. It sits low in the
 * screen and lets clicks through, as the preview did.
 */
export class RadioCaption {
  private readonly el: HTMLDivElement;

  constructor() {
    this.el = document.createElement('div');
    this.el.style.cssText = 'position:fixed;left:50%;bottom:112px;transform:translateX(-50%);max-width:calc(100% - 32px);padding:7px 14px;background:#0b120dd9;border-left:4px solid #63d471;color:#e6f4e6;font-size:16px;pointer-events:none';
    this.el.hidden = true;
    document.body.append(this.el);
  }

  show(colour: string, text: string): void {
    this.el.textContent = text;
    this.el.style.borderColor = colour;
    this.el.hidden = false;
  }

  hide(): void {
    this.el.hidden = true;
  }

  dispose(): void {
    this.el.remove();
  }
}
