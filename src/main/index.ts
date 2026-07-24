import { app, shell, BrowserWindow, ipcMain, dialog } from 'electron'
import { join } from 'path'
import { writeFile, mkdir } from 'fs/promises'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { getCommits, getRepoName, isGitRepo } from './git'
import { generateSummary } from './claude'
import { buildSummaryPrompt } from './prompt'
import { loadNotionSettings, saveNotionSettings, uploadSummaryToNotion } from './notion'
import { IPC } from '../shared/ipc'
import type {
  CommitRange,
  GenerateSummaryPayload,
  NotionSettings,
  NotionSettingsStatus,
  RepoSelection,
  SaveMarkdownPayload,
  SaveMarkdownResult,
  UploadToNotionPayload,
  UploadToNotionResult
} from '../shared/types'

function registerIpcHandlers(): void {
  ipcMain.handle(IPC.selectRepo, async (): Promise<RepoSelection | null> => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return null

    const repoPath = result.filePaths[0]
    if (!(await isGitRepo(repoPath))) {
      throw new Error('선택한 폴더는 git 저장소가 아닙니다.')
    }
    const name = await getRepoName(repoPath)
    return { path: repoPath, name }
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
      await mkdir(outputDir, { recursive: true })
      const filePath = join(outputDir, fileName)
      await writeFile(filePath, content, 'utf-8')
      return { filePath }
    }
  )

  ipcMain.handle(IPC.notionGetSettings, async (): Promise<NotionSettingsStatus> => {
    const settings = await loadNotionSettings()
    return { configured: Boolean(settings?.token), parentPageId: settings?.parentPageId ?? '' }
  })

  ipcMain.handle(IPC.notionSaveSettings, async (_event, payload: NotionSettings) => {
    // 토큰은 보안상 렌더러로 다시 내려주지 않으므로, 빈 값으로 오면 기존 토큰을 유지한다.
    const existing = await loadNotionSettings()
    const token = payload.token || existing?.token
    if (!token) {
      throw new Error('Integration Token을 입력해주세요.')
    }
    await saveNotionSettings({ token, parentPageId: payload.parentPageId })
  })

  ipcMain.handle(
    IPC.notionUpload,
    async (_event, payload: UploadToNotionPayload): Promise<UploadToNotionResult> => {
      const settings = await loadNotionSettings()
      if (!settings?.token || !settings.parentPageId) {
        throw new Error(
          'Notion 설정이 필요합니다. Integration Token과 부모 페이지를 먼저 입력해주세요.'
        )
      }
      return uploadSummaryToNotion({
        token: settings.token,
        parentPageId: settings.parentPageId,
        ...payload
      })
    }
  )
}

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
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

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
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
