// Placeholder until ./engine/build-wasm.sh compiles the C++20 engine with Emscripten.
/**
 * @param {Record<string, unknown>} [options]
 * @returns {Promise<any>}
 */
export default async function createEigenPlotModule(options) {
  void options;
  throw new Error('EigenPlot WASM module not built yet. Run ./engine/build-wasm.sh');
}
