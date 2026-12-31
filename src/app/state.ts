import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'
import type { MarketEntry } from './market.js'

export interface AppState {
  installed: string[]
  enabled: Record<string, boolean>
  // 每个插件的用户配置，未设置时回退到插件 metadata.config。
  configs: Record<string, unknown>
  // 通过本地路径安装的插件条目，重启后仍可在市场中发现。
  localPlugins: Record<string, MarketEntry>
}

export const defaultState: AppState = {
  installed: [],
  enabled: {},
  configs: {},
  localPlugins: {},
}

export class StateStore {
  // 第一阶段使用单个 JSON 文件保存状态，便于检查和调试；
  // 后续可以替换为真正的配置服务，而无需改动调用方。
  constructor(private readonly file: string = join(homedir(), '.config', 'cordis-app-mini-demo', 'plugins.json')) {}

  async load(): Promise<AppState> {
    try {
      const value = JSON.parse(await readFile(this.file, 'utf8')) as Partial<AppState>
      // 逐字段校验并补默认值，兼容旧版本状态文件。
      return {
        installed: Array.isArray(value.installed) ? value.installed : [],
        enabled: value.enabled && typeof value.enabled === 'object' ? value.enabled : {},
        configs: value.configs && typeof value.configs === 'object' ? value.configs : {},
        localPlugins: value.localPlugins && typeof value.localPlugins === 'object' ? value.localPlugins : {},
      }
    } catch (error) {
      // 找不到文件表示首次运行，而不是配置已损坏。
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return structuredClone(defaultState)
      throw new Error(`Failed to read plugin state: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  async save(state: AppState): Promise<void> {
    await mkdir(dirname(this.file), { recursive: true })
    await writeFile(this.file, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  }
}
