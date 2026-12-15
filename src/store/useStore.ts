import { create } from 'zustand'
import { DEFAULT_SHIRT_COLOR } from '../types'
import type { Sector, DecalConfig, DecalsBySector, DecalImageVariant, ShirtModel } from '../types'

interface GarmentWorldMeasurements {
  width: number
  height: number
}

const DEFAULT_DECAL_SCALE = 0.12

const DEFAULT_DECAL_POSITIONS: Record<ShirtModel, Record<Sector, [number, number, number]>> = {
  shirt_nuevo: {
    body_front: [0, -0.06, 0.08],
    body_back: [0, -0.06, -0.06],
    sleeve_left: [-0.21, 0.08, 0],
    sleeve_right: [0.21, 0.08, 0],
  },
  oversize: {
    body_front: [0, -0.06, 0.08],
    body_back: [0, -0.06, -0.06],
    sleeve_left: [-0.21, 0.08, 0],
    sleeve_right: [-0.21, 0.08, 0],
  },
  croptop: {
    body_front: [0, 0.05, 0.08],
    body_back: [0, 0.05, -0.06],
    sleeve_left: [-0.21, 0.08, 0],
    sleeve_right: [0.21, 0.08, 0],
  },
  longtop: {
    body_front: [0, 0.05, 0.08],
    body_back: [0, 0.05, -0.06],
    sleeve_left: [-0.21, 0.08, 0],
    sleeve_right: [0.21, 0.08, 0],
  },
  hoodie: {
    body_front: [0, 0, 0],
    body_back: [0, 0, 0],
    sleeve_left: [0, 0, 0],
    sleeve_right: [0, 0, 0],
  },
}

const MAX_DECALS_PER_SECTOR: Record<Sector, number> = {
  body_front: 2,
  body_back: 2,
  sleeve_left: 1,
  sleeve_right: 1,
}

const EMPTY_DECALS: DecalsBySector = {
  body_front: [],
  body_back: [],
  sleeve_left: [],
  sleeve_right: [],
}

const DEFAULT_SELECTED_DECAL_INDEX: Record<Sector, number> = {
  body_front: 0,
  body_back: 0,
  sleeve_left: 0,
  sleeve_right: 0,
}

function adaptDecalsForModel(
  decals: DecalsBySector,
  previousModel: ShirtModel,
  model: ShirtModel
): DecalsBySector {
  if (previousModel === model) return decals

  const adaptSector = (sector: Sector, preserveAxes: boolean) =>
    decals[sector].map((decal) => ({
      ...decal,
      position: preserveAxes
        ? ([
            DEFAULT_DECAL_POSITIONS[model][sector][0],
            decal.position[1],
            decal.position[2],
          ] as [number, number, number])
        : ([...DEFAULT_DECAL_POSITIONS[model][sector]] as [number, number, number]),
    }))

  if (
    model === 'croptop' ||
    previousModel === 'croptop' ||
    model === 'longtop' ||
    previousModel === 'longtop' ||
    model === 'hoodie' ||
    previousModel === 'hoodie'
  ) {
    return {
      body_front: adaptSector('body_front', false),
      body_back: adaptSector('body_back', false),
      sleeve_left: adaptSector('sleeve_left', false),
      sleeve_right: adaptSector('sleeve_right', false),
    }
  }

  return {
    body_front: decals.body_front,
    body_back: decals.body_back,
    sleeve_left: adaptSector('sleeve_left', true),
    sleeve_right: adaptSector('sleeve_right', true),
  }
}

function getClampedSelectedIndex(length: number, index: number): number {
  return Math.max(0, Math.min(index, Math.max(0, length - 1)))
}

function updateActiveDecal(
  decals: DecalsBySector,
  selectedDecalIndex: Record<Sector, number>,
  sector: Sector,
  updater: (decal: DecalConfig) => DecalConfig
): DecalsBySector {
  const activeIndex = decals[sector][selectedDecalIndex[sector]] ? selectedDecalIndex[sector] : 0
  const existing = decals[sector][activeIndex]
  if (!existing) return decals

  return {
    ...decals,
    [sector]: decals[sector].map((decal, index) => (index === activeIndex ? updater(decal) : decal)),
  }
}

interface StoreState {
  selectedModel: ShirtModel
  shirtColor: string
  selectedSector: Sector
  selectedDecalIndex: Record<Sector, number>
  isDecalControlsMinimized: boolean
  decals: DecalsBySector
  isExporting: boolean
  capturedImages: string[]
  designRevision: number
  capturedRevision: number | null
  garmentWorldMeasurements: GarmentWorldMeasurements | null

  setSelectedModel: (model: ShirtModel) => void
  setShirtColor: (color: string) => void
  setSelectedSector: (sector: Sector) => void
  setSelectedDecalIndex: (sector: Sector, index: number) => void
  toggleDecalControlsMinimized: () => void
  addDecal: (params: {
    sector: Sector
    originalImage: string
    processedImage?: string | null
    selectedImage: DecalImageVariant
    originalFileName: string
    processedFileName?: string | null
    imageWidth: number
    imageHeight: number
  }) => void
  updateDecalPosition: (sector: Sector, position: [number, number, number]) => void
  updateDecalScaleX: (sector: Sector, scaleX: number) => void
  updateDecalScaleY: (sector: Sector, scaleY: number) => void
  toggleDecalScaleLink: (sector: Sector) => void
  updateDecalRotation: (sector: Sector, rotation: number) => void
  removeDecal: (sector: Sector, id: string) => void
  setIsExporting: (value: boolean) => void
  setCapturedImages: (images: string[], revision: number) => void
  setGarmentWorldMeasurements: (value: GarmentWorldMeasurements | null) => void
  reset: () => void
}

function generateId(): string {
  return Math.random().toString(36).substring(2, 11)
}

function designChanged(state: StoreState) {
  return {
    designRevision: state.designRevision + 1,
    capturedImages: [],
    capturedRevision: null,
  }
}

export const useStore = create<StoreState>((set) => ({
  selectedModel: 'shirt_nuevo',
  shirtColor: DEFAULT_SHIRT_COLOR,
  selectedSector: 'body_front',
  selectedDecalIndex: DEFAULT_SELECTED_DECAL_INDEX,
  isDecalControlsMinimized: false,
  decals: EMPTY_DECALS,
  isExporting: false,
  capturedImages: [],
  designRevision: 0,
  capturedRevision: null,
  garmentWorldMeasurements: null,

  setSelectedModel: (selectedModel) =>
    set((state) => selectedModel === state.selectedModel ? state : ({
      selectedModel,
      decals: adaptDecalsForModel(state.decals, state.selectedModel, selectedModel),
      ...designChanged(state),
    })),

  setShirtColor: (color) => set((state) => color === state.shirtColor ? state : ({
    shirtColor: color,
    ...designChanged(state),
  })),

  setSelectedSector: (sector) => set({ selectedSector: sector }),

  setSelectedDecalIndex: (sector, index) =>
    set((state) => ({
      selectedDecalIndex: {
        ...state.selectedDecalIndex,
        [sector]: getClampedSelectedIndex(state.decals[sector].length, index),
      },
    })),

  toggleDecalControlsMinimized: () =>
    set((state) => ({ isDecalControlsMinimized: !state.isDecalControlsMinimized })),

  addDecal: ({
    sector,
    originalImage,
    processedImage = null,
    selectedImage,
    originalFileName,
    processedFileName = null,
    imageWidth,
    imageHeight,
  }) =>
    set((state) => {
      const currentSectorDecals = state.decals[sector]
      if (currentSectorDecals.length >= MAX_DECALS_PER_SECTOR[sector]) {
        return state
      }

      const image = selectedImage === 'processed' && processedImage ? processedImage : originalImage

      const nextSectorDecals = [
        ...currentSectorDecals,
        {
          id: generateId(),
          image,
          originalImage,
          processedImage,
          selectedImage,
          originalFileName,
          processedFileName,
          imageWidth,
          imageHeight,
          position: [...DEFAULT_DECAL_POSITIONS[state.selectedModel][sector]] as [number, number, number],
          scaleX: DEFAULT_DECAL_SCALE,
          scaleY: DEFAULT_DECAL_SCALE,
          isScaleLinked: true,
          rotation: 0,
        },
      ]

      return {
        ...designChanged(state),
        decals: {
          ...state.decals,
          [sector]: nextSectorDecals,
        },
        selectedDecalIndex: {
          ...state.selectedDecalIndex,
          [sector]: nextSectorDecals.length - 1,
        },
      }
    }),

  updateDecalPosition: (sector, position) =>
    set((state) => {
      const decals = updateActiveDecal(state.decals, state.selectedDecalIndex, sector, (decal) => ({ ...decal, position }))
      return decals === state.decals ? state : { decals, ...designChanged(state) }
    }),

  updateDecalScaleX: (sector, scaleX) =>
    set((state) => {
      const decals = updateActiveDecal(state.decals, state.selectedDecalIndex, sector, (decal) => {
        if (!decal.isScaleLinked || decal.scaleX <= 0) {
          return { ...decal, scaleX }
        }

        const ratio = scaleX / decal.scaleX
        return {
          ...decal,
          scaleX,
          scaleY: decal.scaleY * ratio,
        }
      })
      return decals === state.decals ? state : { decals, ...designChanged(state) }
    }),

  updateDecalScaleY: (sector, scaleY) =>
    set((state) => {
      const decals = updateActiveDecal(state.decals, state.selectedDecalIndex, sector, (decal) => {
        if (!decal.isScaleLinked || decal.scaleY <= 0) {
          return { ...decal, scaleY }
        }

        const ratio = scaleY / decal.scaleY
        return {
          ...decal,
          scaleX: decal.scaleX * ratio,
          scaleY,
        }
      })
      return decals === state.decals ? state : { decals, ...designChanged(state) }
    }),

  toggleDecalScaleLink: (sector) =>
    set((state) => {
      const decals = updateActiveDecal(state.decals, state.selectedDecalIndex, sector, (decal) => ({
        ...decal,
        isScaleLinked: !decal.isScaleLinked,
      }))
      return decals === state.decals ? state : { decals, ...designChanged(state) }
    }),

  updateDecalRotation: (sector, rotation) =>
    set((state) => {
      const decals = updateActiveDecal(state.decals, state.selectedDecalIndex, sector, (decal) => ({ ...decal, rotation }))
      return decals === state.decals ? state : { decals, ...designChanged(state) }
    }),

  removeDecal: (sector, id) =>
    set((state) => {
      const nextSectorDecals = state.decals[sector].filter((decal) => decal.id !== id)
      if (nextSectorDecals.length === state.decals[sector].length) return state

      return {
        ...designChanged(state),
        decals: {
          ...state.decals,
          [sector]: nextSectorDecals,
        },
        selectedDecalIndex: {
          ...state.selectedDecalIndex,
          [sector]: getClampedSelectedIndex(nextSectorDecals.length, state.selectedDecalIndex[sector]),
        },
      }
    }),

  setIsExporting: (value) => set({ isExporting: value }),

  setCapturedImages: (images, revision) => set((state) => revision !== state.designRevision ? state : ({
    capturedImages: images,
    capturedRevision: images.length ? revision : null,
  })),

  setGarmentWorldMeasurements: (value) => set({ garmentWorldMeasurements: value }),

  reset: () =>
    set((state) => ({
      ...designChanged(state),
      selectedModel: 'shirt_nuevo',
      shirtColor: DEFAULT_SHIRT_COLOR,
      selectedSector: 'body_front',
      selectedDecalIndex: DEFAULT_SELECTED_DECAL_INDEX,
      isDecalControlsMinimized: false,
      decals: EMPTY_DECALS,
      isExporting: false,
      garmentWorldMeasurements: null,
    })),
}))
