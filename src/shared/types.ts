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

export interface AppSettings {
  repos: RepoSelection[]
  outputDir: string | null
  language: 'ko' | 'en'
  // 비어있으면 저장소별 git user.email을 기준으로 커밋을 필터링한다.
  authorEmail: string | null
  automation: AutomationSettings
  lastRun: AutomationLastRun | null
}
