# Todo

## 已完成

- [x] 初始化 pnpm 和 TypeScript 工程
- [x] 定义插件元数据和生命周期接口
- [x] 实现插件状态持久化
- [x] 实现插件加载、卸载、启用和禁用
- [x] 实现本地插件市场模型
- [x] 添加 host 端示例插件
- [x] 添加 client 端示例插件
- [x] 实现 CLI 命令
- [x] 添加生命周期和市场测试
- [x] 验证 build、test 和 typecheck
- [x] 实现插件异常隔离与失败状态展示
- [x] 添加插件加载失败记录与启动隔离测试
- [x] 复用 `defaultState` 初始化 `PluginManager.state`，消除重复定义
- [x] 解决 `market()` 方法与导入的 `market` 同名冲突（重命名导入为 `defaultMarket`）
- [x] `importFromDisk` 区分模块不存在与模块内部报错，避免吞掉真实错误
- [x] 支持从本地目录/路径安装插件（真正的本地插件安装）
- [x] 支持插件 `config` 配置与 `inject` 依赖声明
- [x] 将 `PluginManager` 自身改为 Cordis 插件（贯彻“一切皆插件”）
- [x] 将 `cordis` 升级到 `^4.0.0-rc.17`，并适配 `provide` 新 API（组件声明 `provide` + `ctx.set`）

## 未完成（按顺序）

### 1. 官方组件接入（可选，按需）

- [ ] 接入 `@cordisjs/logger` + `@cordisjs/logger-console`
  - [ ] 根 `Context` 加载 `LoggerService` 与 `ConsoleExporter`
  - [ ] `PluginManager` 的加载失败、状态变化等日志改走 `std:logger`
  - [ ] 保留自定义 exporter 能力（UI/Electron 阶段可接文件、IPC）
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
