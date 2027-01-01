import { bounds } from './options.mjs'
// Study plates are independent copies. Their explicit settings must obey the
// normal editor limits, including for upstream presets with a thick first layer.
export function studyHeight(meta, profile) {
  const layer = Number(profile.layer_height) || 0.2
  const before = Number(profile.initial_layer_print_height) || layer
  const [low, high] = bounds({ key: 'initial_layer_print_height' }, meta)
  const fits = (value) => Number.isFinite(value) && value >= low - 1e-8 && value <= high + 1e-8
  if (fits(before)) return { layer, first: before, adjusted: false, before }
  if (!fits(layer)) throw Error('Für diese Vorlage eine passende Höhe der ersten Schicht wählen.')
  return { layer, first: layer, adjusted: true, before }
}
