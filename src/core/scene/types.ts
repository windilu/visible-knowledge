/**
 * 场景基座契约（TDD §4：统一 ModelShell + Scene 接口）
 * 所有交互场景实现同一接口，ModelShell 不感知具体物理（对扩展开放）
 */

/** ModelShell 注入给场景的运行环境 */
export interface SceneContext {
  /** 画布 CSS 像素尺寸（渲染一律用 CSS px，DPR 由 Renderer 内部处理） */
  readonly width: number
  readonly height: number
  readonly dpr: number
  /** 参数面板当前值（由 ModelConfig 驱动，双向同步） */
  readonly params: Readonly<Record<string, number | boolean | string>>
  /** 场景上报读数；ModelShell 写入 HUD 芯片 */
  emitReadout(id: string, value: number): void
}

/** 归一化指针事件：坐标为画布内 CSS px */
export interface ScenePointerEvent {
  type: 'down' | 'move' | 'up' | 'leave'
  x: number
  y: number
  /** 主键按下中的拖拽（含触摸） */
  pressed: boolean
}

/**
 * 统一场景接口（TDD DC-02.1 / §4.2）
 * 生命周期：init → (update → render)* → dispose；resize 由基座按容器变化调用
 */
export interface Scene {
  init(ctx: SceneContext, r: Renderer): void
  /** dt 秒；场景内部做物理推进与阻尼 */
  update(dt: number, ctx: SceneContext): void
  render(r: Renderer, ctx: SceneContext): void
  onPointer(e: ScenePointerEvent, ctx: SceneContext): void
  /** 预测卡验证演示 / 控件 action 的统一入口（如 "flipPolarity" / "demo:predict"） */
  command(cmd: string, ctx: SceneContext): void
  resize(ctx: SceneContext): void
  dispose?(): void
}

export type SceneFactory = () => Scene

/** 渲染助手：DPR 无关的 2D 绘制原语（TDD §4.3） */
export interface Renderer {
  /** 清屏并铺暗色渐变底（设计稿 134deg） */
  clearGradient(top: string, bottom: string): void
  line(x1: number, y1: number, x2: number, y2: number, color: string, width?: number, dash?: number[]): void
  polyline(pts: number[], color: string, width?: number, dash?: number[]): void
  arrow(x1: number, y1: number, x2: number, y2: number, color: string, width?: number, headLen?: number): void
  circle(x: number, y: number, radius: number, fill: string, stroke?: string, strokeWidth?: number): void
  roundRect(x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string): void
  text(str: string, x: number, y: number, opts?: TextOptions): void
  /**
   * 静态层缓存：昂贵绘制（如磁感线族）只画一次进离屏画布，
   * 每帧直接贴图；动态内容变化后调用 invalidateStatic() 重绘。
   */
  drawStatic(key: string, paint: (r: Renderer) => void): void
  invalidateStatic(): void
  /** 字号（CSS px）→ 当前上下文字体 */
  font(size: number, weight?: string | number, family?: string): string
}

export interface TextOptions {
  color?: string
  size?: number
  weight?: string | number
  align?: CanvasTextAlign
  baseline?: CanvasTextBaseline
}
