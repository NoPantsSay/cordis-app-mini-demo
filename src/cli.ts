#!/usr/bin/env node

import { Context } from 'cordis'
import { setupLogger } from './app/logger.js'
import { PluginManager, pluginManagerPlugin } from './app/plugin-manager.js'

function usage(): string {
  return [
    'Cordis Mini CLI',
    '',
    'Commands:',
    '  plugins                 List installed and available plugins',
    '  market                  List local plugin market entries',
    '  install <id|path>       Install and enable a plugin from market id or local path',
    '  uninstall <id>          Uninstall a plugin',
    '  enable <id>             Enable an installed plugin',
    '  disable <id>            Disable an installed plugin',
    '  config <id> <json>      Update plugin config and reload if loaded',
    '  run                     Load enabled plugins and render client views',
  ].join('\n')
}

async function main(): Promise<void> {
  const [command, id, ...rest] = process.argv.slice(2)
  if (!command || (command !== 'config' && rest.length)) {
    console.log(usage())
    return
  }

  // 根 Context 的生命周期决定本次 CLI 调用中所有插件 Fiber 的生命周期；
  // PluginManager 自身也作为 Cordis 插件加载。
  // 注意：CLI 是短生命周期进程，启动即加载全部已启用插件、退出即释放全部 Fiber，
  // 因此不提供运行时粒度的 load/unload 命令，只暴露持久化的 enable/disable/install/uninstall。
  const root = new Context()
  // 根 Context 先加载官方日志服务和控制台 exporter，插件管理器及后续插件都可通过 std:logger 记录日志。
  await setupLogger(root)
  const managerFiber = root.use(pluginManagerPlugin)
  try {
    await managerFiber
    const manager = root.get('plugin-manager') as PluginManager | undefined
    if (!manager) throw new Error('PluginManager service is unavailable')
    await runCommand(manager, command, id, rest)
  } finally {
    // 退出前销毁 Fiber，统一释放插件资源。
    await managerFiber.dispose()
  }
}

async function runCommand(
  manager: PluginManager,
  command: string,
  id: string | undefined,
  rest: string[],
): Promise<void> {
  switch (command) {
    case 'plugins': {
      const rows = await manager.list()
      for (const row of rows) {
        const status = [
          row.installed ? 'installed' : 'available',
          row.enabled ? 'enabled' : 'disabled',
          row.loaded ? 'loaded' : 'unloaded',
          ...(row.failed ? ['failed'] : []),
        ].join(' ')
        const detail = row.error ? ` (${row.error})` : ''
        console.log(`${row.id.padEnd(16)} ${row.kind.padEnd(6)} ${status}${detail}`)
      }
      break
    }
    case 'market':
      for (const entry of manager.market()) {
        console.log(`${entry.id.padEnd(16)} ${entry.kind.padEnd(6)} ${entry.name} - ${entry.description}`)
      }
      break
    case 'install':
      if (!id) throw new Error('Usage: cordis-mini install <id|path>')
      {
        const installedId = await manager.install(id)
        console.log(`Installed and enabled ${installedId}`)
      }
      break
    case 'uninstall':
      if (!id) throw new Error('Usage: cordis-mini uninstall <id>')
      await manager.uninstall(id)
      console.log(`Uninstalled ${id}`)
      break
    case 'enable':
      if (!id) throw new Error('Usage: cordis-mini enable <id>')
      await manager.enable(id)
      console.log(`Enabled ${id}`)
      break
    case 'disable':
      if (!id) throw new Error('Usage: cordis-mini disable <id>')
      await manager.disable(id)
      console.log(`Disabled ${id}`)
      break
    case 'config':
      if (!id || !rest[0]) throw new Error('Usage: cordis-mini config <id> <json>')
      {
        let config: unknown
        try {
          config = JSON.parse(rest[0])
        } catch (error) {
          throw new Error(`Invalid JSON config: ${error instanceof Error ? error.message : String(error)}`)
        }
        await manager.configure(id, config)
        console.log(`Configured ${id}`)
      }
      break
    case 'run':
      for (const view of manager.renderClientViews()) console.log(view)
      break
    default:
      throw new Error(`Unknown command "${command}"\n\n${usage()}`)
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
