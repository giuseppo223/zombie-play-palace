import { expect, it } from 'vitest';
import { performAction } from './control-actions';
import { useGame } from './store';
import { world } from './world';
it('shared reload action starts reloading for PC, controller and touch callers', () => {
 const previous = useGame.getState();
 const timer = world.reloadTimer;
 try {
  useGame.setState({ phase: 'playing', ammo: 0, reserve: 96, reloading: false });
  performAction('reload');
  expect(useGame.getState().reloading).toBe(true);
  expect(world.reloadTimer).toBe(useGame.getState().weaponDef().reload);
 } finally { useGame.setState(previous); world.reloadTimer = timer; }
});
