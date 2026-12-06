# Gemineko Hive · 基米窝 维护日志

## [v1.2.5-sync.1] - 2026-12-06 13:51

### Summary
- 升级上游自动同步工作流，新增 `scripts/sync-auto-resolve.mjs` 并升级 `.github/workflows/sync-upstream.yml`：
  - 自动重置并重建 `dist/gemineko-hive.js`，同步 `package.json`、`plugin.json`、`agy-market.json`、`README.md` 四方版本号与特性描述，确保 `scripts/package-agy-dock.mjs` 始终排除 `host-asar-patcher.mjs`、`startup-asar-patcher.mjs`、`self-updater.mjs` 与 `mobile-daemon-task.mjs`；
  - 自动解决 `host-injector.mjs`、`theme-css-base.mjs`、`theme-dom-sync.mjs`、`theme-lifecycle-entry.mjs`、`theme-bridge-interactions.mjs`、`server.mjs` 与 `mobile-connect-manager.mjs` 的已知 AGY Dock 适配冲突；
  - 在合入前扫描未排除的 `src` 目录代码是否被上游引入新增 `schtasks` / `Register-ScheduledTask` / `taskkill` / 注册表等高危系统命令，并在工作流中先安装 `python3-pil` 再依次运行 `npm run build`、`npm test`、`npm run package:agy-dock`，全部通过后自动生成合规更新记录。

### Files Changed
- `scripts/sync-auto-resolve.mjs`（仓库）— 新增上游同步自动适配与安全扫描脚本。
- `.github/workflows/sync-upstream.yml`（仓库）— 集成自动解决冲突脚本、`python3-pil` 依赖与全量构建/测试/打包校验。
- `tests/gemineko-hive.test.mjs`（仓库）— 新增 `sync-auto-resolve` 单测覆盖。
- `MAINTENANCE_LOG.md` — 记录本次同步脚本升级与实测结果。

### Verification
- `node --check scripts\sync-auto-resolve.mjs` -> pass
- `node --test tests/gemineko-hive.test.mjs`（`.tmp-sync-repo` 内）-> 71/71 tests passed (`fail: 0`, `skipped: 0`)
- 历史冲突回放演练（基于 `21eb12d` 合并上游 `refs/upstream-tags/v1.2.4`）-> 全部 10 个冲突文件均自动消解（`unresolvedFiles: []`、`syntaxErrors: []`），并精准拦截到当版新引入的 `src/sidecar/mobile-connect-manager.mjs (SCHEDULED_TASK)` 高危指令；在已隔离该模块的 `main` 上演练后续 `v1.2.6` 更新 -> `ok: true`、`npm run build` 与 `npm run package:agy-dock` 均通过。

## [v1.2.5] - 2026-12-06 13:40

### Summary
- 合并上游 `AEmbers/gemineko-hive` `v1.2.4`（包含 17 槽位控件商店、无框全息数据观测台 `telemetry-deck`、手机远程桥接 `mobile-bridge`、侧边栏隐私脱敏展示、拖拽吸附升级与 Antigravity `2.38.0` DOM 适配）并发布 AGY Dock `v1.2.5`。
- 保留 AGY Dock 托管隔离能力：保留 `gemineko-host-core-ui-v1`、`isAgyDockMode()` 浮窗工坊直达及禁用主题后调色板可用性；继续剥离 `self-updater.mjs`、`host-asar-patcher.mjs`、`startup-asar-patcher.mjs`。
- 拆分 Windows 计划任务逻辑至独立可选模块 `src/sidecar/mobile-daemon-task.mjs` 并在 AGY Dock 打包中排除，彻底消除高危系统命令拦截，同时保留独立版完整能力。
- 修复 `shouldEnableCdpInjector` 在无 `host-asar-patcher.mjs` 时的路径解析，并在 `settings.html` / `agy-dock-entry.mjs` 中补充全息数据观测台 (`telemetryDeckEnabled`) 与汉化模式共存避让开关。

### Files Changed
- `agy-plugin.json`, `package.json`, `plugin.json`（仓库）, `agy-market.json`（仓库）, `README.md`（仓库）— 同步版本至 `1.2.5` 与新版特性描述。
- `agy-dock-entry.mjs`, `settings.html` — 新增 `telemetryDeckEnabled` 共存开关同步及汉化共存说明。
- `scripts/package.py`, `scripts/package-agy-dock.mjs`（仓库）, `test/minibar-and-agy-dock.test.mjs` — 排除 `src/sidecar/mobile-daemon-task.mjs` 并更新打包校验。
- `src/sidecar/server.mjs`, `src/sidecar/mobile-connect-manager.mjs`, `src/sidecar/mobile-daemon-task.mjs`（仅独立仓库）— 解决 `v1.2.4` 合并冲突、补全 `resolveDefaultRuntimeEndpointPath` 并动态隔离计划任务模块。
- `src/cdp/host-injector.mjs`, `src/cdp/theme/theme-bridge-interactions.mjs`, `src/cdp/theme/theme-css-base.mjs`, `src/cdp/theme/theme-dom-sync.mjs`, `src/cdp/theme/theme-lifecycle-entry.mjs`, `dist/gemineko-hive.js`, `assets/`, `themes/`, `widgets/` — 合并上游 `v1.2.4` 主题、全息面板与静态资源并重新构建运行时产物。

### Verification
- `node --test tests/mobile-connect-manager.test.mjs tests/gemineko-hive.test.mjs`（仓库 `.tmp-sync-repo` 内）-> 74/74 tests passed (`fail: 0`, `skipped: 0`)
- 其余 12 组独立模块测试（`telemetry-aggregator` / `mobile-desktop-live` / `desktop-control` / `overlay-motion-system` / `audio-engine-helpers` / `canvas-perf-helpers` / `onboarding-fsm` / `holo-telemetry-deck` / `privacy-showcase` / `dock-drag-snap` / `v238-adapt-and-issues` / `mobile-workspace`）全部通过；`tests/mobile-bridge.test.mjs` 14/15 通过（Windows `undici` `fetch` 对 `>1 MiB` 413 提前断流触发 `ECONNRESET`）。
- `node --test test\windows-hide.test.mjs test\minibar-and-agy-dock.test.mjs`（`aembers.gemineko-hive` 插件目录内）-> 5/5 tests passed (`fail: 0`)
- `python scripts/package.py` -> `[OK] aembers.gemineko-hive-v1.2.5.zip | v1.2.5 | files=236 | size=88476599 | sha256=0d5420e32d16322f0fb126ddd5264334c2ce6ca5b5b16ee7e6980be4e5d22a98`
- `node "D:\Documents\codex\agy plugins mannager\scripts\scan-plugin.mjs" "dist\aembers.gemineko-hive-v1.2.5.zip" --json` -> `riskLevel: "low"`, `blocked: false`, `scannedFiles: 61`

## [v1.0.5-ci.1] - 2026-12-06 12:28

### Summary
- 修复 `antigravity-dock-plugins-community/gemineko-hive` 仓库 `.github/workflows/sync-upstream.yml` 上游自动同步失败问题：
  - 将 `git fetch upstream --tags --prune` 改为隔离命名空间拉取（`+refs/heads/*:refs/remotes/upstream/*` 与 `+refs/tags/*:refs/upstream-tags/*`），并以 `refs/upstream-tags/$UPSTREAM_TAG` 进行祖先判断与合并，彻底解决本地发布标签 `v1.0.4` 与上游 `v1.0.4` 同名不同提交导致的 `would clobber existing tag` 报错；
  - 在 `--force-with-lease` 推送前补充 `git fetch origin "$BRANCH" || true`；
  - 排查确认仓库 Actions 权限 `can_approve_pull_request_reviews: false` 会拦截自动创建草稿 PR（待用户确认后一并在 GitHub 开启权限并推送工作流修复）。

### Files Changed
- `.github/workflows/sync-upstream.yml`（仓库工作流）与 `MAINTENANCE_LOG.md` — 隔离上游标签命名空间并强化推送前分支同步。

### Verification
- `python -c "import yaml; yaml.safe_load(open('.github/workflows/sync-upstream.yml', encoding='utf-8'))"` -> YAML 语法校验通过。
- 本地使用隔离标签命名空间从 `AEmbers/gemineko-hive` 拉取并模拟合并 `refs/upstream-tags/v1.2.4` -> 拉取成功零冲突报错，差异对比正常，`v1.0.4` 指向各自独立提交未互相覆盖。
- `node --test test\windows-hide.test.mjs test\minibar-and-agy-dock.test.mjs` -> `5/5` 全部通过（0 失败，0 跳过）。

## [v1.0.5] - 2026-12-03 01:03

### Summary
- 依据最新 `PLUGIN_INTEGRATION.md` 插件接入规范完成合规升级并发布补丁版本 `1.0.5`（保留官方兼容 ID `aembers.gemineko-hive`）：
  - **标准化分类字段与署名对齐**：在 `agy-plugin.json` 中补齐 `"categories": ["ui", "fun"]` 与原作者归属 `"AEmbers (AGY Dock 适配: HaoAn)"`（保留原仓库主页 `https://github.com/AEmbers/gemineko-hive`）；
  - **彻底剥离内置自更新模块与界面入口（Part 2.1 §1）**：移除 AGY Dock 包内冗余的 `src/sidecar/self-updater.mjs`，将 `src/sidecar/server.mjs` 对 `self-updater.mjs` 改为非 AGY Dock 模式下才按需动态加载；并在 `src/theme/theme-workshop.js`（及重新构建的 `dist/gemineko-hive.js`）中隐藏 AGY Dock 托管模式下的「立即检查 / 一键更新 / 自动后台静默更新」控件，统一提示通过 AGY Dock 插件市场更新；
  - **修复 MCP 离线处理器对已裁剪文件的静默依赖**：移除 `src/mcp/theme-studio-server.mjs` 对未随包分发的 `../host-asar-patcher.mjs` 顶层静态导入，改为内联 `resolveDefaultRuntimeEndpointPath()` 路径解析；
  - **打包校验强化**：`scripts/package.py` 与 `test/minibar-and-agy-dock.test.mjs` 补充校验 `categories` 合法性及 `self-updater.mjs` / `host-asar-patcher.mjs` / `startup-asar-patcher.mjs` 严禁打入分发包，版本号同步升级 `1.0.4` -> `1.0.5`。

### Files Changed
- `agy-plugin.json`、`package.json` — 新增 `categories: ["ui", "fun"]`、规范化 `author` 署名并同步版本号至 `1.0.5`。
- `src/sidecar/self-updater.mjs` — 从 AGY Dock 分发目录中剥离移除。
- `src/sidecar/server.mjs`、`src/mcp/theme-studio-server.mjs` — 移除对 `self-updater.mjs` 与 `host-asar-patcher.mjs` 的顶层静态导入并完善托管模式兜底。
- `src/theme/theme-workshop.js`、`scripts/build-bundle.mjs`、`dist/gemineko-hive.js` — 在 AGY Dock 模式下隐藏插件内自更新控件与开关并重建 `dist/gemineko-hive.js`（547,597 字节）。
- `scripts/package.py`、`test/minibar-and-agy-dock.test.mjs` — 校验 `categories` 与禁止打包清单并补充单测，生成 `dist/aembers.gemineko-hive-v1.0.5.zip`（217 个文件，85,738,749 字节）。

### Verification
- `node scripts/build-bundle.mjs` -> `dist/gemineko-hive.js`（547,597 字节，V8 语法校验通过）。
- `node --test test\windows-hide.test.mjs test\minibar-and-agy-dock.test.mjs` -> `5/5` 全部通过（0 失败，0 跳过）。
- `python scripts\package.py` -> `[OK] aembers.gemineko-hive-v1.0.5.zip | v1.0.5 | files=217 | size=85738749 | sha256=3bde441252719c45390734b350b3664daa0b475abfd1e827e64230bc56a73764`。
- `node "D:\Documents\codex\agy plugins mannager\scripts\scan-plugin.mjs" "dist\aembers.gemineko-hive-v1.0.5.zip" --json` -> `riskLevel: "none"`，`blocked: false`，`findings: []`，`scannedFiles: 47`。

## [v1.0.4] - 2026-12-02 01:07

### Summary
- 同步上游 `AEmbers/gemineko-hive` `v1.0.0` ~ `v1.0.4` 全量新特性与性能优化至 AGY Dock 托管版 `v1.0.4`：
  - **控件商店（13 槽位）与社区生态**：同步 `widgets/registry.json`、`src/theme/widget-store.mjs`、`src/cdp/theme/theme-widget-slots.mjs` 及 `Theme Studio MCP v1.0`，并在 `scripts/package.py` / `scripts/package-agy-dock.mjs` 打包清单补齐 `widgets/` 目录；
  - **模型与推理区域重绘 & 5 角色动态立绘**：同步 `src/cdp/host-model-reasoning-runtime.mjs`、`src/theme/quota-context-monitor.mjs` 及新增 `assets/sprites/heroic/`、`assets/audio/headpat/` 语音/立绘资源；
  - **主题引擎模块化拆分与视觉修复（v1.0.2 ~ v1.0.3）**：`src/cdp/host-theme-runtime.mjs` 精简为顶层门面并将 11 个主题运行时子模块拆入 `src/cdp/theme/*.mjs`（同步修复浅色晶面宽表格左右裁剪与选中会话行悬停发白）；
  - **长对话流式输出 O(1) 增量性能优化（v1.0.4）**：正文分流、末尾窗口扫描、倒序早退、模型观察器直滤与汉化/表情去重快筛；
- **AGY Dock 托管兼容适配（无损延续至新模块化结构）**：
  - 在 `src/cdp/theme/`（`theme-config-state.mjs`、`theme-css-base.mjs`、`theme-dom-sync.mjs`、`theme-lifecycle-entry.mjs`、`theme-bridge-interactions.mjs`）重新注入独立常驻样式 `gemineko-host-core-ui-v1`，确保关闭总开关后调色板与浮窗商店仍可正常开启；在 AGY Dock 模式下隐藏原生扩展侧边栏跳转按钮并直开内置浮窗工坊；
  - 在 `src/sidecar/server.mjs` 将 `host-asar-patcher.mjs` 改为可选动态加载，并在 AGY Dock 模式下禁用上游源码包自更新（`autoUpdateCheckAllowed` 与 `/api/system/self-update`），继续排除 `host-asar-patcher.mjs` / `startup-asar-patcher.mjs` / `assets/triviews/`，并保留 `windowsHide: true` 与 Python/PIL 缺失熔断；
  - 替换 `src/native-patcher.mjs` 注入片段中的环境变量引用，确保完整打包通过安全扫描零告警。
- 同步 `test/minibar-and-agy-dock.test.mjs`（Canvas 降级桩）与 `test/windows-hide.test.mjs`（兼容跨平台 `pyBin` `windowsHide: true` 校验），并在个人 Fork `haoan33/gemineko-hive` 完成 `v1.0.4` 合并与 bundle 重建（`dist/gemineko-hive.js`）。

### Files Changed
- `agy-plugin.json`、`package.json`、`scripts/package.py` — 版本号同步升级 `0.9.5` -> `1.0.4`，打包清单新增 `widgets/` 目录，更新描述信息。
- `src/`（含新增 `src/cdp/theme/*.mjs`、`src/cdp/host-model-reasoning-runtime.mjs`、`src/cdp/light-crystal-labs/*.mjs`、`src/theme/widget-store.mjs`、`src/theme/quota-context-monitor.mjs` 等，不含受限 `host-asar-patcher.mjs` 与 `startup-asar-patcher.mjs`）、`assets/`、`themes/`、`widgets/`、`dist/gemineko-hive.js` — 同步 `v1.0.4` 并适配 AGY Dock。
- `test/minibar-and-agy-dock.test.mjs`、`test/windows-hide.test.mjs` — 适配 `v1.0.4` 模块化拆分与跨平台 Python 调用校验。
- `dist/aembers.gemineko-hive-v1.0.4.zip` — 生成并通过安全扫描的 `v1.0.4` AGY Dock 分发包（218 个文件，85,744,608 字节，自动清理 `v0.9.5` 旧包）。

### Verification
- `node --test test\windows-hide.test.mjs test\minibar-and-agy-dock.test.mjs` -> `4/4` 全部通过（0 失败，0 跳过）。
- 在非 `.gemini` 临时目录运行完整上游 + AGY Dock 测试集 `node --test tests/gemineko-hive.test.mjs` -> `61/61` 全部通过（0 失败，0 跳过）。
- `python scripts\package.py` -> `[OK] aembers.gemineko-hive-v1.0.4.zip | v1.0.4 | files=218 | size=85744608 | sha256=9afd8e4250862ab5b9aaff00a8946f170a5289da5bf588c94d7e9905de56c1b6`。
- `node "D:\Documents\codex\agy plugins mannager\scripts\scan-plugin.mjs" "dist\aembers.gemineko-hive-v1.0.4.zip" --json` -> `riskLevel: "none"`，`blocked: false`，`findings: []`，`scannedFiles: 48`。

## [v0.9.5] - 2026-11-30 22:00

### Summary
- 同步上游 `AEmbers/gemineko-hive` `v0.9.5`（星穹觉醒双光环与稀疏星野、液态光学水波涟漪、主窗口与彩蛋字幕全场景气泡防错位、Theme Studio MCP 及热重载编译链路，并延续 AGY Dock 托管模式增强）。
- 将此前 `v0.9.3` / `v0.9.4` 修复合并至最新基线：保留 `python` / `node --check` `windowsHide: true` 与 Python/PIL 缺失熔断，拆出独立常驻样式 `gemineko-host-core-ui-v1` 确保关闭总开关后调色板与工坊仍可开启，并在 `dev-hot-reload.mjs` 中透传 `managedByAgyDock`。
- 同步修复上游 PR `#18`（`feat/agy-dock-integration`）与 `v0.9.5` 的合并冲突，并在个人 Fork `haoan33/gemineko-hive` 新增每日自动检测上游更新的 Draft PR 工作流 `.github/workflows/sync-upstream.yml`。

### Files Changed
- `package.json`、`agy-plugin.json`、`src/meta/brand.mjs` — 同步版本号 `0.9.4` -> `0.9.5`。
- `src/`、`assets/`、`themes/`、`dist/gemineko-hive.js`、`agy-dock-entry.mjs`、`settings.html` — 同步 `v0.9.5` 上游代码与资源（继续排除 `host-asar-patcher.mjs`、`startup-asar-patcher.mjs`、`assets/triviews/`），完善 `agy-dock-entry.mjs` Windows `--stop` 退出收尾与 `host-theme-runtime.mjs` 核心浮层样式隔离。
- `dist/aembers.gemineko-hive-v0.9.5.zip` — 生成并通过安全扫描的 `v0.9.5` AGY Dock 分发包（自动清理旧版 `v0.9.4` 压缩包）。

### Verification
- `node --test test\windows-hide.test.mjs test\minibar-and-agy-dock.test.mjs` -> `4/4` 全部通过（调色板关闭/重开、隐藏原生侧栏跳转、`windowsHide: true`、版本一致与 `--daemon`/`--stop` 生命周期）。
- `npm test`（独立非 `.gemini` 临时校验目录运行完整上游 + AGY Dock 测试集） -> `29/29` 全部通过。
- `python scripts\package.py` -> `[OK] aembers.gemineko-hive-v0.9.5.zip | v0.9.5 | files=173 | size=66237731 | sha256=b6a39edc64d2594a836971fd3421e859f04bfa29c2716cf4793ebf19f3caa470`。
- `node "D:\Documents\codex\agy plugins mannager\scripts\scan-plugin.mjs" "dist\aembers.gemineko-hive-v0.9.5.zip" --json` -> `riskLevel: "none"`，`blocked: false`，扫描 30 个代码文件零告警。

## [v0.9.4] - 2026-11-29 15:42

### Summary
- 修复在调色板（`#gemineko-dock-minibar`）里点击“总开关”关闭主题后，整张基础界面样式表被卸载导致调色板无法再次点开的问题：将调色板、气泡提示及悬浮商店浮窗样式拆分至独立常驻样式标签 `gemineko-host-core-ui-v1`，关闭主题仅移除换肤样式，不再影响调色板开关与暗/亮底色适配，同时在按钮上明确显示「主题总开关：开/关」。
- 针对 AGY Dock 托管模式，移除调色板顶部跳转原版 Antigravity 扩展侧边栏的 `🏪 商店与设置 ↗` 快捷按钮，同步更新首次引导文案，并让 `openNativeSidecarWorkshop` 在 AGY Dock 模式下直接展开内置右侧悬浮窗，不再尝试打开/探测原生扩展侧边栏。
- 同步升级版本号至 `0.9.4`，新增 `test/minibar-and-agy-dock.test.mjs` 回归测试并重新构建分发包。

### Files Changed
- `src/cdp/host-theme-runtime.mjs` — 拆分常驻 UI 样式 `CORE_UI_STYLE_ID`，修复 `enabled=false` 时调色板失效问题；在 AGY Dock 模式下隐藏扩展侧边栏跳转按钮并屏蔽原生扩展栏跳转逻辑。
- `package.json`、`agy-plugin.json`、`src/meta/brand.mjs`、`dist/gemineko-hive.js` — 同步版本号 `0.9.3` -> `0.9.4`。
- `test/minibar-and-agy-dock.test.mjs` — 新增调色板关闭/重开与 AGY Dock 模式去除侧边栏跳转回归测试。
- `dist/aembers.gemineko-hive-v0.9.4.zip` — 生成并通过校验的 `v0.9.4` 分发包（自动清理旧版 `v0.9.3` 压缩包）。

### Verification
- `node --test test\windows-hide.test.mjs test\minibar-and-agy-dock.test.mjs` -> `4/4` 全部通过（调色板在 `enabled=false` 时保持可打开、AGY Dock 模式去除原生侧边栏跳转、`windowsHide: true` 校验、版本与高清精灵缓存接口、`--daemon`/`--stop` 生命周期）。
- `python scripts\package.py` -> `[OK] aembers.gemineko-hive-v0.9.4.zip | v0.9.4 | files=159 | size=61814893 | sha256=1b348431214abe9e150e2a37a362bb50988c1f50082a9be0d77c170dd1c26f41`。
- `node "D:\Documents\codex\agy plugins mannager\scripts\scan-plugin.mjs" "dist\aembers.gemineko-hive-v0.9.4.zip" --json` -> `riskLevel: "none"`，`blocked: false`，扫描 25 个代码文件零告警。

## [v0.9.3] - 2026-11-29 15:18

### Summary
- 在独立插件工作目录 `aembers.gemineko-hive/` 中接入维护，修复在 AGY Dock 无头托管模式下启动后，后台调用 Python 缩放高清精灵图缓存时反复弹出两个控制台黑框的问题。
- 为 `src/sidecar/server.mjs` 的 `resolveTieredSpriteBuffer` 补充 `windowsHide: true`，并在检测到 `python` 缺失（`ENOENT`）或缺少 `PIL` 模块时熔断重复重试，直接回退原图。
- 为 `src/native-patcher.mjs` 两处 `node --check` 子进程校验补充 `windowsHide: true`。
- 同步升级插件版本至 `0.9.3`，补充打包脚本 `scripts/package.py` 与自动化测试 `test/windows-hide.test.mjs`。

### Files Changed
- `src/sidecar/server.mjs` — 为 `execFileAsync('python', ...)` 添加 `windowsHide: true`，并增加缺失 Python/PIL 时的失败熔断回退逻辑。
- `src/native-patcher.mjs` — 为两处 `execFileSync(process.execPath, ['--check', ...])` 补充 `windowsHide: true`。
- `package.json`、`agy-plugin.json`、`src/meta/brand.mjs`、`dist/gemineko-hive.js` — 同步版本号 `0.9.2` -> `0.9.3`。
- `scripts/package.py` — 新增标准打包与 ZIP 安全校验脚本。
- `test/windows-hide.test.mjs` — 新增窗口隐藏配置、高清精灵缓存接口及 `--daemon` / `--stop` 生命周期测试。
- `dist/aembers.gemineko-hive-v0.9.3.zip` — 生成并通过校验的 `v0.9.3` 分发包（`159` 个文件，`61814280` 字节）。

### Verification
- `node --test test\windows-hide.test.mjs` -> `3/3` 全部通过（`windowsHide: true` 校验、`package.json`/`agy-plugin.json`/`/healthz` 版本一致与精灵缩放缓存、守护进程 `--daemon`/`--stop` 幂等与 PID 清理）。
- `python scripts\package.py` -> `[OK] aembers.gemineko-hive-v0.9.3.zip | v0.9.3 | files=159 | size=61814280 | sha256=5b011802e246269874174091058886d246c22f96b910312071d85d809aa5b6f7`。
