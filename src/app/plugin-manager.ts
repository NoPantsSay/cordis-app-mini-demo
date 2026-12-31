import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { Context, type Fiber } from 'cordis'
import type { PluginModule } from '../plugins/types.js'
import { market, type MarketEntry } from './market.js'
import { StateStore, type AppState } from './state.js'

export interface PluginStatus {
  id: string
  name: string
  kind: 'host' | 'client'
  installed: boolean
  enabled: boolean
  loaded: boolean
  failed: boolean
  error: string | null
}

export interface PluginManagerOptions {
  store?: StateStore
  entries?: readonly MarketEntry[]
  // 允许替换模块导入逻辑，便于测试失败场景以及后续支持本地目录插件。
  importModule?: (entry: MarketEntry) => Promise<PluginModule>
}

export class PluginManager {
  // 已加载插件与持久化状态分开记录：unload 只移除当前 Fiber，
  // enabled 表示的是用户期望的持久化状态。
  private state: AppState
  private readonly store: StateStore
  private readonly entries: readonly MarketEntry[]
  private readonly importModule: (entry: MarketEntry) => Promise<PluginModule>
  private readonly fibers = new Map<string, Fiber>()
  private readonly modules = new Map<string, PluginModule>()
  // 记录每个插件最近一次加载失败的原因，供状态查询和 CLI 展示。
  private readonly failures = new Map<string, string>()

  constructor(
    private readonly root: Context,
    options: PluginManagerOptions = {},
  ) {
    this.state = { installed: [], enabled: {} }
    this.store = options.store ?? new StateStore()
    this.entries = options.entries ?? market
    this.importModule = options.importModule ?? ((entry) => this.importFromDisk(entry))
  }

  async initialize(): Promise<void> {
    this.state = await this.store.load()
    // disabled 表示期望状态，而不只是当前是否已加载。
    for (const id of this.state.installed) {
      if (this.state.enabled[id] === false) continue
      try {
        await this.load(id)
      } catch {
        // 单个插件加载失败只记录错误，不阻断其他插件和整个应用启动；
        // 具体错误可通过 list() 查看。
      }
    }
  }

  async install(id: string): Promise<void> {
    const entry = this.findEntry(id)
    if (!this.state.installed.includes(id)) this.state.installed.push(id)
    this.state.enabled[id] = true
    await this.store.save(this.state)
    await this.load(entry.id)
  }

  async uninstall(id: string): Promise<void> {
    this.findEntry(id)
    await this.disable(id)
    this.state.installed = this.state.installed.filter((value) => value !== id)
    delete this.state.enabled[id]
    this.failures.delete(id)
    await this.store.save(this.state)
  }

  async enable(id: string): Promise<void> {
    this.findEntry(id)
    if (!this.state.installed.includes(id)) throw new Error(`Plugin "${id}" is not installed`)
    this.state.enabled[id] = true
    await this.store.save(this.state)
    await this.load(id)
  }

  async disable(id: string): Promise<void> {
    this.findEntry(id)
    const fiber = this.fibers.get(id)
    if (fiber) {
      // 销毁 Fiber 会释放该插件通过 Cordis 注册的全部资源。
      await fiber.dispose()
      this.fibers.delete(id)
    }
    this.modules.delete(id)
    this.state.enabled[id] = false
    this.failures.delete(id)
    await this.store.save(this.state)
  }

  async load(id: string): Promise<void> {
    if (this.fibers.has(id)) return
    if (!this.state.installed.includes(id)) throw new Error(`Plugin "${id}" is not installed`)

    const entry = this.findEntry(id)
    let fiber: Fiber | undefined
    try {
      const module = await this.importModule(entry)
      if (module.metadata.id !== id) throw new Error(`Plugin "${id}" exports mismatched metadata`)

      fiber = this.root.use(module.default)
      await fiber
      this.modules.set(id, module)
      this.fibers.set(id, fiber)
      this.failures.delete(id)
    } catch (error) {
      // 加载失败时清理已创建的 Fiber，避免残留资源；错误记录后由调用方决定是否继续。
      if (fiber) await fiber.dispose().catch(() => {})
      const message = error instanceof Error ? error.message : String(error)
      this.failures.set(id, message)
      throw new Error(`Failed to load plugin "${id}": ${message}`)
    }
  }

  async unload(id: string): Promise<void> {
    // unload 是只影响运行时的操作，不会修改持久化的启用状态。
    const fiber = this.fibers.get(id)
    if (!fiber) return
    await fiber.dispose()
    this.fibers.delete(id)
    this.modules.delete(id)
    this.failures.delete(id)
  }

  async list(): Promise<PluginStatus[]> {
    return this.entries.map((entry) => {
      const error = this.failures.get(entry.id) ?? null
      return {
        id: entry.id,
        name: entry.name,
        kind: entry.kind,
        installed: this.state.installed.includes(entry.id),
        enabled: this.state.enabled[entry.id] === true,
        loaded: this.fibers.has(entry.id),
        failed: error !== null,
        error,
      }
    })
  }

  market(): MarketEntry[] {
    return [...this.entries]
  }

  renderClientViews(): string[] {
    return [...this.modules.entries()]
      .map(([id, module]) => module.render?.() ?? null)
      .filter((value): value is string => value !== null)
  }

  private findEntry(id: string): MarketEntry {
    const entry = this.entries.find((item) => item.id === id)
    if (!entry) throw new Error(`Unknown plugin "${id}"`)
    return entry
  }

  private async importFromDisk(entry: MarketEntry): Promise<PluginModule> {
    const candidates = [
      new URL(`../plugins/${entry.module}.js`, import.meta.url),
      new URL(`../plugins/${entry.module}.ts`, import.meta.url),
      pathToFileURL(resolve(process.cwd(), 'src', 'plugins', `${entry.module}.ts`)),
    ]

    let lastError: unknown
    for (const url of candidates) {
      try {
        return await import(url.href) as PluginModule
      } catch (error) {
        lastError = error
      }
    }
    throw new Error(`Failed to load plugin "${entry.id}": ${lastError instanceof Error ? lastError.message : String(lastError)}`)
  }
}
