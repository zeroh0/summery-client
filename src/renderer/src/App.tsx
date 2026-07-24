import { useEffect, useState } from 'react'
import type { CommitInfo, CommitRange, RepoCommits, RepoSelection } from '../../shared/types'

function today(): string {
  const d = new Date()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

function defaultFileName(date: string): string {
  return `commit-summary-${date}.md`
}

function App(): React.JSX.Element {
  const [repos, setRepos] = useState<RepoSelection[]>([])
  const [date, setDate] = useState(today())
  const [language, setLanguage] = useState<'ko' | 'en'>('ko')

  const [commitsByRepo, setCommitsByRepo] = useState<Record<string, CommitInfo[]> | null>(null)
  const [summary, setSummary] = useState('')
  const [outputDir, setOutputDir] = useState<string | null>(null)
  const [fileName, setFileName] = useState('')

  const [loadingCommits, setLoadingCommits] = useState(false)
  const [loadingSummary, setLoadingSummary] = useState(false)
  const [savedPath, setSavedPath] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [notionConfigured, setNotionConfigured] = useState(false)
  const [notionToken, setNotionToken] = useState('')
  const [notionParentPageId, setNotionParentPageId] = useState('')
  const [notionSavingSettings, setNotionSavingSettings] = useState(false)
  const [notionUploading, setNotionUploading] = useState(false)
  const [notionUrl, setNotionUrl] = useState<string | null>(null)
  const [notionError, setNotionError] = useState<string | null>(null)

  useEffect(() => {
    window.api.notionGetSettings().then((status) => {
      setNotionConfigured(status.configured)
      setNotionParentPageId(status.parentPageId)
    })
  }, [])

  const range: CommitRange = { date }
  const totalCommits = commitsByRepo
    ? Object.values(commitsByRepo).reduce((sum, c) => sum + c.length, 0)
    : 0

  function resetResults(): void {
    setCommitsByRepo(null)
    setSummary('')
    setSavedPath(null)
  }

  async function handleAddRepo(): Promise<void> {
    setError(null)
    try {
      const selection = await window.api.selectRepo()
      if (!selection) return
      if (repos.some((r) => r.path === selection.path)) return
      setRepos((prev) => [...prev, selection])
      resetResults()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  function handleRemoveRepo(path: string): void {
    setRepos((prev) => prev.filter((r) => r.path !== path))
    resetResults()
  }

  async function handleCheckCommits(): Promise<void> {
    if (repos.length === 0) return
    setError(null)
    resetResults()
    setLoadingCommits(true)
    try {
      const entries = await Promise.all(
        repos.map(async (repo) => {
          const commits = await window.api.getCommits(repo.path, range)
          return [repo.path, commits] as const
        })
      )
      const map = Object.fromEntries(entries)
      setCommitsByRepo(map)
      const total = entries.reduce((sum, [, commits]) => sum + commits.length, 0)
      if (total === 0) {
        setError('선택한 날짜에 커밋이 없습니다.')
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoadingCommits(false)
    }
  }

  async function handleGenerateSummary(): Promise<void> {
    if (!commitsByRepo || totalCommits === 0) return
    setError(null)
    setLoadingSummary(true)
    try {
      const repoPayload: RepoCommits[] = repos
        .map((repo) => ({ projectName: repo.name, commits: commitsByRepo[repo.path] ?? [] }))
        .filter((r) => r.commits.length > 0)
      const result = await window.api.generateSummary({ date, repos: repoPayload, language })
      setSummary(result)
      setFileName(defaultFileName(date))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoadingSummary(false)
    }
  }

  async function handleSelectOutputDir(): Promise<void> {
    setError(null)
    try {
      const dir = await window.api.selectOutputDir()
      if (dir) setOutputDir(dir)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function handleSave(): Promise<void> {
    if (!outputDir || !fileName || !summary) return
    setError(null)
    try {
      const result = await window.api.saveMarkdown({ outputDir, fileName, content: summary })
      setSavedPath(result.filePath)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function handleSaveNotionSettings(): Promise<void> {
    setNotionError(null)
    setNotionSavingSettings(true)
    try {
      await window.api.notionSaveSettings({ token: notionToken, parentPageId: notionParentPageId })
      setNotionConfigured(true)
      setNotionToken('')
    } catch (err) {
      setNotionError((err as Error).message)
    } finally {
      setNotionSavingSettings(false)
    }
  }

  async function handleUploadToNotion(): Promise<void> {
    if (!summary) return
    setNotionError(null)
    setNotionUrl(null)
    setNotionUploading(true)
    try {
      const result = await window.api.notionUpload({
        title: `${date} 커밋 요약`,
        markdown: summary
      })
      setNotionUrl(result.url)
    } catch (err) {
      setNotionError((err as Error).message)
    } finally {
      setNotionUploading(false)
    }
  }

  const busy = loadingCommits || loadingSummary

  return (
    <div className="app">
      <header className="app-header">
        <h1>Summery</h1>
        <p className="subtitle">커밋 히스토리를 Claude Code로 요약해서 마크다운으로 저장합니다.</p>
      </header>

      <section className="card">
        <h2>1. 저장소 선택</h2>
        <div className="row">
          <button onClick={handleAddRepo} disabled={busy}>
            저장소 추가
          </button>
          {repos.length === 0 && <span className="path-display">선택된 저장소 없음</span>}
        </div>
        {repos.length > 0 && (
          <ul className="repo-list">
            {repos.map((r) => (
              <li key={r.path} className="repo-list-item">
                <span className="path-display">
                  {r.name} — {r.path}
                </span>
                <button
                  className="remove-button"
                  onClick={() => handleRemoveRepo(r.path)}
                  disabled={busy}
                >
                  제거
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {repos.length > 0 && (
        <section className="card">
          <h2>2. 커밋 범위</h2>
          <div className="row">
            <label>날짜</label>
            <input
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value)
                resetResults()
              }}
            />
          </div>
          <div className="row">
            <span>요약 언어:</span>
            <select value={language} onChange={(e) => setLanguage(e.target.value as 'ko' | 'en')}>
              <option value="ko">한국어</option>
              <option value="en">English</option>
            </select>
          </div>
          <div className="row">
            <button onClick={handleCheckCommits} disabled={busy}>
              {loadingCommits ? '커밋 조회 중...' : '커밋 조회'}
            </button>
          </div>
          {commitsByRepo && totalCommits > 0 && (
            <ul className="repo-list">
              {repos.map((r) => (
                <li key={r.path} className="repo-list-item">
                  <span className="path-display">{r.name}</span>
                  <span className="path-display">{commitsByRepo[r.path]?.length ?? 0}개</span>
                </li>
              ))}
            </ul>
          )}
          {commitsByRepo && totalCommits > 0 && (
            <div className="row">
              <button onClick={handleGenerateSummary} disabled={busy}>
                {loadingSummary ? 'Claude로 요약 생성 중...' : `커밋 ${totalCommits}개 요약 생성`}
              </button>
            </div>
          )}
        </section>
      )}

      {error && <div className="error-banner">{error}</div>}

      {summary && (
        <section className="card">
          <h2>3. 요약 미리보기 (편집 가능)</h2>
          <textarea
            className="summary-textarea"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
        </section>
      )}

      {summary && (
        <section className="card">
          <h2>4. 저장</h2>
          <div className="row">
            <button onClick={handleSelectOutputDir} disabled={busy}>
              저장 폴더 선택
            </button>
            <span className="path-display">{outputDir ?? '선택된 폴더 없음'}</span>
          </div>
          <div className="row">
            <input
              type="text"
              className="filename-input"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
            />
            <button onClick={handleSave} disabled={!outputDir || busy}>
              마크다운으로 저장
            </button>
          </div>
          {savedPath && <div className="success-banner">저장 완료: {savedPath}</div>}
        </section>
      )}

      {summary && (
        <section className="card">
          <h2>5. Notion 업로드</h2>
          <div className="row">
            <label>Integration Token</label>
            <input
              type="password"
              className="filename-input"
              placeholder={notionConfigured ? '저장됨 (변경할 때만 입력)' : 'ntn_...'}
              value={notionToken}
              onChange={(e) => setNotionToken(e.target.value)}
            />
          </div>
          <div className="row">
            <label>부모 페이지</label>
            <input
              type="text"
              className="filename-input"
              placeholder="페이지 ID 또는 URL"
              value={notionParentPageId}
              onChange={(e) => setNotionParentPageId(e.target.value)}
            />
            <button
              onClick={handleSaveNotionSettings}
              disabled={notionSavingSettings || !notionParentPageId}
            >
              {notionSavingSettings ? '저장 중...' : '설정 저장'}
            </button>
          </div>
          <div className="row">
            <button onClick={handleUploadToNotion} disabled={!notionConfigured || notionUploading}>
              {notionUploading ? '업로드 중...' : 'Notion에 업로드'}
            </button>
          </div>
          {notionError && <div className="error-banner">{notionError}</div>}
          {notionUrl && (
            <div className="success-banner">
              업로드 완료:{' '}
              <a href={notionUrl} target="_blank" rel="noreferrer">
                {notionUrl}
              </a>
            </div>
          )}
        </section>
      )}
    </div>
  )
}

export default App
