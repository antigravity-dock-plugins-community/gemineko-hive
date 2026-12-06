# 上游同步待办（v1.2.4）

- 上游仓库：[AEmbers/gemineko-hive](https://github.com/AEmbers/gemineko-hive)
- 最新版本：[v1.2.4](https://github.com/AEmbers/gemineko-hive/releases/tag/v1.2.4)
- 检测时间：2026-12-06 05:11 UTC

以下文件与 AGY Dock 适配分支存在合并冲突，需要人工或 AI 协助解决冲突并重新构建测试：

```
agy-market.json
dist/gemineko-hive.js
package.json
plugin.json
src/cdp/host-injector.mjs
src/cdp/theme/theme-bridge-interactions.mjs
src/cdp/theme/theme-css-base.mjs
src/cdp/theme/theme-dom-sync.mjs
src/cdp/theme/theme-lifecycle-entry.mjs
src/sidecar/server.mjs
```

本地执行参考：
```bash
git fetch upstream --no-tags "+refs/tags/*:refs/upstream-tags/*"
git merge refs/upstream-tags/v1.2.4
npm run build && npm test && npm run package:agy-dock
```
