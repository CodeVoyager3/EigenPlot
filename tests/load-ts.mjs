// Lets plain `node` run the app's TypeScript modules: resolves "@/..." and strips types.
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (!specifier.startsWith('@/')) return next(specifier, context);
    const base = new URL(specifier.slice(2), root);
    const file = ['', '.ts', '.tsx'].map((ext) => new URL(base.href + ext)).find((u) => fs.existsSync(u));
    return { url: file.href, shortCircuit: true };
  },
  load(url, context, next) {
    if (!url.endsWith('.ts')) return next(url, context);
    const source = fs.readFileSync(fileURLToPath(url), 'utf8');
    return { format: 'module', source: stripTypeScriptTypes(source, { mode: 'transform' }), shortCircuit: true };
  },
});
