import type { ScanResult } from './parse'

export type DemoId = 'receipt' | 'tags' | 'flyer'

export type ScanStatus = 'idle' | 'ready' | 'analyzing' | 'done' | 'error'

export interface ScanState {
  status: ScanStatus
  image: string | null
  fileName: string | null
  demoId: DemoId | null
  result: ScanResult | null
  model: string | null
  endpoint: string | null
  /** true when the result is a recorded sample rather than a live model call. */
  simulated: boolean
  errorCode: string | null
  /** Extra detail for the UI (e.g. "missing_key" hints). */
  errorDetail: string | null
}

export const IDLE_SCAN: ScanState = {
  status: 'idle',
  image: null,
  fileName: null,
  demoId: null,
  result: null,
  model: null,
  endpoint: null,
  simulated: false,
  errorCode: null,
  errorDetail: null,
}
