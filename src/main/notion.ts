import { app, safeStorage } from 'electron'
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import { Client } from '@notionhq/client'
import type { BlockObjectRequest } from '@notionhq/client'
import { markdownToBlocks } from '@tryfabric/martian'

export interface NotionSettings {
  token: string
  parentPageId: string
}

interface StoredSettings {
  parentPageId: string
  encrypted: boolean
  token: string
}

function settingsPath(): string {
  return join(app.getPath('userData'), 'notion-settings.json')
}

export async function loadNotionSettings(): Promise<NotionSettings | null> {
  try {
    const raw = await readFile(settingsPath(), 'utf-8')
    const stored = JSON.parse(raw) as StoredSettings
    const token = stored.encrypted
      ? safeStorage.decryptString(Buffer.from(stored.token, 'base64'))
      : stored.token
    return { token, parentPageId: stored.parentPageId }
  } catch {
    return null
  }
}

export async function saveNotionSettings({ token, parentPageId }: NotionSettings): Promise<void> {
  const canEncrypt = safeStorage.isEncryptionAvailable()
  const stored: StoredSettings = {
    parentPageId,
    encrypted: canEncrypt,
    token: canEncrypt ? safeStorage.encryptString(token).toString('base64') : token
  }
  await writeFile(settingsPath(), JSON.stringify(stored), 'utf-8')
}

// 부모 페이지 ID는 32자리 하이픈 없는 ID든, Notion 페이지 URL이든 그대로 붙여넣을 수 있게
// 문자열에서 32자리 hex를 찾아 표준 UUID 형식(8-4-4-4-12)으로 정규화한다.
function normalizePageId(input: string): string {
  const compact = input.replace(/[^0-9a-fA-F]/g, '')
  const match = compact.match(/[0-9a-f]{32}$/i)
  if (!match) return input.trim()
  const id = match[0]
  return `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`
}

export async function uploadSummaryToNotion(params: {
  token: string
  parentPageId: string
  title: string
  markdown: string
}): Promise<{ url: string }> {
  const { token, title, markdown } = params
  const parentPageId = normalizePageId(params.parentPageId)
  const client = new Client({ auth: token })
  // martian은 자체 번들된 구버전 @notionhq/client 타입을 기준으로 Block을 정의해서
  // table 블록 등 일부 변형에서 우리가 쓰는 최신 SDK 타입과 구조적으로 어긋난다.
  // 우리가 생성하는 마크다운은 제목/문단/목록만 쓰므로 여기서만 안전하게 캐스팅한다.
  const blocks = markdownToBlocks(markdown) as unknown as BlockObjectRequest[]

  const page = await client.pages.create({
    parent: { page_id: parentPageId },
    properties: {
      title: {
        title: [{ text: { content: title } }]
      }
    },
    children: blocks.slice(0, 100)
  })

  for (let i = 100; i < blocks.length; i += 100) {
    await client.blocks.children.append({
      block_id: page.id,
      children: blocks.slice(i, i + 100)
    })
  }

  const url = 'url' in page ? page.url : `https://notion.so/${page.id.replace(/-/g, '')}`
  return { url }
}
