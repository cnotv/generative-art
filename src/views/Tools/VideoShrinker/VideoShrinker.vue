<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import DropZone from '@/components/DropZone.vue'
import { Button } from '@/components/ui/button'
import ButtonSelector from '@/components/ui/button-selector/ButtonSelector.vue'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import { downloadDataUrl } from '@/utils/downloadDataUrl'
import { formatBytes } from '@/utils/formatBytes'
import { formatClock } from '@/utils/formatClock'
import {
  ACCEPTED_TYPES,
  MAX_VIDEO_KILOBITS,
  MIN_VIDEO_KILOBITS,
  OUTPUT_OPTIONS,
  VIDEO_KILOBITS_STEP
} from './config'
import { useVideoShrinker } from './useVideoShrinker'
import type { OutputMode } from './types'

const {
  stage,
  errorMessage,
  source,
  mode,
  videoKilobits,
  startText,
  endText,
  progress,
  secondsLeft,
  result,
  previewUrl,
  downloadUrl,
  estimatedBytes,
  canConvert,
  isModeAvailable,
  openFile,
  closeFile,
  convert,
  cancel,
  editSettings
} = useVideoShrinker()

const previewReference = ref<HTMLVideoElement>()
const saveButtonReference = ref<InstanceType<typeof Button>>()
// Converting reads the container with its own parser, so a file the <video> element refuses to
// play can still convert.
const hasPreview = ref(true)

const isEditable = computed(() => stage.value === 'ready')
const outputOptions = computed(() =>
  OUTPUT_OPTIONS.map((option) => ({
    ...option,
    disabled: !isEditable.value || !isModeAvailable(option.value)
  }))
)
const sourceDetails = computed(() => {
  if (!source.value) return ''
  const { file, width, height, durationSeconds, hasPicture, hasSound } = source.value
  return [
    formatBytes(file.size),
    hasPicture && `${width} × ${height}`,
    formatClock(durationSeconds),
    !hasSound && 'no sound'
  ]
    .filter(Boolean)
    .join(', ')
})
const settingsNotice = computed(() => {
  if (estimatedBytes.value === undefined) {
    return 'Enter times as minutes:seconds, with the end after the start.'
  }
  return source.value && estimatedBytes.value >= source.value.file.size
    ? 'This would not be smaller than the original. Lower the quality.'
    : ''
})
const progressText = computed(() => {
  const percentage = `${Math.floor(progress.value * 100)}%`
  return secondsLeft.value === undefined
    ? percentage
    : `${percentage}, ${formatClock(secondsLeft.value)} left`
})

const openFirstFile = (files: FileList): void => {
  hasPreview.value = true
  if (files[0]) void openFile(files[0])
}

const currentFrameTime = (): string => formatClock(previewReference.value?.currentTime ?? 0)

const startConversion = (): void => {
  previewReference.value?.pause()
  void convert()
}

const save = (): void => {
  if (downloadUrl.value && result.value) downloadDataUrl(downloadUrl.value, result.value.name)
}

watch(stage, async (current) => {
  if (current !== 'done') return
  await nextTick()
  const saveButton = saveButtonReference.value?.$el as HTMLElement | undefined
  saveButton?.focus()
})
</script>

<template>
  <main class="video-shrinker">
    <header class="video-shrinker__header">
      <h1 class="video-shrinker__title">Video Shrinker</h1>
      <p class="video-shrinker__hint">
        Make a smaller copy of a video, or keep only its sound. It is converted on this computer and
        never uploaded.
      </p>
    </header>

    <DropZone
      v-if="stage === 'empty'"
      label="Drop a video here or click to browse"
      :accept="ACCEPTED_TYPES"
      @change="openFirstFile"
    />
    <p v-if="stage === 'reading'" class="video-shrinker__hint" role="status">Reading the video…</p>
    <p v-if="errorMessage" class="video-shrinker__error" role="alert">{{ errorMessage }}</p>

    <div v-if="source" class="video-shrinker__workspace">
      <section class="video-shrinker__source" aria-label="Original video">
        <video
          v-if="source.hasPicture && hasPreview"
          ref="previewReference"
          class="video-shrinker__preview"
          :src="previewUrl"
          controls
          muted
          playsinline
          @error="hasPreview = false"
        />
        <p v-else-if="source.hasPicture" class="video-shrinker__hint">
          This browser cannot preview this file, but it can still be converted.
        </p>
        <div class="video-shrinker__file">
          <p class="video-shrinker__file-name">{{ source.file.name }}</p>
          <Button variant="outline" size="sm" :disabled="stage === 'converting'" @click="closeFile">
            Change video
          </Button>
          <p class="video-shrinker__hint">{{ sourceDetails }}</p>
        </div>
      </section>

      <section class="video-shrinker__settings" aria-label="New file">
        <div class="video-shrinker__field">
          <span class="video-shrinker__label">Save as</span>
          <ButtonSelector
            :model-value="mode"
            :options="outputOptions"
            @update:model-value="mode = $event as OutputMode"
          />
        </div>

        <div v-if="mode !== 'audio'" class="video-shrinker__field">
          <span class="video-shrinker__label">
            Picture quality: {{ (videoKilobits / 1000).toFixed(1) }} Mbit/s
          </span>
          <Slider
            label="Picture quality"
            :model-value="[videoKilobits]"
            :min="MIN_VIDEO_KILOBITS"
            :max="MAX_VIDEO_KILOBITS"
            :step="VIDEO_KILOBITS_STEP"
            :disabled="!isEditable"
            @update:model-value="videoKilobits = $event[0] ?? videoKilobits"
          />
        </div>

        <div class="video-shrinker__trim">
          <div class="video-shrinker__field">
            <label class="video-shrinker__label" for="video-shrinker-start">Start</label>
            <Input
              id="video-shrinker-start"
              :model-value="startText"
              :disabled="!isEditable"
              @update:model-value="startText = String($event)"
            />
            <Button
              v-if="source.hasPicture && hasPreview"
              variant="outline"
              size="sm"
              :disabled="!isEditable"
              @click="startText = currentFrameTime()"
            >
              Use current frame
            </Button>
          </div>
          <div class="video-shrinker__field">
            <label class="video-shrinker__label" for="video-shrinker-end">End</label>
            <Input
              id="video-shrinker-end"
              :model-value="endText"
              :disabled="!isEditable"
              @update:model-value="endText = String($event)"
            />
            <Button
              v-if="source.hasPicture && hasPreview"
              variant="outline"
              size="sm"
              :disabled="!isEditable"
              @click="endText = currentFrameTime()"
            >
              Use current frame
            </Button>
          </div>
        </div>

        <p v-if="result" class="video-shrinker__size" role="status">
          {{ formatBytes(source.file.size) }} → {{ formatBytes(result.size) }}
          <span class="video-shrinker__hint">{{ result.name }}</span>
        </p>
        <p v-else-if="estimatedBytes !== undefined" class="video-shrinker__size">
          About {{ formatBytes(estimatedBytes) }}
        </p>
        <p v-if="isEditable && settingsNotice" class="video-shrinker__hint">{{ settingsNotice }}</p>

        <div v-if="stage === 'converting'" class="video-shrinker__field">
          <progress
            class="video-shrinker__progress"
            max="1"
            :value="progress"
            aria-label="Conversion progress"
          />
          <p class="video-shrinker__hint">{{ progressText }}. Keep this page visible.</p>
        </div>

        <div class="video-shrinker__actions">
          <Button
            v-if="stage === 'ready'"
            size="lg"
            :disabled="!canConvert"
            @click="startConversion"
          >
            Convert
          </Button>
          <Button v-if="stage === 'converting'" size="lg" variant="outline" @click="cancel"
            >Cancel</Button
          >
          <template v-if="stage === 'done'">
            <Button ref="saveButtonReference" size="lg" @click="save">Save file</Button>
            <Button size="lg" variant="outline" @click="editSettings">Change settings</Button>
          </template>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.video-shrinker {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-6);
  box-sizing: border-box;
  max-width: 64rem;
  min-height: 100vh;
  margin: 0 auto;
  padding: calc(var(--nav-height) + var(--spacing-6)) var(--spacing-4) var(--spacing-10);
}

.video-shrinker__header,
.video-shrinker__field {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
}

.video-shrinker__title {
  margin: 0;
  font-size: var(--font-size-xl);
}

.video-shrinker__hint {
  margin: 0;
  font-size: var(--font-size-base);
  font-weight: 400;
  color: var(--color-muted-foreground);
}

.video-shrinker__error {
  margin: 0;
  padding: var(--spacing-3);
  border: 1px solid var(--color-destructive);
  border-radius: var(--radius-md);
  overflow-wrap: anywhere;
}

.video-shrinker__workspace {
  display: grid;
  grid-template: 'source settings' auto / minmax(0, 1.2fr) minmax(0, 1fr);
  gap: var(--spacing-8);
  align-items: start;
}

.video-shrinker__source {
  grid-area: source;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-3);
}

.video-shrinker__settings {
  grid-area: settings;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-5);
}

.video-shrinker__preview {
  display: block;
  width: 100%;
  max-height: 24rem;
  border-radius: var(--radius-lg);
  background: var(--color-muted);
}

.video-shrinker__file {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--spacing-1) var(--spacing-3);
  align-items: center;
}

.video-shrinker__file-name {
  margin: 0;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.video-shrinker__label {
  font-size: var(--font-size-base);
  font-weight: 600;
}

.video-shrinker__trim {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--spacing-4);
}

.video-shrinker__size {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-1);
  margin: 0;
  font-size: var(--font-size-lg);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.video-shrinker__progress {
  width: 100%;
  accent-color: var(--color-primary);
}

.video-shrinker__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-2);
}

@media (width <= 680px) {
  .video-shrinker__workspace {
    grid-template: 'source' auto 'settings' auto / minmax(0, 1fr);
  }
}
</style>
