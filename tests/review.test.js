/* Tests for js/review.js. Run "node --test" in the project folder. Everyone here is made up. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const GF = require("../js/core.js"), RV = require("../js/review.js");
const Y = new Date().getFullYear();
const GED = `0 HEAD
0 @I1@ INDI
1 NAME Johann /Schmidt/
1 SEX M
1 BIRT
2 DATE 5 JUL 1850
2 PLAC Rostock, Mecklenburg, Germany
1 DEAT
2 DATE 1910
1 FAMC @F1@
1 FAMS @F2@
0 @I2@ INDI
1 NAME Karl /Schmidt/
1 SEX M
1 BIRT
2 DATE ABT 1820
1 DEAT Y
1 FAMS @F1@
0 @I3@ INDI
1 NAME Anna /Meyer/
1 SEX F
1 CHR
2 DATE 3 MAR 1855
1 DEAT Y
1 FAMS @F2@
0 @I4@ INDI
1 NAME Petra /Schmidt/
1 BIRT
2 DATE ${Y - 40}
1 FAMC @F2@
0 @I5@ INDI
1 NAME Otto //
1 DEAT Y
0 @F1@ FAM
1 HUSB @I2@
1 CHIL @I1@
0 @F2@ FAM
1 HUSB @I1@
1 WIFE @I3@
1 CHIL @I4@
0 TRLR`;
const ged = GF.parseGED(GED), all = GF.build(ged, []);
const P = (id) => all.find((p) => p.key === id);
const prof = (o) => ({ Id: 9, Name: "Schmidt-9", FirstName: "Johann", LastNameAtBirth: "Schmidt", LastNameCurrent: "Schmidt", Gender: "Male", BirthDate: "1850-00-00", BirthLocation: "Rostock, Mecklenburg, Germany", ...o });
const assess = (pr, wfam) => RV.assess(RV.who(P("@I1@")), pr, RV.family(ged, "@I1@"), wfam);

test("a search sends one name, the birth date, and includes undated profiles", () => {
  const q = RV.searchParams(RV.who(P("@I1@")));
  assert.equal(q.FirstName, "Johann"); assert.equal(q.LastName, "Schmidt");
  assert.equal(q.BirthDate, "1850-07-05"); assert.equal(q.dateSpread, 5); assert.equal(q.dateInclude, "neither");
  assert.equal(q.DeathDate, undefined);
});
test("about dates search wider, a baptism stays close, and no surname means no search", () => {
  assert.deepEqual([RV.searchParams(RV.who(P("@I2@"))).BirthDate, RV.searchParams(RV.who(P("@I2@"))).dateSpread], ["1820", 10]);
  assert.deepEqual([RV.searchParams(RV.who(P("@I3@"))).BirthDate, RV.searchParams(RV.who(P("@I3@"))).dateSpread], ["1855-03-03", 5]);
  assert.equal(RV.searchParams(RV.who(P("@I5@"))), null);
  const q = RV.searchParams(RV.who(P("@I5@")), { first: "Otto", last: "Braun", year: "", spread: "99" });
  assert.equal(q.LastName, "Braun"); assert.equal(q.BirthDate, undefined); assert.equal(q.dateSpread, undefined);
  assert.equal(RV.searchParams(RV.who(P("@I1@")), { year: "1850", spread: "99" }).dateSpread, 20);
});
test("living relatives in the GEDCOM have no given name, dates, or matches", () => {
  const f = RV.family(ged, "@I1@");
  assert.deepEqual(f.child, [{ key: "@I4@", living: true, name: "Living Schmidt" }]);
  assert.equal(RV.sameRelative(f.child[0], { Id: 1, Name: "Schmidt-1", FirstName: "Petra", LastNameAtBirth: "Schmidt", DeathDate: "2000-00-00" }), false);
});
test("private and possibly living results are counted, not kept", () => {
  const out = RV.readSearch([{ status: 0, total: 60, matches: [{ Id: 1, index: 0 }, prof(), prof({ Name: "Schmidt-10", BirthDate: `${Y - 50}-00-00` }), prof({ Name: "Schmidt-11", BirthDate: "", BirthDateDecade: `${Math.floor((Y - 50) / 10) * 10}s` })] }]);
  assert.deepEqual([out.found.map((x) => x.Name), out.priv, out.living, out.more], [["Schmidt-9"], 1, 2, 56]);
  assert.throws(() => RV.readSearch([{ status: "Limit exceeded." }]), /Limit exceeded/);
  assert.throws(() => RV.readSearch({}), /can't read/);
  assert.equal(RV.readSearch([{ status: 0, total: 0, matches: [] }]).found.length, 0);
});
test("an undated WikiTree profile counts as living when a relative was born in the last 100 years", () => {
  const u = prof({ BirthDate: "0000-00-00" });
  assert.equal(RV.mayBeLiving(u), false);
  assert.equal(RV.mayBeLiving(u, [{ BirthDate: `${Y - 30}-00-00` }]), true);
  assert.equal(RV.mayBeLiving(prof({ IsLiving: 1 })), true);
});
test("likely and unlikely", () => {
  assert.equal(assess(prof()).unlikely, "");
  assert.equal(assess(prof({ BirthLocation: "Ohio, United States" })).unlikely, "born in the United States");
  assert.equal(assess(prof({ LastNameAtBirth: "Smith", LastNameCurrent: "Smith" })).unlikely, "different surname");
  assert.equal(assess(prof({ DeathDate: "1870-00-00" })).unlikely, "died more than 10 years apart");
  assert.equal(assess(prof({ Gender: "Female" })).unlikely, "different gender");
  assert.equal(assess(prof({ BirthDate: "1850-07-05", BirthLocation: "Ohio, United States" })).unlikely, "");
});
test("the GEDCOM's own family outweighs a missing birthplace, and is named", () => {
  const pr = prof({ BirthDate: "1851-00-00", BirthLocation: "", Father: 20, Mother: 0 });
  assert.equal(assess(pr).unlikely, "no birthplace given");
  const wf = RV.wtFamily(pr, { 20: { Id: 20, Name: "Schmidt-20", FirstName: "Carl", LastNameAtBirth: "Schmidt", BirthDate: "1821-00-00", DeathDate: "1880-00-00" } });
  const a = assess(pr, wf);
  assert.equal(a.unlikely, ""); assert.ok(a.agrees.includes("father Karl Schmidt")); assert.equal(a.shared[0].ged.key, "@I2@");
});
test("a WikiTree family is sorted into roles, with private parents marked", () => {
  const me = { Id: 1, Father: 2, Mother: null, Spouses: { 5: { Id: 5 } } };
  const f = RV.wtFamily(me, [{ Id: 1, Father: 2 }, { Id: 2, Name: "A-2" }, { Id: 3, Name: "A-3", Father: 2 }, { Id: 4, Name: "A-4", Father: 1 }, { Id: 5, Name: "A-5" }]);
  assert.equal(f.father[0].Name, "A-2"); assert.equal(RV.isPrivate(f.mother[0]), true);
  assert.deepEqual([f.sibling.map((x) => x.Id), f.child.map((x) => x.Id), f.spouse[0].Name], [[3], [4], "A-5"]);
  assert.deepEqual(RV.wtFamily({ Id: 7, Father: 0, Mother: 0 }, []).father, []);
});
test("sources: templates, references, and none", () => {
  assert.equal(RV.sourceChip({ Templates: [{ name: "Unsourced" }], Bio: "x" }).text, "unsourced");
  assert.equal(RV.sourceChip({ Bio: "== Biography ==\nA<ref>b</ref><ref name=\"c\"/>\n== Sources ==\n<references />\n* One\n* Two" }).text, "3 sources");
  assert.equal(RV.sourceChip({ Bio: "== Biography ==\nx\n== Sources ==\n<references />" }).text, "no sources");
  assert.equal(RV.sourceChip({}), null);
});
test("decisions: accept, reject, undo", () => {
  const r = RV.newRec("m"); assert.equal(RV.status(r), "unsearched");
  r.s = "2026-12-22"; assert.equal(RV.status(r), "none");
  RV.addCandidate(r, "A-1"); RV.addCandidate(r, "A-2"); RV.addCandidate(r, "A-1");
  assert.deepEqual(r.p, ["A-1", "A-2"]); assert.equal(RV.status(r), "review");
  RV.reject(r, "A-1"); assert.equal(RV.addCandidate(r, "A-1"), false);
  RV.accept(r, "A-2"); assert.equal(RV.status(r), "matched");
  RV.reopen(r, "A-2"); assert.deepEqual([r.a, r.p, r.r], ["", ["A-2"], ["A-1"]]);
  RV.reject(r, "A-2"); assert.equal(RV.status(r), "none");
});
test("a changed name or birth date changes the mark", () => {
  assert.notEqual(RV.mark(P("@I1@")), RV.mark(P("@I2@")));
  assert.equal(RV.mark(P("@I1@")), RV.mark({ name: "Johann Schmidt", birthText: "5 Jul 1850" }));
});
test("notes typed into a surname are left out of searches and comparisons", () => {
  const cut = (s) => Object.values(RV.surname(s));
  assert.deepEqual(cut("Duggleby BAPT LITTLE DRIFFIELD"), ["Duggleby", "BAPT LITTLE DRIFFIELD"]);
  assert.deepEqual(cut("Duggleby BORN HEMINGBROUGH"), ["Duggleby", "BORN HEMINGBROUGH"]);
  assert.deepEqual(cut("Duggleby Bapt Kirkburn"), ["Duggleby", "Bapt Kirkburn"]);
  assert.deepEqual(cut("Duggleby (BAPT.)"), ["Duggleby", "BAPT.)"]);
  assert.deepEqual(cut("Van Der Berg DIED 1600"), ["Van Der Berg", "DIED 1600"]);
  for (const s of ["Born", "Smith Born", "Born Smith", "Osborn", "Van Den Born", "Duggleby Chrisman", ""]) assert.deepEqual(cut(s), [s, ""]);
  const g = GF.parseGED("0 @I1@ INDI\n1 NAME Richard /Duggleby BAPT LITTLE DRIFFIELD/\n1 BIRT\n2 DATE 13 FEB 1591\n0 TRLR"), p = GF.build(g, [])[0];
  assert.equal(p.name, "Richard Duggleby BAPT LITTLE DRIFFIELD");
  assert.equal(RV.searchParams(RV.who(p)).LastName, "Duggleby");
  assert.equal(RV.assess(RV.who(p), prof({ FirstName: "Richard", LastNameAtBirth: "Little", LastNameCurrent: "Little", BirthDate: "1591-00-00" }), RV.family(g, "@I1@")).unlikely, "different surname");
});
test("pre-1500 goes by birth, then death, whatever the sources", () => {
  const pre = (b, d) => GF.isPre1500({ birth: { date: b }, death: { date: d } });
  assert.deepEqual([pre("1499", ""), pre("ABT 1480", "1550"), pre("", "1498"), pre("850", ""), pre("BEF 1500", ""), pre("3 FEB 1480/81", "")], Array(6).fill(true));
  assert.deepEqual([pre("1500", ""), pre("ABT 1500", ""), pre("1500", "1499"), pre("", "1510"), pre("", "")], Array(5).fill(false));
  assert.equal(RV.searchParams({ LastNameAtBirth: "X", surnames: ["X"], BirthDate: "0850" }).BirthDate, "0850");
});
