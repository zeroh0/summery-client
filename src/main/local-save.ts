import { access, mkdir, writeFile } from 'fs/promises'
import { join, extname, basename } from 'path'

async function exists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

// 같은 이름의 파일이 이미 있으면 덮어쓰지 않고 "{파일명} (1).md"처럼 번호를 붙여 저장한다.
async function resolveNonCollidingPath(dir: string, fileName: string): Promise<string> {
  const ext = extname(fileName)
  const base = basename(fileName, ext)

  let candidate = join(dir, fileName)
  let n = 1
  while (await exists(candidate)) {
    candidate = join(dir, `${base} (${n})${ext}`)
    n++
  }
  return candidate
}

export async function saveMarkdownFile(
  dir: string,
  fileName: string,
  content: string
): Promise<string> {
  await mkdir(dir, { recursive: true })
  const filePath = await resolveNonCollidingPath(dir, fileName)
  await writeFile(filePath, content, 'utf-8')
  return filePath
}
