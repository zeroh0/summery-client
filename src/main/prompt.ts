import type { CommitInfo, GenerateSummaryPayload, RepoCommits } from '../shared/types'
import type { DailySummaryFile } from './monthly'

function formatCommits(commits: CommitInfo[]): string {
  return commits
    .map((c) => {
      const indentedMessage = c.message.split('\n').join('\n  ')
      const diffBlock = c.diff ? `\n  \`\`\`diff\n${c.diff}\n  \`\`\`` : ''
      return `- ${c.date} | ${c.hash.slice(0, 7)} | ${c.author}\n  ${indentedMessage}${diffBlock}`
    })
    .join('\n')
}

function formatRepo(repo: RepoCommits): string {
  return `### ${repo.projectName}\n${formatCommits(repo.commits)}`
}

export function buildSummaryPrompt({ date, repos, language }: GenerateSummaryPayload): string {
  const repoSections = repos.map(formatRepo).join('\n\n')

  if (language === 'en') {
    return `You are an assistant that organizes commit history across several software projects into one daily summary.
Below are the git commits made on ${date}, grouped by project. Each commit includes its diff. Analyze these commits and write a well-organized markdown document for humans to read.

This document is meant to be read much later, as a record of what was worked on and why — the reader (the author, in the future) will have forgotten the details, so write for someone with no memory of this work.

Requirements:
- Start with the title "# ${date} Summary"
- Add one "## <project name>" section per project, in the given order
- Within each project's section, group its commits into meaningful subsections (Features, Fixes, Refactoring, Docs, etc.)
- Write each entry as a thorough explanation, not a one-line label: what problem or need prompted the change, what was actually done, why that approach was chosen (infer this from the commit message and diff whenever there's a hint), and any notable side effects, trade-offs, or things to watch out for. Append the commit hash as \`(hash)\` at the end of each entry.
- Write natural, detailed sentences instead of just listing raw commit messages — assume the reader remembers nothing about this work and needs enough context to fully reconstruct what happened
- For non-trivial changes, include a short fenced code block (\`\`\`lang) right under the relevant bullet showing only the key lines that illustrate the change — not the full diff. Skip this for trivial or purely textual changes.
- Output markdown only, with no extra commentary before/after, and don't wrap the entire response itself in a code fence (fenced code blocks for individual snippets inside the document are fine and expected)

Commits by project (with diffs):
${repoSections}`
  }

  return `너는 여러 소프트웨어 프로젝트의 커밋 히스토리를 하나의 일일 요약 문서로 정리하는 어시스턴트야.
아래는 ${date}에 발생한 git 커밋 목록이고, 프로젝트별로 묶여 있어. 각 커밋에는 diff가 함께 포함되어 있어. 이 커밋들을 분석해서 사람이 읽기 좋은 마크다운 문서를 작성해줘.

이 문서는 나중에, 시간이 한참 지난 뒤에 다시 읽는 걸 전제로 써야 해. 그때쯤이면 작성자 본인도 세부 내용을 다 잊어버린 상태일 테니, 아무것도 기억 못 하는 사람이 읽는다고 생각하고 써줘.

요구사항:
- 최상단에 "# ${date} 요약" 제목을 넣어줘
- 각 프로젝트마다 "## <프로젝트 이름>" 섹션을 순서대로 하나씩 만들어줘
- 각 프로젝트 섹션 안에서는 커밋들을 의미 있는 단위(기능 추가, 버그 수정, 리팩터링, 문서 등)로 그룹핑해줘
- 각 항목은 한 줄 요약이 아니라 충분히 자세하게 서술해줘: 어떤 문제나 필요 때문에 이 작업을 하게 됐는지, 실제로 무엇을 했는지, 왜 그런 방식을 선택했는지(커밋 메시지나 diff에 힌트가 있으면 반드시 반영), 그리고 특이사항이나 트레이드오프, 나중에 다시 볼 때 주의할 점이 있다면 함께 적어줘. 항목 끝에는 커밋 해시를 \`(hash)\` 형태로 표기해줘
- 커밋 메시지를 그대로 나열하지 말고, 이 작업을 전혀 기억 못 하는 사람도 상황을 온전히 재구성할 수 있을 만큼 맥락을 담아 자연스러운 문장으로 서술해줘
- 사소하지 않은 변경에는 해당 항목 바로 아래에 짧은 코드 블록(\`\`\`언어)으로 변경의 핵심을 보여주는 부분만 발췌해서 넣어줘. diff 전체를 그대로 붙여넣지 말고, 실제로 무엇이 바뀌었는지 보여주는 핵심 라인만 골라줘. 문서/설정 파일처럼 사소한 변경에는 코드 블록을 넣지 마
- 마크다운 본문만 출력하고, 다른 설명 없이, 응답 전체를 코드블록으로 감싸지는 마 (문서 안에서 변경 스니펫을 보여주는 코드 블록은 당연히 써도 돼)

프로젝트별 커밋 목록 (diff 포함):
${repoSections}`
}

// 상세 요약 문서와 별개로, Slack 알림용으로 훨씬 짧고 핵심만 담은 메시지를 만든다.
// diff/해시/코드블록 없이 Slack mrkdwn 문법으로 몇 초 안에 읽을 수 있는 분량을 요청한다.
export function buildSlackSummaryPrompt({ date, repos, language }: GenerateSummaryPayload): string {
  const repoSections = repos.map(formatRepo).join('\n\n')

  if (language === 'en') {
    return `You are an assistant that condenses a day's git commits across several projects into a short Slack notification message.
Below are the git commits made on ${date}, grouped by project. Each commit includes its diff.

Write a short Slack message (using Slack mrkdwn — *bold* for emphasis, "-" for bullets, no markdown headers, no code fences) that highlights only the key points a teammate would want to know at a glance.

Requirements:
- Start with one line: "*${date} Summary*"
- Add one "*<project name>*" line per project that had commits, followed by 1-3 bullet points covering only the most important changes — skip minor or trivial commits entirely
- Keep the whole message short enough to read in a few seconds; this is a notification, not documentation
- Do not include commit hashes, diffs, or code blocks
- Output the Slack message text only, with no extra commentary before/after

Commits by project (with diffs):
${repoSections}`
  }

  return `너는 여러 프로젝트의 하루 치 git 커밋을 짧은 슬랙 알림 메시지로 압축하는 어시스턴트야.
아래는 ${date}에 발생한 git 커밋 목록이고, 프로젝트별로 묶여 있어. 각 커밋에는 diff가 포함되어 있어.

표준 마크다운이 아니라 슬랙 mrkdwn 문법(강조는 *굵게*, 목록은 "-", 헤더 문법 없음, 코드블록 없음)으로, 동료가 훑어보고 바로 알 수 있는 핵심만 담은 아주 짧은 슬랙 메시지를 작성해줘.

요구사항:
- 첫 줄은 "*${date} 요약*"으로 시작해줘
- 커밋이 있었던 프로젝트마다 "*<프로젝트 이름>*" 한 줄을 쓰고, 그 아래 정말 핵심적인 변경만 1~3개 불릿으로 적어줘. 사소하거나 자잘한 커밋은 통째로 생략해도 돼
- 전체 메시지는 몇 초 안에 읽을 수 있을 만큼 짧게 유지해줘 — 이건 상세 문서가 아니라 알림이야
- 커밋 해시, diff, 코드블록은 넣지 마
- 슬랙 메시지 본문만 출력하고, 다른 설명은 하지 마

프로젝트별 커밋 목록 (diff 포함):
${repoSections}`
}

function formatDailySummary(daily: DailySummaryFile): string {
  return `--- ${daily.date} ---\n${daily.content}`
}

// 그날그날의 상세 요약(diff 포함)을 이미 다 만들어 두었으므로, 월간 요약은 커밋을 다시
// 훑지 않고 이 일일 요약 문서들만 재료로 삼아 한 달을 관통하는 흐름을 정리한다.
export function buildMonthlySummaryPrompt({
  month,
  dailySummaries,
  language
}: {
  month: string
  dailySummaries: DailySummaryFile[]
  language: 'ko' | 'en'
}): string {
  const dailySections = dailySummaries.map(formatDailySummary).join('\n\n')

  if (language === 'en') {
    return `You are an assistant that consolidates a month's worth of daily work-summary documents into one monthly digest.
Below are the daily summaries written during ${month}, each already a detailed record of that day's commits. Synthesize them into a higher-level monthly overview.

This document is meant to be read much later, as a record of what this month's work was about — the reader will have forgotten the day-to-day details, so focus on the throughline: what shipped, what changed direction, what took the most effort, and why.

Requirements:
- Start with the title "# ${month} Monthly Summary"
- Add one "## <project name>" section per project that appears across the daily summaries, in the order they first appear. Keep projects clearly separated — never blend work from different repos into the same paragraph or theme.
- Within each project's section, don't just concatenate the daily entries — group and consolidate related work across days into themes (e.g. "authentication rework", "onboarding flow"), describing what problem it addressed, what was ultimately delivered, and how it evolved over the month if relevant
- Give each theme its own "### <theme title>" heading (one level below the project's "##") instead of folding it into a bullet or a bolded lead-in — this is what visually separates the different threads of work within a project
- Within each project's section, order the "###" themes by how central they were to that project's month and lead with the most important one. For whichever theme was clearly the core work — the thing most of the month's effort in that project went toward — bold the heading text itself (e.g. "### **Authentication rework**").
- Flag themes that look large in scope based on the material available — spanning many days, recurring across multiple daily entries, or accompanied by unusually long/detailed explanations or many code snippets in the daily summaries — by appending "**(large-scale change)**" right after that theme's heading text. Only use this for work that clearly stands out this way; don't apply it to everything.
- Skip minor, repetitive, or purely mechanical entries (formatting, small fixes) unless they matter to the bigger picture
- Do not include commit hashes or code blocks — this is a higher-level digest, not a line-by-line record
- Write natural, detailed sentences that let someone who remembers nothing about this month reconstruct what happened and why
- Output markdown only, with no extra commentary before/after, and don't wrap the entire response itself in a code fence

Daily summaries for the month:
${dailySections}`
  }

  return `너는 한 달치 일일 작업 요약 문서들을 하나의 월간 요약 문서로 압축하는 어시스턴트야.
아래는 ${month} 동안 작성된 일일 요약들이고, 각각 그날 커밋에 대한 자세한 기록이야. 이걸 재료로 삼아 한 달을 관통하는 흐름을 정리해줘.

이 문서는 나중에, 시간이 한참 지난 뒤에 "이번 달엔 뭘 했더라"를 떠올리기 위해 읽는 걸 전제로 써야 해. 하루하루의 세부 내용은 다 잊어버린 상태일 테니, 한 달 전체를 관통하는 흐름 — 무엇을 완성했는지, 방향이 어떻게 바뀌었는지, 가장 공을 많이 들인 게 뭔지, 왜 그랬는지 — 위주로 써줘.

요구사항:
- 최상단에 "# ${month} 월간 요약" 제목을 넣어줘
- 일일 요약들에 등장하는 프로젝트마다 "## <프로젝트 이름>" 섹션을 처음 등장한 순서대로 하나씩 만들어줘. 프로젝트끼리는 절대 섞지 말고 명확히 구분해줘 — 다른 저장소의 작업을 같은 문단이나 주제로 묶지 마
- 각 프로젝트 섹션 안에서는 일일 항목을 그냥 이어 붙이지 말고, 여러 날에 걸친 관련 작업들을 주제 단위로 묶어서 정리해줘(예: "인증 로직 개편", "온보딩 플로우 개선"). 어떤 문제를 해결하려 했는지, 결과적으로 무엇이 만들어졌는지, 한 달 동안 어떻게 방향이 바뀌었는지(해당되면)를 서술해줘
- 각 주제는 문단이나 굵은 글씨로 시작하지 말고, 프로젝트의 "##"보다 한 단계 아래인 "### <주제 제목>" 제목을 따로 붙여줘 — 이게 한 프로젝트 안에서 서로 다른 작업 갈래를 시각적으로 구분해주는 역할이야
- 각 프로젝트 섹션 안에서 "###" 주제들은 그 프로젝트에서 차지하는 비중이 큰 순서로 배치하고, 가장 핵심적이었던 작업(그 프로젝트에서 한 달 동안 가장 공을 많이 들인 것)은 제목 텍스트 자체를 **굵게** 표시해줘(예: "### **인증 로직 개편**")
- 여러 날에 걸쳐 반복적으로 등장했거나, 일일 요약에서 유난히 설명이 길거나 코드 스니펫이 많았던 것처럼 자료상 변경 규모가 커 보이는 주제는 제목 텍스트 뒤에 "**(대규모 변경)**"을 붙여서 눈에 띄게 표시해줘. 이렇게 뚜렷이 두드러지는 경우에만 붙이고, 모든 항목에 남발하지는 마
- 사소하거나 반복적이거나 기계적인 항목(포맷팅, 자잘한 수정)은 큰 그림에 영향이 없으면 생략해도 돼
- 커밋 해시나 코드 블록은 넣지 마 — 이건 라인 단위 기록이 아니라 더 상위 레벨의 정리 문서야
- 이 한 달을 전혀 기억 못 하는 사람도 무슨 일이 있었고 왜 그랬는지 재구성할 수 있을 만큼 맥락을 담아 자연스러운 문장으로 써줘
- 마크다운 본문만 출력하고, 다른 설명 없이, 응답 전체를 코드블록으로 감싸지는 마

이번 달 일일 요약들:
${dailySections}`
}
