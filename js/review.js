/* GEDCOM Desk: match review rules. Nothing here touches the page or the network, so it can be tested
   with Node (see tests/). It uses core.js (GF) for names and dates, and wbe-match.js (WBE) for the
   Browser Extension's likely and unlikely rules. */
var RV = {};
if (typeof module !== 'undefined') { var GF = require('./core.js'), WBE = require('./wbe-match.js'); }

/* Fields asked for from the WikiTree API. All are listed in the API's getProfile.md. */
RV.FIELDS = 'Id,Name,FirstName,MiddleName,RealName,LastNameAtBirth,LastNameCurrent,Gender,BirthDate,DeathDate,BirthDateDecade,DeathDateDecade,BirthLocation,DeathLocation,IsLiving,DataStatus,Father,Mother';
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
  if (over.year !== undefined) { if (/^\d{4}$/.test(over.year)) { q.BirthDate = String(over.year); q.dateSpread = 5; } }
  else if (!put('BirthDate', who.BirthDate)) put('DeathDate', who.DeathDate);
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
   One record for each GEDCOM person, holding WikiTree IDs only, never names or dates:
   m mark, a accepted ID, r rejected IDs, p IDs still to review, s date searched,
   v private results, l results that may be living, x more results than were loaded,
   n 1 when searched without a note that was in the surname,
   h where a family suggestion came from { ID: [role, relative's accepted ID] } */
RV.newRec = function (mark) { return { m: mark, a: '', r: [], p: [], s: '', v: 0, l: 0, x: 0, h: {} }; };
RV.status = function (rec) {
  if (!rec) return 'unsearched';
  if (rec.a) return 'matched';
  if (rec.p.length) return 'review';
  return rec.s ? 'none' : 'unsearched';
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

/* Read a searchPerson answer. Private and possibly living people are counted, never kept. */
RV.readSearch = function (res) {
  var r = (res && res[0]) || {};
  if (!Array.isArray(r.matches)) {
    if (r.status && String(r.status) !== '0') throw new Error('WikiTree said: ' + String(r.status).slice(0, 200));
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
