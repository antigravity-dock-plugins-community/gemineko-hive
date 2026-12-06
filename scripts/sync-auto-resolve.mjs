#!/usr/bin/env node
/**
 * Gemineko Hive · 基米窝 上游同步自动适配与冲突解决脚本。
 *
 * 在 `git merge --no-commit --no-ff refs/upstream-tags/<tag>` 之后执行：
 * 1. 自动使用上游版本重置 dist/gemineko-hive.js（随后由 npm run build 重新精确构建）；
 * 2. 自动合并 package.json / plugin.json / agy-market.json / README.md 并同步版本号（保持严格递增与四方版本号一致）；
 * 3. 自动处理 host-injector.mjs / theme-css-base.mjs / theme-dom-sync.mjs / theme-lifecycle-entry.mjs /
 *    theme-bridge-interactions.mjs / server.mjs / mobile-connect-manager.mjs 中已知 AGY Dock 适配冲突；
 * 4. 校验 scripts/package-agy-dock.mjs 排除列表（host-asar-patcher / startup-asar-patcher / self-updater / mobile-daemon-task）；
 * 5. 扫描未排除的 src 目录下各 .mjs 文件是否存在新增高危系统命令（schtasks / Register-ScheduledTask / taskkill 等）与语法错误。
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

export const EXCLUDED_SRC_FILES = [
  'src/host-asar-patcher.mjs',
  'src/startup-asar-patcher.mjs',
  'src/sidecar/self-updater.mjs',
  'src/sidecar/mobile-daemon-task.mjs',
];

const SECURITY_PATTERNS = [
  { code: 'SCHEDULED_TASK', re: /\bschtasks\b|Register-ScheduledTask|New-ScheduledTaskAction/i },
  { code: 'TASKKILL', re: /\btaskkill\b/i },
  { code: 'REGISTRY_WRITE', re: /\breg(?:\.exe)?\s+(?:add|delete)\b/i },
  { code: 'RECURSIVE_DELETE', re: /\bRemove-Item\b[^\r\n]*-Recurse/i },
];

function parseArgs(argv) {
  const out = { upstreamTag: '', upstreamRef: '', json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = String(argv[i] || '');
    if (a === '--upstream-tag' && argv[i + 1]) out.upstreamTag = String(argv[++i]);
    else if (a === '--upstream-ref' && argv[i + 1]) out.upstreamRef = String(argv[++i]);
    else if (a === '--json') out.json = true;
  }
  return out;
}

function runGit(args, { allowFail = false, cwd = REPO_ROOT } = {}) {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    }).trim();
  } catch (err) {
    if (allowFail) return '';
    throw err;
  }
}

function gitShowText(ref, relPath, cwd = REPO_ROOT) {
  try {
    return execFileSync('git', ['show', `${ref}:${relPath}`], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
  } catch {
    return null;
  }
}

export function compareSemver(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split('.').map((x) => Number.parseInt(x, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split('.').map((x) => Number.parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1;
  }
  return 0;
}

export function bumpPatch(v) {
  const parts = String(v || '0.0.0').replace(/^v/i, '').split('.').map((x) => Number.parseInt(x, 10) || 0);
  return `${parts[0] || 0}.${parts[1] || 0}.${(parts[2] || 0) + 1}`;
}

export function computeTargetVersion(oursVer, upstreamTag) {
  const cleanOurs = String(oursVer || '0.0.0').trim().replace(/^v/i, '');
  const cleanTheirs = String(upstreamTag || '0.0.0').trim().replace(/^v/i, '');
  return compareSemver(cleanTheirs, cleanOurs) > 0 ? cleanTheirs : bumpPatch(cleanOurs);
}

const CONFLICT_RE = /^<<<<<<<[^\r\n]*\r?\n([\s\S]*?)^=======\r?\n([\s\S]*?)^>>>>>>>[^\r\n]*(?:\r?\n|$)/gm;

export function hasConflictMarkers(text) {
  return /^(?:<<<<<<<|=======|>>>>>>>)(?:\s|$)/m.test(String(text || ''));
}

export function resolveConflictHunks(text, decideFn) {
  let unresolved = 0;
  const out = String(text || '').replace(CONFLICT_RE, (full, oursBlock, theirsBlock, offset) => {
    const picked = decideFn(oursBlock, theirsBlock, offset, full);
    if (picked === null || picked === undefined) {
      unresolved += 1;
      return full;
    }
    return picked;
  });
  return { text: out, unresolved: unresolved > 0 || hasConflictMarkers(out) };
}

function collectMjsFiles(dir, prefix = '', out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${ent.name}` : ent.name;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) collectMjsFiles(full, rel, out);
    else if (ent.isFile() && ent.name.endsWith('.mjs')) out.push(rel);
  }
  return out;
}

export function scanAgyDockSecurityRisks(cwd = REPO_ROOT) {
  const excluded = new Set(EXCLUDED_SRC_FILES);
  const files = collectMjsFiles(path.join(cwd, 'src'), 'src').filter((rel) => !excluded.has(rel));
  const warnings = [];
  for (const rel of files) {
    const text = fs.readFileSync(path.join(cwd, rel), 'utf8');
    for (const pat of SECURITY_PATTERNS) {
      if (pat.re.test(text)) {
        warnings.push({ file: rel, code: pat.code });
      }
    }
  }
  return warnings;
}

function parseIdArray(block) {
  const m = block.match(/for\s*\(\s*const\s+id\s+of\s*\[([\s\S]*?)\]\s*\)/);
  if (!m) return null;
  return m[1]
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function resolveHostInjector(cwd = REPO_ROOT) {
  const rel = 'src/cdp/host-injector.mjs';
  const full = path.join(cwd, rel);
  if (!fs.existsSync(full)) return true;
  const raw = fs.readFileSync(full, 'utf8');
  if (!hasConflictMarkers(raw)) return true;
  const res = resolveConflictHunks(raw, (ours, theirs) => {
    if (/window\.__GEMINEKO_MANAGED_BY_AGY_DOCK__\s*=\s*false;/.test(ours)) {
      const seen = new Set(ours.split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
      const extras = theirs.split(/\r?\n/).filter((l) => l.trim() && !seen.has(l.trim()));
      return `${ours}${extras.length ? `${extras.join('\n')}\n` : ''}`;
    }
    if (/buildCdpOverlayScript\(this\.serverBaseUrl/.test(ours) && !theirs.trim()) {
      return theirs;
    }
    return null;
  });
  if (!res.unresolved) {
    fs.writeFileSync(full, res.text, 'utf8');
    return true;
  }
  return false;
}

function resolveThemeCssBase(cwd = REPO_ROOT) {
  const rel = 'src/cdp/theme/theme-css-base.mjs';
  const full = path.join(cwd, rel);
  if (!fs.existsSync(full)) return true;
  const raw = fs.readFileSync(full, 'utf8');
  if (!hasConflictMarkers(raw)) return true;
  const res = resolveConflictHunks(raw, (ours, theirs) => {
    if (/ensureCoreUiStyleTag\(\)/.test(ours) && /buildOverlayMotionTokenCss\(\)/.test(theirs)) {
      const tokenDeclMatch = theirs.match(/^\s*const\s+overlayMotionTokenCss\s*=[^\r\n]+;/m);
      if (tokenDeclMatch) {
        return ours.replace(/^(\s*return\s+`)/m, `${tokenDeclMatch[0]}\n$1`);
      }
    }
    return null;
  });
  if (!res.unresolved) {
    fs.writeFileSync(full, res.text, 'utf8');
    return true;
  }
  return false;
}

function resolveThemeDomSync(cwd = REPO_ROOT) {
  const rel = 'src/cdp/theme/theme-dom-sync.mjs';
  const full = path.join(cwd, rel);
  if (!fs.existsSync(full)) return true;
  const raw = fs.readFileSync(full, 'utf8');
  if (!hasConflictMarkers(raw)) return true;
  const keepOpenIds = new Set(['SIDECAR_GUIDE_ID', 'HOME_WORKSHOP_ID', 'FIRST_RUN_HINT_ID']);
  const res = resolveConflictHunks(raw, (ours, theirs) => {
    const oIds = parseIdArray(ours);
    const tIds = parseIdArray(theirs);
    if (oIds && tIds) {
      const merged = [...oIds];
      for (const id of tIds) {
        if (!keepOpenIds.has(id) && !merged.includes(id)) merged.push(id);
      }
      return ours.replace(/\[[\s\S]*?\]/, `[${merged.join(', ')}]`);
    }
    return null;
  });
  if (!res.unresolved) {
    fs.writeFileSync(full, res.text, 'utf8');
    return true;
  }
  return false;
}

function resolveThemeLifecycleEntry(cwd = REPO_ROOT) {
  const rel = 'src/cdp/theme/theme-lifecycle-entry.mjs';
  const full = path.join(cwd, rel);
  if (!fs.existsSync(full)) return true;
  const raw = fs.readFileSync(full, 'utf8');
  if (!hasConflictMarkers(raw)) return true;
  const res = resolveConflictHunks(raw, (ours, theirs) => {
    const oIds = parseIdArray(ours);
    const tIds = parseIdArray(theirs);
    if (oIds && tIds) {
      const merged = [...oIds];
      for (const id of tIds) {
        if (!merged.includes(id)) merged.push(id);
      }
      return ours.replace(/\[[\s\S]*?\]/, `[${merged.join(', ')}]`);
    }
    return null;
  });
  if (!res.unresolved) {
    fs.writeFileSync(full, res.text, 'utf8');
    return true;
  }
  return false;
}

function resolveThemeBridgeInteractions(cwd = REPO_ROOT) {
  const rel = 'src/cdp/theme/theme-bridge-interactions.mjs';
  const full = path.join(cwd, rel);
  if (!fs.existsSync(full)) return true;
  const raw = fs.readFileSync(full, 'utf8');
  if (!hasConflictMarkers(raw)) return true;
  const res = resolveConflictHunks(raw, (ours, theirs) => {
    if (/isAgyDockMode\(\)/.test(ours) && /hint\.innerHTML\s*=/.test(theirs)) {
      const m = ours.match(/hint\.innerHTML\s*=\s*isAgyDockMode\(\)\s*\r?\n\s*\?\s*('[^\r\n]+')/);
      const tm = theirs.match(/hint\.innerHTML\s*=\s*('[^\r\n]+');/);
      if (m && tm) {
        return `          hint.innerHTML = isAgyDockMode()\n            ? ${m[1]}\n            : ${tm[1]};\n`;
      }
      return ours;
    }
    if (/isAgyDockMode\(\)/.test(ours) && /openHomeRightWorkshop/.test(ours)) {
      return `      if (isAgyDockMode()) {\n        dismissSidecarGuide();\n        openHomeRightWorkshop(cleanTab === 'hive' ? 'store' : cleanTab);\n        return;\n      }\n      // 非 AGY Dock 模式下始终直达原生《基米窝 · Swarm》Sidecar\n`;
    }
    return null;
  });
  if (!res.unresolved) {
    fs.writeFileSync(full, res.text, 'utf8');
    return true;
  }
  return false;
}

function resolveServerMjs(cwd = REPO_ROOT) {
  const rel = 'src/sidecar/server.mjs';
  const full = path.join(cwd, rel);
  if (!fs.existsSync(full)) return true;
  let raw = fs.readFileSync(full, 'utf8');
  if (hasConflictMarkers(raw)) {
    const res = resolveConflictHunks(raw, (ours, theirs) => {
      if (/^\s*import\s+/m.test(theirs) || !ours.trim()) {
        const cleaned = theirs
          .split(/\r?\n/)
          .filter((l) => !/self-updater\.mjs|host-asar-patcher\.mjs|startup-asar-patcher\.mjs/.test(l))
          .join('\n');
        return cleaned ? `${cleaned.replace(/\n*$/, '\n')}` : '';
      }
      if (/managedByAgyDock/.test(ours) && /selfUpdater\.getStatus\(\)/.test(theirs)) {
        return ours;
      }
      return null;
    });
    if (res.unresolved) return false;
    raw = res.text;
  }

  // Ensure no static self-updater import leaked cleanly via auto-merge
  raw = raw.replace(/^import\s*\{[^}]*\}\s*from\s*['"]\.\/self-updater\.mjs['"];\r?\n?/gm, '');

  // Ensure shouldEnableCdpInjector uses resolveDefaultRuntimeEndpointPath() when host-asar-patcher isn't statically imported
  if (/getDefaultRuntimeEndpointPath\(\)/.test(raw) && !/^import\s+.*host-asar-patcher\.mjs/m.test(raw)) {
    if (!/function resolveDefaultRuntimeEndpointPath\(\)/.test(raw)) {
      raw = raw.replace(
        /export function shouldEnableCdpInjector\(/,
        `function resolveDefaultRuntimeEndpointPath() {\n  const envData = process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR;\n  const baseDir = envData\n    ? path.resolve(envData)\n    : path.join(os.homedir(), '.gemini', 'antigravity', 'sidecar_data', 'gemineko-hive');\n  return path.join(baseDir, 'runtime-endpoint.json');\n}\n\nexport function shouldEnableCdpInjector(`,
      );
    }
    raw = raw.replace(/getDefaultRuntimeEndpointPath\(\)/g, 'resolveDefaultRuntimeEndpointPath()');
  }

  // Ensure any unguarded selfUpdater.getStatus() is protected
  raw = raw.replace(
    /(selfUpdate:\s*managedByAgyDock\s*\n\s*\?\s*\{[^\n]+\}\s*\n\s*:\s*)selfUpdater\.getStatus\(\)/g,
    '$1(selfUpdater ? selfUpdater.getStatus() : { canSelfUpdate: false, state: "disabled", reason: "self-updater-unavailable" })',
  );

  fs.writeFileSync(full, raw, 'utf8');
  return !hasConflictMarkers(raw);
}

function resolveMobileConnectManager(cwd = REPO_ROOT) {
  const rel = 'src/sidecar/mobile-connect-manager.mjs';
  const full = path.join(cwd, rel);
  if (!fs.existsSync(full)) return true;
  const raw = fs.readFileSync(full, 'utf8');
  if (!hasConflictMarkers(raw)) return true;
  const res = resolveConflictHunks(raw, (ours, theirs) => {
    if (/loadDaemonTaskManager|mobile-daemon-task\.mjs/.test(ours) && /schtasks|Register-ScheduledTask/.test(theirs)) {
      return ours;
    }
    return null;
  });
  if (!res.unresolved) {
    fs.writeFileSync(full, res.text, 'utf8');
    return true;
  }
  return false;
}

function syncPackageAgyDockExclusions(cwd = REPO_ROOT) {
  const rel = 'scripts/package-agy-dock.mjs';
  const full = path.join(cwd, rel);
  if (!fs.existsSync(full)) return false;
  let src = fs.readFileSync(full, 'utf8');
  const m = src.match(/const\s+excludedSrcFiles\s*=\s*new Set\(\[([\s\S]*?)\]\);/);
  if (!m) return false;
  let changed = false;
  const current = [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1]);
  for (const ex of EXCLUDED_SRC_FILES) {
    if (!current.includes(ex)) {
      current.push(ex);
      changed = true;
    }
  }
  if (changed) {
    const replacement = `const excludedSrcFiles = new Set([\n${current.map((x) => `    '${x}',`).join('\n')}\n  ]);`;
    src = src.replace(/const\s+excludedSrcFiles\s*=\s*new Set\(\[[\s\S]*?\]\);/, replacement);
    fs.writeFileSync(full, src, 'utf8');
  }
  return changed;
}

function ensureNonAgyWorkshopTestInvariant(cwd = REPO_ROOT) {
  const rel = 'tests/gemineko-hive.test.mjs';
  const full = path.join(cwd, rel);
  if (!fs.existsSync(full)) return;
  const src = fs.readFileSync(full, 'utf8');
  const exactOld = "assert.doesNotMatch(interSrc.slice(interSrc.indexOf('async function openNativeSidecarWorkshop')), /openHomeRightWorkshop\\s*\\(/);";
  if (src.includes(exactOld)) {
    const replacement = [
      "const openNativeSrc = interSrc.slice(interSrc.indexOf('async function openNativeSidecarWorkshop'));",
      "  const nonAgyOpenNativeSrc = openNativeSrc.replace(/if\\s*\\(isAgyDockMode\\(\\)\\)\\s*\\{[\\s\\S]*?return;\\s*\\}/, '');",
      "  assert.doesNotMatch(nonAgyOpenNativeSrc, /openHomeRightWorkshop\\s*\\(/);",
    ].join('\n');
    fs.writeFileSync(full, src.replace(exactOld, replacement), 'utf8');
    runGit(['add', '--', rel], { allowFail: true, cwd });
  }
}

export function autoResolveGeminekoSync({ upstreamTag, upstreamRef, cwd = REPO_ROOT } = {}) {
  const ref = upstreamRef || (upstreamTag ? `refs/upstream-tags/${upstreamTag}` : 'MERGE_HEAD');

  // 1. Compute target version strictly ahead of both current ours and upstreamTag
  const oursPkgRaw = gitShowText('HEAD', 'package.json', cwd) || fs.readFileSync(path.join(cwd, 'package.json'), 'utf8');
  const theirsPkgRaw = gitShowText(ref, 'package.json', cwd) || oursPkgRaw;
  const oursPkg = JSON.parse(oursPkgRaw);
  const theirsPkg = JSON.parse(theirsPkgRaw);
  const targetVersion = computeTargetVersion(oursPkg.version, upstreamTag || theirsPkg.version || '0.0.0');

  // 2. Merge package.json, plugin.json, agy-market.json
  const mergedPkg = {
    ...theirsPkg,
    version: targetVersion,
    scripts: {
      ...(theirsPkg.scripts || {}),
      ...(oursPkg.scripts?.['package:agy-dock'] ? { 'package:agy-dock': oursPkg.scripts['package:agy-dock'] } : {}),
    },
  };
  fs.writeFileSync(path.join(cwd, 'package.json'), `${JSON.stringify(mergedPkg, null, 2)}\n`, 'utf8');
  runGit(['add', 'package.json'], { allowFail: true, cwd });

  const theirsPluginRaw = gitShowText(ref, 'plugin.json', cwd) || gitShowText('HEAD', 'plugin.json', cwd);
  if (theirsPluginRaw) {
    const pluginJson = JSON.parse(theirsPluginRaw);
    pluginJson.version = targetVersion;
    fs.writeFileSync(path.join(cwd, 'plugin.json'), `${JSON.stringify(pluginJson, null, 2)}\n`, 'utf8');
    runGit(['add', 'plugin.json'], { allowFail: true, cwd });
  }

  const oursMarketRaw = gitShowText('HEAD', 'agy-market.json', cwd);
  const theirsMarketRaw = gitShowText(ref, 'agy-market.json', cwd);
  if (oursMarketRaw || theirsMarketRaw) {
    const baseMarket = JSON.parse(oursMarketRaw || theirsMarketRaw);
    const upMarket = theirsMarketRaw ? JSON.parse(theirsMarketRaw) : {};
    baseMarket.version = targetVersion;
    if (Array.isArray(upMarket.tags)) {
      baseMarket.tags = [...new Set([...(baseMarket.tags || []), ...upMarket.tags])];
    }
    fs.writeFileSync(path.join(cwd, 'agy-market.json'), `${JSON.stringify(baseMarket, null, 2)}\n`, 'utf8');
    runGit(['add', 'agy-market.json'], { allowFail: true, cwd });
  }

  // 3. README.md -> take upstream and align version strings so 4-way release check passes
  const theirsReadme = gitShowText(ref, 'README.md', cwd);
  if (theirsReadme) {
    const syncedReadme = theirsReadme
      .replace(/(Gemineko Hive · 基米窝 v)\d+\.\d+\.\d+/g, `$1${targetVersion}`)
      .replace(/(Gemineko-Hive-Setup-v)\d+\.\d+\.\d+(-x64\.exe)/g, `$1${targetVersion}$2`);
    fs.writeFileSync(path.join(cwd, 'README.md'), syncedReadme, 'utf8');
    runGit(['add', 'README.md'], { allowFail: true, cwd });
  }

  // 4. Reset dist/gemineko-hive.js to theirs initially (will be rebuilt cleanly by npm run build)
  if (runGit(['ls-files', '--unmerged', '--', 'dist/gemineko-hive.js'], { allowFail: true, cwd })) {
    const theirsBundle = gitShowText(ref, 'dist/gemineko-hive.js', cwd);
    if (theirsBundle !== null) {
      fs.writeFileSync(path.join(cwd, 'dist/gemineko-hive.js'), theirsBundle, 'utf8');
      runGit(['add', 'dist/gemineko-hive.js'], { allowFail: true, cwd });
    }
  }

  // 5. Ensure scripts/package-agy-dock.mjs excludes mobile-daemon-task.mjs etc. & keep test invariant clean
  if (syncPackageAgyDockExclusions(cwd)) {
    runGit(['add', 'scripts/package-agy-dock.mjs'], { allowFail: true, cwd });
  }
  ensureNonAgyWorkshopTestInvariant(cwd);

  // 6. Resolve known .mjs conflicts and always run server.mjs post-merge hygiene
  const unmerged = runGit(['diff', '--name-only', '--diff-filter=U'], { allowFail: true, cwd })
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const resolvedFiles = [];
  for (const rel of unmerged) {
    let ok = false;
    if (rel === 'src/cdp/host-injector.mjs') ok = resolveHostInjector(cwd);
    else if (rel === 'src/cdp/theme/theme-css-base.mjs') ok = resolveThemeCssBase(cwd);
    else if (rel === 'src/cdp/theme/theme-dom-sync.mjs') ok = resolveThemeDomSync(cwd);
    else if (rel === 'src/cdp/theme/theme-lifecycle-entry.mjs') ok = resolveThemeLifecycleEntry(cwd);
    else if (rel === 'src/cdp/theme/theme-bridge-interactions.mjs') ok = resolveThemeBridgeInteractions(cwd);
    else if (rel === 'src/sidecar/server.mjs') ok = resolveServerMjs(cwd);
    else if (rel === 'src/sidecar/mobile-connect-manager.mjs') ok = resolveMobileConnectManager(cwd);
    if (ok) {
      runGit(['add', '--', rel], { allowFail: true, cwd });
      resolvedFiles.push(rel);
    }
  }
  // Always apply server.mjs post-merge AGY Dock safety guards even if git auto-merged it
  if (!unmerged.includes('src/sidecar/server.mjs') && resolveServerMjs(cwd)) {
    runGit(['add', 'src/sidecar/server.mjs'], { allowFail: true, cwd });
  }

  const stillUnmerged = runGit(['diff', '--name-only', '--diff-filter=U'], { allowFail: true, cwd })
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const syntaxErrors = [];
  if (stillUnmerged.length === 0) {
    for (const rel of collectMjsFiles(path.join(cwd, 'src'), 'src')) {
      const abs = path.join(cwd, rel);
      if (hasConflictMarkers(fs.readFileSync(abs, 'utf8'))) {
        stillUnmerged.push(rel);
        continue;
      }
      try {
        execFileSync(process.execPath, ['--check', abs], { stdio: 'pipe', windowsHide: true });
      } catch (err) {
        syntaxErrors.push({ file: rel, message: String(err?.stderr || err?.message || err).slice(0, 300) });
      }
    }
  }

  const securityWarnings = scanAgyDockSecurityRisks(cwd);

  return {
    ok: stillUnmerged.length === 0 && syntaxErrors.length === 0 && securityWarnings.length === 0,
    targetVersion,
    resolvedFiles,
    unresolvedFiles: [...new Set(stillUnmerged)],
    syntaxErrors,
    securityWarnings,
  };
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const args = parseArgs(process.argv.slice(2));
  const result = autoResolveGeminekoSync(args);
  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`[sync-auto-resolve] targetVersion=${result.targetVersion} ok=${result.ok}`);
    if (result.resolvedFiles.length) console.log(`  auto-resolved: ${result.resolvedFiles.join(', ')}`);
    if (result.unresolvedFiles.length) console.log(`  still unresolved: ${result.unresolvedFiles.join(', ')}`);
    if (result.syntaxErrors.length) console.log(`  syntax errors: ${result.syntaxErrors.map((e) => e.file).join(', ')}`);
    if (result.securityWarnings.length) console.log(`  security warnings: ${result.securityWarnings.map((w) => `${w.file}(${w.code})`).join(', ')}`);
  }
  if (!result.ok) process.exitCode = 2;
}
