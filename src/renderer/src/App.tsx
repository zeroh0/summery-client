import { useEffect, useState } from 'react'
import type {
  AppSettings,
  AutomationLastRun,
  AutomationSettings,
  BatchDailyProgress,
  BatchDailyResult,
  CommitInfo,
  MonthlyAutomationSettings,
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

function currentMonth(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function shiftMonth(monthStr: string, deltaMonths: number): string {
  const [year, month] = monthStr.split('-').map(Number)
  const d = new Date(year, month - 1 + deltaMonths, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function defaultMonthlyFileName(month: string): string {
  return `monthly-summary-${month}.md`
}

function App(): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<'summary' | 'slack'>('summary')
  const [summaryMode, setSummaryMode] = useState<'daily' | 'monthly'>('daily')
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

  const [batchExpanded, setBatchExpanded] = useState(false)
  const [batchStartDate, setBatchStartDate] = useState(today())
  const [batchEndDate, setBatchEndDate] = useState(today())
  const [batchRunning, setBatchRunning] = useState(false)
  const [batchProgress, setBatchProgress] = useState<BatchDailyProgress | null>(null)
  const [batchResult, setBatchResult] = useState<BatchDailyResult | null>(null)
  const [batchError, setBatchError] = useState<string | null>(null)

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

  const [monthlyMonth, setMonthlyMonth] = useState(currentMonth())
  const [monthlyFileDates, setMonthlyFileDates] = useState<string[]>([])
  const [monthlyExcludedFiles, setMonthlyExcludedFiles] = useState<string[]>([])
  const [monthlySummary, setMonthlySummary] = useState('')
  const [monthlyFileName, setMonthlyFileName] = useState('')
  const [monthlyLoading, setMonthlyLoading] = useState(false)
  const [monthlyError, setMonthlyError] = useState<string | null>(null)
  const [monthlySavedPath, setMonthlySavedPath] = useState<string | null>(null)
  const [monthlyNotionUploading, setMonthlyNotionUploading] = useState(false)
  const [monthlyNotionUrl, setMonthlyNotionUrl] = useState<string | null>(null)
  const [monthlyNotionError, setMonthlyNotionError] = useState<string | null>(null)
  const [monthlyAutomation, setMonthlyAutomation] = useState<MonthlyAutomationSettings>({
    enabled: false,
    time: '09:00'
  })
  const [monthlyLastRun, setMonthlyLastRun] = useState<AutomationLastRun | null>(null)
  const [monthlyRunningNow, setMonthlyRunningNow] = useState(false)
  const [monthlyAutomationExpanded, setMonthlyAutomationExpanded] = useState(false)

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
      setMonthlyAutomation(settings.monthlyAutomation)
      setMonthlyLastRun(settings.monthlyLastRun)
    })
    const unsubscribeAutomation = window.api.onAutomationCompleted(() => {
      window.api.settingsGet().then((settings) => setLastRun(settings.lastRun))
    })
    const unsubscribeSlack = window.api.onSlackCompleted(() => {
      window.api.settingsGet().then((settings) => setSlackLastRun(settings.slackLastRun))
    })
    const unsubscribeMonthly = window.api.onMonthlyCompleted(() => {
      window.api.settingsGet().then((settings) => setMonthlyLastRun(settings.monthlyLastRun))
    })
    const unsubscribeBatch = window.api.onBatchDailyProgress((progress) => {
      setBatchProgress(progress)
    })
    return () => {
      unsubscribeAutomation()
      unsubscribeSlack()
      unsubscribeMonthly()
      unsubscribeBatch()
    }
  }, [])

  // 정리를 생성하기 전에 그달 대상 파일이 뭔지 먼저 보여주기 위해, 월/폴더가 바뀔 때마다
  // 가볍게(내용은 안 읽고 파일명만) 미리 조회해둔다.
  useEffect(() => {
    let cancelled = false
    // 대상 폴더가 없으면 메인 프로세스가 빈 배열을 돌려준다.
    window.api.listMonthlyFiles({ month: monthlyMonth }).then((scan) => {
      if (cancelled) return
      setMonthlyFileDates(scan.included)
      setMonthlyExcludedFiles(scan.excluded)
    })
    return () => {
      cancelled = true
    }
  }, [monthlyMonth, outputDir])

  async function persistSettings(
    overrides: Partial<
      Pick<
        AppSettings,
        'repos' | 'outputDir' | 'language' | 'automation' | 'slackAutomation' | 'monthlyAutomation'
      >
    >
  ): Promise<void> {
    await window.api.settingsSave({
      repos: overrides.repos ?? repos,
      outputDir: overrides.outputDir ?? outputDir,
      language: overrides.language ?? language,
      automation: overrides.automation ?? automation,
      lastRun,
      slackAutomation: overrides.slackAutomation ?? slackAutomation,
      slackLastRun,
      monthlyAutomation: overrides.monthlyAutomation ?? monthlyAutomation,
      monthlyLastRun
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
        projects: summaryProjects,
        kind: 'daily'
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

  async function handleGenerateDailyRange(): Promise<void> {
    setBatchError(null)
    setBatchResult(null)
    setBatchProgress(null)
    setBatchRunning(true)
    try {
      const result = await window.api.generateDailyRange({
        startDate: batchStartDate,
        endDate: batchEndDate
      })
      setBatchResult(result)
    } catch (err) {
      setBatchError((err as Error).message)
    } finally {
      setBatchRunning(false)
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

  async function handleGenerateMonthlySummary(): Promise<void> {
    setMonthlyError(null)
    setMonthlySavedPath(null)
    setMonthlyNotionUrl(null)
    setMonthlyLoading(true)
    try {
      const result = await window.api.generateMonthlySummary({ month: monthlyMonth, language })
      setMonthlySummary(result)
      setMonthlyFileName(defaultMonthlyFileName(monthlyMonth))
    } catch (err) {
      setMonthlyError((err as Error).message)
    } finally {
      setMonthlyLoading(false)
    }
  }

  async function handleSaveMonthlySummary(): Promise<void> {
    if (!outputDir || !monthlyFileName || !monthlySummary) return
    setMonthlyError(null)
    try {
      const result = await window.api.saveMarkdown({
        outputDir,
        fileName: monthlyFileName,
        content: monthlySummary
      })
      setMonthlySavedPath(result.filePath)
    } catch (err) {
      setMonthlyError((err as Error).message)
    }
  }

  async function handleUploadMonthlyToNotion(): Promise<void> {
    if (!monthlySummary) return
    setMonthlyNotionError(null)
    setMonthlyNotionUrl(null)
    setMonthlyNotionUploading(true)
    try {
      const result = await window.api.notionUpload({
        title: `${monthlyMonth} 월간 요약`,
        // Notion date 속성은 "다음 달 1일"로 넣어서, 그 달이 끝난 뒤 정리됐다는 의미가
        // 드러나게 한다 (2024-08 정리 → 2024-09-01).
        date: `${shiftMonth(monthlyMonth, 1)}-01`,
        markdown: monthlySummary,
        kind: 'monthly'
      })
      setMonthlyNotionUrl(result.url)
    } catch (err) {
      setMonthlyNotionError((err as Error).message)
    } finally {
      setMonthlyNotionUploading(false)
    }
  }

  async function handleToggleMonthlyAutomation(): Promise<void> {
    const next = { ...monthlyAutomation, enabled: !monthlyAutomation.enabled }
    setMonthlyAutomation(next)
    await persistSettings({ monthlyAutomation: next })
  }

  async function handleChangeMonthlyAutomationTime(time: string): Promise<void> {
    const next = { ...monthlyAutomation, time }
    setMonthlyAutomation(next)
    await persistSettings({ monthlyAutomation: next })
  }

  async function handleRunMonthlyNow(): Promise<void> {
    setMonthlyRunningNow(true)
    try {
      const settings = await window.api.monthlyRunNow()
      setMonthlyLastRun(settings.monthlyLastRun)
    } finally {
      setMonthlyRunningNow(false)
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
          <div className="mode-switch">
            <label className="mode-option">
              <input
                type="radio"
                name="summaryMode"
                checked={summaryMode === 'daily'}
                onChange={() => setSummaryMode('daily')}
              />
              일일
            </label>
            <label className="mode-option">
              <input
                type="radio"
                name="summaryMode"
                checked={summaryMode === 'monthly'}
                onChange={() => setSummaryMode('monthly')}
              />
              월간
            </label>
          </div>

          {summaryMode === 'monthly' && (
            <>
              <section className="card">
                <button
                  className="collapsible-header"
                  onClick={() => setMonthlyAutomationExpanded((prev) => !prev)}
                >
                  <span>{monthlyAutomationExpanded ? '▾' : '▸'} 자동화 (매월 1일 자동 실행)</span>
                </button>
                {monthlyAutomationExpanded && (
                  <>
                    <p className="subtitle subtitle--gap">
                      아래 폴더에 저장된 일일 요약 파일들을 모아, 매월 1일 지정한 시간에 지난달치
                      월간 요약을 자동으로 생성해 저장합니다. <br />
                      수동으로 월간 요약 생성 버튼을 누를 때도 같은 폴더를 사용하며,{' '}
                      <strong>일일 자동화로 저장된 파일이 있어야 동작합니다.</strong> <br />
                      파일명이{' '}
                      <strong>
                        <code>commit-summary-YYYY-MM-DD.md</code> 형식인 파일만
                      </strong>{' '}
                      그달의 일일 요약으로 인식합니다. 이름을 바꿨거나 (1)처럼 번호가 붙은 파일은
                      제외됩니다.
                    </p>
                    <div className="row">
                      <button onClick={handleSelectOutputDir} disabled={busy}>
                        대상 폴더 선택
                      </button>
                      <span className="path-display">{outputDir ?? '선택된 폴더 없음'}</span>
                    </div>
                    <div className="row">
                      <label>
                        <input
                          type="checkbox"
                          checked={monthlyAutomation.enabled}
                          onChange={handleToggleMonthlyAutomation}
                        />
                        자동 생성 사용
                      </label>
                    </div>
                    <div className="row">
                      <label>실행 시간</label>
                      <input
                        type="time"
                        value={monthlyAutomation.time}
                        onChange={(e) => handleChangeMonthlyAutomationTime(e.target.value)}
                        disabled={!monthlyAutomation.enabled}
                      />
                    </div>
                    <div className="row">
                      <button onClick={handleRunMonthlyNow} disabled={monthlyRunningNow}>
                        {monthlyRunningNow ? '실행 중...' : '지금 실행'}
                      </button>
                    </div>
                    {monthlyLastRun && (
                      <div className={monthlyLastRun.success ? 'success-banner' : 'error-banner'}>
                        마지막 실행: {new Date(monthlyLastRun.ranAt).toLocaleString('ko-KR')} —{' '}
                        {monthlyLastRun.message}
                      </div>
                    )}
                  </>
                )}
              </section>

              <section className="card">
                <h2>1. 대상 월</h2>
                <div className="row">
                  <label>월</label>
                  <input
                    type="month"
                    value={monthlyMonth}
                    onChange={(e) => setMonthlyMonth(e.target.value)}
                  />
                  <button onClick={() => setMonthlyMonth((prev) => shiftMonth(prev, -1))}>
                    -1개월
                  </button>
                  <button onClick={() => setMonthlyMonth((prev) => shiftMonth(prev, 1))}>
                    +1개월
                  </button>
                </div>
                {outputDir && (
                  <div className="row">
                    {monthlyFileDates.length > 0 ? (
                      monthlyFileDates.map((d) => (
                        <span key={d} className="day-badge">
                          {d}
                        </span>
                      ))
                    ) : (
                      <span className="path-display">이 달에 저장된 일일 요약이 없습니다.</span>
                    )}
                  </div>
                )}
                {outputDir && monthlyExcludedFiles.length > 0 && (
                  <div className="row">
                    <label>제외됨</label>
                    {monthlyExcludedFiles.map((name) => (
                      <span key={name} className="day-badge day-badge--excluded">
                        {name}
                      </span>
                    ))}
                  </div>
                )}
                <div className="row">
                  <button
                    onClick={handleGenerateMonthlySummary}
                    disabled={monthlyLoading || !outputDir || monthlyFileDates.length === 0}
                  >
                    {monthlyLoading ? 'Claude로 요약 생성 중...' : '월간 요약 생성'}
                  </button>
                  {!outputDir && (
                    <span className="path-display">
                      (위 자동화 섹션에서 대상 폴더를 먼저 선택해주세요)
                    </span>
                  )}
                </div>
              </section>

              {monthlyError && <div className="error-banner">{monthlyError}</div>}

              {monthlySummary && (
                <>
                  <section className="card">
                    <h2>2. 요약 미리보기 (편집 가능)</h2>
                    <textarea
                      className="summary-textarea"
                      value={monthlySummary}
                      onChange={(e) => setMonthlySummary(e.target.value)}
                    />
                  </section>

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
                        value={monthlyFileName}
                        onChange={(e) => setMonthlyFileName(e.target.value)}
                      />
                      <button onClick={handleSaveMonthlySummary} disabled={!outputDir}>
                        마크다운으로 저장
                      </button>
                    </div>
                    {monthlySavedPath && (
                      <div className="success-banner">저장 완료: {monthlySavedPath}</div>
                    )}
                  </section>

                  <section className="card">
                    <h2>4. Notion 업로드</h2>
                    <div className="row">
                      <button
                        onClick={handleUploadMonthlyToNotion}
                        disabled={!notionConfigured || monthlyNotionUploading}
                      >
                        {monthlyNotionUploading ? '업로드 중...' : 'Notion에 업로드'}
                      </button>
                      {!notionConfigured && (
                        <span className="path-display">
                          (일일 자동화 섹션에서 Notion을 먼저 연결해주세요)
                        </span>
                      )}
                    </div>
                    {monthlyNotionError && <div className="error-banner">{monthlyNotionError}</div>}
                    {monthlyNotionUrl && (
                      <div className="success-banner">
                        업로드 완료:{' '}
                        <a href={monthlyNotionUrl} target="_blank" rel="noreferrer">
                          {monthlyNotionUrl}
                        </a>
                      </div>
                    )}
                  </section>
                </>
              )}
            </>
          )}

          {summaryMode === 'daily' && (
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

              <section className="card">
                <button
                  className="collapsible-header"
                  onClick={() => setBatchExpanded((prev) => !prev)}
                >
                  <span>{batchExpanded ? '▾' : '▸'} 기간 지정 일괄 생성</span>
                </button>
                {batchExpanded && (
                  <>
                    <p className="subtitle">
                      지정한 기간의 날짜를 하루씩 훑어서,{' '}
                      <strong>이미 파일이 있는 날짜는 건너뛰고</strong> 커밋이 있는 날만 일일 요약을
                      새로 생성해 저장합니다.{' '}
                      {notionConfigured &&
                        'Notion이 연결되어 있으면 생성되는 요약마다 함께 업로드합니다.'}
                    </p>
                    <div className="row">
                      <label>시작일</label>
                      <input
                        type="date"
                        value={batchStartDate}
                        onChange={(e) => setBatchStartDate(e.target.value)}
                        disabled={batchRunning}
                      />
                      <label>종료일</label>
                      <input
                        type="date"
                        value={batchEndDate}
                        onChange={(e) => setBatchEndDate(e.target.value)}
                        disabled={batchRunning}
                      />
                    </div>
                    <div className="row">
                      <button
                        onClick={handleGenerateDailyRange}
                        disabled={batchRunning || !outputDir || repos.length === 0}
                      >
                        {batchRunning ? '생성 중...' : '기간 지정 생성 시작'}
                      </button>
                      {!outputDir && (
                        <span className="path-display">(위에서 저장 폴더를 먼저 선택해주세요)</span>
                      )}
                    </div>
                    {batchRunning && batchProgress && (
                      <div className="success-banner">
                        ({batchProgress.index}/{batchProgress.total}) {batchProgress.date} —{' '}
                        {batchProgress.status === 'generated' && '생성 완료'}
                        {batchProgress.status === 'skipped-existing' && '기존 파일이 있어 건너뜀'}
                        {batchProgress.status === 'skipped-empty' && '커밋이 없어 건너뜀'}
                        {batchProgress.status === 'error' && `오류: ${batchProgress.message}`}
                      </div>
                    )}
                    {batchError && <div className="error-banner">{batchError}</div>}
                    {batchResult && (
                      <div className="success-banner">
                        완료 — 생성 {batchResult.generated.length}개, 기존 파일이라 건너뜀{' '}
                        {batchResult.skippedExisting.length}개, 커밋 없어 건너뜀{' '}
                        {batchResult.skippedNoCommits.length}개
                        {batchResult.errors.length > 0 && `, 오류 ${batchResult.errors.length}개`}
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
        </>
      )}
    </div>
  )
}

export default App
