/*
 * Tests for the Skywell model. Run with: node test/calc.test.js
 * No dependencies: a tiny assert harness, so this runs anywhere Node exists.
 */
var assert = require('assert');
var calc = require('../calc.js');

var passed = 0;
var failures = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ok   ' + name);
  } catch (err) {
    failures.push({ name: name, err: err });
    console.log('  FAIL ' + name + ' -> ' + err.message);
  }
}

function close(a, b, tol) {
  return Math.abs(a - b) <= (tol === undefined ? 1e-6 : tol);
}

console.log('\nSkywell model tests\n');

test('published rainfall totals 1408.4 mm for the year', function () {
  var annual = calc.RAINFALL.reduce(function (s, m) { return s + m.mm; }, 0);
  assert.ok(close(annual, 1408.4, 1e-9), 'annual was ' + annual);
});

test('months cover 365 days', function () {
  var days = calc.RAINFALL.reduce(function (s, m) { return s + m.days; }, 0);
  assert.strictEqual(days, 365);
});

test('harvest formula: 100 m2, 20 mm, 0.85, 0.80 gives 1360 L', function () {
  var v = calc.harvestFor(100, 20, 0.85, 0.8);
  assert.ok(close(v, 1360, 1e-9), 'got ' + v);
});

test('default run produces twelve months and a clean water balance', function () {
  var r = calc.calculate({});
  assert.strictEqual(r.months.length, 12);
  assert.ok(Math.abs(r.totals.balanceResidual) < 1e-6, 'residual ' + r.totals.balanceResidual);
});

test('every month balances on its own', function () {
  var r = calc.calculate({ areaM2: 180, people: 6, tankLitres: 8000, material: 'concrete' });
  r.months.forEach(function (m) {
    var lhs = m.tankStart + m.harvested;
    var rhs = m.used + m.spill + m.tankEnd;
    assert.ok(close(lhs, rhs, 1e-6), m.label + ' unbalanced: ' + lhs + ' vs ' + rhs);
  });
});

test('a tank big enough for the whole year never spills', function () {
  var r = calc.calculate({ areaM2: 60, people: 2, tankLitres: 1000000 });
  assert.strictEqual(r.totals.overflowMonths, 0);
  assert.ok(r.totals.spill < 1e-6, 'spill was ' + r.totals.spill);
});

test('a tiny tank spills a lot and still runs short', function () {
  var r = calc.calculate({ areaM2: 200, people: 5, tankLitres: 500 });
  assert.ok(r.totals.spill > 0, 'expected spill');
  assert.ok(r.totals.shortfall > 0, 'expected shortfall');
});

test('no people means no demand, so nothing is used or short', function () {
  var r = calc.calculate({ people: 0 });
  assert.strictEqual(r.totals.demand, 0);
  assert.strictEqual(r.totals.used, 0);
  assert.strictEqual(r.totals.shortfall, 0);
  assert.strictEqual(r.totals.demandMetShare, 0);
  assert.ok(r.totals.spill > 0, 'without demand the tank should spill');
});

test('no roof area means no harvest at all', function () {
  var r = calc.calculate({ areaM2: 0 });
  assert.strictEqual(r.totals.harvested, 0);
  assert.ok(close(r.totals.shortfall, r.totals.demand, 1e-6));
});

test('demand uses the right number of days per month', function () {
  var r = calc.calculate({ people: 4, lpcd: 135, areaM2: 0 });
  assert.ok(close(r.months[1].demand, 4 * 135 * 28, 1e-9), 'Feb demand ' + r.months[1].demand);
  assert.ok(close(r.months[10].demand, 4 * 135 * 30, 1e-9), 'Nov demand ' + r.months[10].demand);
});

test('savings equal litres used times the tanker rate', function () {
  var r = calc.calculate({ tankerRatePerLitre: 0.09633 });
  assert.ok(close(r.totals.savings, r.totals.used * 0.09633, 1e-6));
});

test('bigger roof catches more', function () {
  var small = calc.calculate({ areaM2: 50 }).totals.harvested;
  var big = calc.calculate({ areaM2: 150 }).totals.harvested;
  assert.ok(close(big, small * 3, 1e-6), big + ' vs ' + small * 3);
});

test('share of demand met stays between 0 and 1', function () {
  [10, 100, 500, 5000].forEach(function (area) {
    var r = calc.calculate({ areaM2: area, people: 4, tankLitres: 5000 });
    assert.ok(r.totals.demandMetShare >= 0 && r.totals.demandMetShare <= 1 + 1e-9,
      'share ' + r.totals.demandMetShare);
  });
});

test('a sane household lands in a believable range', function () {
  // 100 m2 of tiles, 4 people, 5,000 L tank: roughly a third to a half of the year.
  var r = calc.calculate({ areaM2: 100, material: 'tiles', people: 4, tankLitres: 5000 });
  var share = r.totals.demandMetShare;
  assert.ok(share > 0.2 && share < 0.75, 'share was ' + share);
});

test('negative and junk input is clamped, not crashed', function () {
  var r = calc.calculate({ areaM2: -50, people: -3, tankLitres: -100, lpcd: 0, efficiency: 5 });
  assert.ok(r.input.areaM2 === 0);
  assert.ok(r.input.people === 0);
  assert.ok(r.input.tankLitres === 0);
  assert.ok(r.input.lpcd >= 1);
  assert.ok(r.input.efficiency <= 1);
  assert.ok(isFinite(r.totals.harvested));
});

test('starting the year with a full tank cannot hurt', function () {
  var empty = calc.calculate({ tankLitres: 5000, startLevel: 0 });
  var full = calc.calculate({ tankLitres: 5000, startLevel: 5000 });
  assert.ok(full.totals.used >= empty.totals.used - 1e-6);
});

console.log('\n' + passed + ' passed, ' + failures.length + ' failed\n');
if (failures.length) process.exit(1);
