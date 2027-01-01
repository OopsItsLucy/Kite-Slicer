// Only built-in values pass through these getters. Printer, material,
// file and profile names in journal rows are always shown verbatim.
import { labels, lx } from './language.mjs'
import { jobStates as statuses } from '../core/ledger.mjs'
import {
  issues as reasons,
  stages as phases,
  verdicts as outcomes,
  recommendations as advice,
  coverageLabels as coverage,
  ratings as stars,
} from '../core/journal.mjs'
import { dimensions as categories } from '../core/journal-report.mjs'

export const jobStates = labels(statuses)
export const issues = labels(reasons)
export const stages = labels(phases)
export const verdicts = labels(outcomes)
export const recommendations = labels(advice)
export const coverageLabels = labels(coverage)
export const ratings = labels(stars)
export const dimensions = labels(categories)
export const groupLabel = (group, dimension) =>
  group.unclassified && ['material', 'process'].includes(dimension) ? lx(group.label) : group.label
