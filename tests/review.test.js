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
test("nobody is ready until every close relative is searched and reviewed", () => {
  const fam = RV.family(ged, "@I1@"), gate = (s, can = () => true) => RV.gate(fam, (k) => s[k] || "unsearched", can);
  assert.deepEqual(gate({}).todo.map((x) => x.key), ["@I2@", "@I3@"]);
  assert.equal(gate({ "@I2@": "matched", "@I3@": "review" }).ready, false);
  const g = gate({ "@I2@": "matched", "@I3@": "none" });
  assert.deepEqual([g.ready, g.checked, g.living], [true, 2, 1]);
  assert.deepEqual([gate({ "@I2@": "none" }, () => false).ready, gate({ "@I2@": "none" }, () => false).noName], [true, 1]);
});
test("who can add whom: unknown means no", () => {
  const one = (d) => GF.build(GF.parseGED(`0 HEAD\n0 @A@ INDI\n1 NAME A /B/\n1 BIRT\n2 DATE ${d}\n1 DEAT Y\n0 TRLR`), [])[0];
  const me = { id: 978, name: "Casey-1" }, info = { user_id: 978, user_name: "Casey-1", is_email_confirmed: 1, is_guest: 0, is_family_member: 1, signed_honor_code: 1, is_pre1500_certified: 0, is_pre1700_certified: 1 };
  const none = { level: null, honor: null, pre1700: null, pre1500: null };
  const M = (l, a, b) => RV.readMember([{ user_id: 978, is_guest: l === "Guest Member" ? 1 : 0, is_family_member: l === "Guest Member" ? 0 : 1, is_pre1700_certified: a, is_pre1500_certified: b }], me);
  const ok = (d, m, on = true) => RV.cantAdd(one(d), m, on) === "";
  assert.deepEqual(RV.readMember([info], me), { level: "family", honor: true, pre1700: true, pre1500: false });
  assert.deepEqual(RV.readMember([info], { id: "978" }).level, "family");
  for (const [res, user] of [[[info], { id: 5 }], [[info], null], [[{ status: "error" }], me], [[], me], [null, me], ["x", me]]) assert.deepEqual(RV.readMember(res, user), none);
  assert.deepEqual([RV.readMember([{ ...info, is_guest: undefined }], me).level, RV.readMember([{ ...info, is_guest: 1 }], me).level, RV.readMember([{ ...info, is_family_member: 0 }], me).level], [null, "guest", null]);
  assert.deepEqual([ok("1850", null), ok("1850", RV.readMember({}, me)), ok("1850", M("Guest Member", 0, 0)), ok("1850", M("Family Member", 0, 0)), ok("1850", M("Wiki Genealogist"))], [false, false, false, true, true]);
  assert.deepEqual([ok("1650", M("Wiki Genealogist")), ok("1650", M("Wiki Genealogist", 0, 0)), ok("1650", M("Wiki Genealogist", 1, 0)), ok("BEF 1700", M("Wiki Genealogist", 0, 0)), ok("1650", M("Wiki Genealogist", 1, 1), false)], [false, false, true, false, false]);
  assert.deepEqual([ok("1450", M("Wiki Genealogist", 1, 0)), ok("1450", M("Wiki Genealogist", 1, 1)), ok("", M("Wiki Genealogist", 1, 1))], [false, true, false]);
});
test("people are added through matched relatives only, and a parent with no sex is offered as both", () => {
  const ids = { "@I1@": "Schmidt-9", "@I4@": "Schmidt-10" }, to = (p) => RV.addTargets(p, RV.family(ged, p.key), (k) => ids[k]).map((t) => [t.who, t.id]);
  assert.deepEqual(to(P("@I3@")), [["spouse", "Schmidt-9"]]);
  assert.deepEqual(to(P("@I2@")), [["father", "Schmidt-9"]]);
  assert.deepEqual(to({ ...P("@I2@"), sex: "" }), [["father", "Schmidt-9"], ["mother", "Schmidt-9"]]);
});
test("the draft fills the form's fields and never asks WikiTree to save", () => {
  const g = GF.parseGED("0 HEAD\n0 @A@ INDI\n1 NAME Anna Maria /Duggleby BAPT LITTLE DRIFFIELD/\n1 SEX F\n1 _MARNM Smith\n1 CHR\n2 DATE 3 MAR 1755\n1 DEAT\n2 DATE ABT 1800\n1 SOUR Parish register\n1 FAMS @F@\n0 @B@ INDI\n1 NAME Tom /Smith/\n1 DEAT Y\n1 FAMS @F@\n0 @F@ FAM\n1 HUSB @B@\n1 WIFE @A@\n1 MARR\n2 DATE 5 JUN 1776\n2 PLAC York\n0 TRLR");
  const p = GF.build(g, []).find((x) => x.key === "@A@"), d = Object.fromEntries(RV.draft(g, p, { who: "spouse", key: "@B@", id: "Smith-1" }).map((x) => [x[0], x[2]]));
  assert.deepEqual([d.mFirstName, d.mMiddleName, d.mLastNameAtBirth, d.mLastNameCurrent, d.mGender], ["Anna", "Maria", "Duggleby", "Smith", "Female"]);
  assert.deepEqual([d.mBirthDate, d.mStatus_BirthDate, d.mDeathDate, d.mStatus_DeathDate, d.mMarriageDate, d.mMarriageLocation], ["3 Mar 1755", "before", "1800", "guess", "5 Jun 1776", "York"]);
  assert.match(d.mSources, /^== Biography ==\nAnna Maria Duggleby was baptized on 3 Mar 1755[^=]*\n\n== Sources ==\n<references \/>\n\* Parish register$/);
  for (const k of ["action", "wpEditToken", "editAction"]) assert.equal(k in d, false);
  const bare = RV.draft(ged, P("@I1@"), { who: "child" }).map((x) => x[0]);
  assert.equal(bare.includes("mStatus_BirthDate") || bare.includes("mMarriageDate"), false);
});
test("the list only says ready when there is a relative to add through", () => {
  const p = P("@I1@"), t = [{}], no = { level: "family", pre1700: false, pre1500: false }, old = { ...p, birthIso: "1650", srcCheck: { pre1700: true } };
  assert.deepEqual([RV.addState(p, no, true, t), RV.addState(p, no, true, []), RV.addState({ ...p, birthIso: "", deathIso: "" }, no, true, t)], ["ready", "start", "dates"]);
  assert.deepEqual([RV.addState(old, no, true, t), RV.addState(old, null, true, t), RV.addState(old, null, false, t)], ["cert", "ready", "cert"]);
});
test("the nearest matched person, and who to add first", () => {
  const g = { a: ["b"], b: ["a", "c"], c: ["b", "d"], d: ["c"] };
  assert.deepEqual(RV.nearest("a", (k) => g[k], (k) => (k === "d" ? "X-1" : "")), { key: "d", id: "X-1", first: "c", steps: 3 });
  assert.equal(RV.nearest("a", (k) => g[k], () => ""), null);
  assert.deepEqual([RV.formDate("~1915"), RV.formDate("~ 1915").status], [{ date: "1915", status: "guess" }, "guess"]);
  assert.equal(RV.searchParams({ LastNameAtBirth: "X", surnames: ["X"], BirthDate: "~1915" }).BirthDate, "1915");
});
test("the add-person address skips to the form, fills it, and stays readable to Sourcer", () => {
  const u = new URL(RV.addUrl([["mFirstName", "", "Ann & Co"], ["wpSummary", "", "s"], ["mSources", "", "x".repeat(5000)], ["mGender", "", "Female"]], 20, "child"));
  assert.deepEqual([u.pathname, u.searchParams.get("title"), u.searchParams.get("u"), u.searchParams.get("WBEaction"), u.searchParams.get("mFirstName"), u.searchParams.get("mGender")], ["/index.php", "Special:EditFamily", "20", "Add", "Ann & Co", "Female"]);
  assert.match(u.href, /&who=child$/); assert.equal(/wpSummary|mSources|action=save/.test(u.href), false);
  assert.equal(RV.addUrl([], "", null), "https://www.wikitree.com/wiki/Special:EditFamily?appId=GEDCOMDesk");
});
test("the posted person has the shape of WikiTree's own GEDCOM X sample", () => {
  const X = "http://gedcomx.org/", name = (s) => ({ nameForms: [{ fullText: "Anna Maria " + s, parts: [{ value: "Anna Maria", type: X + "Given" }, { value: s, type: X + "Surname" }] }] });
  const d = [["mFirstName", "", "Anna"], ["mMiddleName", "", "Maria"], ["mLastNameAtBirth", "", "Koch"], ["mLastNameCurrent", "", "Schmidt"], ["mGender", "", "Female"], ["mBirthDate", "", "23 Jun 1850"], ["mStatus_BirthDate", "", "guess"], ["mBirthLocation", "", "Rostock"], ["mDeathDate", "", "1910"], ["mSources", "", "s"]];
  assert.deepEqual(RV.gedcomx(d), { description: "#1", persons: [{ id: "1", principal: true, gender: { type: X + "Female" }, names: [name("Koch"), name("Schmidt")],
    facts: [{ type: X + "Birth", date: { original: "23 Jun 1850" }, place: { original: "Rostock" } }, { type: X + "Death", date: { original: "1910" } }] }] });
  const bare = RV.gedcomx([["mFirstName", "", "Ann"], ["mLastNameAtBirth", "", "Lee"], ["mLastNameCurrent", "", "Lee"]]).persons[0];
  assert.deepEqual([bare.names.length, bare.facts, "gender" in bare], [1, [], false]);
});
test("people with no source get {{Unsourced}} above the biography, with up to two places", () => {
  const g = GF.parseGED("0 HEAD\n0 @A@ INDI\n1 NAME Edward /Duggleby/\n1 SEX M\n1 BIRT\n2 DATE ~1815\n2 PLAC Driffield, Yorkshire, England\n1 DEAT\n2 DATE 1880\n2 PLAC Philadelphia, Pennsylvania, USA\n0 @B@ INDI\n1 NAME Old /Duggleby/\n1 BIRT\n2 DATE 1650\n0 @C@ INDI\n1 NAME Tree /Duggleby/\n1 BIRT\n2 DATE 1592\n2 PLAC York, England\n1 SOUR Ancestry Family Trees\n0 @D@ INDI\n1 NAME Good /Duggleby/\n1 BIRT\n2 DATE 1592\n1 SOUR Parish register of Driffield\n0 TRLR");
  const text = (k) => Object.fromEntries(RV.draft(g, GF.build(g, []).find((x) => x.key === k), null).map((x) => [x[0], x[2]])).mSources;
  assert.match(text("@A@"), /^\{\{Unsourced\|England\|Pennsylvania\}\}\n== Biography ==\nEdward Duggleby was born about 1815/);
  assert.match(text("@B@"), /^\{\{Unsourced\}\}\n== Biography ==/);
  assert.match(text("@C@"), /^\{\{Unsourced\|England\}\}\n== Biography ==[^*]*$/); assert.match(text("@D@"), /^== Biography ==/);
  assert.deepEqual(["", "Little Driffield", "Boston, MA", "Boston, MA, USA", "York, England, United Kingdom", "Rostock, Germany", "A, 12|3", "USA"].map(RV.unsourcedPlace), ["", "", "", "", "England", "Germany", "", ""]);
  assert.equal(RV.unsourced({ birthPlace: "York, England", deathPlace: "Hull, england" }), "{{Unsourced|England}}");
  assert.equal(RV.addUrl([["mFirstName", "", "Ann"]], 20, "child", true), "https://www.wikitree.com/index.php?title=Special:EditFamily&u=20&appId=GEDCOMDesk&who=child");
});
test("a source the member adds goes in the text and takes off {{Unsourced}} by the same test", () => {
  const g = GF.parseGED("0 HEAD\n0 @N@ INDI\n1 NAME New /Duggleby/\n1 BIRT\n2 DATE 1815\n0 @O@ INDI\n1 NAME Old /Duggleby/\n1 BIRT\n2 DATE 1612\n1 SOUR Ancestry Family Trees\n0 TRLR"), list = GF.build(g, []);
  const run = (k, added) => { const p = list.find((x) => x.key === k); return [RV.draft(g, p, null, added).find((x) => x[0] === "mSources")[2], RV.sourceCheck(g, p, added).needsSource]; };
  const ends = (t) => t.split("<references />")[1], un = (t) => t.startsWith("{{Unsourced}}\n== Biography ==");
  let [t, need] = run("@N@", []); assert.deepEqual([un(t), need, ends(t)], [true, false, ""]);
  [t, need] = run("@N@", ["1841 census"]); assert.deepEqual([un(t), need, ends(t)], [false, false, "\n* 1841 census"]);
  for (const tree of ["FamilySearch Family Tree", "https://www.familysearch.org/en/tree/person/details/ABCD-123", "https://www.ancestry.co.uk/family-tree/person/tree/1/person/2/facts"]) { [t, need] = run("@O@", [tree]); assert.deepEqual([un(t), need, ends(t)], [true, true, "\n* " + tree]); }
  [t, need] = run("@O@", ["Parish register, https://www.familysearch.org/ark:/61903/1:1:ABCD"]); assert.deepEqual([un(t), need], [false, false]);
  assert.equal(ends(t), "\n* Ancestry Family Trees\n* Parish register, https://www.familysearch.org/ark:/61903/1:1:ABCD");
  assert.deepEqual([" * A\n  b ", '<ref name="x">C</ref>', "<ref>A</ref> <ref>B</ref>", " "].map(RV.cleanSource), ["A b", "C", "<ref>A</ref> <ref>B</ref>", ""]);
});

/* ---------- 2.5.0 ---------- */
const recOf = (o) => ({ ...RV.newRec("m"), s: "2026-12-22", ...o });
test("hidden results hold a person at review until the member has checked them", () => {
  assert.equal(RV.status(recOf({})), "none");
  for (const o of [{ v: 1 }, { l: 1 }, { x: 3 }]) assert.equal(RV.status(recOf(o)), "review");
  assert.equal(RV.status(recOf({ v: 2, x: 3, c: 5 })), "none");
  assert.equal(RV.status(recOf({ l: 4, o: 1 })), "none", "nobody living can be someone from long ago");
  assert.equal(RV.status(recOf({ v: 1, a: "Schmidt-9" })), "matched");
  const fam = RV.family(ged, "@I1@");
  assert.equal(RV.gate(fam, () => RV.status(recOf({ v: 1 })), () => true).ready, false);
});
test("a new search asks again, and a typed search can't clear private results", () => {
  const r = recOf({ v: 2, c: 2 });
  RV.noteSearch(r, { priv: 0, living: 0, more: 0 }, false, true); assert.equal(r.v, 2); assert.equal(r.c, 2);
  RV.noteSearch(r, { priv: 2, living: 0, more: 9 }, false, false); assert.equal(RV.hidden(r), 11);
  const q = recOf({ q: 1 }); RV.noteSearch(q, { priv: 0, living: 0, more: 0 }, false, false); assert.equal(q.v, 1);
});
test("private profiles are never saved", () => {
  const priv = (id) => id === "Secret-1";
  const a = RV.forSaving(recOf({ a: "Secret-1", g: "Secret-1", i: "2026-12-22" }), priv);
  assert.equal(JSON.stringify(a).includes("Secret"), false); assert.equal(RV.status(a), "review");
  const b = RV.forSaving(recOf({ r: ["Secret-1", "Open-2"] }), priv);
  assert.deepEqual(b.r, ["Open-2"]); assert.equal(RV.status(b), "none");
  const c = RV.forSaving(recOf({ p: ["Open-3"], h: { "Open-3": ["father", "Secret-1"] } }), priv);
  assert.deepEqual(c.p, ["Open-3"]); assert.equal(JSON.stringify(c).includes("Secret"), false);
  assert.equal(RV.isRestricted({ Privacy: 20 }), true); assert.equal(RV.isRestricted({ Privacy: "50" }), false); assert.equal(RV.isRestricted({}), false);
});
test("a WikiTree ID in the GEDCOM only matches when the profile looks the same", () => {
  const p = P("@I1@");
  assert.equal(RV.idAgrees(p, prof({})), true);
  assert.equal(RV.idAgrees(p, prof({ BirthDate: "1870-00-00" })), false);
  assert.equal(RV.idAgrees(p, prof({ FirstName: "Wilhelm" })), false);
  assert.equal(RV.idAgrees(p, prof({ Gender: "Female" })), false);
});
test("a progress file comes back the same, and bad values are dropped", () => {
  const recs = { "@I1@": recOf({ a: "Schmidt-9", c: 0, r: ["Smith-2"], t: ["Church book"], h: { "Schmidt-9": ["father", "Schmidt-8"] } }) };
  const d = RV.readProgress(RV.progressFile("f.ged", recs, { "@I4@": { m: "x", date: "1999", place: "", at: "2026-12-22" } }, "2.5.0", "2026-12-22"));
  assert.deepEqual(d.people["@I1@"], recs["@I1@"]); assert.equal(d.deaths["@I4@"].date, "1999");
  const bad = RV.readProgress(JSON.stringify({ file: RV.PROGRESS, format: 1, people: { a: { m: 1, a: "<b>-1", r: ["ok-1", "javascript:x-1", 5], p: "no", v: -4, h: { "Ok-1": ["boss", "X-1"] }, s: "soon" }, b: null } }));
  assert.deepEqual(bad.people.a, { ...RV.newRec(""), c: 0, r: ["ok-1"] }); assert.equal("b" in bad.people, false);
  assert.throws(() => RV.readProgress("{}"), /isn't a GEDCOM Desk/); assert.throws(() => RV.readProgress(JSON.stringify({ file: RV.PROGRESS, format: 2, people: {} })), /newer version/);
});
test("loading progress keeps the decisions already here", () => {
  const mine = recOf({ a: "A-1", r: ["B-1"], t: ["one"] }), theirs = recOf({ a: "C-1", r: ["A-1", "D-1"], p: ["B-1", "E-1"], t: ["one", "two"] });
  const m = RV.merge(mine, theirs);
  assert.equal(m.a, "A-1"); assert.deepEqual(m.r, ["B-1", "D-1"]); assert.deepEqual(m.p.sort(), ["C-1", "E-1"]); assert.deepEqual(m.t, ["one", "two"]);
  const n = RV.merge(recOf({ r: ["C-1"] }), recOf({ a: "C-1" }));
  assert.equal(n.a, ""); assert.deepEqual(n.r, []); assert.deepEqual(n.p, ["C-1"]);
  assert.equal(RV.merge(null, theirs).a, "C-1"); assert.equal(RV.merge(RV.newRec("m"), theirs).a, "C-1");
});

/* ---------- 2.5.1 ---------- */
test("nobody's birth date after 1940 is sent to WikiTree's search", () => {
  const who = (b, d) => ({ FirstName: "Ann Rae", LastNameAtBirth: "Test", surnames: ["Test"], BirthDate: b, DeathDate: d });
  const q = RV.searchParams(who("3 Jun 1947", "7 Jul 2003"));
  assert.equal("BirthDate" in q, false); assert.equal(q.DeathDate, "2003-07-07"); assert.equal(q.dateSpread, 5);
  assert.equal(RV.searchParams(who("1940", "2003")).BirthDate, "1940");
  assert.equal("DeathDate" in RV.searchParams(who("1940", "2003")), false);
  const n = RV.searchParams(who("1947", "")); assert.equal("BirthDate" in n || "DeathDate" in n, false); assert.equal(n.LastName, "Test");
  const typed = RV.searchParams(who("1930", "2003"), { first: "Ann", last: "Test", year: "1945", spread: "3" });
  assert.equal("BirthDate" in typed, false); assert.equal(typed.DeathDate, "2003"); assert.equal(typed.dateSpread, 3);
});
test("WikiTree's own search opens with the years filled in", () => {
  const u = new URL(RV.ownSearch("Ann Rae", "O'Test", 1947, 2003)).searchParams;
  assert.deepEqual([u.get("wpFirst"), u.get("wpLast"), u.get("wpBirthDate"), u.get("wpDeathDate")], ["Ann", "O'Test", "1947", "2003"]);
  assert.equal(RV.ownSearch("Ann", "Test", "", null).includes("Date"), false);
});

/* ---------- 2.5.2 ---------- */
test("a baptism place is read from a source, and only when it is clear", () => {
  const b = (t) => RV.baptismIn(t);
  assert.deepEqual(b('"Lincolnshire Baptisms." Entry for Mary Dingleby, baptized March 28, 1612, Beelsby, Lincolnshire. Citing Lincolnshire Archives.'), { date: "28 Mar 1612", place: "Beelsby, Lincolnshire" });
  assert.deepEqual(b("John, baptised 3 Apr. 1700 at St. Mary, Hull, Yorkshire; page 4"), { date: "3 Apr 1700", place: "St. Mary, Hull, Yorkshire" });
  assert.deepEqual(b("christened in York (FHL film 12)"), { date: "", place: "York" });
  assert.deepEqual(b("Baptism: 1701, Leeds, citing the register"), { date: "1701", place: "Leeds" });
  for (const t of ['"Lincolnshire Baptisms." Lincolnshire Archives.', "baptized March 28, 1612.", "baptized 1612, page 4", "baptized by the vicar", "married 1 May 1700, York", ""]) assert.equal(b(t), null, t);
});
test("the draft uses the added baptism place as the birth place", () => {
  const g = GF.parseGED("0 HEAD\n0 @M@ INDI\n1 NAME Mary /Duggleby/\n1 SEX F\n1 BIRT\n2 DATE 28 MAR 1612\n1 DEAT\n2 DATE 1650\n0 @N@ INDI\n1 NAME Ned /Test/\n1 SEX M\n1 BIRT\n2 DATE 1612\n2 PLAC Hull\n1 DEAT Y\n0 TRLR");
  const all = GF.build(g, []), m = all.find((p) => p.key === "@M@"), n = all.find((p) => p.key === "@N@");
  const src = "Entry for Mary, baptized March 28, 1612, Beelsby, Lincolnshire. Citing X.", F = (p, r) => { const o = {}; RV.draft(g, p, null, r.t || [], RV.addedBaptism(p, r)).forEach((f) => { o[f[0]] = f[2]; }); return o; };
  const a = F(m, { t: [src] });
  assert.equal(a.mBirthLocation, "Beelsby, Lincolnshire"); assert.equal(a.mStatus_BirthDate, "before");
  assert.match(a.mSources, /Mary Duggleby was baptized on 28 Mar 1612 in Beelsby, Lincolnshire\. She died in 1650\./);
  const c = F(m, { t: [src.replace("28", "30")], b: "Beelsby, Lincolnshire, England" });
  assert.equal(c.mBirthLocation, "Beelsby, Lincolnshire, England"); assert.equal(c.mStatus_BirthDate, undefined);
  assert.match(c.mSources, /was born on 28 Mar 1612\. She was baptized on 30 Mar 1612 in Beelsby, Lincolnshire, England\. She died/);
  assert.equal(F(m, { t: [src], b: "" }).mBirthLocation, undefined);
  assert.equal(F(n, { t: [src], b: "York" }).mBirthLocation, "Hull");
  const d = RV.readProgress(RV.progressFile("f", { "@M@": { ...RV.newRec("m"), b: "York" } }, {}, "x", "2026-12-22"));
  assert.equal(d.people["@M@"].b, "York"); assert.equal(RV.isEmpty(d.people["@M@"]), false);
});
test("a progress file from the development site isn't loaded with the real one's", () => {
  const f = JSON.parse(RV.progressFile("a.ged", {}, {}, "2.6.0", "2026-12-23"));
  assert.equal(f.site, "www");
  assert.throws(() => RV.readProgress(JSON.stringify({ ...f, site: "dev" })), /development site/);
  delete f.site; assert.equal(RV.readProgress(JSON.stringify(f)).gedcom, "a.ged");
});
