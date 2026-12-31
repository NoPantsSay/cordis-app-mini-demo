# Done

## 已完成

- 使用官方 `cordis@4.0.0-rc.16` 初始化 TypeScript + pnpm 工程。
- 实现插件元数据、本地市场目录和 JSON 状态持久化。
- 实现插件安装、卸载、加载、卸载运行实例、启用和禁用。
- 添加 host 和 client 两个示例插件。
- 实现 `plugins`、`market`、`install`、`uninstall`、`enable`、`disable`、`unload`、`run` CLI 命令。
- 添加 PluginManager 生命周期与市场测试。
- 补充插件生命周期、持久化、市场和插件接口的关键注释。
- 修正 README 中 `pnpm start -- market` 的写法（pnpm 会把 `--` 原样传给脚本）。
- 构建时为 `dist/cli.js` 添加可执行权限，支持 `node dist/cli.js <cmd>` 与 `./dist/cli.js <cmd>` 直接运行。
- 实现插件异常隔离：单个插件加载失败会回收已创建的 Fiber 并记录错误，`initialize()` 继续加载其他插件，不影响整个应用；`list()` 和 `plugins` 命令展示失败状态与错误信息。
- 为 `PluginManager` 增加可注入的 `entries` 与 `importModule` 选项，便于测试失败场景和后续扩展。
- 添加插件加载失败记录与启动隔离的测试。
- 复用 `defaultState` 初始化 `PluginManager.state`，市场导入重命名为 `defaultMarket`。
- `importFromDisk` 仅对候选模块文件缺失继续尝试，模块内部错误直接抛出。
- 支持 `install <path>` 安装本地插件文件或目录，条目和配置持久化到状态文件，并支持 `uninstall` 清理。
- 支持插件 `metadata.config` 默认配置、持久化用户配置及 `config <id> <json>` 命令，支持 `metadata.inject` 依赖声明。
- 新增 `pluginManagerPlugin`，将 `PluginManager` 自身作为 Cordis 插件加载并通过服务暴露给 CLI。
- 添加本地插件安装、模块错误透传、配置热重载、inject 依赖与 PluginManager 插件化测试。

- 移除 CLI 的 `unload` 命令：CLI 是短生命周期进程，启动加载、退出释放，运行时粒度的 load/unload 命令无持久效果；`PluginManager.load/unload` 仍保留供 `initialize`/`install`/`enable`/`configure` 内部使用（后续 Electron 长驻进程也会用到）。
- 接入官方 `@cordisjs/logger` 与 `@cordisjs/logger-console`：新增 `setupLogger()` 在根 `Context` 加载 `LoggerService`（`std:logger`）和 `ConsoleExporter`；支持通过配置项或 `std:logger.exporter()` 注册自定义 exporter（文件、IPC 等）。
- `PluginManager` 的加载失败与安装、启用、禁用、卸载、配置、加载/卸载状态日志统一改为走 `std:logger`。
- 新增日志集成测试，覆盖控制台 exporter、自定义 exporter 与 PluginManager 日志。

## 验证记录

- `pnpm typecheck`：通过。
- `pnpm test`：14 项测试通过。
- `pnpm build`：通过。
- CLI 冒烟测试：`plugins`、`install`（市场与本地路径）、`config`、`run`、`market`、`uninstall` 均正常；日志由 `std:logger` + 控制台 exporter 输出。

## 依赖更新

- 将 `cordis` 升级到 `^4.0.0-rc.17`；`tsx` 更新到 `^4.23.18`，`@types/node` 更新到 `^25.9.13`。
- `cordis@4.0.0-rc.17` 的 `provide` API 变更：`ctx.provide(name, value)` 改为组件声明 `provide: [...]` + 插件内 `ctx.set(name, value)`。已适配 `PluginManager`、`host-greeting` 插件和测试。
