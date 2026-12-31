// يولّد أيقونات PNG من icon.svg. يحتاج Playwright على جهاز التطوير فقط: node tools/icons.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const dir = fileURLToPath(new URL('../docs/icons/', import.meta.url));
const svg = readFileSync(`${dir}icon.svg`, 'utf8');
const source = readFileSync(fileURLToPath(new URL('../docs/js/ui/icons.js', import.meta.url)), 'utf8');
const path = (name) => new RegExp(`\\b${name}: '([^']+)'`).exec(source)[1];
// maskable: خلفية كاملة والرسم داخل دائرة الأمان (80%)
const maskable = svg.replace('rx="112" ', '').replace(/(<rect[^>]*>)([\s\S]*)<\/svg>/, '$1<g transform="translate(256 256) scale(.74) translate(-256 -270)">$2</g></svg>');
const shortcut = (name, color) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="48" cy="48" r="48" fill="#12161F"/><g transform="translate(22 22) scale(2.17)" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path(name)}"/></g></svg>`;

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, size, markup] of [
  ['icon-192', 192, svg], ['icon-512', 512, svg], ['maskable-192', 192, maskable], ['maskable-512', 512, maskable],
  ['shortcut-meal', 96, shortcut('meal', '#F472B6')], ['shortcut-sleep', 96, shortcut('moon', '#A78BFA')], ['shortcut-workout', 96, shortcut('dumbbell', '#F472B6')],
]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${markup}`);
  await page.screenshot({ path: `${dir}${file}.png`, omitBackground: true });
}
await browser.close();
