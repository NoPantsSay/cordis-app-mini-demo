import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from 'cordis'
import { PluginManager, type PluginManagerOptions } from '../src/app/plugin-manager.js'
import { StateStore } from '../src/app/state.js'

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
