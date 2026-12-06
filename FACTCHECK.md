# Fact check of the six bundled scenes (2026-12-06)

One pass over every title, summary, part card and step text. Claims that depend on a number were checked with a web search on 2026-12-06
(I read the search summaries, not the primary pages); the rest are standard textbook physics I checked against my own knowledge (not looked
up). Edits are in `src/scenes/*.json`.

| Scene | Was | Now | Why |
|---|---|---|---|
| four-stroke-engine | summary "One cylinder and four piston strokes" | says it is a petrol (gasoline) engine | the model has a spark plug, so it is not a diesel; diesel noted on the spark plug card |
| four-stroke-engine | "sucks a mix of air and fuel" | "draws fresh air and fuel" | suction wording is loose; direct injection adds fuel later |
| greenhouse-effect | Sun "mostly visible light" | about half visible, most of the rest near-infrared | the solar spectrum is not mostly visible |
| greenhouse-effect | "the rest warms the land and ocean" | "most of the rest" | about a quarter is absorbed by the atmosphere |
| greenhouse-effect | "-18 C instead of +15 C" | "roughly -18 °C ... (a textbook estimate)" | the figure depends on the assumed albedo; NASA's effective-temperature figure is about -20 °C, Wikipedia and textbooks say -18 °C |
| heat-pump | "typically 3 to 4 units of heat for 1 of electricity" | "roughly 2.5 to 4 ... less on very cold days" | field studies reported seasonal COP of 2.4-3.3 (British Columbia) and a median 2.8 year-round / 2.44 on cold days (UK); 3-4 is a manufacturer-style figure |
| heat-pump | "circles forever" | "circles in a closed loop" | not "forever" |
| hydro-dam | "The deeper it falls" | "The farther it falls" | wording |
| hydro-dam | "turbines turn up to about 90%" | "plants turn roughly 90%" | efficiency is a plant figure |
| hydro-dam | "roughly 15% of the world's electricity" | "about 14%" | Ember Global Electricity Review 2025: hydro 14.3% of global generation in 2024 |
| neural-network | neuron "multiplies, adds, passes on" | adds "applies a simple non-linear function" | without it a network is one linear map |
| neural-network | "now gives good answers on data it has never seen" | "can give ... if it learned patterns instead of memorising" | overfitting exists |
| pin-tumbler-lock | key cut card "a raised step ... its height lifts the stack" | "the height of the key under one pin stack ..." | real key cuts are notches; the wording mixed up "tall cut" and "deep cut" |
| pin-tumbler-lock | "Short key pins need tall cuts, tall key pins need shallow cuts" | "A short key pin needs a high part of the key under it; a long key pin needs a deeper cut" | the old sentence was correct only under a non-standard meaning of "cut" |
| pin-tumbler-lock | "cuts, from deep to shallow" | "five cuts line up" | the order is not deep-to-shallow in general |
| pin-tumbler-lock | "the bolt moves" | "Turning it moves a cam that pulls the bolt back" | mechanism |

Left as is: the heat pump's hot line "from the compressor to the indoor coil and on to the valve" (after the condenser the
line carries warm high-pressure liquid; "hot" is a simplification), the engine's straight connecting rod (already said on
its card), "About 30% bounces back" (Earth's albedo is about 0.30-0.31, UCAR).

Not checked: the geometry of the lock (how far each pin sits above the shear line in each step) was judged only by looking
at the screenshots in `evidence/`, not measured. Nobody outside this project has reviewed the texts.

Sources used on 2026-12-06: Ember Global Electricity Review 2025 (hydro 14.3% in 2024); UCAR Center for Science Education,
Earth's energy balance (albedo 31%, effective temperature 253 K / -20 °C); NASA Earth Observatory (effective temperature
about -20 °C); Wikipedia "Greenhouse effect" (-18 °C); NREL / BC field studies and Energy Systems Catapult UK monitoring
for heat-pump COP.
