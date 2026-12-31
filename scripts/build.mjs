import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'src');
const outDir = join(root, 'docs');

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

let html = readFileSync(join(srcDir, 'index.html'), 'utf8');
const css = readFileSync(join(srcDir, 'styles.css'), 'utf8');
const js = readFileSync(join(srcDir, 'app.js'), 'utf8');

function inlineOnce(source, needle, replacement) {
  if (!source.includes(needle)) {
    throw new Error(`index.html 中找不到需要内联的标记：${needle}`);
  }
  return source.replace(needle, () => replacement);
}

html = inlineOnce(
  html,
  '<link rel="stylesheet" href="styles.css">',
  `<style>\n${css.replace(/<\/style/gi, '<\\/style')}\n</style>`,
);

html = inlineOnce(
  html,
  '<script type="module" src="app.js"></script>',
  `<script type="module">\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>`,
);

writeFileSync(join(outDir, 'index.html'), html);

for (const file of ['manifest.webmanifest', 'sw.js']) {
  cpSync(join(srcDir, file), join(outDir, file));
}
cpSync(join(srcDir, 'icons'), join(outDir, 'icons'), { recursive: true });
writeFileSync(join(outDir, '.nojekyll'), '');

const kb = (Buffer.byteLength(html) / 1024).toFixed(1);
console.log(`Built docs/index.html (${kb} KB, CSS and JS inlined)`);
