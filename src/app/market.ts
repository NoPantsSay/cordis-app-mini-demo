import type { PluginKind } from '../plugins/types.js'

export interface MarketEntry {
  id: string
  name: string
  description: string
  kind: PluginKind
  module: string
}

// CLI 阶段暂时使用本地目录；后续可以由包注册表或远程插件市场提供相同接口。
export const market: MarketEntry[] = [
  {
    id: 'host-greeting',
    name: 'Host Greeting',
    description: 'Registers a greeting service on the Cordis host.',
    kind: 'host',
    module: 'host-greeting',
  },
  {
    id: 'client-status',
    name: 'Client Status',
    description: 'Adds a simple client status panel contribution.',
    kind: 'client',
    module: 'client-status',
  },
]
