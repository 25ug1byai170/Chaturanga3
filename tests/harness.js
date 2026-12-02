// Headless-browser harness shared by the browser tests.
const path = require('path');
let puppeteer;
try { puppeteer = require('puppeteer-core'); } catch (e) { puppeteer = require(path.join(__dirname, '../_tmp/node_modules/puppeteer-core')); }
const fs = require('fs');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function launch(opts = {}) {
  const exe = fs.existsSync(CHROME) ? CHROME : EDGE;
  const browser = await puppeteer.launch({
    executablePath: exe, headless: 'new',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files',
      '--autoplay-policy=no-user-gesture-required', '--no-sandbox', `--window-size=${opts.w || 1280},${opts.h || 720}`]
  });
  const page = await browser.newPage();
  await page.setViewport({ width: opts.w || 1280, height: opts.h || 720 });
  const log = { errors: [], warns: [], logs: [] };
  page.on('pageerror', e => log.errors.push('pageerror: ' + e.message));
  page.on('console', m => { const t = m.text(); if (m.type() === 'error') log.errors.push(t); else if (m.type() === 'warning') log.warns.push(t); else log.logs.push(t); });
  page.on('requestfailed', r => log.errors.push('requestfailed: ' + r.url()));
  const url = 'file:///' + path.join(__dirname, '../index.html').replace(/\\/g, '/');
  await page.goto(url, { waitUntil: 'load' });
  return { browser, page, log };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = { launch, sleep };
