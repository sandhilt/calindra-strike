export declare function agenda(blocks: {id: string; start: number; end: number}[], music: {
  from: number; to: number; file: string; station?: string; style?: string
}[], lines: {
  id: string; at: number
}[]): (time: number) => string
