import { expect, it } from 'vitest';
import { defaultBindings, rebind, parseBindings, pcMovement } from './controls';
it('uses remapped movement keys instead of the old PC keys', () => {
  const controls = defaultBindings(); rebind(controls.pc, 'forward', 'KeyZ');
  expect(pcMovement(new Set(['KeyZ']), controls.pc).y).toBe(1);
  expect(pcMovement(new Set(['KeyW']), controls.pc).y).toBe(0);
});
it('swaps conflicts without changing controller controls', () => {
  const controls = defaultBindings(); rebind(controls.pc, 'reload', 'KeyE');
  expect(controls.pc.reload).toBe('KeyE'); expect(controls.pc.use).toBe('KeyR');
  expect(controls.pad).toEqual(defaultBindings().pad);
});
it('remaps controller buttons independently and swaps duplicates', () => {
  const controls = defaultBindings(); rebind(controls.pad, 'fire', 2);
  expect(controls.pad.fire).toBe(2); expect(controls.pad.reload).toBe(7);
  expect(controls.pc).toEqual(defaultBindings().pc);
});
it('restores saved controls and ignores invalid values', () => {
  const controls = defaultBindings(); rebind(controls.pc, 'reload', 'KeyT'); rebind(controls.pad, 'fire', 5);
  expect(parseBindings(JSON.parse(JSON.stringify(controls)))).toEqual(controls);
  expect(parseBindings({pc:{reload:'Escape'},pad:{fire:99}})).toEqual(defaultBindings());
});
