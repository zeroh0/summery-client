import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { IPC } from '../shared/ipc'
import type {
  AppSettings,
  BatchDailyProgress,
  BatchDailyResult,
  CommitInfo,
  CommitRange,
  GenerateDailyRangePayload,
  GenerateMonthlySummaryPayload,
  GenerateSummaryPayload,
  ListMonthlyFilesPayload,
  MonthlyFileScan,
  NotionSettings,
  NotionSettingsStatus,
  RepoSelection,
  SaveMarkdownPayload,
  SaveMarkdownResult,
  SlackSettings,
  SlackSettingsStatus,
  UploadToNotionPayload,
  UploadToNotionResult
} from '../shared/types'

// Custom APIs for renderer
const api = {
  selectRepo: (): Promise<RepoSelection[]> => ipcRenderer.invoke(IPC.selectRepo),
  selectOutputDir: (): Promise<string | null> => ipcRenderer.invoke(IPC.selectOutputDir),
  getCommits: (repoPath: string, range: CommitRange): Promise<CommitInfo[]> =>
    ipcRenderer.invoke(IPC.getCommits, repoPath, range),
  generateSummary: (payload: GenerateSummaryPayload): Promise<string> =>
    ipcRenderer.invoke(IPC.generateSummary, payload),
  saveMarkdown: (payload: SaveMarkdownPayload): Promise<SaveMarkdownResult> =>
    ipcRenderer.invoke(IPC.saveMarkdown, payload),
  notionGetSettings: (): Promise<NotionSettingsStatus> => ipcRenderer.invoke(IPC.notionGetSettings),
  notionSaveSettings: (payload: NotionSettings): Promise<void> =>
    ipcRenderer.invoke(IPC.notionSaveSettings, payload),
  notionUpload: (payload: UploadToNotionPayload): Promise<UploadToNotionResult> =>
    ipcRenderer.invoke(IPC.notionUpload, payload),
  settingsGet: (): Promise<AppSettings> => ipcRenderer.invoke(IPC.settingsGet),
  settingsSave: (settings: AppSettings): Promise<void> =>
    ipcRenderer.invoke(IPC.settingsSave, settings),
  automationRunNow: (): Promise<AppSettings> => ipcRenderer.invoke(IPC.automationRunNow),
  onAutomationCompleted: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on(IPC.automationCompleted, listener)
    return () => ipcRenderer.removeListener(IPC.automationCompleted, listener)
  },
  slackGetSettings: (): Promise<SlackSettingsStatus> => ipcRenderer.invoke(IPC.slackGetSettings),
  slackSaveSettings: (payload: SlackSettings): Promise<void> =>
    ipcRenderer.invoke(IPC.slackSaveSettings, payload),
  slackRunNow: (): Promise<AppSettings> => ipcRenderer.invoke(IPC.slackRunNow),
  onSlackCompleted: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on(IPC.slackCompleted, listener)
    return () => ipcRenderer.removeListener(IPC.slackCompleted, listener)
  },
  generateMonthlySummary: (payload: GenerateMonthlySummaryPayload): Promise<string> =>
    ipcRenderer.invoke(IPC.generateMonthlySummary, payload),
  listMonthlyFiles: (payload: ListMonthlyFilesPayload): Promise<MonthlyFileScan> =>
    ipcRenderer.invoke(IPC.listMonthlyFiles, payload),
  monthlyRunNow: (): Promise<AppSettings> => ipcRenderer.invoke(IPC.monthlyRunNow),
  onMonthlyCompleted: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on(IPC.monthlyCompleted, listener)
    return () => ipcRenderer.removeListener(IPC.monthlyCompleted, listener)
  },
  generateDailyRange: (payload: GenerateDailyRangePayload): Promise<BatchDailyResult> =>
    ipcRenderer.invoke(IPC.generateDailyRange, payload),
  onBatchDailyProgress: (callback: (progress: BatchDailyProgress) => void): (() => void) => {
    const listener = (_event: unknown, progress: BatchDailyProgress): void => callback(progress)
    ipcRenderer.on(IPC.batchDailyProgress, listener)
    return () => ipcRenderer.removeListener(IPC.batchDailyProgress, listener)
  }
}

export type Api = typeof api

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
