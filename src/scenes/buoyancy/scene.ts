/**
 * Scene02 · 浮力（初中 · 浮力专题）
 * 物理模型：立方块（边长 0.1 m）在液体中受浮力/重力，一维竖直积分
 * 状态机：漂浮（ρ物<ρ液，部分浸没平衡）/ 悬浮（相等）/ 下沉（沉底静止）
 * 交互：拖拽物块、密度滑杆、力箭头开关、验证预测演示
 */
import type { Renderer, Scene, SceneContext, ScenePointerEvent } from '@/core/scene/types'

const DARK = '#081C3F'
const DARK2 = '#0F3170'
const BLUE = '#1D5FC9'
const RED = '#C43131'
const WATER = 'rgba(59,130,246,0.38)'
const WATER_LINE = '#7FB8FF'
const AMBER = '#F59E0B'
const DIM = 'rgba(255,255,255,0.45)'
const GRID = 'rgba(255,255,255,0.06)'

const PX_PER_M = 640
const SIDE_M = 0.1 // 物块边长 m
const AREA_M2 = SIDE_M * SIDE_M // 底面积
const VOL_M3 = SIDE_M ** 3 // 体积
const G = 10 // 重力常数（教学取 10 N/kg）
const DRAG = 5 // 水阻尼系数（ζ≈0.25，上浮后有自然衰减的振荡）

export function create(): Scene {
  return new BuoyancyScene()
}

class BuoyancyScene implements Scene {
  private w = 0
  private h = 0
  private tank = { x: 0, y: 0, w: 0, h: 0 }
  private waterY = 0
  private block = { x: 0, y: 0, v: 0 }
  private dragging = false

  init(ctx: SceneContext, _r: Renderer) {
    this.layout(ctx)
    // 初始：默认参数（ρ物=600 < ρ液=1000）的漂浮平衡位（块底 = 水面 + 平衡浸入深度）
    this.block = { x: this.w / 2, y: 0, v: 0 }
    this.block.y = this.waterY + this.floatDepthPx(ctx) - 32
  }

  resize(ctx: SceneContext) {
    this.layout(ctx)
  }

  private layout(ctx: SceneContext) {
    this.w = ctx.width
    this.h = ctx.height
    const tw = Math.min(520, this.w - 80)
    const th = this.h - 72
    this.tank = { x: (this.w - tw) / 2, y: 36, w: tw, h: th }
    // 水面取 45%：水上空间须容纳「完全出水 + 漂浮振荡」，否则漂浮平衡被顶部边界挡住
    this.waterY = this.tank.y + th * 0.45
    // 重新夹紧物块位置
    this.block.x = this.w / 2
    this.block.y = Math.max(this.tank.y + 32, Math.min(this.tank.y + this.tank.h - 32, this.block.y))
  }

  /** 漂浮平衡浸入深度（px） */
  private floatDepthPx(ctx: SceneContext): number {
    const rhoO = Number(ctx.params['rhoObj'] ?? 600)
    const rhoL = Number(ctx.params['rhoLiq'] ?? 1000)
    const dM = (rhoO * VOL_M3) / (rhoL * AREA_M2)
    return Math.min(SIDE_M, Math.max(0, dM)) * PX_PER_M
  }

  /** 当前浸入深度（px，含动态） */
  private submergedPx(): number {
    return Math.max(0, Math.min(SIDE_M * PX_PER_M, this.block.y + 32 - this.waterY))
  }

  update(dt: number, ctx: SceneContext) {
    const step = Math.min(dt, 0.033)
    const rhoO = Number(ctx.params['rhoObj'] ?? 600)
    const rhoL = Number(ctx.params['rhoLiq'] ?? 1000)
    const m = rhoO * VOL_M3 // kg

    if (!this.dragging) {
      const dM = this.submergedPx() / PX_PER_M
      const fb = rhoL * G * AREA_M2 * dM // 浮力 N
      const gf = m * G // 重力 N
      const a = (fb - gf) / m - (DRAG / m) * this.block.v
      this.block.v += a * step
      this.block.y += this.block.v * step
    }

    // 边界：水面之上不出水箱顶，沉底则静止（下沉状态）
    const topLimit = this.tank.y + 36
    const bottomLimit = this.tank.y + this.tank.h - 32
    if (this.block.y - 32 < topLimit) {
      this.block.y = topLimit + 32
      this.block.v = Math.max(0, this.block.v)
    }
    if (this.block.y + 32 > bottomLimit) {
      this.block.y = bottomLimit - 32
      this.block.v = 0
    }

    // 读数：浮力 / 重力 / 浸没比例
    const dM2 = this.submergedPx() / PX_PER_M
    ctx.emitReadout('fb', rhoL * G * AREA_M2 * dM2)
    ctx.emitReadout('gf', m * G)
    ctx.emitReadout('sub', (dM2 / SIDE_M) * 100)
  }

  /** 状态标签：漂浮 / 悬浮 / 下沉 / 拖拽中 */
  private stateLabel(ctx: SceneContext): string {
    if (this.dragging) return '拖拽中'
    const rhoO = Number(ctx.params['rhoObj'] ?? 600)
    const rhoL = Number(ctx.params['rhoLiq'] ?? 1000)
    if (Math.abs(rhoO - rhoL) <= 5) return '悬浮'
    return rhoO < rhoL ? '漂浮' : '下沉'
  }

  onPointer(e: ScenePointerEvent, _ctx: SceneContext) {
    const b = this.block
    const hit = Math.abs(e.x - b.x) <= 42 && Math.abs(e.y - b.y) <= 42
    if (e.type === 'down' && hit) {
      this.dragging = true
      b.v = 0
    } else if (e.type === 'move' && this.dragging) {
      b.y = Math.max(this.tank.y + 36, Math.min(this.tank.y + this.tank.h - 32, e.y))
    } else if (e.type === 'up' || e.type === 'leave') {
      this.dragging = false
    }
  }

  command(cmd: string, _ctx: SceneContext) {
    if (cmd === 'dropBlock') {
      this.block.y = this.tank.y + this.tank.h - 32
      this.block.v = 0
    } else if (cmd === 'demo:predict') {
      // 预测验证：完全浸没后松手 —— ρ物<ρ液 上浮漂浮，否则下沉
      const bottom = this.tank.y + this.tank.h - 32
      this.block.y = Math.min(bottom - 32, this.waterY + 32 + 4)
      this.block.v = 0
    }
  }

  render(r: Renderer, ctx: SceneContext) {
    r.clearGradient(DARK, DARK2)
    // 静态层：水箱 + 水体 + 刻度
    r.drawStatic('tank', (rr) => this.paintTank(rr))

    const showArrows = ctx.params['showArrows'] !== false
    const rhoO = Number(ctx.params['rhoObj'] ?? 600)
    const rhoL = Number(ctx.params['rhoLiq'] ?? 1000)
    const m = rhoO * VOL_M3
    const dM = this.submergedPx() / PX_PER_M
    const fb = rhoL * G * AREA_M2 * dM
    const gf = m * G

    // 物块（琥珀色，标注密度）
    const bx = this.block.x - 32
    const by = this.block.y - 32
    r.roundRect(bx, by, 64, 64, 10, AMBER, 'rgba(255,255,255,0.35)')
    r.text(`ρ物=${rhoO}`, this.block.x, this.block.y, { color: '#3D2800', size: 12, weight: 600 })

    // 力箭头：浮力蓝↑ / 重力红↓（长度∝力，满量程 12 N = 90px）
    if (showArrows) {
      const fbLen = Math.min(90, (fb / 12) * 90)
      const gfLen = Math.min(90, (gf / 12) * 90)
      if (fb > 0.05) {
        r.arrow(this.block.x, this.block.y - 6, this.block.x, this.block.y - 6 - fbLen, BLUE, 3)
        r.text(`F浮=${fb.toFixed(1)}N`, this.block.x - 10, this.block.y - 18 - fbLen, { color: WATER_LINE, size: 12, align: 'right' })
      }
      r.arrow(this.block.x, this.block.y + 6, this.block.x, this.block.y + 6 + gfLen, RED, 3)
      r.text(`G=${gf.toFixed(1)}N`, this.block.x - 10, this.block.y + 20 + gfLen, { color: '#FF9A8A', size: 12, align: 'right' })
    }

    // 状态徽标
    r.text(`状态：${this.stateLabel(ctx)}`, 14, 14, { size: 13, weight: 600, align: 'left', color: '#FFFFFF' })
    r.text(this.dragging ? '松开手，观察物块运动' : '拖拽物块改变位置', this.w - 14, this.h - 14, { color: DIM, size: 12, align: 'right' })
  }

  private paintTank(r: Renderer) {
    for (let gx = 40; gx < this.w; gx += 40) r.line(gx, 0, gx, this.h, GRID, 1)
    const t = this.tank
    // 水体
    r.roundRect(t.x, this.waterY, t.w, t.y + t.h - this.waterY, 0, WATER)
    r.line(t.x, this.waterY, t.x + t.w, this.waterY, WATER_LINE, 2)
    // 水箱轮廓
    r.line(t.x, t.y, t.x, t.y + t.h, 'rgba(255,255,255,0.35)', 2)
    r.line(t.x + t.w, t.y, t.x + t.w, t.y + t.h, 'rgba(255,255,255,0.35)', 2)
    r.line(t.x, t.y + t.h, t.x + t.w, t.y + t.h, 'rgba(255,255,255,0.35)', 2)
    // 深度刻度（每 0.05 m 一格）
    for (let d = 0.05; d * PX_PER_M <= t.y + t.h - this.waterY; d += 0.05) {
      const y = this.waterY + d * PX_PER_M
      r.line(t.x, y, t.x + 8, y, DIM, 1)
    }
  }
}
