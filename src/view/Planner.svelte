<script lang="ts">
  import { untrack } from "svelte";
  import type { TimeboxController } from "../controller";
  import { addDays, formatDay, getWeekDays, today } from "../days";
  import { placeSideBySide } from "../timebox/layout";
  import type { TimeBox } from "../timebox/parse";
  import { clamp, formatMinutes, formatTimeRange, MINUTES_PER_DAY, snapMinutes } from "../timebox/time";
  import { icon } from "./actions";
  import TimeBoxCard from "./TimeBoxCard.svelte";

  interface Props {
    controller: TimeboxController;
    initialMode: "day" | "week";
    initialDay: string;
    onStateChange: (state: { mode: "day" | "week"; day: string }) => void;
  }

  const { controller, initialMode, initialDay, onStateChange }: Props = $props();

  const DRAG_THRESHOLD_PIXELS = 4;
  const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

  type Drag =
    | { kind: "create"; day: string; anchorMinutes: number }
    | { kind: "move"; box: TimeBox; sourceDay: string; grabOffsetMinutes: number }
    | { kind: "resize-start" | "resize-end"; box: TimeBox; sourceDay: string };

  interface DragState {
    drag: Drag;
    day: string;
    startMinutes: number;
    endMinutes: number;
    originX: number;
    originY: number;
    started: boolean;
    committing: boolean;
  }

  // svelte-ignore state_referenced_locally
  let mode = $state(initialMode);
  // svelte-ignore state_referenced_locally
  let anchorDay = $state(initialDay);
  let dragState = $state<DragState | null>(null);
  let scroller = $state<HTMLElement>();
  const columnElements: Record<string, HTMLElement> = {};

  // The controller lives as long as the view, so its stores never change.
  // svelte-ignore state_referenced_locally
  const { settings, now } = controller;
  // svelte-ignore state_referenced_locally
  const { plans } = controller.store;

  const days = $derived(mode === "day" ? [anchorDay] : getWeekDays(anchorDay, $settings.firstDayOfWeek));
  const pixelsPerMinute = $derived($settings.hourHeightPixels / 60);
  const title = $derived(
    mode === "day"
      ? formatDay(anchorDay, "ddd, D MMM YYYY")
      : `${formatDay(days[0]!, "D MMM")} – ${formatDay(days[6]!, "D MMM YYYY")}`,
  );

  $effect(() => controller.store.load(days));
  $effect(() => onStateChange({ mode, day: anchorDay }));

  // Scroll to the current time, or to the start hour, whenever other days are shown.
  $effect(() => {
    const visibleDays = days;
    const scrollerElement = scroller;
    if (!scrollerElement) return;
    const focusMinutes = untrack(() =>
      visibleDays.includes($now.day) ? $now.minutes - 60 : $settings.startHour * 60,
    );
    // While a view opens it is not yet limited to the height of its pane, so wait until it can scroll.
    const observer = new ResizeObserver(() => {
      if (scrollerElement.scrollHeight <= scrollerElement.clientHeight) return;
      scrollerElement.scrollTop = Math.max(0, focusMinutes * untrack(() => pixelsPerMinute));
      observer.disconnect();
    });
    observer.observe(scrollerElement);
    return () => observer.disconnect();
  });

  export function showDay(day: string) {
    anchorDay = day;
  }

  function step(direction: number) {
    anchorDay = addDays(anchorDay, direction * (mode === "day" ? 1 : 7));
  }

  function isPast(day: string, box: TimeBox) {
    return day < $now.day || (day === $now.day && box.endMinutes <= $now.minutes);
  }

  function isDragged(day: string, box: TimeBox) {
    const drag = dragState?.drag;
    return drag !== undefined && drag.kind !== "create" && drag.sourceDay === day && drag.box.line === box.line && dragState!.started;
  }

  function pointerPosition(event: PointerEvent): { day: string; minutes: number } {
    let best: { day: string; distance: number; top: number } | null = null;
    for (const day of days) {
      const rect = columnElements[day]?.getBoundingClientRect();
      if (!rect) continue;
      const distance = event.clientX < rect.left ? rect.left - event.clientX : Math.max(0, event.clientX - rect.right);
      if (!best || distance < best.distance) best = { day, distance, top: rect.top };
    }
    const day = best?.day ?? days[0]!;
    return { day, minutes: (event.clientY - (best?.top ?? 0)) / pixelsPerMinute };
  }

  function snapped(minutes: number) {
    return clamp(snapMinutes(minutes, $settings.snapStepMinutes), 0, MINUTES_PER_DAY);
  }

  function beginDrag(event: PointerEvent, drag: Drag, startMinutes: number, endMinutes: number, day: string) {
    if (event.button !== 0 || event.pointerType === "touch" || dragState) return;
    event.preventDefault();
    event.stopPropagation();
    dragState = {
      drag,
      day,
      startMinutes,
      endMinutes,
      originX: event.clientX,
      originY: event.clientY,
      started: drag.kind === "resize-start" || drag.kind === "resize-end",
      committing: false,
    };
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("keydown", handleKeyDown);
  }

  function startCreate(event: PointerEvent, day: string) {
    if ((event.target as HTMLElement).closest(".timebox-card")) return;
    const step = $settings.snapStepMinutes;
    const start = Math.min(snapped(pointerPosition(event).minutes), MINUTES_PER_DAY - step);
    beginDrag(event, { kind: "create", day, anchorMinutes: start }, start, start + step, day);
  }

  function startMove(event: PointerEvent, day: string, box: TimeBox) {
    if ((event.target as HTMLElement).closest("a, input, button, .timebox-resize-handle")) return;
    const grabOffsetMinutes = pointerPosition(event).minutes - box.startMinutes;
    beginDrag(event, { kind: "move", box, sourceDay: day, grabOffsetMinutes }, box.startMinutes, box.endMinutes, day);
  }

  function startResize(event: PointerEvent, day: string, box: TimeBox, edge: "start" | "end") {
    const kind = edge === "start" ? "resize-start" : "resize-end";
    beginDrag(event, { kind, box, sourceDay: day }, box.startMinutes, box.endMinutes, day);
  }

  function handlePointerMove(event: PointerEvent) {
    if (!dragState || dragState.committing) return;
    const { drag } = dragState;
    const movedFar =
      Math.abs(event.clientX - dragState.originX) + Math.abs(event.clientY - dragState.originY) > DRAG_THRESHOLD_PIXELS;
    if (!dragState.started && !movedFar) return;
    dragState.started = true;

    const position = pointerPosition(event);
    const step = $settings.snapStepMinutes;
    const pointerMinutes = snapped(position.minutes);

    if (drag.kind === "create") {
      dragState.startMinutes = Math.min(drag.anchorMinutes, pointerMinutes);
      dragState.endMinutes = Math.max(drag.anchorMinutes + step, pointerMinutes);
    } else if (drag.kind === "move") {
      const duration = drag.box.endMinutes - drag.box.startMinutes;
      const start = clamp(snapped(position.minutes - drag.grabOffsetMinutes), 0, MINUTES_PER_DAY - duration);
      dragState.day = position.day;
      dragState.startMinutes = start;
      dragState.endMinutes = start + duration;
    } else if (drag.kind === "resize-start") {
      dragState.startMinutes = Math.min(pointerMinutes, drag.box.endMinutes - step);
    } else {
      dragState.endMinutes = Math.max(pointerMinutes, drag.box.startMinutes + step);
    }
  }

  async function handlePointerUp() {
    if (!dragState || dragState.committing) return;
    removeDragListeners();
    const state = dragState;
    state.committing = true;
    const { drag } = state;

    try {
      if (drag.kind === "create") {
        const endMinutes = state.started
          ? state.endMinutes
          : Math.min(state.startMinutes + $settings.defaultDurationMinutes, MINUTES_PER_DAY);
        state.started = true;
        state.endMinutes = endMinutes;
        await controller.createTimeBox(drag.day, state.startMinutes, endMinutes);
      } else if (!state.started) {
        await controller.revealTimeBox(drag.sourceDay, drag.box);
      } else if (
        state.day !== drag.sourceDay ||
        state.startMinutes !== drag.box.startMinutes ||
        state.endMinutes !== drag.box.endMinutes
      ) {
        await controller.retimeTimeBox(drag.sourceDay, drag.box, state.day, state.startMinutes, state.endMinutes);
      }
    } finally {
      dragState = null;
    }
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key !== "Escape" || !dragState || dragState.committing) return;
    removeDragListeners();
    dragState = null;
  }

  function removeDragListeners() {
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", handlePointerUp);
    window.removeEventListener("keydown", handleKeyDown);
  }

  $effect(() => removeDragListeners);
</script>

<div class="timebox-planner" class:is-week={mode === "week"}>
  <div class="timebox-toolbar">
    <div class="timebox-toolbar-group">
      <button class="clickable-icon" aria-label="Previous" use:icon={"chevron-left"} onclick={() => step(-1)}></button>
      <button class="timebox-today-button" onclick={() => (anchorDay = today())}>Today</button>
      <button class="clickable-icon" aria-label="Next" use:icon={"chevron-right"} onclick={() => step(1)}></button>
    </div>
    <button
      class="timebox-toolbar-title"
      aria-label="Open daily note"
      onclick={() => mode === "day" && controller.openDailyNote(anchorDay)}>{title}</button
    >
    <div class="timebox-mode-switch">
      <button class:is-active={mode === "day"} onclick={() => (mode = "day")}>Day</button>
      <button class:is-active={mode === "week"} onclick={() => (mode = "week")}>Week</button>
    </div>
  </div>

  <div class="timebox-scroller" bind:this={scroller}>
    {#if mode === "week"}
      <div class="timebox-day-headers">
        <div class="timebox-ruler-spacer"></div>
        {#each days as day (day)}
          <button
            class="timebox-day-header"
            class:is-today={day === $now.day}
            aria-label="Open daily note"
            onclick={() => controller.openDailyNote(day)}
          >
            <span class="timebox-day-name">{formatDay(day, "ddd")}</span>
            <span class="timebox-day-number">{formatDay(day, "D")}</span>
          </button>
        {/each}
      </div>
    {/if}

    <div class="timebox-grid" style:height="{MINUTES_PER_DAY * pixelsPerMinute}px">
      <div class="timebox-ruler">
        {#each HOURS as hour (hour)}
          <div class="timebox-hour-label" style:top="{hour * 60 * pixelsPerMinute}px">
            {formatMinutes(hour * 60)}
          </div>
        {/each}
      </div>

      {#each days as day (day)}
        {@const plan = $plans[day]}
        {@const boxes = plan?.boxes ?? []}
        {@const placements = placeSideBySide(boxes)}
        <div
          class="timebox-column"
          class:is-today={day === $now.day}
          bind:this={columnElements[day]}
          role="presentation"
          onpointerdown={(event) => startCreate(event, day)}
        >
          {#each HOURS as hour (hour)}
            <div class="timebox-hour-line" style:top="{hour * 60 * pixelsPerMinute}px"></div>
          {/each}

          {#each boxes as box (box.line)}
            {@const placement = placements.get(box)!}
            <TimeBoxCard
              {controller}
              {day}
              {box}
              sourcePath={plan?.file?.path ?? ""}
              top={box.startMinutes * pixelsPerMinute}
              height={(box.endMinutes - box.startMinutes) * pixelsPerMinute}
              left="{(placement.column / placement.columnCount) * 100}%"
              width="{100 / placement.columnCount}%"
              isPast={isPast(day, box)}
              isGhost={isDragged(day, box)}
              onMoveStart={(event) => startMove(event, day, box)}
              onResizeStart={(event, edge) => startResize(event, day, box, edge)}
            />
          {/each}

          {#if dragState?.started && dragState.day === day}
            <div
              class="timebox-draft"
              style:top="{dragState.startMinutes * pixelsPerMinute}px"
              style:height="{(dragState.endMinutes - dragState.startMinutes) * pixelsPerMinute}px"
            >
              <span class="timebox-card-time">{formatTimeRange(dragState.startMinutes, dragState.endMinutes)}</span>
              {#if dragState.drag.kind !== "create"}
                <span class="timebox-card-title">{dragState.drag.box.title}</span>
              {/if}
            </div>
          {/if}

          {#if day === $now.day}
            <div class="timebox-now-line" style:top="{$now.minutes * pixelsPerMinute}px"></div>
          {/if}
        </div>
      {/each}
    </div>
  </div>
</div>
