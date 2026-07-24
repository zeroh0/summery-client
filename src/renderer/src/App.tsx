import { useState } from 'react'
import type { CommitInfo, CommitRange, RepoSelection } from '../../shared/types'

function today(): string {
  const d = new Date()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

function defaultFileName(repoName: string): string {
  return `${repoName}-summary-${today()}.md`
}

function App(): React.JSX.Element {
  const [repo, setRepo] = useState<RepoSelection | null>(null)
  const [date, setDate] = useState(today())
  const [language, setLanguage] = useState<'ko' | 'en'>('ko')

  const [commits, setCommits] = useState<CommitInfo[] | null>(null)
  const [summary, setSummary] = useState('')
  const [outputDir, setOutputDir] = useState<string | null>(null)
  const [fileName, setFileName] = useState('')

  const [loadingCommits, setLoadingCommits] = useState(false)
  const [loadingSummary, setLoadingSummary] = useState(false)
  const [savedPath, setSavedPath] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const range: CommitRange = { date }

  async function handleSelectRepo(): Promise<void> {
    setError(null)
    try {
      const selection = await window.api.selectRepo()
      if (!selection) return
      setRepo(selection)
      setCommits(null)
      setSummary('')
      setSavedPath(null)
      setFileName(defaultFileName(selection.name))
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function handleCheckCommits(): Promise<void> {
    if (!repo) return
    setError(null)
    setSavedPath(null)
    setSummary('')
    setCommits(null)
    setLoadingCommits(true)
    try {
      const fetchedCommits = await window.api.getCommits(repo.path, range)
      setCommits(fetchedCommits)
      if (fetchedCommits.length === 0) {
        setError('선택한 날짜에 커밋이 없습니다.')
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoadingCommits(false)
    }
  }

  async function handleGenerateSummary(): Promise<void> {
    if (!repo || !commits || commits.length === 0) return
    setError(null)
    setLoadingSummary(true)
    try {
      const result = await window.api.generateSummary({
        projectName: repo.name,
        commits,
        language
      })
      setSummary(result)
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
          <button onClick={handleSelectRepo} disabled={busy}>
            폴더 선택
          </button>
          <span className="path-display">
            {repo ? `${repo.name} — ${repo.path}` : '선택된 저장소 없음'}
          </span>
        </div>
      </section>

      {repo && (
        <section className="card">
          <h2>2. 커밋 범위</h2>
          <div className="row">
            <label>날짜</label>
            <input
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value)
                setCommits(null)
                setSummary('')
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
            {commits && commits.length > 0 && (
              <span className="path-display">커밋 {commits.length}개 조회됨</span>
            )}
          </div>
          {commits && commits.length > 0 && (
            <div className="row">
              <button onClick={handleGenerateSummary} disabled={busy}>
                {loadingSummary ? 'Claude로 요약 생성 중...' : `커밋 ${commits.length}개 요약 생성`}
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
    </div>
  )
}

export default App
