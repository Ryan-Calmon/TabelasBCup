import { expect, it } from 'vitest';
import { normalizePhone } from './phone';

it.each([
  ['(21) 99999-8888', '5521999998888'],
  ['+55 21 99999-8888', '5521999998888'],
  ['55 99999-8888', '5555999998888'],
  ['+972 50 123 4567', '972501234567'],
  ['', null],
  [null, null],
])('normaliza %s', (input, expected) => expect(normalizePhone(input)).toBe(expected));
