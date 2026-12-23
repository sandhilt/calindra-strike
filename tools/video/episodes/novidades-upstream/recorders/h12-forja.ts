import { readFileSync, writeFileSync } from 'node:fs'
import { out } from './record.ts'

// Keep the same action but remove the blizzard for these camera angles.
const rows: [number, string][] = JSON.parse(readFileSync(out + '/match-carrapeta.json', 'utf8'))
for (const row of rows) {
  const message = JSON.parse(row[1])
  if (message.match) {
    message.match.weatherSeed = 9
    row[1] = JSON.stringify(message)
  }
}
writeFileSync(out + '/match-h12-forja.json', JSON.stringify(rows))
