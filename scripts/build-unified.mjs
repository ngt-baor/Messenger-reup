import fs from 'node:fs';
import { builtinModules } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'dist-app');

const nodeExternals = [
  'electron',
  'electron-updater',
  ...builtinModules,
  ...builtinModules.map((m) => `node:${m}`),
];

function pureNdarray() {
  const replacement = path.join(rootDir, 'src/ux-revamp/bgremoval/ndarray.ts');
  const call = '__toESM(require_ndarray())';
  return {
    name: 'mui-pure-ndarray',
    transform(code, id) {
      if (!id.includes('@imgly/background-removal') || !code.includes(call)) return null;
      const uses = code.split(call).length - 1;
      if (uses !== 4) {
        throw new Error(
          `Expected 4 uses of ndarray in the background-removal library, found ${uses}`,
        );
      }
      return `import { ndarray as __muiNdarray } from ${JSON.stringify(replacement)};\n${code.replaceAll(call, '{ default: __muiNdarray }')}`;
    },
  };
}

function writeModelResources(uxDir) {
  const model = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'src/ux-revamp/bgremoval/model.json'), 'utf8'),
  );
  const empty = { hash: 'empty', name: 'empty.bin', offsets: [0, 0] };
  const resources = {
    '/onnxruntime-web/ort-wasm-simd-threaded.wasm': {
      size: 0,
      mime: 'application/wasm',
      chunks: [empty],
    },
    '/onnxruntime-web/ort-wasm-simd-threaded.mjs': {
      size: 0,
      mime: 'text/javascript',
      chunks: [empty],
    },
    [model.key]: {
      size: model.size,
      mime: model.mime,
      chunks: model.chunks.map((c) => ({
        hash: c.hash,
        name: new URL(c.hash, model.base).toString(),
        offsets: c.offsets,
      })),
    },
  };
  const dir = path.join(uxDir, 'bg');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'resources.json'), JSON.stringify(resources));
  fs.writeFileSync(path.join(dir, 'empty.bin'), '');
}

async function buildUnifiedApp() {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  // 1. Main Process (CommonJS)
  await build({
    configFile: false,
    root: rootDir,
    build: {
      outDir: path.join(outDir, 'main'),
      emptyOutDir: false,
      target: 'node20',
      ssr: true,
      lib: {
        entry: path.join(rootDir, 'src/main/index.ts'),
        formats: ['cjs'],
        fileName: () => 'index.js',
      },
      rollupOptions: {
        external: nodeExternals,
        output: { entryFileNames: 'index.js' },
      },
    },
  });

  // 2. Preload Scripts (CommonJS)
  const preloadEntries = ['shellPreload', 'servicePreload', 'bgWorkerPreload'];
  for (const name of preloadEntries) {
    await build({
      configFile: false,
      root: rootDir,
      build: {
        outDir: path.join(outDir, 'preload'),
        emptyOutDir: false,
        target: 'node20',
        ssr: true,
        lib: {
          entry: path.join(rootDir, `src/preload/${name}.ts`),
          formats: ['cjs'],
          fileName: () => `${name}.js`,
        },
        rollupOptions: {
          external: nodeExternals,
          output: { entryFileNames: `${name}.js` },
        },
      },
    });
  }

  // 3. Shell UI
  const shellDir = path.join(outDir, 'shell');
  fs.mkdirSync(shellDir, { recursive: true });
  fs.copyFileSync(path.join(rootDir, 'src/shell/index.html'), path.join(shellDir, 'index.html'));
  fs.copyFileSync(path.join(rootDir, 'src/shell/shell.css'), path.join(shellDir, 'shell.css'));
  await build({
    configFile: false,
    root: rootDir,
    build: {
      outDir: shellDir,
      emptyOutDir: false,
      lib: {
        entry: path.join(rootDir, 'src/shell/shellRenderer.ts'),
        name: 'MessengerShell',
        formats: ['iife'],
        fileName: () => 'shellRenderer.js',
      },
      rollupOptions: { output: { entryFileNames: 'shellRenderer.js' } },
    },
  });

  // 4. Unified Settings UI (Preact)
  const settingsDir = path.join(outDir, 'settings');
  fs.mkdirSync(settingsDir, { recursive: true });
  fs.copyFileSync(
    path.join(rootDir, 'src/settings/settings.html'),
    path.join(settingsDir, 'settings.html'),
  );
  fs.copyFileSync(
    path.join(rootDir, 'src/settings/settings.css'),
    path.join(settingsDir, 'settings.css'),
  );
  await build({
    configFile: false,
    root: rootDir,
    esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
    build: {
      outDir: settingsDir,
      emptyOutDir: false,
      lib: {
        entry: path.join(rootDir, 'src/settings/settingsRenderer.tsx'),
        name: 'MessengerSettings',
        formats: ['iife'],
        fileName: () => 'settingsRenderer.js',
      },
      rollupOptions: { output: { entryFileNames: 'settingsRenderer.js' } },
    },
  });

  // 5. UX Revamp Injectable Bundles
  const uxDir = path.join(outDir, 'ux-revamp');
  fs.mkdirSync(uxDir, { recursive: true });
  await build({
    configFile: false,
    root: rootDir,
    build: {
      outDir: uxDir,
      emptyOutDir: false,
      lib: {
        entry: path.join(rootDir, 'src/ux-revamp/content/routeBridgeMain.ts'),
        name: 'MessengerUIPlusRouteBridge',
        formats: ['iife'],
        fileName: () => 'route-bridge.js',
      },
      rollupOptions: { output: { extend: true, entryFileNames: 'route-bridge.js' } },
    },
  });

  await build({
    configFile: false,
    root: rootDir,
    esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
    build: {
      outDir: uxDir,
      emptyOutDir: false,
      lib: {
        entry: path.join(rootDir, 'src/ux-revamp/content/index.ts'),
        name: 'MessengerUIPlusContent',
        formats: ['iife'],
        fileName: () => 'ux-revamp.js',
      },
      rollupOptions: { output: { extend: true, entryFileNames: 'ux-revamp.js' } },
    },
  });

  // 6. Hidden AI Background Removal Worker
  await build({
    configFile: false,
    root: rootDir,
    plugins: [pureNdarray()],
    resolve: {
      alias: [
        {
          find: /^onnxruntime-web(\/webgpu|\/wasm)?$/,
          replacement: path.join(rootDir, 'node_modules/onnxruntime-web/dist/ort.wasm.min.mjs'),
        },
      ],
    },
    build: {
      outDir: uxDir,
      emptyOutDir: false,
      target: 'es2022',
      rollupOptions: {
        input: { offscreen: path.join(rootDir, 'src/ux-revamp/bgremoval/offscreen.ts') },
        output: {
          format: 'es',
          inlineDynamicImports: true,
          entryFileNames: 'offscreen.js',
        },
      },
    },
  });

  fs.copyFileSync(
    path.join(rootDir, 'src/ux-revamp/bgremoval/offscreen.html'),
    path.join(uxDir, 'offscreen.html'),
  );
  const ortDist = path.join(rootDir, 'node_modules/onnxruntime-web/dist');
  fs.mkdirSync(path.join(uxDir, 'ort'), { recursive: true });
  for (const file of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
    fs.copyFileSync(path.join(ortDist, file), path.join(uxDir, 'ort', file));
  }
  writeModelResources(uxDir);

  console.log('\nBuilt unified app into dist-app/ successfully.');
}

buildUnifiedApp().catch((err) => {
  console.error(err);
  process.exit(1);
});
