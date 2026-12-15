/// <reference lib="webworker" />

import { env, pipeline, RawImage } from '@huggingface/transformers'
import type { ImageSegmentationPipeline } from '@huggingface/transformers'
import type { RemovalRequest, RemovalResponse } from '../utils/backgroundRemovalProtocol'

const scope = self as unknown as DedicatedWorkerGlobalScope
const MODEL = 'onnx-community/ormbg-ONNX'
const REVISION = '034e2d884afbab897e10e78fc5bb566b29533fd6'
const MODEL_BYTES = 44_315_205
const MAX_PIXELS = 16_000_000
const MAX_SIDE = 4096
let segmenter: ImageSegmentationPipeline | undefined

env.allowLocalModels = false
// Avoid nested WASM threads and a dependency on cross-origin isolation.
if (env.backends.onnx.wasm) env.backends.onnx.wasm.numThreads = 1

function canvas2D(width: number, height: number) {
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas 2D unavailable')
  return { canvas, context }
}

scope.onmessage = async ({ data: { id, image } }: MessageEvent<RemovalRequest>) => {
  const send = (message: RemovalResponse) => scope.postMessage(message)
  let bitmap: ImageBitmap | undefined
  let message = 'No se pudo leer la imagen en el procesador local.'

  try {
    if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
      message = 'Este navegador no admite la eliminación de fondo local.'
      throw new Error(message)
    }
    bitmap = await createImageBitmap(image)
    const { width, height } = bitmap
    if (width * height > MAX_PIXELS || Math.max(width, height) > MAX_SIDE) {
      message = 'Para eliminar el fondo, la imagen no puede superar 4096 píxeles por lado ni 16 megapíxeles.'
      throw new Error(message)
    }

    if (!segmenter) {
      message = 'No se pudo preparar el modelo. Comprobá tu conexión e intentá de nuevo.'
      send({ id, type: 'progress', progress: { stage: 'loading' } })
      let lastPercent = -1
      segmenter = await pipeline('image-segmentation', MODEL, {
        device: 'wasm',
        dtype: 'q8',
        revision: REVISION,
        progress_callback: (event) => {
          if (!('file' in event) || !event.file.endsWith('/model_quantized.onnx')) return
          if (event.status === 'progress') {
            const percent = Math.min(99, Math.floor(100 * event.loaded / MODEL_BYTES))
            if (percent === lastPercent) return
            lastPercent = percent
            send({ id, type: 'progress', progress: { stage: 'loading', percent } })
          } else if (event.status === 'done') {
            send({ id, type: 'progress', progress: { stage: 'loading' } })
          }
        },
      })
    }

    message = 'No se pudo eliminar el fondo de esta imagen.'
    send({ id, type: 'progress', progress: { stage: 'processing' } })
    // Feed a bounded image to the model; only the mask is upscaled for the result.
    const ratio = Math.min(1, 1024 / Math.max(width, height))
    const sampleWidth = Math.max(1, Math.round(width * ratio))
    const sampleHeight = Math.max(1, Math.round(height * ratio))
    const sample = canvas2D(sampleWidth, sampleHeight)
    sample.context.drawImage(bitmap, 0, 0, sampleWidth, sampleHeight)
    const pixels = sample.context.getImageData(0, 0, sampleWidth, sampleHeight)
    const [{ mask } = {}] = await segmenter(new RawImage(pixels.data, sampleWidth, sampleHeight, 4))
    if (!mask || mask.channels !== 1) throw new Error('Invalid model mask')

    const maskCanvas = canvas2D(mask.width, mask.height)
    const maskPixels = maskCanvas.context.createImageData(mask.width, mask.height)
    for (let i = 0; i < mask.data.length; i++) maskPixels.data[i * 4 + 3] = mask.data[i]!
    maskCanvas.context.putImageData(maskPixels, 0, 0)

    // Intersect the model mask with any transparency already in the source.
    const output = canvas2D(width, height)
    output.context.drawImage(bitmap, 0, 0)
    output.context.globalCompositeOperation = 'destination-in'
    output.context.drawImage(maskCanvas.canvas, 0, 0, width, height)
    send({ id, type: 'result', image: await output.canvas.convertToBlob({ type: 'image/png' }) })
  } catch (error) {
    console.error('Local background removal failed:', error)
    send({ id, type: 'error', message })
  } finally {
    bitmap?.close()
  }
}
