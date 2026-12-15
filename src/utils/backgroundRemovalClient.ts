import type { RemovalProgress, RemovalRequest, RemovalResponse } from './backgroundRemovalProtocol'

const IDLE_MS = 60_000
const TIMEOUT_MS = 180_000
let worker: Worker | undefined
let idleTimer: ReturnType<typeof setTimeout> | undefined
let busy = false
let nextId = 0

export function removeBackgroundLocally(
  image: Blob,
  signal: AbortSignal,
  onProgress: (progress: RemovalProgress) => void,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason)
    if (busy) return reject(new Error('Ya hay una imagen en procesamiento.'))

    clearTimeout(idleTimer)
    const instance = worker ?? new Worker(new URL('../workers/backgroundRemoval.worker.ts', import.meta.url), { type: 'module' })
    worker = instance
    busy = true
    const id = ++nextId
    const timeout = setTimeout(() => fail(new Error('El procesamiento tardó demasiado.')), TIMEOUT_MS)

    function finish() {
      clearTimeout(timeout)
      signal.removeEventListener('abort', abort)
      instance.onmessage = null
      instance.onerror = null
      instance.onmessageerror = null
      busy = false
    }

    function fail(reason: unknown) {
      finish()
      instance.terminate()
      worker = undefined
      reject(reason)
    }

    function abort() { fail(signal.reason) }

    signal.addEventListener('abort', abort, { once: true })
    instance.onerror = instance.onmessageerror = () => fail(new Error('No se pudo iniciar el procesador local.'))
    instance.onmessage = ({ data }: MessageEvent<RemovalResponse>) => {
      if (data.id !== id) return
      if (data.type === 'progress') onProgress(data.progress)
      else if (data.type === 'error') fail(new Error(data.message))
      else {
        finish()
        idleTimer = setTimeout(() => {
          instance.terminate()
          worker = undefined
        }, IDLE_MS)
        resolve(data.image)
      }
    }

    try {
      instance.postMessage({ id, image } satisfies RemovalRequest)
    } catch (error) {
      fail(error)
    }
  })
}
