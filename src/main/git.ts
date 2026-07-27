import { execFile } from 'child_process'
import { promisify } from 'util'
import type { CommitInfo, CommitRange, RepoCommits, RepoSelection } from '../shared/types'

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

const MAX_DIFF_LINES = 150

// 락파일처럼 노이즈만 크고 요약에 의미 없는 변경은 diff에서 제외한다.
const DIFF_EXCLUDE_PATHSPECS = [
  ':!package-lock.json',
  ':!yarn.lock',
  ':!pnpm-lock.yaml',
  ':!Cargo.lock',
  ':!*.lock'
]

async function getCommitDiff(repoPath: string, hash: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync(
      'git',
      ['show', '--format=', '--no-color', '-p', hash, '--', '.', ...DIFF_EXCLUDE_PATHSPECS],
      { cwd: repoPath, maxBuffer: 1024 * 1024 * 20 }
    )
    const lines = stdout.trimEnd().split('\n')
    if (lines.length <= MAX_DIFF_LINES) return lines.join('\n').trim()
    return `${lines.slice(0, MAX_DIFF_LINES).join('\n')}\n... (diff ${lines.length - MAX_DIFF_LINES}줄 생략)`
  } catch {
    return ''
  }
}

async function getCurrentUserEmail(repoPath: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync('git', ['config', 'user.email'], { cwd: repoPath })
    return stdout.trim() || null
  } catch {
    return null
  }
}

export async function getCommits({ repoPath, range }: GetCommitsOptions): Promise<CommitInfo[]> {
  // 여러 사람이 커밋하는 저장소에서도 "내 커밋"만 요약하도록, 작성자 이메일이 일치하는
  // 커밋만 남긴다. range.authorEmail이 입력되어 있으면 그 값을 우선 쓰고, 없으면
  // 저장소에 설정된 user.email을 사용한다. 둘 다 없으면 필터링 없이 전체를 사용한다.
  const userEmail = range.authorEmail?.trim() || (await getCurrentUserEmail(repoPath))

  // git log의 --since/--until은 커미터 날짜 기준으로 필터링되어 rebase/amend로
  // 커미터 날짜만 갱신된 과거 커밋까지 통과시킬 수 있다. 우리가 쓰는 건 작성자 날짜(%ad)이므로
  // 필터 없이 전체를 가져온 뒤 작성자 날짜를 직접 비교해 걸러낸다.
  const args = [
    'log',
    `--pretty=format:%H${FIELD_SEP}%ae${FIELD_SEP}%an${FIELD_SEP}%ad${FIELD_SEP}%B${RECORD_SEP}`,
    '--date=format:%Y-%m-%d %H:%M:%S'
  ]

  const { stdout } = await execFileAsync('git', args, {
    cwd: repoPath,
    maxBuffer: 1024 * 1024 * 20
  })

  const commits = stdout
    .split(RECORD_SEP)
    .map((record) => record.trim())
    .filter(Boolean)
    .map((record) => {
      const [hash, email, author, date, ...rest] = record.split(FIELD_SEP)
      return {
        hash: (hash ?? '').trim(),
        email: (email ?? '').trim(),
        author: (author ?? '').trim(),
        date: (date ?? '').trim(),
        message: rest.join(FIELD_SEP).trim()
      }
    })
    .filter((commit) => commit.date.startsWith(range.date))
    .filter((commit) => !userEmail || commit.email.toLowerCase() === userEmail.toLowerCase())

  return Promise.all(
    commits.map(async (commit) => ({
      hash: commit.hash,
      author: commit.author,
      date: commit.date,
      message: commit.message,
      diff: await getCommitDiff(repoPath, commit.hash)
    }))
  )
}

export interface CollectedRepoCommits {
  repoPayload: RepoCommits[]
  // 그날 커밋이 있었던 저장소의 원본 설정(프로젝트 태그 등)을 함께 돌려준다.
  usedRepos: RepoSelection[]
  totalCommits: number
}

// 등록된 저장소 목록(및 저장소별 작성자 필터)을 기준으로 특정 날짜의 커밋을 모은다.
// 요약 자동화와 Slack 알림 자동화가 동일한 저장소/필터 설정을 공유하므로 공통으로 뺐다.
export async function collectRepoCommits(
  repos: RepoSelection[],
  date: string
): Promise<CollectedRepoCommits> {
  const entries = await Promise.all(
    repos.map(async (repo) => {
      const commits = await getCommits({
        repoPath: repo.path,
        range: { date, authorEmail: repo.authorEmail ?? undefined }
      })
      return { repo, commits }
    })
  )
  const used = entries.filter((e) => e.commits.length > 0)
  const repoPayload = used.map((e) => ({ projectName: e.repo.name, commits: e.commits }))
  const usedRepos = used.map((e) => e.repo)
  const totalCommits = repoPayload.reduce((sum, r) => sum + r.commits.length, 0)
  return { repoPayload, usedRepos, totalCommits }
}

// 여러 저장소가 같은 프로젝트 태그를 공유할 수 있으므로 중복 없이 뽑아낸다.
export function distinctProjects(repos: RepoSelection[]): string[] {
  const projects = repos.map((r) => r.project?.trim()).filter((p): p is string => Boolean(p))
  return Array.from(new Set(projects))
}
