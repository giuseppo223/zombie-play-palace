export const ACTIONS = ['forward', 'back', 'left', 'right', 'sprint', 'fire', 'reload', 'use', 'ammo', 'heal', 'switch'] as const;
export type Action = typeof ACTIONS[number];
export const ACTION_LABELS: Record<Action, string> = { forward: 'Avanti', back: 'Indietro', left: 'Sinistra', right: 'Destra', sprint: 'Corri', fire: 'Spara', reload: 'Ricarica', use: 'Usa / compra', ammo: 'Compra munizioni', heal: 'Cura alla stazione', switch: 'Cambia arma' };
export const PAD_ACTIONS = ['fire', 'reload', 'use', 'ammo', 'heal', 'sprint', 'switch'] as const;
export const PAD_BUTTONS = ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3', '↑', '↓', '←', '→', 'Touchpad'];
export type Bindings = { pc: Record<Action, string>; pad: Record<typeof PAD_ACTIONS[number], number> };
export function defaultBindings(): Bindings {
  return { pc: { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', sprint: 'ShiftLeft', fire: 'Mouse0', reload: 'KeyR', use: 'KeyE', ammo: 'Digit1', heal: 'Digit2', switch: 'KeyQ' }, pad: { fire: 7, reload: 2, use: 0, ammo: 14, heal: 3, sprint: 10, switch: 4 } };
}
export const bindings = defaultBindings();
export function keyLabel(code: string) {
  const labels: Record<string, string> = { Mouse0: 'Mouse sinistro', Mouse1: 'Mouse centrale', Mouse2: 'Mouse destro', Space: 'Spazio', ShiftLeft: 'Shift sinistro', ShiftRight: 'Shift destro', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
  return labels[code] ?? code.replace(/^Key|^Digit/, '');
}
export function validKey(code: string) {
  return /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Control(Left|Right)|Alt(Left|Right)|Space|Enter|Tab|Backspace|Mouse[0-2])$/.test(code);
}
/** Swap duplicate assignments so one control never performs two actions. */
export function rebind<T extends string | number>(map: Record<string, T>, action: string, value: T) {
  const old = map[action];
  if (old === undefined) return;
  for (const key of Object.keys(map)) if (key !== action && map[key] === value) map[key] = old;
  map[action] = value;
}
export function parseBindings(value: unknown): Bindings {
  const result = defaultBindings();
  if (!value || typeof value !== 'object') return result;
  const raw = value as { pc?: Record<string, unknown>; pad?: Record<string, unknown> };
  for (const action of ACTIONS) {
    const code = raw.pc?.[action];
    if (typeof code === 'string' && validKey(code)) rebind(result.pc, action, code);
  }
  for (const action of PAD_ACTIONS) {
    const button = raw.pad?.[action];
    if (typeof button === 'number' && Number.isInteger(button) && button >= 0 && button < PAD_BUTTONS.length) rebind(result.pad, action, button);
  }
  return result;
}
export function pcMovement(keys: Set<string>, map = bindings.pc) {
  return { x: Number(keys.has(map.right)) - Number(keys.has(map.left)), y: Number(keys.has(map.forward)) - Number(keys.has(map.back)), sprint: keys.has(map.sprint) };
}
