import { resolve } from 'node:path'

export function mediaRoot(override?: string) {
  return resolve(import.meta.dirname, override || '../out/studio')
}

export const media = mediaRoot(process.env.VIDEO_STUDIO_MEDIA)
if (import.meta.main) console.log(media)
