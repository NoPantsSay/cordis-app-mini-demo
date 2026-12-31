import type { Context } from 'cordis'
import LoggerService, { type Exporter } from '@cordisjs/logger'
import ConsoleExporter from '@cordisjs/logger-console'

export interface LoggerSetupOptions {
  // 官方控制台 exporter 的配置；传 false 可禁用控制台输出。
  console?: false | ConsoleExporter.Config
  // 额外的自定义 exporter，供 UI/Electron 阶段接入文件、IPC 等输出目标。
  exporters?: readonly Exporter[]
}

// 在根 Context 上加载官方日志服务和默认控制台 exporter。
// 返回 LoggerService，调用方可以继续通过 exporter() 注册自定义 exporter。
export async function setupLogger(root: Context, options: LoggerSetupOptions = {}): Promise<LoggerService> {
  // 官方日志服务以 std:logger 服务名提供，供所有插件通过 ctx.get('std:logger') 使用。
  await root.use(LoggerService)
  if (options.console !== false) {
    // ConsoleExporter 是依赖 std:logger 的 Cordis 组件，由根 Context 管理其生命周期。
    await root.use(ConsoleExporter, options.console ?? {})
  }

  const logger = root.get('std:logger')
  if (!logger) throw new Error('LoggerService is unavailable')
  for (const exporter of options.exporters ?? []) {
    logger.exporter(exporter)
  }
  return logger
}
