/**
 * Scene01 · 磁感线（人教九年级 · 磁场专题）
 * 物理模型：多个"线磁荷"磁极（2D）矢量叠加；场线自每个 N 极布种，沿合成场 RK2 积分，止于任一 S 极或出界
 * 交互：+N/+S 添加磁极（总数 ≤6）/ 移除磁极 / 拖拽任意磁极或小磁针 / 翻转磁极 / 磁针归位 / 清空重置
 * 力学：未被拖拽的磁极受两两磁力（同名排斥、异名吸引），可用「磁极相互作用」开关启停；阻尼漂移并保持最小间距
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

const MAX_POLES = 6     // 磁极总数上限（初始一对 + 4 附加）
const MIN_GAP = 96      // 磁极最小间距（位置投影）px
const FORCE_K = 2.0e6   // 磁极两两磁力系数
const MAX_SPEED = 260   // 磁极漂移限速 px/s
const DAMP = 3.2        // 磁极速度阻尼 1/s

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

/** 磁极状态：sBase=+1 为 N 极（场线源），-1 为 S 极（汇）；实际电量 q = sBase × strength */
interface Pole {
  x: number
  y: number
  sBase: 1 | -1
  vx: number
  vy: number
}

export function create(): Scene {
  return new MagneticFieldLinesScene()
}

class MagneticFieldLinesScene implements Scene {
  private w = 0
  private h = 0
  private cx = 0
  private cy = 0
  private poles: Pole[] = []
  private compass = { x: 0, y: 0, angle: 0, omega: 0 }
  private dragging = false
  private draggingPole = -1 // 被拖拽磁极下标，-1 为无
  private poleGrab = { x: 0, y: 0 }
  /** 预测演示：磁针匀速移向目标点 */
  private tween: { tx: number; ty: number } | null = null
  private lastStrength = 0
  private r: Renderer | null = null

  init(ctx: SceneContext, r: Renderer) {
    this.r = r
    this.layout(ctx)
    this.resetPoles()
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
    // 各磁极约束在画布内
    for (const p of this.poles) {
      p.x = clamp(p.x, POLE_HALF_W + 8, this.w - POLE_HALF_W - 8)
      p.y = clamp(p.y, POLE_HALF_H + 8, this.h - POLE_HALF_H - 8)
    }
  }

  /** 恢复初始一对磁极（N 左 / S 右） */
  private resetPoles() {
    this.poles = [
      { x: this.cx - POLE_OFF, y: this.cy, sBase: 1, vx: 0, vy: 0 },
      { x: this.cx + POLE_OFF, y: this.cy, sBase: -1, vx: 0, vy: 0 },
    ]
    this.draggingPole = -1
    this.r?.invalidateStatic()
  }

  /** 磁场强度倍率（面板滑杆，0.5~2），缩放磁荷电量 → 场强读数与场线疏密同步变化 */
  private strengthOf(ctx: SceneContext): number {
    const v = ctx.params['fieldStrength']
    return typeof v === 'number' && v > 0 ? v : 1
  }

  /** 添加磁极：满 MAX_POLES 忽略；在画布内找不与现有磁极重叠的空位 */
  private addPole(sBase: 1 | -1) {
    if (this.poles.length >= MAX_POLES) return
    const spot = this.findSlot()
    if (!spot) return
    this.poles.push({ x: spot.x, y: spot.y, sBase, vx: 0, vy: 0 })
    this.r?.invalidateStatic()
  }

  /** 移除最后添加的磁极：至少保留 1 个；正在拖拽下标越界时复位 */
  private removeLastPole() {
    if (this.poles.length <= 1) return
    this.poles.pop()
    if (this.draggingPole >= this.poles.length) this.draggingPole = -1
    this.r?.invalidateStatic()
  }

  /** 空位搜索：自磁极质心由内向外环扫，要求与所有磁极间距 ≥ MIN_GAP */
  private findSlot(): { x: number; y: number } | null {
    let sx = 0
    let sy = 0
    for (const p of this.poles) {
      sx += p.x
      sy += p.y
    }
    const n = this.poles.length
    const ox = n > 0 ? sx / n : this.cx
    const oy = n > 0 ? sy / n : this.cy
    const xMin = POLE_HALF_W + 8
    const xMax = this.w - POLE_HALF_W - 8
    const yMin = POLE_HALF_H + 8
    const yMax = this.h - POLE_HALF_H - 8
    for (let r = 0; r <= Math.max(this.w, this.h); r += 24) {
      const steps = Math.max(1, Math.round((r * Math.PI) / 12))
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * Math.PI * 2
        const x = clamp(ox + r * Math.cos(a), xMin, xMax)
        const y = clamp(oy + r * Math.sin(a), yMin, yMax)
        if (this.poles.every((p) => Math.hypot(p.x - x, p.y - y) >= MIN_GAP)) return { x, y }
      }
    }
    return null
  }

  /** 平面场：B(p) = Σ q·r̂/r²（softened），q = sBase × strength 遍历全部磁极 */
  private fieldAt(x: number, y: number, strength: number): { bx: number; by: number; mag: number } {
    let bx = 0
    let by = 0
    for (const p of this.poles) {
      const dx = x - p.x
      const dy = y - p.y
      const r2 = dx * dx + dy * dy + 25
      const inv = (p.sBase * strength) / r2
      bx += dx * inv
      by += dy * inv
    }
    return { bx, by, mag: Math.hypot(bx, by) }
  }

  update(dt: number, ctx: SceneContext) {
    const step = Math.min(dt, 0.033)
    const strength = this.strengthOf(ctx)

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

    // 磁极力学：未被拖拽的磁极受两两磁力（同名排斥、异名吸引），阻尼漂移并限速
    // 「磁极相互作用」开关关闭时磁极冻结（速度清零），仅保留拖拽与最小间距投影
    const forceOn = ctx.params['forceOn'] !== false
    const poles = this.poles
    const n = poles.length
    const damp = Math.exp(-DAMP * step)
    let moved = 0
    for (let i = 0; i < n; i++) {
      const pi = poles[i]
      if (i === this.draggingPole) {
        pi.vx = 0
        pi.vy = 0
        continue
      }
      if (!forceOn) {
        pi.vx = 0
        pi.vy = 0
        continue
      }
      let ax = 0
      let ay = 0
      for (let j = 0; j < n; j++) {
        if (j === i) continue
        const pj = poles[j]
        const dx = pi.x - pj.x
        const dy = pi.y - pj.y
        const d = Math.hypot(dx, dy) || 1
        const f = (FORCE_K * pi.sBase * pj.sBase * strength * strength) / (d * d + 400)
        ax += (f * dx) / d
        ay += (f * dy) / d
      }
      pi.vx = (pi.vx + ax * step) * damp
      pi.vy = (pi.vy + ay * step) * damp
      const sp = Math.hypot(pi.vx, pi.vy)
      if (sp > MAX_SPEED) {
        pi.vx = (pi.vx / sp) * MAX_SPEED
        pi.vy = (pi.vy / sp) * MAX_SPEED
      }
      pi.x += pi.vx * step
      pi.y += pi.vy * step
      moved = Math.max(moved, (Math.abs(pi.vx) + Math.abs(pi.vy)) * step)
    }

    // 最小间距：位置投影（被拖极不动只推对方；双自由极对半分）
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = poles[i]
        const b = poles[j]
        const dx = b.x - a.x
        const dy = b.y - a.y
        const d = Math.hypot(dx, dy)
        if (d >= MIN_GAP || d === 0) continue
        const ux = dx / d
        const uy = dy / d
        const push = MIN_GAP - d
        if (i === this.draggingPole) {
          b.x += ux * push
          b.y += uy * push
          moved = Math.max(moved, push)
        } else if (j === this.draggingPole) {
          a.x -= ux * push
          a.y -= uy * push
          moved = Math.max(moved, push)
        } else {
          a.x -= ux * (push / 2)
          a.y -= uy * (push / 2)
          b.x += ux * (push / 2)
          b.y += uy * (push / 2)
          moved = Math.max(moved, push / 2)
        }
      }
    }

    // 磁极始终约束在画布内
    for (const p of poles) {
      p.x = clamp(p.x, POLE_HALF_W + 8, this.w - POLE_HALF_W - 8)
      p.y = clamp(p.y, POLE_HALF_H + 8, this.h - POLE_HALF_H - 8)
    }
    // 位移超阈值才重绘静态层（场线随磁极位置变化）
    if (moved > 0.1) this.r?.invalidateStatic()

    // 阻尼弹簧：磁针 N 极追踪场方向（k=90, c=9 → 欠阻尼，摆动后静止）
    if (!this.dragging) {
      const { bx, by } = this.fieldAt(this.compass.x, this.compass.y, strength)
      const target = Math.atan2(by, bx)
      const alpha = 90 * angleDiff(target, this.compass.angle) - 9 * this.compass.omega
      this.compass.omega += alpha * step
      this.compass.angle += this.compass.omega * step
    }

    // 读数：场强（演示单位 mT）
    const { mag } = this.fieldAt(this.compass.x, this.compass.y, strength)
    ctx.emitReadout('B', mag * 100)
  }

  onPointer(e: ScenePointerEvent, _ctx: SceneContext) {
    const compassHit = Math.hypot(e.x - this.compass.x, e.y - this.compass.y) <= COMPASS_R + 10
    // 磁针命中优先；磁极自上层（数组尾）向下检测
    let poleHit = -1
    if (!compassHit) {
      for (let i = this.poles.length - 1; i >= 0; i--) {
        const p = this.poles[i]
        if (Math.abs(e.x - p.x) <= POLE_HALF_W + 6 && Math.abs(e.y - p.y) <= POLE_HALF_H + 6) {
          poleHit = i
          break
        }
      }
    }
    if (e.type === 'down') {
      if (compassHit) {
        this.dragging = true
        this.tween = null
        this.compass.omega = 0
      } else if (poleHit >= 0) {
        this.draggingPole = poleHit
        const p = this.poles[poleHit]
        this.poleGrab = { x: e.x - p.x, y: e.y - p.y }
        p.vx = 0
        p.vy = 0
      }
    } else if (e.type === 'move') {
      if (this.dragging) {
        this.compass.x = Math.max(24, Math.min(this.w - 24, e.x))
        this.compass.y = Math.max(24, Math.min(this.h - 24, e.y))
      } else if (this.draggingPole >= 0) {
        const p = this.poles[this.draggingPole]
        p.x = clamp(e.x - this.poleGrab.x, POLE_HALF_W + 8, this.w - POLE_HALF_W - 8)
        p.y = clamp(e.y - this.poleGrab.y, POLE_HALF_H + 8, this.h - POLE_HALF_H - 8)
        this.r?.invalidateStatic() // 场线随磁极位置实时重算
      }
    } else if (e.type === 'up' || e.type === 'leave') {
      this.dragging = false
      this.draggingPole = -1
    }
  }

  command(cmd: string, _ctx: SceneContext) {
    if (cmd === 'addN') {
      this.addPole(1)
    } else if (cmd === 'addS') {
      this.addPole(-1)
    } else if (cmd === 'removePole') {
      this.removeLastPole()
    } else if (cmd === 'flipPolarity') {
      // 就地取反全部磁极符号：场线箭头方向随极性反转，静态层需重算
      for (const p of this.poles) p.sBase = p.sBase === 1 ? -1 : 1
      this.r?.invalidateStatic()
    } else if (cmd === 'resetPoles') {
      this.resetPoles()
    } else if (cmd === 'resetCompass' || cmd === 'demo:predict') {
      // 演示/归位目标跟随全部磁极质心，保证增删、翻转、移动磁极后仍能验证指向
      let sx = 0
      let sy = 0
      for (const p of this.poles) {
        sx += p.x
        sy += p.y
      }
      const n = Math.max(1, this.poles.length)
      this.tween = {
        tx: clamp(sx / n + 170, 24, this.w - 24),
        ty: clamp(sy / n, 24, this.h - 24),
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
    const showLines = ctx.params['showLines'] !== false
    const showCompass = ctx.params['showCompass'] !== false

    if (showLines) {
      // 静态层：场线族 + 箭头 + 磁极（翻转/移动/增删/尺寸变化时 invalidate 重算）
      r.drawStatic('field', (rr) => this.paintStatic(rr, strength))
    } else {
      this.paintMagnet(r)
    }

    if (showCompass) this.paintCompass(r)

    const hint = this.dragging
      ? '松开手指，观察磁针摆动'
      : this.draggingPole >= 0
        ? '松开手指，观察磁感线变化'
        : this.poles.length >= MAX_POLES
          ? '磁极已达上限（6），可「清空重置」'
          : '拖拽磁极 / 小磁针；「添加/移除磁极」增删'
    r.text(hint, this.w - 14, this.h - 14, {
      color: DIM,
      size: 12,
      align: 'right',
    })
  }

  private paintStatic(r: Renderer, strength: number) {
    // 淡网格
    for (let gx = 40; gx < this.w; gx += 40) r.line(gx, 0, gx, this.h, GRID, 1)
    for (let gy = 40; gy < this.h; gy += 40) r.line(0, gy, this.w, gy, GRID, 1)

    // 每个 N 极（q>0）独立布种：条数随强度增密、随 N 极总数摊薄（总条数有界）
    const nN = this.poles.reduce((c, p) => c + (p.sBase > 0 ? 1 : 0), 0)
    const seeds = nN > 0 ? clamp(Math.round((18 * strength) / Math.sqrt(nN)), 6, 24) : 0
    for (const np of this.poles) {
      if (np.sBase <= 0) continue
      for (let i = 0; i < seeds; i++) {
        const a = (i / seeds) * Math.PI * 2
        let px = np.x + 16 * Math.cos(a)
        let py = np.y + 16 * Math.sin(a)
        const pts: number[] = [px, py]
        const arrows: { x: number; y: number; ang: number }[] = []
        let arc = 0
        let nextArrow = 80
        for (let step = 0; step < 1200; step++) {
          const f1 = this.fieldAt(px, py, strength)
          if (f1.mag < 1e-6) break
          const mx = px + ((f1.bx / f1.mag) * 4) / 2
          const my = py + ((f1.by / f1.mag) * 4) / 2
          const f2 = this.fieldAt(mx, my, strength)
          if (f2.mag < 1e-6) break
          px += (f2.bx / f2.mag) * 4
          py += (f2.by / f2.mag) * 4
          arc += 4
          if (step % 2 === 0) pts.push(px, py)
          if (arc >= nextArrow) {
            arrows.push({ x: px, y: py, ang: Math.atan2(f2.by, f2.bx) })
            nextArrow += 80
          }
          // 到达任一 S 极（<12px）或远出画布即终止：同名磁极间场线互不相连，中间自然出现弱场区
          let sunk = false
          for (const sp of this.poles) {
            if (sp.sBase >= 0) continue
            if (Math.hypot(px - sp.x, py - sp.y) < 12) {
              sunk = true
              break
            }
          }
          if (sunk) break
          if (px < -this.w * 0.5 || px > this.w * 1.5 || py < -this.h * 0.5 || py > this.h * 1.5) break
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
    }

    this.paintMagnet(r)
  }

  private paintMagnet(r: Renderer) {
    // 遍历磁极：sBase>0 画 N（深藏青），sBase<0 画 S（蓝）；翻转只交换符号，标签随之取反
    for (const p of this.poles) {
      const isN = p.sBase > 0
      r.roundRect(p.x - POLE_HALF_W, p.y - POLE_HALF_H, POLE_BLOCK_W, POLE_BLOCK_H, 8, isN ? NAVY : BLUE, 'rgba(255,255,255,0.22)')
      r.text(isN ? 'N' : 'S', p.x, p.y, { size: 20, weight: 700, align: 'center', baseline: 'middle' })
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
