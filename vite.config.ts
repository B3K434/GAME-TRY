import fs from 'fs';
import path from 'path';
import {defineConfig, Plugin} from 'vite';

const THREE_CDN_BASE = 'https://cdn.jsdelivr.net/npm/three@0.160.0';

function threeImportMapPlugin(): Plugin {
  let isBuild = false;
  return {
    name: 'three-cdn-importmap',
    enforce: 'pre',
    configResolved(config) {
      isBuild = config.command === 'build';
    },
    resolveId(source) {
      if (source === 'three') {
        return {
          id: isBuild ? 'three' : `${THREE_CDN_BASE}/build/three.module.js`,
          external: true,
        };
      }
      if (source.startsWith('three/addons/')) {
        const subpath = source.slice('three/addons/'.length);
        return {
          id: isBuild ? source : `${THREE_CDN_BASE}/examples/jsm/${subpath}`,
          external: true,
        };
      }
      return null;
    },
  };
}

function copyRootEsModulesToDist(): Plugin {
  return {
    name: 'copy-root-es-modules',
    apply: 'build',
    closeBundle(error?: Error) {
      if (error) return;
      const distDir = path.resolve(__dirname, 'dist');
      if (!fs.existsSync(distDir)) return;
      const rootModules = [
        'settings.js',
        'audio.js',
        'player.js',
        'obstacles.js',
        'levels.js',
        'ui.js',
        'main.js',
      ];
      for (const file of rootModules) {
        const srcPath = path.resolve(__dirname, file);
        if (fs.existsSync(srcPath)) {
          fs.copyFileSync(srcPath, path.resolve(distDir, file));
        }
      }
      const assetsSrc = path.resolve(__dirname, 'assets');
      if (fs.existsSync(assetsSrc)) {
        fs.cpSync(assetsSrc, path.resolve(distDir, 'assets'), {
          recursive: true,
          force: true,
        });
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [threeImportMapPlugin(), copyRootEsModulesToDist()],
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
