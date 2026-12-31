#!/usr/bin/env node

import { Context } from 'cordis'
import { PluginManager } from './app/plugin-manager.js'

function usage(): string {
  return [
    'Cordis Mini CLI',
    '',
    'Commands:',
    '  plugins                 List installed and available plugins',
    '  market                  List local plugin market entries',
    '  install <id>            Install and enable a plugin',
    '  uninstall <id>          Uninstall a plugin',
    '  enable <id>             Enable an installed plugin',
    '  disable <id>            Disable an installed plugin',
    '  unload <id>             Unload without changing enabled state',
    '  run                     Load enabled plugins and render client views',
  ].join('\n')
}

async function main(): Promise<void> {
  const [command, id, ...rest] = process.argv.slice(2)
  if (!command || rest.length) {
    console.log(usage())
    return
  }

  // 根 Context 的生命周期决定本次 CLI 调用中所有插件 Fiber 的生命周期。
  const root = new Context()
  const manager = new PluginManager(root)
  await manager.initialize()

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
      if (!id) throw new Error('Usage: cordis-mini install <id>')
      await manager.install(id)
      console.log(`Installed and enabled ${id}`)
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
    case 'unload':
      if (!id) throw new Error('Usage: cordis-mini unload <id>')
      await manager.unload(id)
      console.log(`Unloaded ${id}`)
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
