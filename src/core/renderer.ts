/**
 * Canvas 2D 渲染器（TDD §4.3）
 * - DPR 适配：所有绘制以 CSS px 为单位，内部乘 dpr
 * - 静态层缓存：昂贵的静态图元（如磁感线族）进离屏画布，每帧贴图
 */
import type { Renderer, TextOptions } from './scene/types'

interface StaticEntry {
  canvas: HTMLCanvasElement
}

export class CanvasRenderer implements Renderer {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private w = 0
  private h = 0
  private dpr = 1
  private staticCache = new Map<string, StaticEntry>()

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D 上下文不可用')
    this.ctx = ctx
  }

  /** 容器尺寸变化时调用；返回是否真的变了（供场景决定是否重算静态层） */
  resize(cssW: number, cssH: number, dpr: number): boolean {
    const changed = cssW !== this.w || cssH !== this.h || dpr !== this.dpr
    this.w = cssW
    this.h = cssH
    this.dpr = dpr
    this.canvas.width = Math.max(1, Math.round(cssW * dpr))
    this.canvas.height = Math.max(1, Math.round(cssH * dpr))
    this.canvas.style.width = `${cssW}px`
    this.canvas.style.height = `${cssH}px`
    if (changed) this.invalidateStatic()
    return changed
  }

  get width() {
    return this.w
  }
  get height() {
    return this.h
  }

  private withTransform(fn: () => void) {
    this.ctx.save()
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    fn()
    this.ctx.restore()
  }

  clearGradient(top: string, bottom: string) {
    this.withTransform(() => {
      const g = this.ctx.createLinearGradient(0, 0, this.w * 0.3, this.h)
      g.addColorStop(0, top)
      g.addColorStop(1, bottom)
      this.ctx.fillStyle = g
      this.ctx.fillRect(0, 0, this.w, this.h)
    })
  }

  line(x1: number, y1: number, x2: number, y2: number, color: string, width = 1, dash?: number[]) {
    this.withTransform(() => {
      const c = this.ctx
      c.strokeStyle = color
      c.lineWidth = width
      c.setLineDash(dash ?? [])
      c.beginPath()
      c.moveTo(x1, y1)
      c.lineTo(x2, y2)
      c.stroke()
      c.setLineDash([])
    })
  }

  polyline(pts: number[], color: string, width = 1, dash?: number[]) {
    if (pts.length < 4) return
    this.withTransform(() => {
      const c = this.ctx
      c.strokeStyle = color
      c.lineWidth = width
      c.setLineDash(dash ?? [])
      c.lineJoin = 'round'
      c.beginPath()
      c.moveTo(pts[0]!, pts[1]!)
      for (let i = 2; i < pts.length - 1; i += 2) c.lineTo(pts[i]!, pts[i + 1]!)
      c.stroke()
      c.setLineDash([])
    })
  }

  arrow(x1: number, y1: number, x2: number, y2: number, color: string, width = 2, headLen = 9) {
    this.withTransform(() => {
      const c = this.ctx
      const ang = Math.atan2(y2 - y1, x2 - x1)
      c.strokeStyle = color
      c.fillStyle = color
      c.lineWidth = width
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(x1, y1)
      c.lineTo(x2, y2)
      c.stroke()
      c.beginPath()
      c.moveTo(x2, y2)
      c.lineTo(x2 - headLen * Math.cos(ang - 0.42), y2 - headLen * Math.sin(ang - 0.42))
      c.lineTo(x2 - headLen * Math.cos(ang + 0.42), y2 - headLen * Math.sin(ang + 0.42))
      c.closePath()
      c.fill()
    })
  }

  circle(x: number, y: number, radius: number, fill: string, stroke?: string, strokeWidth = 1) {
    this.withTransform(() => {
      const c = this.ctx
      c.beginPath()
      c.arc(x, y, radius, 0, Math.PI * 2)
      c.fillStyle = fill
      c.fill()
      if (stroke) {
        c.strokeStyle = stroke
        c.lineWidth = strokeWidth
        c.stroke()
      }
    })
  }

  roundRect(x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string) {
    this.withTransform(() => {
      const c = this.ctx
      c.beginPath()
      c.roundRect(x, y, w, h, r)
      c.fillStyle = fill
      c.fill()
      if (stroke) {
        c.strokeStyle = stroke
        c.lineWidth = 1
        c.stroke()
      }
    })
  }

  text(str: string, x: number, y: number, opts: TextOptions = {}) {
    this.withTransform(() => {
      const c = this.ctx
      c.font = this.font(opts.size ?? 14, opts.weight)
      c.fillStyle = opts.color ?? '#ffffff'
      c.textAlign = opts.align ?? 'center'
      c.textBaseline = opts.baseline ?? 'middle'
      c.fillText(str, x, y)
    })
  }

  font(size: number, weight?: string | number, family = "'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif") {
    return `${weight ?? 400} ${size}px ${family}`
  }

  /** 静态层：首次调用执行 paint 进离屏画布并贴图，之后每帧直接贴图；invalidateStatic 清空重绘 */
  drawStatic(key: string, paint: (r: Renderer) => void) {
    let entry = this.staticCache.get(key)
    if (!entry) {
      const off = document.createElement('canvas')
      off.width = this.canvas.width
      off.height = this.canvas.height
      const saved = this.ctx
      this.ctx = off.getContext('2d')!
      try {
        paint(this)
      } finally {
        this.ctx = saved
      }
      entry = { canvas: off }
      this.staticCache.set(key, entry)
    }
    this.withTransform(() => {
      this.ctx.drawImage(entry!.canvas, 0, 0, this.w, this.h)
    })
  }

  invalidateStatic() {
    this.staticCache.clear()
  }
}
