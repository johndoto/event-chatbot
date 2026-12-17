import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { attendance, companies, events, people, TODAY } from './data.ts';

const person = (name: string) => {
  const found = people.find((p) => p.name === name);
  assert.ok(found, `${name} is missing`);
  return found;
};
const event = (name: string) => {
  const found = events.find((e) => e.name === name);
  assert.ok(found, `${name} is missing`);
  return found;
};
const companyOf = (name: string) => companies.find((c) => c.id === person(name).companyId)?.name;
const guests = (name: string) =>
  attendance
    .filter((a) => a.eventId === event(name).id)
    .map((a) => people.find((p) => p.id === a.personId)!);

describe('the made-up data', () => {
  test('has about 60 people, 12 companies and 15 events', () => {
    assert.ok(people.length >= 55 && people.length <= 65, `${people.length} people`);
    assert.equal(companies.length, 12);
    assert.equal(events.length, 15);
  });

  test('every id points at something, and ids and full names are unique', () => {
    for (const rows of [people, companies, events]) {
      assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
      assert.equal(new Set(rows.map((r) => r.name)).size, rows.length);
    }
    const companyIds = new Set(companies.map((c) => c.id));
    for (const p of people) {
      for (const id of [p.companyId, ...p.pastCompanyIds]) assert.ok(companyIds.has(id), `${p.name}: ${id}`);
    }
    const pairs = attendance.map((a) => `${a.eventId} ${a.personId}`);
    assert.equal(new Set(pairs).size, pairs.length, 'nobody attends the same event twice');
    for (const a of attendance) {
      assert.ok(events.some((e) => e.id === a.eventId), a.eventId);
      assert.ok(people.some((p) => p.id === a.personId), a.personId);
    }
  });

  test('only Priya shares a first name', () => {
    const firsts = people.map((p) => p.name.split(' ')[0]);
    const repeated = firsts.filter((name, i) => firsts.indexOf(name) !== i);
    assert.deepEqual(repeated, ['Priya']);
  });

  test('no text looks like an email or a phone number', () => {
    const text = JSON.stringify({ people, companies, events });
    assert.doesNotMatch(text, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
    assert.doesNotMatch(text, /\d{3}[-. ]\d{3,4}/);
  });
});

describe('the fixed cast', () => {
  test('Jordan Vale is the visitor', () => {
    const jordan = person('Jordan Vale');
    assert.equal(jordan.id, 'p1');
    assert.equal(companyOf('Jordan Vale'), 'Brightwater Freight Tools');
    assert.equal(jordan.school, 'Northfen University');
    assert.deepEqual(jordan.skills, ['TypeScript', 'SQL', 'React', 'data pipelines']);
    assert.deepEqual(
      jordan.pastCompanyIds.map((id) => companies.find((c) => c.id === id)?.name),
      ['Hollowell Analytics'],
    );
  });

  test('Lakeside Data Summit has Jordan and exactly three colleagues', () => {
    assert.equal(event('Lakeside Data Summit').startsOn, '2027-03-18');
    const fromWork = guests('Lakeside Data Summit')
      .filter((p) => p.companyId === person('Jordan Vale').companyId)
      .map((p) => p.name);
    assert.deepEqual(fromWork.sort(), ['Ingrid Tallow', 'Jordan Vale', 'Marcus Oyelaran', 'Priya Raman']);
  });

  test('Copperline Dev Days has no colleagues', () => {
    assert.ok(guests('Copperline Dev Days').length > 0);
    assert.ok(guests('Copperline Dev Days').every((p) => p.companyId !== person('Jordan Vale').companyId));
  });

  test('Tobias Wrenfield is private, works elsewhere and attends Lakeside Data Summit', () => {
    assert.equal(person('Tobias Wrenfield').schedulePrivate, true);
    assert.notEqual(person('Tobias Wrenfield').companyId, person('Jordan Vale').companyId);
    assert.ok(guests('Lakeside Data Summit').some((p) => p.name === 'Tobias Wrenfield'));
    assert.equal(person('Ingrid Tallow').schedulePrivate, true);
  });

  test('the naming traps are there', () => {
    event('Lakeside Design Week');
    assert.equal(companyOf('Priya Raman'), 'Brightwater Freight Tools');
    assert.equal(companyOf('Priya Castell'), 'Hollowell Analytics');
    person('Zoë Lindqvist');
    person("Fergus O'Dell");
  });

  test('two kinds of date: the Winterlight forum is over, most events are still to come', () => {
    assert.equal(TODAY, '2027-03-01');
    assert.equal(event('Winterlight Logistics Forum').startsOn, '2027-02-09');
    assert.ok(events.filter((e) => e.startsOn > TODAY).length >= 10);
  });
});
