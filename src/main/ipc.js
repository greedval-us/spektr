/** @param {Electron.IpcMainInvokeEvent} event @param {Electron.WebContents | undefined} contents @param {string} rendererUrl */
export function checkMainSender(event, contents, rendererUrl) {
  const frame = event.senderFrame;
  if (!contents || contents.isDestroyed() || event.sender !== contents ||
      !frame || frame !== contents.mainFrame || frame.url.split('#', 1)[0] !== rendererUrl) {
    throw new Error('Эта операция доступна только главному окну Spektr.');
  }
}
