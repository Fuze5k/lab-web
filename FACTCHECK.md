# How the six bundled scenes were checked

**Who:** Claude, an AI model. It wrote the texts, drew the models and checked both. No engineer, scientist or teacher has reviewed them.
**When:** a first pass on 2026-12-06 (below) and a second on 2026-12-24.

## Second pass, 2026-12-24

The pages in this table were fetched by an automated reader that returned quotes from them; the pages were not read in full.
"Matches" means the quote supports the sentence on the site.

| Scene | On the site | Source and quote | Result |
|---|---|---|---|
| greenhouse-effect | about 30% of sunlight bounces back; most of the rest warms land and ocean | [NASA, Earth's energy budget](https://science.nasa.gov/earth/earth-observatory/climate-and-earths-energy-budget): "About 29 percent ... is reflected back to space", 23% absorbed by the air, "48 percent ... absorbed by the surface" | matches |
| greenhouse-effect | more than 30 °C colder without greenhouse gases; about +15 °C today | same page: "more than 30 degrees warmer than it would be", "about 15 degrees Celsius on average" | text changed: was "-18 °C ... (a textbook estimate)" |
| greenhouse-effect | a little infrared slips straight out, the rest leaves from higher, colder air | same page: "the amount that directly escapes to space is only about 12 percent", radiating level "roughly 5-6 kilometers" | text changed: was "passes through gaps" |
| greenhouse-effect | a little under half of the Sun's energy is visible | [Wikipedia, Sunlight](https://en.wikipedia.org/wiki/Sunlight): "42 to 43 percent visible" at the ground | text changed: was "about half" |
| heat-pump | 2.5 to 4 units of heat per unit of electricity, less on very cold days | [IEA](https://www.iea.org/reports/the-future-of-heat-pumps/how-a-heat-pump-works): "around four"; [Energy Systems Catapult field trial](https://es.catapult.org.uk/news/heat-pumps-shown-to-be-three-times-more-efficient-than-gas-boilers/): median 2.80, "2.44 ... on the coldest days" | matches |
| heat-pump | what compressor, condenser, valve and evaporator do | [Wikipedia, Heat pump and refrigeration cycle](https://en.wikipedia.org/wiki/Heat_pump_and_refrigeration_cycle) | matches |
| hydro-dam | about 14% of the world's electricity | [Ember, Global Electricity Review 2025](https://ember-energy.org/latest-insights/global-electricity-review-2025/): "14.3%" (2024) | matches |
| hydro-dam | penstock, turbine, shaft, generator | [USGS](https://www.usgs.gov/special-topics/water-science-school/science/hydroelectric-power-how-it-works) | matches |
| hydro-dam | big plants turn about 90% of the water's energy into electricity | **no page opened** (two did not answer, one refused); search summaries of FERC, BPA and Bureau of Reclamation pages all say about 90% | not confirmed at the source |
| four-stroke-engine | four strokes, two turns per cycle, camshaft at half speed; intake valve open on intake, both shut on compression, exhaust valve open on exhaust | [Wikipedia, Four-stroke engine](https://en.wikipedia.org/wiki/Four-stroke_engine): "720° of crankshaft rotation", "camshaft rotating at half the speed of the crankshaft" | matches; that both valves stay shut on the power stroke was not in the quotes |
| four-stroke-engine | the spark fires just before the top | [Wikipedia, Ignition timing](https://en.wikipedia.org/wiki/Ignition_timing): "prior to the point where the combustion chamber reaches its minimum size" | matches |
| pin-tumbler-lock | springs, key pins, driver pins, shear line, cam and bolt | [Wikipedia, Pin tumbler lock](https://en.wikipedia.org/wiki/Pin_tumbler_lock): "the pins straddle the shear point, preventing the plug from rotating" | matches |
| neural-network | weighted sum, then a non-linear function; the error goes back, then the weights are nudged | [Wikipedia, Artificial neuron](https://en.wikipedia.org/wiki/Artificial_neuron), [Backpropagation](https://en.wikipedia.org/wiki/Backpropagation) | text changed: backpropagation finds the shares, a separate step changes the weights |

Everything not in the table (for example the flywheel, the transformer, why a dam is widest at the bottom) rests on
the model's own knowledge and was not looked up.

## The models

They are simplified and not to scale. What automatic tests check (`tests/`):

- **Engine** (`tests/engine.test.ts`): one crank angle places every part. The rod keeps its length and joins both pins at every half degree; the
  cam touches the valve stem at every angle and turns at half speed; each valve is open only in its own stroke; an open valve never reaches the
  piston; the spark comes once per cycle just before the top; no gas dot is ever inside or below the piston.
- **Lock** (`tests/lock.test.ts`): without the key all five driver pins cross the shear line; the key never runs through a pin on its way in; the
  plug turns only when all five splits are on the line.
- **Paths** (`tests/models.test.ts`): refrigerant, water, electricity and infrared run through the parts they are about.

Known simplifications: the engine has one crank arm instead of two, no flywheel, valve timing without overlap, and a combustion space drawn
larger than in a real engine so that the gas can be seen (about 6.5 to 1 instead of about 10 to 1). The heat pump's outdoor unit has no case. The atmosphere is
drawn far too thick. Nothing here is a physics simulation: gas, water and heat are drawn moving, not calculated.

## First pass, 2026-12-06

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
