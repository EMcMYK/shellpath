// Bundles index.html + style.css + js/*.js into one self-contained file: dist/shellpath.html
// (Used for publishing as a single page. The source files work on their own too.)
const fs = require('fs');
const path = require('path');
const root = __dirname;
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const html = read('index.html');
const head = html.split('<!-- BUILD:HEAD-START -->')[1].split('<!-- BUILD:HEAD-END -->')[0]
  .replace('<link rel="stylesheet" href="style.css">', `<style>\n${read('style.css')}\n</style>`);
const body = html.split('<!-- BUILD:BODY-START -->')[1].split('<!-- BUILD:BODY-END -->')[0]
  .replace(/<script src="(js\/[^"]+)"><\/script>/g, (_, src) => `<script>\n${read(src).replace(/<\/script/g, '<\\/script')}\n</script>`);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'shellpath.html'), head.trim() + '\n' + body.trim() + '\n');
console.log('Wrote dist/shellpath.html');
