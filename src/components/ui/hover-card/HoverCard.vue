<script setup lang="ts">
import { HoverCardContent, HoverCardPortal, HoverCardRoot, HoverCardTrigger } from 'radix-vue'

/** A tooltip the pointer can move into, so that what it holds, a link say, can be used. */
defineProps<{
  /** Leaves the trigger as it is, with no card. */
  disabled?: boolean
}>()
</script>

<template>
  <HoverCardRoot :open-delay="300" :close-delay="200">
    <HoverCardTrigger as-child>
      <div class="hover-card__trigger">
        <slot />
      </div>
    </HoverCardTrigger>
    <HoverCardPortal>
      <!-- Our own element inside: a scoped style does not reach through the portal otherwise. -->
      <HoverCardContent v-if="!disabled" as-child side="left" :side-offset="8">
        <div class="hover-card__content">
          <slot name="content" />
        </div>
      </HoverCardContent>
    </HoverCardPortal>
  </HoverCardRoot>
</template>

<style scoped>
.hover-card__trigger {
  min-width: 0;
}

.hover-card__content {
  z-index: var(--z-tooltip);
  max-width: 16rem;
  padding: var(--spacing-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background-color: var(--color-background);
  color: var(--color-foreground);
  box-shadow: var(--shadow-lg);
  font-size: var(--font-size-sm);
}
</style>
