import { execFile } from 'child_process'
import { promisify } from 'util'
import type { CommitInfo, CommitRange } from '../shared/types'

const execFileAsync = promisify(execFile)

export interface GetCommitsOptions {
  repoPath: string
  range: CommitRange
}

const RECORD_SEP = '\x1e'
const FIELD_SEP = '\x1f'

export async function isGitRepo(repoPath: string): Promise<boolean> {
  try {
    await execFileAsync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: repoPath })
    return true
  } catch {
    return false
  }
}

export async function getRepoName(repoPath: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync('git', ['rev-parse', '--show-toplevel'], {
      cwd: repoPath
    })
    const top = stdout.trim()
    return top.split(/[\\/]/).filter(Boolean).pop() ?? repoPath
  } catch {
    return repoPath.split(/[\\/]/).filter(Boolean).pop() ?? repoPath
  }
}

export async function getCommits({ repoPath, range }: GetCommitsOptions): Promise<CommitInfo[]> {
  // git log의 --since/--until은 커미터 날짜 기준으로 필터링되어 rebase/amend로
  // 커미터 날짜만 갱신된 과거 커밋까지 통과시킬 수 있다. 우리가 쓰는 건 작성자 날짜(%ad)이므로
  // 필터 없이 전체를 가져온 뒤 작성자 날짜를 직접 비교해 걸러낸다.
  const args = [
    'log',
    `--pretty=format:%H${FIELD_SEP}%an${FIELD_SEP}%ad${FIELD_SEP}%B${RECORD_SEP}`,
    '--date=format:%Y-%m-%d %H:%M:%S'
  ]

  const { stdout } = await execFileAsync('git', args, {
    cwd: repoPath,
    maxBuffer: 1024 * 1024 * 20
  })

  return stdout
    .split(RECORD_SEP)
    .map((record) => record.trim())
    .filter(Boolean)
    .map((record) => {
      const [hash, author, date, ...rest] = record.split(FIELD_SEP)
      return {
        hash: (hash ?? '').trim(),
        author: (author ?? '').trim(),
        date: (date ?? '').trim(),
        message: rest.join(FIELD_SEP).trim()
      }
    })
    .filter((commit) => commit.date.startsWith(range.date))
}
