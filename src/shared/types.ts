export interface CommitInfo {
  hash: string
  author: string
  date: string
  message: string
}

export type CommitRange =
  | { type: 'all' }
  | { type: 'recent'; count: number }
  | { type: 'dateRange'; since?: string; until?: string }

export interface RepoSelection {
  path: string
  name: string
}

export interface GenerateSummaryPayload {
  projectName: string
  commits: CommitInfo[]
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
