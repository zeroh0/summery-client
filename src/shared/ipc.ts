export const IPC = {
  selectRepo: 'dialog:selectRepo',
  selectOutputDir: 'dialog:selectOutputDir',
  getCommits: 'git:getCommits',
  generateSummary: 'claude:generateSummary',
  saveMarkdown: 'fs:saveMarkdown'
} as const
