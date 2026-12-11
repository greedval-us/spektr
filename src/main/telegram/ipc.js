import { checkMainSender } from '../ipc.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';

export function registerTelegramIpc({ ipcMain, rendererUrl, getContents, telegram }) {
  const actions = ['state', 'restore', 'listSessions', 'listSessionErrors', 'connectSession', 'deleteSession', 'startLogin', 'answerLogin',
    'cancelLogin', 'setParticipation', 'listTargets', 'listSessionTargets', 'listSessionMemberships', 'getSessionMembership',
    'addTarget', 'addTargets', 'deleteTarget', 'retryTarget',
    'listCaptureScenarios', 'saveCaptureScenario', 'deleteCaptureScenario', 'getChatCapture', 'setChatCapture',
    'listRules', 'saveRule', 'importRules', 'deleteRule', 'saveCollection', 'deleteCollection', 'listMatches', 'openTelegramLink',
    'getMatchUnreadCount', 'markMatchesViewed',
    'previewSessionCleanup', 'cleanSession', 'getSessionCleanup'];
  for (const action of actions) {
    ipcMain.handle('spektr:telegram:' + action, async (event, input) => {
      checkMainSender(event, getContents(), rendererUrl);
      try {
        return { state: await telegram[action](input) };
      } catch (error) {
        return { error: error instanceof TelegramError ? error.message : telegramMessages.requestFailed };
      }
    });
  }
}
