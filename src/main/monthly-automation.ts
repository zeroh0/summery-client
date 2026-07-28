import { BrowserWindow, Notification } from 'electron'
import { readDailySummariesForMonth } from './monthly'
import { buildMonthlySummaryPrompt } from './prompt'
import { generateSummary } from './claude'
import { loadAppSettings, saveAppSettings } from './settings'
import { saveMarkdownFile } from './local-save'
import { previousMonth, msUntilNextMonthStart } from './date-utils'
import { IPC } from '../shared/ipc'

let timer: NodeJS.Timeout | null = null

function defaultFileName(month: string): string {
  return `monthly-summary-${month}.md`
}

function notifyRenderers(): void {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send(IPC.monthlyCompleted)
  }
}

export async function runMonthlyAutomation(): Promise<void> {
  const settings = await loadAppSettings()
  const month = previousMonth()
  let success = true
  let message: string

  try {
    if (!settings.outputDir) {
      throw new Error('저장 폴더가 설정되어 있지 않습니다.')
    }

    const dailySummaries = await readDailySummariesForMonth(settings.outputDir, month)
    if (dailySummaries.length === 0) {
      message = `${month}에 저장된 일일 요약이 없어 월간 요약을 생성하지 않았습니다.`
    } else {
      const prompt = buildMonthlySummaryPrompt({
        month,
        dailySummaries,
        language: settings.language
      })
      const summary = await generateSummary(prompt)
      const fileName = defaultFileName(month)
      const filePath = await saveMarkdownFile(settings.outputDir, fileName, summary)
      message = `${dailySummaries.length}일치 요약을 모아 월간 요약을 저장했습니다: ${filePath}`
    }
  } catch (err) {
    success = false
    message = (err as Error).message
  }

  const latest = await loadAppSettings()
  latest.monthlyLastRun = { ranAt: new Date().toISOString(), success, message }
  await saveAppSettings(latest)

  new Notification({
    title: success ? 'Summery 월간 요약 완료' : 'Summery 월간 요약 실패',
    body: message
  }).show()

  notifyRenderers()
}

export async function rescheduleMonthlyAutomation(): Promise<void> {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }

  const settings = await loadAppSettings()
  if (!settings.monthlyAutomation.enabled) return

  timer = setTimeout(() => {
    void runMonthlyAutomation().then(rescheduleMonthlyAutomation)
  }, msUntilNextMonthStart(settings.monthlyAutomation.time))
}
