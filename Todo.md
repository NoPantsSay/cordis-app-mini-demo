# Todo

## 待办（按顺序）

### 0. 插件列表展示 app 自身插件

- [ ] `plugins` 命令除用户安装/市场插件外，也展示 app 自身加载的 Cordis 插件（如 `logger`、`logger-console`、`plugin-manager`）
  - [ ] 标注插件来源（app / market / local）
  - [ ] app 插件状态取自根 `Context` 组件注册表中的实际 Fiber 状态，只读展示

### 1. 官方组件接入（可选，按需）

- [ ] 评估并接入 `@cordisjs/cli`
  - [ ] 将 [cli.ts](./src/cli.ts) 的手写 `switch` 与 `usage()` 改为 `std:cli` 的声明式命令
  - [ ] 让插件可注册自己的 CLI 子命令（依赖 `ctx.effect` 自动清理）
  - [ ] 注意 `executeArgv()` 出错会 `process.exit(1)`，测试与嵌入场景改用 `execute()`

### 2. UI 阶段

- [ ] 统一插件组织方式：将内置插件改为目录式（`package.json` + `index.ts`），与本地插件安装的目录解析保持一致
- [ ] 使用 Vite 搭建前端界面
- [ ] 设计 UI 与 `PluginManager` 的通信接口（先以本地 HTTP/JSON API 形式提供，Electron 阶段可替换为 IPC）
- [ ] 提供插件管理的图形界面（安装、启用、禁用、卸载、市场）
- [ ] client 端插件视图在 UI 中渲染

### 3. Electron 外壳（最后）

- [ ] 接入 Electron 主进程，复用 `PluginManager`
- [ ] 通过 IPC 将主进程的插件能力暴露给渲染进程（复用 UI 阶段的通信接口）
- [ ] 配置 Electron 启动与打包
