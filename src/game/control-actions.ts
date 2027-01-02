import { useGame } from './store';
import { useUi } from './ui-store';
import { world } from './world';
import type { Action } from './controls';
export function performAction(action: Action) {
  const g = useGame.getState();
  if (g.phase !== 'playing') return;
  if (action === 'switch') { g.switchWeapon(); return; }
  if (action === 'reload' && !g.weaponDef().melee && !g.reloading && g.ammo < g.weaponDef().mag && g.reserve > 0) {
    g.setReloading(true); world.reloadTimer = g.weaponDef().reload;
  }
  const { zone, perk, gate } = useUi.getState();
  if (zone === 'station') {
    if (action === 'ammo') g.buyAmmo();
    if (action === 'heal') g.buyHeal();
  } else if (action === 'use' || action === 'ammo') {
    if (zone === 'box') g.buyBox();
    if (zone === 'perks' && perk) g.buyPerk(perk);
    if (zone === 'gate' && gate >= 0) g.openGate(gate);
    if (zone === 'pap') g.buyPap();
  }
}
