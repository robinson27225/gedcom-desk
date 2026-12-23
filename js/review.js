/* GEDCOM Desk: match review rules. Nothing here touches the page or the network, so it can be tested
   with Node (see tests/). It uses core.js (GF) for names and dates, and wbe-match.js (WBE) for the
   Browser Extension's likely and unlikely rules. */
var RV = {};
if (typeof module !== 'undefined') { var GF = require('./core.js'), WBE = require('./wbe-match.js'); }

/* Fields asked for from the WikiTree API. All are listed in the API's getProfile.md. */
RV.FIELDS = 'Id,Name,FirstName,MiddleName,RealName,LastNameAtBirth,LastNameCurrent,Gender,BirthDate,DeathDate,BirthDateDecade,DeathDateDecade,BirthLocation,DeathLocation,IsLiving,Privacy,DataStatus,Father,Mother';
RV.DETAIL_FIELDS = RV.FIELDS + ',Spouses,Bio,Templates,Connected';
RV.SEARCH_LIMIT = 50;

/* ---------- The GEDCOM person ---------- */

/* Some GEDCOMs have notes typed into the surname, such as "Duggleby BAPT LITTLE DRIFFIELD". Searching and
   comparing use only what comes before the note. A note starts at one of these words, never at the first
   word (Born is a real surname), and in small letters only when more words follow it. */
RV.NOTE = /^(.*?\S)[\s,(\[]+((?:BAPT|BAP|BAPTI[SZ]ED|CHR|CHRISTENED|BORN|DIED|BUR|BURIED|MARR|MARRIED)\b\.?(?=\s+\S).*|(?:BAPT|BAP|BAPTI[SZ]ED|CHR|CHRISTENED|BORN|DIED|BUR|BURIED|MARR|MARRIED)\.?[)\]]?)$/;
RV.surname = function (s) {
  s = String(s || '').trim();
  var m = RV.NOTE.exec(s) || new RegExp(RV.NOTE.source.split('|(?:')[0] + ')$', 'i').exec(s);
  return m ? { name: m[1], note: m[2] } : { name: s, note: '' };
};
/* What the rules compare, from a GF.build() person. A baptism stands in for birth as "before". */
RV.who = function (p) {
  var s = p.sourcer, last = RV.surname(s.name.surname), wed = s.name.married.map(function (x) { return RV.surname(x).name; }), sur = [last.name].concat(wed).filter(Boolean);
  return {
    FirstName: s.name.given, LastNameAtBirth: last.name, LastNameCurrent: wed.join(' ') || last.name, surnames: sur, note: last.note,
    BirthDate: s.birth.date, BirthLocation: s.birth.place || '', DeathDate: s.death.date, DeathLocation: s.death.place || '',
    gender: s.gender
  };
};

/* A short mark for a person's name and birth. A saved decision is only used while this is unchanged, so
   a newer export with the same file name and other people behind the same IDs can't pick up old decisions. */
RV.mark = function (p) {
  var t = p.name + '|' + p.birthText, h = 5381, i;
  for (i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return h.toString(36);
};

/* The person's close family in the GEDCOM. Anyone who may be living is only "Living" plus surname. */
RV.family = function (ged, id) {
  var nowY = new Date().getFullYear();
  var fam = { father: [], mother: [], spouse: [], child: [], sibling: [] };
  GF.relatives(ged, id).forEach(function (r) {
    var q = ged.people[r.id]; if (!q || !fam[r.role]) return;
    if (fam[r.role].some(function (x) { return x.key === r.id; })) return;
    var liv = GF.mayBeLiving(ged, r.id, nowY);
    fam[r.role].push(liv ? { key: r.id, living: true, name: ('Living ' + q.surname).trim() }
      : { key: r.id, living: false, name: GF.fullName(q), given: q.given, surnames: [q.surname].concat(q.married).map(function (x) { return RV.surname(x).name; }).filter(Boolean), by: GF.year(GF.wtDate(q.birth.date).date), dy: GF.year(GF.wtDate(q.death.date).date) });
  });
  return fam;
};

/* One searchPerson request for a person. The API's searchPerson.md says: dateSpread is "1-20 (spread of
   years for date matches)", and dateInclude "neither" will "include matches without dates".
   Only the birth date is sent when there is one, so a wrong or missing death date can't hide a match.
   Returns null when there is no surname, because that search would be far too wide. */
/* WikiTree refused a search on 2026-12-22 with "Birth dates after 1940 can only be searched within the
   Watchlists of logged-in members." So for those people the death date is sent instead, or only the name. */
RV.LAST_BIRTH_YEAR = 1940;
RV.birthTooLate = function (text) { var d = WBE.parseMatchDate(text); return !!d && Number(d.year) > RV.LAST_BIRTH_YEAR; };
/* WikiTree's own search page. wpFirst, wpLast, wpBirthDate, and wpDeathDate are the names of its form's
   fields, as used by WikiTree Sourcer and the WikiTree Browser Extension. */
RV.ownSearch = function (first, last, by, dy) {
  var add = function (k, v) { return v ? '&' + k + '=' + encodeURIComponent(v) : ''; };
  return GF.WT.www + '/index.php?title=Special:SearchPerson&wpFirst=' + encodeURIComponent(String(first || '').split(' ')[0]) +
    '&wpLast=' + encodeURIComponent(last || '') + add('wpBirthDate', by) + add('wpDeathDate', dy);
};
RV.searchParams = function (who, over) {
  over = over || {};
  var first = over.first != null ? over.first : String(who.FirstName || '').split(' ')[0];
  var last = over.last != null ? over.last : who.LastNameAtBirth || who.surnames[0] || '';
  first = String(first).trim(); last = String(last).trim();
  if (!last) return null;
  var q = { action: 'searchPerson', LastName: last, fields: RV.FIELDS, limit: RV.SEARCH_LIMIT };
  if (first) q.FirstName = first;
  function put(key, text) {
    var d = WBE.parseMatchDate(text); if (!d) return false;
    var two = function (n) { return ('0' + n).slice(-2); };
    // A baptism or burial ("before 3 Mar 1861") is close to the real date, but "before 1900" may not be
    var exact = d.month && d.day;
    var y = ('000' + d.year).slice(-4);
    q[key] = exact ? y + '-' + two(d.month) + '-' + two(d.day) : y;
    q.dateSpread = !d.qualifier || (d.qualifier === 'before' && exact) ? 5 : d.qualifier === 'about' ? 10 : 20;
    return true;
  }
  if (over.year !== undefined) { if (RV.birthTooLate(over.year)) put('DeathDate', who.DeathDate); else if (/^\d{4}$/.test(over.year)) { q.BirthDate = String(over.year); q.dateSpread = 5; } }
  else if (RV.birthTooLate(who.BirthDate) || !put('BirthDate', who.BirthDate)) put('DeathDate', who.DeathDate);
  if (q.dateSpread) {
    if (over.spread) q.dateSpread = Math.max(1, Math.min(20, parseInt(over.spread, 10) || 5));
    q.dateInclude = 'neither';
  }
  return q;
};

/* ---------- WikiTree profiles ---------- */

RV.wtYear = function (iso, decade) {
  var m = /^(\d{4})/.exec(iso || ''); if (m && m[1] !== '0000') return parseInt(m[1], 10);
  m = /^(\d{4})s?/.exec(decade || ''); return m && m[1] !== '0000' ? parseInt(m[1], 10) : null;
};
/* "1853-04-00" with a status of "guess" becomes "about Apr 1853". */
RV.wtDate = function (pr, key) {
  var iso = pr[key] || '', st = (pr.DataStatus || {})[key];
  if (!RV.wtYear(iso)) { var dec = pr[key + 'Decade']; return RV.wtYear('', dec) ? dec : ''; }
  return ({ guess: 'about ', before: 'before ', after: 'after ' }[st] || '') + GF.isoText(iso);
};
/* A private profile comes back without a Name. Private relatives have IDs below zero. */
RV.isPrivate = function (pr) { return !pr || !pr.Name || Number(pr.Id) < 0; };
/* The same rule as the GEDCOM side: no death recorded and born in the last 100 years. */
RV.mayBeLiving = function (pr, relatives) {
  if (String(pr.IsLiving) === '1' || pr.IsLiving === true) return true;
  if (RV.wtYear(pr.DeathDate, pr.DeathDateDecade)) return false;
  var cut = new Date().getFullYear() - GF.LIVING_YEARS, by = RV.wtYear(pr.BirthDate, pr.BirthDateDecade);
  if (by) return by > cut;
  return (relatives || []).some(function (r) { return RV.wtYear(r.BirthDate, r.BirthDateDecade) > cut; });
};
RV.wtName = function (pr) {
  var last = pr.LastNameCurrent && pr.LastNameCurrent !== pr.LastNameAtBirth ? '(' + pr.LastNameAtBirth + ') ' + pr.LastNameCurrent : pr.LastNameAtBirth;
  return [pr.FirstName || pr.RealName, pr.MiddleName, last].filter(Boolean).join(' ') || pr.Name || '';
};
/* Citations in a biography: <ref> tags and bullets under == Sources ==. From Suggested Matches Filters. */
RV.countSources = function (bio) {
  if (!bio) return 0;
  var refs = (bio.match(/<ref(\s[^>]*)?>/gi) || []).filter(function (t) { return !/\/>$/.test(t); }).length;
  var part = bio.split(/^==\s*Sources\s*==\s*$/im)[1] || '';
  return refs + (part.split(/^==[^=]/m)[0].match(/^\*/gm) || []).length;
};
RV.sourceChip = function (pr) {
  var names = Object.values(pr.Templates || []).map(function (t) { return (t && t.name) || ''; });
  if (names.some(function (n) { return /^unsourced\b/i.test(n); })) return { text: 'unsourced', warn: true };
  if (pr.Bio === undefined || pr.Bio === null) return null;
  var n = RV.countSources(pr.Bio);
  return n ? { text: n + (n === 1 ? ' source' : ' sources'), warn: false } : { text: 'no sources', warn: true };
};
/* Sort the flat list that getPeople returns with nuclear=1 into one profile's own family. */
RV.wtFamily = function (pr, people) {
  var list = Object.values(people || {}), byId = {};
  list.forEach(function (r) { byId[r.Id] = r; });
  function has(v) { return v !== undefined && v !== 0 && v !== '0' && v !== ''; }
  function one(id) { return !has(id) ? [] : [(id !== null && byId[id]) || { Id: id === null ? -1 : id }]; }
  var ps = [pr.Father, pr.Mother].filter(function (x) { return Number(x) > 0; }).map(Number);
  var by = function (a, b) { return (RV.wtYear(a.BirthDate, a.BirthDateDecade) || 9999) - (RV.wtYear(b.BirthDate, b.BirthDateDecade) || 9999); };
  var isPar = function (r, id) { return Number(r.Father) === id || Number(r.Mother) === id; };
  return {
    father: one(pr.Father), mother: one(pr.Mother),
    spouse: Object.values(pr.Spouses || {}).map(function (s) { return byId[s.Id] || s; }),
    child: list.filter(function (r) { return isPar(r, Number(pr.Id)); }).sort(by),
    sibling: list.filter(function (r) { return Number(r.Id) !== Number(pr.Id) && ps.some(function (id) { return isPar(r, id); }); }).sort(by)
  };
};

/* ---------- Comparing ---------- */

/* Is this WikiTree relative the same person as this GEDCOM relative, going by names and years?
   Given names must be alike, and surnames alike unless one side has none. Years may be 5 apart. */
RV.sameRelative = function (g, pr) {
  if (g.living || RV.isPrivate(pr) || RV.mayBeLiving(pr)) return false;
  var words = function (s) { return GF.norm(s).split(' ').filter(function (w) { return w.length > 1; }); };
  var a = words(g.given), b = words([pr.FirstName, pr.RealName, pr.MiddleName].filter(Boolean).join(' '));
  var alike = function (x, y) { return x === y || (x.length > 2 && y.length > 2 && (GF.skel(x) === GF.skel(y) || GF.like(x, y) >= 0.6)); };
  if (!a.some(function (x) { return b.some(function (y) { return alike(x, y); }); })) return false;
  var ws = [pr.LastNameAtBirth, pr.LastNameCurrent].filter(Boolean);
  if (g.surnames.length && ws.length && !g.surnames.some(function (x) { return ws.some(function (y) { return GF.skel(x) === GF.skel(y) || GF.like(x, y) >= 0.6; }); })) return false;
  var by = RV.wtYear(pr.BirthDate, pr.BirthDateDecade), dy = RV.wtYear(pr.DeathDate, pr.DeathDateDecade);
  if (g.by && by && Math.abs(g.by - by) > 5) return false;
  if (g.dy && dy && Math.abs(g.dy - dy) > 5) return false;
  return true;
};
RV.ROLES = ['father', 'mother', 'spouse', 'sibling', 'child'];
/* Pairs of GEDCOM and WikiTree relatives in the same role that look like the same person. */
RV.sharedFamily = function (gfam, wfam) {
  var out = [];
  if (!wfam) return out;
  RV.ROLES.forEach(function (role) {
    var used = {};
    gfam[role].forEach(function (g) {
      var hit = wfam[role].filter(function (r) { return !used[r.Id] && RV.sameRelative(g, r); })[0];
      if (hit) { used[hit.Id] = true; out.push({ role: role, ged: g, wt: hit }); }
    });
  });
  return out;
};

/* How a WikiTree profile compares with the GEDCOM person.
   agrees: what matches, in words. unlikely: why it is unlikely, or ''. score: for sorting only. */
RV.assess = function (who, pr, gfam, wfam) {
  var m = { fullName: RV.wtName(pr), BirthDate: RV.wtDate(pr, 'BirthDate'), DeathDate: RV.wtDate(pr, 'DeathDate'), BirthLocation: pr.BirthLocation || '', DeathLocation: pr.DeathLocation || '' };
  var agrees = [], score = 0;
  var gb = WBE.parseMatchDate(who.BirthDate), gd = WBE.parseMatchDate(who.DeathDate), wb = WBE.parseMatchDate(m.BirthDate), wd = WBE.parseMatchDate(m.DeathDate);
  [['birth', gb, wb], ['death', gd, wd]].forEach(function (x) {
    var c = WBE.compareMatchDates(x[1], x[2]);
    if (c === 'date') { agrees.push('same ' + x[0] + ' date'); score += 6; }
    else if (c) { agrees.push('same ' + x[0] + ' year'); score += c === 'year' ? 3 : 2; }
    else if (x[1] && x[2]) score += Math.max(-3, 2 - Math.abs(x[1].year - x[2].year) / 2);
  });
  [['born', who.BirthLocation, m.BirthLocation], ['died', who.DeathLocation, m.DeathLocation]].forEach(function (x) {
    if (!x[1] || !x[2]) return;
    var sh = WBE.sharedPlaceParts(x[1], x[2]).shared.filter(function (s) { return !WBE.isCountryName(s); });
    if (sh.length) { agrees.push(x[0] + ' in ' + sh.join(', ')); score += 1 + sh.length; }
  });
  var shared = RV.sharedFamily(gfam, wfam);
  RV.ROLES.forEach(function (role) {
    var n = shared.filter(function (s) { return s.role === role; }); if (!n.length) return;
    agrees.push(role === 'sibling' || role === 'child' ? n.length + ' ' + (role === 'child' ? (n.length === 1 ? 'child' : 'children') : (n.length === 1 ? 'sibling' : 'siblings')) + ' with the same name'
      : role + ' ' + n[0].ged.name);
  });
  score += shared.length * 4 + WBE.surnameScore(who.surnames, m.fullName) * 4;

  var why = WBE.unlikelyReason(who, m), text = why ? why.text : '';
  // Family that agrees outweighs a different surname, a missing birthplace, or another country
  if (why && why.type !== 'date' && shared.length) text = '';
  var exact = agrees.indexOf('same birth date') >= 0 || agrees.indexOf('same death date') >= 0;
  if (!text && !exact) {
    // GEDCOM Desk's own rules, for what the Add Person page never has: about dates, deaths, and gender
    var far = function (a, b) { return a && b && Math.abs(a.year - b.year) > (a.qualifier || b.qualifier ? 20 : 10) && !(a.qualifier === 'before' && !a.day && b.year < a.year) && !(b.qualifier === 'before' && !b.day && a.year < b.year) && !(a.qualifier === 'after' && b.year > a.year) && !(b.qualifier === 'after' && a.year > b.year); };
    if (far(gb, wb)) text = 'born more than ' + (gb.qualifier || wb.qualifier ? 20 : 10) + ' years apart';
    else if (far(gd, wd)) text = 'died more than ' + (gd.qualifier || wd.qualifier ? 20 : 10) + ' years apart';
    else if (who.gender && pr.Gender && who.gender !== String(pr.Gender).toLowerCase()) text = 'different gender';
  }
  return { agrees: agrees, unlikely: text, score: score, shared: shared, birth: m.BirthDate, death: m.DeathDate };
};

/* ---------- Decisions ----------
   One record for each GEDCOM person, holding WikiTree IDs and any sources the member typed (t), and a baptism place
   they typed or took out (b), never names or dates:
   m mark, a accepted ID, r rejected IDs, p IDs still to review, s date searched,
   v private results, l results that may be living, x more results than were loaded,
   c how many of those the member has checked on WikiTree, o 1 when nobody living could be this person,
   n 1 when searched without a note that was in the surname,
   i date the WikiTree ID in the GEDCOM was checked, g the ID when that check made the match,
   q how many of the GEDCOM's WikiTree IDs are private profiles, k how many may be living people,
   h where a family suggestion came from { ID: [role, relative's accepted ID] } */
RV.newRec = function (mark) { return { m: mark, a: '', r: [], p: [], s: '', v: 0, l: 0, x: 0, h: {} }; };
RV.status = function (rec) {
  if (!rec) return 'unsearched';
  if (rec.a) return 'matched';
  if (rec.p.length) return 'review';
  return !rec.s ? 'unsearched' : RV.hidden(rec) ? 'review' : 'none';
};
/* Results the search found but the app can't show: private, possibly living, or past the first 50. One of
   them could be this person, so they hold back "No match" until the member says they checked. Results that
   may be living don't count when the person was born or died too long ago to be one of them. */
RV.found = function (rec) { return (rec.v || 0) + (rec.x || 0) + (rec.o ? 0 : rec.l || 0); };
RV.hidden = function (rec) { return Math.max(0, RV.found(rec) - (rec.c || 0)); };
RV.longAgo = function (p) {
  var now = new Date().getFullYear(), by = GF.year(p.birthIso), dy = GF.year(p.deathIso);
  return by ? by <= now - 120 : !!dy && dy <= now - GF.LIVING_YEARS;
};
/* Keep what a search found. narrowed: a search the member typed, which can't rule out private or living
   results from before, but can bring the rest under the limit. */
RV.noteSearch = function (rec, out, longAgo, narrowed) {
  var was = [rec.v, rec.l, rec.x].join();
  rec.v = Math.max(out.priv, (narrowed ? rec.v : rec.q) || 0);
  rec.l = Math.max(out.living, (narrowed ? rec.l : rec.k) || 0);
  rec.x = out.more; rec.o = longAgo ? 1 : 0;
  if ([rec.v, rec.l, rec.x].join() !== was) rec.c = 0;
};

/* A profile only some members can see. The API's README says "Only public profiles can be viewed through the
   API unless you authenticate", and getProfile.md that Privacy is 50 or more for public ones. */
RV.isRestricted = function (pr) { return !!pr && pr.Privacy !== undefined && pr.Privacy !== null && pr.Privacy !== '' && Number(pr.Privacy) < 50; };
/* A copy of a record that is safe to save or export: IDs of private profiles are left out. A match, or an
   ID still to review, goes back to being a private result to check. A rejected one stays checked. */
RV.forSaving = function (rec, restricted) {
  var out = JSON.parse(JSON.stringify(rec)), ok = function (id) { return !restricted(id); };
  if (out.a && !ok(out.a)) { out.a = ''; out.v = (out.v || 0) + 1; }
  if (out.g && !ok(out.g)) { delete out.g; delete out.i; }
  out.p = rec.p.filter(ok); out.v = (out.v || 0) + rec.p.length - out.p.length;
  out.r = rec.r.filter(ok); out.v += rec.r.length - out.r.length; out.c = (out.c || 0) + rec.r.length - out.r.length;
  Object.keys(out.h || {}).forEach(function (id) { if (!ok(id) || !ok(out.h[id][1])) delete out.h[id]; });
  return out;
};
RV.isEmpty = function (r) { return !(r.a || r.r.length || r.p.length || r.s || r.i || (r.t && r.t.length) || r.b !== undefined); };

/* Does the profile a GEDCOM's WikiTree ID leads to look like the person? Names must be alike, and birth and
   death years within 5 where both have them. */
RV.idAgrees = function (p, pr) {
  var who = RV.who(p), sex = String(pr.Gender || '').toLowerCase();
  if (who.gender && sex && who.gender !== sex) return false;
  return RV.sameRelative({ living: false, given: who.FirstName, surnames: who.surnames, by: GF.year(p.birthIso), dy: GF.year(p.deathIso) }, pr);
};

/* ---------- Progress files ----------
   A file a member saves and loads again, here or in another browser. It holds the saved records and any
   death dates the member added, by GEDCOM ID. No names, except in sources the member typed. */
RV.PROGRESS = 'gedcom-desk-progress';
RV.progressFile = function (name, recs, deaths, version, today) {
  return JSON.stringify({ file: RV.PROGRESS, format: 1, version: version, site: GF.WT.dev ? 'dev' : 'www', gedcom: name, saved: today, people: recs, deaths: deaths }, null, 1);
};
/* Read one back. Anything that isn't in the expected form is left out, because the file can come from anyone. */
RV.readProgress = function (text) {
  var d; try { d = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch (e) { d = null; }
  if (!d || d.file !== RV.PROGRESS || !d.people || typeof d.people !== 'object') throw new Error('That isn\'t a GEDCOM Desk progress file.');
  if (d.format !== 1) throw new Error('That progress file was made by a newer version of GEDCOM Desk.');
  // The two sites can have different people behind the same WikiTree ID. Files from before 2.6.0 are from the real one.
  if ((d.site === 'dev') !== GF.WT.dev) throw new Error('That progress file was made with ' + (GF.WT.dev ? 'the real WikiTree, and this copy uses the development site.' : 'WikiTree\'s development site, so its matches can\'t be used here.'));
  var str = function (v, max) { return typeof v === 'string' ? v.slice(0, max) : ''; };
  var id = function (v) { return typeof v === 'string' && GF.WTID.test(v) ? v : ''; };
  var ids = function (v) { return (Array.isArray(v) ? v : []).map(id).filter(function (x, i, a) { return x && a.indexOf(x) === i; }); };
  var num = function (v) { return Math.max(0, Math.min(1e6, Math.floor(Number(v)) || 0)); };
  var day = function (v) { return typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) ? v : ''; };
  var out = { gedcom: str(d.gedcom, 300), people: {}, deaths: {} };
  Object.keys(d.people).forEach(function (k) {
    var x = d.people[k]; if (!x || typeof x !== 'object') return;
    var r = RV.newRec(str(x.m, 20));
    r.a = id(x.a); r.r = without(ids(x.r), r.a); r.p = ids(x.p).filter(function (i) { return i !== r.a && r.r.indexOf(i) < 0; });
    r.s = day(x.s); r.v = num(x.v); r.l = num(x.l); r.x = num(x.x); r.c = num(x.c);
    if (x.o) r.o = 1; if (x.n) r.n = 1; if (day(x.i)) r.i = x.i; if (num(x.q)) r.q = num(x.q); if (num(x.k)) r.k = num(x.k); if (r.a && x.g === r.a) r.g = r.a;
    var t = (Array.isArray(x.t) ? x.t : []).map(function (s) { return RV.cleanSource(str(s, 5000)); }).filter(Boolean).slice(0, 100); if (t.length) r.t = t;
    if (typeof x.b === 'string') r.b = x.b.replace(/\s+/g, ' ').slice(0, 200);
    Object.keys(x.h || {}).forEach(function (i) { var h = x.h[i]; if (id(i) && Array.isArray(h) && RV.ROLES.indexOf(h[0]) >= 0 && id(h[1])) r.h[i] = [h[0], h[1]]; });
    out.people[k] = r;
  });
  Object.keys(d.deaths && typeof d.deaths === 'object' ? d.deaths : {}).forEach(function (k) {
    var x = d.deaths[k]; if (x && /\d{4}/.test(str(x.date, 60))) out.deaths[k] = { m: str(x.m, 20), date: str(x.date, 60), place: str(x.place, 200), at: day(x.at) };
  });
  return out;
};
/* Two records for the same person. Decisions already here win. Where the file accepted someone rejected
   here, or accepted someone else, that ID goes to review, so neither decision is lost silently. */
RV.merge = function (mine, theirs) {
  if (!mine || RV.isEmpty(mine)) return JSON.parse(JSON.stringify(theirs));
  var r = JSON.parse(JSON.stringify(mine)), clash = theirs.a && theirs.a !== mine.a && (mine.a || mine.r.indexOf(theirs.a) >= 0) ? theirs.a : '';
  r.a = mine.a || (clash ? '' : theirs.a);
  if (!mine.a && r.a && theirs.g === r.a) r.g = r.a;
  var all = function (k) { return mine[k].concat(theirs[k]).filter(function (x, i, a) { return a.indexOf(x) === i; }); };
  r.r = all('r').filter(function (x) { return x !== r.a && x !== clash; });
  r.p = all('p').concat(clash || []).filter(function (x, i, a) { return x !== r.a && r.r.indexOf(x) < 0 && a.indexOf(x) === i; });
  if (!mine.s) ['s', 'v', 'l', 'x', 'c', 'o', 'n'].forEach(function (k) { if (theirs[k] !== undefined) r[k] = theirs[k]; });
  if (theirs.i && !r.i) { r.i = theirs.i; if (theirs.q) r.q = theirs.q; if (theirs.k) r.k = theirs.k; }
  r.h = Object.assign({}, theirs.h, mine.h);
  var t = (mine.t || []).concat(theirs.t || []).filter(function (x, i, a) { return a.indexOf(x) === i; }); if (t.length) r.t = t;
  if (r.b === undefined && theirs.b !== undefined) r.b = theirs.b;
  return r;
};
function without(list, id) { return list.filter(function (x) { return x !== id; }); }
RV.addCandidate = function (rec, id, from) {
  if (!id || rec.a === id || rec.r.indexOf(id) >= 0) return false;
  if (from) rec.h[id] = from;
  if (rec.p.indexOf(id) >= 0) return false;
  rec.p.push(id); return true;
};
RV.accept = function (rec, id) { if (rec.a && rec.a !== id) rec.p.push(rec.a); rec.a = id; rec.p = without(rec.p, id); rec.r = without(rec.r, id); };
RV.reject = function (rec, id) { rec.p = without(rec.p, id); if (rec.r.indexOf(id) < 0) rec.r.push(id); if (rec.a === id) rec.a = ''; };
RV.reopen = function (rec, id) { if (rec.a === id) rec.a = ''; rec.r = without(rec.r, id); if (rec.p.indexOf(id) < 0) rec.p.push(id); };

/* ---------- Adding someone ---------- */

/* Nobody is added until the possible matches for them and their close family are reviewed (WT-2857).
   status(key) gives a GEDCOM person's review status. canSearch(key) is false when the GEDCOM has no surname
   to search for, so a relative like that can't hold everyone else up.
   todo: relatives still to search or review. living and noName: relatives who can't be checked. */
RV.gate = function (fam, status, canSearch) {
  var out = { todo: [], checked: 0, living: 0, noName: 0 }, seen = {};
  RV.ROLES.forEach(function (role) {
    fam[role].forEach(function (r) {
      if (seen[r.key]) return; seen[r.key] = true;
      if (r.living) { out.living++; return; }
      var s = status(r.key);
      if (s === 'matched' || s === 'none') out.checked++;
      else if (s === 'unsearched' && !canSearch(r.key)) out.noName++;
      else out.todo.push({ key: r.key, name: r.name, role: role, status: s });
    });
  });
  out.ready = !out.todo.length;
  return out;
};
RV.isPre1700 = function (p) {
  return !!(p.srcCheck && p.srcCheck.pre1700) || p.pre1500 || (GF.year(p.birthIso) === GF.PRE1700 && /^before /.test(p.birthText));
};

/* The signed-in member, from the API's getUserInfo, which answers only for whoever is signed in. The names
   are from the example answer in WikiTree's ticket WT-2860 (Brian Casey, December 2026):
   [{ "user_id": 978, "user_name": "Casey-1", "is_email_confirmed": 1, "is_guest": 0, "is_family_member": 1,
      "signed_honor_code": 1, "is_pre1500_certified": 0, "is_pre1700_certified": 1 }]
   level: 'guest', 'family', or null. honor, pre1700, and pre1500: true, false, or null. Null means "not known",
   for anything missing or not 1 or 0, and for all of it when the answer is about a different account. */
RV.readMember = function (res, user) {
  var u = (Array.isArray(res) ? res[0] : res) || {}, mine = !!user && String(u.user_id) === String(user.id);
  var flag = function (k) { var v = mine ? String(u[k]) : ''; return v === '1' ? true : v === '0' ? false : null; };
  var guest = flag('is_guest');
  return { level: guest ? 'guest' : guest === false && flag('is_family_member') ? 'family' : null, honor: flag('signed_honor_code'), pre1700: flag('is_pre1700_certified'), pre1500: flag('is_pre1500_certified') };
};
/* Why this member can't add this person, or '' when they can. When something isn't known, the answer is no. */
RV.cantAdd = function (p, member, allowPre1700) {
  if (!GF.year(p.birthIso) && !GF.year(p.deathIso)) return 'The GEDCOM has no birth or death year for this person, so GEDCOM Desk can\'t tell whether they may be living or need certification. Add them on WikiTree yourself once you have a date.';
  var old = RV.isPre1700(p);
  if (old && !allowPre1700) return 'Pre-1700 people can\'t be added from GEDCOM Desk.';
  if (!member) return 'Sign in with WikiTree at the top of the page to add people.';
  if (!member.level) return 'WikiTree didn\'t tell GEDCOM Desk your member level, so adding is off.';
  if (member.level === 'guest') return 'Guest Members can review matches here, but can\'t add people.';
  var need = p.pre1500 ? ['pre1500', 'Pre-1500 Certification'] : old ? ['pre1700', 'Pre-1700 Certification'] : null;
  if (need && member[need[0]] === null) return 'This person needs ' + need[1] + ', and WikiTree didn\'t tell GEDCOM Desk whether you have it.';
  if (need && !member[need[0]]) return 'Only members with ' + need[1] + ' can add this person.';
  return '';
};

/* The matched relatives a person can be added to. who is what Special:EditFamily calls the new person:
   child, spouse, sibling, father, or mother. A parent with no gender in the GEDCOM is offered as both. */
RV.addTargets = function (p, fam, acceptedId) {
  var out = [], used = {}, parent = p.sex === 'M' ? ['father'] : p.sex === 'F' ? ['mother'] : ['father', 'mother'];
  var WHO = { father: ['child'], mother: ['child'], spouse: ['spouse'], child: parent, sibling: ['sibling'] };
  ['father', 'mother', 'spouse', 'child', 'sibling'].forEach(function (role) {
    fam[role].forEach(function (r) {
      var id = r.living ? '' : acceptedId(r.key); if (!id || used[id]) return;
      used[id] = true; WHO[role].forEach(function (w) { out.push({ who: w, id: id, key: r.key, name: r.name }); });
    });
  });
  return out;
};
/* What the list says about someone with no match whose family is reviewed: 'ready' only when the card can
   offer Add through a relative. 'start': nobody close is matched. 'dates': no year. 'cert': this member is
   known not to have the certification, or pre-1700 adding is off. */
RV.addState = function (p, member, allowPre1700, targets) {
  if (!GF.year(p.birthIso) && !GF.year(p.deathIso)) return 'dates';
  if (RV.isPre1700(p) && (!allowPre1700 || (member && member.level && member[p.pre1500 ? 'pre1500' : 'pre1700'] === false))) return 'cert';
  return targets.length ? 'ready' : 'start';
};
/* The closest matched person in the GEDCOM, and who to add first to get there. next(key) lists the keys of
   a person's close relatives, leaving out anyone who may be living. Returns null when nobody is connected. */
RV.nearest = function (key, next, acceptedId) {
  var from = {}, queue = [key], i, k; from[key] = '';
  for (i = 0; i < queue.length; i++) {
    k = queue[i];
    if (i && acceptedId(k)) {
      var steps = 0, x = k; while (x !== key) { steps++; x = from[x]; }
      return { key: k, id: acceptedId(k), first: from[k], steps: steps };
    }
    next(k).forEach(function (n) { if (!(n in from)) { from[n] = k; queue.push(n); } });
  }
  return null;
};
/* "before 3 Mar 1855" becomes { date: '3 Mar 1855', status: 'before' }, in the form's own words. An exact
   date gets no status, so the member says whether it is certain. A date that can't be read is left out. */
RV.formDate = function (text) {
  // Some programs write "~1915" for about 1915
  var m = /^(?:(about|before|after) )?((?:\d{1,2} )?(?:[A-Z][a-z]{2} )?\d{4})$/.exec(String(text || '').replace(/^~\s*/, 'about '));
  return m ? { date: m[2], status: { about: 'guess', before: 'before', after: 'after' }[m[1]] || '' } : { date: '', status: '' };
};
/* A source the member typed or pasted: one line, without a bullet or <ref> tags around it, because the draft
   lists it as "* source" under <references />. */
RV.cleanSource = function (text) {
  var t = String(text || '').replace(/\s+/g, ' ').trim().replace(/^\*+\s*/, '');
  var m = /^<ref(?:\s[^>]*)?>((?:(?!<\/?ref).)*)<\/ref>$/i.exec(t);
  return (m ? m[1] : t).trim();
};
/* The baptism a source tells of, such as "Entry for Mary Duggleby, baptized March 28, 1612, Beelsby,
   Lincolnshire. Citing...": { date: '28 Mar 1612', place: 'Beelsby, Lincolnshire' }, or null when no place can
   be read. It needs a word for baptism, then a date or "in" or "at", then a place that starts with a capital. */
RV.baptismIn = function (text) {
  var M = '(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\.?';
  var re = new RegExp('\\b(?:bapti[sz]ed|christened|baptism|christening)\\b[\\s:,]*(?:on\\s+)?(?:(?:' + M + '\\s+(\\d{1,2}),?\\s+(\\d{4})|(\\d{1,2})\\s+' + M + ',?\\s+(\\d{4})|(?:in\\s+)?(\\d{4}))\\s*(?:,|\\bin\\b|\\bat\\b)?|(?:in|at)\\b)\\s*(?:in\\s+|at\\s+)?(.+)$', 'i');
  var m = re.exec(String(text || '').replace(/\s+/g, ' ').replace(/\bSt\. /g, 'St\u0001 '));
  if (!m) return null;
  var place = m[8].split(/\.(?:\s|$)|[;(\[<"]|,?\s+citing\b/i)[0].replace(/\u0001/g, '.').replace(/[\s,.]+$/, '').trim();
  if (!/^[A-Z\u00c0-\u00de]/.test(place) || /\d|https?:/.test(place) || place.length > 100) return null;
  var mon = m[1] || m[5], day = m[2] || m[4], year = m[3] || m[6] || m[7] || '';
  mon = mon ? mon[0].toUpperCase() + mon.slice(1, 3).toLowerCase() : '';
  return { date: mon ? Number(day) + ' ' + mon + ' ' + year : year, place: place };
};
/* The baptism for the draft of someone with no birth place in the GEDCOM: what the member typed (rec.b), or
   else what the first source they added tells. An empty rec.b means they took the place out. */
RV.addedBaptism = function (p, rec) {
  if (p.birthPlace || !rec) return null;
  var from = (rec.t || []).map(RV.baptismIn).filter(Boolean)[0], place = rec.b !== undefined ? rec.b.trim() : from ? from.place : '';
  return place ? { place: place, date: from ? from.date : '' } : null;
};
/* GF.sourceCheck again, counting the member's own sources (added) with the GEDCOM's. A pasted link to a
   family tree often doesn't say "family tree", so its address is checked too. */
RV.TREE_LINK = /familysearch\.org\/([a-z]{2}\/)?tree\b|ancestry(institution|library(edition)?)?\.[a-z.]+\/family-?tree|findmypast\.[a-z.]+\/family-?tree/i;
RV.sourceCheck = function (ged, p, added) {
  if (!added || !added.length) return p.srcCheck || { pre1700: false, needsSource: false, treeOnly: false };
  var q = ged.people[p.key];
  return GF.sourceCheck({ birth: q.birth, death: q.death, sources: q.sources.concat(added.map(function (x) { return RV.TREE_LINK.test(x) ? x + ' (family tree)' : x; })) });
};

/* The {{Unsourced}} box, with the country or state when the GEDCOM gives one. The template's page says: "it's
   best to enter a country, state, province or other place name. The template can support one or two parameters".
   The birth place comes first, then the death place if it is somewhere else. The place is the last part, or the
   part before it when that is a whole country the state or nation says better (Pennsylvania, England). A place
   with one part could be a village, and short ones are abbreviations, so those are left out. */
RV.WIDE = /^(u\.? ?s\.?( ?a\.?)?|united states( of america)?|america|u\.? ?k\.?|united kingdom|great britain|british (colonial )?america|colonial america)$/i;
RV.unsourcedPlace = function (place) {
  var parts = String(place || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean), n = parts.length;
  if (n > 1 && RV.WIDE.test(parts[n - 1])) parts.pop();
  else if (n < 2) return '';
  var x = parts[parts.length - 1];
  return x.length > 3 && !/[\d|{}[\]<>=?]/.test(x) ? x : '';
};
RV.unsourced = function (p) {
  var a = RV.unsourcedPlace(p.birthPlace), b = RV.unsourcedPlace(p.deathPlace), out = ['Unsourced'];
  if (a) out.push(a);
  if (b && b.toLowerCase() !== a.toLowerCase()) out.push(b);
  return '{{' + out.join('|') + '}}';
};

/* The draft for WikiTree's add-person form: [field name, label, value], without the empty ones.
   The names are the form's own, from the saved copy of Special:EditFamily in WikiTree Sourcer's tests
   (thomas-78801_add_child_2025.html) and from Sourcer's wikitree_content.js. They label the draft on
   the card and fill in the address (RV.addUrl). What is posted is RV.gedcomx, made from this.
   Never add the form's "action" (its value there is "save") or "wpEditToken". Only the member saves. */
// added: sources the member typed for this person. bap: RV.addedBaptism, used only when there is no birth place
RV.draft = function (ged, p, target, added, bap) {
  added = added || []; var need = RV.sourceCheck(ged, p, added).needsSource;
  var s = p.sourcer, who = RV.who(p), given = String(s.name.given || '').split(' ').filter(Boolean);
  var wed = s.name.married.map(function (x) { return RV.surname(x).name; }).filter(Boolean);
  var b = RV.formDate(s.birth.date), d = RV.formDate(s.death.date), last = who.LastNameAtBirth;
  var clean = (s.name.given + ' ' + last).trim();
  var bio = p.bio.split('\n\n== Sources ==')[0].replace('== Biography ==\n', '').replace(/ in ~\s*(?=\d)/g, ' about ');
  if (p.name && bio.indexOf(p.name) === 0) bio = clean + bio.slice(p.name.length);
  if (s.birth.place) bap = null;
  if (bap) {
    var born = clean + ' was born on ' + b.date + '.';
    // The GEDCOM's birth date is the baptism's own date, so the birth was on or before it
    if (bap.date && bap.date === b.date && !b.status && bio.indexOf(born) === 0) {
      b.status = 'before'; bio = clean + ' was baptized on ' + b.date + ' in ' + bap.place + '.' + bio.slice(born.length);
    } else {
      var end = bio.indexOf('.', clean.length) + 1, he = p.sex === 'F' ? 'She was' : p.sex === 'M' ? 'He was' : 'They were';
      bio = bio.slice(0, end) + ' ' + he + ' baptized' + (bap.date ? (/^\d+ /.test(bap.date) ? ' on ' : ' in ') + bap.date : '') + ' in ' + bap.place + '.' + bio.slice(end);
    }
  }
  // With only a family tree behind a pre-1700 person, the GEDCOM's sources aren't listed, so the member adds a real one
  var src = (need ? [] : s.sources).concat(added).map(function (x) { return '* ' + x.replace(/\s*\n\s*/g, ' '); }).join('\n');
  // In the form's Advanced Option, mSources is one box for the whole text, not just the sources.
  // {{Unsourced}} goes straight above == Biography ==. Pre-1700 people get it whenever they
  // have no reliable source, so also when their only sources are family trees (the "source needed" flag).
  var text = (!(p.sourceCount + added.length) || need ? RV.unsourced(p) + '\n' : '') + '== Biography ==\n' + bio.trim() + '\n\n== Sources ==\n<references />' + (src ? '\n' + src : '');
  var out = [
    ['mFirstName', 'First name', given[0]], ['mMiddleName', 'Middle name', given.slice(1).join(' ')],
    ['mLastNameAtBirth', 'Last name at birth', last], ['mLastNameCurrent', 'Current last name', (p.sex === 'F' && wed[wed.length - 1]) || last],
    ['mGender', 'Sex', p.sex === 'M' ? 'Male' : p.sex === 'F' ? 'Female' : ''],
    ['mBirthDate', 'Birth date', b.date], ['mStatus_BirthDate', 'Birth date is', b.status], ['mBirthLocation', p.bapPlace || bap ? 'Birth place (this is the baptism place)' : 'Birth place', bap ? bap.place : s.birth.place],
    ['mDeathDate', 'Death date', d.date], ['mStatus_DeathDate', 'Death date is', d.status], ['mDeathLocation', 'Death place', s.death.place]
  ];
  if (target && target.who === 'spouse') {
    var F = Object.values(ged.fams).filter(function (f) { return (f.husb === p.key && f.wife === target.key) || (f.wife === p.key && f.husb === target.key); })[0];
    if (F) out.push(['mMarriageDate', 'Marriage date', RV.formDate(GF.sourcerDate(F.marr.date, 'MARR')).date], ['mMarriageLocation', 'Marriage place', F.marr.place]);
  }
  out.push(['mSources', 'Text', text], ['wpSummary', 'Explanation', 'Drafted in GEDCOM Desk from a GEDCOM file.']);
  return out.filter(function (f) { return f[2]; });
};

/* What Add posts to Special:EditFamily, in its "data" field: the draft as a GEDCOM X person in JSON.
   Brian Casey (WikiTree, email to the Tech Team, 2026-12-22): "Posting to Special:EditFamily with a "data"
   parameter that is JSON of a GEDCOMX person ... I have not tested this in some time, but last I knew it
   still worked." It was made for the WikiTree X extension.
   Everything here is in his sample, except the death, which the sample was cut off before; its type is from
   the GEDCOM X specification. Not sent, because no format for them is confirmed: biography, sources,
   marriage, and whether a date is uncertain, before, or after. The member copies those from the draft. */
RV.gedcomx = function (draft) {
  var v = {}, X = 'http://gedcomx.org/'; draft.forEach(function (f) { v[f[0]] = f[2]; });
  var given = [v.mFirstName, v.mMiddleName].filter(Boolean).join(' ');
  function name(last) {
    var parts = [];
    if (given) parts.push({ value: given, type: X + 'Given' });
    if (last) parts.push({ value: last, type: X + 'Surname' });
    return { nameForms: [{ fullText: [given, last].filter(Boolean).join(' '), parts: parts }] };
  }
  var person = { id: '1', principal: true, names: [name(v.mLastNameAtBirth)], facts: [] };
  if (v.mLastNameCurrent && v.mLastNameCurrent !== v.mLastNameAtBirth) person.names.push(name(v.mLastNameCurrent));
  if (v.mGender) person.gender = { type: X + v.mGender };
  [['Birth', v.mBirthDate, v.mBirthLocation], ['Death', v.mDeathDate, v.mDeathLocation]].forEach(function (e) {
    if (!e[1] && !e[2]) return;
    var fact = { type: X + e[0] };
    if (e[1]) fact.date = { original: e[1] };
    if (e[2]) fact.place = { original: e[2] };
    person.facts.push(fact);
  });
  return { description: '#1', persons: [person] };
};

/* The address of WikiTree's add-person form for a draft. relId is the relative's numeric Id, or '' for nobody.
   The WikiTree Browser Extension reads two things from the address (its usability_tweaks folder):
   - WBEaction=Add moves past the Create, Connect, or Remove page to "Enter basic data". It needs the
     member's "Replace Add/Remove/Replace links with Add, Remove, Connect links" option.
   - The form's field names fill in the form. It has no field for the marriage.
   Neither saves anything. Without the extension, WikiTree ignores both.
   "who" stays last, because WikiTree Sourcer reads everything after it as the relationship. */
RV.URL_FIELDS = ['mFirstName', 'mMiddleName', 'mLastNameAtBirth', 'mLastNameCurrent', 'mGender', 'mBirthDate', 'mStatus_BirthDate', 'mBirthLocation', 'mDeathDate', 'mStatus_DeathDate', 'mDeathLocation', 'mSources'];
RV.MAX_URL = 4000;
// plain: leave out everything the extension reads, to test what WikiTree does with the posted person alone
RV.addUrl = function (draft, relId, who, plain) {
  var url = relId ? GF.WT.www + '/index.php?title=Special:EditFamily&u=' + encodeURIComponent(relId) + '&appId=GEDCOMDesk' + (plain ? '' : '&WBEaction=Add') : GF.WT.www + '/wiki/Special:EditFamily?appId=GEDCOMDesk';
  if (!plain) draft.forEach(function (f) {
    var add = '&' + f[0] + '=' + encodeURIComponent(f[2]);
    // A very long text is left for copying, so the address stays short enough for WikiTree to accept
    if (RV.URL_FIELDS.indexOf(f[0]) >= 0 && url.length + add.length < RV.MAX_URL) url += add;
  });
  return url + (relId ? '&who=' + who : '');
};

/* Read a searchPerson answer. Private and possibly living people are counted, never kept. */
RV.readSearch = function (res) {
  var r = (res && res[0]) || {};
  if (!Array.isArray(r.matches)) {
    if (r.status && String(r.status) !== '0') { var no = new Error('WikiTree said: ' + String(r.status).slice(0, 200)); no.said = true; throw no; }
    if (r.total === undefined) throw new Error('WikiTree sent an answer GEDCOM Desk can\'t read');
  }
  var out = { found: [], priv: 0, living: 0, more: 0 }, all = r.matches || [];
  all.forEach(function (pr) {
    if (RV.isPrivate(pr)) out.priv++;
    else if (RV.mayBeLiving(pr)) out.living++;
    else out.found.push(pr);
  });
  out.more = Math.max(0, (Number(r.total) || 0) - all.length);
  return out;
};
if (typeof module !== 'undefined') module.exports = RV;
if (typeof window !== 'undefined') window.RV = RV;
