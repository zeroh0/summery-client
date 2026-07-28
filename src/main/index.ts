import { app, shell, BrowserWindow, ipcMain, dialog, Tray, Menu, nativeImage } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { getCommits, getRepoName, isGitRepo } from './git'
import { generateSummary } from './claude'
import { buildSummaryPrompt, buildMonthlySummaryPrompt } from './prompt'
import { loadNotionSettings, saveNotionSettings, uploadSummaryToNotion } from './notion'
import { loadAppSettings, saveAppSettings } from './settings'
import { runAutomation, rescheduleAutomation } from './automation'
import { loadSlackSettings, saveSlackSettings } from './slack'
import { runSlackAutomation, rescheduleSlackAutomation } from './slack-automation'
import { runMonthlyAutomation, rescheduleMonthlyAutomation } from './monthly-automation'
import { readDailySummariesForMonth, scanMonthlyDailyFiles } from './monthly'
import { generateDailySummariesForRange } from './batch-daily'
import { saveMarkdownFile } from './local-save'
import { IPC } from '../shared/ipc'
import type {
  AppSettings,
  BatchDailyResult,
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

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let isQuitting = false

function registerIpcHandlers(): void {
  ipcMain.handle(IPC.selectRepo, async (): Promise<RepoSelection[]> => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory', 'multiSelections']
    })
    if (result.canceled || result.filePaths.length === 0) return []

    // 여러 폴더를 한 번에 고를 수 있게 허용하되, git 저장소가 아닌 폴더는
    // 전체를 막지 않고 조용히 건너뛴다.
    const selections = await Promise.all(
      result.filePaths.map(async (repoPath) => {
        if (!(await isGitRepo(repoPath))) return null
        const name = await getRepoName(repoPath)
        return { path: repoPath, name }
      })
    )
    const repos = selections.filter((r): r is RepoSelection => r !== null)
    if (repos.length === 0) {
      throw new Error('선택한 폴더 중 git 저장소가 없습니다.')
    }
    return repos
  })

  ipcMain.handle(IPC.selectOutputDir, async (): Promise<string | null> => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  ipcMain.handle(IPC.getCommits, async (_event, repoPath: string, range: CommitRange) => {
    return getCommits({ repoPath, range })
  })

  ipcMain.handle(IPC.generateSummary, async (_event, payload: GenerateSummaryPayload) => {
    const prompt = buildSummaryPrompt(payload)
    return generateSummary(prompt)
  })

  ipcMain.handle(
    IPC.saveMarkdown,
    async (_event, payload: SaveMarkdownPayload): Promise<SaveMarkdownResult> => {
      const { outputDir, fileName, content } = payload
      const filePath = await saveMarkdownFile(outputDir, fileName, content)
      return { filePath }
    }
  )

  ipcMain.handle(IPC.notionGetSettings, async (): Promise<NotionSettingsStatus> => {
    const settings = await loadNotionSettings()
    return { configured: Boolean(settings?.token), databaseId: settings?.databaseId ?? '' }
  })

  ipcMain.handle(IPC.notionSaveSettings, async (_event, payload: NotionSettings) => {
    // 토큰은 보안상 렌더러로 다시 내려주지 않으므로, 빈 값으로 오면 기존 토큰을 유지한다.
    const existing = await loadNotionSettings()
    const token = payload.token || existing?.token
    if (!token) {
      throw new Error('Integration Token을 입력해주세요.')
    }
    await saveNotionSettings({ token, databaseId: payload.databaseId })
  })

  ipcMain.handle(
    IPC.notionUpload,
    async (_event, payload: UploadToNotionPayload): Promise<UploadToNotionResult> => {
      const settings = await loadNotionSettings()
      if (!settings?.token || !settings.databaseId) {
        throw new Error(
          'Notion 설정이 필요합니다. Integration Token과 데이터베이스를 먼저 입력해주세요.'
        )
      }
      return uploadSummaryToNotion({
        token: settings.token,
        databaseId: settings.databaseId,
        ...payload
      })
    }
  )

  ipcMain.handle(IPC.settingsGet, async (): Promise<AppSettings> => {
    return loadAppSettings()
  })

  ipcMain.handle(IPC.settingsSave, async (_event, settings: AppSettings) => {
    await saveAppSettings(settings)
    app.setLoginItemSettings({
      openAtLogin:
        settings.automation.enabled ||
        settings.slackAutomation.enabled ||
        settings.monthlyAutomation.enabled
    })
    await rescheduleAutomation()
    await rescheduleSlackAutomation()
    await rescheduleMonthlyAutomation()
  })

  ipcMain.handle(IPC.automationRunNow, async (): Promise<AppSettings> => {
    await runAutomation()
    return loadAppSettings()
  })

  ipcMain.handle(IPC.slackGetSettings, async (): Promise<SlackSettingsStatus> => {
    const settings = await loadSlackSettings()
    return { configured: Boolean(settings?.webhookUrl) }
  })

  ipcMain.handle(IPC.slackSaveSettings, async (_event, payload: SlackSettings) => {
    // Webhook URL도 보안상 렌더러로 다시 내려주지 않으므로, 빈 값이면 기존 값을 유지한다.
    const existing = await loadSlackSettings()
    const webhookUrl = payload.webhookUrl || existing?.webhookUrl
    if (!webhookUrl) {
      throw new Error('Slack Webhook URL을 입력해주세요.')
    }
    await saveSlackSettings({ webhookUrl })
  })

  ipcMain.handle(IPC.slackRunNow, async (): Promise<AppSettings> => {
    await runSlackAutomation()
    return loadAppSettings()
  })

  ipcMain.handle(
    IPC.generateMonthlySummary,
    async (_event, payload: GenerateMonthlySummaryPayload): Promise<string> => {
      const settings = await loadAppSettings()
      if (!settings.outputDir) {
        throw new Error('저장 폴더가 설정되어 있지 않습니다. "자동화" 섹션에서 먼저 지정해주세요.')
      }
      const dailySummaries = await readDailySummariesForMonth(settings.outputDir, payload.month)
      if (dailySummaries.length === 0) {
        throw new Error(`${payload.month}에 저장된 일일 요약이 없습니다.`)
      }
      const prompt = buildMonthlySummaryPrompt({
        month: payload.month,
        dailySummaries,
        language: payload.language
      })
      return generateSummary(prompt)
    }
  )

  ipcMain.handle(IPC.monthlyRunNow, async (): Promise<AppSettings> => {
    await runMonthlyAutomation()
    return loadAppSettings()
  })

  ipcMain.handle(
    IPC.listMonthlyFiles,
    async (_event, payload: ListMonthlyFilesPayload): Promise<MonthlyFileScan> => {
      const settings = await loadAppSettings()
      if (!settings.outputDir) return { included: [], excluded: [] }
      return scanMonthlyDailyFiles(settings.outputDir, payload.month)
    }
  )

  ipcMain.handle(
    IPC.generateDailyRange,
    async (_event, payload: GenerateDailyRangePayload): Promise<BatchDailyResult> => {
      return generateDailySummariesForRange(payload.startDate, payload.endDate)
    }
  )
}

function createTray(): void {
  const trayIcon = nativeImage.createFromPath(icon).resize({ width: 18, height: 18 })
  tray = new Tray(trayIcon)
  tray.setToolTip('Summery')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: '열기',
        click: () => {
          if (mainWindow) {
            mainWindow.show()
          } else {
            createWindow()
          }
        }
      },
      {
        label: '지금 자동 요약 실행',
        click: () => void runAutomation()
      },
      {
        label: '지금 Slack 알림 보내기',
        click: () => void runSlackAutomation()
      },
      {
        label: '지금 월간 요약 실행',
        click: () => void runMonthlyAutomation()
      },
      { type: 'separator' },
      {
        label: '종료',
        click: () => {
          isQuitting = true
          app.quit()
        }
      }
    ])
  )
  tray.on('click', () => {
    if (mainWindow) mainWindow.show()
  })
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 700,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
  })

  // 창을 닫아도 자동 스케줄이 계속 돌 수 있도록 실제로 종료하지 않고 숨긴다.
  // 트레이의 "종료" 또는 Cmd+Q(before-quit)로만 완전히 종료된다.
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault()
      mainWindow?.hide()
    }
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  registerIpcHandlers()

  createWindow()
  createTray()
  void rescheduleAutomation()
  void rescheduleSlackAutomation()
  void rescheduleMonthlyAutomation()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
    else mainWindow?.show()
  })
})

app.on('before-quit', () => {
  isQuitting = true
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
