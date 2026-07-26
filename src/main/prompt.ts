import type { CommitInfo, GenerateSummaryPayload, RepoCommits } from '../shared/types'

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
