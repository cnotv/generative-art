import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { useVideoShrinker } from './useVideoShrinker'
import { convertVideo, readVideoSource } from './convertVideo'
import type { ConversionOutcome, VideoSource } from './types'

vi.mock('./convertVideo', () => ({ readVideoSource: vi.fn(), convertVideo: vi.fn() }))

const file = new File(['recording'], 'interview.mov')
const dispose = vi.fn()

const makeSource = (overrides: Partial<VideoSource> = {}): VideoSource => ({
  file,
  input: { dispose } as unknown as VideoSource['input'],
  durationSeconds: 60,
  width: 1920,
  height: 1080,
  hasPicture: true,
  canDecodePicture: true,
  hasSound: true,
  ...overrides
})

const mountShrinker = () => {
  let shrinker: ReturnType<typeof useVideoShrinker> | undefined
  const wrapper = mount(
    defineComponent({
      setup() {
        shrinker = useVideoShrinker()
        return () => undefined
      }
    })
  )
  return { wrapper, shrinker: shrinker! }
}

const cancelledWhenAborted = (signal: AbortSignal): Promise<ConversionOutcome> =>
  new Promise((resolve) =>
    signal.addEventListener('abort', () => resolve({ status: 'cancelled' }), { once: true })
  )

describe('useVideoShrinker', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() })
    )
    vi.mocked(readVideoSource).mockResolvedValue(makeSource())
  })

  afterEach(() => vi.unstubAllGlobals())

  it('is ready with the whole length selected once a file is read', async () => {
    const { shrinker } = mountShrinker()

    await shrinker.openFile(file)

    expect(shrinker.stage.value).toBe('ready')
    expect(shrinker.endText.value).toBe('1:00')
    expect(shrinker.canConvert.value).toBe(true)
  })

  it('reports a file it cannot read and stays empty', async () => {
    vi.mocked(readVideoSource).mockRejectedValue(new Error('unsupported'))
    const { shrinker } = mountShrinker()

    await shrinker.openFile(file)

    expect(shrinker.stage.value).toBe('empty')
    expect(shrinker.errorMessage.value).toContain('could not be read')
  })

  it.each([
    ['an undecodable picture leaves audio', { canDecodePicture: false }, 'audio', true],
    ['no sound leaves video', { hasSound: false }, '720', true],
    [
      'neither leaves nothing to convert',
      { canDecodePicture: false, hasSound: false },
      '720',
      false
    ]
  ])('%s', async (_label, overrides, expectedMode, expectedCanConvert) => {
    vi.mocked(readVideoSource).mockResolvedValue(makeSource(overrides))
    const { shrinker } = mountShrinker()

    await shrinker.openFile(file)

    expect(shrinker.mode.value).toBe(expectedMode)
    expect(shrinker.canConvert.value).toBe(expectedCanConvert)
  })

  it('offers the finished file under its new name', async () => {
    vi.mocked(convertVideo).mockResolvedValue({ status: 'done', blob: new Blob(['small']) })
    const { shrinker } = mountShrinker()
    await shrinker.openFile(file)

    await shrinker.convert()

    expect(shrinker.stage.value).toBe('done')
    expect(shrinker.result.value).toMatchObject({ name: 'interview-720p.mp4', size: 5 })
  })

  it('shows why a conversion failed and lets it be tried again', async () => {
    vi.mocked(convertVideo).mockResolvedValue({ status: 'failed', message: 'No encoder.' })
    const { shrinker } = mountShrinker()
    await shrinker.openFile(file)

    await shrinker.convert()

    expect(shrinker.stage.value).toBe('ready')
    expect(shrinker.errorMessage.value).toBe('No encoder.')
  })

  it('returns to the settings when cancelled', async () => {
    vi.mocked(convertVideo).mockImplementation((_source, _settings, { signal }) =>
      cancelledWhenAborted(signal)
    )
    const { shrinker } = mountShrinker()
    await shrinker.openFile(file)
    const running = shrinker.convert()

    shrinker.cancel()
    await running

    expect(shrinker.stage.value).toBe('ready')
    expect(shrinker.errorMessage.value).toBe('')
  })

  it('stops the conversion and releases the file when the view goes away', async () => {
    vi.mocked(convertVideo).mockImplementation((_source, _settings, { signal }) =>
      cancelledWhenAborted(signal)
    )
    const { wrapper, shrinker } = mountShrinker()
    await shrinker.openFile(file)
    const running = shrinker.convert()

    wrapper.unmount()
    await running

    expect(vi.mocked(convertVideo).mock.calls[0]?.[2].signal.aborted).toBe(true)
    expect(dispose).toHaveBeenCalledOnce()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x')
  })

  it('releases a file whose reading finishes after the view is gone', async () => {
    let finishReading: (source: VideoSource) => void = () => undefined
    vi.mocked(readVideoSource).mockReturnValue(
      new Promise((resolve) => {
        finishReading = resolve
      })
    )
    const { wrapper, shrinker } = mountShrinker()
    void shrinker.openFile(file)

    wrapper.unmount()
    finishReading(makeSource())
    await flushPromises()

    expect(dispose).toHaveBeenCalledOnce()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })
})
