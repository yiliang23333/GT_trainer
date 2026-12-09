import { expect, it } from 'vitest';
import { classifyMicError } from './microphone';

it('separates permission, device and support failures from other errors', () => {
  expect(classifyMicError(new DOMException('no', 'NotAllowedError'))).toBe('denied');
  expect(classifyMicError(new DOMException('none', 'NotFoundError'))).toBe('no-device');
  expect(classifyMicError(new DOMException('in use', 'NotReadableError'))).toBe('busy');
  expect(classifyMicError(Object.assign(new Error('x'), { name: 'UnsupportedError' }))).toBe('unsupported');
  expect(classifyMicError('boom')).toBe('error');
});
