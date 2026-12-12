import { importText } from '../../resources/ruleImport.js';
import { parseRuleFile } from './parseRuleFile.js';

self.onmessage = async ({ data: file }) => {
  try { self.postMessage({ rules: await parseRuleFile(file) }); }
  catch (error) { self.postMessage({ error: error.message || importText.badFile }); }
};
