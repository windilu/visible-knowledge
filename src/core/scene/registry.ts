/**
 * 场景注册表（TDD ERR-011：ModelConfig.scene 必须有对应实现）
 * 动态 import 保证每个 Scene 独立 chunk（vite.config manualChunks 按 scenes/<名>/ 分包）
 */
import type { SceneFactory } from './types'

type LazyFactory = () => Promise<{ create: SceneFactory }>

const registry: Record<string, LazyFactory> = {
  'magnetic-field-lines': () => import('@/scenes/magnetic-field-lines/scene'),
  'buoyancy': () => import('@/scenes/buoyancy/scene'),
}

/** 返回懒加载的工厂；未注册抛出 ERR-011 可读错误 */
export function loadScene(name: string): Promise<SceneFactory> {
  const loader = registry[name]
  if (!loader) {
    return Promise.reject(new Error(`[ERR-011] 场景 "${name}" 未注册，请检查 ModelConfig.scene 拼写`))
  }
  return loader().then((m) => m.create)
}
