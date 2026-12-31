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
pnpm dev plugins
pnpm dev disable host-greeting
pnpm dev enable host-greeting
pnpm dev unload host-greeting
pnpm dev uninstall host-greeting
pnpm dev run
```

插件状态保存在 `~/.config/cordis-app-mini-demo/plugins.json`。

本地市场包含以下插件：

- `host-greeting`：通过 Cordis Fiber 注册一个 Host 端问候服务。
- `client-status`：提供一个简单的 Client 端状态视图。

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
