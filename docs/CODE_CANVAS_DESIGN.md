# Code canvas: design record

Written 2026-12-08 after the first UI pass. It records what the code canvas looks like, why,
what was looked up first, and what was rejected. Read it before changing anything under
`apps/web/src/components/code-canvas/` or `apps/web/src/styles/code-canvas.css`.

The design standard for this project is a file kept outside the repository (see `CLAUDE.md`).
This document is the project's own record of the decisions taken from it.

## 1. Subject, audience, main job

- **Subject.** A codebase drawn as a hierarchy of blocks: project, folder, file, class,
  function. The model is a schematic editor, where you descend into a sub-circuit.
- **Audience.** A programmer, and the coding agents working beside them, who read call
  graphs, UML and compiler output every day.
- **Main job.** See what one level holds and how its parts depend on each other, know which
  of those links are certain and which are guesses, and go one level in.

## 2. What was looked up, and what was taken

| Source                                                                                                                                                                                                                                                                                                                                                                       | What was taken                                                                                                                                                                                                                                |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schematic drawing guides: [University of Southampton](https://southampton.ac.uk/~bim/notes/cad/guides/schematics.html), [Carnegie Mellon IDeATe](https://courses.ideate.cmu.edu/60-223/s2021/reference/schematics), [TU Delft](https://icdvm5.ewi.tudelft.nl/parts/appendices/schematics), [Altium](https://resources.altium.com/p/creating-elegant-and-readable-schematics) | Signals run left to right, inputs enter on the left and outputs leave on the right. Wires are straight runs with right-angle corners. So a level is layered left to right, callers before what they call, and edges are drawn as wires.       |
| UML notation: [Virginia Tech OpenDSA](https://opendsa-server.cs.vt.edu/OpenDSA/Books/CS2/html/IntroUML.html), [University of Maryland](https://terpconnect.umd.edu/~austin/nsf-crcd/uml-diagrams.html), [Visual Paradigm guide](https://s.visual-paradigm.com/guide/comprehensive-guide-to-uml-basic-notations/)                                                             | A package is a rectangle with a tab; a class is a box with a rule under its name; inheritance ends in a hollow triangle at the parent; a dependency ends in an open arrowhead. These became the folder and class outlines and the arrowheads. |
| Flowchart symbols, ISO 5807:1985: [ISO catalogue entry](https://www.iso.org/standard/11955.html), [Lucid's symbol reference](https://lucid.co/lucidchart/flowchart-symbols)                                                                                                                                                                                                  | The "predefined process", a rectangle with a second vertical line inside each end, stands for a routine defined elsewhere. It became the outline of a function and of a method.                                                               |
| Sourcetrail and its fork [NumbatUI](https://github.com/quarkslab/NumbatUI), [Sourcetrail changelog](https://www.softpedia.com/progChangelog/COATI-Changelog-253758.html)                                                                                                                                                                                                     | One level of dependencies at a time limits clutter, and edges must be kept from crossing nodes. The canvas already shows one level; the second point became routed wires.                                                                     |
| Edge bundling surveys: [Utrecht, visual exploration of software dependencies](https://webspace.science.uu.nl/~telea001/SoftVis/Dependencies), [yFiles bundling notes](https://docs.yworks.com/yfiles-html/dguide/layout-edge_bundling/)                                                                                                                                      | Bundled curves hide which nodes an edge connects. Rejected for this canvas: lifting already merges edges, and a wire you can follow matters more than a smooth bundle.                                                                        |

No code was copied from any of these tools.

## 3. The idea

The canvas is an **engineering drawing of the code**. Three things follow from that and are
the whole visual system.

1. **A block's outline is its kind.** Folder, file, class and function are drawn with the
   symbols programmers already know from UML and flowcharts (`BlockShape.tsx`). The kind is
   also written in a word on the block. It is never a colour.
2. **Ink, pencil, redline.** On a drawing, ink is final, pencil is provisional and red marks
   what a reviewer must look at. Here ink is what the indexer knows for certain (text,
   outlines, exact edges), pencil is a guess (edges matched by name only, dashed), and
   redline is what needs a look (calls that got no edge, failures). The only other colour
   is the accent of section 4, for what the user picked.
3. **Guesses do not shape the drawing.** The layout is computed from exact edges first
   (section 6), so one wrong name match cannot rearrange a level.

The one bold element is the set of block outlines. Everything around them is plain.

## 4. Tokens

All colours are in `apps/web/src/styles/code-canvas.css`, set on the canvas root (`.cc`).

| Token      | Role                                               | Light     | Dark      |
| ---------- | -------------------------------------------------- | --------- | --------- |
| `paper`    | The canvas                                         | `#f1f4f9` | `#161616` |
| `sheet`    | Bars, the side panel, the code editor              | `#fbfcfe` | `#1e1e1e` |
| `block`    | The inside of a block                              | `#fbfcfe` | `#272727` |
| `terminal` | The ground of the terminal                         | `#f1f4f9` | `#1e1e1e` |
| `wash`     | Hover, the fill of the selected block              | `#e4e9f2` | `#323232` |
| `rule`     | Dividers                                           | `#b9c3d6` | `#404040` |
| `ink`      | Text                                               | `#16245a` | `#ebebeb` |
| `ink-2`    | Secondary text                                     | `#36456f` | `#b8b8b8` |
| `pencil`   | Guessed wires, notes                               | `#5b6781` | `#9e9e9e` |
| `line`     | Block outlines, exact wires, the edges of controls | `#16245a` | `#b0b0b0` |
| `accent`   | The selected block, the focus ring, links          | `#16245a` | `#7fa8dc` |
| `redline`  | Unresolved calls, failures, changed blocks         | `#b3261e` | `#f28b82` |
| `literal`  | Strings and numbers, in the code panel only        | `#7a4e00` | `#cdb98f` |

- **The light theme is a whiteprint**: dark blue lines on white paper. Text, lines and the
  accent are one colour there, so nothing in it changed when `line` and `accent` were
  split from `ink`.
- **The dark theme is neutral grey** (since 2026-12-09). It was a blueprint, pale lines on
  Prussian blue, and the owner found a whole screen of navy tiring to work in. Now no
  surface has a tint: the canvas is near black, panels are one step lighter, blocks one
  step lighter again, so a block is a lit thing on a dark table and not a hole in it.
  Text is off-white. Lines are light grey, because white outlines on near black glare and
  compete with the text they frame. The one colour on the page is the accent, a calm blue,
  and it means "you picked this" or "you can follow this" and nothing else. Red still
  means "needs a look" and dashes still mean "guessed".
- **Terminal and code panel are the same surface in the dark theme** (`sheet`), so canvas,
  code and terminal read as three areas of one app. The sixteen ANSI colours of the dark
  terminal are muted to the same level, and strings and numbers in the code are a muted
  sand instead of a saturated orange.
- Light is the unconditional default. Dark applies when the system asks for it and nothing is
  stored, or when dark is chosen. The choice (system, light, dark) is stored and applied by
  `index.html` before the first paint.
- `code-theme.test.ts` reads the stylesheet and checks every text colour (the accent
  included) against every ground in both themes: all pairs are at 4.5 to 1 or better. It
  also checks that lines and the accent reach 3 to 1 on the grounds they are drawn on, that
  no dark surface has a tint, and that the dark surfaces step up in the order above.
- **These tokens do not reuse the pipeline builder's.** The existing tokens in
  `apps/web/src/index.css` are a single dark theme with a lavender and cyan palette. The
  design standard asks for light, dark and system, and lists that palette among the defaults
  to avoid, so the code canvas has its own set. The pipeline builder is unchanged.

**Type.** The interface uses the system font stack: this is a local tool that sits beside an
editor and a terminal, it must work offline, and it loads no font file. Code identifiers
(block names, node IDs, paths, signatures) use a monospace stack, the same one the code panel
is given, so a name on a block and the same name in the editor look alike. Monospace is used
for those data values only, never for a label or a sentence.

**Sizes.** Interface text is 14 px or larger, the second and third line of a block included
(since 2026-12-09; they were 13 px). One thing is smaller, on purpose: the count on a wire
is 12 px, dense data on a canvas that zooms.

## 5. Layout of the page

One sentence: the canvas takes the width, a bar above it holds the path of the open level,
the side panel holds the code of the node in focus, and a bar below holds the index facts.

- The breadcrumb uses the separators of a node ID: `/` between folders and files, `::`
  between a file and a name in it, `.` between names. It reads like the ID of the open node.
- A place in a file is written `path:line`, as compilers and editors write it.
- Below 1024 px the side panel moves under the canvas. Checked at 390 and 800 px: no sideways
  page scroll.
- State that survives a refresh: the open level and the selected block (URL hash), the theme,
  the panel width, the open tab, and whether the legend is open (local storage).
- The legend is closed by default: the kind is written on every block, so the drawing can be
  read without it. Opening it shows each symbol itself.
- The overview map appears only from 30 blocks. A smaller level is all on screen after a fit.

## 6. Layout of a level

- Up to 150 blocks: layered, left to right, by elkjs, with orthogonal routing. The wires use
  the routes elkjs returns.
- **Two passes.** First only wires with at least one exact edge are laid out; that fixes the
  layers. Then the wires that are only name matches are added, each pointing the way the first
  pass already runs. On `libs` in the test repository, 10 exact wires form four clean layers
  and 10 guessed wires close cycles between them; with one pass the level came out as one row.
- A wire with exact edges is weighted by their number when elkjs has to break a cycle.
- A guess between two blocks of the same layer is drawn straight between them.
- Above 150 blocks: a grid in source order.
- Once the user moves a block, the level is theirs: positions are saved and wires run from
  block to block, because a route is right only for the positions it was computed with.

## 6a. Large levels (added 2026-12-08, second pass)

A level above 150 blocks is not a drawing any more, it is a wall. Four things make it
usable. Sources looked up first:

| Source                                                                                                                                                                                                                                                                                          | What was taken                                                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| IEC 61082-1, rules for diagrams in electrotechnology: [edition 3 preview](https://www.vde-verlag.de/iec-normen/preview-pdf/info_iec61082-1{ed3.0}b.pdf), [catalogue entry](https://standards.iteh.ai/catalog/standards/iec/129a81b3-4c7b-4bd9-92c1-2e90fd482ca2/iec-61082-1-2014)               | The standard has a clause on boundary frames (7.1.5): a frame drawn round parts that belong together without being one component. The long-dash, short-dash line is the usual way to draw it; the clause's own text was not read.   |
| Fuzzy finders and their scoring: [zf](https://github.com/natecraddock/zf), [hotfuzz](https://github.com/axelf4/hotfuzz), [NeoMutt's guide](https://docs.neomutt.org/howto/fuzzy-search.html), [a Vim patch on fuzzy matching](https://groups.google.com/g/vim_dev/c/n1IoqeX1jlA/m/Hi_Yl5zIGAAJ) | A match at the start of a word, of a path part or of a camel-case hump counts more; letters close together count more than letters far apart; a shorter candidate wins a tie; the file name matters more than the folders above it. |

- **Search (Ctrl+K, Cmd+K on a Mac).** One box over the whole project, by name and by path.
  Several words narrow the result. Enter opens the level that draws the chosen block and
  selects it there. It is a dialog, which the standard lists as something to avoid for
  dense tasks: this one is on screen for a few seconds and then gone, as the quick-open box
  of an editor is. It has no shadow; the page behind is veiled with the paper colour.
- **Filter.** Each level has a box that matches block names. In a drawing the blocks that
  do not match stay in place and step back, so the picture does not jump; the count is
  written beside the box. In the list the rows that do not match are left out, because a
  list has no positions to keep.
- **List view.** A large level opens as a list: name, kind, lines, used by, unresolved
  calls, and the group. A click on a heading sorts; a number column starts with the largest.
  A click selects a row, Enter or a double click opens it, the arrow keys move. The rows are
  plain elements with `content-visibility: auto`, so the browser skips the ones off screen
  and no scroll listener is needed. The view switch (Drawing, List, Groups) is on every
  level; only the default differs by size.
- **Groups.** A large level is divided into virtual groups (by the first words of the
  names, or by what calls what; see `packages/indexer/README.md`). The Groups view draws one
  block per group and a double click opens that group's own level. A group's outline is the
  one outline that is not a solid line: a boundary frame, because a group is made by the
  view and is not in the code. In the breadcrumb a group follows a `#`, as in its ID.

Decisions that could look like mistakes:

- **A dense drawing leaves out its thinnest wires.** More than two wires per block cover
  each other and the blocks. The drawing keeps the heaviest (the smallest count at which no
  more than two per block remain) and the level bar says how many of how many are drawn.
  The others are still counted on the blocks and listed in the side panel. On the 36 groups
  of `DeepAgentsApp`, 63 of 212 wires are drawn, those that stand for 3 edges or more.
- **Group labels are in the code face.** `on_key_*` is a pattern over identifiers, and
  `around run_agent` names a block.
- **Rows are 34 px high**, 44 px on a touch screen. The list is dense data.
- **The view is in the URL only when it is not the default**, so a link to a level stays
  short and a large level still opens as a list for whoever follows it.

Rejected:

- **Windowing the list with a scroll listener.** It works, and it is the kind of per-frame
  script the standard asks to avoid when the browser can do the job.
- **Showing groups by default for a large level.** The owner asked for the list as the
  default. Groups are one click away and the way back from a group leads to them.
- **A group as a node of the graph.** It would change node IDs and parents, which layouts,
  links and agents key on.

Checked in Chrome on Windows (window 1568 px wide) on `DeepAgentsApp`, 701 methods, in both
themes: search by initials, by name and by two words; opening a result into a list and into
a drawing; the filter in the list, in the drawing and in the groups view; sorting; arrow keys
and Enter in the list; the groups view, a group's level and the way back. The list was also
opened in frames 390 and 800 px wide: no sideways page scroll. The audit script on the list
view reports centred text on buttons, the code face on identifiers, and one inset shadow
that belongs to the code editor. Not checked: a touch screen, a screen reader, the
reduced-motion path, Lighthouse numbers.

## 6b. Live code: changes, editing, terminal (added 2026-12-09)

Source looked up first: how drawings mark what changed.
[Engineers Edge on drawing changes](https://engineersedge.com/drafting/drawing_changes.htm)
and the [SOLIDWORKS note on revision clouds](https://help.solidworks.com/2016/English/SOLIDWORKS/sldworks/c_Revision_Cloud_Overview.htm):
a changed area is enclosed in a cloud, and the cloud marks changes since the latest
revision only. Taken: the mark and its lifetime.

- **A changed block has a revision cloud round it**, in redline, with the word "changed"
  (or the number of changes) on the block. It is drawn outside the outline, so the outline
  still says the kind. The mark is on every level above the change too, so it can be
  followed down from the project. It goes when the block is selected and its code is on
  screen. Opening a file does not clear the marks inside it, because the reader has not
  yet seen which of its blocks changed. The status bar counts the marks and can clear all.
- **Nothing pulses.** The plan said "changed blocks pulse". A mark that stays until looked
  at says the same and needs no motion.
- **The status bar says what the last change did** and how long the redraw took, and says
  in redline when the connection to the server is lost.
- **Editing.** The code panel is the editor; there is no separate edit mode. An unsaved
  edit shows a bar with Save and Discard. A second file is not shown while an edit of the
  first is unsaved, so an edit cannot be lost by clicking elsewhere.
- **A conflict shows both versions** in the editor's own comparison, with two buttons that
  say what each does. Nothing is written until one is pressed.
- **Terminal.** A panel opened with a header button or Ctrl+`. Its ground and text are the
canvas tokens and the cursor does not blink. The sixteen ANSI colours are the one place
with colours that are not the canvas's own: programs choose them. Each set is checked at
4.5 to 1 on its paper (`terminal-theme.test.ts`), and a colour a program picks itself is
  moved until it reaches that ratio.
- **The terminal never hides the canvas** (added 2026-12-09). It sits under the canvas or
  on its right (a button in its header says which it moves to), and the bar between the
  two is dragged or moved with the arrow keys. The canvas keeps 260 px of height or 380 px
  of width whatever the bar is asked to do, on any window; when a right dock has no room
  the terminal is drawn below until the room returns. Dock and sizes are remembered.
  Hiding the panel keeps the terminal and its connection, so nothing on its screen is lost.
- **Keys in the terminal** (`terminal-keys.ts`). With the focus in the terminal every key
  goes to the shell: Tab, Shift+Tab, Esc, the arrows, Ctrl+C, Ctrl+R, Ctrl+L, Ctrl+K. The
  exceptions follow Windows Terminal and the terminal of VS Code: Ctrl+V, Ctrl+Shift+V and
  Shift+Insert paste; Ctrl+C copies when text is selected and interrupts when not;
  Ctrl+Shift+C copies; on Windows a right click copies the selection or pastes (Shift
  keeps the browser's menu); Shift+Enter sends Escape and Return, which a coding agent's
  prompt reads as a new line; Ctrl+` stays the panel's own toggle.
- **A paste of several lines is asked about when the shell would run it line by line.**
  A program that turned bracketed paste on (a coding agent's prompt) gets the paste as
  one. PowerShell did not, so text copied from a document would be executed line by line;
  a bar in the panel offers to paste the lines, paste them as one line, or drop them. It
  is a bar and not a dialog, and Enter and Escape answer it.
- **The session link page.** A tab without the token is told what is missing and where the
  link is, in sentences, instead of an error code.
- **The page with no server** (added 2026-12-09). When nothing answers, the page says so
  and gives the command that starts the server, instead of showing the pipeline builder's
  login. It asks again every three seconds while its tab is on screen and opens by itself.
  Both pages are set at the top left like a document, not centred on the screen.

Fixed on the way: React Flow took the space key on the whole page for "hold space to pan",
so the editor never received a space; and the editor kept the other theme's colours when
the theme was switched without a reload.

Checked in Chrome on Windows, both themes: the session link page, a save, a conflict, the
change marks at three levels, the terminal. Not checked: a touch screen, a screen reader,
other browsers, the terminal with a full-screen program such as an editor inside it.

## 6c. Variables and uses (added 2026-12-09)

Two things joined the drawing: a module-level variable as a block, and the `references`
edge (a name used as a value without being called). Sources looked up first:

| Source                                                                                                                                                                                                                                                        | What was taken                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Flowchart symbols of ISO 5807: [Lucid's symbol reference](https://lucid.co/lucidchart/flowchart-symbols), [ISO catalogue entry](https://www.iso.org/standard/11955.html)                                                                                      | The "internal storage" symbol, a rectangle with one line inside its left edge and one under its top edge, stands for data held in memory. The standard's own text was not read; the meaning is the vendor's. |
| Line types of ISO 128: [ISO 128-20 sample](https://cdn.standards.iteh.ai/samples/1408/f62555427b87436eafe1e6abc5271860/ISO-128-20-1996.pdf), [IS 10714-21, the same text as an Indian standard](https://law.resource.org/pub/in/bis/S01/is.10714.21.2001.pdf) | Line type 04 is the long-dashed dotted line; its narrow form is the line for centre lines and reference lines.                                                                                               |

- **A variable is the internal-storage symbol, drawn lower and thinner than a function.**
  The block keeps the cell every block has (the layout depends on one size), and its outline
  takes the middle 56 px of it with a 1 px line. It has two lines of text: the name in the
  code face at normal weight, then "variable", its annotated type and one count. A file
  usually has more variables than a reader wants to look at, so they must not compete with
  the functions; a registry still stands out because of the wires that meet at it.
- **A use is a chain line.** A wire whose edges are all `references` is drawn long dash,
  dot, in ink, with the open arrowhead of a dependency. A drawing uses that line for a
  reference line, which is what the edge is. It does not collide with "dashed means
  guessed": a guess is short even dashes in pencil, and a guessed use (one that went
  through a guessed import) is a chain line in pencil. A wire that mixes calls and uses is
  drawn by its most common kind, as before.
- **The legend names both** in words: "variable or constant of a module" and "references:
  used as a value, not called".

Rejected: a parallelogram (the flowchart symbol for input and output, which a constant is
not); a cylinder (a database); a smaller cell for variables, which every layout routine
would have to learn; a second colour for uses.

## 6d. Opening a level, and what leaves it (added 2026-12-09)

Sources looked up first, for the pins:

| Source                                                                                                                                          | What was taken                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| [KiCad, schematic creation and editing](https://docs.kicad.org/8.0/en/eeschema/eeschema_schematic_creation_and_editing.html)                    | A sub-sheet is connected to its parent through sheet pins, and they sit on the left and right sides of the sheet's symbol. |
| Altium, [sheet entry](https://www.altium.com/documentation/cstu/sheet-entry?version=6.0) and [port](https://altium.com/documentation/cstu/port) | A port is drawn as a box with a pointed end, and the point follows the direction of the signal (input, output).            |

- **A level opens readable, not whole.** A level that fits is shown whole and centred,
  never enlarged past its designed size. A level that would have to shrink until a block's
  name is under 12 px is not shrunk: it opens at that size on the block that was picked,
  or else on its top left corner, and the rest is reached by panning. The overview map is
  shown whenever a level did not fit, however few blocks it has. (`level-viewport.ts`.)
  Before, every level was fitted whatever it cost, and a level of forty blocks opened as
  forty grey rectangles.
- **The view follows the canvas until the user takes it.** When the canvas changes size
  (the terminal is opened or docked, a panel is dragged, the window is resized) the level
  is shown again for the new size, unless the user has panned or zoomed since it opened.
- **The second and third line of a block are 14 px** (they were 13). The owner found
  them too small, and the standard's floor is 14. The block kept its size: the gap under
  the name gave the pixels.
- **Boundary pins.** Most edges of a level leave it, and they used to be two numbers on a
  block ("25 in") with no wire to show for them. Now each block outside the level that the
  level has edges with is a pin on the edge of the sheet: what uses the level on the left,
  what the level uses on the right, as on a sub-sheet of a schematic. The outside block is
  taken at the nearest level the two share, so from inside a file a sibling file is one
  pin and the whole test folder is another. A pin is a box with a pointed end; the point
  shows the way the edges run, left to right on both sides. It is drawn on the paper's own
  colour with a thin line, and its wires are lighter than the level's own: they say where
  the level is connected, not how it works inside. A pin stands at the height of the
  blocks it is wired to. Double-clicking it, or Enter on it, goes to that block.
- **At most eight pins a side, at most six wires a pin.** The outside blocks with the most
  edges get the pins and the bar above the level says how many others there are; a pin
  wired to many blocks draws its heaviest wires and says how many blocks it reaches. The
  full lists are in the side panel, as before.

Rejected: pins on the edge of the window instead of the edge of the drawing (they would
move against the blocks on every pan); a pin per outside function (hundreds, on a file
that the tests use); selecting a pin (it is not a block of the level, so there is nothing
of it to show in the panel of this level; going there is one double-click).

Checked in Chrome on Windows on `eo-tool-router`, both themes: the folder level
`src/eo_tool_router` (nine files, wider than the canvas: opens at the readable size with
the overview map, pins `scripts` and `tests` wired to the files they use), the file level
`obs.py` (fits whole, two pins), a double-click on the `tests` pin, and the refit when the
terminal is opened. Not checked: a level with more than eight outside blocks a side on a
real project in the browser (covered by a unit test), pins in the groups view, a touch
screen.

## 6e. The pipeline builder in local mode (added 2026-12-09)

The pipeline builder is the older half of FlowCode and has its own look, a single dark
theme that this standard would not pass. It is not redrawn here: the two canvases become
one when the statement-level view exists (the plan, section 8), and redrawing the builder
before that would be work thrown away. What was added to it for local mode follows the
builder's own controls, so that it does not look like a foreign part:

- **"Pipeline builder" in the header of the code canvas, "Code canvas" in the builder's
  toolbar.** Two plain links between the two views (`#/pipeline` and `#/code/...`), so
  the browser's back button works between them.
- **"Save to project"** in the builder's toolbar, in local mode only. It says in its
  tooltip which file it writes. After a save the toolbar names the file and links to it in
  the code canvas. When the file was changed by hand since it was generated, nothing is
  written and the toolbar asks, in place, with two buttons that say what each does
  ("Replace it", "Keep it"). There is no dialog.
- These controls are 12 px, under the standard's 14 px floor, because every control of
  that toolbar is. They go when the builder is redrawn.

## 7. Motion

One movement: when a level opens, the view glides to it in 220 ms. It shows where the new
level is. It is skipped under `prefers-reduced-motion`. Nothing moves at rest, nothing fades
in, and no control animates.

## 8. Decisions that could look like mistakes

- **Dashes mean "guessed", not "dependency".** UML draws a dependency dashed. Here the kind of
  an edge is its arrowhead and the dash is kept for the one thing a reader must not miss: that
  the edge may be wrong.
- **Monospace on the canvas.** Only for identifiers, which are code.
- **Hover text exists, and nothing lives only there.** A block's tooltip repeats its ID and
  call split, both of which are in the side panel. A wire's tooltip gives its breakdown by
  kind; the same edges are listed one by one under "Uses" and "Used by".
- **The handles React Flow needs are invisible** (`opacity-0` in `CodeBlockNode.tsx`). They
  are attachment points, not content; wires draw their own ends.
- **A single guessed edge has no label.** Its dashes already say it.

## 9. What the pass removed

Found by auditing the previous version against the standard:

| Was                                                                               | Rule it broke                                   | Now                                         |
| --------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------- |
| A coloured stripe on the left edge of every block                                 | Edge stripes                                    | Outline by kind                             |
| Kind in capitals with letter-spacing above the name, on blocks and in the panel   | Capital labels; a label above a title           | Name first, kind in a word under it         |
| Seven kind colours and three edge colours                                         | Colour as the only signal; colour as decoration | Shape and word; three roles of colour       |
| A coloured square before each breadcrumb part, `›` between parts and after counts | Decoration; an arrow on every item              | The ID's own separators                     |
| Facts joined with middle dots in the bar, the header, on blocks and on wires      | Meta strings joined by dots                     | Labelled values; sentences; commas          |
| One dark theme, grey text                                                         | A permanent dark mode                           | Light, dark and system                      |
| Text at 10 and 11 px almost everywhere                                            | Text under 14 px                                | 14 px, with the two exceptions in section 4 |
| Same rounded rectangle and soft shadow on blocks, legend and labels               | One radius and shadow on everything             | No shadows; shapes carry meaning            |
| Click-to-copy on the ID with no visible control                                   | A control must say what it does                 | A "Copy ID" button                          |
| "Loading…", "Indexing…" with ellipses; errors as bare messages                    | States must say what happened and what to do    | Each error names what failed                |
| Curved edges through the middle of other blocks                                   | Field convention (wires go around parts)        | Routed right-angle wires                    |
| A dotted grid behind the canvas                                                   | Decorative grid                                 | Plain paper                                 |
| Monaco loaded with its default dark theme and indent guides                       | Library defaults left unchanged                 | Themes built from the tokens                |

## 10. Options rejected

- **An icon per kind.** Icons at 14 px are harder to tell apart than outlines at block size,
  and they are what every code tool already does.
- **Merging the two directions between a pair of blocks into one wire.** It halves the wires
  but hides which direction a count belongs to.
- **A web font.** A network request, or a bundled file, for a tool that must open offline.
- **A drawing title block in the corner** for the index facts. It would be decoration: a bar
  with labelled values says the same in less space.
- **Keeping the legend open.** It cost a quarter of the height of a tall level.

## 11. Checked, and not checked

Checked in Chrome on Windows at 1920 px wide, in both themes, on the `deepagents` test
repository: the project level, a dense folder level, a file level with a selection, and a
class with 701 methods. Also: the stacked layout at 390 and 800 px (inside frames of that
width), a visible focus ring on the breadcrumb, Enter to select and to open a block, the
theme and the selection surviving a refresh.

Not checked: any browser other than Chrome; a real phone; a screen reader; the
reduced-motion path in a browser (the code path is one condition); Lighthouse numbers, which
were not measured.
