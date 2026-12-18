# Skywell

A rooftop rainwater harvesting calculator for Chennai.

Put in your roof area, roof material, the number of people in the house and your
tank capacity. Skywell runs those numbers against Chennai's published monthly
rainfall and shows, month by month, how much water your roof would catch, how
many days of household supply that covers, when the tank spills, when it runs
dry, and what that saves against buying tanker water.

Live: _(the deployment URL is added at the top of the repository description)_

## The problem

Chennai gets about 1,408 mm of rain a year, almost all of it between October and
December, and still buys water by the lorry for much of the year. Rooftop
harvesting is mandatory for new buildings in Tamil Nadu, but the numbers people
are given are either a single annual figure ("you can harvest 50,000 litres") or
a vendor's estimate. Neither answers the questions a household actually has:

- How much of that rain lands on **my** roof?
- Will my tank hold it, or will most of it go down the drain in November?
- How many days of the year does it cover?
- What is it worth against the tanker I would otherwise order?

## The solution

A single page that answers those four questions with arithmetic you can check.
No sign-up, no tracking, no server, no API keys. It runs entirely in the browser
and stores your inputs only on your own device.

The model is a month-by-month water balance with the tank carrying over between
months, which is what makes the answer honest: a roof that catches plenty in a
wet November can still leave a household short in April, and the app shows that
rather than hiding it behind an annual total.

## Features

- **Live recalculation** as you type; nothing to submit.
- **Roof material** sets the runoff coefficient, from published CPWD ranges.
- **Monthly balance**: rain caught, water needed, water used, spilled, still to
  buy, and the tank level at the end of each month.
- **A chart** comparing household need with rainwater caught, month by month.
- **A full table** of the same numbers, including days of supply per month.
- **Money**: litres used priced at the Chennai water board's domestic tanker
  rate, which you can change.
- **Assumptions in the open**: litres per person per day, the system loss
  allowance, the tanker rate and the starting tank level are all editable, and
  every source is linked on the page.
- **A water balance check** printed under the table, so the arithmetic is
  visibly self-consistent.
- **Your inputs are remembered** on your device between visits.
- **Mobile and desktop** layouts, keyboard accessible, no external fonts or
  scripts.

## Stack

Plain HTML, CSS and JavaScript. No framework, no build step, no dependencies, no
network calls. Three files do the work:

| File | What it does |
| --- | --- |
| `index.html` | Page structure and the written explanation |
| `styles.css` | All styling, responsive layout, chart colours |
| `calc.js` | The rainfall data, the coefficients and the water balance model (pure functions) |
| `app.js` | Reads the form, renders the stats, chart and table |

## Run it

Any static file server works, because there is nothing to build:

```bash
git clone <this repo>
cd skywell
python3 -m http.server 8000
# open http://localhost:8000
```

Opening `index.html` directly in a browser also works.

### Tests

The model has a small test suite with no dependencies:

```bash
node test/calc.test.js
```

It checks the published rainfall total, the harvest formula against a
hand-worked example, that every month balances, that a huge tank never spills
while a tiny one does, the no-people and no-roof edge cases, that savings match
litres used, and that junk input is clamped rather than crashing.

## How the numbers are made

1. **Harvest** = roof area (m²) × rainfall (mm) × runoff coefficient × system
   efficiency. One square metre catching one millimetre holds exactly one litre,
   so the units work out with no conversion factor.
2. **Need** = people × litres per person per day × days in the month.
3. **Balance**, month by month: tank level + new rain, minus what the household
   uses; anything above tank capacity spills, anything the rain does not cover
   is bought, and the remainder carries into the next month.
4. **Saving** = litres used × tanker price per litre.

### Sources

- **Rainfall**: India Meteorological Department, Climatological Normals
  1991-2020, Chennai. Monthly figures in millimetres, annual total 1,408.4 mm:
  Jan 20.0, Feb 4.7, Mar 3.4, Apr 17.5, May 49.7, Jun 75.4, Jul 113.1,
  Aug 141.4, Sep 143.9, Oct 278.3, Nov 377.3, Dec 183.7.
  Table: <https://en.wikipedia.org/wiki/Chennai#Climate>
- **Runoff coefficients and the 0.80 loss allowance**: CPWD, *Rain Water
  Harvesting and Conservation Manual* (2002), Table No. 2 and section 2.7.
  <https://erp.cpwd.gov.in/documents/126193/858b465c-40ed-b40c-194e-e5404ce43592>
- **135 litres per person per day**: CPHEEO planning norm for cities with piped
  supply and an existing or planned sewerage system.
  <https://www.megphed.gov.in/standards/domestic_non_domestic_needs.htm>
- **Tanker rate**: CMWSSB domestic tariff, ₹578 for a 6,000 litre lorry, which is
  ₹96.33 per 1,000 litres, as reported in December 2026.
  <https://www.livechennai.com/detailnews.asp?catid=&newsid=85642>

## What it does not claim

- The rainfall is a 30-year **normal, not a forecast**. Real years are lumpier:
  a single cyclone can drop a large share of the annual rain in two days, and a
  dry year can deliver about half.
- The model steps **month by month**, so it cannot see that one downpour would
  fill a small tank in an hour. The spill figure is a floor, not a ceiling.
- It is **rooftop supply only**: water for flushing, washing and gardening, not
  drinking water without treatment. It does not model borewell recharge.
- It assumes **one tank**. Add a sump and an overhead tank together, or the
  spill is overstated.
- The **tanker rate moves**. Check the current board tariff before quoting a
  saving; private lorries charge more than the board.

## AI assistance

This project was built with AI assistance: the code, the written explanation and
this README were drafted with an AI assistant, working from the published
sources listed above. The rainfall figures, coefficients, planning norm and
tanker tariff are all quoted from those sources rather than generated, and the
model is covered by the tests in `test/calc.test.js` so the arithmetic can be
checked independently.
