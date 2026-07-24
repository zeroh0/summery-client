import type { CommitInfo, GenerateSummaryPayload, RepoCommits } from '../shared/types'

function formatCommits(commits: CommitInfo[]): string {
  return commits
    .map((c) => {
      const indentedMessage = c.message.split('\n').join('\n  ')
      return `- ${c.date} | ${c.hash.slice(0, 7)} | ${c.author}\n  ${indentedMessage}`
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
Below are the git commits made on ${date}, grouped by project. Analyze these commits and write a well-organized markdown document for humans to read.

Requirements:
- Start with the title "# ${date} Commit Summary"
- Add one "## <project name>" section per project, in the given order
- Within each project's section, group its commits into meaningful subsections (Features, Fixes, Refactoring, Docs, etc.)
- Summarize what changed and why in concise sentences, appending each entry's commit hash as \`(hash)\`
- Write natural sentences instead of just listing raw commit messages
- Output markdown only, with no extra commentary or surrounding code block

Commits by project:
${repoSections}`
  }

  return `너는 여러 소프트웨어 프로젝트의 커밋 히스토리를 하나의 일일 요약 문서로 정리하는 어시스턴트야.
아래는 ${date}에 발생한 git 커밋 목록이고, 프로젝트별로 묶여 있어. 이 커밋들을 분석해서 사람이 읽기 좋은 마크다운 문서를 작성해줘.

요구사항:
- 최상단에 "# ${date} 커밋 요약" 제목을 넣어줘
- 각 프로젝트마다 "## <프로젝트 이름>" 섹션을 순서대로 하나씩 만들어줘
- 각 프로젝트 섹션 안에서는 커밋들을 의미 있는 단위(기능 추가, 버그 수정, 리팩터링, 문서 등)로 그룹핑해줘
- 각 항목은 무엇이 왜 바뀌었는지 간결한 문장으로 서술하고, 항목 끝에 커밋 해시를 \`(hash)\` 형태로 표기해줘
- 커밋 메시지를 그대로 나열하지 말고 자연스러운 문장으로 요약해줘
- 마크다운 본문만 출력하고, 다른 설명이나 코드블록으로 감싸지 마

프로젝트별 커밋 목록:
${repoSections}`
}
