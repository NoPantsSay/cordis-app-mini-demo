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

## 验证记录

- `pnpm typecheck`：通过。
- `pnpm test`：6 项测试通过。
- `pnpm build`：通过。
