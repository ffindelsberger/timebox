<script lang="ts">
  import type { TimeboxController } from "../controller";
  import { getRenderableContent } from "../timebox/content";
  import type { TimeBox } from "../timebox/parse";
  import { formatTimeRange } from "../timebox/time";
  import { renderedMarkdown } from "./actions";

  interface Props {
    controller: TimeboxController;
    day: string;
    box: TimeBox;
    sourcePath: string;
    top: number;
    height: number;
    left: string;
    width: string;
    isPast: boolean;
    isGhost: boolean;
    onMoveStart: (event: PointerEvent) => void;
    onResizeStart: (event: PointerEvent, edge: "start" | "end") => void;
  }

  const {
    controller,
    day,
    box,
    sourcePath,
    top,
    height,
    left,
    width,
    isPast,
    isGhost,
    onMoveStart,
    onResizeStart,
  }: Props = $props();

  const COMPACT_HEIGHT_PIXELS = 36;

  const content = $derived(getRenderableContent(box));
  const isCompact = $derived(height < COMPACT_HEIGHT_PIXELS);
  const onToggleTask = (line: number) => void controller.toggleTask(day, line);
</script>

<div
  class="timebox-card"
  class:is-past={isPast}
  class:is-ghost={isGhost}
  class:is-compact={isCompact}
  class:is-done={box.status === "x" || box.status === "X"}
  style:top="{top}px"
  style:height="{height}px"
  style:left
  style:width
  role="button"
  tabindex="-1"
  onpointerdown={onMoveStart}
  oncontextmenu={(event) => {
    event.preventDefault();
    controller.showContextMenu(event, day, box);
  }}
>
  <div class="timebox-resize-handle is-start" role="presentation" onpointerdown={(event) => onResizeStart(event, "start")}></div>
  <div class="timebox-card-header">
    <span class="timebox-card-time">{formatTimeRange(box.startMinutes, box.endMinutes)}</span>
    {#if box.title}
      <span
        class="timebox-card-title"
        use:renderedMarkdown={{ controller, markdown: box.title, sourcePath, taskLines: [], onToggleTask }}
      ></span>
    {/if}
    {#each box.tags as tag (tag)}
      <span class="timebox-card-tag">{tag}</span>
    {/each}
  </div>
  {#if content.markdown.trim() !== "" && !isCompact}
    <div
      class="timebox-card-content markdown-rendered"
      use:renderedMarkdown={{ controller, markdown: content.markdown, sourcePath, taskLines: content.taskLines, onToggleTask }}
    ></div>
  {/if}
  <div class="timebox-resize-handle is-end" role="presentation" onpointerdown={(event) => onResizeStart(event, "end")}></div>
</div>
