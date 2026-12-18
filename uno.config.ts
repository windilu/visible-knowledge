import {
  defineConfig,
  presetAttributify,
  presetIcons,
  presetUno,
  transformerDirectives,
  transformerVariantGroup,
} from 'unocss'

/**
 * 设计令牌（Design Tokens）—— 全站唯一样式事实来源
 * 梯度规则：每个色阶 50→900 由浅到深；文字/边框/背景三级用法见 shortcuts
 * 学科色板对应 PRD 表 13：物理=蓝 / 哲学=紫 / 化学=绿 / 数学=橙
 */
const subjectColors = {
  physics: '#1D5FC9',       // 物理 · 蓝（MasterGo 设计主色）
  philosophy: '#7c3aed',    // 马克思主义哲学 · 紫
  chemistry: '#16a34a',     // 化学 · 绿（规划）
  math: '#ea580c',          // 数学 · 橙（规划）
} as const

/** 品牌蓝梯度：锚定 MasterGo 设计 #1D5FC9（600），#081C3F 为深端 */
const brand = {
  50: '#ebf2ff',
  100: '#d8e7ff',
  200: '#b7d0ff',
  300: '#7fb8ff',
  400: '#4d8fe3',
  500: '#2e6fd4',
  600: '#1d5fc9',
  700: '#174ca5',
  800: '#123c82',
  900: '#0f3170',
  950: '#081c3f',
}

/** 中性梯度：锚定设计 bg #F5F5F5 / 正文 #3D3D3D / 图标 rgba(0,0,0,0.45) */
const neutral = {
  0: '#ffffff',
  50: '#fafafa',
  100: '#f5f5f5',
  200: '#efefef',
  300: '#d9d9d9',
  400: '#8c8c8c',
  500: '#595959',
  600: '#454545',
  700: '#3d3d3d',
  800: '#2b2b2b',
  900: '#1f1f1f',
  950: '#0a1c3d',
}

export default defineConfig({
  presets: [presetUno(), presetAttributify(), presetIcons()],
  transformers: [transformerDirectives(), transformerVariantGroup()],

  theme: {
    colors: {
      brand,               // 品牌蓝 = 物理蓝，站点主色
      ...subjectColors,    // 学科色：text-physics / bg-philosophy / border-math …
      neutral,
      // 状态色梯度：对齐 MasterGo（success #52C41A/#F6FFED、warning #FAAD14/#FFFBE6）
      success: { soft: '#f6ffed', base: '#52c41a', strong: '#389e0d' },
      warning: { soft: '#fffbe6', base: '#faad14', strong: '#d48806' },
      error:   { soft: '#fff1f0', base: '#f5222d', strong: '#a8071a' },
      info:    { soft: '#ebf2ff', base: '#1d5fc9', strong: '#0f3170' },
      // 迷思揭示金框（PRD 表 20 / MR-05：金框高亮 1.2s）
      myth: { soft: '#fffbe6', base: '#faad14', strong: '#d48806' },
      // 画布专用：暗色渐变底 + HUD 芯片（MasterGo 内容页交互模型段）
      canvas: {
        dark: '#081c3f', dark2: '#0f3170', hud: '#0a1c3d',
        grid: 'rgba(255,255,255,0.08)', ink: '#ffffff', dim: 'rgba(255,255,255,0.55)',
      },
      // 物理示意惯用色（指南针红半 #C43131 遵循设计稿）
      force: { up: '#1d5fc9', down: '#c43131' },       // 浮力蓝↑ / 重力红↓（AC-206）
      magnet: { n: '#0a1c3d', s: '#1d5fc9', needle: '#c43131' }, // 磁铁 N 深蓝(白字) / S 蓝；磁针红
      water: '#3b82f6',
      copper: '#f59e0b',
    },
    fontFamily: {
      sans: ['"PingFang SC"', '"Microsoft YaHei"', 'system-ui', 'sans-serif'],
      mono: ['ui-monospace', '"SF Mono"', 'Consolas', 'monospace'], // 读数等宽
    },
    // 字号梯度（正文 / 读数 / 大屏演示三档用途）
    fontSize: {
      'readout': ['1.125rem', '1.5rem'],   // 读数芯片
      'readout-lg': ['1.5rem', '2rem'],    // 教师演示模式读数
    },
    breakpoints: {
      sm: '640px',   // 移动端单列分界（PRD 表 22）
      md: '768px',
      lg: '1024px',
      xl: '1280px',
      '2xl': '1536px',
      screen: '1920px', // 课堂大屏
    },
  },

  shortcuts: {
    // ---- 布局 ----
    'page-container': 'mx-auto w-full max-w-1200px px-4 sm:px-6 lg:px-8',
    // ---- 卡片（设计：radius 16）----
    'card-base': 'bg-neutral-0 border border-neutral-200 rounded-2xl shadow-sm transition-shadow hover:shadow-md',
    'vc-card': 'card-base overflow-hidden cursor-pointer block focus-visible:outline-2 outline-brand-600',
    // ---- 按钮（触控 ≥44px；设计 radius 10）----
    'btn': 'inline-flex items-center justify-center gap-1.5 min-h-11 px-4 rounded-[10px] text-sm font-medium border transition-all select-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 outline-offset-1 outline-brand-600',
    'btn-primary': 'btn bg-brand-600 border-brand-600 text-white hover:bg-brand-700 active:bg-brand-800',
    'btn-ghost': 'btn bg-neutral-0 border-neutral-300 text-neutral-700 hover:border-brand-500 hover:text-brand-700',
    'btn-canvas': 'btn min-h-10 px-3 text-13px bg-neutral-0 border-neutral-300 text-neutral-700 hover:border-brand-500 active:bg-brand-50', // 画布控件区按钮
    'btn-canvas-active': 'btn-canvas bg-brand-600 border-brand-600 text-white hover:bg-brand-700',
    // ---- 读数芯片（等宽数字防跳动，PRD 表 20）----
    'readout-chip': 'inline-flex items-baseline gap-1 px-2.5 py-1 rounded-md bg-neutral-100 font-mono text-readout tabular-nums text-neutral-800',
    'readout-label': 'font-sans text-xs text-neutral-500',
    'readout-value': 'tabular-nums',
    'readout-unit': 'text-xs text-neutral-500 font-sans',
    // ---- 控件区（画布下方）----
    'control-row': 'flex items-center gap-3 min-h-11',
    // ---- 迷思/迷思揭示 ----
    'myth-card': 'border border-myth-base bg-myth-soft rounded-xl',
    'myth-wrong': 'text-error-base line-through decoration-error-base/60',
    // ---- 文本梯度（设计：标题 #3D3D3D SemiBold 18px）----
    'text-title': 'text-lg font-semibold text-neutral-700',
    'text-subtitle': 'text-sm text-neutral-400',
    'text-body': 'text-15px leading-relaxed text-neutral-700',
    // ---- 分段标题（六段式段落头：色条 4×16 + 标题，MasterGo 内容页）----
    'section-head': 'flex items-center gap-2 mb-3',
    'section-bar': 'w-1 h-4 rounded-full bg-brand-600 shrink-0',
    'section-no': 'flex items-center justify-center w-6 h-6 rounded-md bg-brand-600 text-white text-xs font-bold shrink-0',
    // ---- 滤镜 chip（设计：h36 r999，选中 #1D5FC9，idle rgba(0,0,0,0.04)）----
    'chip': 'inline-flex items-center gap-1 h-9 px-3.5 rounded-full text-sm border border-transparent select-none cursor-pointer whitespace-nowrap transition-colors',
    'chip-idle': 'chip bg-black/4 text-neutral-700 hover:text-brand-700 hover:bg-brand-50',
    'chip-active': 'chip bg-brand-600 text-white',
    'chip-disabled': 'chip bg-black/4 text-neutral-400 cursor-not-allowed',
    // ---- 开关（设计 40×22，on #1D5FC9）----
    'toggle-track': 'relative w-10 h-5.5 rounded-full transition-colors cursor-pointer shrink-0',
    // ---- 画布暗底（设计 134deg 渐变）----
    'canvas-frame': 'rounded-2xl overflow-hidden',
    'canvas-bg': 'bg-[linear-gradient(134deg,#081C3F_25%,#0F3170_74%)]',
  },

  rules: [
    // 触控目标 ≥44px 的工具规则
    ['touch-target', { 'min-width': '44px', 'min-height': '44px' }],
  ],
})
