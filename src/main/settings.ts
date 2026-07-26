import { app } from 'electron'
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import type { AppSettings } from '../shared/types'

const DEFAULT_SETTINGS: AppSettings = {
  repos: [],
  outputDir: null,
  language: 'ko',
  authorEmail: null,
  automation: { enabled: false, time: '09:00', uploadToNotion: false },
  lastRun: null,
  slackAutomation: { enabled: false, time: '09:00' },
  slackLastRun: null
}

function settingsPath(): string {
  return join(app.getPath('userData'), 'app-settings.json')
}

export async function loadAppSettings(): Promise<AppSettings> {
  try {
    const raw = await readFile(settingsPath(), 'utf-8')
    const stored = JSON.parse(raw) as Partial<AppSettings>
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      automation: { ...DEFAULT_SETTINGS.automation, ...stored.automation },
      slackAutomation: { ...DEFAULT_SETTINGS.slackAutomation, ...stored.slackAutomation }
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  await writeFile(settingsPath(), JSON.stringify(settings), 'utf-8')
}
