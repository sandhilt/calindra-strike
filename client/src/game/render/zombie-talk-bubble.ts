import * as THREE from 'three';
import { talkBubbleRows } from '../zombie-talk.ts';

/** The caption's canvas, and its sprite size in units (the preview's 192 by 57.6). */
const CANVAS_W = 640;
const CANVAS_H = 192;
const SPRITE_W_UNITS = 192;
const SPRITE_H_UNITS = 57.6;
/** The caption rises this far above the feet of its speaker (units, the preview's 124). */
const HEAD_UNITS = 124;
const FONT = '700 34px Barlow, system-ui, Arial, sans-serif';
const TEXT_MAX_PX = 570;
const ROW_H_PX = 114;
const LINE_H_PX = 74;
const MIN_BOX_W_PX = 190;
const PAD_PX = 56;
const RADIUS_PX = 18;
/** Where the tail of the bubble points, at the bottom of the canvas. */
const TAIL_X_PX = 320;
const TAIL_HALF_PX = 16;
const BOTTOM_Y_PX = 158;

/**
 * A zombie's caption: the dark bubble with a green rim that shows the line a zombie is saying, over its head. One sprite
 * and one canvas, redrawn only when the line changes, so it costs the same on every graphics tier.
 */
export class ZombieTalkBubble {
  readonly sprite: THREE.Sprite;
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private text: string | null = null;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = CANVAS_W;
    this.canvas.height = CANVAS_H;
    this.context = this.canvas.getContext('2d') as CanvasRenderingContext2D;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture, transparent: true, fog: false, depthWrite: false }));
    this.sprite.scale.set(SPRITE_W_UNITS, SPRITE_H_UNITS, 1);
    this.sprite.renderOrder = 8;
    this.sprite.visible = false;
  }

  /** Writes the caption of a line. Asking for the same line again draws nothing. */
  say(text: string): void {
    if (text === this.text) return;
    this.text = text;
    this.draw(text);
  }

  /** Shows the caption over the speaker's feet, `HEAD_UNITS` up. */
  place(feet: { readonly x: number; readonly y: number; readonly z: number }): void {
    this.sprite.position.set(feet.x, feet.y + HEAD_UNITS, feet.z);
    this.sprite.visible = true;
  }

  hide(): void {
    this.sprite.visible = false;
  }

  dispose(): void {
    this.sprite.removeFromParent();
    this.sprite.material.dispose();
    this.texture.dispose();
  }

  private draw(text: string): void {
    const g = this.context;
    g.clearRect(0, 0, CANVAS_W, CANVAS_H);
    g.font = FONT;
    const rows = talkBubbleRows(text, (line) => g.measureText(line).width);
    const widest = Math.min(TEXT_MAX_PX, Math.max(...rows.map((row) => g.measureText(row).width)));
    const boxW = Math.max(MIN_BOX_W_PX, widest + PAD_PX);
    const boxH = rows.length > 1 ? ROW_H_PX : LINE_H_PX;
    const x0 = (CANVAS_W - boxW) / 2;
    const y0 = BOTTOM_Y_PX - boxH;
    this.outline(x0, y0, boxW, boxH);
    g.fillStyle = '#eef5ea';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (rows.length === 1) {
      g.fillText(rows[0], TAIL_X_PX, y0 + boxH / 2, TEXT_MAX_PX);
    } else {
      g.fillText(rows[0], TAIL_X_PX, y0 + boxH * 0.32, TEXT_MAX_PX);
      g.fillText(rows[1], TAIL_X_PX, y0 + boxH * 0.69, TEXT_MAX_PX);
    }
    this.texture.needsUpdate = true;
  }

  /** The rounded box with its tail, filled dark and rimmed green. */
  private outline(x0: number, y0: number, w: number, h: number): void {
    const g = this.context;
    const r = RADIUS_PX;
    const bottom = y0 + h;
    g.beginPath();
    g.moveTo(x0 + r, y0);
    g.lineTo(x0 + w - r, y0);
    g.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
    g.lineTo(x0 + w, bottom - r);
    g.quadraticCurveTo(x0 + w, bottom, x0 + w - r, bottom);
    g.lineTo(TAIL_X_PX + TAIL_HALF_PX, bottom);
    g.lineTo(TAIL_X_PX, 186);
    g.lineTo(TAIL_X_PX - TAIL_HALF_PX, bottom);
    g.lineTo(x0 + r, bottom);
    g.quadraticCurveTo(x0, bottom, x0, bottom - r);
    g.lineTo(x0, y0 + r);
    g.quadraticCurveTo(x0, y0, x0 + r, y0);
    g.closePath();
    g.fillStyle = 'rgba(10,14,12,0.92)';
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = '#82ba76';
    g.stroke();
  }
}
