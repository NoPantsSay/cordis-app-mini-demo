import type { Context } from 'cordis'
import type { PluginMetadata } from './types.js'

export const metadata: PluginMetadata = {
  id: 'host-greeting',
  name: 'Host Greeting',
  description: 'A host-side plugin that registers a greeting service.',
  kind: 'host',
  provide: ['demo:greeting'],
  config: { message: 'Hello from the Cordis host plugin!' },
}

export default function hostGreeting(ctx: Context, config?: { message?: string }): () => void {
  const message = config?.message ?? 'Hello from the Cordis host plugin!'
  // 通过 Cordis 注册服务，而不是暴露为全局变量。
  ctx.set('demo:greeting', () => message)
  return () => {
    // 插件卸载时，同时移除演示服务及其相关资源。
  }
}
