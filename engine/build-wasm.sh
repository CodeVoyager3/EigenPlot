#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

mkdir -p "${REPO_ROOT}/lib/wasm"

echo "[EigenPlot Engine] Compiling C++20 graphing engine to WebAssembly (SIMD128 + LTO)..."

emcc \
  "${SCRIPT_DIR}/src/parser.cpp" \
  "${SCRIPT_DIR}/src/vm.cpp" \
  "${SCRIPT_DIR}/src/implicit_quadtree.cpp" \
  "${SCRIPT_DIR}/src/vector_field.cpp" \
  "${SCRIPT_DIR}/src/wasm_api.cpp" \
  -I"${SCRIPT_DIR}/src" \
  -std=c++20 -O3 -flto -msimd128 -fno-exceptions -fno-rtti \
  -s WASM=1 \
  -s MODULARIZE=1 \
  -s EXPORT_ES6=1 \
  -s EXPORT_NAME="createEigenPlotModule" \
  -s ENVIRONMENT="web,worker" \
  -s ALLOW_MEMORY_GROWTH=1 \
  -s INITIAL_MEMORY=16777216 \
  -s EXPORTED_FUNCTIONS='["_engine_init","_engine_set_param","_engine_compile_equation","_engine_remove_equation","_engine_sample_equation","_engine_eval","_engine_get_vertex_buffer_ptr","_engine_compute_features","_engine_compute_intersections","_engine_get_feature_buffer_ptr","_malloc","_free"]' \
  -s EXPORTED_RUNTIME_METHODS='["ccall","cwrap","HEAPF32","HEAPF64"]' \
  -o "${REPO_ROOT}/lib/wasm/eigenplot_engine.mjs"

# Shipped with the app, so it must not depend on the executable bit
chmod 644 "${REPO_ROOT}/lib/wasm/eigenplot_engine.wasm"

echo "[EigenPlot Engine] Build complete:"
echo "  JS Glue : ${REPO_ROOT}/lib/wasm/eigenplot_engine.mjs"
echo "  WASM Bin: ${REPO_ROOT}/lib/wasm/eigenplot_engine.wasm"
