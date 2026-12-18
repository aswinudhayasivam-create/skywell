/* Skywell - page wiring and rendering. Depends on calc.js (window.SkywellCalc). */
(function () {
  'use strict';

  var C = window.SkywellCalc;
  var STORAGE_KEY = 'skywell.inputs.v1';

  var nf0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
  var nf1 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
  var nf2 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

  function litres(n) { return nf0.format(Math.round(n)); }
  function rupees(n) { return '₹' + nf0.format(Math.round(n)); }
  function pct(n, digits) { return (digits === 1 ? nf1 : nf0).format(n) + '%'; }

  var el = {
    form: document.getElementById('form'),
    area: document.getElementById('area'),
    material: document.getElementById('material'),
    materialHint: document.getElementById('material-hint'),
    people: document.getElementById('people'),
    tank: document.getElementById('tank'),
    lpcd: document.getElementById('lpcd'),
    efficiency: document.getElementById('efficiency'),
    tanker: document.getElementById('tanker'),
    start: document.getElementById('start'),
    reset: document.getElementById('reset'),
    saved: document.getElementById('saved'),
    stats: document.getElementById('stats'),
    glance: document.getElementById('glance'),
    chartBody: document.getElementById('chart-body'),
    chartDesc: document.getElementById('chart-desc'),
    body: document.getElementById('monthly-body'),
    foot: document.getElementById('monthly-foot'),
    balance: document.getElementById('balance'),
    sources: document.getElementById('sources')
  };

  /* ---------- input state ---------- */

  function readInputs() {
    var mat = C.materialById(el.material.value);
    return {
      areaM2: el.area.value,
      material: el.material.value,
      coef: mat.coef,
      people: el.people.value,
      tankLitres: el.tank.value,
      lpcd: el.lpcd.value,
      efficiency: parseFloat(el.efficiency.value) / 100,
      tankerRatePerLitre: parseFloat(el.tanker.value) / 1000,
      startLevel: el.start.value
    };
  }

  function writeInputs(state) {
    el.area.value = state.areaM2;
    el.material.value = state.material;
    el.people.value = state.people;
    el.tank.value = state.tankLitres;
    el.lpcd.value = state.lpcd;
    el.efficiency.value = Math.round(state.efficiency * 100);
    el.tanker.value = +(state.tankerRatePerLitre * 1000).toFixed(2);
    el.start.value = state.startLevel;
  }

  function save(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) { /* private mode, storage full: not worth telling the reader */ }
  }

  function restore() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var s = JSON.parse(raw);
      if (s && typeof s === 'object') writeInputs(s);
    } catch (e) { /* ignore a corrupt saved state and keep the defaults */ }
  }

  var savedTimer = null;
  function flashSaved() {
    el.saved.textContent = 'Saved on this device';
    el.saved.classList.add('show');
    clearTimeout(savedTimer);
    savedTimer = setTimeout(function () {
      el.saved.classList.remove('show');
    }, 1600);
  }

  /* ---------- stats ---------- */

  function renderStats(r) {
    var t = r.totals;
    var i = r.input;
    var cards = [
      {
        k: 'Caught in a year',
        v: litres(t.harvested),
        unit: 'L',
        s: nf1.format(t.rainMm) + ' mm over ' + nf0.format(i.areaM2) + ' m² of ' + i.materialLabel.toLowerCase(),
        accent: true
      },
      {
        k: 'Of your yearly need',
        v: pct(t.demandMetShare * 100, 1),
        unit: '',
        s: 'of ' + litres(t.demand) + ' L for ' + nf0.format(i.people) + (i.people === 1 ? ' person' : ' people')
      },
      {
        k: 'Tanker money avoided',
        v: rupees(t.savings),
        unit: '',
        s: litres(t.used) + ' L at ₹' + nf2.format(i.tankerRatePerLitre * 1000) + ' per 1,000 L'
      },
      {
        k: 'Days of supply',
        v: nf0.format(Math.round(t.daysMet)),
        unit: 'of 365',
        s: t.shortMonths > 0
          ? 'short in ' + t.shortMonths + (t.shortMonths === 1 ? ' month' : ' months')
          : 'the rain covers the whole year'
      }
    ];

    el.stats.innerHTML = cards.map(function (c) {
      return '<div class="stat' + (c.accent ? ' accent' : '') + '">' +
        '<span class="k">' + c.k + '</span>' +
        '<span class="v">' + c.v + (c.unit ? '<small>' + c.unit + '</small>' : '') + '</span>' +
        '<span class="s">' + c.s + '</span>' +
        '</div>';
    }).join('');

    var spillText = t.spill > 0.5
      ? 'your tank spills ' + litres(t.spill) + ' L in ' + t.overflowMonths +
        (t.overflowMonths === 1 ? ' month' : ' months')
      : 'nothing spills, the tank always has room';
    var shortText = t.shortfall > 0.5
      ? 'you still buy ' + litres(t.shortfall) + ' L'
      : 'the rain covers everything you use';

    el.glance.textContent =
      'Your roof catches ' + litres(t.harvested) + ' L a year. You use ' + litres(t.used) +
      ' L of it, ' + spillText + ', and ' + shortText + '.';
  }

  /* ---------- chart ---------- */

  function niceScale(maxValue) {
    if (!(maxValue > 0)) return { max: 1000, step: 250 };
    var mag = Math.pow(10, Math.floor(Math.log10(maxValue)));
    var candidates = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < candidates.length; i++) {
      var step = candidates[i] * mag;
      if (maxValue / step <= 4) return { max: step * Math.ceil(maxValue / step), step: step };
    }
    return { max: maxValue, step: maxValue / 4 };
  }

  function tickLabel(v) {
    if (v === 0) return '0';
    if (v >= 1000) {
      var k = v / 1000;
      return (k % 1 === 0 ? k : nf1.format(k)) + 'k';
    }
    return nf0.format(v);
  }

  function renderChart(r) {
    var W = 760, H = 300;
    var padL = 46, padR = 10, padT = 14, padB = 38;
    var plotW = W - padL - padR;
    var plotH = H - padT - padB;

    var peak = 0;
    r.months.forEach(function (m) {
      peak = Math.max(peak, m.demand, m.used + m.spill);
    });
    var scale = niceScale(peak);
    var y = function (v) { return padT + plotH - (v / scale.max) * plotH; };

    var slot = plotW / 12;
    var barW = Math.min(34, slot * 0.56);

    var out = [];
    out.push('<defs><pattern id="hatch" width="7" height="7" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">' +
      '<rect width="7" height="7" fill="#fbf0f0"></rect>' +
      '<line x1="0" y1="0" x2="0" y2="7" stroke="#e7bcbc" stroke-width="2"></line>' +
      '</pattern></defs>');

    // grid and y axis
    for (var v = 0; v <= scale.max + 1e-6; v += scale.step) {
      var gy = y(v);
      out.push('<line class="' + (v === 0 ? 'axis-line' : 'grid-line') + '" x1="' + padL + '" y1="' + gy.toFixed(1) +
        '" x2="' + (W - padR) + '" y2="' + gy.toFixed(1) + '"></line>');
      out.push('<text class="axis-text" x="' + (padL - 8) + '" y="' + (gy + 4).toFixed(1) +
        '" text-anchor="end">' + tickLabel(v) + '</text>');
    }

    r.months.forEach(function (m, idx) {
      var cx = padL + slot * idx + slot / 2;
      var x = cx - barW / 2;
      var base = y(0);

      // household need, as the track behind everything
      out.push('<rect class="bar-need" x="' + x.toFixed(1) + '" y="' + y(m.demand).toFixed(1) +
        '" width="' + barW.toFixed(1) + '" height="' + Math.max(0, base - y(m.demand)).toFixed(1) +
        '" rx="3"></rect>');

      // the part the rain does not cover
      if (m.shortfall > 0.5) {
        out.push('<rect class="bar-short" x="' + x.toFixed(1) + '" y="' + y(m.demand).toFixed(1) +
          '" width="' + barW.toFixed(1) + '" height="' + Math.max(0, y(m.used) - y(m.demand)).toFixed(1) +
          '" rx="3"></rect>');
      }

      // the part the rain does cover
      if (m.used > 0.5) {
        out.push('<rect class="bar-used" x="' + x.toFixed(1) + '" y="' + y(m.used).toFixed(1) +
          '" width="' + barW.toFixed(1) + '" height="' + Math.max(0, base - y(m.used)).toFixed(1) +
          '" rx="3"></rect>');
      }

      // what the tank could not hold
      if (m.spill > 0.5) {
        out.push('<rect class="bar-spill" x="' + x.toFixed(1) + '" y="' + y(m.used + m.spill).toFixed(1) +
          '" width="' + barW.toFixed(1) + '" height="' + Math.max(0, y(m.used) - y(m.used + m.spill)).toFixed(1) +
          '" rx="3"></rect>');
      }

      var tip = m.label + ': rain ' + nf1.format(m.rainMm) + ' mm, caught ' + litres(m.harvested) +
        ' L, needed ' + litres(m.demand) + ' L, used ' + litres(m.used) + ' L' +
        (m.spill > 0.5 ? ', spilled ' + litres(m.spill) + ' L' : '') +
        (m.shortfall > 0.5 ? ', short ' + litres(m.shortfall) + ' L' : '');
      out.push('<rect x="' + (cx - slot / 2).toFixed(1) + '" y="' + padT + '" width="' + slot.toFixed(1) +
        '" height="' + plotH + '" fill="transparent"><title>' + tip + '</title></rect>');

      out.push('<text class="month-label" x="' + cx.toFixed(1) + '" y="' + (H - padB + 18) +
        '" text-anchor="middle">' + m.label + '</text>');
    });

    el.chartBody.innerHTML = out.join('');
    el.chartDesc.textContent =
      'Twelve monthly columns comparing household need with rainwater caught. ' +
      litres(r.totals.harvested) + ' litres caught over the year, ' + litres(r.totals.used) +
      ' litres used, ' + litres(r.totals.spill) + ' litres spilled, ' + litres(r.totals.shortfall) +
      ' litres still to buy.';
  }

  /* ---------- table ---------- */

  function cell(value, cls) {
    return '<td' + (cls ? ' class="' + cls + '"' : '') + '>' + value + '</td>';
  }

  function numCell(v) {
    if (v <= 0.5) return cell('–', 'zero');
    return cell(litres(v));
  }

  function renderTable(r) {
    el.body.innerHTML = r.months.map(function (m) {
      return '<tr>' +
        '<td>' + m.label + '</td>' +
        cell(nf1.format(m.rainMm)) +
        cell(litres(m.harvested)) +
        cell(litres(m.demand)) +
        cell(litres(m.used)) +
        numCell(m.spill) +
        numCell(m.shortfall) +
        cell(litres(m.tankEnd)) +
        cell(nf0.format(Math.round(m.daysMet)) + ' of ' + m.days) +
        '</tr>';
    }).join('');

    var t = r.totals;
    el.foot.innerHTML = '<tr>' +
      '<td>Year</td>' +
      cell(nf1.format(t.rainMm)) +
      cell(litres(t.harvested)) +
      cell(litres(t.demand)) +
      cell(litres(t.used)) +
      numCell(t.spill) +
      numCell(t.shortfall) +
      cell(litres(t.endTank)) +
      cell(nf0.format(Math.round(t.daysMet)) + ' of 365') +
      '</tr>';

    var leftOver = t.endTank - t.startLevel;
    var parts = litres(t.used) + ' L used + ' + litres(t.spill) + ' L spilled';
    if (Math.abs(leftOver) > 0.5) {
      parts += ' + ' + litres(Math.abs(leftOver)) + ' L ' + (leftOver > 0 ? 'left in the tank' : 'drawn from the starting level');
    }
    el.balance.textContent =
      'Water balance check: ' + litres(t.harvested) + ' L caught = ' + parts +
      '. Nothing appears or disappears.';
  }

  /* ---------- sources ---------- */

  function renderSources() {
    el.sources.innerHTML = C.SOURCES.map(function (s) {
      return '<dt>' + s.label.split(':')[0] + '</dt>' +
        '<dd>' + s.label.split(':').slice(1).join(':').trim() +
        ' <a href="' + s.url + '" rel="noopener noreferrer" target="_blank">source</a></dd>';
    }).join('');
  }

  /* ---------- material hint ---------- */

  function renderMaterialHint() {
    var m = C.materialById(el.material.value);
    el.materialHint.textContent = 'Runoff coefficient ' + m.coef +
      ', from the published range ' + m.range + '. ' + m.note;
  }

  /* ---------- render loop ---------- */

  function render() {
    var state = readInputs();
    var r = C.calculate(state);
    renderStats(r);
    renderChart(r);
    renderTable(r);
    save({
      areaM2: r.input.areaM2,
      material: r.input.materialId,
      people: r.input.people,
      tankLitres: r.input.tankLitres,
      lpcd: r.input.lpcd,
      efficiency: r.input.efficiency,
      tankerRatePerLitre: r.input.tankerRatePerLitre,
      startLevel: r.input.startLevel
    });
  }

  var inputTimer = null;
  function onInput() {
    render();
    clearTimeout(inputTimer);
    inputTimer = setTimeout(flashSaved, 250);
  }

  /* ---------- wire up ---------- */

  restore();
  renderMaterialHint();
  renderSources();
  render();

  el.material.addEventListener('change', function () {
    renderMaterialHint();
    onInput();
  });

  ['area', 'people', 'tank', 'lpcd', 'efficiency', 'tanker', 'start'].forEach(function (id) {
    el[id].addEventListener('input', onInput);
    el[id].addEventListener('change', onInput);
  });

  el.form.addEventListener('submit', function (e) { e.preventDefault(); });

  el.reset.addEventListener('click', function () {
    writeInputs({
      areaM2: C.DEFAULTS.areaM2,
      material: C.DEFAULTS.material,
      people: C.DEFAULTS.people,
      tankLitres: C.DEFAULTS.tankLitres,
      lpcd: C.DEFAULTS.lpcd,
      efficiency: C.DEFAULTS.efficiency,
      tankerRatePerLitre: C.DEFAULTS.tankerRatePerLitre,
      startLevel: C.DEFAULTS.startLevel
    });
    renderMaterialHint();
    render();
    flashSaved();
  });
})();
