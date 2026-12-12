import { importText } from '../../resources/ruleImport.js';
import { parseRuleFile } from './parseRuleFile.js';

/** @param {MessageEvent<File>} event */
self.onmessage = async ({ data: file }) => {
  try { self.postMessage({ rules: await parseRuleFile(file) }); }
  catch (error) { self.postMessage({ error: error instanceof Error && error.message || importText.badFile }); }
};
