# ConceptScene format, version `conceptlab/1`

One JSON document describes one explainer: a 3D model made of primitive parts, optional animated flows, and a list of steps.
The app renders it on the table in front of the user. The same format is what a frontier model returns in live mode, so the
validator (`tools/validate.py`, mirrored in `core/`) is the only gate between model output and the renderer.

Space: metres, +Y up, origin at the centre of the model's base. The model must fit in x,z in [-0.6, 0.6] and y in [-0.05, 1.1];
the app scales it to the table.

| Field | Rule |
|---|---|
| `schema` | exactly `"conceptlab/1"` |
| `id` | `^[a-z][a-z0-9-]{0,39}$` |
| `title` | 1-60 chars; `summary` 1-200 chars |
| `parts` | 3-40 parts |
| `flows` | 0-8 flows |
| `steps` | 3-8 steps |

**Part**: `id` (`^[a-z][a-z0-9_]{0,31}$`, unique), `name` (1-40), `shape` (`box` `sphere` `cylinder` `cone`), `pos` [x,y,z],
`size` [x,y,z] each 0.005-1.2 (sphere: diameters; cylinder and cone: x,z diameter, y height; the cone tip points +Y),
`color` `#RRGGBB`, optional `rot` [x,y,z] degrees, `opacity` 0.15-1 (default 1), `info` (1-240 chars, shown when the part is selected),
optional `anim` `{type: spin|pulse|bob, axis: x|y|z, speed: 0.05-2}` (spin: turns per second around the part's own local axis; pulse: +-10% scale cycles per second;
bob: +-2 cm along y, cycles per second). `rot` is Euler degrees applied as `R = Rz * Ry * Rx` (x first), about fixed world axes, positive counter-clockwise looking down the axis toward the origin. Part extents must stay inside the bounds above (a rotated part counts with its longest side
on every axis).

**Flow**: `id` (unique, same pattern as part ids), `label` (1-40), `color`, `points` (2-16 positions in the same space, inside the bounds),
`speed` (0.05-1 path lengths per second), optional `dots` (1-12, default 5). Dots travel along the polyline and loop.

**Step**: `title` (1-48), `text` (1-280), optional `highlight` (part ids; other parts are dimmed), `flows` (flow ids that run during
this step), `moves` (`[{part, pos}]`: the part glides to `pos`; moves accumulate over steps and reset when the user goes back).

On the website a bundled scene may also have a drawn model (`src/models/`): real shapes, and for machines a rig that moves the linked parts.
That is code, not part of the format: the file alone still gives a valid scene of plain shapes, and generated scenes never have one.

Cross references (`highlight`, `flows`, `moves.part`) must point to existing ids. Unknown keys are errors: a model that invents
fields is caught instead of silently ignored.
