import { beforeEach, describe, expect, it } from 'vitest'
import { useStore } from './useStore'

beforeEach(() => useStore.getState().reset())

describe('capturas de un diseño', () => {
  it('invalida vistas previas al editar color, estampado o modelo', () => {
    const store = () => useStore.getState()
    store().setCapturedImages(['front', 'right', 'back', 'left'], store().designRevision)
    expect(store().capturedRevision).toBe(store().designRevision)

    store().setShirtColor('#000000')
    expect(store().capturedImages).toEqual([])
    expect(store().capturedRevision).toBeNull()

    store().addDecal({ sector: 'body_front', originalImage: 'data:image/png;base64,AA==', selectedImage: 'original', originalFileName: 'print.png', imageWidth: 10, imageHeight: 10 })
    store().setCapturedImages(['front', 'right', 'back', 'left'], store().designRevision)
    store().updateDecalScaleX('body_front', 0.2)
    expect(store().capturedImages).toEqual([])

    store().setCapturedImages(['front', 'right', 'back', 'left'], store().designRevision)
    store().setSelectedModel('oversize')
    expect(store().capturedImages).toEqual([])
  })

  it('rechaza capturas que terminan después de una edición y conserva las capturas al cambiar de sector', () => {
    const store = () => useStore.getState()
    const revisionAtStart = store().designRevision
    store().setSelectedSector('body_back')
    store().setCapturedImages(['front'], revisionAtStart)
    expect(store().capturedImages).toEqual(['front'])

    store().setShirtColor('#123456')
    store().setCapturedImages(['old-front', 'old-back'], revisionAtStart)
    expect(store().capturedImages).toEqual([])
    expect(store().capturedRevision).toBeNull()
  })
})
