import type { Context, Fiber } from 'cordis'

export type PluginKind = 'host' | 'client'

export interface PluginMetadata {
  id: string
  name: string
  description: string
  kind: PluginKind
}

export interface PluginModule {
  metadata: PluginMetadata
  // 默认导出负责创建 Cordis 插件 Fiber，并在其作用域内管理插件资源。
  default: (ctx: Context) => void | Fiber | Promise<void | Fiber>
  // 可选的 client 端贡献由 CLI Host 负责渲染。
  render?: () => string
}
