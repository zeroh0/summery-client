export interface CommitInfo {
  hash: string
  author: string
  date: string
  message: string
  diff: string
}

export interface CommitRange {
  date: string
  // 비어있으면 저장소에 설정된 git user.email을 기준으로 필터링한다.
  authorEmail?: string
}

export interface RepoSelection {
  path: string
  name: string
  // 저장소마다 조회하고 싶은 작성자가 다를 수 있어 저장소별로 필터를 둔다.
  // 비어있으면 해당 저장소에 설정된 git user.email을 기준으로 필터링한다.
  authorEmail?: string | null
  // 여러 저장소를 하나의 프로젝트로 묶어 Notion의 프로젝트명 속성에 채우기 위한 태그.
  project?: string | null
}

export interface RepoCommits {
  projectName: string
  commits: CommitInfo[]
}

export interface GenerateSummaryPayload {
  date: string
  repos: RepoCommits[]
  language: 'ko' | 'en'
}

export interface SaveMarkdownPayload {
  outputDir: string
  fileName: string
  content: string
}

export interface SaveMarkdownResult {
  filePath: string
}

export interface NotionSettings {
  token: string
  databaseId: string
}

export interface NotionSettingsStatus {
  configured: boolean
  databaseId: string
}

export interface UploadToNotionPayload {
  title: string
  date: string
  markdown: string
  repoNames?: string[]
  projects?: string[]
  kind?: 'daily' | 'monthly'
}

export interface UploadToNotionResult {
  url: string
}

export interface AutomationSettings {
  enabled: boolean
  time: string
  uploadToNotion: boolean
}

export interface AutomationLastRun {
  ranAt: string
  success: boolean
  message: string
}

export interface SlackSettings {
  webhookUrl: string
}

export interface SlackSettingsStatus {
  configured: boolean
}

export interface SlackAutomationSettings {
  enabled: boolean
  time: string
}

export interface GenerateMonthlySummaryPayload {
  // "YYYY-MM" 형식
  month: string
  language: 'ko' | 'en'
}

export interface ListMonthlyFilesPayload {
  // "YYYY-MM" 형식
  month: string
}

export interface MonthlyFileScan {
  // 정리 대상으로 포함되는 날짜 (YYYY-MM-DD)
  included: string[]
  // 같은 달 파일로 보이지만 이름이 정확히 일치하지 않아 제외되는 파일명(확장자 제외)
  excluded: string[]
}

export interface MonthlyAutomationSettings {
  enabled: boolean
  // 매월 1일에 이 시간으로 지난달 정리를 생성한다.
  time: string
}

export interface GenerateDailyRangePayload {
  startDate: string
  endDate: string
}

export interface BatchDailyProgress {
  date: string
  index: number
  total: number
  status: 'generated' | 'skipped-existing' | 'skipped-empty' | 'error'
  message?: string
}

export interface BatchDailyResult {
  generated: string[]
  skippedExisting: string[]
  skippedNoCommits: string[]
  errors: { date: string; message: string }[]
}

export interface AppSettings {
  repos: RepoSelection[]
  outputDir: string | null
  language: 'ko' | 'en'
  automation: AutomationSettings
  lastRun: AutomationLastRun | null
  // 기존 자동화(요약 생성/저장/Notion 업로드)와는 독립적인 시간에 실행된다.
  slackAutomation: SlackAutomationSettings
  slackLastRun: AutomationLastRun | null
  // 일일 자동화와는 별개로, 매월 1일에 지난달치 요약 파일들을 모아 월간 요약을 생성한다.
  monthlyAutomation: MonthlyAutomationSettings
  monthlyLastRun: AutomationLastRun | null
}
