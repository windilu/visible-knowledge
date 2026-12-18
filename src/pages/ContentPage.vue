<script setup lang="ts">
/**
 * 内容页 —— 六段式模板（TDD §5：①概念引入 ②交互模型 ③引导任务+预测卡
 * ④迷思辨析 ⑤教师角 ⑥单元导航），URL /:subjectDir/:slug/ 永不变化（ERR-002）
 */
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { STAGE_LABELS } from '@/data/types'
import type { Stage } from '@/data/types'
import { getContent, getSubject, getTopic, listContents } from '@/composables/useContentRepo'
import ModelShell from '@/components/model/ModelShell.vue'
import PredictionCard from '@/components/content/PredictionCard.vue'
import MythList from '@/components/content/MythList.vue'

const route = useRoute()
const content = computed(() => getContent(String(route.params.slug)))
const subject = computed(() => (content.value ? getSubject(content.value.subjectId) : undefined))
const topic = computed(() => (content.value ? getTopic(content.value.topicIds[0]!) : undefined))
const stageLabels = computed(() =>
  content.value ? content.value.stages.map((s: Stage) => STAGE_LABELS[s]) : [],
)

// ③引导任务三标签（设计稿 tab：观察 / 探究 / 挑战）
const taskTabs = [
  { key: 'observe', label: '观察' },
  { key: 'operate', label: '探究' },
  { key: 'challenge', label: '挑战' },
] as const
const activeTask = ref<(typeof taskTabs)[number]['key']>('observe')

// ⑥ 同专题其余单元
const siblings = computed(() => {
  if (!content.value) return []
  return listContents({ topicId: content.value.topicIds[0] }).filter((c) => c.slug !== content.value!.slug)
})
</script>

<template>
  <!-- slug 不存在：页内 404 兜底 -->
  <main v-if="!content" class="page-container flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
    <p class="mb-2 text-5xl font-bold text-brand-600">404</p>
    <p class="mb-6 text-neutral-500">该可视化内容不存在或尚未发布。</p>
    <RouterLink to="/" class="btn-primary">返回首页</RouterLink>
  </main>

  <main v-else class="page-container flex-1 py-6 sm:py-8">
    <!-- 面包屑 / 专题横条（设计稿「专题横条」） -->
    <nav class="mb-6 flex flex-wrap items-center gap-2 text-sm text-neutral-500">
      <RouterLink to="/" class="hover:text-brand-700">首页</RouterLink>
      <span class="text-neutral-300">/</span>
      <span v-if="topic" class="rounded-full bg-brand-50 px-2.5 py-0.5 font-medium text-brand-700">
        {{ topic.name }}
      </span>
      <span class="ml-auto hidden text-xs text-neutral-400 sm:inline">{{ content.textbookChapter }}</span>
    </nav>

    <!-- 页头 -->
    <header class="mb-8">
      <div class="mb-3 flex flex-wrap items-center gap-2">
        <span
          class="rounded-full px-2.5 py-0.5 text-xs font-medium text-white"
          :style="{ background: subject?.color ?? '#1D5FC9' }"
        >
          {{ subject?.name }}
        </span>
        <span
          v-for="label in stageLabels"
          :key="label"
          class="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs text-neutral-500"
        >
          {{ label }}
        </span>
        <span class="inline-flex items-center gap-1.5 rounded-full bg-[#F6FFED] px-2.5 py-0.5 text-xs text-[#389E0D]">
          <span class="h-1.5 w-1.5 rounded-full bg-[#52C41A]" /> 可交互模型
        </span>
      </div>
      <h1 class="mb-1 text-3xl font-bold text-neutral-800">{{ content.title }}</h1>
      <p class="text-subtitle">{{ content.subtitle }}</p>
    </header>

    <div class="space-y-10">
      <!-- ① 概念引入 -->
      <section>
        <div class="section-head">
          <span class="section-bar" />
          <h2 class="text-xl font-semibold text-neutral-800">① 概念引入</h2>
        </div>
        <div class="grid gap-4 md:grid-cols-2">
          <div class="card-base p-5">
            <p class="mb-2 text-xs font-semibold tracking-wide text-brand-700">它是什么</p>
            <p class="text-body">{{ content.intro.definition }}</p>
          </div>
          <div class="card-base p-5">
            <p class="mb-2 text-xs font-semibold tracking-wide text-warning-strong">为什么难</p>
            <p class="text-body">{{ content.intro.whyHard }}</p>
          </div>
        </div>
      </section>

      <!-- ② 交互模型 -->
      <section>
        <div class="section-head">
          <span class="section-bar" />
          <h2 class="text-xl font-semibold text-neutral-800">② 交互模型</h2>
        </div>
        <ModelShell :model="content.model" />
      </section>

      <!-- ③ 引导任务 + 预测卡 -->
      <section>
        <div class="section-head">
          <span class="section-bar" />
          <h2 class="text-xl font-semibold text-neutral-800">③ 引导任务</h2>
        </div>
        <div class="card-base mb-4 overflow-hidden">
          <div class="flex border-b border-neutral-200">
            <button
              v-for="tab in taskTabs"
              :key="tab.key"
              type="button"
              class="min-h-11 flex-1 px-4 text-sm font-medium transition-colors"
              :class="activeTask === tab.key ? 'border-b-2 border-brand-600 text-brand-700' : 'text-neutral-500 hover:text-neutral-700'"
              @click="activeTask = tab.key"
            >
              {{ tab.label }}
            </button>
          </div>
          <p class="text-body p-5">{{ content.tasks[activeTask] }}</p>
        </div>
        <PredictionCard :prediction="content.prediction" />
      </section>

      <!-- ④ 迷思辨析 -->
      <section>
        <div class="section-head">
          <span class="section-bar" />
          <h2 class="text-xl font-semibold text-neutral-800">④ 迷思辨析</h2>
        </div>
        <MythList :myths="content.myths" />
      </section>

      <!-- ⑤ 教师角（M1 简版） -->
      <section>
        <div class="section-head">
          <span class="section-bar" />
          <h2 class="text-xl font-semibold text-neutral-800">⑤ 教师角</h2>
        </div>
        <div class="card-base p-5">
          <p class="text-body">{{ content.teacherNotes.suggestion }}</p>
          <ul v-if="content.teacherNotes.deepeningPoints?.length" class="mt-3 space-y-1.5">
            <li
              v-for="(d, i) in content.teacherNotes.deepeningPoints"
              :key="i"
              class="flex items-start gap-2 text-sm text-neutral-600"
            >
              <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" />
              <span><b class="text-neutral-700">{{ STAGE_LABELS[d.stage] }}</b> · {{ d.point }}</span>
            </li>
          </ul>
        </div>
      </section>

      <!-- ⑥ 单元导航：同专题其余单元 -->
      <section v-if="siblings.length">
        <div class="section-head">
          <span class="section-bar" />
          <h2 class="text-xl font-semibold text-neutral-800">⑥ 相关单元</h2>
        </div>
        <div class="flex flex-wrap gap-2">
          <RouterLink
            v-for="s in siblings"
            :key="s.slug"
            :to="`/${s.subjectId}/${s.slug}/`"
            class="chip-idle"
          >
            {{ s.title }} →
          </RouterLink>
        </div>
      </section>
    </div>
  </main>
</template>
