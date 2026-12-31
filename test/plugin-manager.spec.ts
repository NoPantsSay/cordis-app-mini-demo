import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from 'cordis'
import { PluginManager, pluginManagerPlugin, type PluginManagerOptions } from '../src/app/plugin-manager.js'
import type { MarketEntry } from '../src/app/market.js'
import { StateStore } from '../src/app/state.js'
import type { PluginModule } from '../src/plugins/types.js'

const temporaryDirectories: string[] = []

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })))
})

async function createTempStoreFile(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'cordis-mini-'))
  temporaryDirectories.push(directory)
  return join(directory, 'plugins.json')
}

function createManagerAt(file: string, options: PluginManagerOptions = {}): PluginManager {
  return new PluginManager(new Context(), { store: new StateStore(file), ...options })
}

async function createManager(options: PluginManagerOptions = {}): Promise<PluginManager> {
  const file = await createTempStoreFile()
  const manager = createManagerAt(file, options)
  await manager.initialize()
  return manager
}

describe('PluginManager', () => {
  it('lists both host and client plugins in the local market', async () => {
    const manager = await createManager()
    expect(manager.market().map((entry) => entry.kind)).toEqual(['host', 'client'])
  })

  it('installs, enables, disables, and unloads plugins', async () => {
    const manager = await createManager()

    await manager.install('host-greeting')
    expect(await manager.list()).toContainEqual(expect.objectContaining({
      id: 'host-greeting',
      installed: true,
      enabled: true,
      loaded: true,
    }))

    await manager.disable('host-greeting')
    expect(await manager.list()).toContainEqual(expect.objectContaining({
      id: 'host-greeting',
      enabled: false,
      loaded: false,
    }))

    await manager.enable('host-greeting')
    expect(await manager.list()).toContainEqual(expect.objectContaining({
      id: 'host-greeting',
      enabled: true,
      loaded: true,
    }))

    await manager.unload('host-greeting')
    expect(await manager.list()).toContainEqual(expect.objectContaining({
      id: 'host-greeting',
      enabled: true,
      loaded: false,
    }))
  })

  it('renders the client plugin contribution', async () => {
    const manager = await createManager()
    await manager.install('client-status')
    expect(manager.renderClientViews()).toEqual(['Client status: ready'])
  })

  it('rejects unknown plugins', async () => {
    const manager = await createManager()
    await expect(manager.install('missing')).rejects.toThrow('Unknown plugin')
  })

  it('records load failures without crashing subsequent operations', async () => {
    const manager = await createManager({
      importModule: async (entry) => ({
        metadata: { id: entry.id, name: entry.name, description: entry.description, kind: entry.kind },
        default: () => {
          throw new Error('broken plugin')
        },
      }),
    })

    await expect(manager.install('host-greeting')).rejects.toThrow('Failed to load plugin "host-greeting"')
    expect(await manager.list()).toContainEqual(expect.objectContaining({
      id: 'host-greeting',
      installed: true,
      enabled: true,
      loaded: false,
      failed: true,
      error: expect.stringContaining('broken plugin'),
    }))
    // 失败后管理器仍可正常工作，其他插件不受影响。
    expect(await manager.list()).toHaveLength(2)
  })

  it('installs a local plugin from a file path and persists it', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'cordis-local-'))
    temporaryDirectories.push(directory)
    const pluginFile = join(directory, 'local-demo.mjs')
    const storeFile = join(directory, 'plugins.json')
    await writeFile(pluginFile, [
      "export const metadata = { id: 'local-demo', name: 'Local Demo', description: 'local', kind: 'host', provide: ['demo:local'] }",
      'export default function localDemo(ctx) {',
      "  ctx.set('demo:local', () => 'local ok')",
      '  return () => {}',
      '}',
    ].join('\n'))

    const manager = createManagerAt(storeFile)
    await manager.initialize()
    expect(await manager.install(pluginFile)).toBe('local-demo')
    expect(manager.market().map((entry) => entry.id)).toContain('local-demo')
    expect(await manager.list()).toContainEqual(expect.objectContaining({
      id: 'local-demo',
      installed: true,
      enabled: true,
      loaded: true,
      failed: false,
    }))

    // 重新启动后仍能从持久化的本地条目中加载插件。
    const restarted = createManagerAt(storeFile)
    await restarted.initialize()
    expect(await restarted.list()).toContainEqual(expect.objectContaining({
      id: 'local-demo',
      loaded: true,
    }))
  })

  it('surfaces module internal errors instead of treating them as missing files', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'cordis-local-'))
    temporaryDirectories.push(directory)
    const brokenFile = join(directory, 'broken.mjs')
    await writeFile(brokenFile, "throw new Error('module init boom')\n")

    const brokenEntry: MarketEntry = {
      id: 'broken',
      name: 'Broken',
      description: 'broken module',
      kind: 'host',
      module: brokenFile,
    }
    const manager = await createManager({ entries: [brokenEntry] })
    await expect(manager.install('broken')).rejects.toThrow('module init boom')
    expect(await manager.list()).toContainEqual(expect.objectContaining({
      id: 'broken',
      installed: true,
      loaded: false,
      failed: true,
      error: expect.stringContaining('module init boom'),
    }))
  })

  it('applies plugin config and reloads on configure', async () => {
    const seen: unknown[] = []
    const module: PluginModule = {
      metadata: {
        id: 'configurable',
        name: 'Configurable',
        description: 'config demo',
        kind: 'client',
        config: { label: 'default' },
      },
      default: (_ctx, config) => {
        seen.push(config)
      },
      render: (config) => `label=${(config as { label?: string } | undefined)?.label}`,
    }
    const manager = await createManager({
      entries: [{
        id: 'configurable',
        name: 'Configurable',
        description: 'config demo',
        kind: 'client',
        module: 'configurable',
      }],
      importModule: async () => module,
    })

    await manager.install('configurable')
    expect(manager.renderClientViews()).toEqual(['label=default'])

    await manager.configure('configurable', { label: 'custom' })
    expect(manager.renderClientViews()).toEqual(['label=custom'])
    expect(seen).toEqual([{ label: 'default' }, { label: 'custom' }])
  })

  it('supports plugin inject declarations', async () => {
    let received: string | undefined
    const entries: MarketEntry[] = [
      { id: 'provider', name: 'Provider', description: 'provides', kind: 'host', module: 'provider' },
      { id: 'consumer', name: 'Consumer', description: 'consumes', kind: 'host', module: 'consumer' },
    ]
    const modules: Record<string, PluginModule> = {
      provider: {
        metadata: { id: 'provider', name: 'Provider', description: 'provides', kind: 'host', provide: ['demo:injectable'] },
        default: (ctx) => {
          ctx.set('demo:injectable', () => 'injected value')
        },
      },
      consumer: {
        metadata: { id: 'consumer', name: 'Consumer', description: 'consumes', kind: 'host', inject: ['demo:injectable'] },
        default: (ctx) => {
          received = (ctx.get('demo:injectable') as (() => string) | undefined)?.()
        },
      },
    }
    const manager = await createManager({
      entries,
      importModule: async (entry) => modules[entry.id]!,
    })

    // 依赖缺失时插件保持待命并记录失败，不会导致管理器崩溃。
    await expect(manager.install('consumer')).rejects.toThrow('Failed to load plugin "consumer"')
    expect(await manager.list()).toContainEqual(expect.objectContaining({
      id: 'consumer',
      loaded: false,
      failed: true,
    }))

    await manager.install('provider')
    await manager.enable('consumer')
    expect(received).toBe('injected value')
    expect(await manager.list()).toContainEqual(expect.objectContaining({
      id: 'consumer',
      loaded: true,
      failed: false,
    }))
  })

  it('loads PluginManager as a Cordis plugin exposing a service', async () => {
    const root = new Context()
    const fiber = root.use(pluginManagerPlugin)
    await fiber
    const manager = root.get('plugin-manager') as PluginManager | undefined
    expect(manager).toBeInstanceOf(PluginManager)
    await fiber.dispose()
  })

  it('isolates plugin load failures during initialize', async () => {
    const file = await createTempStoreFile()

    // 先通过正常流程安装两个插件并持久化启用状态。
    const first = createManagerAt(file)
    await first.initialize()
    await first.install('host-greeting')
    await first.install('client-status')

    // 重新启动应用：host-greeting 加载时抛错，client-status 仍应正常加载。
    const restarted = createManagerAt(file, {
      entries: first.market(),
      importModule: async (entry) => ({
        metadata: { id: entry.id, name: entry.name, description: entry.description, kind: entry.kind },
        default: () => {
          if (entry.id === 'host-greeting') throw new Error('boom')
        },
      }),
    })

    await expect(restarted.initialize()).resolves.toBeUndefined()
    const rows = await restarted.list()
    expect(rows).toContainEqual(expect.objectContaining({
      id: 'host-greeting',
      enabled: true,
      loaded: false,
      failed: true,
      error: expect.stringContaining('boom'),
    }))
    expect(rows).toContainEqual(expect.objectContaining({
      id: 'client-status',
      enabled: true,
      loaded: true,
      failed: false,
      error: null,
    }))
  })
})
