/**
 * @file Windows 桌面直连守护计划任务管理器（仅非 AGY Dock 独立模式加载）。
 */

import fs from 'node:fs';
import path from 'node:path';

/**
 * 创建 Windows 计划任务守护操作集。
 * @param {object} ctx
 */
export function createMobileDaemonTaskManager(ctx) {
  const {
    platform,
    repoRoot,
    taskName,
    execFileAsync,
    stopCompanionServer,
    stopRelayProcessOnly,
    ensureCompanionBridge,
    getBridgeMode,
    getBridgeConfig,
    loadRelayConfigInternal,
    connectRelay,
    getStatus,
  } = ctx;

  async function getDaemonStatus() {
    if (platform !== 'win32') {
      return { supported: false, installed: false, running: false, state: 'unsupported', taskName };
    }
    const scriptPath = path.join(repoRoot, 'scripts', 'start-desktop-relay.ps1');
    try {
      const { stdout } = await execFileAsync(
        'schtasks',
        ['/Query', '/TN', taskName, '/FO', 'LIST', '/V'],
        { windowsHide: true, timeout: 5000 },
      );
      const text = String(stdout || '');
      const isRunning = /Running|正在运行/i.test(text);
      return {
        supported: true,
        installed: true,
        running: isRunning,
        state: isRunning ? 'running' : 'ready',
        taskName,
        scriptPath,
      };
    } catch {
      return {
        supported: true,
        installed: false,
        running: false,
        state: 'not-installed',
        taskName,
        scriptPath,
      };
    }
  }

  async function installDaemon() {
    if (platform !== 'win32') {
      throw Object.assign(new Error('当前系统暂不支持 Windows 计划任务守护'), { statusCode: 400 });
    }
    const scriptPath = path.join(repoRoot, 'scripts', 'start-desktop-relay.ps1');
    if (!fs.existsSync(scriptPath)) {
      throw Object.assign(new Error(`缺少守护脚本：${scriptPath}`), { statusCode: 404 });
    }

    const psExpr = [
      `$action = New-ScheduledTaskAction -Execute 'pwsh.exe' -Argument '-NoLogo -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "${scriptPath.replace(/'/g, "''")}"' -WorkingDirectory '${repoRoot.replace(/'/g, "''")}';`,
      `$trigger = New-ScheduledTaskTrigger -AtLogOn;`,
      `$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Days 0) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew;`,
      `Register-ScheduledTask -TaskName '${taskName}' -Action $action -Trigger $trigger -Settings $settings -Description 'Gemineko Hive 桌面直连桥接与零暴露中继守护' -Force | Out-Null;`,
      `Start-ScheduledTask -TaskName '${taskName}'`,
    ].join(' ');

    await execFileAsync(
      'pwsh',
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', psExpr],
      { windowsHide: true, timeout: 15_000 },
    );

    await stopCompanionServer();
    stopRelayProcessOnly();
    await new Promise((r) => setTimeout(r, 900));
    await ensureCompanionBridge();
    return getStatus();
  }

  async function uninstallDaemon() {
    if (platform !== 'win32') {
      throw Object.assign(new Error('当前系统暂不支持 Windows 计划任务守护'), { statusCode: 400 });
    }
    try {
      await execFileAsync('schtasks', ['/End', '/TN', taskName], { windowsHide: true, timeout: 5000 });
    } catch {}
    try {
      await execFileAsync('schtasks', ['/Delete', '/TN', taskName, '/F'], { windowsHide: true, timeout: 8000 });
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
    await ensureCompanionBridge();
    if (getBridgeMode() === 'companion' && getBridgeConfig().autoStartRelay) {
      const relayCfg = loadRelayConfigInternal();
      if (relayCfg.enabled && relayCfg.host) connectRelay();
    }
    return getStatus();
  }

  async function startDaemon() {
    if (platform !== 'win32') {
      throw Object.assign(new Error('当前系统暂不支持 Windows 计划任务守护'), { statusCode: 400 });
    }
    await stopCompanionServer();
    stopRelayProcessOnly();
    await execFileAsync('schtasks', ['/Run', '/TN', taskName], { windowsHide: true, timeout: 8000 });
    await new Promise((r) => setTimeout(r, 900));
    await ensureCompanionBridge();
    return getStatus();
  }

  async function stopDaemon() {
    if (platform !== 'win32') {
      throw Object.assign(new Error('当前系统暂不支持 Windows 计划任务守护'), { statusCode: 400 });
    }
    try {
      await execFileAsync('schtasks', ['/End', '/TN', taskName], { windowsHide: true, timeout: 8000 });
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
    await ensureCompanionBridge();
    return getStatus();
  }

  return {
    getDaemonStatus,
    installDaemon,
    uninstallDaemon,
    startDaemon,
    stopDaemon,
  };
}
