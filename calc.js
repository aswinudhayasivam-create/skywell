/*
 * Skywell - rooftop rainwater harvesting model for Chennai.
 *
 * Pure calculation code. No DOM, no network. Loaded by index.html as a plain
 * script and required directly by test/calc.test.js under Node.
 *
 * Everything here is arithmetic on published figures. The sources for every
 * constant are listed in SOURCES below and repeated on the page and in the
 * README, so a reader can check each number.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SkywellCalc = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /*
   * Monthly rainfall normals for Chennai, millimetres.
   * India Meteorological Department, Climatological Normals 1991-2020.
   * Rainfall figures are for Chennai Airport (the Nungambakkam series is used
   * for temperature). Annual total 1408.4 mm, as published.
   */
  var RAINFALL = [
    { key: 'jan', label: 'Jan', short: 'J', days: 31, mm: 20.0 },
    { key: 'feb', label: 'Feb', short: 'F', days: 28, mm: 4.7 },
    { key: 'mar', label: 'Mar', short: 'M', days: 31, mm: 3.4 },
    { key: 'apr', label: 'Apr', short: 'A', days: 30, mm: 17.5 },
    { key: 'may', label: 'May', short: 'M', days: 31, mm: 49.7 },
    { key: 'jun', label: 'Jun', short: 'J', days: 30, mm: 75.4 },
    { key: 'jul', label: 'Jul', short: 'J', days: 31, mm: 113.1 },
    { key: 'aug', label: 'Aug', short: 'A', days: 31, mm: 141.4 },
    { key: 'sep', label: 'Sep', short: 'S', days: 30, mm: 143.9 },
    { key: 'oct', label: 'Oct', short: 'O', days: 31, mm: 278.3 },
    { key: 'nov', label: 'Nov', short: 'N', days: 30, mm: 377.3 },
    { key: 'dec', label: 'Dec', short: 'D', days: 31, mm: 183.7 }
  ];

  /*
   * Runoff coefficients by roof material.
   * CPWD, Rain Water Harvesting and Conservation Manual (2002), Table No. 2.
   * The manual gives ranges; `coef` is the value used unless the reader edits
   * it, and `range` is the published band shown next to the choice.
   */
  var MATERIALS = [
    {
      id: 'tiles',
      label: 'Clay or ceramic tiles',
      coef: 0.85,
      range: '0.8 - 0.9',
      note: 'CPWD Table 2, roof catchment, tiles.'
    },
    {
      id: 'metal',
      label: 'Corrugated metal (GI) sheet',
      coef: 0.9,
      range: '0.7 - 0.9',
      note: 'CPWD Table 2, roof catchment, corrugated metal sheets, upper end.'
    },
    {
      id: 'asbestos',
      label: 'Asbestos or fibre-cement sheet',
      coef: 0.8,
      range: '0.7 - 0.9',
      note: 'Treated as a corrugated sheet, lower end of the CPWD band.'
    },
    {
      id: 'concrete',
      label: 'RCC / concrete slab',
      coef: 0.85,
      range: '0.70 - 0.95',
      note: 'CPWD Table 2, concrete surfaces, mid of the published band.'
    }
  ];

  var DEFAULTS = {
    areaM2: 100,
    material: 'tiles',
    people: 4,
    tankLitres: 5000,
    lpcd: 135, // CPHEEO norm, cities with piped supply and sewerage
    efficiency: 0.8, // CPWD: evaporation, spillage and first-flush allowance
    tankerRatePerLitre: 96.33 / 1000, // CMWSSB domestic tanker, Rs 578 per 6,000 L
    startLevel: 0
  };

  var SOURCES = [
    {
      id: 'imd',
      label: 'Rainfall normals: India Meteorological Department, Climatological Normals 1991-2020, Chennai (rainfall series: Chennai Airport)',
      url: 'https://en.wikipedia.org/wiki/Chennai#Climate'
    },
    {
      id: 'cpwd',
      label: 'Runoff coefficients and the 0.80 loss allowance: CPWD, Rain Water Harvesting and Conservation Manual (2002), Table No. 2 and section 2.7',
      url: 'https://erp.cpwd.gov.in/documents/126193/858b465c-40ed-b40c-194e-e5404ce43592'
    },
    {
      id: 'lpcd',
      label: '135 litres per person per day: CPHEEO norm for cities with piped supply and an existing or planned sewerage system',
      url: 'https://www.megphed.gov.in/standards/domestic_non_domestic_needs.htm'
    },
    {
      id: 'tanker',
      label: 'Tanker rate: CMWSSB domestic tariff, Rs 578 for a 6,000 litre lorry (Rs 96.33 per 1,000 litres), as reported in December 2026',
      url: 'https://www.livechennai.com/detailnews.asp?catid=&newsid=85642'
    }
  ];

  function toNumber(value, fallback) {
    var n = typeof value === 'number' ? value : parseFloat(value);
    return isFinite(n) ? n : fallback;
  }

  function clamp(n, lo, hi) {
    return Math.min(hi, Math.max(lo, n));
  }

  function materialById(id) {
    for (var i = 0; i < MATERIALS.length; i++) {
      if (MATERIALS[i].id === id) return MATERIALS[i];
    }
    return MATERIALS[0];
  }

  /*
   * litres = area (m2) x rainfall (mm) x runoff coefficient x system efficiency
   * because 1 m2 catching 1 mm of rain is exactly 1 litre.
   */
  function harvestFor(areaM2, mm, coef, efficiency) {
    return areaM2 * mm * coef * efficiency;
  }

  /*
   * Month-by-month water balance.
   *
   *   inflow   = harvest for the month
   *   demand   = people x litres per person per day x days in the month
   *   used     = min(water in tank + inflow, demand)
   *   spill    = anything above tank capacity once demand is served
   *   shortfall= demand that the rain did not cover
   *
   * The tank carries over between months, which is why a big November can
   * still spill while February runs dry.
   */
  function calculate(raw) {
    var input = raw || {};
    var areaM2 = clamp(toNumber(input.areaM2, DEFAULTS.areaM2), 0, 1000000);
    var material = materialById(input.material || DEFAULTS.material);
    var coef = clamp(toNumber(input.coef, material.coef), 0.05, 1);
    var people = clamp(toNumber(input.people, DEFAULTS.people), 0, 5000);
    var tankLitres = clamp(toNumber(input.tankLitres, DEFAULTS.tankLitres), 0, 10000000);
    var lpcd = clamp(toNumber(input.lpcd, DEFAULTS.lpcd), 1, 1000);
    var efficiency = clamp(toNumber(input.efficiency, DEFAULTS.efficiency), 0.05, 1);
    var tankerRatePerLitre = clamp(
      toNumber(input.tankerRatePerLitre, DEFAULTS.tankerRatePerLitre),
      0,
      100
    );
    var startLevel = clamp(toNumber(input.startLevel, DEFAULTS.startLevel), 0, tankLitres);

    var dailyDemand = people * lpcd;
    var tank = startLevel;
    var months = [];
    var totals = {
      rainMm: 0,
      harvested: 0,
      demand: 0,
      used: 0,
      spill: 0,
      shortfall: 0,
      daysMet: 0,
      daysShort: 0,
      overflowMonths: 0,
      shortMonths: 0
    };

    for (var i = 0; i < RAINFALL.length; i++) {
      var m = RAINFALL[i];
      var harvested = harvestFor(areaM2, m.mm, coef, efficiency);
      var demand = dailyDemand * m.days;
      var available = tank + harvested;
      var used = Math.min(available, demand);
      var afterUse = available - used;
      var spill = Math.max(0, afterUse - tankLitres);
      var tankEnd = Math.min(afterUse, tankLitres);
      var shortfall = Math.max(0, demand - used);
      var daysMet = dailyDemand > 0 ? used / dailyDemand : 0;
      var daysShort = dailyDemand > 0 ? shortfall / dailyDemand : 0;

      months.push({
        key: m.key,
        label: m.label,
        days: m.days,
        rainMm: m.mm,
        harvested: harvested,
        demand: demand,
        used: used,
        spill: spill,
        shortfall: shortfall,
        tankStart: tank,
        tankEnd: tankEnd,
        daysMet: daysMet,
        daysShort: daysShort
      });

      totals.rainMm += m.mm;
      totals.harvested += harvested;
      totals.demand += demand;
      totals.used += used;
      totals.spill += spill;
      totals.shortfall += shortfall;
      totals.daysMet += daysMet;
      totals.daysShort += daysShort;
      if (spill > 0.5) totals.overflowMonths++;
      if (shortfall > 0.5) totals.shortMonths++;

      tank = tankEnd;
    }

    totals.daysInYear = 365;
    totals.demandMetShare = totals.demand > 0 ? totals.used / totals.demand : 0;
    totals.savings = totals.used * tankerRatePerLitre;
    totals.tankerTrips = totals.used / 6000;
    totals.endTank = tank;
    totals.startLevel = startLevel;
    // harvested = used + spill + (end tank - start tank); this is the check value.
    totals.balanceResidual =
      totals.harvested - (totals.used + totals.spill + (totals.endTank - totals.startLevel));
    totals.unlimitedStorageShortfall = Math.max(
      0,
      totals.demand - totals.harvested
    );

    return {
      input: {
        areaM2: areaM2,
        materialId: material.id,
        materialLabel: material.label,
        coef: coef,
        people: people,
        tankLitres: tankLitres,
        lpcd: lpcd,
        efficiency: efficiency,
        tankerRatePerLitre: tankerRatePerLitre,
        startLevel: startLevel
      },
      months: months,
      totals: totals
    };
  }

  return {
    RAINFALL: RAINFALL,
    MATERIALS: MATERIALS,
    DEFAULTS: DEFAULTS,
    SOURCES: SOURCES,
    calculate: calculate,
    harvestFor: harvestFor,
    materialById: materialById
  };
});
