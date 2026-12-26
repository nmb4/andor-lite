export const PALETTE = Object.freeze({
  k: '#17202b',
  K: '#0b1118',
  w: '#f4ecd8',
  s: '#d9a066',
  S: '#f2c48d',
  h: '#5b352b',
  b: '#376b8c',
  B: '#63b4c7',
  g: '#e7c46a',
  G: '#fff0a6',
  r: '#a94442',
  R: '#e06b5d',
  n: '#6e353d',
  e: '#47745a',
  E: '#78a95c',
  l: '#b7d97a',
  p: '#65507f',
  P: '#a87bc2',
  o: '#a85d38',
  O: '#d98a4b',
  m: '#8b98a5',
  M: '#d4dde2',
  d: '#343d4b',
  D: '#596575',
  t: '#275b78',
  T: '#4b9bad',
  c: '#6b4f3a',
  C: '#a8804f'
});

export const SPRITE_MAPS = Object.freeze({
  ardan: [
    '................',
    '......kkkk......',
    '.....khhhhk.....',
    '....khsssshk....',
    '....khswsshk....',
    '.....kssssk.....',
    '....kkbbbbkk....',
    '...kbbBbbbbkk...',
    '..ksbbBbbbbmsk..',
    '..kskbbbbbbmsk..',
    '....kbbbbbbkm...',
    '....kbbkkbbkm...',
    '....kmmkkmmk....',
    '....kmmkkmmk....',
    '...kkmmkkmmkk...',
    '................'
  ],
  lyra: [
    '................',
    '......kkkk......',
    '.....keeeek.....',
    '....keEssEek....',
    '....keswssEk....',
    '.....kssssk..k..',
    '....kkeeeekk.k..',
    '...keEeeeee.kk..',
    '..kskeeeeee.kkk.',
    '..kskeeeeee.kmk.',
    '....keeeeee.kmk.',
    '....kee.kk.eek..',
    '....kddkkddk....',
    '....kddkkddk....',
    '...kkddkkddkk...',
    '................'
  ],
  raider: [
    '................',
    '......kkkk......',
    '.....knnnnk.....',
    '....knrssrnk....',
    '....knswwsnk....',
    '.....kssssk.....',
    '....kkrrrrkk....',
    '...krrRrrrrrk...',
    '..ksrrRrrrrmsk..',
    '..kskrrrrrrmsk..',
    '....krrrrrrrk...',
    '....krrkkrrk....',
    '....kddkkddk....',
    '....kddkkddk....',
    '...kkddkkddkk...',
    '................'
  ],
  brute: [
    '.....kkkkkk.....',
    '....koooooook...',
    '...koOssssOook..',
    '...koswsswsok...',
    '....kossssok....',
    '..kkkooooookkk..',
    '.kOooooooooooOk.',
    'kOookooooo.kooOk',
    'koskooooooo.ksok',
    'koskooooooo.ksok',
    '.kkkooooooookkk.',
    '...koooooooook..',
    '...kdddkkdddk...',
    '...kdddkkdddk...',
    '..kkdddkkdddkk..',
    '................'
  ],
  hexer: [
    '................',
    '......kkkk...g..',
    '.....kppppk..g..',
    '....kpsssspk.g..',
    '....kpswsspk.g..',
    '.....kssssk..g..',
    '....kkppppkk.g..',
    '...kpPppppppk...',
    '..kskpPpppppkk..',
    '..kskpppppppkg..',
    '....kpppppppkg..',
    '....kppkkppk.g..',
    '....kddkkddk.g..',
    '....kddkkddk....',
    '...kkddkkddkk...',
    '................'
  ],
  boss: [
    '..k..........k..',
    '..kk...kk...kk..',
    '...kkkknnkkkk...',
    '....knnnnnnk....',
    '...knRsnnsRnk...',
    '...knswwwwsnk...',
    '....knssssnk....',
    '..kkknnnnnnkkk..',
    '.kRrknnnnnnkRrk.',
    'kRrknnnnnnnnkRrk',
    'kskknnnnnnnnkksk',
    '.kkknnnkk.nnnkk.',
    '...kdddkkdddk...',
    '...kdddkkdddk...',
    '..kkdddkkdddkk..',
    '................'
  ],
  shard: [
    '.......gg.......',
    '......gGGg......',
    '......gGGg......',
    '.....gGGGGg.....',
    '.....gGwwGg.....',
    '....gGGwwGGg....',
    '....gGGwwGGg....',
    '...gGGGwwGGGg...',
    '...gGGGGGGGGg...',
    '....gGGGGGGg....',
    '....gGGGGGGg....',
    '.....gGGGGg.....',
    '.....gGGGGg.....',
    '......gGGg......',
    '......gggg......',
    '................'
  ],
  castle: [
    '..kk..kkkk..kk..',
    '.kMMk.kMMk.kMMk.',
    '.kMmk.kMmk.kMmk.',
    '.kMMkkkMMkkkMMk.',
    '.kMMMMMMMMMMMMk.',
    '.kMmmmmmmmmmmMk.',
    '.kMmKKKKKKKKmMk.',
    '.kMmKccKKccKmMk.',
    '.kMmKcCKKCcKmMk.',
    '.kMmKccKKccKmMk.',
    '.kMmKKKKKKKKmMk.',
    '.kMmmmmmmmmmmMk.',
    '.kMMMMMMMMMMMMk.',
    '.kkkkkkkkkkkkkk.',
    '................',
    '................'
  ]
});

const cache = new Map();

export function spritePixels(name) {
  const rows = SPRITE_MAPS[name];
  if (!rows) throw new Error(`Unbekanntes Sprite: ${name}`);
  return rows.map(row => [...row].map(pixel => pixel === '.' ? null : PALETTE[pixel] || pixel));
}

export function createSpriteCanvas(name, scale = 4) {
  const cacheKey = `${name}:${scale}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);
  const pixels = spritePixels(name);
  const canvas = document.createElement('canvas');
  canvas.width = 16 * scale;
  canvas.height = 16 * scale;
  const context = canvas.getContext('2d');
  context.imageSmoothingEnabled = false;
  pixels.forEach((row, y) => row.forEach((color, x) => {
    if (!color) return;
    context.fillStyle = color;
    context.fillRect(x * scale, y * scale, scale, scale);
  }));
  cache.set(cacheKey, canvas);
  return canvas;
}

export function drawSprite(context, name, x, y, scale = 4, flip = false, alpha = 1) {
  const sprite = createSpriteCanvas(name, scale);
  context.save();
  context.globalAlpha = alpha;
  context.imageSmoothingEnabled = false;
  if (flip) {
    context.translate(x + sprite.width, y);
    context.scale(-1, 1);
    context.drawImage(sprite, 0, 0);
  } else {
    context.drawImage(sprite, x, y);
  }
  context.restore();
}

export function drawPortrait(canvas, name) {
  const context = canvas.getContext('2d');
  const scale = Math.max(1, Math.floor(canvas.width / 16));
  context.imageSmoothingEnabled = false;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = name === 'lyra' ? '#294c3d' : '#293e55';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#ffffff0d';
  for (let y = 0; y < canvas.height; y += 8) {
    for (let x = (y / 8) % 2 ? 4 : 0; x < canvas.width; x += 8) context.fillRect(x, y, 4, 4);
  }
  const sprite = createSpriteCanvas(name, scale);
  context.drawImage(sprite, Math.floor((canvas.width - sprite.width) / 2), Math.floor((canvas.height - sprite.height) / 2));
}
