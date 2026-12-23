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
  const { PerspectiveCamera, Mesh } = await import(url)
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
  const meshUpdate = Mesh.prototype.updateMatrixWorld
  Mesh.prototype.updateMatrixWorld = function(force) {
    meshUpdate.call(this,force)
    if (!window.__trail && this.visible && Math.abs(this.scale.x-2.1)<1e-6 && this.scale.z>1) {
      const e=this.matrixWorld.elements, l=Math.hypot(e[8],e[9],e[10])
      window.__trail=[this.position.x,this.position.y,this.position.z,-e[8]/l,-e[9]/l,-e[10]/l]
    }
  }
})()`
