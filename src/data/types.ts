/**
 * 数据类型定义（TDD 三、数据设计 DC-01/02/03）
 * 字段名即未来 API 的字段名，迁移后端时零语义损耗（DR-06）
 */

// ---------- DC-01 学科 ----------
export interface Subject {
  id: string            // kebab-case，如 "physics"
  name: string          // 课标通用名
  color: string         // #RRGGBB，全站唯一（ERR-009）
  icon?: string         // 内联 SVG id
  intro?: string        // ≤30 字分区副题
  order: number
  enabled: boolean
}

// ---------- DC-03 专题 ----------
export interface Topic {
  id: string            // 如 "magnetism"
  name: string          // 如 "磁场专题"
  minContents: number   // 开放筛选软约束 = 3
}

// ---------- 学段（V0.5 标准枚举，开放集合） ----------
export const STAGE_LABELS: Record<Stage, string> = {
  primary: '小学',
  junior: '初中',
  senior: '高中',
  college: '大学',
  vocational: '职业教育',
  general: '通识科普',
}
export type Stage = 'primary' | 'junior' | 'senior' | 'college' | 'vocational' | 'general'

// ---------- DC-02.1 模型配置（驱动 ModelShell） ----------
export type ParamControl =
  | { id: string; type: 'slider'; label: string; min: number; max: number; step: number; default: number; unit?: string }
  | { id: string; type: 'toggle'; label: string; default: boolean }
  | { id: string; type: 'action'; label: string }
  | { id: string; type: 'cycle'; label: string; options: string[]; labels?: string[]; default?: string }

export interface ReadoutConfig {
  id: string
  label: string
  unit?: string
  decimals: number
}

export interface ModelConfig {
  scene: string                       // Scene 注册名，须有对应实现（ERR-011）
  params: ParamControl[]
  readouts: ReadoutConfig[]
  canvas: { aspectRatio: string; minHeight: number }
}

// ---------- DC-02.2 预测卡 / 自测（M1 交付预测卡） ----------
export interface PredictionCard {
  question: string                    // 题干 ≤2 行
  options: string[]                   // 恰 2 项（ERR-004）
  correctIndex: 0 | 1
  revealText: string                  // 验证后一句正解
  verifyAction?: { type: 'scene'; command: string }  // 验证时发给 Scene 的演示指令
}

export interface MythItem {
  wrong: string                       // 误区表述（学生口吻）
  correct: string                     // 科学正解（迷思揭示文案单一来源，TDD LD-05）
}

// ---------- DC-02 可视化内容 ----------
export type ContentStatus = 'draft' | 'review' | 'published' | 'offline'

export interface VCContent {
  slug: string                        // ^[a-z0-9-]+$，发布后禁改
  subjectId: string
  title: string
  subtitle: string                    // ≤20 字场景化副题
  aliases: string[]                   // ≥1 搜索词
  stages: Stage[]                     // 筛选维度 F1，多值
  textbookChapter: string             // 仅进搜索
  topicIds: string[]
  conceptTags: string[]               // ≥1
  difficulty?: 'basic' | 'advanced'
  intro: { definition: string; whyHard: string }        // ①概念引入
  model: ModelConfig                                    // ②交互模型
  tasks: { observe: string; operate: string; challenge: string } // ③引导任务
  prediction: PredictionCard                            // ③预测卡
  myths: MythItem[]                                     // ④迷思辨析 3~5 条
  teacherNotes: {                                       // ⑥教师角（M1 简版）
    suggestion: string
    deepeningPoints?: { stage: Stage; point: string }[]
  }
  thumbnail: string
  status: ContentStatus
  reviewedBy: string[]
  updatedAt: string
}
