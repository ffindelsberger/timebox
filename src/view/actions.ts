import { Keymap, setIcon } from "obsidian";

import type { TimeboxController } from "../controller";

export function icon(node: HTMLElement, name: string) {
  setIcon(node, name);
  return {
    update(next: string) {
      setIcon(node, next);
    },
  };
}

export interface MarkdownParams {
  controller: TimeboxController;
  markdown: string;
  sourcePath: string;
  /** Note line of each task, in the order the tasks appear in `markdown`. */
  taskLines: number[];
  onToggleTask: (line: number) => void;
}

export function renderedMarkdown(node: HTMLElement, params: MarkdownParams) {
  let current = params;

  const render = () =>
    current.controller.renderMarkdown(node, current.markdown, current.sourcePath, () => {
      node.querySelectorAll<HTMLElement>("input.task-list-item-checkbox").forEach((checkbox, index) => {
        const line = current.taskLines[index];
        if (line !== undefined) checkbox.dataset.line = String(line);
      });
    });

  const handleClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement;
    const checkbox = target.closest<HTMLElement>("input.task-list-item-checkbox");
    if (checkbox?.dataset.line) {
      event.preventDefault();
      event.stopPropagation();
      current.onToggleTask(Number(checkbox.dataset.line));
      return;
    }
    const link = target.closest("a.internal-link");
    const linkText = link?.getAttribute("data-href");
    if (linkText) {
      event.preventDefault();
      event.stopPropagation();
      current.controller.openLink(linkText, current.sourcePath, Keymap.isModEvent(event));
    }
  };

  let cleanup = render();
  node.addEventListener("click", handleClick);

  return {
    update(next: MarkdownParams) {
      const needsRender =
        next.markdown !== current.markdown ||
        next.sourcePath !== current.sourcePath ||
        next.taskLines.join() !== current.taskLines.join();
      current = next;
      if (!needsRender) return;
      cleanup();
      cleanup = render();
    },
    destroy() {
      cleanup();
      node.removeEventListener("click", handleClick);
    },
  };
}
