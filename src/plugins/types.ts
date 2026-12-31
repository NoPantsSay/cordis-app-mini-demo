import type { Context, Fiber } from 'cordis'

export type PluginKind = 'host' | 'client'

export interface PluginMetadata {
  id: string
  name: string
  description: string
  kind: PluginKind
  // 插件依赖的 Cordis 服务名，服务缺失时由 Cordis 挂起插件 Fiber。
  inject?: string[]
  // 插件提供的 Cordis 服务名，需要配合 ctx.set(name, value) 赋值。
  provide?: string[]
  // 插件默认配置，可通过 PluginManager.configure() 覆盖。
  config?: Record<string, unknown>
}

export interface PluginModule {
  metadata: PluginMetadata
  // 默认导出负责创建 Cordis 插件 Fiber，并在其作用域内管理插件资源。
  default: (ctx: Context, config?: any) => void | Fiber | Promise<void | Fiber>
  // 可选的 client 端贡献由 CLI Host 负责渲染。
  render?: (config?: any) => string
}
