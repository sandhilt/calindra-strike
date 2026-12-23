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

// Patch the viewer's own Three instance. Leave close-range view models alone.
export const cameraHook = `(async () => {
  const url = performance.getEntriesByType('resource').find(r => /deps\\/three\\.js/.test(r.name))?.name
  if (!url) throw Error('Missing Three module')
  const { PerspectiveCamera } = await import(url)
  const proto = PerspectiveCamera.prototype, update = proto.updateMatrixWorld
  proto.updateMatrixWorld = function(force) {
    if (window.__cam && this.far > 2000) {
      const [x,y,z,tx,ty,tz,fov] = window.__cam
      this.position.set(x,y,z)
      this.lookAt(tx,ty,tz)
      if (fov) { this.fov = fov; this.updateProjectionMatrix() }
    }
    update.call(this,force)
  }
})()`
