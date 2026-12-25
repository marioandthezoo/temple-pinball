import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { type Plugin, defineConfig, type UserConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

type Bundle = Record<string, { type: 'asset'; source: string | Uint8Array } | { type: 'chunk'; code: string }>;

/**
 * Content-Security-Policy for the built page: it may only run and load its own
 * files. Added at build time because the dev server needs inline styles. The
 * single-file build inlines its script and style, so those are allowed by hash.
 */
function contentSecurityPolicy(single: boolean): Plugin {
  return {
    name: 'pinball-csp',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const page = (bundle as unknown as Bundle)['index.html'];
        if (page?.type !== 'asset') this.error('index.html is missing from the build');
        const html = String(page.source);
        const hashes = (tag: string): string => {
          const found = [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => m[1]).filter(Boolean);
          if (single && !found.length) this.error(`No inlined <${tag}> found to hash`);
          return found.map((code) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`).join(' ');
        };
        const own = (tag: string) => (single ? hashes(tag) : "'self'");
        const policy = [
          "default-src 'none'",
          `script-src ${own('script')}`,
          `style-src ${own('style')}`,
          "img-src 'self' data:",
          "manifest-src 'self'",
          "worker-src 'self'",
          "connect-src 'self'",
          "base-uri 'none'",
          "form-action 'none'",
        ].join('; ');
        const charset = '<meta charset="UTF-8" />';
        if (!html.includes(charset)) this.error('No charset tag to put the policy after');
        page.source = html.replace(charset, () => `${charset}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`);
      },
    },
  };
}

/** Writes sw.js with this build's file list and a version made from their contents. */
function serviceWorker(): Plugin {
  return {
    name: 'pinball-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const hash = createHash('sha256');
        const files: string[] = [];
        for (const [name, item] of Object.entries(bundle as unknown as Bundle).sort(([a], [b]) => (a < b ? -1 : 1))) {
          // The page is stored as './': some hosts redirect /index.html there, and
          // browsers refuse a redirected copy for a page load.
          files.push(name === 'index.html' ? './' : `./${name}`);
          hash.update(name).update(item.type === 'chunk' ? item.code : item.source);
        }
        const root = join(import.meta.dirname, 'public');
        for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
          if (!entry.isFile() || entry.name.startsWith('.')) continue;
          const path = join(entry.parentPath, entry.name);
          files.push(`./${relative(root, path).split(sep).join('/')}`);
          hash.update(readFileSync(path));
        }
        const template = readFileSync(join(import.meta.dirname, 'src/sw.js'), 'utf8');
        hash.update(template);
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: template.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__ASSETS__', JSON.stringify(files)),
        });
      },
    },
  };
}

// `npm run build` emits a normal multi-file build in dist/ (used by Capacitor
// and web hosting). `npm run build:single` inlines everything into one
// index.html that runs by double-clicking it, no server needed.
// The dev server listens on this computer only; do not add --host on a network
// you don't control.
export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    base: './',
    plugins: single ? [viteSingleFile(), contentSecurityPolicy(true)] : [contentSecurityPolicy(false), serviceWorker()],
    build: {
      target: 'es2020',
      outDir: single ? 'dist-single' : 'dist',
    },
    server: { port: 5191 },
    test: {
      environment: 'node',
      include: ['tests/**/*.test.ts'],
    },
  } as UserConfig;
});
