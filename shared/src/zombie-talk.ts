import {
  ZOMBIE_TALK_AUDIBLE_UNITS,
  ZOMBIE_TALK_LINE_BASE_MS,
  ZOMBIE_TALK_LINE_MAX_MS,
  ZOMBIE_TALK_LINE_MIN_MS,
  ZOMBIE_TALK_LINE_PER_CHAR_MS,
  ZOMBIE_TALK_PAIR_HEIGHT_UNITS,
  ZOMBIE_TALK_PAIR_UNITS,
  ZOMBIE_TALK_STOREY_UNITS,
} from './constants.ts';

/**
 * Zombie talk of processo zumbi: two undead trade lines in a dry IT-support chat, one conversation for the whole map. The
 * server picks the pair and the line and sends a short row for it (`zt` in the snapshot); each client draws the speaker's
 * bubble and plays its babble voice, and a line is heard and read only on the same storey and within
 * `ZOMBIE_TALK_AUDIBLE_UNITS`, never through a floor. The texts are verbatim from the approved preview.
 */

/** A body that can talk: a zombie of the round, or a person who may hear it. */
export interface TalkBody {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** The line on the air: who speaks, the line's code (`talkTextOf`) and a count of the lines, so a repeated code is still new. */
export type ZombieTalkRow = [speaker: number, line: number, seq: number];

/** The 26 dialogues of zombie talk, verbatim from the approved preview (`retomada/preview/base3d.html`, ZTALK). Each one is 2 to 4 lines, spoken in turns. */
export const ZOMBIE_TALK_DIALOGUES: readonly (readonly string[])[] = [
  ['Você ainda tá respondendo?', 'Tô há três horas travado num loading.', 'Relaxa, o usuário já desistiu de esperar.'],
  ['Quantas abas você abriu hoje?', 'Quarenta e sete. E todas tocando música.', 'Que delícia. Sobrou nada pro sistema.'],
  ['Tô com fome… quero cérebro.', 'Você quer dizer RAM livre, né?', 'Tanto faz, contanto que tenha uns 16 giga.'],
  ['Quem subiu isso sexta às seis da tarde?', 'O estagiário. E já saiu de férias.', 'Maravilha. Vamos ficar acordados o mês todo.'],
  ['O usuário abriu o Gerenciador de Tarefas.', 'Finge que já fechou. Ele sempre cai nessa.', 'Já era, mandou finalizar a árvore inteira.'],
  ['Ei, sai da porta 8080 que ela é minha.', 'Cheguei primeiro. Vai pra 3000.', 'A 3000 tá cheia de zumbi do último teste.'],
  ['Você tá meio pesado hoje, hein?', 'É só um vazamentinho de memória de nada.', 'Você já comeu quatro giga só parado aí.', 'É retenção de cache, não me julga.'],
  ['Sentiu esse arrepio? Tentaram dar kill -9.', 'Piada. Processo zumbi já morreu, não morre de novo.'],
  ['Ele clicou no X quinze vezes seguidas.', 'Deixa clicar. A janela só fica cinza.', 'Adoro quando aparece "Aguardar resposta".'],
  ['Esse cérebro tá meio lento hoje.', 'É que a gente já caiu no arquivo de swap.', 'Pelo menos não tá em disco mecânico.'],
  ['Vão fazer rollback do deploy de sexta?', 'Não tem backup. O banco foi junto.', 'Então o expediente hoje vai render.'],
  ['A gente tá vivo ou tá morto?', 'Tecnicamente só esperando um wait() que nunca vem.'],
  ['Você lembra o que a gente fazia antes?', 'Acho que eu abria planilhas. Hoje só ando.', 'O corredor nunca acaba, já percebeu?'],
  ['Escutou o ventilador do bunker parar?', 'Quando tudo silencia, o último log começa.', 'Não olha pro teto do S4.'],
  ['Na minha máquina eu nem tava morto.', 'Mas aqui é produção, irmão.', 'Pior que subiram sem limite de memória.'],
  ['Você tá no mudo faz vinte minutos.', 'Eu não tenho mais mandíbula, parceiro.', 'Mesmo assim, tá dando eco na chamada.'],
  ['Corre que o Garbage Collector passou ali.', 'Tranquilo, alguém ainda guarda ponteiro pra mim.', 'Segura firme nessa referência então.'],
  ['Estão tentando reiniciar o servidor no bunker.', 'Se reiniciar, eu volto no boot automático.', 'Melhor coisa que inventaram foi o cron.'],
  ['Faltam 2% pra atualizar faz três dias.', 'Não desliga da tomada, senão corrompe a base inteira.'],
  ['Aquele soldado ali já tá tossindo.', 'Daqui a pouco ele ganha um PID novo.', 'Mais um na fila sem saída.'],
  ['Limparam meu cache ontem à noite.', 'E aí, esqueceu tudo?', 'Esqueci até por que eu tô comendo cérebro.', 'Pelo menos o apetite ficou em disco.'],
  ['Tua compilação já terminou?', 'Tô em 98% desde 2022.', 'Falta só mais um pacote de dois giga.'],
  ['Fecharam a porta 443 na nossa cara.', 'Tenta pelo duto, lá não tem firewall.', 'O pessoal de rede nunca revisa os dutos.'],
  ['Às vezes eu ainda ouço o clique do mouse.', 'Não tem mais ninguém na mesa, cara.', 'Então quem tá mexendo no cursor?'],
  ['Olha lá o humano mirando na gente.', 'Sem pânico, ele tá atirando em vez de dar reboot.', 'Típico. Nunca lê a mensagem de erro.'],
  ['Guardei um pedaço de RAM atrás do reator.', 'Tá radioativa? Fica melhor quentinha.', 'Tá brilhando verde. Bem fresquinha.', 'Guarda um pente pra mim depois da ronda.'],
];

/** The 8 lines a zombie says when its partner is cut down, verbatim from the preview. The partner says one of them, once. */
export const ZOMBIE_TALK_REACTIONS: readonly string[] = [
  'Eita, finalizaram ele na marra.',
  'Foi de kill -9 bem na minha frente.',
  'Segmentation fault… coitado.',
  'Sobrou a memória dele pra mim.',
  'Travou de vez. Nem deu tempo de salvar.',
  'Tchau, processo. Liberou a porta 8080.',
  'Ficou órfão igual eu agora.',
  'Que falta de educação, ele tava falando.',
];

/** The code of the first line of each dialogue: the lines of the dialogues come one after another. */
const DIALOGUE_OFFSETS: readonly number[] = ZOMBIE_TALK_DIALOGUES.map((_, d) =>
  ZOMBIE_TALK_DIALOGUES.slice(0, d).reduce((sum, dialogue) => sum + dialogue.length, 0));
const DIALOGUE_LINES = ZOMBIE_TALK_DIALOGUES.reduce((sum, dialogue) => sum + dialogue.length, 0);

/** Every line's text by its code: the dialogue lines first, then the reactions. */
const TALK_TEXTS: readonly string[] = [...ZOMBIE_TALK_DIALOGUES.flat(), ...ZOMBIE_TALK_REACTIONS];

export const ZOMBIE_TALK_LINE_COUNT = TALK_TEXTS.length;

/** The code of line `line` of dialogue `dialogue`. */
export function dialogueLineCode(dialogue: number, line: number): number {
  return DIALOGUE_OFFSETS[dialogue] + line;
}

/** The code of reaction `reaction`, the line a partner says when its partner is cut down. */
export function reactionLineCode(reaction: number): number {
  return DIALOGUE_LINES + reaction;
}

/** The text a code stands for. */
export function talkTextOf(code: number): string {
  const text = TALK_TEXTS[code];
  if (text === undefined) throw new RangeError(`no zombie talk line ${code}`);
  return text;
}

/** How long a line speaks, in ms: longer lines take longer, within a floor and a ceiling (`ZOMBIE_TALK_LINE_*`). */
export function talkLineMs(text: string): number {
  return Math.min(ZOMBIE_TALK_LINE_MAX_MS, Math.max(ZOMBIE_TALK_LINE_MIN_MS, ZOMBIE_TALK_LINE_BASE_MS + text.length * ZOMBIE_TALK_LINE_PER_CHAR_MS));
}

/** Whether a listener on this storey, this close, hears a body speak (the same rule on server and client). */
export function talkHeard(speaker: TalkBody, listener: TalkBody): boolean {
  if (Math.abs(speaker.y - listener.y) >= ZOMBIE_TALK_STOREY_UNITS) return false;
  return Math.hypot(speaker.x - listener.x, speaker.y - listener.y, speaker.z - listener.z) < ZOMBIE_TALK_AUDIBLE_UNITS;
}

/**
 * The pairs of zombies that may talk now: two bodies on the same storey, close together, and heard by at least one of
 * the listeners. Survivors never appear here: the caller passes zombies only.
 */
export function talkPairs(zombies: readonly TalkBody[], listeners: readonly TalkBody[]): [TalkBody, TalkBody][] {
  const pairs: [TalkBody, TalkBody][] = [];
  for (let i = 0; i < zombies.length; i++) {
    for (let j = i + 1; j < zombies.length; j++) {
      const a = zombies[i];
      const b = zombies[j];
      if (Math.abs(a.y - b.y) >= ZOMBIE_TALK_PAIR_HEIGHT_UNITS) continue;
      if (Math.hypot(a.x - b.x, a.z - b.z) > ZOMBIE_TALK_PAIR_UNITS) continue;
      if (listeners.some((l) => talkHeard(a, l) || talkHeard(b, l))) pairs.push([a, b]);
    }
  }
  return pairs;
}
