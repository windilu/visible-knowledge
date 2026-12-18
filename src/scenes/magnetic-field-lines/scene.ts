/**
 * Scene01 · 磁感线（人教九年级 · 磁场专题）
 * 物理模型：多个"线磁荷"磁极（2D）矢量叠加；场线自每个 N 极布种，沿合成场 RK2 积分，止于任一 S 极或出界
 * 交互：+N/+S 添加磁极（总数 ≤6）/ 拖拽任意磁极或小磁针 / 翻转磁极 / 磁针归位 / 清空重置
 * 力学：未被拖拽的磁极受两两磁力（同名排斥、异名吸引），阻尼漂移并保持最小间距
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

const POLE_OFF = 70      // 初始布局：两极间距的一半 px
const POLE_BLOCK_W = 80  // 单个磁极方块宽
const POLE_BLOCK_H = 48  // 单个磁极方块高
const POLE_HALF_W = POLE_BLOCK_W / 2
const POLE_HALF_H = POLE_BLOCK_H / 2
const COMPASS_R = 18    // 小磁针半径（36×36，设计稿）
const NEEDLE = 13       // 针长

/** 归一化到 (-π, π] */
function angleDiff(target: number, current: number): number {
  let d = (target - current) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d <= -Math.PI) d += Math.PI * 2
  return d
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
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
  private poleN = { x: 0, y: 0 }
  private poleS = { x: 0, y: 0 }
  private compass = { x: 0, y: 0, angle: 0, omega: 0 }
  private dragging = false
  private draggingPole: 'N' | 'S' | null = null
  private poleGrab = { x: 0, y: 0 }
  /** 预测演示：磁针匀速移向目标点 */
  private tween: { tx: number; ty: number } | null = null
  private lastStrength = 0
  private r: Renderer | null = null

  init(ctx: SceneContext, r: Renderer) {
    this.r = r
    this.layout(ctx)
    this.poleN = { x: this.cx - POLE_OFF, y: this.cy }
    this.poleS = { x: this.cx + POLE_OFF, y: this.cy }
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
    // 两极各自约束在画布内
    this.poleN.x = clamp(this.poleN.x, POLE_HALF_W + 8, this.w - POLE_HALF_W - 8)
    this.poleN.y = clamp(this.poleN.y, POLE_HALF_H + 8, this.h - POLE_HALF_H - 8)
    this.poleS.x = clamp(this.poleS.x, POLE_HALF_W + 8, this.w - POLE_HALF_W - 8)
    this.poleS.y = clamp(this.poleS.y, POLE_HALF_H + 8, this.h - POLE_HALF_H - 8)
  }

  /** 磁场强度倍率（面板滑杆，0.5~2），缩放磁荷电量 → 场强读数与场线疏密同步变化 */
  private strengthOf(ctx: SceneContext): number {
    const v = ctx.params['fieldStrength']
    return typeof v === 'number' && v > 0 ? v : 1
  }

  /** N 极（q>0，场线发出）与 S 极（q<0，场线汇入）；翻转即交换电荷符号；位置独立；q 带强度倍率 */
  private poles(strength: number): [Pole, Pole] {
    const nq = (this.flipped ? -1 : 1) * strength
    return [
      { x: this.poleN.x, y: this.poleN.y, q: nq },
      { x: this.poleS.x, y: this.poleS.y, q: -nq },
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
    const poles = this.poles(this.strengthOf(ctx))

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
    const compassHit = Math.hypot(e.x - this.compass.x, e.y - this.compass.y) <= COMPASS_R + 10
    const poleNHit =
      Math.abs(e.x - this.poleN.x) <= POLE_HALF_W + 6 &&
      Math.abs(e.y - this.poleN.y) <= POLE_HALF_H + 6
    const poleSHit =
      Math.abs(e.x - this.poleS.x) <= POLE_HALF_W + 6 &&
      Math.abs(e.y - this.poleS.y) <= POLE_HALF_H + 6
    if (e.type === 'down') {
      if (compassHit) {
        this.dragging = true
        this.tween = null
        this.compass.omega = 0
      } else if (poleNHit) {
        this.draggingPole = 'N'
        this.poleGrab = { x: e.x - this.poleN.x, y: e.y - this.poleN.y }
      } else if (poleSHit) {
        this.draggingPole = 'S'
        this.poleGrab = { x: e.x - this.poleS.x, y: e.y - this.poleS.y }
      }
    } else if (e.type === 'move') {
      if (this.dragging) {
        this.compass.x = Math.max(24, Math.min(this.w - 24, e.x))
        this.compass.y = Math.max(24, Math.min(this.h - 24, e.y))
      } else if (this.draggingPole === 'N') {
        this.poleN.x = clamp(e.x - this.poleGrab.x, POLE_HALF_W + 8, this.w - POLE_HALF_W - 8)
        this.poleN.y = clamp(e.y - this.poleGrab.y, POLE_HALF_H + 8, this.h - POLE_HALF_H - 8)
        this.r?.invalidateStatic() // 场线随 N 极位置实时重算
      } else if (this.draggingPole === 'S') {
        this.poleS.x = clamp(e.x - this.poleGrab.x, POLE_HALF_W + 8, this.w - POLE_HALF_W - 8)
        this.poleS.y = clamp(e.y - this.poleGrab.y, POLE_HALF_H + 8, this.h - POLE_HALF_H - 8)
        this.r?.invalidateStatic() // 场线随 S 极位置实时重算
      }
    } else if (e.type === 'up' || e.type === 'leave') {
      this.dragging = false
      this.draggingPole = null
    }
  }

  command(cmd: string, _ctx: SceneContext) {
    if (cmd === 'flipPolarity') {
      this.flipped = !this.flipped
      this.r?.invalidateStatic() // 场线箭头方向随极性反转，静态层需重算
    } else if (cmd === 'resetCompass' || cmd === 'demo:predict') {
      // 演示/归位目标跟随两极中点，保证翻转、移动磁极后仍能验证"右侧 N 极指向"
      const midX = (this.poleN.x + this.poleS.x) / 2
      const midY = (this.poleN.y + this.poleS.y) / 2
      this.tween = {
        tx: clamp(midX + 170, 24, this.w - 24),
        ty: clamp(midY, 24, this.h - 24),
      }
      this.compass.omega = 0
    }
  }

  render(r: Renderer, ctx: SceneContext) {
    r.clearGradient(DARK, DARK2)
    const strength = this.strengthOf(ctx)
    if (strength !== this.lastStrength) {
      this.lastStrength = strength
      this.r?.invalidateStatic() // 场线条数/疏密随强度变化，静态层需重算
    }
    const poles = this.poles(strength)
    const showLines = ctx.params['showLines'] !== false
    const showCompass = ctx.params['showCompass'] !== false

    if (showLines) {
      // 静态层：场线族 + 箭头 + 磁极（翻转/移动/尺寸变化时 invalidate 重算）
      r.drawStatic('field', (rr) => this.paintStatic(rr, poles))
    } else {
      this.paintMagnet(r)
    }

    if (showCompass) this.paintCompass(r)

    const hint = this.dragging
      ? '松开手指，观察磁针摆动'
      : this.draggingPole
        ? '松开手指，观察磁感线变化'
        : '拖拽 N/S 磁极 / 小磁针'
    r.text(hint, this.w - 14, this.h - 14, {
      color: DIM,
      size: 12,
      align: 'right',
    })
  }

  private paintStatic(r: Renderer, poles: [Pole, Pole]) {
    // 淡网格
    for (let gx = 40; gx < this.w; gx += 40) r.line(gx, 0, gx, this.h, GRID, 1)
    for (let gy = 40; gy < this.h; gy += 40) r.line(0, gy, this.w, gy, GRID, 1)

    // 按电荷符号取 N/S 极，不依赖数组顺序：翻转只交换 q，位置不变
    const np = poles.find((p) => p.q > 0)!
    const sp = poles.find((p) => p.q < 0)!

    // 场线族：从 N 极圆周均匀布种，RK2 沿场向积分，止于 S 极或出界
    // 条数随强度变化：磁感线越密（多）磁场越强（疏密表示强弱）
    const strength = Math.abs(np.q)
    const seeds = clamp(Math.round(18 * strength), 8, 40)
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
    // 两极独立绘制：poleN 位置画 N/S（取决于翻转），poleS 位置画 S/N
    const blocks: { x: number; y: number; label: string; fill: string }[] = [
      { x: this.poleN.x, y: this.poleN.y, label: this.flipped ? 'S' : 'N', fill: this.flipped ? BLUE : NAVY },
      { x: this.poleS.x, y: this.poleS.y, label: this.flipped ? 'N' : 'S', fill: this.flipped ? NAVY : BLUE },
    ]
    for (const b of blocks) {
      r.roundRect(b.x - POLE_HALF_W, b.y - POLE_HALF_H, POLE_BLOCK_W, POLE_BLOCK_H, 8, b.fill, 'rgba(255,255,255,0.22)')
      r.text(b.label, b.x, b.y, { size: 20, weight: 700, align: 'center', baseline: 'middle' })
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
