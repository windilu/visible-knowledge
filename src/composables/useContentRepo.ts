/**
 * 内容仓库（TDD §3：Git 版本化 JSON 即数据源，字段与未来 API 同名）
 * M1 以静态导入实现；迁移后端时仅替换本文件的取数实现（DR-06）
 */
import type { Stage, Subject, Topic, VCContent } from '@/data/types'
import subjectsJson from '@/data/subjects.json'
import topicsJson from '@/data/topics.json'
import magneticFieldLines from '@/data/contents/magnetic-field-lines.json'
import buoyancy from '@/data/contents/buoyancy.json'

export const allSubjects = subjectsJson as Subject[]
export const allTopics = topicsJson as Topic[]

const allContents: VCContent[] = [
  magneticFieldLines,
  buoyancy,
] as unknown as VCContent[]

export interface ContentFilter {
  subjectId?: string
  stages?: Stage[]
  topicId?: string
  query?: string
}

/** 已发布内容；未发布仅构建校验管线可见 */
export function listContents(filter: ContentFilter = {}): VCContent[] {
  const q = filter.query?.trim().toLowerCase()
  return allContents.filter((c) => {
    if (c.status !== 'published') return false
    if (filter.subjectId && c.subjectId !== filter.subjectId) return false
    if (filter.topicId && !c.topicIds.includes(filter.topicId)) return false
    if (filter.stages?.length && !filter.stages.some((s) => c.stages.includes(s))) return false
    if (q) {
      const haystack = [c.title, c.subtitle, c.textbookChapter, ...c.aliases, ...c.conceptTags]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(q)) return false
    }
    return true
  })
}

export function getContent(slug: string): VCContent | undefined {
  return allContents.find((c) => c.slug === slug)
}

export function getSubject(id: string): Subject | undefined {
  return allSubjects.find((s) => s.id === id)
}

export function getTopic(id: string): Topic | undefined {
  return allTopics.find((t) => t.id === id)
}

/** 专题开放约束（PRD 软约束）：内容数 < minContents 时筛选可点但标注「建设中」 */
export function topicContentCount(topicId: string): number {
  return allContents.filter((c) => c.status === 'published' && c.topicIds.includes(topicId)).length
}

/** 首页统计：条目数 / 覆盖学段 / 已发布占比 */
export function siteStats() {
  const total = allContents.length
  const published = allContents.filter((c) => c.status === 'published').length
  const stages = new Set(allContents.flatMap((c) => c.stages))
  return { total, published, stages: stages.size, publishedRate: total ? published / total : 0 }
}
