/**
 * @fileoverview The bundle's entry point: registers this build's Bench as
 * window.SparseMapVariants[VARIANT] for the page.
 */
goog.module('bench.main');

const Bench = goog.require('bench.Bench');

/** @define {string} */
const VARIANT = goog.define('bench.main.VARIANT', 'unknown');

if (!goog.global['SparseMapVariants']) {
  goog.global['SparseMapVariants'] = {};
}
/** @type {!Object<string, !Object<string, !Function>>} */ (goog.global['SparseMapVariants'])[VARIANT] = {
  'prepare': Bench.prepare,
  'run': Bench.run,
  'validate': Bench.validate,
  'newScenario': Bench.newScenario,
  'newRebuilds': Bench.newRebuilds,
  'keystroke': Bench.keystroke,
};
