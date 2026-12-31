# Cordis App Mini Demo

一个使用官方 `cordis` 包构建的最小 TypeScript CLI 应用。

## 环境要求

- Node.js 22 或更高版本
- pnpm 12

## 常用命令

```bash
pnpm install
pnpm dev market
pnpm dev install host-greeting
pnpm dev install ./path/to/local-plugin.mjs
pnpm dev plugins
pnpm dev disable host-greeting
pnpm dev enable host-greeting
pnpm dev config client-status '{"label":"Status","readyText":"ok"}'
pnpm dev uninstall host-greeting
pnpm dev run
```

插件状态保存在 `~/.config/cordis-app-mini-demo/plugins.json`。

本地市场包含以下插件：

- `host-greeting`：通过 Cordis Fiber 注册一个 Host 端问候服务，支持 `config.message`。
- `client-status`：提供一个简单的 Client 端状态视图，支持 `config.label` 与 `config.readyText`。

插件模块可导出 `metadata`、默认导出的 Cordis 插件函数以及可选的 `render` 函数；
`metadata` 支持 `provide` 声明提供的服务、`inject` 声明依赖服务、`config` 提供默认配置。
`install` 支持市场 id，也支持本地插件文件或目录（目录会读取 `package.json` 的 `cordis`/`main` 或 `index.ts`/`index.mjs`/`index.js`）。
`PluginManager` 自身也通过 `pluginManagerPlugin` 作为 Cordis 插件加载。

## 日志

根 `Context` 通过 `setupLogger()`（见 [src/app/logger.ts](./src/app/logger.ts)）加载官方
`@cordisjs/logger`（`std:logger` 服务）与 `@cordisjs/logger-console` 控制台 exporter。
`PluginManager` 的安装、启用、禁用、卸载、加载失败等日志统一写入 `std:logger`。

如需接入文件或 IPC 等自定义日志输出，可在 `setupLogger(root, { exporters: [...] })` 中传入
exporter，或在根 `Context` 上通过 `root.get('std:logger')?.exporter(...)` 追加注册。

## 开发与验证

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm start market
```

## TypeScript 与 JavaScript

开发阶段使用 `tsx` 直接运行 TypeScript，无需先编译：

```bash
pnpm dev market
```

正式构建会把 TypeScript 编译到 `dist/`：

```bash
pnpm build
pnpm start market
```
