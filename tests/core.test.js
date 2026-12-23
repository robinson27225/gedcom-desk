/* Tests for js/core.js: GEDCOM 7, zipped files, baptism places, and WikiTree IDs. Everyone here is made up. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const zlib = require("node:zlib");
const GF = require("../js/core.js");
const Y = new Date().getFullYear();
const read = (body, head = "0 HEAD\n1 GEDC\n2 VERS 7.0\n") => GF.parseGED(head + body + "\n0 TRLR");
const old = (body) => read(body, "0 HEAD\n1 GEDC\n2 VERS 5.5.1\n");
const one = (ged, id = "@I1@", cc7 = []) => GF.build(ged, cc7).find((p) => p.key === id);
const row = (o) => ({ "WikiTree ID": "Test-1", "Given Name(s)": "Ann", "Last name at birth": "Test", "Current last name": "Test", "Birth date": "1850-01-02", "Death date": "", Degree: "1", ...o });

test("GEDCOM 7: names, IDs, void pointers, and doubled @", () => {
  const g = read(`0 @I1@ INDI
1 NAME Dr. Ana Luisa /de la Cruz Gómez/
2 NPFX Dr.
2 GIVN Ana
2 GIVN Luisa
2 SPFX de la
2 SURN Cruz
2 SURN Gómez
1 EXID ABCD-123
2 TYPE https://gedcom.io/exid-type/FamilySearch-PersonId
1 DEAT Y
2 SOUR @VOID@
3 PAGE p. 4
2 SOUR @S1@
1 FAMS @F1@
0 @S1@ SOUR
1 TITL @@home register
0 @F1@ FAM
1 WIFE @I1@
1 HUSB @VOID@`);
  const p = g.people["@I1@"];
  assert.equal(g.version, "7.0");
  assert.equal(p.given, "Ana Luisa"); assert.equal(p.surname, "de la Cruz Gómez"); assert.equal(p.fsid, "ABCD-123");
  assert.deepEqual(p.sources, [", p. 4", "@home register"]);
  assert.deepEqual(GF.relatives(g, "@I1@"), []);
});
test("GEDCOM 5.5.1 names are still read from GIVN and SURN", () => {
  const p = old("0 @I1@ INDI\n1 NAME Ann /van Test/\n2 GIVN Ann\n2 SURN Test").people["@I1@"];
  assert.equal(p.surname, "Test");
});
test("a married name listed first doesn't replace the name at birth", () => {
  const p = read("0 @I1@ INDI\n1 NAME Ann /Wed/\n2 TYPE MARRIED\n1 NAME Ann /Birth/\n2 TYPE BIRTH\n1 SEX F").people["@I1@"];
  assert.equal(p.surname, "Birth"); assert.deepEqual(p.married, ["Wed"]);
});
test("calendars: Julian and Gregorian are read, others are only shown", () => {
  const d = (x, ph) => GF.gedDate(x, ph);
  assert.equal(d("JULIAN 1 JAN 1700").date, "1 JAN 1700");
  assert.equal(d("@#DJULIAN@ 1 JAN 1700").date, "1 JAN 1700");
  assert.equal(d("BET GREGORIAN 1700 AND JULIAN 1702").date, "BET 1700 AND 1702");
  for (const x of ["HEBREW 5 TSH 5610", "@#DHEBREW@ 5 TSH 5610", "FRENCH_R 12 VEND 3", "@#DFRENCH R@ 12 VEND 3", "44 BCE", "44 B.C."]) assert.equal(d(x).date, "", x);
  assert.equal(d("", "the year of the flood").odd, "the year of the flood");
  const p = one(read("0 @I1@ INDI\n1 NAME A /B/\n1 BIRT\n2 DATE HEBREW 5 TSH 5610\n1 DEAT Y"));
  assert.equal(p.living, false); assert.equal(p.birthIso, ""); assert.equal(p.birthText, "HEBREW 5 TSH 5610");
});
test("NO DEAT means the person may be living, unless they were born very long ago", () => {
  assert.equal(one(read("0 @I1@ INDI\n1 NAME A /B/\n1 NO DEAT")).living, true);
  assert.equal(one(read(`0 @I1@ INDI\n1 NAME A /B/\n1 BIRT\n2 DATE ${Y - 105}\n1 NO DEAT`)).living, true);
  assert.equal(one(read("0 @I1@ INDI\n1 NAME A /B/\n1 BIRT\n2 DATE 1700\n1 NO DEAT")).living, false);
});

test("the baptism place stands in for a missing birth place, and is labelled", () => {
  const p = one(old("0 @I1@ INDI\n1 NAME Ann /Test/\n1 SEX F\n1 BIRT\n2 DATE 3 MAR 1690\n1 CHR\n2 DATE 9 MAR 1690\n2 PLAC York, England\n1 DEAT Y"));
  assert.equal(p.birthIso, "1690-03-03"); assert.equal(p.birthPlace, "York, England"); assert.equal(p.bapPlace, true);
  assert.match(p.bio, /was born on 3 Mar 1690\. She was baptized on 9 Mar 1690 in York, England\./);
  assert.match(p.copy, /Birth Location \(baptism place\): York, England/);
});
test("a birth place is never replaced, and an empty birth uses the baptism", () => {
  const a = one(old("0 @I1@ INDI\n1 NAME A /T/\n1 BIRT\n2 PLAC Hull\n1 CHR\n2 PLAC York\n1 DEAT Y"));
  assert.equal(a.birthPlace, "Hull"); assert.equal(a.bapPlace, false);
  const b = one(old("0 @I1@ INDI\n1 NAME A /T/\n1 BIRT\n1 BAPM\n2 DATE 1690\n2 PLAC York\n1 DEAT Y"));
  assert.equal(b.birthIso, "1690"); assert.match(b.bio, /was baptized in 1690 in York/);
});

test("WikiTree IDs are found where programs write them, and nowhere else", () => {
  const ids = (l) => old("0 @I1@ INDI\n1 NAME A /T/\n" + l).people["@I1@"].wtids;
  assert.deepEqual(ids("1 WWW https://www.WikiTree.com/wiki/Test-11\n1 REFN 5049\n2 TYPE wikitree.user_id"), ["Test-11"]);
  assert.deepEqual(ids("1 EXID Test-12\n2 TYPE https://www.wikitree.com/wiki/"), ["Test-12"]);
  assert.deepEqual(ids("1 _WEBTAG\n2 NAME WikiTree\n2 URL https://www.wikitree.com/wiki/M%C3%BCller-3"), ["Müller-3"]);
  assert.deepEqual(ids("1 _WTID Test-13\n1 WWW https://www.wikitree.com/wiki/test-13"), ["Test-13"]);
  assert.deepEqual(ids("1 WWW https://www.wikitree.com/wiki/Help:Sources-1\n1 WWW https://example.com/wiki/Test-1\n1 REFN Test-9\n1 NOTE https://www.wikitree.com/wiki/Test-8"), []);
});
test("Shared work: an ID in the CC7 is a match, and an ID outside it is never 'needs profile'", () => {
  const g = (by, id = "Test-1") => old(`0 @I1@ INDI\n1 NAME Zoe /Other/\n1 BIRT\n2 DATE ${by}\n1 DEAT Y\n1 WWW https://www.wikitree.com/wiki/${id}`);
  assert.equal(one(g(1851), "@I1@", [row()]).status, "match");
  assert.equal(one(g(1890), "@I1@", [row()]).status, "possible");
  const p = one(g(1851, "Other-7"), "@I1@", [row()]);
  assert.equal(p.status, "possible"); assert.equal(p.wtid, "Other-7"); assert.equal(p.byGedcom, true); assert.match(p.why, /isn't in the CC7/);
});
test("GRANDMA counts as a family tree for pre-1700 people", () => {
  const c = GF.sourceCheck({ birth: { date: "1690" }, death: { date: "" }, sources: ["GRANDMA database"] });
  assert.equal(c.needsSource, true); assert.equal(c.treeOnly, true);
});

/* A small zip, made by hand */
function zip(files) {
  const parts = [], dir = []; let at = 0;
  for (const [name, text, how, flag = 0] of files) {
    const raw = Buffer.from(text), data = how === 8 ? zlib.deflateRawSync(raw) : raw, n = Buffer.from(name), l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(how, 8); l.writeUInt32LE(data.length, 18); l.writeUInt32LE(raw.length, 22); l.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(flag, 8); c.writeUInt16LE(how, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(l, n, data); dir.push(c, n); at += 30 + n.length + data.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  const all = Buffer.concat([...parts, d, e]); return all.buffer.slice(all.byteOffset, all.byteOffset + all.length);
}
test("zipped GEDCOM 7 files", async () => {
  for (const how of [0, 8]) assert.equal(await GF.unzipGED(zip([["photo.jpg", "x", 0], ["gedcom.ged", "0 HEAD\n0 TRLR é", how]])), "0 HEAD\n0 TRLR é");
  await assert.rejects(GF.unzipGED(zip([["other.ged", "x", 0]])), /no gedcom\.ged/);
  await assert.rejects(GF.unzipGED(zip([["gedcom.ged", "x", 0, 1]])), /password/);
  await assert.rejects(GF.unzipGED(new ArrayBuffer(40)), /damaged/);
});

test("only the test folder uses the development site", () => {
  const cfg = { TEST_FOLDER: "gedcom-desk-2", TEST_SITE: "https://dev-www.wikitree.com" }, at = (p, c = cfg) => GF.site(c, p);
  assert.deepEqual(at("/apps/robinson27225/gedcom-desk-2/"), { dev: true, www: "https://dev-www.wikitree.com", api: "https://dev-www.wikitree.com/api.php" });
  for (const p of ["/apps/robinson27225/gedcom-desk/", "/apps/robinson27225/gedcom-desk-20/", "/", ""]) assert.deepEqual(at(p), { dev: false, www: "https://www.wikitree.com", api: "https://api.wikitree.com/api.php" });
  assert.equal(at("/apps/robinson27225/gedcom-desk-2/", { ...cfg, TEST_SITE: "" }).dev, false);
});

/* ---------- What a work list may share ---------- */
const people = (o) => [{ status: "", resultByKey: Object.fromEntries(Object.entries(o).map(([k, v], i) => [k, v === null ? { Id: 0, status: "not found" } : { Id: i + 1 }])), people: Object.fromEntries(Object.entries(o).map(([k, v], i) => [i + 1, { Id: i + 1, ...v }]).filter(([, x]) => Object.keys(x).length > 1)) }];

test("only profiles the API calls public count as public", () => {
  const res = people({ "Open-1": { Name: "Open-1", Privacy: 60 }, "Public-1": { Name: "Public-1", Privacy: "50" }, "Bio-1": { Privacy: 30 }, "Hidden-1": {}, "Old-1": { Name: "New-9", Privacy: 60 }, "Odd-1": { Name: "Odd-1" }, "None-1": null });
  assert.deepEqual(GF.readPublic(res, ["Open-1", "Public-1", "Bio-1", "Hidden-1", "Old-1", "Odd-1", "None-1", "Absent-1"]),
    { "open-1": true, "public-1": true, "bio-1": false, "hidden-1": false, "old-1": true, "odd-1": false, "none-1": false, "absent-1": false });
  for (const bad of [null, [], [{}], [{ status: "Limit exceeded" }], [{ status: "Limit exceeded", people: {} }]]) assert.throws(() => GF.readPublic(bad, ["A-1"]));
});

test("a row waits for its checks, then uses public profiles only", () => {
  const miss = { status: "missing", anchors: [{ wtid: "Dad-1" }, { wtid: "Mum-1" }] };
  assert.deepEqual(GF.shareable(miss, {}).check, ["Dad-1"]);
  assert.deepEqual(GF.shareable(miss, { "dad-1": false }).check, ["Mum-1"]);
  assert.equal(GF.shareable(miss, { "dad-1": false, "mum-1": true }).anchor.wtid, "Mum-1");
  assert.equal(GF.shareable(miss, { "dad-1": false, "mum-1": false }).anchor, null);
  const pos = { status: "possible", wtid: "Test-1", wtids: ["Ged-1"], anchors: [] };
  assert.deepEqual(GF.shareable(pos, {}).check, ["Test-1", "Ged-1"]);
  assert.equal(GF.shareable(pos, { "test-1": false }).leaveOut, true);
  const ok = GF.shareable(pos, { "test-1": true, "ged-1": false, "new-1": false }, "New-1");
  assert.deepEqual([ok.wtid, ok.others, ok.doneId, ok.check], ["Test-1", [], "", []]);
});

test("notes for the sheet have no name or ID from WikiTree", () => {
  const body = (n, d, x = "") => `0 @I1@ INDI\n1 NAME ${n}\n1 SEX F\n1 BIRT\n2 DATE ${d}${x}`;
  const cc = [row({ "WikiTree ID": "Quill-7", "Given Name(s)": "Annette", "Last name at birth": "Quill", "Current last name": "Quill" })];
  const fam = "\n0 @I2@ INDI\n1 NAME Bo /Zed/\n1 BIRT\n2 DATE 1820\n1 FAMS @F1@\n0 @F1@ FAM\n1 HUSB @I2@\n1 CHIL @I1@";
  const dad = row({ "WikiTree ID": "Zed-1", "Given Name(s)": "Bo", "Last name at birth": "Zed", "Current last name": "Zed", "Birth date": "1820-01-01", Degree: "0" });
  const cases = [
    one(old(body("Ann /Quill/", "1851")), "@I1@", [row({ "WikiTree ID": "Quill-7", "Given Name(s)": "Ann", "Last name at birth": "Quill", "Current last name": "Quill" })]),
    one(old(body("Annet /Kwil/", "2 JAN 1850", "\n1 FAMC @F1@") + fam.replace("2 DATE 1820", "2 DATE 1 JAN 1820")), "@I1@", [...cc, dad]),
    one(old(body("Anette /Quil/", "1853", "\n1 FAMC @F1@") + fam.replace("2 DATE 1820", "2 DATE 1 JAN 1820")), "@I1@", [...cc, dad]),
    one(old(body("Annette /Quill/", "2 JAN 1850", "\n1 _WTID Else-5")), "@I1@", cc),
  ];
  for (const p of cases) {
    assert.equal(p.status, "possible");
    assert.ok(p.note);
    assert.doesNotMatch(p.note, /Quill|Annette|Zed|Else|-\d/);
  }
});

test("no file has a site password in it", () => {
  const fs = require("node:fs"), path = require("node:path"), root = path.join(__dirname, "..");
  const files = ["index.html", ...fs.readdirSync(path.join(root, "js")).map((f) => "js/" + f)];
  for (const f of files) assert.doesNotMatch(fs.readFileSync(path.join(root, f), "utf8"), /https?:\/\/[^/\s"']*:[^/\s"']*@|Authorization|Basic [A-Za-z0-9+/]{8}/, f);
});
