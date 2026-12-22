import { expect, it } from 'vitest';
import { shuffle } from '../shuffle';

it('mantém as mesmas duplas sem mexer na lista original', () => {
  const original = [1, 2, 3, 4, 5];
  const result = shuffle(original);
  expect([...result].sort()).toEqual([1, 2, 3, 4, 5]);
  expect(original).toEqual([1, 2, 3, 4, 5]);
});

it('dá a toda dupla a mesma chance em cada posição', () => {
  const size = 9;
  const runs = 45000;
  const last = Array(size).fill(0);
  for (let i = 0; i < runs; i++) last[shuffle([...Array(size).keys()])[size - 1]]++;
  last.forEach((count) => expect(Math.abs(count / runs - 1 / size)).toBeLessThan(0.01));
});
