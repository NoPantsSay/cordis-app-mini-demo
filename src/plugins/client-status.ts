import type { Context } from 'cordis'
import type { PluginMetadata } from './types.js'

export const metadata: PluginMetadata = {
  id: 'client-status',
  name: 'Client Status',
  description: 'A client-side contribution that renders a status panel.',
  kind: 'client',
}

export default function clientStatus(_ctx: Context): () => void {
  // 当前示例插件没有运行时资源；render 导出表示一个可被
  // PluginManager 发现并渲染的 client 端贡献。
  return () => {}
}

export function render(): string {
  return 'Client status: ready'
}
