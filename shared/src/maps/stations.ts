export const STATIONS = {
  base: { name: 'Rádio Quarentena', theme: 'Rádio da base' },
  servidores: { name: 'Rádio Ping', theme: 'Eletrônica de plantão' },
  forja: { name: 'Rádio da Forja', theme: 'Rock de oficina' },
  escritorio: { name: 'Rádio da Firma', theme: 'Instrumental de escritório' },
  shopping: { name: 'Rádio Valhalla', theme: 'Música ambiente de shopping' },
  'shopping-natal': { name: 'Rádio Valhalla Natal', theme: 'Clássicos de Natal no shopping' },
  'forja-vulcao': { name: 'Rádio do Vulcão', theme: 'Rock de oficina com lava' },
};

export type StationId = keyof typeof STATIONS;
