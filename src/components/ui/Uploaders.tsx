import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { LoaderCircle, Sparkles, Upload, X, Image as ImageIcon } from 'lucide-react'
import { useStore } from '../../store/useStore'
import { SECTOR_LABELS } from '../../types'
import type { Sector } from '../../types'
import { removeBackgroundLocally } from '../../utils/backgroundRemovalClient'
import type { RemovalProgress } from '../../utils/backgroundRemovalProtocol'

interface UploadersProps {
  sector: Sector
}

interface PendingUpload {
  file: File
  originalImage: string
  processedImage: string | null
  imageWidth: number
  imageHeight: number
  error: string | null
  progress: RemovalProgress | null
}

function readDataUrl(image: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'))
    reader.readAsDataURL(image)
  })
}

const MAX_DECALS_PER_SECTOR: Record<Sector, number> = {
  body_front: 2,
  body_back: 2,
  sleeve_left: 1,
  sleeve_right: 1,
}

export function Uploaders({ sector }: UploadersProps) {
  const addDecal = useStore((s) => s.addDecal)
  const removeDecal = useStore((s) => s.removeDecal)
  const setSelectedDecalIndex = useStore((s) => s.setSelectedDecalIndex)
  const selectedDecalIndex = useStore((s) => s.selectedDecalIndex[sector])
  const existingDecals = useStore((s) => s.decals[sector])
  const inputRef = useRef<HTMLInputElement>(null)
  const inputId = useId()
  const uploadVersion = useRef(0)
  const removal = useRef<AbortController | null>(null)
  const [isDragOver, setIsDragOver] = useState(false)
  const [pendingUpload, setPendingUpload] = useState<PendingUpload | null>(null)

  useEffect(() => () => {
    uploadVersion.current++
    removal.current?.abort()
  }, [])

  const closeUpload = () => {
    uploadVersion.current++
    removal.current?.abort()
    removal.current = null
    setPendingUpload(null)
  }

  const readImageDimensions = (file: File) =>
    new Promise<{ width: number; height: number }>((resolve, reject) => {
      const imageUrl = URL.createObjectURL(file)
      const image = new Image()

      image.onload = () => {
        resolve({ width: image.naturalWidth, height: image.naturalHeight })
        URL.revokeObjectURL(imageUrl)
      }

      image.onerror = () => {
        reject(new Error('No se pudo leer el tamaño de la imagen.'))
        URL.revokeObjectURL(imageUrl)
      }

      image.src = imageUrl
    })

  const handleFile = async (file: File) => {
    const allowed = ['image/png', 'image/jpeg', 'image/webp']
    if (!allowed.includes(file.type)) {
      alert('Usá imágenes PNG, JPEG o WebP.')
      return
    }
    if (file.size > 4 * 1024 * 1024) {
      alert('El tamaño máximo es 4 MB.')
      return
    }

    closeUpload()
    const version = uploadVersion.current
    try {
      const [{ width, height }, originalImage] = await Promise.all([readImageDimensions(file), readDataUrl(file)])
      if (uploadVersion.current !== version) return
      setPendingUpload({ file, originalImage, processedImage: null, imageWidth: width, imageHeight: height, error: null, progress: null })
    } catch (error) {
      if (uploadVersion.current === version) {
        alert(error instanceof Error ? error.message : 'No se pudo procesar la imagen.')
      }
    }
  }

  const buildProcessedFileName = (fileName: string): string => {
    const dotIndex = fileName.lastIndexOf('.')
    const baseName = dotIndex >= 0 ? fileName.slice(0, dotIndex) : fileName
    return `${baseName}-no-bg.png`
  }

  const finalizeUpload = (imageVariant: 'original' | 'processed') => {
    if (!pendingUpload) return

    addDecal({
      sector,
      originalImage: pendingUpload.originalImage,
      processedImage: pendingUpload.processedImage,
      selectedImage: imageVariant,
      originalFileName: pendingUpload.file.name,
      processedFileName: pendingUpload.processedImage ? buildProcessedFileName(pendingUpload.file.name) : null,
      imageWidth: pendingUpload.imageWidth,
      imageHeight: pendingUpload.imageHeight,
    })
    closeUpload()
  }

  const handleRemoveBackground = async () => {
    if (!pendingUpload || removal.current || pendingUpload.processedImage) return
    const controller = new AbortController()
    removal.current = controller
    const update = (patch: Partial<PendingUpload>) => {
      if (controller.signal.aborted) return
      setPendingUpload((current) => current?.file === pendingUpload.file ? { ...current, ...patch } : current)
    }
    update({ progress: { stage: 'loading' }, error: null })

    try {
      const result = await removeBackgroundLocally(pendingUpload.file, controller.signal, (progress) => update({ progress }))
      if (!controller.signal.aborted) update({ processedImage: await readDataUrl(result), progress: null })
    } catch (error) {
      update({
        progress: null,
        error: error instanceof Error ? error.message : 'No está disponible la eliminación de fondo en este momento.',
      })
    } finally {
      if (removal.current === controller) removal.current = null
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) handleFile(file)
    if (inputRef.current) inputRef.current.value = ''
  }

  const canAddMore = existingDecals.length < MAX_DECALS_PER_SECTOR[sector]
  const progress = pendingUpload?.progress
  const progressText = progress?.stage === 'loading'
    ? progress.percent === undefined ? 'Preparando modelo…' : `Descargando modelo — ${progress.percent} %`
    : progress ? 'Eliminando fondo…' : ''

  return (
    <div className="flex flex-col gap-2">
      <AnimatePresence>
        {pendingUpload && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[85] bg-black/45 backdrop-blur-sm"
            />
            <div className="fixed inset-0 z-[90] flex items-start justify-center p-3 pt-[max(16px,env(safe-area-inset-top))] sm:p-6" onClick={(event) => {
              if (event.target === event.currentTarget) closeUpload()
            }}>
              <motion.div
                initial={{ opacity: 0, y: 16, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 16, scale: 0.98 }}
                className="max-h-[calc(100dvh-32px)] w-full max-w-5xl overflow-hidden rounded-[28px] border border-white/70 bg-white shadow-[0_28px_90px_rgba(0,0,0,0.22)] sm:max-h-[calc(100dvh-48px)]"
              >
                <div className="flex max-h-[calc(100dvh-32px)] flex-col sm:max-h-[calc(100dvh-48px)]">
                  <div className="flex items-start justify-between gap-4 border-b border-surface-border px-4 py-4 sm:px-6">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#58aec9]">Nueva imagen</p>
                    <h3 className="mt-1 text-lg font-semibold text-black">Elegí qué versión querés aplicar</h3>
                    <p className="mt-1 text-sm text-black/50">
                      Compará la imagen original con la versión sin fondo antes de agregarla al diseño.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeUpload}
                    className="rounded-full border border-surface-border p-2 text-black/50 transition-colors hover:bg-surface-alt hover:text-black"
                    aria-label="Cerrar comparación de imagen"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
                  <div className={`grid gap-4 ${pendingUpload.processedImage ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
                    <div className="overflow-hidden rounded-2xl border border-surface-border bg-white shadow-sm">
                      <div className="flex items-center justify-between border-b border-surface-border px-4 py-3">
                        <div>
                          <p className="text-sm font-semibold text-black">Original</p>
                          <p className="text-xs text-black/45">La imagen tal como la subiste</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => finalizeUpload('original')}
                          className="rounded-xl border border-surface-border bg-white px-3 py-2 text-xs font-semibold text-black/70 transition-colors hover:border-[#58aec9]/40 hover:text-black"
                        >
                          Usar original
                        </button>
                      </div>
                      <div className="bg-surface-alt p-4">
                        <div className="overflow-hidden rounded-2xl border border-surface-border bg-white">
                          <img
                            src={pendingUpload.originalImage}
                            alt="Vista previa original"
                            className="h-52 w-full object-contain bg-white sm:h-72"
                          />
                        </div>
                      </div>
                    </div>

                    {pendingUpload.processedImage && (
                      <div className="overflow-hidden rounded-2xl border border-surface-border bg-white shadow-sm">
                        <div className="flex items-center justify-between border-b border-surface-border px-4 py-3">
                          <div>
                            <p className="text-sm font-semibold text-black">Sin fondo</p>
                          <p className="text-xs text-black/45">Procesada en tu dispositivo</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => finalizeUpload('processed')}
                            className="rounded-xl bg-[#58aec9] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#3d94af]"
                          >
                            Usar sin fondo
                          </button>
                        </div>
                        <div className="bg-surface-alt p-4">
                          <div className="overflow-hidden rounded-2xl border border-surface-border bg-[linear-gradient(45deg,#f8f9fa_25%,#eef1f3_25%,#eef1f3_50%,#f8f9fa_50%,#f8f9fa_75%,#eef1f3_75%,#eef1f3_100%)] bg-[length:18px_18px]">
                            <img
                              src={pendingUpload.processedImage}
                              alt="Vista previa sin fondo"
                              className="h-52 w-full object-contain sm:h-72"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 rounded-2xl border border-surface-border bg-surface-alt/70 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-semibold text-black">Eliminar fondo</p>
                        <p className="text-xs leading-relaxed text-black/45">
                          Tu imagen no se envía a un servidor. La primera vez se descarga un modelo de unos 44 MB, además del motor de procesamiento.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleRemoveBackground}
                        disabled={Boolean(progress) || pendingUpload.processedImage !== null}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#58aec9] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#3d94af] disabled:cursor-not-allowed disabled:bg-[#58aec9]/55 sm:min-w-52"
                      >
                        {progress ? <LoaderCircle size={16} className="animate-spin" /> : <Sparkles size={16} />}
                        {pendingUpload.processedImage ? 'Fondo eliminado' : 'Eliminar fondo'}
                      </button>
                    </div>

                    {progress && <p className="mt-3 text-xs text-black/60" role="status">{progressText}</p>}
                    {pendingUpload.error && (
                      <p className="mt-3 text-xs leading-relaxed text-red-600" role="alert">
                        {pendingUpload.error} Podés seguir con la imagen original.
                      </p>
                    )}
                  </div>
                  </div>
                </div>
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>

      {existingDecals.map((decal, index) => {
        const isActive = index === selectedDecalIndex

        return (
          <div
            key={decal.id}
            className={`relative rounded-xl overflow-hidden border bg-white group text-left ${
              isActive ? 'border-[#58aec9] ring-1 ring-[#58aec9]' : 'border-surface-border'
            }`}
          >
            <button type="button" onClick={() => setSelectedDecalIndex(sector, index)} className="block w-full text-left">
              <img
                src={decal.image}
                alt={`${SECTOR_LABELS[sector]} diseño ${index + 1}`}
                className="w-full h-24 object-cover"
              />
              <span className="block px-2 py-1 text-[10px] text-black/50 font-medium truncate">
                {SECTOR_LABELS[sector]} diseño {index + 1}
              </span>
            </button>
            <div className="pointer-events-none absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors">
              <button
                type="button"
                onClick={() => removeDecal(sector, decal.id)}
                aria-label={`Eliminar diseño ${index + 1} de ${SECTOR_LABELS[sector]}`}
                className="pointer-events-auto absolute right-2 top-2 opacity-0 group-hover:opacity-100 focus:opacity-100 bg-red-500 text-white p-1.5 rounded-full shadow-sm transition-opacity"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )
      })}

      {canAddMore && (
        <div key={sector}>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleChange}
            className="sr-only"
          />
          <label
          htmlFor={inputId}
          onDragOver={(e) => {
            e.preventDefault()
            setIsDragOver(true)
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={`
            relative flex flex-col items-center justify-center gap-2
            h-24 rounded-xl border-2 border-dashed cursor-pointer
            transition-all duration-150
            ${
              isDragOver
                ? 'border-accent bg-accent/5'
                : 'border-surface-border hover:border-accent/50 hover:bg-surface-alt'
            }
          `}
        >
          <motion.div
            animate={isDragOver ? { scale: 1.1 } : { scale: 1 }}
            className="flex flex-col items-center gap-1"
          >
            {isDragOver ? (
              <Upload size={20} className="text-accent" />
            ) : (
              <ImageIcon size={20} className="text-black/30" />
            )}
            <span className="text-[10px] text-black/40 font-medium">
              {isDragOver ? 'Suelta la imagen' : `Subir ${SECTOR_LABELS[sector].toLowerCase()}`}
            </span>
          </motion.div>
          </label>
        </div>
      )}
    </div>
  )
}
