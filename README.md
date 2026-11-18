# Timebox

An Obsidian plugin for planning your day in time boxes.

A time box is a line with a time range in the planner section of your daily
note. **Everything you write below it belongs to that time box**: tasks, notes,
quotes, sub-headings, until the next time box starts. The timeline shows that
content inside the box, and new time boxes never end up in the middle of
another box's notes.

```markdown
# Day planner

- 09:30 - 11:00 WIS
    - [ ] Prepare document
    - [ ] Prisma flow

Text written below the entry also belongs to WIS.

> So does this quote.

- 11:40 - 14:00 OpusDNS
```

## Views

- **Day view** in the right sidebar (ribbon icon or the command *Timebox: Open day view*).
  It follows the daily note you have open.
- **Week view** in a tab (command *Timebox: Open week view*). Every view can switch
  between Day and Week.

In both views you can:

- **Draw a time box**: drag on an empty spot. A click creates a box with the default duration.
- **Move** a box by dragging it. In the week view you can drag it to another day.
  Its whole content moves with it.
- **Resize** a box by dragging its top or bottom edge.
- **Open** a box in the daily note by clicking it.
- **Tick tasks** directly in the box.
- **Right-click** a box to show it in the note or to delete it with all of its content.

When a box changes its time, the plugin moves the whole block in the note so
the planner stays in chronological order.

In a daily note, every time box is shown as a card, so you can see where it
starts and ends. This works in the editor and in reading view. The note itself
stays plain markdown.

## Time box format

Time boxes are read from the section below the planner heading (default
`# Day planner`). If a daily note has no such heading, it is added when you
create the first time box. With an empty heading setting the whole note is used.

Two formats are recognized, and you choose which one new time boxes use:

| Format    | Example                         | The time box ends at                                 |
| --------- | ------------------------------- | ---------------------------------------------------- |
| List item | `- 09:00 - 10:00 Deep work`     | the next time box or the next heading                |
| Heading   | `## 09:00 - 10:00 Deep work`    | the next time box or a heading of the same level or higher |

Only unindented list items count as time boxes, so indented items with times
stay content of their time box. A list time box may be a task (`- [ ] 09:00 - 10:00 ...`)
and may start with tags (`- #work 09:00 - 10:00 ...`). Times use the 24-hour
format `HH:mm`. A box without an end time lasts until the next box starts.

Daily notes are found through the core Daily notes plugin or the Periodic Notes
plugin, including their folder, date format and template.

## Development

```sh
npm install
npm run dev        # rebuilds main.js on change
npm run build      # production build
npm run typecheck  # tsc and svelte-check
npm test           # vitest
```

To try it in a vault, copy or symlink `main.js`, `manifest.json` and
`styles.css` into `<vault>/.obsidian/plugins/timebox/` and enable the plugin.

The parsing and editing of daily notes lives in `src/timebox/` as plain
functions without Obsidian dependencies, so it is covered by unit tests. The
views are Svelte components in `src/view/`.

The idea and the timeline UI are inspired by
[Day Planner](https://github.com/ivan-lednev/obsidian-day-planner) and
[Day Planner Enhanced](https://github.com/jagaldol/obsidian-day-planner-enhanced).
