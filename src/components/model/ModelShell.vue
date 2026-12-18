<script setup lang="ts">
/**
 * ModelShell —— 交互模型基座（TDD §4）
 * 职责：画布装配（DPR/指针/rAF/可见性暂停）、参数面板、HUD 读数、场景命令通道
 * 不感知任何具体物理；场景经 registry 懒加载独立分包
 */
import { onBeforeUnmount, onMounted, provide, reactive, ref, shallowRef } from 'vue'
import type { ModelConfig, ParamControl } from '@/data/types'
import { CanvasRenderer } from '@/core/renderer'
import { attachPointer } from '@/core/pointer'
import { loadScene } from '@/core/scene/registry'
import type { Renderer, Scene, SceneContext } from '@/core/scene/types'

const props = defineProps<{ model: ModelConfig }>()

const shellEl = ref<HTMLElement | null>(null)
const canvasEl = ref<HTMLCanvasElement | null>(null)
const failed = ref<string | null>(null)

// ---- 参数与读数（面板 ⇄ 场景的双向数据） ----
function defaultParams(model: ModelConfig): Record<string, number | boolean | string> {
  const out: Record<string, number | boolean | string> = {}
  for (const p of model.params) {
    if (p.type === 'toggle') out[p.id] = p.default
    else if (p.type === 'slider') out[p.id] = p.default
    else if (p.type === 'cycle') out[p.id] = p.default ?? p.options[0] ?? ''
  }
  return out
}
const params = reactive(defaultParams(props.model))
const readouts = reactive<Record<string, number>>({})

// ---- 场景生命周期 ----
const scene = shallowRef<Scene | null>(null)
const renderer = shallowRef<CanvasRenderer | null>(null)
let ctx: SceneContext | null = null
let raf = 0
let detachPointer: (() => void) | null = null
let ro: ResizeObserver | null = null
let last = 0
let running = false

function makeContext(w: number, h: number, dpr: number): SceneContext {
  return {
    width: w,
    height: h,
    dpr,
    params,
    emitReadout(id, value) {
      readouts[id] = value
    },
  }
}

function fitCanvas() {
  const r = renderer.value
  const el = shellEl.value
  const canvas = canvasEl.value
  if (!r || !el || !canvas || !ctx) return
  const rect = el.getBoundingClientRect()
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  if (r.resize(rect.width, rect.height, dpr)) {
    ctx = makeContext(rect.width, rect.height, dpr)
    scene.value?.resize(ctx)
  }
}

function tick(now: number) {
  raf = requestAnimationFrame(tick)
  const r = renderer.value
  const s = scene.value
  if (!r || !s || !ctx || !running) return
  const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016
  last = now
  s.update(dt, ctx)
  s.render(r, ctx)
}

function start() {
  if (!running) {
    running = true
    last = 0
    raf = requestAnimationFrame(tick)
  }
}
function stop() {
  running = false
  cancelAnimationFrame(raf)
}

/** 场景命令通道：预测卡验证演示 / 控件 action 共用 */
function runSceneCommand(cmd: string) {
  if (scene.value && ctx) scene.value.command(cmd, ctx)
}
provide('scene-command', runSceneCommand)

onMounted(async () => {
  const canvas = canvasEl.value
  const el = shellEl.value
  if (!canvas || !el) return
  try {
    renderer.value = new CanvasRenderer(canvas)
    const rect = el.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    ctx = makeContext(rect.width, rect.height, dpr)
    const create = await loadScene(props.model.scene)
    scene.value = create()
    scene.value.init(ctx, renderer.value as unknown as Renderer)
    detachPointer = attachPointer(canvas, (e) => scene.value?.onPointer(e, ctx!))
    ro = new ResizeObserver(fitCanvas)
    ro.observe(el)
    document.addEventListener('visibilitychange', onVisibility)
    fitCanvas()
    start()
  } catch (err) {
    failed.value = err instanceof Error ? err.message : '场景加载失败'
  }
})

function onVisibility() {
  if (document.hidden) stop()
  else start()
}

onBeforeUnmount(() => {
  stop()
  detachPointer?.()
  ro?.disconnect()
  document.removeEventListener('visibilitychange', onVisibility)
  scene.value?.dispose?.()
  renderer.value?.invalidateStatic()
})

// ---- 控件渲染辅助 ----
function actionParams(model: ModelConfig): ParamControl[] {
  return model.params.filter((p) => p.type === 'action')
}
function sliders(model: ModelConfig) {
  return model.params.filter((p) => p.type === 'slider')
}
function toggles(model: ModelConfig) {
  return model.params.filter((p) => p.type === 'toggle')
}
function readoutOf(id: string, decimals: number) {
  const v = readouts[id]
  return typeof v === 'number' ? v.toFixed(decimals) : '—'
}
</script>

<template>
  <div class="space-y-4">
    <!-- 画布区：暗色渐变 + HUD 读数（MasterGo 内容页交互模型段） -->
    <div
      ref="shellEl"
      class="canvas-frame canvas-bg relative w-full"
      :style="{ minHeight: `${model.canvas.minHeight}px` }"
    >
      <canvas ref="canvasEl" class="scene-canvas absolute inset-0" />

      <!-- HUD 读数芯片：#0A1C3D 底 + 白/20 描边，等宽数字 -->
      <div class="absolute left-3 top-3 flex flex-wrap gap-2">
        <span
          v-for="r in model.readouts"
          :key="r.id"
          class="inline-flex items-baseline gap-1.5 rounded-lg border border-white/20 bg-[#0A1C3D]/85 px-2.5 py-1 font-mono text-13px text-white tabular-nums backdrop-blur-sm"
        >
          <span class="font-sans text-11px text-white/60">{{ r.label }}</span>
          <span class="font-semibold">{{ readoutOf(r.id, r.decimals) }}</span>
          <span v-if="r.unit" class="font-sans text-11px text-white/60">{{ r.unit }}</span>
        </span>
      </div>

      <!-- ERR-011：场景未注册时的可读错误 -->
      <div v-if="failed" class="absolute inset-0 flex items-center justify-center bg-[#0A1C3D]/90">
        <p class="px-6 text-center text-sm text-white/70">⚠ {{ failed }}</p>
      </div>
    </div>

    <!-- 控件区：白色圆角面板（设计 1200×200） -->
    <div class="rounded-2xl bg-neutral-0 border border-neutral-200 p-4 sm:p-5">
      <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
        <!-- 滑杆 -->
        <label
          v-for="s in sliders(model)"
          :key="s.id"
          class="flex min-w-56 flex-1 items-center gap-3"
        >
          <span class="w-20 shrink-0 text-sm text-neutral-700">{{ s.label }}</span>
          <input
            v-model.number="params[s.id]"
            type="range"
            :min="s.min"
            :max="s.max"
            :step="s.step"
            class="h-11 flex-1 accent-brand-600 cursor-pointer"
          />
          <span class="w-24 shrink-0 text-right font-mono text-sm tabular-nums text-neutral-700">
            {{ params[s.id] }}<span v-if="s.unit" class="ml-0.5 text-xs text-neutral-400">{{ s.unit }}</span>
          </span>
        </label>

        <!-- 开关：40×22，on = 品牌蓝 -->
        <button
          v-for="t in toggles(model)"
          :key="t.id"
          type="button"
          role="switch"
          :aria-checked="!!params[t.id]"
          class="inline-flex min-h-11 items-center gap-2.5"
          @click="params[t.id] = !params[t.id]"
        >
          <span
            class="toggle-track"
            :class="params[t.id] ? 'bg-brand-600' : 'bg-black/15'"
          >
            <span
              class="absolute top-0.5 left-0.5 h-4.5 w-4.5 rounded-full bg-white shadow transition-transform"
              :class="params[t.id] ? 'translate-x-4.5' : ''"
            />
          </span>
          <span class="text-sm text-neutral-700">{{ t.label }}</span>
        </button>

        <!-- 动作按钮：h44 radius10（primary / ghost 按序交替） -->
        <button
          v-for="(a, i) in actionParams(model)"
          :key="a.id"
          type="button"
          :class="i === 0 ? 'btn-primary' : 'btn-ghost'"
          @click="runSceneCommand(a.id)"
        >
          {{ a.label }}
        </button>
      </div>
    </div>
  </div>
</template>
