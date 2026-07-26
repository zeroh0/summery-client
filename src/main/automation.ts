import { BrowserWindow, Notification } from 'electron'
import { getCommits } from './git'
import { buildSummaryPrompt } from './prompt'
import { generateSummary } from './claude'
import { loadNotionSettings, uploadSummaryToNotion } from './notion'
import { loadAppSettings, saveAppSettings } from './settings'
import { saveMarkdownFile } from './local-save'
import { IPC } from '../shared/ipc'
import type { RepoCommits } from '../shared/types'

let timer: NodeJS.Timeout | null = null

// 자동화는 보통 아침에 실행되므로, 당일 커밋이 아니라 전날 하루치를 요약 대상으로 삼는다.
function yesterday(): string {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

function defaultFileName(date: string): string {
  return `commit-summary-${date}.md`
}

function notifyRenderers(): void {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send(IPC.automationCompleted)
  }
}

export async function runAutomation(): Promise<void> {
  const settings = await loadAppSettings()
  const date = yesterday()
  let success = true
  let notionFailed = false
  let message: string

  try {
    if (settings.repos.length === 0) {
      throw new Error('자동 실행할 저장소가 설정되어 있지 않습니다.')
    }
    if (!settings.outputDir) {
      throw new Error('저장 폴더가 설정되어 있지 않습니다.')
    }

    const entries = await Promise.all(
      settings.repos.map(async (repo) => {
        const commits = await getCommits({
          repoPath: repo.path,
          range: { date, authorEmail: settings.authorEmail ?? undefined }
        })
        return { projectName: repo.name, commits }
      })
    )
    const repoPayload: RepoCommits[] = entries.filter((r) => r.commits.length > 0)
    const totalCommits = repoPayload.reduce((sum, r) => sum + r.commits.length, 0)

    if (totalCommits === 0) {
      message = `${date}에 커밋이 없어 요약을 생성하지 않았습니다.`
    } else {
      const prompt = buildSummaryPrompt({ date, repos: repoPayload, language: settings.language })
      const summary = await generateSummary(prompt)

      const fileName = defaultFileName(date)
      const filePath = await saveMarkdownFile(settings.outputDir, fileName, summary)

      // 로컬 저장은 이미 끝났으니, Notion 업로드가 (토큰 만료 등으로) 실패해도
      // 전체 실행을 실패로 덮어써서 로컬 저장 성공 사실을 가리지 않도록 별도로 처리한다.
      let notionNote = ''
      if (settings.automation.uploadToNotion) {
        const notionSettings = await loadNotionSettings()
        if (notionSettings?.token && notionSettings.databaseId) {
          try {
            await uploadSummaryToNotion({
              token: notionSettings.token,
              databaseId: notionSettings.databaseId,
              title: `${date} 요약`,
              date,
              markdown: summary,
              repoNames: repoPayload.map((r) => r.projectName)
            })
            notionNote = ' / Notion 업로드 완료'
          } catch (notionErr) {
            notionFailed = true
            notionNote = ` / Notion 업로드 실패: ${(notionErr as Error).message}`
          }
        } else {
          notionNote = ' / Notion 업로드 건너뜀 (설정 안 됨)'
        }
      }

      message = `커밋 ${totalCommits}개 요약을 저장했습니다: ${filePath}${notionNote}`
    }
  } catch (err) {
    success = false
    message = (err as Error).message
  }

  const latest = await loadAppSettings()
  latest.lastRun = { ranAt: new Date().toISOString(), success, message }
  await saveAppSettings(latest)

  new Notification({
    title: success
      ? notionFailed
        ? 'Summery 자동 요약 완료 (Notion 업로드는 실패)'
        : 'Summery 자동 요약 완료'
      : 'Summery 자동 요약 실패',
    body: message
  }).show()

  notifyRenderers()
}

function msUntil(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  const now = new Date()
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0, 0)
  if (next.getTime() <= now.getTime()) {
    next.setDate(next.getDate() + 1)
  }
  return next.getTime() - now.getTime()
}

export async function rescheduleAutomation(): Promise<void> {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }

  const settings = await loadAppSettings()
  if (!settings.automation.enabled) return

  timer = setTimeout(() => {
    void runAutomation().then(rescheduleAutomation)
  }, msUntil(settings.automation.time))
}
