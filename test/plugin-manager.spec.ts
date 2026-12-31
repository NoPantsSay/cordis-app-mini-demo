import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from 'cordis'
import { PluginManager } from '../src/app/plugin-manager.js'
import { StateStore } from '../src/app/state.js'

const temporaryDirectories: string[] = []

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })))
})

async function createManager() {
  const directory = await mkdtemp(join(tmpdir(), 'cordis-mini-'))
  temporaryDirectories.push(directory)
  const root = new Context()
  const manager = new PluginManager(root, new StateStore(join(directory, 'plugins.json')))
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
})
