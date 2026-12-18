<script setup lang="ts">
/**
 * 迷思辨析列表（PRD 表 19 / MR-05）
 * 默认展示学生口吻的误区表述；点击「揭示正解」→ 金框高亮 1.2s 后展示科学正解
 */
import { ref } from 'vue'
import type { MythItem } from '@/data/types'

const props = defineProps<{ myths: MythItem[] }>()
const revealed = ref<Set<number>>(new Set())
const flashing = ref<Set<number>>(new Set())

function reveal(i: number) {
  if (revealed.value.has(i)) return
  revealed.value = new Set(revealed.value).add(i)
  flashing.value = new Set(flashing.value).add(i)
  setTimeout(() => {
    const next = new Set(flashing.value)
    next.delete(i)
    flashing.value = next
  }, 1200) // MR-05：金框高亮 1.2s
}
</script>

<template>
  <div class="grid gap-3 md:grid-cols-2">
    <div
      v-for="(m, i) in props.myths"
      :key="i"
      class="myth-card rounded-2xl p-4 transition-shadow"
      :class="flashing.has(i) ? 'shadow-[0_0_0_4px_rgba(250,173,20,0.25)]' : ''"
    >
      <p class="mb-1 text-xs font-medium text-myth-strong">常见误解 {{ i + 1 }}</p>
      <p class="myth-wrong mb-2 text-15px font-medium">{{ m.wrong }}</p>

      <template v-if="revealed.has(i)">
        <div class="border-t border-myth-base/25 pt-2.5">
          <p class="mb-1 text-xs font-medium text-success-strong">科学正解</p>
          <p class="text-sm leading-relaxed text-neutral-700">{{ m.correct }}</p>
        </div>
      </template>
      <button
        v-else
        type="button"
        class="btn btn-ghost mt-1 min-h-9! px-3! text-xs"
        @click="reveal(i)"
      >
        揭示正解
      </button>
    </div>
  </div>
</template>
