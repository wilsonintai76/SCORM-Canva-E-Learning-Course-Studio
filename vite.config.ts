import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {readFileSync} from 'fs';
import {defineConfig} from 'vite';

const pkg = JSON.parse(readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')) as {
  version?: string;
};

export default defineConfig(() => {
  return {
    // Relative asset URLs so the build also loads from file:// inside the Electron bundle.
    base: './',
    plugins: [react(), tailwindcss()],
    define: {
      // Single source of truth: the version in package.json drives the UI, the installer
      // filename and the banner written into exported SCORM packages.
      __APP_VERSION__: JSON.stringify(pkg.version ?? '0.0.0-dev'),
      __APP_BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // Set DISABLE_HMR=true to stop the dev server watching files.
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
