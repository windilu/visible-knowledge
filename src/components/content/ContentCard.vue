<script setup lang="ts">
/**
 * 内容卡（MasterGo 首页卡片区：384×278，3 列 24px 间距）
 * 缩略图区 #EBF2FF，标题 18 SemiBold，可交互徽标 #F6FFED + #52C41A 圆点
 */
import { computed } from 'vue'
import type { VCContent } from '@/data/types'
import { STAGE_LABELS } from '@/data/types'
import { getSubject } from '@/composables/useContentRepo'

const props = defineProps<{ content: VCContent }>()
const subject = computed(() => getSubject(props.content.subjectId))
const stageLabel = computed(() => STAGE_LABELS[props.content.stages[0] ?? 'junior'])
</script>

<template>
  <RouterLink
    :to="`/${content.subjectId}/${content.slug}/`"
    class="vc-card group"
  >
    <!-- 缩略图：品牌浅蓝底 + 主题字 -->
    <div class="flex h-40 items-center justify-center bg-[#EBF2FF]">
      <span
        class="flex h-16 w-16 items-center justify-center rounded-2xl text-2xl font-bold text-white shadow-md transition-transform group-hover:scale-105"
        :style="{ background: subject?.color ?? '#1D5FC9' }"
      >
        {{ content.title.slice(0, 1) }}
      </span>
    </div>

    <div class="p-4">
      <div class="mb-1.5 flex items-start justify-between gap-2">
        <h3 class="text-lg font-semibold text-neutral-700 group-hover:text-brand-700">{{ content.title }}</h3>
        <span
          class="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#F6FFED] px-2 py-0.5 text-xs text-[#389E0D]"
        >
          <span class="h-1.5 w-1.5 rounded-full bg-[#52C41A]" /> 可交互
        </span>
      </div>
      <p class="text-subtitle mb-3">{{ content.subtitle }}</p>
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="rounded-md bg-brand-50 px-2 py-0.5 text-xs text-brand-700">{{ stageLabel }}</span>
        <span
          v-for="tag in content.conceptTags.slice(0, 2)"
          :key="tag"
          class="rounded-md bg-neutral-100 px-2 py-0.5 text-xs text-neutral-500"
        >
          {{ tag }}
        </span>
      </div>
    </div>
  </RouterLink>
</template>
