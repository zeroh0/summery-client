import { useEffect, useState } from 'react'
import type {
  AppSettings,
  AutomationLastRun,
  AutomationSettings,
  CommitInfo,
  RepoCommits,
  RepoSelection,
  SlackAutomationSettings
} from '../../shared/types'

function formatDate(d: Date): string {
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

function today(): string {
  return formatDate(new Date())
}

function shiftDate(dateStr: string, deltaDays: number): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  const next = new Date(year, month - 1, day)
  next.setDate(next.getDate() + deltaDays)
  return formatDate(next)
}

function defaultFileName(date: string): string {
  return `commit-summary-${date}.md`
}

function App(): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<'summary' | 'slack'>('summary')
  const [reposModalOpen, setReposModalOpen] = useState(false)

  const [repos, setRepos] = useState<RepoSelection[]>([])
  const [date, setDate] = useState(today())
  const [language, setLanguage] = useState<'ko' | 'en'>('ko')

  const [commitsByRepo, setCommitsByRepo] = useState<Record<string, CommitInfo[]> | null>(null)
  const [summary, setSummary] = useState('')
  const [summaryRepoNames, setSummaryRepoNames] = useState<string[]>([])
  const [summaryProjects, setSummaryProjects] = useState<string[]>([])
  const [outputDir, setOutputDir] = useState<string | null>(null)
  const [fileName, setFileName] = useState('')

  const [loadingCommits, setLoadingCommits] = useState(false)
  const [loadingSummary, setLoadingSummary] = useState(false)
  const [savedPath, setSavedPath] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [notionConfigured, setNotionConfigured] = useState(false)
  const [notionToken, setNotionToken] = useState('')
  const [notionDatabaseId, setNotionDatabaseId] = useState('')
  const [notionSavingSettings, setNotionSavingSettings] = useState(false)
  const [notionUploading, setNotionUploading] = useState(false)
  const [notionUrl, setNotionUrl] = useState<string | null>(null)
  const [notionError, setNotionError] = useState<string | null>(null)

  const [automation, setAutomation] = useState<AutomationSettings>({
    enabled: false,
    time: '09:00',
    uploadToNotion: false
  })
  const [lastRun, setLastRun] = useState<AutomationLastRun | null>(null)
  const [runningNow, setRunningNow] = useState(false)
  const [automationExpanded, setAutomationExpanded] = useState(false)

  const [slackConfigured, setSlackConfigured] = useState(false)
  const [slackWebhookUrl, setSlackWebhookUrl] = useState('')
  const [slackSavingSettings, setSlackSavingSettings] = useState(false)
  const [slackSettingsError, setSlackSettingsError] = useState<string | null>(null)
  const [slackAutomation, setSlackAutomation] = useState<SlackAutomationSettings>({
    enabled: false,
    time: '09:00'
  })
  const [slackLastRun, setSlackLastRun] = useState<AutomationLastRun | null>(null)
  const [slackRunningNow, setSlackRunningNow] = useState(false)

  useEffect(() => {
    window.api.notionGetSettings().then((status) => {
      setNotionConfigured(status.configured)
      setNotionDatabaseId(status.databaseId)
    })
    window.api.slackGetSettings().then((status) => {
      setSlackConfigured(status.configured)
    })
    window.api.settingsGet().then((settings) => {
      setRepos(settings.repos)
      setOutputDir(settings.outputDir)
      setLanguage(settings.language)
      setAutomation(settings.automation)
      setLastRun(settings.lastRun)
      setSlackAutomation(settings.slackAutomation)
      setSlackLastRun(settings.slackLastRun)
    })
    const unsubscribeAutomation = window.api.onAutomationCompleted(() => {
      window.api.settingsGet().then((settings) => setLastRun(settings.lastRun))
    })
    const unsubscribeSlack = window.api.onSlackCompleted(() => {
      window.api.settingsGet().then((settings) => setSlackLastRun(settings.slackLastRun))
    })
    return () => {
      unsubscribeAutomation()
      unsubscribeSlack()
    }
  }, [])

  async function persistSettings(
    overrides: Partial<
      Pick<AppSettings, 'repos' | 'outputDir' | 'language' | 'automation' | 'slackAutomation'>
    >
  ): Promise<void> {
    await window.api.settingsSave({
      repos: overrides.repos ?? repos,
      outputDir: overrides.outputDir ?? outputDir,
      language: overrides.language ?? language,
      automation: overrides.automation ?? automation,
      lastRun,
      slackAutomation: overrides.slackAutomation ?? slackAutomation,
      slackLastRun
    })
  }

  const totalCommits = commitsByRepo
    ? Object.values(commitsByRepo).reduce((sum, c) => sum + c.length, 0)
    : 0

  function resetResults(): void {
    setCommitsByRepo(null)
    setSummary('')
    setSummaryRepoNames([])
    setSummaryProjects([])
    setSavedPath(null)
  }

  async function handleAddRepo(): Promise<void> {
    setError(null)
    try {
      const selections = await window.api.selectRepo()
      if (selections.length === 0) return
      const existingPaths = new Set(repos.map((r) => r.path))
      const newRepos = selections.filter((r) => !existingPaths.has(r.path))
      if (newRepos.length === 0) return
      const nextRepos = [...repos, ...newRepos]
      setRepos(nextRepos)
      resetResults()
      await persistSettings({ repos: nextRepos })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function handleRemoveRepo(path: string): Promise<void> {
    const nextRepos = repos.filter((r) => r.path !== path)
    setRepos(nextRepos)
    resetResults()
    await persistSettings({ repos: nextRepos })
  }

  function handleRepoAuthorEmailChange(path: string, value: string): void {
    setRepos((prev) => prev.map((r) => (r.path === path ? { ...r, authorEmail: value } : r)))
  }

  async function handleRepoAuthorEmailBlur(path: string): Promise<void> {
    const nextRepos = repos.map((r) =>
      r.path === path ? { ...r, authorEmail: r.authorEmail?.trim() || null } : r
    )
    setRepos(nextRepos)
    await persistSettings({ repos: nextRepos })
  }

  function handleRepoProjectChange(path: string, value: string): void {
    setRepos((prev) => prev.map((r) => (r.path === path ? { ...r, project: value } : r)))
  }

  async function handleRepoProjectBlur(path: string): Promise<void> {
    const nextRepos = repos.map((r) =>
      r.path === path ? { ...r, project: r.project?.trim() || null } : r
    )
    setRepos(nextRepos)
    await persistSettings({ repos: nextRepos })
  }

  async function handleCheckCommits(): Promise<void> {
    if (repos.length === 0) return
    setError(null)
    resetResults()
    setLoadingCommits(true)
    try {
      const entries = await Promise.all(
        repos.map(async (repo) => {
          const commits = await window.api.getCommits(repo.path, {
            date,
            authorEmail: repo.authorEmail?.trim() || undefined
          })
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
      const usedRepos = repos.filter((repo) => (commitsByRepo[repo.path]?.length ?? 0) > 0)
      const repoPayload: RepoCommits[] = usedRepos.map((repo) => ({
        projectName: repo.name,
        commits: commitsByRepo[repo.path] ?? []
      }))
      const result = await window.api.generateSummary({ date, repos: repoPayload, language })
      setSummary(result)
      setSummaryRepoNames(repoPayload.map((r) => r.projectName))
      setSummaryProjects(
        Array.from(
          new Set(
            usedRepos.map((repo) => repo.project?.trim()).filter((p): p is string => Boolean(p))
          )
        )
      )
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
      if (dir) {
        setOutputDir(dir)
        await persistSettings({ outputDir: dir })
      }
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
      await window.api.notionSaveSettings({ token: notionToken, databaseId: notionDatabaseId })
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
        title: `${date} 요약`,
        date,
        markdown: summary,
        repoNames: summaryRepoNames,
        projects: summaryProjects
      })
      setNotionUrl(result.url)
    } catch (err) {
      setNotionError((err as Error).message)
    } finally {
      setNotionUploading(false)
    }
  }

  async function handleToggleAutomation(): Promise<void> {
    const next = { ...automation, enabled: !automation.enabled }
    setAutomation(next)
    await persistSettings({ automation: next })
  }

  async function handleChangeAutomationTime(time: string): Promise<void> {
    const next = { ...automation, time }
    setAutomation(next)
    await persistSettings({ automation: next })
  }

  async function handleToggleAutomationNotion(): Promise<void> {
    const next = { ...automation, uploadToNotion: !automation.uploadToNotion }
    setAutomation(next)
    await persistSettings({ automation: next })
  }

  async function handleRunNow(): Promise<void> {
    setRunningNow(true)
    try {
      const settings = await window.api.automationRunNow()
      setLastRun(settings.lastRun)
    } finally {
      setRunningNow(false)
    }
  }

  async function handleSaveSlackSettings(): Promise<void> {
    setSlackSettingsError(null)
    setSlackSavingSettings(true)
    try {
      await window.api.slackSaveSettings({ webhookUrl: slackWebhookUrl })
      setSlackConfigured(true)
      setSlackWebhookUrl('')
    } catch (err) {
      setSlackSettingsError((err as Error).message)
    } finally {
      setSlackSavingSettings(false)
    }
  }

  async function handleToggleSlackAutomation(): Promise<void> {
    const next = { ...slackAutomation, enabled: !slackAutomation.enabled }
    setSlackAutomation(next)
    await persistSettings({ slackAutomation: next })
  }

  async function handleChangeSlackAutomationTime(time: string): Promise<void> {
    const next = { ...slackAutomation, time }
    setSlackAutomation(next)
    await persistSettings({ slackAutomation: next })
  }

  async function handleRunSlackNow(): Promise<void> {
    setSlackRunningNow(true)
    try {
      const settings = await window.api.slackRunNow()
      setSlackLastRun(settings.slackLastRun)
    } finally {
      setSlackRunningNow(false)
    }
  }

  const busy = loadingCommits || loadingSummary

  return (
    <div className="app">
      <header className="app-header">
        <h1>Summery</h1>
        <p className="subtitle">커밋 히스토리를 Claude Code로 요약해서 마크다운으로 저장합니다.</p>
      </header>

      <div className="repo-summary-bar">
        <span className="path-display">
          {repos.length === 0 ? '등록된 저장소 없음' : `등록된 저장소 ${repos.length}개`}
        </span>
        <button onClick={() => setReposModalOpen(true)}>저장소 관리</button>
      </div>

      {reposModalOpen && (
        <div className="modal-overlay" onClick={() => setReposModalOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>저장소 관리</h2>
              <button className="modal-close" onClick={() => setReposModalOpen(false)}>
                ✕
              </button>
            </div>
            <div className="row">
              <button onClick={handleAddRepo} disabled={busy}>
                저장소 추가
              </button>
              {repos.length === 0 && <span className="path-display">선택된 저장소 없음</span>}
            </div>
            {repos.length > 0 && (
              <ul className="repo-list">
                {repos.map((r) => (
                  <li key={r.path} className="repo-list-item repo-list-item--stacked">
                    <div className="row">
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
                    </div>
                    <div className="row">
                      <label>작성자 필터</label>
                      <input
                        type="text"
                        className="filename-input"
                        placeholder="비우면 이 저장소의 git user.email 사용"
                        value={r.authorEmail ?? ''}
                        onChange={(e) => handleRepoAuthorEmailChange(r.path, e.target.value)}
                        onBlur={() => handleRepoAuthorEmailBlur(r.path)}
                      />
                    </div>
                    <div className="row">
                      <label>프로젝트</label>
                      <input
                        type="text"
                        className="filename-input"
                        placeholder="여러 저장소를 하나의 프로젝트로 묶을 때 입력 (선택)"
                        value={r.project ?? ''}
                        onChange={(e) => handleRepoProjectChange(r.path, e.target.value)}
                        onBlur={() => handleRepoProjectBlur(r.path)}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <div className="tabs">
        <button
          className={activeTab === 'summary' ? 'tab tab--active' : 'tab'}
          onClick={() => setActiveTab('summary')}
        >
          요약
        </button>
        <button
          className={activeTab === 'slack' ? 'tab tab--active' : 'tab'}
          onClick={() => setActiveTab('slack')}
        >
          Slack 알림
        </button>
      </div>

      {activeTab === 'slack' && (
        <section className="card">
          <h2>Slack 알림</h2>
          <p className="subtitle">
            등록된 저장소를 대상으로, 매일 지정한 시간에{' '}
            <span className="day-badge day-badge--yesterday">전날({shiftDate(today(), -1)})</span>{' '}
            커밋 핵심만 정리해 Slack으로 보냅니다. 기존 자동화(요약 생성/저장)와는 별개로 독립적인
            시간에 동작합니다.
          </p>

          <h3 className="subsection-title">Slack 연결</h3>
          <div className="row">
            <label>Webhook URL</label>
            <input
              type="password"
              className="filename-input"
              placeholder={
                slackConfigured ? '저장됨 (변경할 때만 입력)' : 'https://hooks.slack.com/...'
              }
              value={slackWebhookUrl}
              onChange={(e) => setSlackWebhookUrl(e.target.value)}
            />
            <button
              onClick={handleSaveSlackSettings}
              disabled={slackSavingSettings || !slackWebhookUrl}
            >
              {slackSavingSettings ? '저장 중...' : '연결 저장'}
            </button>
          </div>
          {slackSettingsError && <div className="error-banner">{slackSettingsError}</div>}

          <h3 className="subsection-title">자동 알림</h3>
          <div className="row">
            <label>
              <input
                type="checkbox"
                checked={slackAutomation.enabled}
                onChange={handleToggleSlackAutomation}
                disabled={!slackConfigured}
              />
              자동 알림 사용
            </label>
            {!slackConfigured && (
              <span className="path-display">(위에서 Slack을 먼저 연결해주세요)</span>
            )}
          </div>
          <div className="row">
            <label>실행 시간</label>
            <input
              type="time"
              value={slackAutomation.time}
              onChange={(e) => handleChangeSlackAutomationTime(e.target.value)}
              disabled={!slackAutomation.enabled}
            />
          </div>
          <div className="row">
            <button
              onClick={handleRunSlackNow}
              disabled={slackRunningNow || repos.length === 0 || !slackConfigured}
            >
              {slackRunningNow ? '전송 중...' : '지금 실행'}
            </button>
          </div>
          {slackLastRun && (
            <div className={slackLastRun.success ? 'success-banner' : 'error-banner'}>
              마지막 실행: {new Date(slackLastRun.ranAt).toLocaleString('ko-KR')} —{' '}
              {slackLastRun.message}
            </div>
          )}
        </section>
      )}

      {activeTab === 'summary' && (
        <>
          <section className="card">
            <button
              className="collapsible-header"
              onClick={() => setAutomationExpanded((prev) => !prev)}
            >
              <span>{automationExpanded ? '▾' : '▸'} 자동화 (매일 자동 실행)</span>
            </button>
            {automationExpanded && (
              <>
                <p className="subtitle">
                  아래 저장소 목록을 대상으로, 매일 지정한 시간에{' '}
                  <span className="day-badge day-badge--yesterday">
                    전날({shiftDate(today(), -1)})
                  </span>{' '}
                  날짜 커밋을 자동으로 요약해 저장합니다. 로그인 시 백그라운드로 켜져 있어야
                  동작합니다.
                </p>
                <div className="row">
                  <label>
                    <input
                      type="checkbox"
                      checked={automation.enabled}
                      onChange={handleToggleAutomation}
                    />
                    자동 실행 사용
                  </label>
                </div>
                <div className="row">
                  <label>실행 시간</label>
                  <input
                    type="time"
                    value={automation.time}
                    onChange={(e) => handleChangeAutomationTime(e.target.value)}
                    disabled={!automation.enabled}
                  />
                </div>
                <div className="row">
                  <button onClick={handleSelectOutputDir} disabled={busy}>
                    저장 폴더 선택
                  </button>
                  <span className="path-display">{outputDir ?? '선택된 폴더 없음'}</span>
                </div>

                <h3 className="subsection-title">Notion 연결 (자동 업로드용)</h3>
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
                  <label>데이터베이스</label>
                  <input
                    type="text"
                    className="filename-input"
                    placeholder="데이터베이스 ID 또는 URL"
                    value={notionDatabaseId}
                    onChange={(e) => setNotionDatabaseId(e.target.value)}
                  />
                  <button
                    onClick={handleSaveNotionSettings}
                    disabled={notionSavingSettings || !notionDatabaseId}
                  >
                    {notionSavingSettings ? '저장 중...' : '연결 저장'}
                  </button>
                </div>
                {notionError && <div className="error-banner">{notionError}</div>}
                <div className="row">
                  <label>
                    <input
                      type="checkbox"
                      checked={automation.uploadToNotion}
                      onChange={handleToggleAutomationNotion}
                      disabled={!automation.enabled || !notionConfigured}
                    />
                    Notion에도 자동 업로드
                  </label>
                  {!notionConfigured && (
                    <span className="path-display">(위에서 Notion을 먼저 연결해주세요)</span>
                  )}
                </div>
                <div className="row">
                  <button onClick={handleRunNow} disabled={runningNow || repos.length === 0}>
                    {runningNow ? '실행 중...' : '지금 실행'}
                  </button>
                </div>
                {lastRun && (
                  <div className={lastRun.success ? 'success-banner' : 'error-banner'}>
                    마지막 실행: {new Date(lastRun.ranAt).toLocaleString('ko-KR')} —{' '}
                    {lastRun.message}
                  </div>
                )}
              </>
            )}
          </section>

          {repos.length > 0 && (
            <section className="card">
              <h2>1. 커밋 범위</h2>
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
                <button
                  onClick={() => {
                    setDate((prev) => shiftDate(prev, -1))
                    resetResults()
                  }}
                >
                  -1일
                </button>
                <button
                  onClick={() => {
                    setDate((prev) => shiftDate(prev, 1))
                    resetResults()
                  }}
                >
                  +1일
                </button>
              </div>
              <div className="row">
                <span>요약 언어:</span>
                <select
                  value={language}
                  onChange={(e) => {
                    const next = e.target.value as 'ko' | 'en'
                    setLanguage(next)
                    void persistSettings({ language: next })
                  }}
                >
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
                  {repos.map((r) => {
                    const count = commitsByRepo[r.path]?.length ?? 0
                    const hasCommits = count > 0
                    return (
                      <li
                        key={r.path}
                        className={`repo-list-item${hasCommits ? ' repo-list-item--has-commits' : ''}`}
                      >
                        <span
                          className={`path-display${hasCommits ? ' commit-count-positive' : ''}`}
                        >
                          {r.name}
                        </span>
                        <span
                          className={`path-display${hasCommits ? ' commit-count-positive' : ''}`}
                        >
                          {count}개
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
              {commitsByRepo && totalCommits > 0 && (
                <div className="row">
                  <button onClick={handleGenerateSummary} disabled={busy}>
                    {loadingSummary
                      ? 'Claude로 요약 생성 중...'
                      : `커밋 ${totalCommits}개 요약 생성`}
                  </button>
                </div>
              )}
            </section>
          )}

          {error && <div className="error-banner">{error}</div>}

          {summary && (
            <section className="card">
              <h2>2. 요약 미리보기 (편집 가능)</h2>
              <textarea
                className="summary-textarea"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
              />
            </section>
          )}

          {summary && (
            <section className="card">
              <h2>3. 저장</h2>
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
              <h2>4. Notion 업로드</h2>
              <div className="row">
                <button
                  onClick={handleUploadToNotion}
                  disabled={!notionConfigured || notionUploading}
                >
                  {notionUploading ? '업로드 중...' : 'Notion에 업로드'}
                </button>
                {!notionConfigured && (
                  <span className="path-display">
                    (맨 위 자동화 섹션에서 Notion을 먼저 연결해주세요)
                  </span>
                )}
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
        </>
      )}
    </div>
  )
}

export default App
