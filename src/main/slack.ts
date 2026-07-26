import { app, safeStorage } from 'electron'
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import type { SlackSettings } from '../shared/types'

interface StoredSettings {
  encrypted: boolean
  webhookUrl: string
}

function settingsPath(): string {
  return join(app.getPath('userData'), 'slack-settings.json')
}

export async function loadSlackSettings(): Promise<SlackSettings | null> {
  try {
    const raw = await readFile(settingsPath(), 'utf-8')
    const stored = JSON.parse(raw) as StoredSettings
    const webhookUrl = stored.encrypted
      ? safeStorage.decryptString(Buffer.from(stored.webhookUrl, 'base64'))
      : stored.webhookUrl
    return { webhookUrl }
  } catch {
    return null
  }
}

export async function saveSlackSettings({ webhookUrl }: SlackSettings): Promise<void> {
  const canEncrypt = safeStorage.isEncryptionAvailable()
  const stored: StoredSettings = {
    encrypted: canEncrypt,
    webhookUrl: canEncrypt ? safeStorage.encryptString(webhookUrl).toString('base64') : webhookUrl
  }
  await writeFile(settingsPath(), JSON.stringify(stored), 'utf-8')
}

export async function sendSlackMessage(webhookUrl: string, text: string): Promise<void> {
  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text })
  })
  if (!response.ok) {
    const body = await response.text().catch(() => '')
    throw new Error(
      `Slack 전송에 실패했습니다 (${response.status}): ${body || response.statusText}`
    )
  }
}
