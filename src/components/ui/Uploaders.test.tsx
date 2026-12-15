// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Uploaders } from './Uploaders'
import { useStore } from '../../store/useStore'
import { removeBackgroundLocally } from '../../utils/backgroundRemovalClient'

vi.mock('../../utils/backgroundRemovalClient', () => ({ removeBackgroundLocally: vi.fn() }))

beforeEach(() => useStore.getState().reset())
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})

it('abre el selector mediante el label sin repetir el clic del input', () => {
  render(<Uploaders sector="body_front" />)
  const input = screen.getByLabelText('Subir frente') as HTMLInputElement
  const clicks = vi.fn()
  input.addEventListener('click', clicks)

  fireEvent.click(screen.getByText('Subir frente'))

  expect(input.type).toBe('file')
  expect(clicks).toHaveBeenCalledTimes(1)
})

it('asocia cada etiqueta con su propio input incluso si hay dos paneles montados', () => {
  render(<><Uploaders sector="body_front" /><Uploaders sector="body_front" /></>)
  const inputs = screen.getAllByLabelText('Subir frente')
  const firstClick = vi.fn()
  const secondClick = vi.fn()
  inputs[0]!.addEventListener('click', firstClick)
  inputs[1]!.addEventListener('click', secondClick)

  fireEvent.click(screen.getAllByText('Subir frente')[1]!)

  expect(firstClick).not.toHaveBeenCalled()
  expect(secondClick).toHaveBeenCalledOnce()
})

function setupUpload() {
  vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() })
  vi.stubGlobal('Image', class {
    naturalWidth = 16
    naturalHeight = 12
    onload?: () => void
    set src(_value: string) { this.onload?.() }
  })
  render(<Uploaders sector="body_front" />)
  const upload = async (name: string) => {
    fireEvent.change(screen.getByLabelText('Subir frente'), {
      target: { files: [new File(['original'], name, { type: 'image/png' })] },
    })
    await screen.findByAltText('Vista previa original')
  }
  return upload
}

it('procesa solo a demanda y conserva ambas imágenes al elegir el PNG', async () => {
  const upload = setupUpload()
  await upload('print.png')
  expect(removeBackgroundLocally).not.toHaveBeenCalled()
  vi.mocked(removeBackgroundLocally).mockResolvedValue(new Blob(['processed'], { type: 'image/png' }))

  fireEvent.click(screen.getByRole('button', { name: 'Eliminar fondo' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Usar sin fondo' }))

  const decal = useStore.getState().decals.body_front[0]
  expect(decal?.selectedImage).toBe('processed')
  expect(decal?.image).toBe(decal?.processedImage)
  expect(decal?.originalImage).not.toBe(decal?.processedImage)
  expect(decal?.processedFileName).toBe('print-no-bg.png')
})

it('cancela al cerrar y no aplica una respuesta antigua a otra imagen', async () => {
  const upload = setupUpload()
  await upload('first.png')
  let finish!: (result: Blob) => void
  vi.mocked(removeBackgroundLocally).mockImplementation(() => new Promise((resolve) => { finish = resolve }))

  fireEvent.click(screen.getByRole('button', { name: 'Eliminar fondo' }))
  const signal = vi.mocked(removeBackgroundLocally).mock.calls[0]![1]
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar comparación de imagen' }))
  expect(signal.aborted).toBe(true)

  await upload('second.png')
  await act(async () => finish(new Blob(['old'], { type: 'image/png' })))
  expect(screen.queryByRole('button', { name: 'Usar sin fondo' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Usar original' }))
  expect(useStore.getState().decals.body_front[0]?.originalFileName).toBe('second.png')
})

it('permite usar el original ante un fallo local', async () => {
  const upload = setupUpload()
  await upload('print.png')
  vi.mocked(removeBackgroundLocally).mockRejectedValue(new Error('Error de descarga.'))

  fireEvent.click(screen.getByRole('button', { name: 'Eliminar fondo' }))
  expect((await screen.findByRole('alert')).textContent).toContain('Error de descarga.')
  fireEvent.click(screen.getByRole('button', { name: 'Usar original' }))
  expect(useStore.getState().decals.body_front[0]?.selectedImage).toBe('original')
})
