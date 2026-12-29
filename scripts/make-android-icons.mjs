/* Generates the brand-new IRVORA octagonal crest + ascending prism artwork
   and renders crisp icons for PWA (192/512/apple-touch), assets-src, and
   all Android launcher mipmap densities + portrait/landscape splash screens. */
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const NAVY = "#050816";
const RES = "android/app/src/main/res";

const ICON_SVG = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <radialGradient id="bg" cx="50%" cy="45%" r="60%">
      <stop offset="0%" stop-color="#112152"/>
      <stop offset="65%" stop-color="#070c1f"/>
      <stop offset="100%" stop-color="#050816"/>
    </radialGradient>
    <linearGradient id="g" x1="160" y1="160" x2="864" y2="864" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#00e5ff"/>
      <stop offset="50%" stop-color="#3b82f6"/>
      <stop offset="100%" stop-color="#8b5cf6"/>
    </linearGradient>
    <linearGradient id="a" x1="360" y1="240" x2="664" y2="780" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#22d3ee"/>
      <stop offset="100%" stop-color="#a855f7"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <polygon points="340,112 684,112 912,340 912,684 684,912 340,912 112,684 112,340"
           fill="#070c1f" stroke="url(#g)" stroke-width="40" stroke-linejoin="round"/>
  <polygon points="376,184 648,184 840,376 840,648 648,840 376,840 184,648 184,376"
           fill="none" stroke="#182757" stroke-width="18" stroke-linejoin="round"/>
  <path d="M512 280 L512 752" stroke="url(#a)" stroke-width="78" stroke-linecap="round"/>
  <path d="M324 396 L512 688 L700 396" fill="none" stroke="url(#g)" stroke-width="68" stroke-linecap="round" stroke-linejoin="round"/>
  <polygon points="512,188 574,250 512,312 450,250" fill="#ff9f1c"/>
</svg>`);

fs.mkdirSync("assets-src", { recursive: true });
await sharp(ICON_SVG).png().toFile("assets-src/icon-source.png");
const srcBuf = fs.readFileSync("assets-src/icon-source.png");

// PWA & iOS Safari web icons
fs.mkdirSync("public/icons", { recursive: true });
await sharp(srcBuf).resize(192, 192).png().toFile("public/icons/icon-192.png");
await sharp(srcBuf).resize(512, 512).png().toFile("public/icons/icon-512.png");
await sharp(srcBuf).resize(180, 180).png().toFile("public/icons/apple-touch-icon.png");

// Android launcher icons (legacy + adaptive foreground)
async function launcher(size, out) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sharp(srcBuf).resize(size, size, { fit: "cover" }).png().toFile(out);
}

const densities = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
for (const [d, s] of Object.entries(densities)) {
  await launcher(s, `${RES}/mipmap-${d}/ic_launcher.png`);
  await launcher(s, `${RES}/mipmap-${d}/ic_launcher_round.png`);
  const fg = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 }[d];
  await launcher(fg, `${RES}/mipmap-${d}/ic_launcher_foreground.png`);
}

fs.mkdirSync(`${RES}/values`, { recursive: true });
fs.writeFileSync(`${RES}/values/ic_launcher_background.xml`, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${NAVY}</color>\n</resources>\n`);

async function splash(w, h, out) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const logoSize = Math.round(Math.min(w, h) * 0.38);
  const logo = await sharp(srcBuf).resize(logoSize, logoSize, { fit: "cover" }).png().toBuffer();
  const labelSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
      <rect width="100%" height="100%" fill="${NAVY}"/>
      <text x="50%" y="${Math.round(h / 2 + logoSize * 0.7)}" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="${Math.round(logoSize * 0.22)}" letter-spacing="8" fill="#22d3ee">IRVORA</text>
      <text x="50%" y="${Math.round(h / 2 + logoSize * 0.86)}" text-anchor="middle" font-family="sans-serif" font-weight="600" font-size="${Math.round(logoSize * 0.09)}" letter-spacing="4" fill="#8c98c6">THE CHALLENGE ARENA</text>
    </svg>`,
  );
  await sharp(labelSvg).composite([{ input: logo, top: Math.round(h / 2 - logoSize * 0.62), left: Math.round((w - logoSize) / 2) }]).png().toFile(out);
}

const port = { mdpi: [480, 800], hdpi: [720, 1280], xhdpi: [960, 1600], xxhdpi: [1280, 1920], xxxhdpi: [1600, 2400] };
const land = { mdpi: [800, 480], hdpi: [1280, 720], xhdpi: [1600, 960], xxhdpi: [1920, 1280], xxxhdpi: [2400, 1600] };
for (const [d, [w, h]] of Object.entries(port)) await splash(w, h, `${RES}/drawable-port-${d}/splash.png`);
for (const [d, [w, h]] of Object.entries(land)) await splash(w, h, `${RES}/drawable-land-${d}/splash.png`);
await splash(1080, 1920, `${RES}/drawable/splash.png`);

console.log("Generated IRVORA PWA icons, Android launcher mipmaps, and splash screens.");
