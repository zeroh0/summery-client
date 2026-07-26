import { BrowserWindow, Notification } from 'electron'
import { getCommits } from './git'
import { buildSlackSummaryPrompt } from './prompt'
import { generateSummary } from './claude'
import { loadSlackSettings, sendSlackMessage } from './slack'
import { loadAppSettings, saveAppSettings } from './settings'
import { yesterday, msUntil } from './date-utils'
import { IPC } from '../shared/ipc'
import type { RepoCommits } from '../shared/types'

let timer: NodeJS.Timeout | null = null

function notifyRenderers(): void {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send(IPC.slackCompleted)
  }
}

export async function runSlackAutomation(): Promise<void> {
  const settings = await loadAppSettings()
  const date = yesterday()
  let success = true
  let message: string

  try {
    const slackSettings = await loadSlackSettings()
    if (!slackSettings?.webhookUrl) {
      throw new Error('Slack Webhook URL이 설정되어 있지 않습니다.')
    }
    if (settings.repos.length === 0) {
      throw new Error('대상 저장소가 설정되어 있지 않습니다.')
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
      message = `${date}에 커밋이 없어 Slack 알림을 보내지 않았습니다.`
    } else {
      const prompt = buildSlackSummaryPrompt({
        date,
        repos: repoPayload,
        language: settings.language
      })
      const slackText = await generateSummary(prompt)
      await sendSlackMessage(slackSettings.webhookUrl, slackText)
      message = `커밋 ${totalCommits}개 요약을 Slack으로 보냈습니다.`
    }
  } catch (err) {
    success = false
    message = (err as Error).message
  }

  const latest = await loadAppSettings()
  latest.slackLastRun = { ranAt: new Date().toISOString(), success, message }
  await saveAppSettings(latest)

  new Notification({
    title: success ? 'Summery Slack 알림 완료' : 'Summery Slack 알림 실패',
    body: message
  }).show()

  notifyRenderers()
}

export async function rescheduleSlackAutomation(): Promise<void> {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }

  const settings = await loadAppSettings()
  if (!settings.slackAutomation.enabled) return

  timer = setTimeout(() => {
    void runSlackAutomation().then(rescheduleSlackAutomation)
  }, msUntil(settings.slackAutomation.time))
}
