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

Requirements:
- Start with the title "# ${date} Commit Summary"
- Add one "## <project name>" section per project, in the given order
- Within each project's section, group its commits into meaningful subsections (Features, Fixes, Refactoring, Docs, etc.)
- Summarize what changed and why in concise sentences, appending each entry's commit hash as \`(hash)\`
- Write natural sentences instead of just listing raw commit messages
- For non-trivial changes, include a short fenced code block (\`\`\`lang) right under the relevant bullet showing only the key lines that illustrate the change — not the full diff. Skip this for trivial or purely textual changes.
- Output markdown only, with no extra commentary before/after, and don't wrap the entire response itself in a code fence (fenced code blocks for individual snippets inside the document are fine and expected)

Commits by project (with diffs):
${repoSections}`
  }

  return `너는 여러 소프트웨어 프로젝트의 커밋 히스토리를 하나의 일일 요약 문서로 정리하는 어시스턴트야.
아래는 ${date}에 발생한 git 커밋 목록이고, 프로젝트별로 묶여 있어. 각 커밋에는 diff가 함께 포함되어 있어. 이 커밋들을 분석해서 사람이 읽기 좋은 마크다운 문서를 작성해줘.

요구사항:
- 최상단에 "# ${date} 커밋 요약" 제목을 넣어줘
- 각 프로젝트마다 "## <프로젝트 이름>" 섹션을 순서대로 하나씩 만들어줘
- 각 프로젝트 섹션 안에서는 커밋들을 의미 있는 단위(기능 추가, 버그 수정, 리팩터링, 문서 등)로 그룹핑해줘
- 각 항목은 무엇이 왜 바뀌었는지 간결한 문장으로 서술하고, 항목 끝에 커밋 해시를 \`(hash)\` 형태로 표기해줘
- 커밋 메시지를 그대로 나열하지 말고 자연스러운 문장으로 요약해줘
- 사소하지 않은 변경에는 해당 항목 바로 아래에 짧은 코드 블록(\`\`\`언어)으로 변경의 핵심을 보여주는 부분만 발췌해서 넣어줘. diff 전체를 그대로 붙여넣지 말고, 실제로 무엇이 바뀌었는지 보여주는 핵심 라인만 골라줘. 문서/설정 파일처럼 사소한 변경에는 코드 블록을 넣지 마
- 마크다운 본문만 출력하고, 다른 설명 없이, 응답 전체를 코드블록으로 감싸지는 마 (문서 안에서 변경 스니펫을 보여주는 코드 블록은 당연히 써도 돼)

프로젝트별 커밋 목록 (diff 포함):
${repoSections}`
}
