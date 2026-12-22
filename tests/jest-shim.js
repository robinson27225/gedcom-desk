/* Lets the Browser Extension's own tests (written for Jest) run on Node's built-in test runner,
   so GEDCOM Desk needs no libraries. It only has the parts those tests use. */
const nodeTest = require("node:test");
const assert = require("node:assert/strict");
const util = require("node:util");

const expect = (actual) => ({
  toBe: (expected) => assert.equal(actual, expected),
  toEqual: (expected) => assert.deepEqual(actual, expected),
  toBeNull: () => assert.equal(actual, null),
  not: { toBeNull: () => assert.notEqual(actual, null) },
});
const name = (text, args) => util.format(text, ...args.map((a) => (typeof a === "object" ? JSON.stringify(a) : a)));
const test = (title, fn) => nodeTest(title, () => fn());
test.each = (rows) => (title, fn) =>
  rows.forEach((row) => {
    const args = Array.isArray(row) ? row : [row];
    nodeTest(name(title, args), () => fn(...args));
  });
module.exports = { describe: nodeTest.describe, test, expect };
