import { OverflowStage } from '@damn/shared';
import { expect, test } from 'vitest';
import { noticeOf } from './overflowNotice.js';

test('every stage of a well has its own notice', () => {
  const notices = Object.values(OverflowStage).map(noticeOf);
  expect(new Set(notices).size).toBe(notices.length);
  expect(noticeOf(OverflowStage.third)).toBe('The well overflows: wave 3 of 3');
});
