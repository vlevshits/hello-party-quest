#!/usr/bin/env node
/**
 * Synchronously bump or set Quest Hub version across all target project files.
 * Usage:
 *   node bump-version.js [patch | minor | major | <specific_version>]
 */

const fs = require('fs');
const path = require('path');

// Walk up until we find package.json or host-app/package.json
let currentDir = __dirname;
let projectRoot = null;
for (let i = 0; i < 6; i++) {
  if (fs.existsSync(path.join(currentDir, 'host-app', 'package.json'))) {
    projectRoot = currentDir;
    break;
  }
  currentDir = path.dirname(currentDir);
}

if (!projectRoot) {
  console.error('Error: Could not locate workspace root containing host-app/');
  process.exit(1);
}

const hostAppDir = path.join(projectRoot, 'host-app');

const files = {
  packageJson: path.join(hostAppDir, 'package.json'),
  packageLockJson: path.join(hostAppDir, 'package-lock.json'),
  tauriConf: path.join(hostAppDir, 'src-tauri', 'tauri.conf.json'),
  cargoToml: path.join(hostAppDir, 'src-tauri', 'Cargo.toml'),
  projectYml: path.join(hostAppDir, 'src-tauri', 'gen', 'apple', 'project.yml'),
  infoPlist: path.join(hostAppDir, 'src-tauri', 'gen', 'apple', 'quest-hub_iOS', 'Info.plist'),
};

// 1. Read current version from package.json
const pkg = JSON.parse(fs.readFileSync(files.packageJson, 'utf-8'));
const currentVersion = pkg.version;

const arg = process.argv[2] || 'patch';
let newVersion = '';

function increment(v, type) {
  const parts = v.split('.').map((p) => parseInt(p, 10));
  if (parts.length !== 3 || parts.some(isNaN)) {
    throw new Error(`Invalid semver: ${v}`);
  }
  if (type === 'major') {
    return `${parts[0] + 1}.0.0`;
  } else if (type === 'minor') {
    return `${parts[0]}.${parts[1] + 1}.0`;
  } else {
    // patch
    return `${parts[0]}.${parts[1]}.${parts[2] + 1}`;
  }
}

if (['patch', 'minor', 'major'].includes(arg)) {
  newVersion = increment(currentVersion, arg);
} else if (/^\d+\.\d+\.\d+.*$/.test(arg)) {
  newVersion = arg;
} else {
  console.error(`Invalid version or release type: "${arg}". Use 'patch', 'minor', 'major', or e.g. '0.1.5'`);
  process.exit(1);
}

console.log(`Bumping version: ${currentVersion} -> ${newVersion}`);

// Update package.json
pkg.version = newVersion;
fs.writeFileSync(files.packageJson, JSON.stringify(pkg, null, 2) + '\n', 'utf-8');

// Update package-lock.json
if (fs.existsSync(files.packageLockJson)) {
  const lock = JSON.parse(fs.readFileSync(files.packageLockJson, 'utf-8'));
  lock.version = newVersion;
  if (lock.packages && lock.packages['']) {
    lock.packages[''].version = newVersion;
  }
  fs.writeFileSync(files.packageLockJson, JSON.stringify(lock, null, 2) + '\n', 'utf-8');
}

// Update tauri.conf.json
if (fs.existsSync(files.tauriConf)) {
  const tauriCfg = JSON.parse(fs.readFileSync(files.tauriConf, 'utf-8'));
  tauriCfg.version = newVersion;
  fs.writeFileSync(files.tauriConf, JSON.stringify(tauriCfg, null, 2) + '\n', 'utf-8');
}

// Update Cargo.toml
if (fs.existsSync(files.cargoToml)) {
  let cargoContent = fs.readFileSync(files.cargoToml, 'utf-8');
  // Match only under [package] section
  cargoContent = cargoContent.replace(/(\[package\][\s\S]*?version\s*=\s*)"[^"]+"/, `$1"${newVersion}"`);
  fs.writeFileSync(files.cargoToml, cargoContent, 'utf-8');
}

// Update project.yml
if (fs.existsSync(files.projectYml)) {
  let ymlContent = fs.readFileSync(files.projectYml, 'utf-8');
  ymlContent = ymlContent.replace(/CFBundleShortVersionString:\s*[\d.]+/g, `CFBundleShortVersionString: ${newVersion}`);
  ymlContent = ymlContent.replace(/CFBundleVersion:\s*"[^"]+"/g, `CFBundleVersion: "${newVersion}"`);
  fs.writeFileSync(files.projectYml, ymlContent, 'utf-8');
}

// Update Info.plist
if (fs.existsSync(files.infoPlist)) {
  let plistContent = fs.readFileSync(files.infoPlist, 'utf-8');
  plistContent = plistContent.replace(
    /(<key>CFBundleShortVersionString<\/key>\s*<string>)[^<]+(<\/string>)/,
    `$1${newVersion}$2`
  );
  plistContent = plistContent.replace(
    /(<key>CFBundleVersion<\/key>\s*<string>)[^<]+(<\/string>)/,
    `$1${newVersion}$2`
  );
  fs.writeFileSync(files.infoPlist, plistContent, 'utf-8');
}

console.log(`Successfully updated version to ${newVersion} across all configuration files.`);
