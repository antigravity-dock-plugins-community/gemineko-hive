# 上游同步待办（v1.2.22）

- 上游仓库：[AEmbers/gemineko-hive](https://github.com/AEmbers/gemineko-hive)
- 最新版本：[v1.2.22](https://github.com/AEmbers/gemineko-hive/releases/tag/v1.2.22)
- 检测时间：2026-12-30 23:50 UTC
- 构建：**skipped** · 测试：**skipped** · 打包：**skipped**

以下文件、安全提醒或检查在自动解决常规冲突后仍需人工或 AI 协助处理：

```
.gitignore
src/mcp/theme-studio-server.mjs
src/sidecar/mobile-connect-manager.mjs
src/sidecar/server.mjs
src/theme/gemineko-runtime.js
[SECURITY] src/mcp/lifecycle-tools.mjs (TASKKILL)
[SECURITY] src/sidecar/mobile-connect-manager.mjs (SCHEDULED_TASK)
```

本地执行参考：
```bash
git fetch upstream --no-tags "+refs/tags/*:refs/upstream-tags/*"
git merge --no-commit --no-ff refs/upstream-tags/v1.2.22
node scripts/sync-auto-resolve.mjs --upstream-tag "v1.2.22"
npm run build && npm test && npm run package:agy-dock
```
