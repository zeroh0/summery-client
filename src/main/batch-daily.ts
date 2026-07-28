import { access } from 'fs/promises'
import { join } from 'path'
import { BrowserWindow } from 'electron'
import { collectRepoCommits, distinctProjects } from './git'
import { buildSummaryPrompt } from './prompt'
import { generateSummary } from './claude'
import { loadAppSettings } from './settings'
import { loadNotionSettings, uploadSummaryToNotion } from './notion'
import { saveMarkdownFile } from './local-save'
import { enumerateDates } from './date-utils'
import { IPC } from '../shared/ipc'
import type { BatchDailyProgress, BatchDailyResult } from '../shared/types'

function dailyFileName(date: string): string {
  return `commit-summary-${date}.md`
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

function notifyProgress(progress: BatchDailyProgress): void {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send(IPC.batchDailyProgress, progress)
  }
}

// 지정한 기간의 날짜를 하루씩 훑으면서, 이미 파일이 있는 날짜는 건드리지 않고
// 커밋이 있는 날만 일일 요약을 새로 생성해 저장한다(기존 daily 자동화와 같은 방식).
// Notion이 연결되어 있으면 생성되는 요약마다 함께 업로드한다.
export async function generateDailySummariesForRange(
  startDate: string,
  endDate: string
): Promise<BatchDailyResult> {
  const settings = await loadAppSettings()
  if (!settings.outputDir) {
    throw new Error('저장 폴더가 설정되어 있지 않습니다.')
  }
  if (settings.repos.length === 0) {
    throw new Error('등록된 저장소가 없습니다.')
  }

  const dates = enumerateDates(startDate, endDate)
  const result: BatchDailyResult = {
    generated: [],
    skippedExisting: [],
    skippedNoCommits: [],
    errors: []
  }

  const notionSettings = await loadNotionSettings()
  const canUploadToNotion = Boolean(notionSettings?.token && notionSettings.databaseId)

  for (let i = 0; i < dates.length; i++) {
    const date = dates[i]
    const index = i + 1
    const total = dates.length
    const filePath = join(settings.outputDir, dailyFileName(date))

    try {
      if (await fileExists(filePath)) {
        result.skippedExisting.push(date)
        notifyProgress({ date, index, total, status: 'skipped-existing' })
        continue
      }

      const { repoPayload, usedRepos, totalCommits } = await collectRepoCommits(
        settings.repos,
        date
      )
      if (totalCommits === 0) {
        result.skippedNoCommits.push(date)
        notifyProgress({ date, index, total, status: 'skipped-empty' })
        continue
      }

      const prompt = buildSummaryPrompt({ date, repos: repoPayload, language: settings.language })
      const summary = await generateSummary(prompt)
      await saveMarkdownFile(settings.outputDir, dailyFileName(date), summary)

      let message: string | undefined
      if (canUploadToNotion && notionSettings) {
        try {
          await uploadSummaryToNotion({
            token: notionSettings.token,
            databaseId: notionSettings.databaseId,
            title: `${date} 요약`,
            date,
            markdown: summary,
            repoNames: repoPayload.map((r) => r.projectName),
            projects: distinctProjects(usedRepos),
            kind: 'daily'
          })
        } catch (notionErr) {
          message = `Notion 업로드 실패: ${(notionErr as Error).message}`
        }
      }

      result.generated.push(date)
      notifyProgress({ date, index, total, status: 'generated', message })
    } catch (err) {
      const message = (err as Error).message
      result.errors.push({ date, message })
      notifyProgress({ date, index, total, status: 'error', message })
    }
  }

  return result
}
