import js from '@eslint/js';
import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['**/dist/', '**/generated/', 'test-results/', 'playwright-report/'] },
  js.configs.recommended,
  ts.configs.strict,
);
