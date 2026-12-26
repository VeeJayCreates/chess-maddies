// Puts everything the server needs in dist/: one JavaScript file, the migrations and the Dockerfile.
import { build } from 'esbuild';
import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));

export async function buildServer(out = path('dist')) {
  rmSync(out, { recursive: true, force: true });
  await build({
    entryPoints: [path('src/main.ts')],
    outfile: `${out}/server.mjs`,
    bundle: true,
    platform: 'node',
    target: 'node24',
    format: 'esm',
    sourcemap: 'inline',
    sourcesContent: false,
    // Optional native helpers of pg and ws, which work without them.
    external: ['pg-native', 'bufferutil', 'utf-8-validate'],
    // pg and ws are older-style modules, which expect require() to exist.
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
    logLevel: 'warning',
  });
  cpSync(path('migrations'), `${out}/migrations`, { recursive: true });
  cpSync(path('Dockerfile'), `${out}/Dockerfile`);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`Built ${await buildServer()}`);
