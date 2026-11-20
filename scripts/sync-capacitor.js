#!/usr/bin/env node
// EcoPlastic — Capacitor Web Assets Synchronization Pipeline
// Prepares and packages all 15 HTML pages, assets, and dependencies into www/

const fs = require('fs');
const path = require('path');

const SRC_DIR = path.resolve(__dirname, '../EcoPlastic_recovery_package/frontend');
const DEST_DIR = path.resolve(__dirname, '../www');

const REQUIRED_PAGES = [
  'index.html',
  'dashboard.html',
  'deposit.html',
  'pickup.html',
  'rewards.html',
  'events.html',
  'profile.html',
  'centers.html',
  'partner.html',
  'business.html',
  'admin.html',
  'login.html',
  'signup.html',
  'complete-profile.html',
  'about.html',
  'glass-lab.html'
];

console.log('=== ECOPLASTIC CAPACITOR ASSET SYNCHRONIZATION ===');
console.log(`Source webroot:      ${SRC_DIR}`);
console.log(`Target distribution: ${DEST_DIR}`);

// 1. Verify source directory exists
if (!fs.existsSync(SRC_DIR)) {
  console.error(`[ERROR] Source frontend directory not found: ${SRC_DIR}`);
  process.exit(1);
}

// 2. Preflight check for all 15 HTML entry points
console.log('\n--- 1. Preflighting HTML Entry Points ---');
const missingPages = REQUIRED_PAGES.filter(p => !fs.existsSync(path.join(SRC_DIR, p)));
if (missingPages.length > 0) {
  console.error(`[ERROR] Missing required HTML pages: ${missingPages.join(', ')}`);
  process.exit(1);
}
console.log(`[OK] All ${REQUIRED_PAGES.length} application entry points verified.`);

// 3. Clean and prepare DEST_DIR
console.log('\n--- 2. Preparing Target www/ Directory ---');
if (fs.existsSync(DEST_DIR)) {
  fs.rmSync(DEST_DIR, { recursive: true, force: true });
}
fs.mkdirSync(DEST_DIR, { recursive: true });

// 4. Recursive copy helper
function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    const entries = fs.readdirSync(src);
    for (const entry of entries) {
      // Ignore temporary/scratch files
      if (entry.startsWith('.') && entry !== '.well-known') continue;
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.copyFileSync(src, dest);
  }
}

console.log('\n--- 3. Copying Web Assets to www/ ---');
copyRecursive(SRC_DIR, DEST_DIR);
console.log('[OK] Asset copy completed.');

// 5. Verification audit
console.log('\n--- 4. Post-Sync Asset Audit ---');
let totalFiles = 0;
let totalSizeBytes = 0;
const counts = { html: 0, js: 0, css: 0, images: 0, other: 0 };

function auditDir(dir) {
  const entries = fs.readdirSync(dir);
  for (const entry of entries) {
    const fullPath = path.join(dir, entry);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      auditDir(fullPath);
    } else {
      totalFiles++;
      totalSizeBytes += stat.size;
      const ext = path.extname(entry).toLowerCase();
      if (ext === '.html') counts.html++;
      else if (ext === '.js' || ext === '.mjs') counts.js++;
      else if (ext === '.css') counts.css++;
      else if (['.png', '.jpg', '.jpeg', '.svg', '.webp', '.ico'].includes(ext)) counts.images++;
      else counts.other++;
    }
  }
}

auditDir(DEST_DIR);

console.log(`Total Files Copied: ${totalFiles}`);
console.log(`Total Bundle Size:  ${(totalSizeBytes / (1024 * 1024)).toFixed(2)} MB`);
console.log(`  - HTML pages:     ${counts.html}`);
console.log(`  - JavaScript:     ${counts.js}`);
console.log(`  - Stylesheets:    ${counts.css}`);
console.log(`  - Images/Icons:   ${counts.images}`);
console.log(`  - Other assets:   ${counts.other}`);

// Verify destination has all 15 pages
for (const page of REQUIRED_PAGES) {
  if (!fs.existsSync(path.join(DEST_DIR, page))) {
    console.error(`[ERROR] Verification failed: ${page} missing in www/`);
    process.exit(1);
  }
}

// Verify manifest and icons
if (!fs.existsSync(path.join(DEST_DIR, 'manifest.json'))) {
  console.error('[ERROR] manifest.json missing in www/');
  process.exit(1);
}
if (!fs.existsSync(path.join(DEST_DIR, 'icons/icon-192.png'))) {
  console.error('[ERROR] icons/icon-192.png missing in www/');
  process.exit(1);
}

console.log('\n======================================================');
console.log('CAPACITOR SYNC SUCCESSFUL: Web assets ready for Android');
console.log('======================================================\n');
