import type { Context } from 'cordis'
import type { PluginMetadata } from './types.js'

export const metadata: PluginMetadata = {
  id: 'host-greeting',
  name: 'Host Greeting',
  description: 'A host-side plugin that registers a greeting service.',
  kind: 'host',
}

export default function hostGreeting(ctx: Context): () => void {
  // 通过 Cordis 注册服务，而不是暴露为全局变量。
  ctx.provide('demo:greeting', () => 'Hello from the Cordis host plugin!')
  return () => {
    // 插件卸载时，同时移除演示服务及其相关资源。
  }
}
