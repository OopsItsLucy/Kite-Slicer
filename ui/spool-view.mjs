import {lx} from './language.mjs'
import * as T from 'three'
import { STRIDE, attr } from '../core/motion.mjs'
import { color } from './base.mjs'
import { sectionMesh } from './paths.mjs'
import { PartView } from './part-view.mjs'

// A separate mask for this dialog. Never overwrite the preview's support
// classification, source indices or selected tools.
export class SpoolView extends PartView {
  load(preview) {
    this.preview = preview
    const bounds = new T.Box3(),
      point = new T.Vector3()
    let offset = 0
    for (const data of preview.chunks) {
      const mesh = sectionMesh(preview, data, preview.segments > 220000)
      for (let j = 0; j < data.length; j += STRIDE) {
        const role = data[j + attr.role]
        if (role === 0 || role === 16 || role === 17 || role === 18) continue
        bounds.expandByPoint(point.fromArray(data, j))
        bounds.expandByPoint(point.fromArray(data, j + 3))
      }
      this.root.add(mesh)
      mesh.userData.offset = offset
      offset += mesh.geometry.instanceCount
    }
    if (bounds.isEmpty()) throw Error(lx('Keine sichtbare Bahn'))
    const corners = []
    for (const x of [bounds.min.x, bounds.max.x])
      for (const y of [bounds.min.y, bounds.max.y])
        for (const z of [bounds.min.z, bounds.max.z]) corners.push(x, y, z)
    for (const mesh of this.root.children) mesh.userData.framePoints = corners
    this.setFrame(bounds, { u: [1, 0, 0], v: [0, 0, 1], n: [0, -1, 0], eye: [0.6, -1, 0.5] }, true)
  }
  reset() {
    super.reset()
    this.camera.zoom = 1.17
    this.camera.updateProjectionMatrix()
    this.draw()
  }
  show(plan, rolls, through) {
    const layers = this.preview.layers
    const end = layers[through - 1]?.end ?? this.preview.segments
    const pigment = new T.Color()
    for (const mesh of this.root.children) {
      const offset = mesh.userData.offset
      const a = mesh.geometry.attributes.bearing
      const fills = mesh.material.uniforms.toolColors.value
      a.array.fill(8)
      fills[8].set(0.19, 0.21, 0.26, 1)
      for (const s of plan?.steps || []) {
        const start = Math.max(0, layers[s.from - 1].start - offset)
        const stop = Math.min(a.count, layers[s.to - 1].end - offset)
        if (start >= stop) continue
        a.array.fill(s.index, start, stop)
        pigment.set(color(rolls[s.index].color))
        fills[s.index].set(pigment.r, pigment.g, pigment.b, 1)
      }
      a.needsUpdate = true
      mesh.geometry.instanceCount = Math.min(a.count, Math.max(0, end - offset))
      mesh.visible = mesh.geometry.instanceCount > 0
    }
    this.draw()
  }
}
