import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { ACTIONS, ACTION_LABELS, PAD_ACTIONS, PAD_BUTTONS, bindings, defaultBindings, rebind, keyLabel, validKey, type Action } from './controls';
export function ControlSettings({ onChange }: { onChange: () => void }) {
  const [mode, setMode] = useState<'pc' | 'pad'>('pc');
  const [waiting, setWaiting] = useState<Action | null>(null);
  const [, redraw] = useState(0);
  const [notice, setNotice] = useState('');
  const save = () => {
    try { localStorage.setItem('zombie-controls', JSON.stringify(bindings)); } catch { /* Session preferences still apply. */ }
    redraw(n => n + 1); onChange();
  };
  useEffect(() => {
    if (!waiting) return;
    const assign = (code: string) => {
      if (!validKey(code)) { setNotice('Scegli una lettera, un numero, una freccia o un tasto modificatore.'); return; }
      rebind(bindings.pc, waiting, code); save(); setWaiting(null); setNotice('Comando salvato. I comandi duplicati vengono scambiati.');
    };
    const key = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); if (e.code === 'Escape') setWaiting(null); else assign(e.code); };
    const mouse = (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); assign(`Mouse${e.button}`); };
    window.addEventListener('keydown', key, true);
    if (waiting === 'fire') window.addEventListener('mousedown', mouse, true);
    return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('mousedown', mouse, true); };
  }, [waiting]);
  return <section className="space-y-3 border-t border-border pt-4">
    <h3 className="font-hud text-lg">Personalizza comandi</h3>
    <div className="grid grid-cols-2 gap-2">
      <Button variant={mode === 'pc' ? 'default' : 'outline'} aria-pressed={mode === 'pc'} onClick={() => { setMode('pc'); setWaiting(null); }}>PC</Button>
      <Button variant={mode === 'pad' ? 'default' : 'outline'} aria-pressed={mode === 'pad'} onClick={() => { setMode('pad'); setWaiting(null); }}>Controller</Button>
    </div>
    <p className="text-xs text-muted-foreground">{mode === 'pc' ? 'Seleziona un comando e premi il nuovo tasto. Per Spara puoi anche cliccare un pulsante del mouse. Esc annulla.' : 'Scegli il pulsante PlayStation per ogni azione. Stick sinistro: movimento; stick destro: visuale.'} Un comando già usato viene scambiato, senza doppie azioni.</p>
    <div className="space-y-2">{mode === 'pc' ? ACTIONS.map(action => <div key={action} className="grid grid-cols-[minmax(0,1fr)_150px] items-center gap-2 text-sm">
      <span>{ACTION_LABELS[action]}</span><Button variant="outline" className="h-10 text-xs" aria-label={`Modifica ${ACTION_LABELS[action]} PC`} onClick={() => { setWaiting(action); setNotice(''); }}>{waiting === action ? 'Premi un tasto…' : keyLabel(bindings.pc[action])}</Button>
    </div>) : PAD_ACTIONS.map(action => <div key={action} className="grid grid-cols-[minmax(0,1fr)_120px] items-center gap-2 text-sm">
      <span>{ACTION_LABELS[action]}</span><Select value={String(bindings.pad[action])} onValueChange={value => { rebind(bindings.pad, action, Number(value)); save(); setNotice('Comando salvato.'); }}><SelectTrigger aria-label={`Pulsante ${ACTION_LABELS[action]} controller`}><SelectValue /></SelectTrigger><SelectContent>{PAD_BUTTONS.map((name, index) => <SelectItem key={index} value={String(index)}>{name}</SelectItem>)}</SelectContent></Select>
    </div>)}</div>
    <p role="status" className="text-xs text-accent">{notice}</p>
    <Button variant="outline" className="w-full" onClick={() => { const defaults = defaultBindings(); Object.assign(bindings[mode], defaults[mode]); setWaiting(null); save(); setNotice('Comandi predefiniti ripristinati.'); }}>Ripristina comandi {mode === 'pc' ? 'PC' : 'controller'}</Button>
  </section>;
}
