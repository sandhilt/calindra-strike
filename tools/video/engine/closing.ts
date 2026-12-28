// A browser outlives a film that is interrupted or crashes, because neither runs a finally block. Whatever
// opens one says here how to close it. SIGKILL cannot be caught by anything.
const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const
const open = new Set<() => Promise<unknown>>()
const closeAll = () => Promise.allSettled([...open].map(close => close()))

async function interrupted(signal: NodeJS.Signals) {
  await closeAll()
  listen('off')
  process.kill(process.pid, signal)
}

async function crashed(error: unknown) {
  console.error(error)
  await closeAll()
  process.exit(1)
}

function listen(method: 'on' | 'off') {
  for (const signal of SIGNALS) process[method](signal, interrupted)
  process[method]('uncaughtException', crashed)
}

/** Runs `run` and then `close`, once: after success, a failure, a signal or an uncaught error. */
export async function closing(close: () => Promise<unknown>, run: () => Promise<void>) {
  let closed: Promise<unknown> | undefined
  const once = () => closed ??= close()
  if (!open.size) listen('on')
  open.add(once)
  try {
    await run()
  } finally {
    try {
      await once()
    } finally {
      open.delete(once)
      if (!open.size) listen('off')
    }
  }
}
