// Genera las ilustraciones WebP de los productos (public/images/products) a partir de SVG propios.
// Uso: npm run images. Las imágenes resultantes se versionan; este script solo hace falta si cambian.
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const out = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'public',
  'images',
  'products',
);
const INK = '#2C2A29';
const W = 960;
const H = 720;

const scene = (bg, accent, art) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${bg}"/>
  <circle cx="760" cy="150" r="210" fill="${accent}" opacity=".55"/>
  <circle cx="170" cy="620" r="150" fill="#fff" opacity=".35"/>
  <ellipse cx="480" cy="618" rx="250" ry="26" fill="${INK}" opacity=".12"/>
  <g stroke="${INK}" stroke-width="10" stroke-linejoin="round" stroke-linecap="round">${art}</g>
</svg>`;

const products = {
  'molino-manual': scene(
    '#B0F2AE',
    '#DFFF61',
    `<rect x="380" y="300" width="200" height="310" rx="28" fill="#FAFAFA"/>
     <rect x="380" y="420" width="200" height="40" fill="#99D1FC"/>
     <path d="M400 300 L420 240 H540 L560 300 Z" fill="#FAFAFA"/>
     <rect x="465" y="170" width="30" height="72" fill="${INK}"/>
     <path d="M480 175 H640" fill="none"/>
     <circle cx="660" cy="175" r="30" fill="#DFFF61"/>
     <path d="M430 520 h100 M430 560 h100" fill="none" opacity=".4"/>`,
  ),
  'prensa-francesa': scene(
    '#99D1FC',
    '#B0F2AE',
    `<rect x="370" y="250" width="210" height="350" rx="22" fill="#FAFAFA"/>
     <rect x="370" y="400" width="210" height="200" rx="22" fill="#8B5E3C"/>
     <path d="M580 300 C680 300 680 520 580 520" fill="none"/>
     <rect x="355" y="220" width="240" height="40" rx="12" fill="${INK}"/>
     <path d="M475 220 V150" fill="none"/>
     <circle cx="475" cy="140" r="18" fill="#DFFF61"/>
     <path d="M380 330 H570" fill="none" opacity=".5"/>`,
  ),
  'hervidor-cisne': scene(
    '#DFFF61',
    '#99D1FC',
    `<path d="M360 600 C340 470 370 360 480 340 C590 360 620 470 600 600 Z" fill="#FAFAFA"/>
     <path d="M365 455 C300 420 270 330 230 290" fill="none" stroke-width="16"/>
     <path d="M600 430 C690 410 700 520 620 545" fill="none"/>
     <ellipse cx="480" cy="342" rx="70" ry="16" fill="${INK}"/>
     <circle cx="480" cy="312" r="16" fill="#B0F2AE"/>
     <path d="M380 560 H580" fill="none" opacity=".4"/>`,
  ),
  'gotero-v60': scene(
    '#FAFAFA',
    '#B0F2AE',
    `<path d="M330 300 H630 L520 470 H440 Z" fill="#B0F2AE"/>
     <path d="M380 330 L470 460 M440 330 L480 455 M520 330 L490 455 M580 330 L500 460" fill="none" opacity=".35"/>
     <rect x="400" y="470" width="160" height="26" rx="8" fill="${INK}"/>
     <path d="M400 500 H560 L545 610 H415 Z" fill="#99D1FC"/>
     <path d="M630 330 C690 330 690 410 610 420" fill="none"/>
     <path d="M480 230 C460 250 500 260 480 280" fill="none" opacity=".5"/>`,
  ),
  'bascula-temporizador': scene(
    '#B0F2AE',
    '#99D1FC',
    `<rect x="290" y="470" width="380" height="120" rx="26" fill="#FAFAFA"/>
     <rect x="330" y="500" width="150" height="60" rx="10" fill="${INK}"/>
     <text x="405" y="542" font-family="Menlo, monospace" font-size="34" font-weight="700" fill="#DFFF61" stroke="none" text-anchor="middle">18.0</text>
     <circle cx="560" cy="530" r="20" fill="#DFFF61"/>
     <circle cx="620" cy="530" r="20" fill="#99D1FC"/>
     <path d="M400 470 V400 H560 V470" fill="#FAFAFA"/>
     <path d="M430 400 C430 340 530 340 530 400" fill="#8B5E3C"/>`,
  ),
};

await mkdir(out, { recursive: true });
for (const [name, svg] of Object.entries(products)) {
  const file = join(out, `${name}.webp`);
  const info = await sharp(Buffer.from(svg))
    .resize(W, H)
    .webp({ quality: 82 })
    .toFile(file);
  console.log(
    `${name}.webp · ${info.width}×${info.height} · ${(info.size / 1024).toFixed(1)} KB`,
  );
}
