// Genera imatges SVG d'exemple (panorames "360" i fotos) per als punts de la demo.
// Contingut il·lustratiu: cal substituir-lo per fotografia/vídeo real de cada element.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', 'public', 'media');
mkdirSync(join(ROOT, 'panoramas'), { recursive: true });
mkdirSync(join(ROOT, 'photos'), { recursive: true });

const POINTS = [
  { code: 'psm-esglesia', name: 'Església de Santa Maria', emoji: '⛪', sky: ['#2b3a67', '#e0a458'], hill: ['#1f2a44', '#2c3a5c'], accent: '#e8c07d' },
  { code: 'psm-castell', name: 'Restes del Castell', emoji: '🏯', sky: ['#3a2a3f', '#d97b4f'], hill: ['#241a2b', '#3a2a3f'], accent: '#f0955c' },
  { code: 'psm-portal', name: 'Portal de la Muralla', emoji: '🧱', sky: ['#1c3d4a', '#7fc7d9'], hill: ['#123038', '#1c4a56'], accent: '#bfe6ee' },
  { code: 'psm-font', name: 'Font Vella', emoji: '⛲', sky: ['#123a33', '#4fae8d'], hill: ['#0d2b26', '#164a3f'], accent: '#8fe3c4' },
  { code: 'psm-placa', name: 'Plaça Major', emoji: '🏛️', sky: ['#3f2d1a', '#e3a13d'], hill: ['#2a1e12', '#41301c'], accent: '#f2c869' },
  { code: 'psm-moli', name: 'Antic Molí', emoji: '🌾', sky: ['#3a3418', '#d9b34f'], hill: ['#26220f', '#3a3418'], accent: '#e8d17a' },
];

function panoramaSVG({ name, emoji, sky, hill, accent }) {
  const W = 2200, H = 900;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${sky[0]}"/>
      <stop offset="1" stop-color="${sky[1]}"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  <circle cx="${W * 0.82}" cy="${H * 0.22}" r="70" fill="${accent}" opacity="0.85"/>
  ${Array.from({ length: 14 }).map((_, i) => {
    const cx = (i / 13) * W;
    const r = 160 + (i % 3) * 40;
    return `<ellipse cx="${cx}" cy="${H * 0.72}" rx="${r}" ry="${r * 0.4}" fill="${hill[0]}" opacity="0.6"/>`;
  }).join('')}
  ${Array.from({ length: 10 }).map((_, i) => {
    const cx = ((i + 0.5) / 10) * W;
    const r = 130 + (i % 4) * 30;
    return `<ellipse cx="${cx}" cy="${H * 0.8}" rx="${r}" ry="${r * 0.38}" fill="${hill[1]}" opacity="0.85"/>`;
  }).join('')}
  <rect x="${W / 2 - 130}" y="${H * 0.5}" width="260" height="${H * 0.32}" rx="10" fill="${accent}" opacity="0.18"/>
  <text x="${W / 2}" y="${H * 0.62}" font-size="220" text-anchor="middle" dominant-baseline="middle">${emoji}</text>
  <text x="${W / 2}" y="${H * 0.86}" font-size="46" font-family="sans-serif" font-weight="700" fill="#ffffff" text-anchor="middle" opacity="0.92">${name}</text>
  <text x="${W / 2}" y="${H * 0.93}" font-size="26" font-family="sans-serif" fill="#ffffff" text-anchor="middle" opacity="0.7">IMATGE 360 D'EXEMPLE · A SUBSTITUIR PER CONTINGUT REAL</text>
</svg>`;
}

function photoSVG({ name, emoji, sky, hill, accent }, variant) {
  const W = 900, H = 700;
  const flip = variant === 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="sky2" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${flip ? sky[1] : sky[0]}"/>
      <stop offset="1" stop-color="${flip ? sky[0] : sky[1]}"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#sky2)"/>
  <ellipse cx="${W * (flip ? 0.3 : 0.7)}" cy="${H * 0.78}" rx="380" ry="160" fill="${hill[0]}" opacity="0.7"/>
  <ellipse cx="${W * (flip ? 0.7 : 0.3)}" cy="${H * 0.85}" rx="300" ry="120" fill="${hill[1]}" opacity="0.9"/>
  <text x="${W / 2}" y="${H * 0.5}" font-size="200" text-anchor="middle" dominant-baseline="middle">${emoji}</text>
  <text x="${W / 2}" y="${H * 0.94}" font-size="24" font-family="sans-serif" fill="#ffffff" text-anchor="middle" opacity="0.75">FOTO D'EXEMPLE · ${name}</text>
</svg>`;
}

for (const p of POINTS) {
  writeFileSync(join(ROOT, 'panoramas', `${p.code}.svg`), panoramaSVG(p));
  writeFileSync(join(ROOT, 'photos', `${p.code}-1.svg`), photoSVG(p, 1));
  writeFileSync(join(ROOT, 'photos', `${p.code}-2.svg`), photoSVG(p, 2));
}

console.log(`✔ Generades ${POINTS.length * 3} imatges d'exemple a public/media/`);
