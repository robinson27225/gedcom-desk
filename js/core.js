/* GEDCOM Desk: file parsing and matching */
var GF = {};
/* Which WikiTree this copy uses. The test folder in js/config.js uses the development site, whose API is at
   /api.php (WT-2860). Every other folder uses the real one. Help pages always open on the real one. */
GF.site = function (cfg, path) {
  var dev = !!(cfg.TEST_SITE && cfg.TEST_FOLDER) && String(path).split('/').indexOf(cfg.TEST_FOLDER) >= 0;
  return dev ? { dev: true, www: cfg.TEST_SITE, api: cfg.TEST_SITE + '/api.php' } : { dev: false, www: 'https://www.wikitree.com', api: 'https://api.wikitree.com/api.php' };
};
GF.WT = typeof window === 'undefined' ? GF.site({}, '') : GF.site(window.DESK_CONFIG || {}, window.location.pathname);
/* What to say after a request to WikiTree fails. The browser gives the same error for a missing password as for no connection. */
GF.reachHelp = function (real) {
  return GF.WT.dev ? 'This test copy uses WikiTree\'s development site, which has its own password. Open dev-www.wikitree.com in this browser, type that password if it asks, then try again here. If it still fails, that site may not accept requests from this page.' : real;
};
GF.parseCSV = function (text) {
  var rows = [], row = [], f = '', q = false, i, c;
  text = text.replace(/^﻿/, '');
  for (i = 0; i < text.length; i++) {
    c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f); rows.push(row); row = []; f = '';
    } else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  if (!rows.length) return [];
  var head = rows[0].map(function (h) { return h.trim(); });
  var out = [];
  for (i = 1; i < rows.length; i++) {
    var r = rows[i], o = {};
    for (var j = 0; j < head.length; j++) o[head[j]] = (r[j] || '').trim();
    if (o['WikiTree ID']) out.push(o);
  }
  return out;
};
GF.norm = function (s) {
  return (s || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
};
GF._skel = {};
GF.skel = function (s) {
  var key = s || ''; if (GF._skel[key] !== undefined) return GF._skel[key];
  return (GF._skel[key] = GF.skel0(key));
};
GF.skel0 = function (s) {
  s = GF.norm(s).replace(/ /g, '');
  if (!s) return '';
  s = s.replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/dt/g, 't').replace(/th/g, 't').replace(/tz/g, 'z').replace(/c/g, 'k').replace(/d/g, 't').replace(/v/g, 'f').replace(/w/g, 'f').replace(/h/g, '');
  var first = s[0];
  s = first + s.slice(1).replace(/[aeiouy]/g, '');
  return s.replace(/(.)\1+/g, '$1');
};
GF.year = function (s) { var m = (s || '').match(/(?:^|\D)(\d{3,4})(?!\d)/); return m ? parseInt(m[1], 10) : null; };
GF.MON = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
GF.MONN = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
GF.wtDate = function (g) {
  if (!g) return { date: '', status: '', text: '' };
  var s = g.toUpperCase().trim(), status = '';
  var m = s.match(/^BET\s+(.+?)\s+AND\s+(.+)$/);
  if (m) { var a = GF.wtDate(m[1]), b = GF.wtDate(m[2]); return { date: a.date, status: 'about', text: 'between ' + a.text + ' and ' + b.text }; }
  m = s.match(/^FROM\s+(.+?)\s+TO\s+(.+)$/);
  if (m) { var f = GF.wtDate(m[1]), t = GF.wtDate(m[2]); return { date: f.date, status: 'about', text: 'from ' + f.text + ' to ' + t.text }; }
  m = s.match(/^(ABT|ABOUT|CIRCA|CA|EST|CAL|BEF|AFT|FROM|TO)\.?\s+(.+)$/);
  if (m) { status = { ABT: 'about', ABOUT: 'about', CIRCA: 'about', CA: 'about', EST: 'about', CAL: 'about', BEF: 'before', AFT: 'after', FROM: 'after', TO: 'before' }[m[1]]; s = m[2]; }
  var p = s.split(/\s+/), d = '', mo = 0, y = '';
  if (p.length === 3) { d = p[0]; mo = GF.MON[p[1]] || 0; y = p[2]; }
  else if (p.length === 2) { mo = GF.MON[p[0]] || 0; y = p[1]; }
  else y = p[0];
  if (!/^\d{3,4}$/.test(y)) return { date: g, status: status, text: g };
  y = ('000' + y).slice(-4);
  var iso = y, txt = y;
  if (mo) { iso += '-' + ('0' + mo).slice(-2); txt = GF.MONN[mo] + ' ' + y; if (d) { iso += '-' + ('0' + d).slice(-2); txt = parseInt(d, 10) + ' ' + txt; } }
  return { date: iso, status: status, text: (status ? status + ' ' : '') + txt, day: !!(d && mo) };
};
/* "Hamburg,,,,," and "Hamburg, , Germany" become "Hamburg" and "Hamburg, Germany". */
GF.place = function (s) { return String(s || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean).join(', '); };
/* A surname typed in capitals ("BENTSCHNEIDER", "VON DER HEYDE") becomes "Bentschneider", "von der Heyde". */
GF.PARTICLES = { von: 1, van: 1, de: 1, der: 1, den: 1, zu: 1, zum: 1, zur: 1, ten: 1, ter: 1, la: 1, le: 1, du: 1, des: 1, di: 1, da: 1 };
GF.nameCase = function (s) {
  s = String(s || '');
  if (!/[A-ZÄÖÜ]{2}/.test(s) || s !== s.toUpperCase()) return s;
  return s.toLowerCase().split(' ').map(function (w, i, a) {
    if (a.length > 1 && i < a.length - 1 && GF.PARTICLES[w]) return w;
    return w.replace(/(^|[-'])(\S)/g, function (m, p, c) { return p + c.toUpperCase(); });
  }).join(' ');
};
/* A date as written in a GEDCOM. GEDCOM 7 can name the calendar (JULIAN 1 JAN 1700), and older files write it as
   @#DJULIAN@. Julian and Gregorian dates are read as they were written. Years in other calendars, and BCE
   years, would be mistaken for ordinary ones, so those dates are only shown: { date: '', odd: 'HEBREW 5610' }.
   GEDCOM 7 also puts a date that is only words in PHRASE. */
GF.gedDate = function (raw, phrase) {
  var s = String(raw || '').replace(/@#D(GREGORIAN|JULIAN)@\s*/gi, '').replace(/\b(GREGORIAN|JULIAN)\s+/g, '').trim();
  if (/@#D|\b(HEBREW|FRENCH_R)\b|\bBCE\b|\bB\.\s?C\.|(^|\s)_[A-Z0-9_]+/.test(s)) return { date: '', odd: s.replace(/@#D|@/g, '').trim() };
  return { date: s, odd: s ? '' : String(phrase || '').trim() };
};
/* WikiTree IDs named in a GEDCOM person. Read from:
   - WWW with a profile's address. WikiTree's own GEDCOM exports write this line.
   - EXID with the type https://www.wikitree.com/wiki/, WikiTree's registered type in GEDCOM 7.
   - _WEBTAG with a URL, REFN with a type that names WikiTree, and tags such as _WIKITREE and _WTID.
   They are only a claim in the file, so the app checks each one before using it. */
GF.WTID = /^[^\s<>"'\/:?#&%]+-\d+$/;
GF.wtidFrom = function (v) {
  v = String(v || '').trim();
  var m = /^https?:\/\/(?:www\.)?wikitree\.com\/wiki\/([^\s?#]+)/i.exec(v);
  if (m) { try { v = decodeURIComponent(m[1]); } catch (e) { return ''; } }
  v = v.replace(/ /g, '_');
  return GF.WTID.test(v) ? v : '';
};
GF.parseGED = function (text) {
  var lines = text.replace(/^﻿/, '').split(/\r\n|\r|\n/);
  var recs = {}, stack = [], head = null;
  lines.forEach(function (ln) {
    var m = ln.match(/^\s*(\d+)\s+(@[^@]+@\s+)?(\S+)(?:\s(.*))?$/);
    if (!m) return;
    var lv = +m[1], node = { tag: m[3], val: m[4] || '', kids: [] };
    if (m[2]) node.id = m[2].trim();
    if (node.tag === 'CONC' || node.tag === 'CONT') {
      var par = stack[lv - 1];
      if (par) par.val += (node.tag === 'CONT' ? '\n' : '') + node.val;
      return;
    }
    stack[lv] = node; stack.length = lv + 1;
    if (lv === 0) { if (node.id) recs[node.id] = node; else if (node.tag === 'HEAD') head = node; }
    else if (stack[lv - 1]) stack[lv - 1].kids.push(node);
  });
  function kid(n, t) { for (var i = 0; i < n.kids.length; i++) if (n.kids[i].tag === t) return n.kids[i]; return null; }
  function kids(n, t) { return n.kids.filter(function (k) { return k.tag === t; }); }
  function kv(n, t) { var k = n && kid(n, t); return k ? k.val.trim() : ''; }
  var gedc = head && kid(head, 'GEDC'), version = kv(gedc, 'VERS'), v7 = /^7\b/.test(version);
  // An @ in the text is doubled: at the start of a line in GEDCOM 7, anywhere in older files
  function unat(n) { if (n.val.indexOf('@@') >= 0) n.val = v7 ? n.val.replace(/^@@/gm, '@') : n.val.replace(/@@/g, '@'); n.kids.forEach(unat); }
  Object.keys(recs).forEach(function (id) { unat(recs[id]); });
  function srcs(n, out) {
    kids(n, 'SOUR').forEach(function (s) {
      var title = s.val, page = kv(s, 'PAGE');
      if (/^@/.test(s.val) && recs[s.val]) { var r = recs[s.val]; title = kv(r, 'TITL') || kv(r, 'ABBR') || ''; var au = kv(r, 'AUTH'); if (au) title = au + ', ' + title; }
      else if (/^@[^@\s]+@$/.test(s.val)) title = ''; // points to nothing in this file (@VOID@ in GEDCOM 7)
      title = (title || '').trim();
      if (!title && !page) return;
      var t = title + (page ? ', ' + page : '');
      if (out.indexOf(t) < 0) out.push(t);
    });
  }
  function ev(n, tags) {
    for (var i = 0; i < tags.length; i++) { var e = kid(n, tags[i]); if (e) { var dt = kid(e, 'DATE'), d = GF.gedDate(dt && dt.val, kv(dt, 'PHRASE')); return { kind: tags[i], date: d.date, odd: d.odd, place: GF.place(kv(e, 'PLAC')), node: e }; } }
    return { kind: '', date: '', odd: '', place: '', node: null };
  }
  var people = {}, fams = {};
  Object.keys(recs).forEach(function (id) {
    var r = recs[id];
    if (r.tag === 'FAM') fams[id] = { husb: kv(r, 'HUSB'), wife: kv(r, 'WIFE'), chil: kids(r, 'CHIL').map(function (c) { return c.val.trim(); }), marr: ev(r, ['MARR']) };
    if (r.tag !== 'INDI') return;
    var names = kids(r, 'NAME'), nm = names[0], given = '', sur = '', married = [];
    var typeOf = function (n) { return kv(n, 'TYPE').toLowerCase(); };
    // The name at birth, when the file lists a married name first
    if (nm && typeOf(nm) === 'married') nm = names.filter(function (n) { return /^(birth|maiden)$/.test(typeOf(n)); })[0] || nm;
    if (nm) {
      var mm = nm.val.match(/^([^\/]*)\/([^\/]*)\/?(.*)$/);
      given = kids(nm, 'GIVN').map(function (k) { return k.val.trim(); }).filter(Boolean).join(' ') || (mm ? mm[1] : nm.val).trim();
      // GEDCOM 7 can split a surname over several SURN and SPFX lines, so its whole surname is the part between slashes
      sur = GF.nameCase((v7 && mm && mm[2].trim()) || kv(nm, 'SURN') || (mm ? mm[2] : '').trim());
      names.filter(function (n) { return n !== nm; }).forEach(function (n2) {
        var t = kv(n2, 'TYPE').toLowerCase(), m2 = n2.val.match(/\/([^\/]*)\//);
        if (m2 && m2[1].trim() && (t === '' || /marr|aka|also/.test(t))) married.push(GF.nameCase(m2[1].trim()));
      });
      var mn = kv(nm, '_MARNM'); if (mn) married.push(GF.nameCase(mn.replace(/\//g, '').trim()));
    }
    kids(r, '_MARNM').forEach(function (k) { married.push(GF.nameCase(k.val.replace(/\//g, '').trim())); });
    var b = ev(r, ['BIRT', 'CHR', 'BAPM']), d = ev(r, ['DEAT', 'BURI', 'CREM']);
    // With no birth place, the baptism place stands in, and is always labelled as one (bap)
    var bp = ev(r, ['CHR', 'BAPM']);
    if (b.kind === 'BIRT' && !b.place && (bp.place || bp.date)) {
      if (!b.date && !b.odd) b = bp;
      else if (bp.place) { b.place = bp.place; b.bap = bp; }
    }
    var fs = kv(r, '_FSFTID') || kv(r, '_FID') || kv(r, 'FSID') || kv(r, '_FSID');
    kids(r, 'REFN').forEach(function (k) { if (/familysearch/i.test(kv(k, 'TYPE')) && !fs) fs = k.val.trim(); });
    kids(r, 'EXID').forEach(function (k) { if (!fs && /FamilySearch-PersonId|familysearch\.org/i.test(kv(k, 'TYPE'))) fs = k.val.trim(); });
    var wtids = [], addWt = function (v) { v = GF.wtidFrom(v); if (v && !wtids.some(function (x) { return x.toLowerCase() === v.toLowerCase(); })) wtids.push(v); };
    r.kids.forEach(function (k) {
      if (k.tag === 'WWW' && /wikitree\.com\/wiki\//i.test(k.val)) addWt(k.val);
      else if (k.tag === 'EXID' && /^https?:\/\/(www\.)?wikitree\.com\b/i.test(kv(k, 'TYPE'))) addWt(k.val);
      else if (k.tag === 'REFN' && /wikitree/i.test(kv(k, 'TYPE'))) addWt(k.val);
      else if (k.tag === '_WEBTAG' && /wikitree\.com\/wiki\//i.test(kv(k, 'URL'))) addWt(kv(k, 'URL'));
      else if (/^_(WT|WTID|WT_ID|WIKITREE\w*)$/i.test(k.tag)) addWt(k.val);
    });
    if (fs && !/^[A-Z0-9]{4}-[A-Z0-9]{3,4}$/i.test(fs)) fs = '';
    var sources = []; srcs(r, sources); r.kids.forEach(function (k) { if (k.kids.length && k.tag !== 'SOUR') srcs(k, sources); });
    var deathEvent = !!kid(r, 'DEAT') || !!kid(r, 'BURI');
    people[id] = {
      id: id, given: given.replace(/\s+/g, ' '), surname: sur, married: married.filter(Boolean),
      sex: kv(r, 'SEX'), birth: b, death: d, deathFlag: deathEvent,
      famc: kids(r, 'FAMC').map(function (k) { return k.val.trim(); }), fams: kids(r, 'FAMS').map(function (k) { return k.val.trim(); }),
      fsid: fs.toUpperCase(), sources: sources, wtids: wtids,
      // GEDCOM 7's "NO DEAT" says the person had not died when the file was made
      noDeath: kids(r, 'NO').some(function (k) { return k.val.trim() === 'DEAT'; })
    };
  });
  return { people: people, fams: fams, version: version };
};
GF.match = function (ged, cc7) {
  var idx = cc7.map(function (c) {
    var g = GF.norm(c['Given Name(s)']).split(' ').filter(Boolean);
    return { row: c, wtid: c['WikiTree ID'], given: g, sur: [GF.norm(c['Last name at birth']), GF.norm(c['Current last name'])].filter(Boolean), skel: [GF.skel(c['Last name at birth']), GF.skel(c['Current last name'])].filter(Boolean), by: GF.year(c['Birth date']), dy: GF.year(c['Death date']) };
  });
  // Index the CC7 by surname and surname skeleton, so each GEDCOM person is only compared
  // with CC7 profiles whose surname is the same or spelled alike (fast on big files).
  var bySur = {}, byId = {};
  idx.forEach(function (c) { byId[c.wtid.toLowerCase()] = c; });
  idx.forEach(function (c) { c.sur.concat(c.skel.map(function (k) { return '~' + k; })).forEach(function (k) { (bySur[k] = bySur[k] || []).push(c); }); });
  var out = {};
  Object.keys(ged.people).forEach(function (id) {
    var p = ged.people[id];
    var g = GF.norm(p.given).split(' ').filter(Boolean);
    var sur = [p.surname].concat(p.married).map(GF.norm).filter(Boolean);
    var sk = [p.surname].concat(p.married).map(GF.skel).filter(Boolean);
    var by = GF.year(p.birth.date), dy = GF.year(p.death.date);
    // One WikiTree ID in the GEDCOM that is in the CC7 settles it, unless the years are far apart
    var named = p.wtids.length === 1 ? byId[p.wtids[0].toLowerCase()] : null;
    if (named) {
      var far = (by && named.by && Math.abs(by - named.by) > 5) || (dy && named.dy && Math.abs(dy - named.dy) > 5);
      out[id] = { status: far ? 'possible' : 'match', wtid: named.wtid, score: 99, cc7: named.row,
        why: far ? 'The GEDCOM gives this WikiTree ID, but the dates on WikiTree are more than 5 years different. Check that it is the same person.' : 'The GEDCOM gives this WikiTree ID.',
        note: far ? 'The GEDCOM gives this WikiTree ID, but the dates on WikiTree are more than 5 years different. Check that it is the same person.' : '' };
      return;
    }
    var best = null, bestScore = 0, cands = [];
    sur.concat(sk.map(function (k) { return '~' + k; })).forEach(function (k) { (bySur[k] || []).forEach(function (c) { if (c._seen !== id) { c._seen = id; cands.push(c); } }); });
    cands.forEach(function (c) {
      if (!g.length || !c.given.length) return;
      var firstSame = g[0] === c.given[0];
      // Same given name, or the same name spelled another way (Katherina and Katharina, Ada and Adda)
      var anyGiven = g.some(function (x) { return c.given.some(function (y) { return x === y || (x.length > 2 && GF.skel(x) === GF.skel(y)) || GF.like(x, y) >= 0.7; }); });
      if (!anyGiven) return;
      var surSame = sur.some(function (x) { return c.sur.indexOf(x) >= 0; });
      var surLike = surSame || sk.some(function (x) { return c.skel.indexOf(x) >= 0; });
      if (!surLike) return;
      var score = 0;
      score += surSame ? 3 : 1;
      score += firstSame ? 3 : 1;
      if (by && c.by) { var dd = Math.abs(by - c.by); if (dd === 0) score += 4; else if (dd <= 2) score += 1; else return; }
      if (dy && c.dy) { var de = Math.abs(dy - c.dy); if (de === 0) score += 2; else if (de > 2) return; }
      if (score > bestScore) { bestScore = score; best = c; }
    });
    var status = 'missing';
    if (best) status = bestScore >= 9 ? 'match' : 'possible';
    out[id] = { status: status, wtid: best ? best.wtid : '', score: bestScore, cc7: best ? best.row : null,
      why: status === 'possible' ? 'The name or dates are a little different on WikiTree (' + GF.cc7Name(best.row) + '). Check that it is the same person.' : '',
      note: status === 'possible' ? 'The name or dates are a little different on WikiTree. Check that it is the same person.' : '' };
  });
  GF.matchByDates(ged, idx, out);
  GF.matchByFamily(ged, idx, out);
  // The GEDCOM names a profile that isn't in the CC7, so nobody should add this person without looking at it
  Object.keys(ged.people).forEach(function (id) {
    var ids = ged.people[id].wtids, r = out[id]; if (!ids.length || r.score === 99) return;
    if (r.status !== 'missing' && ids.some(function (x) { return x.toLowerCase() === r.wtid.toLowerCase(); })) return;
    if (r.status === 'missing') out[id] = { status: 'possible', wtid: ids[0], score: 0, cc7: null, byGedcom: true, why: 'The GEDCOM gives the WikiTree ID ' + ids.join(' and ') + ', which isn\'t in the CC7 file.', note: 'The GEDCOM gives this WikiTree ID, and it isn\'t in the CC7 file.' };
    else { r.status = 'possible'; r.why = 'The GEDCOM gives the WikiTree ID ' + ids.join(' and ') + ', but the CC7 has ' + GF.cc7Name(r.cc7) + ' (' + r.wtid + ') with a similar name and dates. Check both.'; r.note = 'This profile has a similar name and dates, but the GEDCOM gives a different WikiTree ID.'; }
  });
  return out;
};
/* Third pass, for people still unmatched who have a relative already matched: a CC7 profile
   at the right distance from that relative (one degree either way) whose name is close in both
   given name and surname, and whose dates don't clash, is a possible match. Only ever "possible". */
GF.matchByFamily = function (ged, idx, out) {
  var taken = {};
  Object.keys(out).forEach(function (id) { if (out[id].status !== 'missing') taken[out[id].wtid] = true; });
  function deg(row) { return /^\d+$/.test(String((row || {})['Degree'] || '').trim()) ? parseInt(row['Degree'], 10) : null; }
  var byDeg = {};
  idx.forEach(function (c) { var d = deg(c.row); if (d != null) (byDeg[d] = byDeg[d] || []).push(c); });
  var cands = [];
  Object.keys(ged.people).forEach(function (id) {
    if (out[id].status !== 'missing') return;
    var p = ged.people[id];
    var anchors = GF.relatives(ged, id).filter(function (r) { return out[r.id] && out[r.id].status === 'match' && deg(out[r.id].cc7) != null; })
      .map(function (r) { return { role: r.role, wtid: out[r.id].wtid, deg: deg(out[r.id].cc7) }; });
    if (!anchors.length) return;
    var g = GF.norm(p.given).split(' ').filter(Boolean);
    var by = GF.year(p.birth.date), dy = GF.year(p.death.date);
    var near = [];
    anchors.forEach(function (x) { for (var k = x.deg - 1; k <= x.deg + 1; k++) (byDeg[k] || []).forEach(function (c) { if (c._fam !== id) { c._fam = id; near.push(c); } }); });
    near.forEach(function (c) {
      if (taken[c.wtid] || !g.length || !c.given.length) return;
      var cdeg = deg(c.row); if (cdeg == null) return;
      var a = null;
      anchors.forEach(function (x) { if (!a && Math.abs(x.deg - cdeg) <= 1) a = x; });
      if (!a) return;
      if (by && c.by && Math.abs(by - c.by) > 10) return;
      if (dy && c.dy && Math.abs(dy - c.dy) > 10) return;
      var gl = 0;
      g.forEach(function (x) { c.given.forEach(function (y) { gl = Math.max(gl, GF.like(x, y)); }); });
      var sl = Math.max(GF.like(p.surname, c.row['Last name at birth']), GF.like(p.surname, c.row['Current last name']));
      p.married.forEach(function (m) { sl = Math.max(sl, GF.like(m, c.row['Current last name'])); });
      var close = (by && c.by && Math.abs(by - c.by) <= 5) || (dy && c.dy && Math.abs(dy - c.dy) <= 5);
      // Close on both names, or close on one when the other is spelled very differently but the dates agree
      // (Henry and Heinrich Budd(e), Boushon and Aubuchon)
      if (!(gl >= 0.6 && sl >= 0.45) && !(close && gl + sl >= 1.2 && gl >= 0.25 && sl >= 0.25)) return;
      var dateNote = by && c.by && by === c.by ? 'the birth year matches' : dy && c.dy && dy === c.dy ? 'the death year matches' : 'the dates are close';
      if (!(by && c.by) && !(dy && c.dy)) { if (gl < 0.8 || sl < 0.7) return; dateNote = 'no dates to compare'; }
      cands.push({ id: id, c: c, score: gl * 4 + sl * 4 + (by && c.by ? 2 - Math.min(2, Math.abs(by - c.by) / 2) : 0), a: a, dateNote: dateNote });
    });
  });
  cands.sort(function (x, y) { return y.score - x.score; });
  var used = {};
  cands.forEach(function (k) {
    if (used[k.c.wtid] || out[k.id].status !== 'missing') return;
    used[k.c.wtid] = true;
    var row = k.c.row, nm = (row['Given Name(s)'] + ' ' + (row['Last name at birth'] !== row['Current last name'] && row['Current last name'] ? '(' + row['Last name at birth'] + ') ' + row['Current last name'] : row['Last name at birth'])).trim();
    out[k.id] = { status: 'possible', wtid: k.c.wtid, score: Math.round(k.score), cc7: row, byFamily: true,
      why: 'WikiTree has ' + nm + ' at the right distance to be the ' + GF.INV[k.a.role] + ' of ' + k.a.wtid + ', and ' + k.dateNote + '. Check that it is the same person.',
      note: 'A profile on WikiTree is at the right distance to be this person, and ' + k.dateNote + '. Check that it is the same person.' };
  });
};
/* Letter-pair likeness of two words, 0 to 1 (Moses and Moise 0.5, Grenia and Grenier 0.73). */
GF.INV = { father: 'child', mother: 'child', child: 'parent', spouse: 'spouse', sibling: 'sibling' };
GF.cc7Name = function (row) { return (row['Given Name(s)'] + ' ' + (row['Last name at birth'] !== row['Current last name'] && row['Current last name'] ? '(' + row['Last name at birth'] + ') ' + row['Current last name'] : row['Last name at birth'])).trim(); };
GF._like = {};
GF.like = function (a, b) {
  var key = a + '|' + b; if (GF._like[key] !== undefined) return GF._like[key];
  return (GF._like[key] = GF.like0(a, b));
};
GF.like0 = function (a, b) {
  a = GF.norm(a).replace(/ /g, ''); b = GF.norm(b).replace(/ /g, '');
  if (!a || !b) return 0;
  if (a === b) return 1;
  var pa = [], pb = [], i, n = 0;
  for (i = 0; i < a.length - 1; i++) pa.push(a.substr(i, 2));
  for (i = 0; i < b.length - 1; i++) pb.push(b.substr(i, 2));
  if (!pa.length || !pb.length) return 0;
  pa.forEach(function (x) { var j = pb.indexOf(x); if (j >= 0) { n++; pb.splice(j, 1); } });
  return 2 * n / (pa.length + pb.length + n);
};
GF.fullIso = function (s) { var m = (s || '').match(/^(\d{4}-\d\d-\d\d)$/); return m && !/-00/.test(m[1]) ? m[1] : ''; };
/* Second pass, for people the names didn't match: a CC7 profile whose dates agree and that
   sits in the right place next to a relative already matched (spouse of Hoover-3969, and so on)
   is a possible match even when the name is spelled differently. Only ever "possible". */
GF.matchByDates = function (ged, idx, out) {
  var taken = {}, byYear = {};
  // Only CC7 profiles with a birth or death year within 2 years can reach the score needed
  idx.forEach(function (c) { [c.by, c.dy].forEach(function (y) { if (y) (byYear[y] = byYear[y] || []).push(c); }); });
  Object.keys(out).forEach(function (id) { if (out[id].status === 'match') taken[out[id].wtid] = true; });
  var cands = [];
  Object.keys(ged.people).forEach(function (id) {
    if (out[id].status !== 'missing') return;
    var p = ged.people[id];
    var bIso = GF.fullIso(GF.wtDate(p.birth.date).status ? '' : GF.wtDate(p.birth.date).date);
    var dIso = GF.fullIso(GF.wtDate(p.death.date).status ? '' : GF.wtDate(p.death.date).date);
    var by = GF.year(p.birth.date), dy = GF.year(p.death.date);
    if (!by && !dy) return;
    var anchors = GF.relatives(ged, id).filter(function (r) { return out[r.id] && out[r.id].status === 'match'; }).map(function (r) {
      var row = out[r.id].cc7 || {}, q = ged.people[r.id];
      return { role: r.role, wtid: out[r.id].wtid, deg: /^\d+$/.test(String(row['Degree'] || '')) ? parseInt(row['Degree'], 10) : null, surname: q.surname };
    });
    var near = [];
    [by, dy].forEach(function (y) { if (!y) return; for (var k = y - 2; k <= y + 2; k++) (byYear[k] || []).forEach(function (c) { if (c._near !== id) { c._near = id; near.push(c); } }); });
    near.forEach(function (c) {
      if (taken[c.wtid]) return;
      var row = c.row, why = [], dp = 0;
      var cb = GF.fullIso(row['Birth date']), cd = GF.fullIso(row['Death date']);
      if (bIso && cb && bIso === cb) { dp += 5; why.push('the birth date matches'); }
      else if (by && c.by) { var db = Math.abs(by - c.by); if (db === 0) dp += 2; else if (db <= 2) dp += 1; else if (db > 10) return; }
      if (dIso && cd && dIso === cd) { dp += 5; why.push('the death date matches'); }
      else if (dy && c.dy) { var de = Math.abs(dy - c.dy); if (de === 0) dp += 2; else if (de <= 2) dp += 1; else if (de > 10) return; }
      if (dp < 4) return;
      var gl = Math.max.apply(null, [0].concat(GF.norm(p.given).split(' ').filter(Boolean).map(function (g) { return Math.max.apply(null, [0].concat(c.given.map(function (x) { return GF.like(g, x); }))); })));
      var sl = Math.max(GF.like(p.surname, row['Last name at birth']), GF.like(p.surname, row['Current last name']));
      var rel = 0, relNote = '';
      anchors.forEach(function (a) {
        var cdeg = /^\d+$/.test(String(row['Degree'] || '')) ? parseInt(row['Degree'], 10) : null;
        var ok = a.deg == null || cdeg == null || Math.abs(a.deg - cdeg) <= 1;
        var pts = ok ? 2 : 0;
        if (a.role === 'spouse' && a.surname && GF.skel(a.surname) && GF.skel(a.surname) === GF.skel(row['Current last name']) && GF.skel(a.surname) !== GF.skel(row['Last name at birth'])) { pts += 3; }
        if (pts > rel) { rel = pts; relNote = GF.INV[a.role] + ' of ' + a.wtid; }
      });
      var nameOk = gl >= 0.5 || sl >= 0.5;
      if (!(dp >= 5 && (nameOk || rel >= 2)) && !(dp >= 4 && rel >= 2 && nameOk)) return;
      var score = dp + rel + gl * 3 + sl * 3;
      if (relNote) why.push('it fits as ' + relNote);
      cands.push({ id: id, c: c, score: score, why: why });
    });
  });
  cands.sort(function (a, b) { return b.score - a.score; });
  var used = {};
  cands.forEach(function (k) {
    if (used[k.c.wtid] || out[k.id].status !== 'missing') return;
    used[k.c.wtid] = true;
    var row = k.c.row, nm = (row['Given Name(s)'] + ' ' + (row['Last name at birth'] !== row['Current last name'] && row['Current last name'] ? '(' + row['Last name at birth'] + ') ' + row['Current last name'] : row['Last name at birth'])).trim();
    var why = k.why.slice(), last = why.pop();
    out[k.id] = { status: 'possible', wtid: k.c.wtid, score: Math.round(k.score), cc7: row, byDates: true,
      why: 'The name is spelled differently on WikiTree (' + nm + '), but ' + (why.length ? why.join(', ') + ', and ' : '') + last + '.',
      note: 'The name is spelled differently on WikiTree, but the dates or the family fit. Check that it is the same person.' };
  });
};
GF.relatives = function (ged, id) {
  var p = ged.people[id], rel = [];
  p.famc.forEach(function (f) { var F = ged.fams[f]; if (!F) return; if (F.husb) rel.push({ id: F.husb, role: 'father' }); if (F.wife) rel.push({ id: F.wife, role: 'mother' }); F.chil.forEach(function (c) { if (c !== id) rel.push({ id: c, role: 'sibling' }); }); });
  p.fams.forEach(function (f) { var F = ged.fams[f]; if (!F) return; var sp = F.husb === id ? F.wife : F.husb; if (sp) rel.push({ id: sp, role: 'spouse' }); F.chil.forEach(function (c) { rel.push({ id: c, role: 'child' }); }); });
  return rel.filter(function (r) { return ged.people[r.id]; });
};
/* Degrees: the fewest parent, child, sibling, or spouse steps from the seeds.
   seeds maps GEDCOM ID to a starting degree (0 for the chosen profile, or each
   matched person's CC7 degree). Returns a map of GEDCOM ID to degree. */
GF.degrees = function (ged, seeds) {
  var dist = {}, buckets = [];
  Object.keys(seeds).forEach(function (id) {
    var d = seeds[id]; if (!ged.people[id] || d == null) return;
    if (dist[id] == null || d < dist[id]) { dist[id] = d; (buckets[d] = buckets[d] || []).push(id); }
  });
  for (var d = 0; d < buckets.length; d++) {
    var b = buckets[d]; if (!b) continue;
    for (var i = 0; i < b.length; i++) {
      var id = b[i]; if (dist[id] !== d) continue;
      GF.relatives(ged, id).forEach(function (r) {
        if (dist[r.id] == null || dist[r.id] > d + 1) { dist[r.id] = d + 1; (buckets[d + 1] = buckets[d + 1] || []).push(r.id); }
      });
    }
  }
  return dist;
};
GF.isoText = function (iso) {
  var m = (iso || '').match(/^(\d{4})(?:-(\d\d))?(?:-(\d\d))?$/); if (!m) return iso || '';
  var mo = m[2] ? parseInt(m[2], 10) : 0, d = m[3] ? parseInt(m[3], 10) : 0;
  return (d && mo ? d + ' ' : '') + (mo ? GF.MONN[mo] + ' ' : '') + m[1];
};
/* A GEDCOM date in WikiTree Sourcer's form: "12 Feb 1919", "about 1850", "before 1900".
   A baptism date stands in for birth, and a burial or cremation date for death, so those become "before". */
GF.sourcerDate = function (g, kind) {
  if (!g) return '';
  var w = GF.wtDate(g);
  if (!/^\d{4}/.test(w.date)) return g;
  var q = w.status || (/^(CHR|BAPM|BURI|CREM)$/.test(kind || '') ? 'before' : '');
  return (q ? q + ' ' : '') + GF.isoText(w.date);
};
/* What the GEDCOM Desk page gives WikiTree Sourcer for one person (see the wtagedcom site in Sourcer). */
GF.sourcerData = function (ged, id) {
  var p = ged.people[id];
  var nowY = new Date().getFullYear();
  function liv(q) { return q && GF.mayBeLiving(ged, q.id, nowY); }
  // A relative who may be living is named only as "Living" plus surname, with no dates or places
  function nm(q) { return q ? { given: liv(q) ? 'Living' : q.given, surname: q.surname } : null; }
  var data = {
    schema: 'gedcom-desk-person/1', gedcomId: id,
    name: { given: p.given, surname: p.surname, married: p.married.slice(), current: p.sex === 'F' && p.married.length ? p.married[p.married.length - 1] : p.surname },
    gender: p.sex === 'M' ? 'male' : p.sex === 'F' ? 'female' : '',
    birth: { date: GF.sourcerDate(p.birth.date, p.birth.kind), place: p.birth.place },
    death: { date: GF.sourcerDate(p.death.date, p.death.kind), place: p.death.place },
    spouses: [], familySearchId: p.fsid, sources: p.sources.slice()
  };
  var F = p.famc.map(function (f) { return ged.fams[f]; }).filter(Boolean)[0];
  if (F) {
    if (ged.people[F.husb]) data.father = nm(ged.people[F.husb]);
    if (ged.people[F.wife]) data.mother = nm(ged.people[F.wife]);
  }
  p.fams.forEach(function (f) {
    var G = ged.fams[f]; if (!G) return;
    var sp = ged.people[G.husb === id ? G.wife : G.husb]; if (!sp) return;
    var s = nm(sp), lv = liv(sp); s.marriageDate = lv ? '' : GF.sourcerDate(G.marr.date, 'MARR'); s.marriagePlace = lv ? '' : G.marr.place;
    data.spouses.push(s);
  });
  return data;
};
GF.fullName = function (p) { return (p.given + ' ' + p.surname).trim() || '(no name)'; };
/* May be living: no death or burial recorded, and born in the last 100 years. With no birth year,
   a close relative (parent, spouse, sibling, or child) born in the last 100 years counts instead. */
GF.LIVING_YEARS = 100;
/* Pre-1700 profiles need reliable sources on WikiTree (Help:Reliable_Sources). Family trees,
   and collections built from them, never count. These names are from that help page. */
GF.TREE_SOURCES = /ancestry (family|member|public) trees?|member trees?|family ?search (family )?tree|familysearch tree|ancestral file|pedigree resource file|international genealogical index|\bigi\b|millennium file|family data collection|edmund west|community trees|north america, family histories|one world tree|rootsweb|yates publishing|\bgeni\b|geni\.com|myheritage|geneanet|gedbas|genealogie ?online|genealogics|\bgrandma\b|nos origines|roglo|stirnet|the ?peerage|wikidata|wikipedia|wikitree|world ?connect|\bgedcom\b|family tree/i;
GF.PRE1700 = 1700;
GF.sourceCheck = function (p) {
  var by = GF.year(p.birth.date), dy = GF.year(p.death.date);
  var pre = (by && by < GF.PRE1700) || (!by && dy && dy < GF.PRE1700);
  if (!pre) return { pre1700: false, needsSource: false, treeOnly: false };
  var reliable = p.sources.filter(function (s) { return !GF.TREE_SOURCES.test(s); });
  return { pre1700: true, needsSource: !reliable.length, treeOnly: p.sources.length > 0 && !reliable.length };
};
/* Adding or editing anyone born before 1500 needs Pre-1500 Certification, whatever the sources
   (Help:Pre-1500_Profiles). With no birth year, a death before 1500 counts. "Before 1500" counts too. */
GF.PRE1500 = 1500;
GF.isPre1500 = function (p) {
  var b = GF.wtDate(p.birth.date), d = GF.wtDate(p.death.date), w = GF.year(b.date) ? b : d, y = GF.year(w.date);
  return !!y && (y < GF.PRE1500 || (y === GF.PRE1500 && w.status === 'before'));
};
GF.mayBeLiving = function (ged, id, nowY) {
  var p = ged.people[id];
  if (p.deathFlag || p.death.date) return false;
  if (p.noDeath && !(GF.year(p.birth.date) && GF.year(p.birth.date) <= nowY - 120)) return true;
  // Many programs export living people as "Living" or "Private" with no dates
  if (/^(living|private|privat|lebend)$/i.test(String(p.given).trim()) || /^(living|private)$/i.test(String(p.surname).trim())) return true;
  var cut = nowY - GF.LIVING_YEARS, by = GF.year(p.birth.date);
  if (by) return by > cut;
  return GF.relatives(ged, id).some(function (r) { var y = GF.year(ged.people[r.id].birth.date); return y && y > cut; });
};
GF.build = function (ged, cc7) {
  var m = GF.match(ged, cc7), list = [], nowY = new Date().getFullYear();
  var ADD = { father: 'child', mother: 'child', spouse: 'spouse', child: 'parent', sibling: 'sibling' };
  Object.keys(ged.people).forEach(function (id) {
    var p = ged.people[id], r = m[id], rels = GF.relatives(ged, id);
    var anchors = rels.filter(function (x) { return m[x.id] && m[x.id].status === 'match'; }).map(function (x) {
      var q = ged.people[x.id];
      return { role: x.role, wtid: m[x.id].wtid, name: GF.mayBeLiving(ged, x.id, nowY) ? 'Living ' + q.surname : GF.fullName(q), addAs: ADD[x.role], url: GF.WT.www + '/wiki/' + encodeURIComponent(m[x.id].wtid) };
    });
    var order = { father: 0, mother: 1, spouse: 2, child: 3, sibling: 4 };
    anchors.sort(function (a, b) { return order[a.role] - order[b.role]; });
    var bd = GF.wtDate(p.birth.date), dd = GF.wtDate(p.death.date), by = GF.year(p.birth.date);
    var gp = p.given.split(' '), first = gp[0] || '', middle = gp.slice(1).join(' ');
    var cur = p.sex === 'F' && p.married.length ? p.married[p.married.length - 1] : p.surname;
    var living = GF.mayBeLiving(ged, id, nowY) || (r.status !== 'missing' && r.cc7 && !r.cc7['Death date'] && GF.year(r.cc7['Birth date']) > nowY - GF.LIVING_YEARS);
    var gender = p.sex === 'M' ? 'Male' : p.sex === 'F' ? 'Female' : '';
    var fields = [
      ['First Name', first], ['Middle Name', middle], ['Last Name at Birth', p.surname], ['Current Last Name', cur],
      ['Gender', gender], ['Birth Date', bd.date + (bd.status ? ' (' + bd.status + ')' : '')], [p.birth.bap ? 'Birth Location (baptism place)' : 'Birth Location', p.birth.place],
      ['Death Date', dd.date + (dd.status ? ' (' + dd.status + ')' : '')], ['Death Location', p.death.place]
    ].map(function (f) { return { label: f[0], value: f[1] || '' }; });
    var he = p.sex === 'F' ? 'She' : p.sex === 'M' ? 'He' : 'They';
    var bio = '== Biography ==\n' + GF.fullName(p) + (p.birth.date || p.birth.place ? ' was ' + (p.birth.kind === 'BIRT' || !p.birth.kind ? 'born' : 'baptized') + (p.birth.date ? ' ' + (bd.status ? '' : bd.day ? 'on ' : 'in ') + bd.text : '') + (p.birth.place && !p.birth.bap ? ' in ' + p.birth.place : '') : '') + '.';
    if (p.birth.bap) { var cd = GF.wtDate(p.birth.bap.date); bio += ' ' + he + (he === 'They' ? ' were' : ' was') + ' baptized' + (p.birth.bap.date ? ' ' + (cd.status ? '' : cd.day ? 'on ' : 'in ') + cd.text : '') + ' in ' + p.birth.place + '.'; }
    if (p.death.date || p.death.place) bio += ' ' + he + ' ' + (p.death.kind === 'DEAT' ? 'died' : p.death.kind === 'CREM' ? 'was cremated' : 'was buried') + (p.death.date ? ' ' + (dd.status ? '' : dd.day ? 'on ' : 'in ') + dd.text : '') + (p.death.place ? ' in ' + p.death.place : '') + '.';
    bio += '\n\n== Sources ==\n<references />\n';
    if (p.sources.length) bio += p.sources.map(function (s) { return '* ' + s; }).join('\n');
    else bio += '* Source needed: the GEDCOM lists no source for this person.';
    var copy = fields.filter(function (f) { return f.value; }).map(function (f) { return f.label + ': ' + f.value; }).join('\n');
    list.push({
      key: id, name: GF.fullName(p), sur: GF.norm(p.surname), giv: GF.norm(p.given), birthIso: bd.date, deathIso: dd.date, sex: p.sex, birthText: bd.text || p.birth.odd || '', birthPlace: p.birth.place, bapPlace: !!p.birth.bap, deathText: dd.text || p.death.odd || '', deathPlace: p.death.place,
      by: by || 9999, status: r.status, why: r.why || '', note: r.note || '', byGedcom: !!r.byGedcom, wtids: p.wtids, wtid: r.wtid, wtUrl: r.wtid ? GF.WT.www + '/wiki/' + encodeURIComponent(r.wtid) : '',
      anchors: anchors, firstAnchor: anchors[0] || null, living: living, fsid: p.fsid,
      fsUrl: p.fsid ? 'https://www.familysearch.org/tree/person/details/' + p.fsid : '',
      fields: fields, bio: bio, copy: copy, sourceCount: p.sources.length, sourcer: GF.sourcerData(ged, id),
      srcCheck: GF.sourceCheck(p), pre1500: GF.isPre1500(p),
      cc7Degree: r.status === 'match' && r.cc7 && /^\d+$/.test(String(r.cc7['Degree'] || '').trim()) ? parseInt(r.cc7['Degree'], 10) : null
    });
  });
  var rank = { missing: 0, possible: 1, match: 2 };
  list.sort(function (a, b) { return rank[a.status] - rank[b.status] || (b.anchors.length ? 1 : 0) - (a.anchors.length ? 1 : 0) || a.by - b.by || (a.name < b.name ? -1 : 1); });
  return list;
};
/* The text of a GEDCOM file, from its bytes. A GEDZIP file (.gdz) is a zip with the data in "gedcom.ged".
   The browser unpacks it, so no library is needed. Pictures in the zip are not read. Returns a promise. */
GF.isZip = function (bytes) { return bytes.length > 3 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4; };
GF.unzipGED = function (buffer) {
  var d = new DataView(buffer), n = d.byteLength, at = -1, i, text = new TextDecoder();
  // The list of files is at the end of a zip, after a marker
  for (i = n - 22; i >= 0 && i > n - 65558; i--) if (d.getUint32(i, true) === 0x06054b50) { at = i; break; }
  if (at < 0) return Promise.reject(new Error('the zip file is damaged or incomplete'));
  var count = d.getUint16(at + 10, true), pos = d.getUint32(at + 16, true);
  try {
    for (i = 0; i < count; i++) {
      if (d.getUint32(pos, true) !== 0x02014b50) break;
      var nameLen = d.getUint16(pos + 28, true), name = text.decode(new Uint8Array(buffer, pos + 46, nameLen));
      if (name === 'gedcom.ged') {
        if (d.getUint16(pos + 8, true) & 1) return Promise.reject(new Error('it is locked with a password'));
        var how = d.getUint16(pos + 10, true), size = d.getUint32(pos + 20, true), loc = d.getUint32(pos + 42, true);
        var data = new Uint8Array(buffer, loc + 30 + d.getUint16(loc + 26, true) + d.getUint16(loc + 28, true), size);
        if (how === 0) return Promise.resolve(text.decode(data));
        if (how !== 8) return Promise.reject(new Error('it is packed in a way browsers can\'t open'));
        if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('this browser is too old to open zipped files. Unzip it and choose gedcom.ged'));
        return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      }
      pos += 46 + nameLen + d.getUint16(pos + 30, true) + d.getUint16(pos + 32, true);
    }
  } catch (e) { return Promise.reject(new Error('the zip file is damaged or incomplete')); }
  return Promise.reject(new Error('there is no gedcom.ged inside it'));
};
/* ---------- What a work list may share ----------
   A CC7 file made while signed in can name private profiles, so nothing from it goes to the shared sheet until
   the API, asked without a sign-in, says the profile is public. getProfile.md: "Privacy_IsAtLeastPublic: True if
   Privacy >= 50". The notes for the sheet ("note", next to "why") never hold a WikiTree name or ID. */
GF.readPublic = function (res, ids) {
  var r = res && res[0];
  if (!r || !r.people || r.status) throw new Error(r && r.status ? 'WikiTree said: ' + String(r.status).slice(0, 200) : 'WikiTree sent an answer GEDCOM Desk can\'t read');
  var keys = r.resultByKey || r.resultsByKey || {}, byId = {}, out = {};
  Object.keys(r.people).forEach(function (k) { byId[r.people[k].Id] = r.people[k]; });
  ids.forEach(function (id) {
    var pr = keys[id] && byId[keys[id].Id];
    out[id.toLowerCase()] = !!pr && Number(pr.Privacy) >= 50;
  });
  return out;
};
/* What one person's row may say, given what is known: pub maps an ID in lowercase to true or false.
   check: IDs to look up before the row can be made. leaveOut: the only match isn't public. */
GF.shareable = function (p, pub, doneId) {
  function is(id) { return pub[id.toLowerCase()]; }
  var out = { check: [], leaveOut: false, anchor: null, wtid: '', doneId: '', others: [] };
  if (p.status === 'possible') {
    if (is(p.wtid) === undefined) out.check.push(p.wtid);
    else if (is(p.wtid)) out.wtid = p.wtid;
    else { out.leaveOut = true; return out; }
    (p.wtids || []).forEach(function (id) {
      if (id.toLowerCase() === p.wtid.toLowerCase()) return;
      if (is(id) === undefined) out.check.push(id); else if (is(id)) out.others.push(id);
    });
  } else {
    // The closest relative with a public profile
    for (var i = 0; i < p.anchors.length; i++) {
      var ok = is(p.anchors[i].wtid);
      if (ok === undefined) { out.check.push(p.anchors[i].wtid); break; }
      if (ok) { out.anchor = p.anchors[i]; break; }
    }
  }
  if (doneId) { if (is(doneId) === undefined) out.check.push(doneId); else if (is(doneId)) out.doneId = doneId; }
  return out;
};
if (typeof module !== 'undefined') module.exports = GF;
if (typeof window !== 'undefined') window.GF = GF;
