import { spawn } from 'child_process'
import os from 'os'

// GUI 앱으로 실행될 때는 로그인 셸의 PATH를 상속받지 못해 Homebrew 등으로
// 설치된 claude 바이너리를 못 찾는 경우가 있어 대표적인 설치 경로를 보조로 시도한다.
const FALLBACK_BIN_PATHS =
  process.platform === 'darwin' ? ['/opt/homebrew/bin/claude', '/usr/local/bin/claude'] : []

function runClaude(bin: string, prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, ['-p', '--output-format', 'text'], {
      cwd: os.tmpdir(),
      env: process.env
    })

    let stdout = ''
    let stderr = ''

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString()
    })
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString()
    })

    child.on('error', (err) => reject(err))
    child.on('close', (code) => {
      if (code === 0) {
        resolve(stdout.trim())
      } else {
        reject(new Error(stderr.trim() || `claude CLI가 코드 ${code}로 종료되었습니다.`))
      }
    })

    child.stdin.write(prompt)
    child.stdin.end()
  })
}

// 마크다운 본문만 요청해도 Claude가 응답 전체를 ```markdown 코드펜스로 감싸는 경우가 있어,
// 파일로 그대로 저장했을 때 펜스 문자가 남지 않도록 벗겨낸다.
// 문서 안에 diff 스니펫용 코드 블록이 섞여 있으면 outer fence를 제대로 못 닫고 끝내는
// 경우도 있어서, 시작/끝이 정확히 대칭인 경우뿐 아니라 "```markdown"으로 시작하기만 해도
// 첫 줄을 벗겨내고, 마지막 줄이 짝을 맞추는 "```"일 때만 추가로 벗겨낸다.
function stripOuterCodeFence(text: string): string {
  const lines = text.split('\n')
  const firstLine = lines[0]?.trim() ?? ''
  if (!/^```(markdown|md)?$/i.test(firstLine)) return text

  let end = lines.length
  const lastLine = lines[lines.length - 1]?.trim() ?? ''
  if (lastLine === '```') end -= 1

  return lines.slice(1, end).join('\n').trim()
}

export async function generateSummary(prompt: string): Promise<string> {
  try {
    const raw = await runClaude('claude', prompt)
    return stripOuterCodeFence(raw)
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code
    if (code === 'ENOENT') {
      for (const bin of FALLBACK_BIN_PATHS) {
        try {
          const raw = await runClaude(bin, prompt)
          return stripOuterCodeFence(raw)
        } catch {
          continue
        }
      }
      throw new Error(
        'claude CLI를 찾을 수 없습니다. Claude Code CLI가 설치되어 있고 PATH에 등록되어 있는지 확인하세요.'
      )
    }
    throw err
  }
}
