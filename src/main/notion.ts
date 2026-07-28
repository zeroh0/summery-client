import { app, safeStorage } from 'electron'
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import { Client } from '@notionhq/client'
import type { BlockObjectRequest, CreatePageParameters } from '@notionhq/client'
import { markdownToBlocks } from '@tryfabric/martian'

export interface NotionSettings {
  token: string
  databaseId: string
}

interface StoredSettings {
  databaseId: string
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
    return { token, databaseId: stored.databaseId }
  } catch {
    return null
  }
}

export async function saveNotionSettings({ token, databaseId }: NotionSettings): Promise<void> {
  const canEncrypt = safeStorage.isEncryptionAvailable()
  const stored: StoredSettings = {
    databaseId,
    encrypted: canEncrypt,
    token: canEncrypt ? safeStorage.encryptString(token).toString('base64') : token
  }
  await writeFile(settingsPath(), JSON.stringify(stored), 'utf-8')
}

// 데이터베이스 ID는 32자리 하이픈 없는 ID든, Notion URL이든 그대로 붙여넣을 수 있게
// 문자열에서 32자리 hex를 찾아 표준 UUID 형식(8-4-4-4-12)으로 정규화한다.
function normalizeId(input: string): string {
  const compact = input.replace(/[^0-9a-fA-F]/g, '')
  const match = compact.match(/[0-9a-f]{32}$/i)
  if (!match) return input.trim()
  const id = match[0]
  return `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`
}

// martian이 쓰는 remark-gfm은 "single tilde"도 취소선으로 해석해서,
// "09:00~18:00" 같은 범위 표기가 한 줄에 두 번 나오면(~A~B~) 사이 구간이
// 의도치 않게 취소선으로 바뀐다. 코드 블록/인라인 코드 안의 `~`는 원래도
// 취소선으로 파싱되지 않으므로 건드리지 않고, 일반 텍스트의 단독 `~`만
// 백슬래시로 이스케이프해 취소선 델리미터로 인식되지 않게 한다.
function escapeLoneTildesOutsideCode(markdown: string): string {
  let inFence = false
  return markdown
    .split('\n')
    .map((line) => {
      if (/^\s*```/.test(line)) {
        inFence = !inFence
        return line
      }
      if (inFence) return line
      return line
        .split(/(`[^`]*`)/)
        .map((segment, i) => (i % 2 === 1 ? segment : segment.replace(/(?<!~)~(?!~)/g, '\\~')))
        .join('')
    })
    .join('\n')
}

const MAX_TITLE_ATTEMPTS = 200

async function titleExists(
  client: Client,
  dataSourceId: string,
  titleProperty: string,
  title: string
): Promise<boolean> {
  const result = await client.dataSources.query({
    data_source_id: dataSourceId,
    filter: { property: titleProperty, title: { equals: title } },
    page_size: 1
  })
  return result.results.length > 0
}

// 같은 제목의 페이지가 이미 있으면 덮어쓰지 않고 "{제목} (1)"처럼 번호를 붙인다.
async function resolveNonCollidingTitle(
  client: Client,
  dataSourceId: string,
  titleProperty: string,
  title: string
): Promise<string> {
  if (!(await titleExists(client, dataSourceId, titleProperty, title))) {
    return title
  }
  for (let n = 1; n <= MAX_TITLE_ATTEMPTS; n++) {
    const candidate = `${title} (${n})`
    if (!(await titleExists(client, dataSourceId, titleProperty, candidate))) {
      return candidate
    }
  }
  return `${title} (${Date.now()})`
}

export async function uploadSummaryToNotion(params: {
  token: string
  databaseId: string
  title: string
  date: string
  markdown: string
  repoNames?: string[]
  projects?: string[]
  kind?: 'daily' | 'monthly'
}): Promise<{ url: string }> {
  const { token, title, date, markdown, repoNames, projects, kind } = params
  const databaseId = normalizeId(params.databaseId)
  const client = new Client({ auth: token })

  // Notion API는 데이터베이스의 실제 속성 스키마를 "데이터 소스"에 두고 있어서,
  // 제목/날짜 속성의 실제 이름(예: "이름", "Name", "날짜"...)을 알아내려면
  // 데이터베이스 → 데이터 소스 순으로 조회해야 한다.
  const database = await client.databases.retrieve({ database_id: databaseId })
  if (!('data_sources' in database) || database.data_sources.length === 0) {
    throw new Error('데이터베이스 속성 정보를 가져올 수 없습니다. 접근 권한을 확인해주세요.')
  }
  const dataSourceId = database.data_sources[0].id
  const dataSource = await client.dataSources.retrieve({ data_source_id: dataSourceId })
  if (!('properties' in dataSource)) {
    throw new Error('데이터베이스 속성 정보를 가져올 수 없습니다. 접근 권한을 확인해주세요.')
  }
  const propertyEntries = Object.entries(dataSource.properties)
  const titleProperty = propertyEntries.find(([, config]) => config.type === 'title')?.[0]
  const dateProperty = propertyEntries.find(([, config]) => config.type === 'date')?.[0]
  const repoProperty = propertyEntries.find(([, config]) => config.type === 'multi_select')?.[0]
  // 프로젝트명(단일 선택)과 일일/월간 구분(역시 단일 선택)이 같은 타입이라 타입만으로는
  // 구분이 안 된다. 구분 속성은 이름으로 먼저 찾고, 프로젝트명은 그 이름에 해당하지 않는
  // select 속성 중에서 찾아 서로 겹치지 않게 한다.
  const selectProperties = propertyEntries.filter(([, config]) => config.type === 'select')
  const kindProperty = selectProperties.find(([name]) =>
    /구분|유형|타입|category|type/i.test(name)
  )?.[0]
  const projectProperty = selectProperties.find(([name]) => name !== kindProperty)?.[0]
  if (!titleProperty) {
    throw new Error('데이터베이스에 제목(title) 속성이 없습니다.')
  }

  const uniqueTitle = await resolveNonCollidingTitle(client, dataSourceId, titleProperty, title)

  const properties: Record<string, unknown> = {
    [titleProperty]: { title: [{ text: { content: uniqueTitle } }] }
  }
  if (dateProperty) {
    properties[dateProperty] = { date: { start: date } }
  }
  // 데이터베이스에 없는 이름을 넣으면 Notion이 새 옵션으로 자동 추가해준다.
  if (repoProperty && repoNames && repoNames.length > 0) {
    properties[repoProperty] = { multi_select: repoNames.map((name) => ({ name })) }
  }
  // 단일 선택 속성이라 값을 하나만 넣을 수 있다. 그날 커밋한 저장소들의 프로젝트 태그가
  // 여러 개로 갈리면 " / "로 합쳐서 하나의 옵션으로 넣는다.
  if (projectProperty && projects && projects.length > 0) {
    properties[projectProperty] = { select: { name: projects.join(' / ') } }
  }
  if (kindProperty && kind) {
    properties[kindProperty] = { select: { name: kind === 'daily' ? '일일' : '월간' } }
  }

  // martian은 자체 번들된 구버전 @notionhq/client 타입을 기준으로 Block을 정의해서
  // table 블록 등 일부 변형에서 우리가 쓰는 최신 SDK 타입과 구조적으로 어긋난다.
  // 우리가 생성하는 마크다운은 제목/문단/목록만 쓰므로 여기서만 안전하게 캐스팅한다.
  const blocks = markdownToBlocks(
    escapeLoneTildesOutsideCode(markdown)
  ) as unknown as BlockObjectRequest[]

  const page = await client.pages.create({
    parent: { database_id: databaseId },
    properties: properties as CreatePageParameters['properties'],
    children: blocks.slice(0, 100)
  })

  for (let i = 100; i < blocks.length; i += 100) {
    await client.blocks.children.append({
      block_id: page.id,
      children: blocks.slice(i, i + 100)
    })
  }

  // pages.create는 is_locked를 지원하지 않아, 콘텐츠를 다 채운 뒤 별도로 잠근다.
  // 먼저 잠그면 이후 append 호출이 막힐 수 있어 반드시 마지막에 실행해야 한다.
  await client.pages.update({ page_id: page.id, is_locked: true })

  const url = 'url' in page ? page.url : `https://notion.so/${page.id.replace(/-/g, '')}`
  return { url }
}
