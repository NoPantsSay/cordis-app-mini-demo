import { readFile, stat } from 'node:fs/promises'
import { isAbsolute, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Context, type Fiber } from 'cordis'
import type { LoggerType } from '@cordisjs/logger'
import type { PluginModule } from '../plugins/types.js'
import { market as defaultMarket, type MarketEntry } from './market.js'
import { StateStore, defaultState, type AppState } from './state.js'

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
  private state: AppState = structuredClone(defaultState)
  private readonly store: StateStore
  private readonly marketEntries: readonly MarketEntry[]
  private readonly importModule: (entry: MarketEntry) => Promise<PluginModule>
  private readonly fibers = new Map<string, Fiber>()
  private readonly modules = new Map<string, PluginModule>()
  // 记录每个插件最近一次加载失败的原因，供状态查询和 CLI 展示。
  private readonly failures = new Map<string, string>()

  constructor(
    private readonly root: Context,
    options: PluginManagerOptions = {},
  ) {
    this.store = options.store ?? new StateStore()
    this.marketEntries = options.entries ?? defaultMarket
    this.importModule = options.importModule ?? ((entry) => this.importFromDisk(entry))
  }

  // 统一通过 Cordis 官方 std:logger 服务记录管理器日志；未加载日志服务时静默降级。
  private log(level: LoggerType, format: string, ...args: unknown[]): void {
    this.root.get('std:logger')?.('plugin-manager')[level](format, ...args)
  }

  async initialize(): Promise<void> {
    this.state = await this.store.load()
    this.log('debug', 'initializing %d installed plugin(s)', this.state.installed.length)
    // disabled 表示期望状态，而不只是当前是否已加载。
    for (const id of this.state.installed) {
      if (this.state.enabled[id] === false) continue
      try {
        await this.load(id)
      } catch {
        // load() 已通过 std:logger 记录失败原因；
        // 单个插件加载失败不阻断其他插件和整个应用启动，具体错误可通过 list() 查看。
      }
    }
  }

  // 支持市场插件 id，也支持直接安装本地插件文件或目录。
  async install(idOrPath: string): Promise<string> {
    const entry = this.tryFindEntry(idOrPath)
    if (!entry) {
      const modulePath = await this.resolveLocalModulePath(idOrPath)
      if (modulePath) return this.installLocal(modulePath)
      throw new Error(`Unknown plugin "${idOrPath}"`)
    }
    if (!this.state.installed.includes(entry.id)) this.state.installed.push(entry.id)
    this.state.enabled[entry.id] = true
    await this.store.save(this.state)
    await this.load(entry.id)
    this.log('info', 'installed and enabled plugin "%s"', entry.id)
    return entry.id
  }

  async uninstall(id: string): Promise<void> {
    this.findEntry(id)
    await this.disable(id)
    this.state.installed = this.state.installed.filter((value) => value !== id)
    delete this.state.enabled[id]
    delete this.state.configs[id]
    delete this.state.localPlugins[id]
    this.failures.delete(id)
    await this.store.save(this.state)
    this.log('info', 'uninstalled plugin "%s"', id)
  }

  async enable(id: string): Promise<void> {
    this.findEntry(id)
    if (!this.state.installed.includes(id)) throw new Error(`Plugin "${id}" is not installed`)
    this.state.enabled[id] = true
    await this.store.save(this.state)
    await this.load(id)
    this.log('info', 'enabled plugin "%s"', id)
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
    this.log('info', 'disabled plugin "%s"', id)
  }

  async load(id: string): Promise<void> {
    if (this.fibers.has(id)) return
    if (!this.state.installed.includes(id)) throw new Error(`Plugin "${id}" is not installed`)

    const entry = this.findEntry(id)
    let fiber: Fiber | undefined
    try {
      const module = await this.importModule(entry)
      if (module.metadata.id !== id) throw new Error(`Plugin "${id}" exports mismatched metadata`)

      const config = this.state.configs[id] ?? module.metadata.config
      // 通过组件对象为导入的插件函数附加 inject 依赖声明。
      const component = {
        name: `plugin:${id}`,
        apply: module.default,
        ...(module.metadata.inject ? { inject: module.metadata.inject } : {}),
        ...(module.metadata.provide ? { provide: module.metadata.provide } : {}),
      }
      fiber = this.root.use(component, config)
      await fiber
      this.modules.set(id, module)
      this.fibers.set(id, fiber)
      this.failures.delete(id)
      this.log('debug', 'loaded plugin "%s"', id)
    } catch (error) {
      // 加载失败时清理已创建的 Fiber，避免残留资源；错误记录后由调用方决定是否继续。
      if (fiber) await fiber.dispose().catch(() => {})
      const message = error instanceof Error ? error.message : String(error)
      this.failures.set(id, message)
      this.log('error', 'Failed to load plugin "%s": %s', id, message)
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
    this.log('debug', 'unloaded plugin "%s"', id)
  }

  // 更新插件配置；若插件正在运行则重新加载以应用新配置。
  async configure(id: string, config: unknown): Promise<void> {
    this.findEntry(id)
    if (!this.state.installed.includes(id)) throw new Error(`Plugin "${id}" is not installed`)
    this.state.configs[id] = config
    await this.store.save(this.state)
    if (this.fibers.has(id)) {
      await this.unload(id)
      await this.load(id)
    }
    this.log('info', 'configured plugin "%s"', id)
  }

  async list(): Promise<PluginStatus[]> {
    return this.entries().map((entry) => {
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
    return [...this.entries()]
  }

  renderClientViews(): string[] {
    const views: string[] = []
    for (const [id, module] of this.modules) {
      if (!module.render) continue
      const config = this.state.configs[id] ?? module.metadata.config
      views.push(module.render(config))
    }
    return views
  }

  // 内置市场条目 + 已持久化的本地插件条目。
  private entries(): MarketEntry[] {
    const locals = Object.values(this.state.localPlugins)
      .filter((local) => !this.marketEntries.some((entry) => entry.id === local.id))
    return [...this.marketEntries, ...locals]
  }

  private tryFindEntry(id: string): MarketEntry | undefined {
    return this.entries().find((item) => item.id === id)
  }

  private findEntry(id: string): MarketEntry {
    const entry = this.tryFindEntry(id)
    if (!entry) throw new Error(`Unknown plugin "${id}"`)
    return entry
  }

  // 解析本地安装路径：文件直接使用，目录读取 package.json 入口或常见 index 文件。
  // 返回值：本地插件模块绝对路径；若输入不像路径则返回 null 交给市场 id 处理。
  private async resolveLocalModulePath(input: string): Promise<string | null> {
    const pathLike = input.startsWith('.') || isAbsolute(input) || input.includes('/') || input.includes('\\')
    const absolute = resolve(process.cwd(), input)
    const info = await stat(absolute).catch(() => null)
    if (!info) {
      if (pathLike) throw new Error(`Local plugin path not found: ${input}`)
      return null
    }
    if (info.isFile()) return absolute
    if (!info.isDirectory()) throw new Error(`Unsupported local plugin path: ${input}`)

    try {
      const manifest = JSON.parse(await readFile(resolve(absolute, 'package.json'), 'utf8')) as {
        cordis?: string
        main?: string
      }
      const entry = manifest.cordis ?? manifest.main
      if (entry) {
        const target = resolve(absolute, entry)
        if (await stat(target).then((value) => value.isFile()).catch(() => false)) return target
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }

    for (const candidate of ['index.ts', 'index.mjs', 'index.js']) {
      const target = resolve(absolute, candidate)
      if (await stat(target).then((value) => value.isFile()).catch(() => false)) return target
    }
    throw new Error(`Local plugin directory has no entry module: ${input}`)
  }

  private async installLocal(modulePath: string): Promise<string> {
    const module = await import(pathToFileURL(modulePath).href) as PluginModule
    if (!module.metadata || typeof module.metadata.id !== 'string' || typeof module.default !== 'function') {
      throw new Error(`Invalid local plugin module: ${modulePath}`)
    }
    const id = module.metadata.id
    if (this.marketEntries.some((entry) => entry.id === id)) {
      throw new Error(`Plugin id "${id}" conflicts with market plugin`)
    }
    const entry: MarketEntry = {
      id,
      name: module.metadata.name ?? id,
      description: module.metadata.description ?? '',
      kind: module.metadata.kind ?? 'host',
      module: modulePath,
    }
    this.state.localPlugins[id] = entry
    if (!this.state.installed.includes(id)) this.state.installed.push(id)
    this.state.enabled[id] = true
    await this.store.save(this.state)
    await this.load(id)
    this.log('info', 'installed and enabled local plugin "%s"', id)
    return id
  }

  private async importFromDisk(entry: MarketEntry): Promise<PluginModule> {
    // 本地安装的插件直接保存了绝对路径。
    if (isAbsolute(entry.module)) {
      return await import(pathToFileURL(entry.module).href) as PluginModule
    }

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
        // 只有候选模块自身不存在时才尝试下一个路径；模块内部报错直接向上抛出。
        if (!isMissingCandidate(error, url)) throw error
        lastError = error
      }
    }
    throw new Error(`Failed to load plugin "${entry.id}": ${lastError instanceof Error ? lastError.message : String(lastError)}`)
  }
}

// 判断错误是否由“当前候选模块文件不存在”引起，而不是候选模块内部的导入错误。
function isMissingCandidate(error: unknown, url: URL): boolean {
  if (!(error instanceof Error)) return false
  if ((error as NodeJS.ErrnoException).code !== 'ERR_MODULE_NOT_FOUND') return false
  const targets = [`'${fileURLToPath(url)}'`, `'${url.href}'`]
  return targets.some((target) => error.message.startsWith(`Cannot find module ${target}`))
    || error.message.startsWith(`Cannot find package '${fileURLToPath(url)}'`)
}

// 将 PluginManager 自身作为 Cordis 插件加载，由根 Context 管理其生命周期。
export const pluginManagerPlugin = {
  name: 'plugin-manager',
  provide: ['plugin-manager'],
  async apply(ctx: Context): Promise<void> {
    const manager = new PluginManager(ctx)
    // cordis@4.0.0-rc.17 起 provide 改为组件声明，插件内通过 ctx.set 赋值。
    ctx.set('plugin-manager', manager)
    await manager.initialize()
  },
}

declare module 'cordis' {
  interface Services {
    'plugin-manager': PluginManager
  }
}
