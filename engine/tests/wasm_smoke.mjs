// Loads the built WebAssembly engine and checks that it draws.
// Run after ./engine/build-wasm.sh:  node engine/tests/wasm_smoke.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../../', import.meta.url);
const { default: createModule } = await import(new URL('lib/wasm/eigenplot_engine.mjs', root));
const engine = await createModule({
  wasmBinary: fs.readFileSync(new URL('lib/wasm/eigenplot_engine.wasm', root)),
});
engine._engine_init();

for (const expr of ['y = sin(x)', 'y = e^-x', 'x^2 + y^2 = 16', 'r = 3*cos(4*theta)', 'vec(-y, x)']) {
  const type = engine.ccall('engine_compile_equation', 'number', ['number', 'string'], [1, expr]);
  assert.ok(type > 0, `rejected: ${expr}`);
  const floats = engine._engine_sample_equation(1, -10, 10, -10, 10, 800, 600);
  assert.ok(floats > 0 && floats % 4 === 0, `no line segments: ${expr}`);
}
engine.ccall('engine_compile_equation', 'number', ['number', 'string'], [2, 'x^2']);
assert.equal(engine._engine_eval(2, 3, 0), 9);
assert.ok(engine.HEAPF64, 'features need HEAPF64');
console.log('WASM smoke test passed.');
