export type RemovalProgress =
  | { stage: 'loading'; percent?: number }
  | { stage: 'processing' }

export interface RemovalRequest {
  id: number
  image: Blob
}

export type RemovalResponse = { id: number } & (
  | { type: 'progress'; progress: RemovalProgress }
  | { type: 'result'; image: Blob }
  | { type: 'error'; message: string }
)
