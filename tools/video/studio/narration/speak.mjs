import { work } from '../work.mjs'
work()
// speaks every line of script.mjs into voice3/, only what changed. SAY fixes how the voices read foreign words (each spelling was checked with the recogniser)
import { BLOCKS, LINES, GAME } from './script.mjs'; import { execFileSync } from 'node:child_process'; import { readFileSync, writeFileSync, mkdirSync, existsSync, cpSync } from 'node:fs';
const SAY = [['Valhalla', 'Valrrala'], ['Rush', 'Râsh'], ['Svalinn Firewall', 'Sválin Fáier-uol'], ['ZupoCoin', 'Zupo Cóin'], ['Prod caiu', 'Pródi caiu'], ['branch', 'brântch'], ['abates', 'abátes'], ['dos bots', 'dos bóts'], ['P O', 'pê ó'], ['Konami', 'Konâmi'], ['acesa', 'aceza'], ['conversam', 'convérsam'], ['Bulldogs', 'Bulldógs'], ['no M e no N', 'no eme e no ene'], ['a tecla B', 'a tecla bê']];
const who = Object.fromEntries(BLOCKS.map(b => [b[0], b[2]])), NAME = { D: 'Daniel', M: 'Maria' }, say = s => SAY.reduce((x, [a, b]) => x.replaceAll(a, b), s);
const rows = [...LINES.map(([id, b, , text, v]) => [id, say(text), NAME[v ?? who[b]], (v ?? who[b]) === 'M' ? 1.16 : 1.12, 1]), ...GAME.map(([id, , , text, w]) => w === 'radio' ? [id, say(text), 'Daniel', 1.05, 1.1] : [id, say(text), 'Daniel', id.startsWith('gl') ? 1.2 : .95, .5])];
mkdirSync('voice3', { recursive: true }); const F = 'voice3/said.json', old = existsSync(F) ? JSON.parse(readFileSync(F, 'utf8')) : {}, todo = rows.filter(r => !existsSync('voice3/' + r[0] + '.wav') || JSON.stringify(old[r[0]]) !== JSON.stringify(r));
if (todo.length) { writeFileSync('voice3/rows.json', JSON.stringify(todo)); const w = p => execFileSync('wslpath', ['-w', p], { encoding: 'utf8' }).trim();
  execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', w(import.meta.dirname + '/tts2.ps1'), w('voice3/rows.json'), w('voice3')], { stdio: 'inherit' }); }
writeFileSync(F, JSON.stringify(Object.fromEntries(rows.map(r => [r[0], r])))); console.log('spoken', todo.length, 'of', rows.length, todo.map(r => r[0]).join(' '));
