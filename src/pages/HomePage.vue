<script setup lang="ts">
/**
 * 首页 —— 品牌横幅 + 筛选区 + 卡片墙（MasterGo 首页 20 段中的核心段）
 * 筛选状态入 query（TDD §6.5），占位卡标注「建设中」
 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { listContents, allSubjects, allTopics, topicContentCount, siteStats } from '@/composables/useContentRepo'
import { STAGE_LABELS } from '@/data/types'
import type { Stage } from '@/data/types'
import ContentCard from '@/components/content/ContentCard.vue'

const route = useRoute()
const router = useRouter()

// ---- 筛选状态 ⇄ URL query ----
const subjectId = ref<string>((route.query.subject as string) || '')
const stage = ref<Stage | ''>((route.query.stage as Stage) || '')
const query = ref<string>((route.query.q as string) || '')

watch([subjectId, stage, query], ([s, st, q]) => {
  router.replace({ query: { ...(s && { subject: s }), ...(st && { stage: st }), ...(q && { q }) } })
})

const results = computed(() =>
  listContents({
    subjectId: subjectId.value || undefined,
    stages: stage.value ? [stage.value] : undefined,
    query: query.value || undefined,
  }),
)
const stats = siteStats()

// M1：真实卡 + 建设中占位，保持设计稿的网格密度
const placeholders = [
  { title: '凸透镜成像', subject: '物理' },
  { title: '欧姆定律', subject: '物理' },
  { title: '化学方程式配平', subject: '化学' },
  { title: '剩余价值流转', subject: '马克思主义哲学' },
]

const stages = Object.keys(STAGE_LABELS) as Stage[]
</script>

<template>
  <main class="flex-1">
    <!-- 品牌横幅：127deg 深蓝渐变，badge + 52px 标题（「知识」用 #7FB8FF）+ 统计 -->
    <section class="bg-[linear-gradient(127deg,#081C3F_27%,#0F3170_50%,#1D5FC9_72%)]">
      <div class="page-container py-14 sm:py-20">
        <span class="mb-4 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs text-white/85">
          <span class="h-1.5 w-1.5 rounded-full bg-[#52C41A]" /> 可交互知识模型 · 免费开放
        </span>
        <h1 class="mb-3 text-4xl font-bold text-white sm:text-[52px] sm:leading-tight">
          看得见的<span class="text-[#7FB8FF]">知识</span>
        </h1>
        <p class="mb-8 max-w-xl text-base text-white/70">
          把抽象概念做成可操作的动态模型：先预测，再动手验证，最后澄清迷思。
        </p>
        <div class="flex gap-8 text-white">
          <div>
            <p class="font-mono text-3xl font-bold tabular-nums">{{ stats.published }}</p>
            <p class="mt-1 text-xs text-white/60">交互模型</p>
          </div>
          <div>
            <p class="font-mono text-3xl font-bold tabular-nums">{{ stats.stages }}</p>
            <p class="mt-1 text-xs text-white/60">覆盖学段</p>
          </div>
          <div>
            <p class="font-mono text-3xl font-bold tabular-nums">{{ Math.round(stats.publishedRate * 100) }}%</p>
            <p class="mt-1 text-xs text-white/60">教研审核通过</p>
          </div>
        </div>
      </div>
    </section>

    <div class="page-container py-8">
      <!-- 筛选区：白色圆角面板，3 行 chip + 搜索 -->
      <div class="card-base mb-6 space-y-3 p-5">
        <div class="flex flex-wrap items-center gap-2">
          <span class="w-14 shrink-0 text-sm text-neutral-400">学科</span>
          <button
            v-for="s in allSubjects"
            :key="s.id"
            type="button"
            class="min-h-9"
            :class="subjectId === s.id ? 'chip-active' : s.enabled ? 'chip-idle' : 'chip-disabled'"
            @click="s.enabled && (subjectId = subjectId === s.id ? '' : s.id)"
          >
            {{ s.name }}{{ s.enabled ? '' : ' · 建设中' }}
          </button>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <span class="w-14 shrink-0 text-sm text-neutral-400">学段</span>
          <button
            v-for="st in stages"
            :key="st"
            type="button"
            class="min-h-9"
            :class="stage === st ? 'chip-active' : 'chip-idle'"
            @click="stage = stage === st ? '' : st"
          >
            {{ STAGE_LABELS[st] }}
          </button>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <span class="w-14 shrink-0 text-sm text-neutral-400">专题</span>
          <button
            v-for="t in allTopics"
            :key="t.id"
            type="button"
            class="min-h-9"
            :class="stage ? 'chip-disabled' : 'chip-idle'"
            :title="`该专题已有 ${topicContentCount(t.id)} 个模型（开放需 ≥ ${t.minContents}）`"
          >
            {{ t.name }} · 建设中
          </button>
          <input
            v-model="query"
            type="search"
            placeholder="搜索：名称 / 别名 / 教材章节"
            class="ml-auto h-9 w-full rounded-full border border-neutral-200 bg-neutral-100 px-4 text-sm text-neutral-700 outline-none placeholder:text-neutral-400 focus:border-brand-500 focus:bg-white sm:w-70"
          />
        </div>
      </div>

      <!-- 卡片墙：3 列 24px 间距（设计稿） -->
      <div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <ContentCard v-for="c in results" :key="c.slug" :content="c" />
        <div
          v-for="p in placeholders"
          :key="p.title"
          class="flex h-69 flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 bg-neutral-50 text-neutral-400"
        >
          <span class="mb-2 text-2xl opacity-40">◈</span>
          <p class="text-sm">{{ p.title }}</p>
          <p class="mt-1 text-xs">{{ p.subject }} · 建设中</p>
        </div>
      </div>

      <!-- 尾注 -->
      <p class="mt-8 text-center text-xs text-neutral-400">
        共 {{ results.length }} 个可交互模型 · 新模型随教研审核逐步开放
      </p>
    </div>
  </main>
</template>
