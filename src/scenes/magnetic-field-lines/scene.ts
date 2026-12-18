/**
 * Scene01 · 磁感线（人教九年级 · 磁场专题）
 * 物理模型：两条形"线磁荷"极（2D），场线为过两极的圆弧族
 * 交互：拖拽小磁针 / 翻转磁极 / 磁针归位；磁针用阻尼弹簧逼近场方向
 */
import type { Renderer, Scene, SceneContext, ScenePointerEvent } from '@/core/scene/types'

// 与 uno.config.ts 的 canvas / magnet 令牌一致（画布内无法读原子类）
const DARK = '#081C3F'
const DARK2 = '#0F3170'
const NAVY = '#0A1C3D'
const BLUE = '#1D5FC9'
const RED = '#C43131'
const LINE = 'rgba(255,255,255,0.5)'
const DIM = 'rgba(255,255,255,0.45)'
const GRID = 'rgba(255,255,255,0.06)'

const POLE_OFF = 70     // 磁荷到中心的距离 px
const COMPASS_R = 18    // 小磁针半径（36×36，设计稿）
const NEEDLE = 13       // 针长

/** 归一化到 (-π, π] */
function angleDiff(target: number, current: number): number {
  let d = (target - current) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d <= -Math.PI) d += Math.PI * 2
  return d
}

interface Pole {
  x: number
  y: number
  q: number
}

export function create(): Scene {
  return new MagneticFieldLinesScene()
}

class MagneticFieldLinesScene implements Scene {
  private w = 0
  private h = 0
  private cx = 0
  private cy = 0
  private flipped = false
  private compass = { x: 0, y: 0, angle: 0, omega: 0 }
  private dragging = false
  /** 预测演示：磁针匀速移向目标点 */
  private tween: { tx: number; ty: number } | null = null
  private r: Renderer | null = null

  init(ctx: SceneContext, r: Renderer) {
    this.r = r
    this.layout(ctx)
    this.compass = { x: this.cx + 170, y: this.cy, angle: Math.PI, omega: 0 }
  }

  resize(ctx: SceneContext) {
    this.layout(ctx)
  }

  private layout(ctx: SceneContext) {
    this.w = ctx.width
    this.h = ctx.height
    this.cx = this.w / 2
    this.cy = this.h / 2
  }

  /** N 极（q>0，场线发出）与 S 极（q<0，场线汇入）；翻转即交换 */
  private poles(): [Pole, Pole] {
    const nq = this.flipped ? -1 : 1
    return [
      { x: this.cx - POLE_OFF, y: this.cy, q: nq },
      { x: this.cx + POLE_OFF, y: this.cy, q: -nq },
    ]
  }

  /** 平面场：B(p) = Σ q·r̂/r（ softened ） */
  private fieldAt(x: number, y: number, poles: [Pole, Pole]): { bx: number; by: number; mag: number } {
    let bx = 0
    let by = 0
    for (const p of poles) {
      const dx = x - p.x
      const dy = y - p.y
      const r2 = dx * dx + dy * dy + 25
      const inv = p.q / r2
      bx += dx * inv
      by += dy * inv
    }
    return { bx, by, mag: Math.hypot(bx, by) }
  }

  update(dt: number, ctx: SceneContext) {
    const step = Math.min(dt, 0.033)
    const poles = this.poles()

    // 预测演示 / 归位：匀速移向目标点
    if (this.tween && !this.dragging) {
      const dx = this.tween.tx - this.compass.x
      const dy = this.tween.ty - this.compass.y
      const dist = Math.hypot(dx, dy)
      if (dist < 2) {
        this.tween = null
      } else {
        const v = Math.min(340, dist / step)
        this.compass.x += (dx / dist) * v * step
        this.compass.y += (dy / dist) * v * step
      }
    }

    // 阻尼弹簧：磁针 N 极追踪场方向（k=90, c=9 → 欠阻尼，摆动后静止）
    if (!this.dragging) {
      const { bx, by } = this.fieldAt(this.compass.x, this.compass.y, poles)
      const target = Math.atan2(by, bx)
      const alpha = 90 * angleDiff(target, this.compass.angle) - 9 * this.compass.omega
      this.compass.omega += alpha * step
      this.compass.angle += this.compass.omega * step
    }

    // 读数：场强（演示单位 mT）
    const { mag } = this.fieldAt(this.compass.x, this.compass.y, poles)
    ctx.emitReadout('B', mag * 100)
  }

  onPointer(e: ScenePointerEvent, _ctx: SceneContext) {
    const hit = Math.hypot(e.x - this.compass.x, e.y - this.compass.y) <= COMPASS_R + 10
    if (e.type === 'down' && hit) {
      this.dragging = true
      this.tween = null
      this.compass.omega = 0
    } else if (e.type === 'move' && this.dragging) {
      this.compass.x = Math.max(24, Math.min(this.w - 24, e.x))
      this.compass.y = Math.max(24, Math.min(this.h - 24, e.y))
    } else if (e.type === 'up' || e.type === 'leave') {
      this.dragging = false
    }
  }

  command(cmd: string, _ctx: SceneContext) {
    if (cmd === 'flipPolarity') {
      this.flipped = !this.flipped
      this.r?.invalidateStatic() // 场线箭头方向随极性反转，静态层需重算
    } else if (cmd === 'resetCompass') {
      this.tween = { tx: this.cx + 170, ty: this.cy }
      this.compass.omega = 0
    } else if (cmd === 'demo:predict') {
      this.tween = { tx: this.cx + 170, ty: this.cy }
      this.compass.omega = 0
    }
  }

  render(r: Renderer, ctx: SceneContext) {
    r.clearGradient(DARK, DARK2)
    const poles = this.poles()
    const showLines = ctx.params['showLines'] !== false
    const showCompass = ctx.params['showCompass'] !== false

    if (showLines) {
      // 静态层：场线族 + 箭头 + 磁铁（翻转/尺寸变化时 invalidate 重算）
      r.drawStatic('field', (rr) => this.paintStatic(rr, poles))
    } else {
      this.paintMagnet(r)
    }

    if (showCompass) this.paintCompass(r)

    r.text(this.dragging ? '松开手指，观察磁针摆动' : '拖拽小磁针', this.w - 14, this.h - 14, {
      color: DIM,
      size: 12,
      align: 'right',
    })
  }

  private paintStatic(r: Renderer, poles: [Pole, Pole]) {
    // 淡网格
    for (let gx = 40; gx < this.w; gx += 40) r.line(gx, 0, gx, this.h, GRID, 1)
    for (let gy = 40; gy < this.h; gy += 40) r.line(0, gy, this.w, gy, GRID, 1)

    // 场线族：从 N 极圆周均匀布种，RK2 沿场向积分，止于 S 极或出界
    const np = poles[0]!
    const sp = poles[1]!
    const seeds = 18
    for (let i = 0; i < seeds; i++) {
      const a = (i / seeds) * Math.PI * 2
      let px = np.x + 16 * Math.cos(a)
      let py = np.y + 16 * Math.sin(a)
      const pts: number[] = [px, py]
      const arrows: { x: number; y: number; ang: number }[] = []
      let arc = 0
      let nextArrow = 80
      for (let step = 0; step < 1200; step++) {
        const f1 = this.fieldAt(px, py, poles)
        if (f1.mag < 1e-6) break
        const mx = px + ((f1.bx / f1.mag) * 4) / 2
        const my = py + ((f1.by / f1.mag) * 4) / 2
        const f2 = this.fieldAt(mx, my, poles)
        if (f2.mag < 1e-6) break
        px += (f2.bx / f2.mag) * 4
        py += (f2.by / f2.mag) * 4
        arc += 4
        if (step % 2 === 0) pts.push(px, py)
        if (arc >= nextArrow) {
          arrows.push({ x: px, y: py, ang: Math.atan2(f2.by, f2.bx) })
          nextArrow += 80
        }
        // 到达 S 极附近或远出画布即终止
        const toS = Math.hypot(px - sp.x, py - sp.y)
        if (toS < 12) break
        if (px < -this.w * 0.5 || px > this.w * 1.5 || py < -this.h * 0.8 || py > this.h * 1.8) break
      }
      r.polyline(pts, LINE, 1.4)
      for (const ar of arrows) {
        r.arrow(
          ar.x - 7 * Math.cos(ar.ang),
          ar.y - 7 * Math.sin(ar.ang),
          ar.x + 5 * Math.cos(ar.ang),
          ar.y + 5 * Math.sin(ar.ang),
          'rgba(255,255,255,0.8)',
          1.6,
          6,
        )
      }
    }

    this.paintMagnet(r)
  }

  private paintMagnet(r: Renderer) {
    // 两段式磁铁：N 段深蓝白字，S 段品牌蓝白字（设计稿）；翻转交换
    const y = this.cy - 24
    const leftIsN = !this.flipped
    const blocks: { x: number; label: string; fill: string }[] = [
      { x: this.cx - 100, label: leftIsN ? 'N' : 'S', fill: leftIsN ? NAVY : BLUE },
      { x: this.cx + 2, label: leftIsN ? 'S' : 'N', fill: leftIsN ? BLUE : NAVY },
    ]
    for (const b of blocks) {
      r.roundRect(b.x, y, 98, 48, 8, b.fill, 'rgba(255,255,255,0.22)')
      r.text(b.label, b.x + 49, y + 24, { size: 20, weight: 700 })
    }
  }

  private paintCompass(r: Renderer) {
    const { x, y, angle } = this.compass
    r.circle(x, y, COMPASS_R, '#FFFFFF', 'rgba(255,255,255,0.6)', 1)
    // 红/白双三角指针：红端指向场方向（N 极指向）
    const perp = angle + Math.PI / 2
    for (const [dir, color] of [
      [angle, RED],
      [angle + Math.PI, '#FFFFFF'],
    ] as const) {
      const tipX = x + NEEDLE * Math.cos(dir)
      const tipY = y + NEEDLE * Math.sin(dir)
      const b1x = x + 3.5 * Math.cos(perp)
      const b1y = y + 3.5 * Math.sin(perp)
      const b2x = x - 3.5 * Math.cos(perp)
      const b2y = y - 3.5 * Math.sin(perp)
      r.polyline([tipX, tipY, b1x, b1y, b2x, b2y, tipX, tipY], color, 1)
      r.circle((tipX + b1x + b2x) / 3, (tipY + b1y + b2y) / 3, 3, color)
    }
    r.circle(x, y, 4, NAVY)
  }
}
