import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from 'cordis'
import type { Message } from '@cordisjs/logger'
import { setupLogger } from '../src/app/logger.js'
import type { MarketEntry } from '../src/app/market.js'
import { PluginManager } from '../src/app/plugin-manager.js'
import { StateStore } from '../src/app/state.js'

const temporaryDirectories: string[] = []

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })))
})

async function createTempStoreFile(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'cordis-mini-logger-'))
  temporaryDirectories.push(directory)
  return join(directory, 'plugins.json')
}

describe('LoggerService integration', () => {
  it('loads the logger service and console exporter on the root context', async () => {
    const root = new Context()
    const output = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      const logger = await setupLogger(root, { console: { colors: false, showTime: '' } })
      expect(root.get('std:logger')).toBeDefined()
      logger('test').info('hello %s', 'world')
      expect(output).toHaveBeenCalledTimes(1)
      const line = String(output.mock.calls[0]![0])
      expect(line).toContain('[I]')
      expect(line).toContain('test')
      expect(line).toContain('hello world')
    } finally {
      output.mockRestore()
    }
  })

  it('supports custom exporters registered during setup or later', async () => {
    const root = new Context()
    const infoMessages: Message[] = []
    const allMessages: Message[] = []
    const logger = await setupLogger(root, {
      console: false,
      exporters: [{ export: (message) => { infoMessages.push(message) } }],
    })

    // 默认 INFO 级别会过滤 debug 日志。
    logger('custom').debug('hidden')
    logger('custom').info('visible %s', 'ok')
    expect(infoMessages).toHaveLength(1)
    expect(infoMessages[0]).toMatchObject({
      name: 'custom',
      type: 'info',
      args: ['visible %s', 'ok'],
    })

    // 根 Context 加载日志服务后仍可随时追加自定义 exporter，并通过 disposer 移除。
    const dispose = logger.exporter({
      levels: { default: 3 },
      export: (message) => { allMessages.push(message) },
    })
    logger('custom').debug('debug message')
    expect(allMessages.some((message) => message.type === 'debug')).toBe(true)
    dispose()
    const count = allMessages.length
    logger('custom').info('after dispose')
    expect(allMessages).toHaveLength(count)
  })

  it('routes PluginManager lifecycle and failure logs through std:logger', async () => {
    const root = new Context()
    const messages: Message[] = []
    await setupLogger(root, {
      console: false,
      exporters: [{ levels: { default: 3 }, export: (message) => { messages.push(message) } }],
    })

    const manager = new PluginManager(root, {
      store: new StateStore(await createTempStoreFile()),
    })
    await manager.initialize()
    await manager.install('host-greeting')
    await manager.disable('host-greeting')
    await manager.enable('host-greeting')
    await manager.uninstall('host-greeting')

    const managerMessages = messages.filter((message) => message.name === 'plugin-manager')
    expect(managerMessages).toContainEqual(expect.objectContaining({
      type: 'debug',
      args: ['loaded plugin "%s"', 'host-greeting'],
    }))
    expect(managerMessages).toContainEqual(expect.objectContaining({
      type: 'info',
      args: ['installed and enabled plugin "%s"', 'host-greeting'],
    }))
    expect(managerMessages).toContainEqual(expect.objectContaining({
      type: 'info',
      args: ['disabled plugin "%s"', 'host-greeting'],
    }))
    expect(managerMessages).toContainEqual(expect.objectContaining({
      type: 'info',
      args: ['enabled plugin "%s"', 'host-greeting'],
    }))
    expect(managerMessages).toContainEqual(expect.objectContaining({
      type: 'info',
      args: ['uninstalled plugin "%s"', 'host-greeting'],
    }))

    const brokenEntry: MarketEntry = {
      id: 'broken',
      name: 'Broken',
      description: 'broken plugin',
      kind: 'host',
      module: 'broken',
    }
    const brokenRoot = new Context()
    const brokenMessages: Message[] = []
    await setupLogger(brokenRoot, {
      console: false,
      exporters: [{ levels: { default: 3 }, export: (message) => { brokenMessages.push(message) } }],
    })
    const brokenManager = new PluginManager(brokenRoot, {
      store: new StateStore(await createTempStoreFile()),
      entries: [brokenEntry],
      importModule: async () => ({
        metadata: { id: 'broken', name: 'Broken', description: 'broken plugin', kind: 'host' },
        default: () => {
          throw new Error('boom')
        },
      }),
    })

    await expect(brokenManager.install('broken')).rejects.toThrow('Failed to load plugin "broken"')
    expect(brokenMessages).toContainEqual(expect.objectContaining({
      name: 'plugin-manager',
      type: 'error',
      args: ['Failed to load plugin "%s": %s', 'broken', 'boom'],
    }))
  })
})
