export const IPC = {
  selectRepo: 'dialog:selectRepo',
  selectOutputDir: 'dialog:selectOutputDir',
  getCommits: 'git:getCommits',
  generateSummary: 'claude:generateSummary',
  saveMarkdown: 'fs:saveMarkdown',
  notionGetSettings: 'notion:getSettings',
  notionSaveSettings: 'notion:saveSettings',
  notionUpload: 'notion:upload',
  settingsGet: 'settings:get',
  settingsSave: 'settings:save',
  automationRunNow: 'automation:runNow',
  automationCompleted: 'automation:completed',
  slackGetSettings: 'slack:getSettings',
  slackSaveSettings: 'slack:saveSettings',
  slackRunNow: 'slack:runNow',
  slackCompleted: 'slack:completed'
} as const
