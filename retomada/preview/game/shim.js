// the game targets a newer three; this maps the few differences onto the r128 global
const T = window.THREE;
Object.defineProperty(T.Texture.prototype, 'colorSpace', { configurable: true, set(v) { this.encoding = v === 'srgb' ? T.sRGBEncoding : T.LinearEncoding; }, get() { return this.encoding === T.sRGBEncoding ? 'srgb' : ''; } });
if (!T.BufferGeometry.prototype.applyQuaternion) T.BufferGeometry.prototype.applyQuaternion = function (q) { return this.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(q)); };
const out = Object.assign({}, T, { SRGBColorSpace: 'srgb', LinearSRGBColorSpace: 'srgb-linear', NoColorSpace: '' });
const raw = (v) => typeof v === 'string' || typeof v === 'number';
class Color extends T.Color { constructor(...a) { super(...a); if (a.length === 1 && raw(a[0])) this.convertSRGBToLinear(); } set(v) { super.set(v); if (raw(v) && this.ready) this.convertSRGBToLinear(); return this; } }
Color.prototype.ready = false;
out.Color = Color;
for (const n of ['MeshStandardMaterial', 'MeshBasicMaterial', 'MeshPhysicalMaterial', 'MeshLambertMaterial', 'LineBasicMaterial', 'SpriteMaterial', 'PointsMaterial'])
  out[n] = class extends T[n] { constructor(p = {}) { super(p); for (const k of ['color', 'emissive']) if (raw(p[k])) this[k].convertSRGBToLinear(); } };
module.exports = out;
