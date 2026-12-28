export type Key = [number, number, number, number, number, number, number, number?]

export function cameraAt(keys: Key[], seconds: number) {
  const i = keys.findIndex((k) => k[0] >= seconds)
  if (!keys.length) throw Error('Empty camera track')
  if (i <= 0) return keys[i === 0 ? 0 : keys.length - 1].slice(1)
  const a = keys[i - 1],
    b = keys[i]
  const x = (seconds - a[0]) / (b[0] - a[0])
  const f = x * x * (3 - 2 * x)
  return b.slice(1).map((v, j) => {
    const start = a[j + 1] ?? v
    return start === undefined || v === undefined ? start : start + (v - start) * f
  })
}

// A Catmull-Rom path: the camera holds its speed through the middle keys.
export function flowAt(keys: Key[], seconds: number) {
  if (keys.length < 2) return cameraAt(keys, seconds)
  const at = (i: number) => keys[Math.max(0, Math.min(keys.length - 1, i))]
  const time = Math.min(at(keys.length)[0], Math.max(at(0)[0], seconds))
  const i = Math.max(1, keys.findIndex((k) => k[0] >= time))
  const a = at(i - 1),
    b = at(i),
    span = b[0] - a[0],
    x = (time - a[0]) / span
  const slope = (left: Key, right: Key, j: number) => (((right[j] ?? 0) - (left[j] ?? 0)) / (right[0] - left[0])) * span
  return a.slice(1).map((_, k) => {
    const j = k + 1,
      from = a[j] ?? 0,
      to = b[j] ?? 0
    return (2 * x ** 3 - 3 * x * x + 1) * from + (x ** 3 - 2 * x * x + x) * slope(at(i - 2), b, j)
      + (3 * x * x - 2 * x ** 3) * to + (x ** 3 - x * x) * slope(a, at(i + 1), j)
  })
}

// Patch the viewer's own Three instance. Leave close-range view models alone.
export const cameraHook = `(async () => {
  const url = performance.getEntriesByType('resource').find(r => /deps\\/three\\.js/.test(r.name))?.name
  if (!url) throw Error('Missing Three module')
  const { PerspectiveCamera, Mesh, Sprite } = await import(url)
  const proto = PerspectiveCamera.prototype, update = proto.updateMatrixWorld
  proto.updateMatrixWorld = function(force) {
    if (window.__cam && this.far > 2000) {
      const [x,y,z,tx,ty,tz,fov] = window.__cam
      this.position.set(x,y,z)
      this.lookAt(tx,ty,tz)
      if (fov) { this.fov = fov; this.updateProjectionMatrix() }
    }
    if (window.__nogun && this.far <= 400) this.layers.disableAll()
    if (window.__fov && this.far > 2000) { this.fov = window.__fov; this.updateProjectionMatrix() }
    update.call(this,force)
    if (!window.__cam && this.far > 2000) {
      const e = this.matrixWorld.elements
      window.__eye = [this.position.x,this.position.y,this.position.z,-e[8],-e[9],-e[10]]
    }
  }
  // The bomb site letters (108 units) float at head height and fill the frame of a camera near a site.
  const spriteUpdate = Sprite.prototype.updateMatrixWorld
  Sprite.prototype.updateMatrixWorld = function(force) {
    if (this.scale.x === 108) this.visible = false
    spriteUpdate.call(this,force)
  }
  const meshUpdate = Mesh.prototype.updateMatrixWorld
  Mesh.prototype.updateMatrixWorld = function(force) {
    meshUpdate.call(this,force)
    if (!window.__trail && this.visible && Math.abs(this.scale.x-2.1)<1e-6 && this.scale.z>1) {
      const e=this.matrixWorld.elements, l=Math.hypot(e[8],e[9],e[10])
      window.__trail=[this.position.x,this.position.y,this.position.z,-e[8]/l,-e[9]/l,-e[10]/l]
    }
  }
})()`
