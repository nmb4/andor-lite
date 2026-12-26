import { cpSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const destination = join(root, 'dist');
rmSync(destination, { recursive: true, force: true });
mkdirSync(destination, { recursive: true });
for (const entry of ['index.html', 'styles.css', 'manifest.webmanifest', 'sw.js', 'src', 'assets']) {
  cpSync(join(root, entry), join(destination, entry), { recursive: true });
}
let files = 0;
let bytes = 0;
function visit(directory) {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) visit(path);
    else {
      files += 1;
      bytes += statSync(path).size;
    }
  }
}
visit(destination);
console.log(`Statischer Build: ${files} Dateien, ${(bytes / 1024).toFixed(1)} KiB in ${relative(root, destination)}/`);
