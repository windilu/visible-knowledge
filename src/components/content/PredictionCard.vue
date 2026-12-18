<script setup lang="ts">
/**
 * 预测卡（PRD 表 17 / AC-305~308）
 * 课前预测 → 选择 → 验证（触发场景演示）→ 一句正解揭示（金框高亮 1.2s）→ 重做
 */
import { inject, ref } from 'vue'
import type { PredictionCard as PredictionCardType } from '@/data/types'

const props = defineProps<{ prediction: PredictionCardType }>()
const runSceneCommand = inject<(cmd: string) => void>('scene-command', () => {})

const picked = ref<number | null>(null)
const verified = ref(false)
const flash = ref(false)

function choose(i: number) {
  if (verified.value) return
  picked.value = i
}

function verify() {
  if (picked.value === null || verified.value) return
  verified.value = true
  flash.value = true
  // 验证即演示：把判据交给场景（如「完全浸没后松手」）
  const cmd = props.prediction.verifyAction?.command
  if (cmd) runSceneCommand(cmd)
  setTimeout(() => (flash.value = false), 1200) // MR-05 金框高亮 1.2s
}

function redo() {
  picked.value = null
  verified.value = false
  flash.value = false
}
</script>

<template>
  <div
    class="rounded-2xl border-2 bg-neutral-0 p-4 sm:p-5 transition-colors"
    :class="verified ? 'border-myth-base shadow-[0_0_0_4px_rgba(250,173,20,0.18)]' : 'border-neutral-200'"
  >
    <div class="mb-3 flex items-center gap-2">
      <span class="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700">课前预测</span>
      <span class="text-xs text-neutral-400">先作答，再验证</span>
    </div>

    <p class="text-title mb-4">{{ prediction.question }}</p>

    <!-- 恰 2 项（ERR-004）；触控 ≥44px -->
    <div class="grid gap-2.5 sm:grid-cols-2">
      <button
        v-for="(opt, i) in prediction.options"
        :key="i"
        type="button"
        class="btn justify-start! text-left"
        :class="[
          picked === i ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-neutral-300 text-neutral-700',
          verified && i === prediction.correctIndex ? 'border-success-base! bg-success-soft! text-success-strong!' : '',
          verified && picked === i && i !== prediction.correctIndex ? 'border-error-base! bg-error-soft! text-error-strong!' : '',
        ]"
        @click="choose(i)"
      >
        <span
          class="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold"
          :class="picked === i ? 'border-brand-600 bg-brand-600 text-white' : 'border-neutral-300 text-neutral-500'"
        >
          {{ 'AB'[i] }}
        </span>
        {{ opt }}
        <span v-if="verified && i === prediction.correctIndex" class="ml-auto text-success-base">✓</span>
      </button>
    </div>

    <!-- 揭示区：验证后展示一句正解（LD-05 文案单一来源） -->
    <div v-if="verified" class="mt-4 rounded-xl bg-myth-soft p-3.5 text-sm leading-relaxed text-neutral-700">
      <p class="mb-1 font-semibold text-myth-strong">
        {{ picked === prediction.correctIndex ? '答对了！' : '再看看——' }}
      </p>
      <p>{{ prediction.revealText }}</p>
    </div>

    <div class="mt-4 flex gap-3">
      <button v-if="!verified" type="button" class="btn-primary" :disabled="picked === null" @click="verify">
        验证预测
      </button>
      <button v-else type="button" class="btn-ghost" @click="redo">重做</button>
    </div>
  </div>
</template>
