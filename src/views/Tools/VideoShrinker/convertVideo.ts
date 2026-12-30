import type { Conversion, ConversionOptions } from 'mediabunny'
import {
  AUDIO_ONLY_BITS_PER_SECOND,
  AUDIO_ONLY_CHANNELS,
  SAMPLE_RATE_HERTZ,
  SOUNDTRACK_BITS_PER_SECOND,
  SOUNDTRACK_CHANNELS
} from './config'
import { fitFrameSize } from './shrinkPlan'
import type { ConversionOutcome, ConversionSettings, VideoSource } from './types'

type MediaLibrary = typeof import('mediabunny')
type TrackOptions<Kind extends 'video' | 'audio'> = Extract<
  NonNullable<ConversionOptions[Kind]>,
  { codec?: unknown }
>

const loadMediaLibrary = (): Promise<MediaLibrary> => import('mediabunny')

const failed = (message: string): ConversionOutcome => ({ status: 'failed', message })

/**
 * Opens a file and reads what its tracks hold. The file is read in pieces from disk, so its size
 * does not matter here.
 * @param file The chosen file
 * @returns The opened source, whose `input` the caller disposes
 */
export const readVideoSource = async (file: File): Promise<VideoSource> => {
  const { ALL_FORMATS, BlobSource, Input } = await loadMediaLibrary()
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    const picture = await input.getPrimaryVideoTrack()
    const sound = await input.getPrimaryAudioTrack()
    if (!picture && !sound) throw new Error('The file has no video or audio track')
    return {
      file,
      input,
      durationSeconds: await input.computeDuration(),
      width: picture ? await picture.getDisplayWidth() : 0,
      height: picture ? await picture.getDisplayHeight() : 0,
      hasPicture: Boolean(picture),
      canDecodePicture: picture ? await picture.canDecode() : false,
      hasSound: Boolean(sound)
    }
  } catch (error) {
    input.dispose()
    throw error
  }
}

const chooseVideoOptions = async (
  library: MediaLibrary,
  source: VideoSource,
  settings: ConversionSettings
): Promise<TrackOptions<'video'> | undefined> => {
  if (settings.mode === 'audio') return { discard: true }
  const size = fitFrameSize(source.width, source.height, Number(settings.mode))
  const quality = new library.Quality({ bitrate: settings.videoBitsPerSecond })
  const codec = await library.getFirstEncodableVideoCodec(['avc', 'vp9', 'av1'], {
    ...size,
    quality
  })
  return codec ? { ...size, fit: 'fill', codec, quality, forceTranscode: true } : undefined
}

const chooseAudioOptions = async (
  library: MediaLibrary,
  source: VideoSource,
  settings: ConversionSettings
): Promise<TrackOptions<'audio'> | undefined> => {
  if (!source.hasSound) return { discard: true }
  const isAudioOnly = settings.mode === 'audio'
  const format = {
    numberOfChannels: isAudioOnly ? AUDIO_ONLY_CHANNELS : SOUNDTRACK_CHANNELS,
    sampleRate: SAMPLE_RATE_HERTZ,
    quality: new library.Quality({
      bitrate: isAudioOnly ? AUDIO_ONLY_BITS_PER_SECOND : SOUNDTRACK_BITS_PER_SECOND
    })
  }
  const codec = await library.getFirstEncodableAudioCodec(['aac', 'opus'], format)
  return codec ? { ...format, codec, forceTranscode: true } : undefined
}

const describeLostTrack = (conversion: Conversion): string | undefined => {
  const lost = conversion.discardedTracks.find(({ reason }) => reason !== 'discarded_by_user')
  if (!lost && conversion.isValid) return undefined
  const part = lost?.track.type === 'audio' ? 'sound' : 'picture'
  return `This browser cannot convert the ${part} in this file. Try Chrome or Safari.`
}

const runConversion = async (
  library: MediaLibrary,
  conversion: Conversion,
  signal: AbortSignal
): Promise<boolean> => {
  const stop = (): void => void conversion.cancel()
  signal.addEventListener('abort', stop, { once: true })
  try {
    await conversion.execute()
    return true
  } catch (error) {
    if (error instanceof library.ConversionCanceledError) return false
    throw error
  } finally {
    signal.removeEventListener('abort', stop)
  }
}

/**
 * Re-encodes a source into a smaller MP4 or M4A held in memory.
 * @param source The opened source
 * @param settings What to save, how sharp, and which part
 * @param hooks Progress reporting, and a signal that stops the run
 * @param hooks.signal Aborting it cancels the conversion
 * @param hooks.onProgress Receives the finished share, from 0 to 1
 * @returns The new file, a cancellation, or the reason it could not be made
 */
export const convertVideo = async (
  source: VideoSource,
  settings: ConversionSettings,
  { signal, onProgress }: { signal: AbortSignal; onProgress: (progress: number) => void }
): Promise<ConversionOutcome> => {
  try {
    const library = await loadMediaLibrary()
    const video = await chooseVideoOptions(library, source, settings)
    if (!video) return failed('This browser cannot create video. Try a current Chrome or Safari.')
    const audio = await chooseAudioOptions(library, source, settings)
    if (!audio) return failed('This browser cannot create audio. Try a current Chrome or Safari.')

    const target = new library.BufferTarget()
    const conversion = await library.Conversion.init({
      input: source.input,
      output: new library.Output({ format: new library.Mp4OutputFormat(), target }),
      tracks: 'primary',
      video,
      audio,
      trim: { start: settings.trim.startSeconds, end: settings.trim.endSeconds },
      showWarnings: false
    })
    const lostTrack = describeLostTrack(conversion)
    if (lostTrack) return failed(lostTrack)
    // The setup above is asynchronous, so a cancel may already have come in before there was
    // a conversion for it to stop.
    if (signal.aborted) return { status: 'cancelled' }

    Object.assign(conversion, { onProgress })
    const isFinished = await runConversion(library, conversion, signal)
    if (!isFinished || !target.buffer) return { status: 'cancelled' }
    const type = settings.mode === 'audio' ? 'audio/mp4' : 'video/mp4'
    return { status: 'done', blob: new Blob([target.buffer], { type }) }
  } catch (error) {
    if (signal.aborted) return { status: 'cancelled' }
    const detail = error instanceof Error ? error.message : String(error)
    return failed(`The conversion stopped: ${detail}`)
  }
}
