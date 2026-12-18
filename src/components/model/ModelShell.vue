<script setup lang="ts">
/**
 * ModelShell —— 交互模型基座（TDD §4）
 * 职责：画布装配（DPR/指针/rAF/可见性暂停）、参数面板、HUD 读数、场景命令通道
 * 不感知任何具体物理；场景经 registry 懒加载独立分包
 * v4: 画布区域增大 + 全屏支持 + 右侧抽屉浮层（默认展开，开合不改变画布宽度）
 */
import { onBeforeUnmount, onMounted, provide, reactive, ref, shallowRef, nextTick } from 'vue'
import { Button, ConfigProvider, Slider, Switch, theme } from 'ant-design-vue'
import type { ModelConfig, ParamControl } from '@/data/types'
import { CanvasRenderer } from '@/core/renderer'
import { attachPointer } from '@/core/pointer'
import { loadScene } from '@/core/scene/registry'
import type { Renderer, Scene, SceneContext } from '@/core/scene/types'

const props = defineProps<{ model: ModelConfig }>()

const shellEl = ref<HTMLElement | null>(null)
const canvasEl = ref<HTMLCanvasElement | null>(null)
const failed = ref<string | null>(null)
const isFullscreen = ref(false)
const drawerOpen = ref(true)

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

// ---- 画布尺寸变化后重新适配（全屏切换；抽屉为浮层不影响尺寸，无需 refit） ----
function refitAfterLayout() {
  nextTick(() => {
    fitCanvas()
    setTimeout(fitCanvas, 320)
  })
}

// ---- 全屏切换 ----
function toggleFullscreen() {
  isFullscreen.value = !isFullscreen.value
  refitAfterLayout()
}

// ---- 抽屉开合：浮层滑入滑出，不参与布局 ----
function toggleDrawer() {
  drawerOpen.value = !drawerOpen.value
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && isFullscreen.value) {
    isFullscreen.value = false
    refitAfterLayout()
  }
}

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
    window.addEventListener('keydown', onKeydown)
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
  window.removeEventListener('keydown', onKeydown)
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

// ---- 参数读写（antd 受控组件需要明确类型） ----
function numOf(id: string): number {
  const v = params[id]
  return typeof v === 'number' ? v : 0
}
/** antd Slider 单值时 payload 为 number，范围模式为 [number, number] */
function setNum(id: string, v: number | [number, number]) {
  params[id] = Array.isArray(v) ? v[0] : v
}
function boolOf(id: string): boolean {
  return !!params[id]
}
/** antd Switch 的 CheckedType 为 boolean | string | number */
function setBool(id: string, v: boolean | string | number) {
  params[id] = !!v
}

/** antd 暗色主题 + 品牌蓝主色（与 uno brand-600 一致） */
const antdTheme = {
  algorithm: theme.darkAlgorithm,
  token: { colorPrimary: '#1d5fc9', borderRadius: 8 },
}
</script>

<template>
  <!-- 外层容器：画布铺满，抽屉为画布内的浮层 -->
  <div
    class="relative w-full"
    :class="isFullscreen ? 'fixed inset-0 z-50 p-2' : ''"
  >
    <!-- 画布区：宽度恒定，不随抽屉开合变化 -->
    <div
      ref="shellEl"
      class="canvas-frame canvas-bg relative w-full overflow-hidden rounded-2xl"
      :style="isFullscreen
        ? { height: 'calc(100dvh - 16px)' }
        : { minHeight: `${model.canvas.minHeight}px` }"
    >
      <canvas ref="canvasEl" class="scene-canvas absolute inset-0" />

      <!-- HUD 读数 + 全屏按钮：左上（避开右侧抽屉浮层） -->
      <div class="absolute left-3 top-3 z-20 flex flex-wrap items-center gap-2">
        <span
          v-for="r in model.readouts"
          :key="r.id"
          class="inline-flex items-baseline gap-1.5 rounded-lg border border-white/20 bg-[#0A1C3D]/85 px-2.5 py-1 font-mono text-13px text-white tabular-nums backdrop-blur-sm"
        >
          <span class="font-sans text-11px text-white/60">{{ r.label }}</span>
          <span class="font-semibold">{{ readoutOf(r.id, r.decimals) }}</span>
          <span v-if="r.unit" class="font-sans text-11px text-white/60">{{ r.unit }}</span>
        </span>
        <button
          type="button"
          class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-[#0A1C3D]/85 text-white backdrop-blur-sm transition-colors hover:bg-[#123C82]"
          :title="isFullscreen ? '退出全屏 (Esc)' : '全屏'"
          @click="toggleFullscreen"
        >
          <svg v-if="!isFullscreen" class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <svg v-else class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </div>

      <!-- 抽屉收起时：右侧边缘展开按钮 -->
      <button
        v-if="!drawerOpen"
        type="button"
        class="absolute right-0 top-1/2 z-20 inline-flex h-16 w-7 -translate-y-1/2 items-center justify-center rounded-l-lg border border-r-0 border-white/20 bg-[#0A1C3D]/85 text-white backdrop-blur-sm transition-colors hover:bg-[#123C82]"
        title="展开操作面板"
        @click="toggleDrawer"
      >
        <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M15 18l-6-6 6-6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>

      <!-- ERR-011：场景未注册时的可读错误 -->
      <div v-if="failed" class="absolute inset-0 z-40 flex items-center justify-center bg-[#0A1C3D]/90">
        <p class="px-6 text-center text-sm text-white/70">⚠ {{ failed }}</p>
      </div>

      <!-- 右侧抽屉：浮在画布上的操作面板，开合不改变画布宽度 -->
      <div
        class="absolute right-0 top-0 bottom-0 z-30 flex w-60 flex-col overflow-hidden rounded-l-2xl border-l border-white/10 bg-[#0A1C3D]/90 shadow-2xl backdrop-blur-md transition-transform duration-300"
        :class="drawerOpen ? 'translate-x-0' : 'pointer-events-none translate-x-full'"
      >
        <!-- 抽屉头：标题 + 收起按钮 -->
        <div class="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3">
          <span class="text-sm font-medium text-white/80">操作面板</span>
          <button
            type="button"
            class="inline-flex h-7 w-7 items-center justify-center rounded-md bg-transparent text-white/60 transition-colors hover:bg-white/10 hover:text-white"
            title="收起面板"
            @click="toggleDrawer"
          >
            <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M9 18l6-6-6-6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        </div>

        <!-- 控件区：可滚动；antd 暗色主题包裹 -->
        <div class="flex-1 overflow-y-auto p-4">
            <ConfigProvider :theme="antdTheme">
              <div class="space-y-4">
                <!-- 滑杆（纵向布局） -->
                <div
                  v-for="s in sliders(model)"
                  :key="s.id"
                  class="space-y-1.5"
                >
                  <div class="flex items-center justify-between">
                    <span class="text-sm text-white/70">{{ s.label }}</span>
                    <span class="font-mono text-sm tabular-nums text-white/90">
                      {{ numOf(s.id) }}<span v-if="s.unit" class="ml-0.5 text-xs text-white/50">{{ s.unit }}</span>
                    </span>
                  </div>
                  <Slider
                    class="!m-2"
                    :value="numOf(s.id)"
                    :min="s.min"
                    :max="s.max"
                    :step="s.step"
                    :tooltip-open="false"
                    @update:value="setNum(s.id, $event)"
                  />
                </div>

                <!-- 分隔线（滑杆和开关之间） -->
                <div v-if="sliders(model).length && toggles(model).length" class="border-t border-white/10" />

                <!-- 开关 -->
                <div class="space-y-2.5">
                  <div
                    v-for="t in toggles(model)"
                    :key="t.id"
                    class="flex w-full items-center justify-between"
                  >
                    <span class="text-sm text-white/70">{{ t.label }}</span>
                    <Switch
                      size="small"
                      :checked="boolOf(t.id)"
                      @update:checked="setBool(t.id, $event)"
                    />
                  </div>
                </div>

                <!-- 分隔线（开关和按钮之间） -->
                <div v-if="toggles(model).length && actionParams(model).length" class="border-t border-white/10" />

                <!-- 动作按钮 -->
                <div class="space-y-2">
                  <Button
                    v-for="(a, i) in actionParams(model)"
                    :key="a.id"
                    block
                    :type="i === 0 ? 'primary' : 'default'"
                    class="min-h-10 !px-3 text-sm font-medium"
                    @click="runSceneCommand(a.id)"
                  >
                    {{ a.label }}
                  </Button>
                </div>
              </div>
            </ConfigProvider>
        </div>
      </div>
    </div>
  </div>
</template>
