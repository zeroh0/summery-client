import { useMemo, useState } from 'react'
import type { CommitInfo, CommitRange, RepoSelection } from '../../shared/types'

type RangeType = CommitRange['type']

function defaultFileName(repoName: string): string {
  const date = new Date().toISOString().slice(0, 10)
  return `${repoName}-summary-${date}.md`
}

function App(): React.JSX.Element {
  const [repo, setRepo] = useState<RepoSelection | null>(null)
  const [rangeType, setRangeType] = useState<RangeType>('recent')
  const [recentCount, setRecentCount] = useState(20)
  const [since, setSince] = useState('')
  const [until, setUntil] = useState('')
  const [language, setLanguage] = useState<'ko' | 'en'>('ko')

  const [commits, setCommits] = useState<CommitInfo[] | null>(null)
  const [summary, setSummary] = useState('')
  const [outputDir, setOutputDir] = useState<string | null>(null)
  const [fileName, setFileName] = useState('')

  const [loadingCommits, setLoadingCommits] = useState(false)
  const [loadingSummary, setLoadingSummary] = useState(false)
  const [savedPath, setSavedPath] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const range: CommitRange = useMemo(() => {
    if (rangeType === 'recent') return { type: 'recent', count: recentCount }
    if (rangeType === 'dateRange')
      return { type: 'dateRange', since: since || undefined, until: until || undefined }
    return { type: 'all' }
  }, [rangeType, recentCount, since, until])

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

  async function handleGenerate(): Promise<void> {
    if (!repo) return
    setError(null)
    setSavedPath(null)
    setLoadingCommits(true)
    let fetchedCommits: CommitInfo[]
    try {
      fetchedCommits = await window.api.getCommits(repo.path, range)
      setCommits(fetchedCommits)
    } catch (err) {
      setError((err as Error).message)
      setLoadingCommits(false)
      return
    }
    setLoadingCommits(false)

    if (fetchedCommits.length === 0) {
      setError('선택한 범위에 커밋이 없습니다.')
      return
    }

    setLoadingSummary(true)
    try {
      const result = await window.api.generateSummary({
        projectName: repo.name,
        commits: fetchedCommits,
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
            <label>
              <input
                type="radio"
                name="range"
                checked={rangeType === 'recent'}
                onChange={() => setRangeType('recent')}
              />
              최근
              <input
                type="number"
                min={1}
                value={recentCount}
                onChange={(e) => setRecentCount(Number(e.target.value) || 1)}
                disabled={rangeType !== 'recent'}
                className="number-input"
              />
              개
            </label>
          </div>
          <div className="row">
            <label>
              <input
                type="radio"
                name="range"
                checked={rangeType === 'dateRange'}
                onChange={() => setRangeType('dateRange')}
              />
              날짜 범위
            </label>
            <input
              type="date"
              value={since}
              onChange={(e) => setSince(e.target.value)}
              disabled={rangeType !== 'dateRange'}
            />
            <span>~</span>
            <input
              type="date"
              value={until}
              onChange={(e) => setUntil(e.target.value)}
              disabled={rangeType !== 'dateRange'}
            />
          </div>
          <div className="row">
            <label>
              <input
                type="radio"
                name="range"
                checked={rangeType === 'all'}
                onChange={() => setRangeType('all')}
              />
              전체 커밋
            </label>
          </div>
          <div className="row">
            <span>요약 언어:</span>
            <select value={language} onChange={(e) => setLanguage(e.target.value as 'ko' | 'en')}>
              <option value="ko">한국어</option>
              <option value="en">English</option>
            </select>
          </div>
          <div className="row">
            <button onClick={handleGenerate} disabled={busy}>
              {loadingCommits
                ? '커밋 조회 중...'
                : loadingSummary
                  ? 'Claude로 요약 생성 중...'
                  : '요약 생성'}
            </button>
            {commits && <span className="path-display">커밋 {commits.length}개 조회됨</span>}
          </div>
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
