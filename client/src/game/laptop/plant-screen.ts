const INITIAL_PHASE = { from: 0, label: 'preparando o deploy' } as const;

export const PLANT_PHASES = [
  { from: 0.85, label: 'quase lá' },
  { from: 0.5, label: 'subindo para produção' },
  { from: 0.25, label: 'ignorando os testes' },
  INITIAL_PHASE,
] as const;

const PLANT_LINES = [
  { from: 0, to: 0.28, text: '$ git push --force origin main' },
  { from: 0.28, to: 0.48, text: 'testes: pulados' },
  { from: 0.5, to: 0.82, text: 'deploy em produção...' },
  { from: 1, to: 1, text: 'prod caiu' },
] as const;

interface PlantScreen {
  readonly title: string;
  readonly lines: readonly string[];
  readonly fill: number;
  readonly label: (typeof PLANT_PHASES)[number]['label'];
}

function typedChars(text: string, progress: number): number {
  return Math.floor(text.length * progress);
}

export function plantScreen(scenarioTitle: string, progress: number): PlantScreen {
  const fill = Math.max(0, Math.min(1, progress || 0));
  const label = PLANT_PHASES.find(({ from }) => fill >= from)?.label ?? INITIAL_PHASE.label;
  const lines: string[] = [];
  for (const { from, to, text } of PLANT_LINES) {
    if (fill >= to) {
      lines.push(text);
      continue;
    }
    if (fill > from) {
      const count = typedChars(text, (fill - from) / (to - from));
      if (count > 0) lines.push(text.slice(0, count));
    }
    break;
  }
  return { title: scenarioTitle, lines, fill, label };
}
