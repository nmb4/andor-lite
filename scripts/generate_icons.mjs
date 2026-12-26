import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { spritePixels } from '../src/sprites.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const output = join(root, 'assets');
mkdirSync(output, { recursive: true });

const crcTable = Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  return crc >>> 0;
});

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const name = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, checksum]);
}

function png(size, pixelAt) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x += 1) {
      const [red, green, blue, alpha] = pixelAt(x, y);
      const offset = row + 1 + x * 4;
      raw[offset] = red;
      raw[offset + 1] = green;
      raw[offset + 2] = blue;
      raw[offset + 3] = alpha;
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function rgba(hex) {
  return [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16)).concat(255);
}

const pixels = spritePixels('castle');
const background = rgba('#101720');
const border = rgba('#e7c46a');
const shadow = rgba('#080d13');

for (const size of [192, 512]) {
  const scale = size / 16;
  const image = png(size, (x, y) => {
    const px = Math.floor(x / scale);
    const py = Math.floor(y / scale);
    if (px === 0 || py === 0 || px === 15 || py === 15) return border;
    if (px === 1 || py === 1 || px === 14 || py === 14) return shadow;
    return pixels[py][px] ? rgba(pixels[py][px]) : background;
  });
  writeFileSync(join(output, `icon-${size}.png`), image);
}

const rectangles = [];
pixels.forEach((row, y) => row.forEach((color, x) => {
  if (color) rectangles.push(`<rect x="${x * 4}" y="${y * 4}" width="4" height="4" fill="${color}"/>`);
}));
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" shape-rendering="crispEdges"><rect width="64" height="64" fill="#101720"/><path d="M0 0h64v4H0zM0 60h64v4H0zM0 0h4v64H0zM60 0h4v64h-4z" fill="#e7c46a"/>${rectangles.join('')}</svg>\n`;
writeFileSync(join(output, 'icon.svg'), svg);
console.log('Pixel-Icons erzeugt: 192 px, 512 px und SVG.');
