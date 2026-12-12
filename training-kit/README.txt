Digital Electronics Virtual Training Kit
========================================

Run it
------
Open index.html in a browser. That is all: there is no build step, no server, no login and nothing is
downloaded from the internet. (A local server such as `python -m http.server` also works but is not needed.)
Run the simulator tests with `node tests.js`, or open tests.html in a browser.

Files
-----
index.html           page structure and dialogs
style.css            base layout and component styles
ui-enhancements.css  design tokens (colours, wire width, grid ...) and the engineering-lab look
appearance.js        Customize window; only changes tokens, saved in this browser
ui-enhancements.js   dashboard, learning mode (all experiments, progress saved), live pin monitor, view toggles
app.js               main controller: board, wiring, undo/redo, rename, rotate, analyzer, PNG export
components.js        DOM for ICs, switches, clocks, LEDs, 7-segment displays
wiring.js            pin geometry, right-angled wire routing, net lookup
storage.js           save/load, JSON import/export, circuit file validation
ic-library.js        25 ICs: pinouts, models, truth tables (see "Verification status")
simulator.js         net-based logic simulator (0/1/X, power checks, shorts, contention, oscillation)
experiments.js       24 guided experiments, including your four circuits
tests.js / tests.html automated tests for the simulator, ICs, experiments and file validation

Shortcuts
---------
Ctrl+Z undo, Ctrl+Y redo, Ctrl+S save, Del delete, Esc cancel wire/trace, F2 or double-click title rename,
R rotate IC, Shift+click a pin add to logic analyzer, ? help.

Verification status
-------------------
* The simulator and every IC model are covered by automated tests (truth tables, counting sequences, edge behaviour).
* Pinouts were written from standard TTL datasheet knowledge and cross-checked against each other, but NOT against
  datasheet PDFs. Check them before building real hardware. 74266 is marked UNVERIFIED in the app.
* 7476 is modelled as the falling-edge 74LS76, not the pulse-triggered original.
* Not implemented (pinout not certain): 74147, 74148, 74154, 74181, 74121, 74244, 74245.

Customize
---------
Presets (Engineering Lab, Blueprint, Green PCB, Paper lab, High contrast), accent and logic colours, board / IC /
panel colours, LED colour, wire colouring (per wire, single colour, or by logic level), wire palette, thickness and
corner radius, board pattern, theme, font, density, button shape, logo and board background image (images are
shrunk automatically). A custom colour overrides the dark/light theme until you press Reset.
