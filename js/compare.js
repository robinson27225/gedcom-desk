/* GEDCOM Desk: Compare with WikiTree. Load a GEDCOM, search WikiTree for each person, and accept or
   reject each possible match. The rules are in review.js; shared page helpers come from app.js.

   Requests to the WikiTree API, all made after a click:
   - Search: one searchPerson request a person, SEARCH_BATCH people a click, one at a time. When any of them
     has a WikiTree ID in the GEDCOM, one getPeople request first checks those IDs together. Anyone it
     matches isn't searched.
   - Opening a person with possible matches: up to 3 getPeople requests (profiles, sources, family).
   - Check a WikiTree ID, or give the ID of someone just added: one getPeople request, then the same as
     opening the person.
   - Add: one getPeople request for the relative, or none when adding someone without a relative. The draft then goes to WikiTree's add-person form in a new
     tab, where the member reviews and saves it. Nothing here saves to WikiTree.
   Signing in is in member.js. While signed in, these requests carry the sign-in, so private profiles the
   member can see are included. Their IDs are kept only until the page closes (RV.forSaving). */
(function () {
  var UI = window.GDUI, GDM = window.GDM, el = UI.el, link = UI.link, CFG = window.DESK_CONFIG || {};
  var $ = function (id) { return document.getElementById(id); };
  var BATCH = CFG.SEARCH_BATCH || 10, FAMILY_BATCH = 10, GAP = 400;
  // The development site's matches are kept apart, because its WikiTree IDs may not be the real ones
  var KEY = 'gedcomDeskReview' + (GF.WT.dev ? 'Dev' : '');
  var C = { ged: null, name: '', all: [], list: [], byKey: {}, fam: {}, recs: {}, filter: 'all', query: '', sel: '', sorts: [], colf: {}, busy: false, stop: false, reqs: 0, open: {}, sent: {}, msg: '', err: '', dropped: 0 };
  // WikiTree profiles loaded on this page, by WikiTree ID. Never saved.
  var P = {}, FAM = {}, HAS_BIO = {}, GONE = {}, LOADING = {}, PRIV = {}, lastUser = null;
  var LABEL = { unsearched: 'Not searched', review: 'To review', matched: 'Matched', none: 'No match' };
  var RANK = { review: 0, unsearched: 1, matched: 2, none: 3 };
  function wtUrl(id) { return GF.WT.www + '/wiki/' + encodeURIComponent(id); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many || one + 's'); }

  /* ---------- Saved decisions (WikiTree IDs and the sources a member typed, in this browser) ---------- */
  function readAll() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function restricted(id) { return !!PRIV[id]; }
  // Remember a profile for this page, and whether it is private
  function hold(pr) { if (RV.isRestricted(pr)) PRIV[pr.Name] = true; P[pr.Name] = pr; }
  // What may be saved or exported: no IDs of private profiles
  function kept() {
    var keep = {};
    Object.keys(C.recs).forEach(function (k) { var r = RV.forSaving(C.recs[k], restricted); if (!RV.isEmpty(r)) keep[k] = r; });
    return keep;
  }
  function save() {
    var all = readAll();
    all[C.name] = kept();
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { UI.showError('This browser would not save your decisions, so they will be lost when you close the page.'); }
  }
  function rec(p) { return C.recs[p.key] || (C.recs[p.key] = RV.newRec(RV.mark(p))); }
  function statusOf(p) { return RV.status(C.recs[p.key]); }
  function bapOf(p) { return RV.addedBaptism(p, C.recs[p.key]); }
  function draftOf(p, t) { return RV.draft(C.ged, p, t, addedOf(p), bapOf(p)); }
  function addedOf(p) { return (C.recs[p.key] || {}).t || []; }
  function srcCheck(p) { return RV.sourceCheck(C.ged, p, addedOf(p)); }
  // Pre-1700 with no reliable source in the GEDCOM or added here. Not for people already matched to a profile.
  function needsSource(p) { return srcCheck(p).needsSource && statusOf(p) !== 'matched'; }
  function person(key) { return C.byKey[key] || null; }
  function famOf(p) { return C.fam[p.key] || (C.fam[p.key] = RV.family(C.ged, p.key)); }
  // Which close relatives still need searching or reviewing before this person can be added
  function gateOf(p) { return RV.gate(famOf(p), function (k) { return RV.status(C.recs[k]); }, function (k) { var q = person(k); return !!q && searchable(q); }); }
  function acceptedId(k) { return (C.recs[k] || {}).a || ''; }
  function targetsOf(p) { return RV.addTargets(p, famOf(p), acceptedId); }
  var PRE1700_OK = CFG.ADD_PRE1700 !== false;
  // '' while the person or their family still needs reviewing, then one of the RV.addState words
  function addState(p) { return statusOf(p) === 'none' && gateOf(p).ready ? RV.addState(p, GDM.member(), PRE1700_OK, targetsOf(p)) : ''; }
  var ADDCHIP = { ready: ['ready', 'Ready to create'], start: ['none', 'Reviewed, no relative matched'], dates: ['none', 'Reviewed, no dates'], cert: ['none', PRE1700_OK ? 'Reviewed, needs certification' : 'Reviewed, can\'t be added here'], '': ['none', 'No match, family to review'] };
  function chipOf(p) { var s = statusOf(p); return s !== 'none' ? [s, LABEL[s]] : ADDCHIP[addState(p)]; }

  UI.onGedcom = function (ged, name) {
    var changed = ged !== C.ged;
    C.ged = ged; C.name = name;
    C.all = GF.build(ged, []);
    C.list = C.all.filter(function (p) { return !p.living; });
    C.byKey = {}; C.fam = {}; C.list.forEach(function (p) { C.byKey[p.key] = p; });
    if (changed) {
      progressNote(''); REFUSED = {}; C.stop = true; C.sel = ''; C.filter = 'all'; C.query = ''; $('cmpQ').value = ''; C.open = {}; C.sent = {}; C.msg = ''; C.recs = {}; C.dropped = 0;
      var old = readAll()[name] || {};
      C.all.forEach(function (p) {
        var r = old[p.key]; if (!r) return;
        if (r.m === RV.mark(p) && Array.isArray(r.p) && Array.isArray(r.r)) {
          r.h = r.h || {}; C.recs[p.key] = r;
          // Searched before 2.0.2 with the note as part of the surname, so that search doesn't count
          if (r.s && !r.n && RV.who(p).note) r.s = '';
        } else C.dropped++;
      });
      if (C.list.some(function (p) { return statusOf(p) === 'review'; })) C.filter = 'review';
    }
    drawMember(); render();
  };
  UI.onShow = function () { render(); };

  /* ---------- WikiTree requests ---------- */
  function api(q) {
    C.reqs++; showReqs();
    var u = GDM.user;
    return (u ? GDM.post(q) : UI.api(q)).then(function (res) {
      if (u && GDM.user !== u) throw new Error('you signed out while it was loading');
      var r = res && res[0];
      if (r && typeof r.status === 'string' && /limit|too many/i.test(r.status)) throw new Error('WikiTree said: ' + r.status.slice(0, 200));
      return res;
    });
  }
  function showReqs() {
    $('cmpReq').textContent = 'Each person is one request to WikiTree. WikiTree IDs in the GEDCOM are checked together in one more. Opening a person with possible matches is up to 3. ' + plural(C.reqs, 'request') + ' so far on this page.';
  }
  function failText(err) { return err.said ? err.message : 'WikiTree couldn\'t be reached (' + err.message + '). ' + (GF.WT.dev ? 'This test copy uses WikiTree\'s development site, which may not accept requests from this page yet.' : 'Searching works on the Apps server only.'); }

  function search(p, over) {
    var q = RV.searchParams(RV.who(p), over);
    if (!q) return Promise.resolve(false);
    var r = rec(p);
    return api(q).then(function (res) {
      var out = RV.readSearch(res), found = out.found; out.found = [];
      found.forEach(function (pr) { if (GONE[pr.Name]) out[GONE[pr.Name] === 'living' ? 'living' : 'priv']++; else out.found.push(pr); });
      out.found.forEach(function (pr) { if (!HAS_BIO[pr.Name]) hold(pr); RV.addCandidate(r, pr.Name); });
      r.s = UI.today(); if (RV.who(p).note) r.n = 1; RV.noteSearch(r, out, RV.longAgo(p), !!over);
      return true;
    });
  }
  // WikiTree IDs in the GEDCOM that haven't been checked for this person yet
  function pendingIds(p) {
    var r = C.recs[p.key]; if (r && (r.i || r.a)) return [];
    return p.wtids.filter(function (id) { return !r || r.r.indexOf(id) < 0; }).slice(0, 5);
  }
  /* Look up those IDs in one request. When there is one ID, and the name, sex, and years agree, it is matched.
     Anything else goes to review, and the person is searched for as usual. */
  function checkIds(people) {
    var ids = [], who = people.filter(function (p) { return pendingIds(p).length; });
    who.forEach(function (p) { pendingIds(p).forEach(function (id) { if (ids.indexOf(id) < 0) ids.push(id); }); });
    if (!ids.length) return Promise.resolve();
    return getPeople(ids, RV.FIELDS).then(function (g) {
      who.forEach(function (p) {
        var r = rec(p), mine = pendingIds(p); r.i = UI.today(); r.o = RV.longAgo(p) ? 1 : 0;
        mine.forEach(function (id) {
          var pr = g.of(id); if (!pr) return;
          if (RV.isPrivate(pr)) { r.q = (r.q || 0) + 1; r.v++; return; }
          if (RV.mayBeLiving(pr)) { r.k = (r.k || 0) + 1; r.l++; return; }
          if (!HAS_BIO[pr.Name]) hold(pr);
          var used = Object.keys(C.recs).some(function (k) { return k !== p.key && C.recs[k].a === pr.Name; });
          if (p.wtids.length === 1 && !used && RV.idAgrees(p, pr)) { RV.accept(r, pr.Name); r.g = pr.Name; }
          else RV.addCandidate(r, pr.Name);
        });
      });
    });
  }
  // Search for one person from their card
  function searchOne(p) {
    var r = rec(p); if (r.q || r.k) { delete r.q; delete r.k; delete r.i; }
    return checkIds([p]).then(function () { return statusOf(p) === 'matched' && !r.s ? true : search(p); });
  }
  function searchable(p) { return !!RV.searchParams(RV.who(p)) || pendingIds(p).length > 0; }
  // The next people to search: not searched yet, whichever tab is open, but keeping any text filters
  // People whose search WikiTree refused. One refusal doesn't stop the rest, and they aren't tried again by themselves.
  var REFUSED = {};
  function nextUp() { return visible('all').filter(function (p) { return !(C.recs[p.key] || {}).s && !REFUSED[p.key] && statusOf(p) !== 'matched' && searchable(p); }).slice(0, BATCH); }
  function runBatch(todo) {
    var ged = C.ged, i = 0, done = 0, byId = 0, refused = [], why = ''; if (!todo.length || C.busy) return;
    C.busy = true; C.stop = false;
    function finish(text) {
      C.busy = false; if (C.ged === ged) { save(); C.msg = text; }
      render();
    }
    function step() {
      if (C.ged !== ged) return finish('');
      while (i < todo.length && statusOf(todo[i]) === 'matched') i++;
      if (C.stop || i >= todo.length) return finish('Searched ' + plural(done, 'person', 'people') + '. ' + plural(todo.slice(0, i).filter(function (p) { return statusOf(p) === 'review'; }).length, 'has', 'have') + ' something to review.' + (byId ? ' ' + plural(byId, 'was', 'were') + ' matched by the WikiTree ID in the GEDCOM.' : '') + (refused.length ? ' Not searched: ' + refused.join(', ') + '. ' + why : ''));
      var p = todo[i];
      C.msg = 'Searching for ' + p.name + ' (' + (i + 1) + ' of ' + todo.length + ')…'; progress();
      search(p).then(function () { i++; done++; if (C.ged === ged) save(); setTimeout(step, GAP); })
        .catch(function (err) {
          if (err.said && refused.length < 2 && C.ged === ged) { REFUSED[p.key] = true; refused.push(p.name); why = failText(err); i++; setTimeout(step, GAP); return; }
          finish('Stopped after ' + plural(done, 'person', 'people') + '. ' + failText(err));
        });
    }
    if (todo.some(function (p) { return pendingIds(p).length; })) C.msg = 'Checking the WikiTree IDs in the GEDCOM…';
    render();
    checkIds(todo).then(function () {
      if (C.ged !== ged) return finish('');
      byId = todo.filter(function (p) { return statusOf(p) === 'matched'; }).length; save(); step();
    }).catch(function (err) { finish(failText(err)); });
  }

  /* Load what the open person's cards need: profiles we only have an ID for, then sources and close
     family for the likely matches (or for the IDs asked for). Living and private people are dropped. */
  function getPeople(ids, fields, extra) {
    var q = { action: 'getPeople', keys: ids.join(','), fields: fields };
    Object.keys(extra || {}).forEach(function (k) { q[k] = extra[k]; });
    return api(q).then(function (res) {
      var r = (res && res[0]) || {};
      if (!r.people) throw new Error(r.status ? 'WikiTree said: ' + String(r.status).slice(0, 200) : 'WikiTree sent an answer GEDCOM Desk can\'t read');
      var byId = {}; Object.values(r.people).forEach(function (x) { byId[x.Id] = x; });
      var keys = r.resultByKey || r.resultsByKey || {};
      return { all: byId, of: function (id) {
        if (keys[id] && byId[keys[id].Id]) return byId[keys[id].Id];
        return Object.values(byId).filter(function (x) { return x.Name === id; })[0] || null;
      } };
    });
  }
  function drop(id, why) {
    GONE[id] = why; delete P[id]; delete FAM[id];
    Object.keys(C.recs).forEach(function (k) {
      var r = C.recs[k], n = r.p.indexOf(id); if (n < 0) return;
      r.p.splice(n, 1); if (why === 'living') r.l++; else r.v++;
      if (person(k)) r.o = RV.longAgo(person(k)) ? 1 : 0;
    });
  }
  function takeProfiles(ids, got) {
    ids.forEach(function (id) {
      var pr = got.of(id);
      if (RV.isPrivate(pr)) return drop(id, 'private');
      if (RV.mayBeLiving(pr)) return drop(id, 'living');
      hold(pr); P[id] = pr; HAS_BIO[id] = true; if (PRIV[pr.Name]) PRIV[id] = true;
    });
  }
  function takeFamily(ids, got) {
    ids.forEach(function (id) {
      if (!P[id]) return;
      var f = RV.wtFamily(P[id], got.all), rel = [];
      RV.ROLES.forEach(function (r) { rel = rel.concat(f[r]); });
      if (RV.mayBeLiving(P[id], rel)) return drop(id, 'living');
      FAM[id] = f;
    });
  }
  function shownIds(p) { var r = C.recs[p.key]; return r ? (r.a ? [r.a] : []).concat(r.p) : []; }
  function ranked(p, ids) {
    var who = RV.who(p), gfam = RV.family(C.ged, p.key);
    return ids.filter(function (id) { return P[id]; }).map(function (id) { return { id: id, pr: P[id], as: RV.assess(who, P[id], gfam, FAM[id]) }; })
      .sort(function (a, b) { return (a.as.unlikely ? 1 : 0) - (b.as.unlikely ? 1 : 0) || b.as.score - a.as.score; });
  }
  function loadDetails(p, only) {
    var ged = C.ged, key = p.key; if (LOADING[key]) return LOADING[key];
    var missing = (only || shownIds(p)).filter(function (id) { return !P[id] && !GONE[id]; }).slice(0, 100);
    C.err = '';
    var job = (missing.length ? getPeople(missing, RV.DETAIL_FIELDS, { bioFormat: 'wiki' }).then(function (g) { takeProfiles(missing, g); }) : Promise.resolve())
      .then(function () {
        var want = only || ranked(p, shownIds(p)).filter(function (c) { return !c.as.unlikely || c.id === (C.recs[key] || {}).a; }).map(function (c) { return c.id; });
        want = want.filter(function (id) { return P[id] && !FAM[id]; }).slice(0, FAMILY_BATCH);
        var bios = want.filter(function (id) { return !HAS_BIO[id]; });
        return (bios.length ? getPeople(bios, RV.DETAIL_FIELDS, { bioFormat: 'wiki' }).then(function (g) { takeProfiles(bios, g); }) : Promise.resolve()).then(function () {
          want = want.filter(function (id) { return P[id]; });
          if (want.length) return getPeople(want, RV.FIELDS, { nuclear: 1, limit: 900 }).then(function (g) { takeFamily(want, g); });
        });
      })
      .catch(function (err) { C.err = failText(err); throw err; });
    LOADING[key] = job;
    var done = function () {
      delete LOADING[key];
      // A match made from the GEDCOM's WikiTree ID suggests its family once the family is loaded
      var r = C.recs[key]; if (C.ged === ged && r && r.a && r.g === r.a && FAM[r.a]) tellFamily(p, r.a);
      if (C.ged === ged) { save(); if (C.sel === key) render(); } };
    job.then(done, done);
    return job;
  }
  function needsLoad(p) {
    var r = C.recs[p.key]; if (!r) return false;
    var ids = shownIds(p);
    if (ids.some(function (id) { return !P[id] && !GONE[id]; })) return true;
    return ranked(p, ids).filter(function (c) { return !c.as.unlikely || c.id === r.a; }).slice(0, FAMILY_BATCH).some(function (c) { return !FAM[c.id]; });
  }
  function pick(p) {
    C.sel = p.key; C.err = '';
    if (needsLoad(p)) loadDetails(p).catch(function () {});
    render(); focusCard(); UI.toCard('cmpDetail');
  }

  /* ---------- Decisions ---------- */
  /* Accepting a match also points out its relatives on WikiTree: when the accepted profile's father has
     the same name as the GEDCOM father, that profile becomes a possible match for him, with no search. */
  function suggestFamily(p, id) {
    var n = 0, shared = RV.sharedFamily(RV.family(C.ged, p.key), FAM[id]);
    shared.forEach(function (s) {
      var q = person(s.ged.key); if (!q || statusOf(q) === 'matched') return;
      if (!P[s.wt.Name]) hold(s.wt);
      if (RV.addCandidate(rec(q), s.wt.Name, [s.role, id])) n++;
    });
    return n;
  }
  function tellFamily(p, id) {
    var n = suggestFamily(p, id);
    if (n || !C.note || C.note.key !== p.key) C.note = { key: p.key, text: n ? plural(n, 'relative') + ' in the GEDCOM now ' + (n === 1 ? 'has' : 'have') + ' a possible match from this family, ready to review.' : '' };
  }
  function accept(p, id) {
    var ged = C.ged; C.err = ''; RV.accept(rec(p), id); save();
    var after = function () {
      if (C.ged !== ged || rec(p).a !== id) return;
      C.note = null; tellFamily(p, id); save();
      render();
    };
    render(); focusCard();
    if (FAM[id]) after(); else loadDetails(p, [id]).then(after, function () {});
  }
  function act(p, fn) { C.err = ''; fn(rec(p)); save(); render(); focusCard(); }
  function focusCard() { var h = $('cmpDetail').querySelector('h2'); if (h) h.focus({ preventScroll: true }); }

  /* ---------- The signed-in member ---------- */
  var LEVEL = { guest: 'Guest Member', family: 'Family Member' };
  function drawMember() {
    var box = $('cmpMember'), m = GDM.member(), t = GDM.test; box.textContent = '';
    var line = el('div', { class: 'd-flex flex-wrap gap-2 align-items-center' });
    if (GDM.user) {
      line.appendChild(el('span', null, ['Signed in as ', link(wtUrl(GDM.user.name), GDM.user.name), '. Searches include private profiles you can see.']));
      line.appendChild(btn('Sign out', 'btn-secondary', GDM.signOut));
    } else {
      line.appendChild(el('span', { text: GDM.busy ? 'Checking your sign-in…' : 'Sign in to add people, and to include private profiles you can see. You can search and review without it.' }));
      if (!GDM.busy) line.appendChild(btn('Sign in with WikiTree', 'btn-secondary', GDM.signIn));
    }
    if (GDM.testing) {
      var sel = el('select', { id: 'cmpTry', class: 'form-select form-select-sm', onchange: function () { GDM.setTest(sel.value); } }, GDM.TESTS.map(function (x) { return el('option', { value: x[0], text: x[1] }); }));
      sel.value = t; line.appendChild(el('label', { for: 'cmpTry', class: 'ms-auto', text: 'Testing: try as' })); line.appendChild(sel);
    }
    box.appendChild(line);
    var bits = m && [m.level ? LEVEL[m.level] : 'member level not known', m.honor === null ? 'Honor Code not known' : m.honor ? 'Honor Code signed' : 'Honor Code not signed', m.pre1700 === null ? 'Pre-1700 Certification not known' : m.pre1700 ? 'Pre-1700 certified' : 'not Pre-1700 certified', m.pre1500 === null ? 'Pre-1500 Certification not known' : m.pre1500 ? 'Pre-1500 certified' : 'not Pre-1500 certified'];
    if (bits) box.appendChild(el('div', { class: 'sub', text: (t ? 'Test setting, not your real WikiTree account: ' : '') + bits.join(', ') + '.' }));
    if (!GDM.user && C.ged) box.appendChild(el('div', { class: 'sub', text: 'Signing in reloads this page, so you\'ll choose the GEDCOM file again. Your decisions are kept.' }));
    if (GDM.err) box.appendChild(el('div', { class: 'warn mt-1', role: 'alert', text: GDM.err }));
  }

  /* ---------- The list ---------- */
  var COLS = [['name', 'Name', '36%'], ['born', 'Born', '22%'], ['died', 'Died', '20%'], ['status', 'Status', '22%']];
  function wtText(p) { var r = C.recs[p.key]; return !r ? '' : r.a ? r.a : r.p.length ? plural(r.p.length, 'possible match', 'possible matches') : r.s && RV.hidden(r) ? plural(RV.hidden(r), 'hidden result') + ' to check' : ''; }
  var TEXT = {
    name: function (p) { return p.name; }, born: function (p) { return p.birthText + ' ' + UI.birthPlace(p); },
    died: function (p) { return p.deathText + ' ' + (p.deathPlace || ''); }, status: function (p) { return chipOf(p)[1] + ' ' + wtText(p) + (p.pre1500 ? ' Pre-1500' : '') + (needsSource(p) ? ' Pre-1700 source needed' : ''); }
  };
  var NUM = { born: function (p) { return GF.year(p.birthIso); }, died: function (p) { return GF.year(p.deathIso); } };
  var SORT = {
    name: function (p) { return p.sur + ' ' + p.giv; }, born: function (p) { return p.birthIso || ''; }, died: function (p) { return p.deathIso || ''; },
    status: function (p) { return String(RANK[statusOf(p)]) + wtText(p); }
  };
  function visible(tab) {
    tab = tab || C.filter;
    var q = C.query.toLowerCase().trim();
    var out = C.list.filter(function (p) {
      if (tab === 'ready' || tab === 'start' ? addState(p) !== tab : tab === 'pre1500' ? !p.pre1500 : tab === 'pre1700' ? !needsSource(p) : tab !== 'all' && statusOf(p) !== tab) return false;
      if (q && (p.name + ' ' + p.birthPlace + ' ' + p.deathPlace + ' ' + wtText(p)).toLowerCase().indexOf(q) < 0) return false;
      for (var k in C.colf) if (C.colf[k] && TEXT[k] && !UI.colMatch(TEXT[k](p), NUM[k] ? NUM[k](p) : null, C.colf[k])) return false;
      return true;
    });
    return UI.sortRows(out, C.sorts, SORT, function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; });
  }
  function progress() {
    var n = nextUp().length;
    $('cmpSearch').textContent = n ? 'Search WikiTree for the next ' + plural(n, 'person', 'people') : 'Everyone listed has been searched';
    $('cmpSearch').disabled = C.busy || !n; $('cmpStop').hidden = !C.busy;
    $('cmpProgress').textContent = C.msg;
  }
  function render() {
    $('cmpEmpty').hidden = !!C.ged; $('cmpData').hidden = !C.ged;
    if (!C.ged || $('cmpMode').hidden) return;
    var n = { unsearched: 0, review: 0, matched: 0, none: 0 };
    C.list.forEach(function (p) { n[statusOf(p)]++; });
    var st = $('cmpStats'); st.textContent = '';
    [['review', 'to review'], ['unsearched', 'not searched yet'], ['matched', 'matched to a profile'], ['none', 'no match found']].forEach(function (x) {
      st.appendChild(el('div', { class: 'stat' }, [el('div', { class: 'num mono', text: String(n[x[0]]) }), el('div', { text: x[1] })]));
    });
    showReqs(); progress();
    var ln = $('cmpLiving'), hid = C.all.length - C.list.length; ln.textContent = ''; ln.hidden = !hid && !C.dropped;
    if (C.dropped) ln.appendChild(el('div', { class: 'warn mb-2', text: 'Saved decisions for ' + plural(C.dropped, 'person', 'people') + ' weren\'t used, because this file has a different name or birth date for them than last time.' }));
    if (hid) { ln.appendChild(UI.livingNote(hid)); ln.appendChild(UI.hiddenSearch(C.all, function (p) { C.sel = p.key; C.filter = 'all'; C.err = ''; })); }

    var tabs = $('cmpTabs'); tabs.textContent = '';
    var nPre = C.list.filter(needsSource).length;
    var nAdd = { ready: 0, start: 0 }; C.list.forEach(function (p) { nAdd[addState(p)]++; });
    if (nAdd[C.filter] === 0) C.filter = 'none';
    var nPre15 = C.list.filter(function (p) { return p.pre1500; }).length;
    if ((!nPre && C.filter === 'pre1700') || (!nPre15 && C.filter === 'pre1500')) C.filter = 'all';
    var defs = [['review', 'To review', n.review], ['unsearched', 'Not searched', n.unsearched], ['matched', 'Matched', n.matched], ['none', 'No match', n.none], ['all', 'Everyone', C.list.length]];
    if (nPre) defs.splice(4, 0, ['pre1700', 'Pre-1700, source needed', nPre]);
    if (nPre15) defs.splice(4, 0, ['pre1500', 'Pre-1500', nPre15]);
    if (nAdd.start) defs.splice(4, 0, ['start', 'No relative matched', nAdd.start]);
    if (nAdd.ready) defs.splice(4, 0, ['ready', 'Ready to create', nAdd.ready]);
    defs.forEach(function (t) {
      tabs.appendChild(el('button', { type: 'button', class: 'btn btn-sm tab', 'aria-pressed': C.filter === t[0] ? 'true' : 'false', text: t[1] + ' (' + t[2] + ')', onclick: function () { C.filter = t[0]; render(); } }));
    });
    UI.drawHead($('cmpHead'), COLS, C, render, $('cmpSortNote'));
    var rows = visible(), LIMIT = 250, tb = $('cmpRows'); tb.textContent = '';
    rows.slice(0, LIMIT).forEach(function (p) {
      var s = statusOf(p), r = C.recs[p.key], ch = chipOf(p);
      tb.appendChild(el('tr', { class: p.key === C.sel ? 'sel' : '' }, [
        el('td', null, [el('button', { type: 'button', class: 'pick', text: p.name, onclick: function () { pick(p); } })]),
        el('td', null, [el('div', { text: p.birthText }), el('div', { class: 'sub', text: UI.birthPlace(p) })]),
        el('td', null, [el('div', { text: p.deathText }), el('div', { class: 'sub', text: p.deathPlace || '' })]),
        el('td', null, [el('span', { class: 'chip ' + ch[0], text: ch[1] }),
          UI.eraChips(p, needsSource(p)), wtText(p) ? el('div', { class: 'sub', text: wtText(p) }) : null,
          s === 'unsearched' && !searchable(p) ? el('div', { class: 'sub', text: 'no surname to search' }) : null,
          s === 'review' && !r.s ? el('div', { class: 'sub', text: 'from a relative, not searched' }) : null])
      ]));
    });
    $('cmpNote').textContent = rows.length > LIMIT ? 'Showing the first ' + LIMIT + ' of ' + rows.length + '. Search to narrow the list.' : rows.length ? rows.length + ' shown.' : 'Nobody here.';
    renderCard();
  }

  /* ---------- The person's card ---------- */
  function btn(text, kind, fn, label) { var b = el('button', { type: 'button', class: 'btn btn-sm ' + kind, text: text, onclick: fn }); if (label) b.setAttribute('aria-label', label); return b; }
  function years(b, d) { return b || d ? ' (' + (b || '?') + '–' + (d || '') + ')' : ''; }
  function wtRel(r) {
    if (RV.isPrivate(r)) return el('span', { class: 'muted', text: 'private profile' });
    if (RV.mayBeLiving(r) && RV.isRestricted(r)) return el('span', { class: 'muted', text: 'private profile, may be living' });
    if (RV.mayBeLiving(r)) return el('span', { text: ('Living ' + (r.LastNameAtBirth || '')).trim() });
    return el('span', null, [link(wtUrl(r.Name), RV.wtName(r)), years(RV.wtYear(r.BirthDate, r.BirthDateDecade), RV.wtYear(r.DeathDate, r.DeathDateDecade))]);
  }
  function gedRel(r) { return el('span', { text: r.name + (r.living ? '' : years(r.by, r.dy)) }); }
  function commas(nodes) { var out = []; nodes.forEach(function (n, i) { if (i) out.push(', '); out.push(n); }); return out; }
  /* Parents, spouses, and children on a line each. Siblings, and more than 6 children, start folded. */
  function famLines(fam, draw, id) {
    var out = [];
    [['Parents', 'Parent', fam.father.concat(fam.mother)], ['Spouses', 'Spouse', fam.spouse], ['Children', 'Child', fam.child], ['Siblings', 'Sibling', fam.sibling]].forEach(function (x) {
      var list = x[2]; if (!list.length) return;
      var label = list.length === 1 ? x[1] : x[0];
      if (x[0] !== 'Siblings' && list.length <= 6) { out.push(el('div', { class: 'famline' }, [el('strong', { text: label + ': ' })].concat(commas(list.map(draw))))); return; }
      out.push(fold(id + '|' + x[0], 'famline', [el('strong', { text: label }), ' (' + list.length + ')'], function () { return commas(list.map(draw)); }));
    });
    return out;
  }
  // A folding section that stays open or shut when the card is drawn again
  function fold(id, cls, head, body) {
    var d = el('details', { class: cls }, [el('summary', null, head)].concat(body()));
    d.open = !!C.open[id];
    d.addEventListener('toggle', function () { C.open[id] = d.open; });
    return d;
  }
  function candCard(p, c, r) {
    var pr = c.pr, fam = FAM[c.id], accepted = r.a === c.id, chips = [], busy = !!LOADING[p.key];
    var chip = function (t, warn) { chips.push(el('span', { class: 'chip ' + (warn ? 'warned' : 'plain'), text: t }), ' '); };
    if (HAS_BIO[c.id]) { var s = RV.sourceChip(pr); if (s) chip(s.text, s.warn); if (String(pr.Connected) === '0') chip('unconnected', true); }
    if (PRIV[pr.Name]) chip('private profile', true);
    if (fam && !RV.ROLES.some(function (k) { return fam[k].length; })) chip('no family', true);
    var box = el('div', { class: 'cand' + (c.as.unlikely ? ' far' : '') + (accepted ? ' accepted' : '') }, [
      el('h3', null, [link(wtUrl(pr.Name), RV.wtName(pr)), ' ', el('span', { class: 'sub mono', text: pr.Name })]),
      chips.length ? el('div', null, chips) : null,
      el('div', { class: 'famline' }, [el('strong', { text: 'Born: ' }), [c.as.birth, pr.BirthLocation].filter(Boolean).join(', ') || 'not given']),
      el('div', { class: 'famline' }, [el('strong', { text: 'Died: ' }), [c.as.death, pr.DeathLocation].filter(Boolean).join(', ') || 'not given'])
    ]);
    if (fam) famLines(fam, wtRel, c.id).forEach(function (x) { box.appendChild(x); });
    if (c.as.agrees.length) box.appendChild(el('div', { class: 'agrees' }, [el('strong', { text: 'Agrees with the GEDCOM: ' }), c.as.agrees.join('; ') + '.']));
    if (c.as.unlikely) box.appendChild(el('div', { class: 'sub', text: 'Unlikely: ' + c.as.unlikely + '.' }));
    if (PRIV[pr.Name]) box.appendChild(el('div', { class: 'sub', text: 'You can see this private profile because you\'re signed in. Your decision about it isn\'t saved or exported, so it is lost when you close or reload the page.' }));
    if (accepted && r.g === c.id) box.appendChild(el('div', { class: 'sub', text: 'Matched because the GEDCOM has this WikiTree ID, and the name and dates agree.' }));
    var h = r.h[c.id];
    if (h) box.appendChild(el('div', { class: 'sub', text: 'Suggested because WikiTree has this profile as ' + h[0] + ' of ' + h[1] + ', which you accepted.' }));
    var other = C.list.filter(function (q) { return q.key !== p.key && (C.recs[q.key] || {}).a === c.id; })[0];
    if (other) box.appendChild(el('div', { class: 'warn', text: 'You already matched ' + pr.Name + ' to ' + other.name + ' in this GEDCOM.' }));
    var row = el('div', { class: 'd-flex flex-wrap gap-2 mt-1' });
    if (accepted) row.appendChild(btn('Undo match', 'btn-secondary', function () { act(p, function (x) { RV.reopen(x, c.id); }); }));
    else {
      row.appendChild(btn('Same person', 'btn-primary', function () { accept(p, c.id); }, 'Same person: ' + pr.Name));
      row.appendChild(btn('Not the same person', 'btn-secondary', function () { act(p, function (x) { RV.reject(x, c.id); }); }, 'Not the same person: ' + pr.Name));
    }
    if (!fam) row.appendChild(busy ? el('span', { class: 'muted small align-self-center', text: 'Loading family and sources…' })
      : btn('Show family and sources', 'btn-secondary', function () { loadDetails(p, [c.id]).catch(function () {}); render(); }, 'Show family and sources for ' + pr.Name));
    box.appendChild(row);
    return box;
  }
  function gedBox(p) {
    var fam = RV.family(C.ged, p.key);
    var b = el('div', { class: 'gedbox' }, [el('div', { class: 'ct small', text: 'In the GEDCOM' }),
      el('div', { class: 'famline' }, [el('strong', { text: 'Born: ' }), [p.birthText, UI.birthPlace(p)].filter(Boolean).join(', ') || 'not given']),
      el('div', { class: 'famline' }, [el('strong', { text: 'Died: ' }), [p.deathText, p.deathPlace].filter(Boolean).join(', ') || 'not given']),
      p.sourcer.name.married.length ? el('div', { class: 'famline' }, [el('strong', { text: 'Married name: ' }), p.sourcer.name.married.join(', ')]) : null]);
    famLines(fam, gedRel, p.key).forEach(function (x) { b.appendChild(x); });
    if (p.wtids.length) b.appendChild(el('div', { class: 'famline' }, [el('strong', { text: 'WikiTree ID: ' })].concat(commas(p.wtids.map(function (id) { return link(wtUrl(id), id); })))));
    b.appendChild(el('div', { class: 'famline' }, [el('strong', { text: 'Sources: ' }), p.sourceCount ? String(p.sourceCount) : 'none']));
    return b;
  }
  function oneRequest(p, job) {
    if (C.busy) return;
    C.busy = true; C.err = ''; C.msg = ''; var ged = C.ged; render();
    job().then(function () { C.busy = false; if (C.ged !== ged) return render(); save(); if (needsLoad(p)) loadDetails(p).catch(function () {}); render(); })
      .catch(function (err) { C.busy = false; C.err = err.plain ? err.message : failText(err); render(); });
  }
  function plain(text) { var e = new Error(text); e.plain = true; return e; }
  function profileById(id) {
    return getPeople([id], RV.DETAIL_FIELDS, { bioFormat: 'wiki' }).then(function (g) {
      var pr = g.of(id), bad = !pr ? 'WikiTree didn\'t return a profile for ' + id + '.' : RV.isPrivate(pr) ? id + ' is private, so WikiTree doesn\'t show its details here.' : RV.mayBeLiving(pr) ? id + ' may be a living person, so it isn\'t shown.' : '';
      if (bad) throw plain(bad);
      hold(pr); HAS_BIO[pr.Name] = true; delete GONE[pr.Name];
      return pr;
    });
  }

  /* ---------- Adding someone to WikiTree ---------- */
  /* Send the draft to WikiTree's add-person form in a new tab. The address is the same one a plain link
     uses, so if WikiTree ignores the draft, the form should still open for the right relative. */
  function sendDraft(p, t) {
    takeSource(p);
    var ged = C.ged, name = 'gedcomDeskAdd' + Date.now(), tab = window.open('about:blank', name);
    if (!tab) { C.err = 'The browser blocked the new tab. Allow pop-ups for this page, then try again.'; render(); return; }
    oneRequest(p, function () {
      return getPeople([t.id], 'Id,Name,Father,Mother').then(function (g) {
        var pr = g.of(t.id), has = pr && { father: pr.Father, mother: pr.Mother }[t.who];
        if (RV.isPrivate(pr)) throw plain('WikiTree didn\'t return ' + t.id + ', so there is nobody to add them to. The profile may be private now.');
        if ((t.who === 'father' || t.who === 'mother') && has !== 0 && has !== '0' && has !== undefined) throw plain(t.id + ' already has a ' + t.who + ' on WikiTree, or a private one. Open ' + t.id + ' and check them before adding anyone.');
        if (C.ged !== ged || tab.closed) return;
        postDraft(p, t, name, pr.Id);
      }).catch(function (err) { try { tab.close(); } catch (e) {} throw err; });
    });
  }
  function postDraft(p, t, target, relId) {
    var draft = draftOf(p, t), f = el('form', { method: 'POST', target: target, action: RV.addUrl(draft, relId, t && t.who, GDM.testing && C.plain) }); f.hidden = true;
    var i = el('textarea', { name: 'data' }); i.value = JSON.stringify(RV.gedcomx(draft)); f.appendChild(i);
    document.body.appendChild(f); f.submit(); f.remove();
    C.sent[p.key] = true; C.open[p.key + '|draft'] = true;
  }
  /* Someone with no matched relative. With no "u" or "who", Special:EditFamily is WikiTree's own page for
     adding a new person: its Add menu links there. No API request is needed. */
  function addAlone(p) { takeSource(p); C.err = ''; postDraft(p, null, '_blank', ''); render(); }
  function recordNew(p, id) {
    oneRequest(p, function () {
      return profileById(id).then(function (pr) {
        var why = RV.assess(RV.who(p), pr, famOf(p), null).unlikely;
        if (!why) return accept(p, pr.Name);
        RV.addCandidate(rec(p), pr.Name); throw plain(pr.Name + ' looks like someone else (' + why + '). It is listed below for you to check.');
      });
    });
  }
  var ROLE = { father: 'father', mother: 'mother', spouse: 'spouse', child: 'child', sibling: 'sibling' };
  function addBox(p) {
    var g = gateOf(p), box = el('div', { class: 'addbox' }, [el('div', { class: 'ct small', text: 'Add to WikiTree' })]);
    var cant = [];
    if (g.living) cant.push(plural(g.living, 'relative') + ' who may be living');
    if (g.noName) cant.push(plural(g.noName, 'relative') + ' with no surname');
    if (!g.ready) {
      box.appendChild(el('div', { text: 'Still to review: search for and review ' + (g.todo.length === 1 ? 'this relative' : 'these ' + g.todo.length + ' relatives') + ' first, in case the family is already on WikiTree.' }));
      box.appendChild(el('ul', { class: 'mb-0 ps-3' }, g.todo.map(function (x) {
        return el('li', null, [el('button', { type: 'button', class: 'pick', text: x.name, onclick: function () { pick(person(x.key)); } }), ' (' + ROLE[x.role] + ') ', el('span', { class: 'chip ' + x.status, text: LABEL[x.status] })]);
      })));
      var left = g.todo.filter(function (x) { return x.status === 'unsearched'; }).map(function (x) { return person(x.key); }).slice(0, BATCH);
      if (left.length) {
        var b = btn('Search WikiTree for ' + (left.length === 1 ? left[0].name : left.length + ' relatives'), 'btn-primary', function () { runBatch(left); });
        b.disabled = C.busy; box.appendChild(el('div', null, [b]));
      }
    } else {
      box.appendChild(el('div', { text: g.checked ? 'Reviewed: ' + (g.checked === 1 ? 'the 1 close relative has' : 'the ' + g.checked + ' close relatives have') + ' been reviewed.' : 'Reviewed: there are no close relatives to review.' }));
      if (!RV.cantAdd(p, GDM.member(), PRE1700_OK)) { box.appendChild(sourceBox(p)); if (!p.birthPlace) box.appendChild(baptismBox(p)); }
      addButtons(p, box);
    }
    if (cant.length) box.appendChild(el('div', { class: 'sub', text: 'Not checked: ' + cant.join(', and ') + '.' }));
    return box;
  }
  /* Sources the member adds to the draft's text. Kept in this browser with the person's other decisions. */
  // Add what is in the source box, if anything. The Add to WikiTree buttons do this too, so a typed source isn't left behind.
  /* The baptism place for someone with no birth place in the GEDCOM, read from the sources they added when one
     gives it. Typing changes the draft straight away, without drawing the card again. */
  function baptismBox(p) {
    var bap = bapOf(p), r = C.recs[p.key] || {}, f = field('cmpBap', 'Baptism place, used as the birth place', bap ? bap.place : r.b || '');
    f.input.addEventListener('input', function () {
      rec(p).b = f.input.value; save();
      var d = $('cmpDraft'); if (d) { d.textContent = ''; draftLines(p, targetsOf(p)[0] || null).forEach(function (x) { d.appendChild(x); }); }
    });
    return el('div', { class: 'mt-1' }, [f.box, el('div', { class: 'sub', text: bap && r.b === undefined ? 'Read from the source you added, because the GEDCOM has no birth place. Check it, and change or clear it if it\'s wrong.' : 'The GEDCOM has no birth place. If you add a source that gives a baptism place, it is filled in here.' })]);
  }
  function takeSource(p) {
    var t = $('cmpSrc'), x = t ? RV.cleanSource(t.value) : '', r = rec(p); if (!x) return false;
    t.value = ''; r.t = r.t || []; if (r.t.indexOf(x) < 0) r.t.push(x);
    C.open[p.key + '|draft'] = true; save(); return true;
  }
  function sourceBox(p) {
    var list = addedOf(p), check = srcCheck(p), t = el('textarea', { id: 'cmpSrc', class: 'form-control form-control-sm', rows: '3' });
    return el('div', null, [
      list.length ? el('div', { class: 'sub', text: 'Sources you added' }) : null,
      el('ul', { class: 'mb-1 ps-3' }, list.map(function (x, i) {
        return el('li', { class: 'famline' }, [x + ' ', btn('Remove', 'btn-secondary', function () { rec(p).t.splice(i, 1); C.err = ''; save(); render(); }, 'Remove the source ' + x.slice(0, 80))]);
      })),
      list.length && check.needsSource ? el('div', { class: 'warn', role: 'status', text: 'What you added looks like a family tree, which never counts as reliable for pre-1700 profiles. {{Unsourced}} stays until you add a reliable source.' }) : null,
      el('form', { onsubmit: function (e) {
        e.preventDefault();
        if (takeSource(p)) { C.err = ''; render(); } else t.focus();
      } }, [el('label', { for: 'cmpSrc', text: 'Add a source to the text' }), t,
        el('div', { class: 'd-flex flex-wrap gap-2 align-items-center mt-1' }, [el('button', { type: 'submit', id: 'cmpSrcAdd', class: 'btn btn-secondary btn-sm', text: 'Add source' }), el('span', { class: 'sub', text: 'Type or paste one source at a time. It goes under == Sources ==.' })])])
    ]);
  }
  function addButtons(p, box) {
    var why = RV.cantAdd(p, GDM.member(), PRE1700_OK);
    if (why) { box.appendChild(el('div', { class: 'soft2', text: why })); return; }
    var to = targetsOf(p);
    if (!to.length) {
      var near = RV.nearest(p.key, function (k) { var q = person(k), f = famOf(q), out = []; RV.ROLES.forEach(function (r) { f[r].forEach(function (x) { if (person(x.key)) out.push(x.key); }); }); return out; }, acceptedId);
      if (near) {
        var first = person(near.first), rel = person(near.key);
        box.appendChild(el('div', { class: 'soft2' }, ['None of their close family is matched yet. The closest matched person is ' + rel.name + ' (', link(wtUrl(near.id), near.id), '), ' + near.steps + ' steps away. To keep the family connected, start with ', el('button', { type: 'button', class: 'pick', text: first.name, onclick: function () { pick(first); } }), ' and work back to this person.']));
      } else box.appendChild(el('div', { class: 'soft2', text: 'Nobody this person is connected to in the GEDCOM is matched yet. If the family isn\'t on WikiTree, add one person without a relative, then add the rest through them.' }));
      box.appendChild(el('div', null, [btn('Add without a relative ↗', near ? 'btn-secondary' : 'btn-primary', function () { addAlone(p); }, 'Add ' + p.name + ' without a relative, in a new tab')]));
    }
    if (to.length) box.appendChild(el('div', { class: 'd-flex flex-wrap gap-2' }, to.map(function (t, i) {
      var b = btn('Add as ' + t.who + ' of ' + t.id + ' ↗', i ? 'btn-secondary' : 'btn-primary', function () { sendDraft(p, t); }, 'Add as ' + t.who + ' of ' + t.name + ', ' + t.id + ', in a new tab');
      b.disabled = C.busy; return b;
    })));
    box.appendChild(el('div', { class: 'sub', text: 'This opens WikiTree\'s add-person form in a new tab and sends the names, sex, dates, and places. If it asks, choose Create, then Continue. The WikiTree Browser Extension may also fill in the text and uncertain dates. Check everything there, and copy what is missing from the draft. Nothing is saved until you save it on WikiTree.' }));
    if (p.bapPlace || bapOf(p)) box.appendChild(el('div', { class: 'sub', text: 'The GEDCOM has no birth place, so the draft uses the baptism place. Mark it uncertain on WikiTree\'s form.' }));
    box.appendChild(fold('wbehelp', 'sub', ['The form opens empty, or on the wrong page?'], function () {
      return [el('div', { text: 'WikiTree\'s form opens on a page that asks whether to Create, Connect, or Remove. Choose Create and Continue. The names, dates, and sex should then be filled in, but not the text, so copy that from the draft. The WikiTree Browser Extension can do more, with options under Usability Tweaks. To go straight to Enter basic data, turn on "Replace Add/Remove/Replace links with Add, Remove, Connect links". To fill in the form, turn on "Fill in the form from the page\'s address". That one is new, so if it isn\'t listed, your version doesn\'t have it yet. Always copy any marriage from the draft. The draft\'s text is the whole text, with headings, so the form needs one big text box. If you see "Advanced Option: Switch to Text Editing", click it first, then paste the text.' })];
    }));
    if (GDM.testing) {
      var only = el('input', { type: 'checkbox', id: 'cmpPlain', class: 'form-check-input', onchange: function () { C.plain = only.checked; } }); only.checked = !!C.plain;
      box.appendChild(el('div', { class: 'form-check sub' }, [only, el('label', { for: 'cmpPlain', class: 'form-check-label', text: 'Testing: send nothing the Browser Extension can use, to see what WikiTree fills in by itself' })]));
    }
    box.appendChild(fold(p.key + '|draft', '', ['See the draft'], function () { return [el('div', { id: 'cmpDraft' }, draftLines(p, to[0] || null))]; }));
    var n = field('cmpNew', 'After you save it, type the new WikiTree ID', ''); n.input.placeholder = 'Surname-123';
    if (C.sent[p.key]) box.appendChild(el('form', { class: 'inline-form', onsubmit: function (e) {
      e.preventDefault();
      var id = UI.cleanWtid(n.input.value); if (!id) { C.err = 'Type a WikiTree ID in the form Surname-123.'; render(); return; }
      recordNew(p, id);
    } }, [n.box, el('button', { type: 'submit', class: 'btn btn-secondary btn-sm', text: 'Match them to it' })]));
  }
  function draftLines(p, t) {
    return draftOf(p, t).filter(function (x) { return x[1]; }).map(function (x) {
      if (x[0] !== 'mSources') return el('div', { class: 'famline' }, [el('strong', { text: x[1] + ': ' }), x[0].indexOf('mStatus') === 0 ? { guess: 'uncertain', before: 'before this date', after: 'after this date' }[x[2]] : x[2]]);
      var t = el('textarea', { class: 'form-control form-control-sm', readonly: '', rows: '8', 'aria-label': x[1] }); t.value = x[2];
      return el('div', { class: 'famline' }, [el('strong', { text: x[1] + ':' }), t]);
    });
  }
  function field(id, label, value, cls) {
    var i = el('input', { id: id, type: 'text', class: 'form-control form-control-sm ' + (cls || ''), autocomplete: 'off' }); i.value = value;
    return { input: i, box: el('div', null, [el('label', { for: id, text: label }), i]) };
  }
  function searchTools(p, r) {
    var who = RV.who(p), birth = WBE.parseMatchDate(who.BirthDate);
    return fold(p.key + '|tools', '', ['Search another way, or check a WikiTree ID'], function () {
      var f = field('cmpF', 'First name', who.FirstName.split(' ')[0] || ''), l = field('cmpL', 'Last name', who.LastNameAtBirth || ''), y = field('cmpY', 'Birth year', birth ? String(birth.year) : '', 'short'), s = field('cmpS', 'Within years', '5', 'short'), w = field('cmpW', 'WikiTree ID', '');
      w.input.placeholder = 'Surname-123';
      return [
        el('form', { class: 'inline-form my-2', onsubmit: function (e) {
          e.preventDefault();
          if (!l.input.value.trim()) { l.input.focus(); return; }
          var over = { first: f.input.value, last: l.input.value, year: y.input.value.trim(), spread: s.input.value };
          oneRequest(p, function () { return search(p, over); });
        } }, [f.box, l.box, y.box, s.box, el('button', { type: 'submit', class: 'btn btn-secondary btn-sm', text: 'Search' })]),
        el('form', { class: 'inline-form', onsubmit: function (e) {
          e.preventDefault();
          var id = UI.cleanWtid(w.input.value); if (!id) { C.err = 'Type a WikiTree ID in the form Surname-123.'; render(); return; }
          oneRequest(p, function () {
            return profileById(id).then(function (pr) {
              var x = rec(p); if (x.r.indexOf(pr.Name) >= 0) RV.reopen(x, pr.Name); else RV.addCandidate(x, pr.Name);
            });
          });
        } }, [w.box, el('button', { type: 'submit', class: 'btn btn-secondary btn-sm', text: 'Check this ID' })]),
        el('div', { class: 'mt-2' }, [link(searchUrl(who), 'Open WikiTree\'s own search')])
      ];
    });
  }
  /* Draw the card again without losing what someone is typing or where the keyboard focus was. */
  var drawnFor = '';
  function renderCard() {
    var d = $('cmpDetail'), at = document.activeElement, inside = d.contains(at), id = inside ? at.id : '', typed = {};
    if (drawnFor === C.sel) d.querySelectorAll('input, textarea[id]').forEach(function (i) { if (i.id !== 'cmpBap') typed[i.id] = i.value; });
    drawCard(d); drawnFor = C.sel;
    Object.keys(typed).forEach(function (k) { var i = $(k); if (i) i.value = typed[k]; });
    if (inside) { var t = (id && $(id)) || d.querySelector('h2'); if (t) t.focus({ preventScroll: true }); }
  }
  function drawCard(d) {
    var p = person(C.sel); d.textContent = '';
    if (!p) { d.appendChild(el('div', { class: 'muted', text: 'Pick a name in the list to see their possible matches.' })); return; }
    var r = C.recs[p.key] || RV.newRec(RV.mark(p)), s = RV.status(r);
    d.appendChild(el('h2', { text: p.name, tabindex: '-1' }));
    d.appendChild(el('div', null, [el('span', { class: 'chip ' + chipOf(p)[0], text: chipOf(p)[1] }), r.s ? el('span', { class: 'sub', text: ' Searched ' + r.s }) : null]));
    d.appendChild(gedBox(p));
    if (p.pre1500) d.appendChild(UI.pre1500Note());
    if (needsSource(p)) d.appendChild(UI.pre1700Note(srcCheck(p).treeOnly));
    var dn = UI.deathNote(p, function () { C.sel = ''; }); if (dn) d.appendChild(dn);
    if (C.err) d.appendChild(el('div', { class: 'warn', role: 'alert', text: C.err }));
    if (C.note && C.note.key === p.key && C.note.text && r.a) d.appendChild(el('div', { class: 'soft2', role: 'status', text: C.note.text }));

    var who = RV.who(p);
    if (who.note) d.appendChild(el('div', { class: 'soft2' }, ['Searches use the surname ', el('strong', { text: who.LastNameAtBirth }), ', without "' + who.note + '", which looks like a note. If it is part of the name, use Search another way below.']));
    var can = searchable(p), sb = btn(r.s ? 'Search again' : 'Search WikiTree for ' + p.name, r.s ? 'btn-secondary' : 'btn-primary', function () { oneRequest(p, function () { return searchOne(p); }); });
    sb.disabled = C.busy;
    if (can && RV.birthTooLate(who.BirthDate)) d.appendChild(el('div', { class: 'sub mb-2', text: 'WikiTree doesn\'t search birth dates after ' + RV.LAST_BIRTH_YEAR + ', so searches for this person use ' + (yearOf(who.DeathDate) ? 'the death date.' : 'only the name.') }));
    var next = visibleNext(p);
    d.appendChild(el('div', { class: 'd-flex flex-wrap gap-2' }, [can ? sb : el('span', { class: 'muted', text: 'The GEDCOM has no surname for this person, so type one below to search.' }), next ? btn('Next to review: ' + next.name, 'btn-secondary', function () { pick(next); focusCard(); }) : null]));

    if (r.a) {
      d.appendChild(el('div', { class: 'ct small', text: 'Matched profile' }));
      if (P[r.a]) d.appendChild(candCard(p, ranked(p, [r.a])[0], r));
      else d.appendChild(el('div', { class: 'cand accepted' }, [link(wtUrl(r.a), r.a), GONE[r.a] ? el('div', { class: 'sub', text: GONE[r.a] === 'private' ? 'This profile is private now, so its details aren\'t shown.' : 'This person may be living, so their details aren\'t shown.' }) : null, el('div', null, [btn('Undo match', 'btn-secondary', function () { act(p, function (x) { if (GONE[r.a]) x.a = ''; else RV.reopen(x, r.a); }); })])]));
    }
    var cands = ranked(p, r.p), likely = cands.filter(function (c) { return !c.as.unlikely; }), far = cands.filter(function (c) { return c.as.unlikely; });
    if (cands.length) d.appendChild(el('div', { class: 'ct small', text: (r.a ? 'Other possible matches: ' : 'Possible matches: ') + likely.length + ' likely' + (far.length ? ', ' + far.length + ' unlikely (collapsed, below the others)' : '') }));
    likely.forEach(function (c) { d.appendChild(candCard(p, c, r)); });
    if (far.length) {
      var why = []; far.forEach(function (c) { if (why.indexOf(c.as.unlikely) < 0) why.push(c.as.unlikely); });
      var ub = el('div', null, [el('div', { class: 'd-flex flex-wrap gap-2 align-items-center warn' }, [el('span', null, [el('strong', { text: plural(far.length, 'unlikely match', 'unlikely matches') + ', collapsed' }), ': ' + why.join(', ') + '.']),
        btn(far.length === 1 ? 'Reject it' : 'Reject all ' + far.length + ' unlikely', 'btn-secondary', function () { act(p, function (x) { far.forEach(function (c) { RV.reject(x, c.id); }); }); })])]);
      far.forEach(function (c) {
        ub.appendChild(fold(p.key + '|' + c.id, 'unlikely', [RV.wtName(c.pr) + ' ', el('span', { class: 'sub', text: [c.as.birth, c.as.unlikely].filter(Boolean).join(', ') })], function () { return [candCard(p, c, r)]; }));
      });
      d.appendChild(ub);
    }
    var waiting = r.p.filter(function (id) { return !P[id]; }).length;
    if (waiting) d.appendChild(LOADING[p.key] ? el('div', { class: 'muted', role: 'status', text: 'Loading ' + plural(waiting, 'possible match', 'possible matches') + '…' })
      : btn('Load ' + plural(waiting, 'possible match', 'possible matches'), 'btn-secondary', function () { loadDetails(p).catch(function () {}); render(); }));
    if (r.s && !r.p.length && !r.a && !RV.found(r)) d.appendChild(el('div', { class: 'soft2', text: r.r.length ? 'You rejected every possible match, so nobody on WikiTree is matched to this person.' : 'WikiTree\'s search found nobody to review with this name and date.' }));
    if (!r.a && r.s) hiddenBox(p, r, d);
    if (s === 'none') d.appendChild(addBox(p));
    if (r.r.length) d.appendChild(fold(p.key + '|rejected', 'small', ['Rejected (' + r.r.length + ')'], function () {
      return r.r.map(function (id) { return el('div', { class: 'wtres d-flex flex-wrap gap-2 align-items-center' }, [link(wtUrl(id), id), P[id] ? el('span', { text: RV.wtName(P[id]) }) : null, btn('Undo', 'btn-secondary', function () { act(p, function (x) { RV.reopen(x, id); }); if (needsLoad(p)) { loadDetails(p).catch(function () {}); render(); } }, 'Undo rejecting ' + id)]); });
    }));
    d.appendChild(searchTools(p, r));
  }
  /* Results the search found but can't show here. One of them could be this person, so the member checks
     WikiTree's own search and says so before anyone is added (WT-2857). */
  function hiddenBox(p, r, d) {
    var who = RV.who(p), left = RV.hidden(r), bits = [];
    if (r.v) bits.push(plural(r.v, 'private profile') + (GDM.user ? ' that you can\'t see.' : '. Signing in shows the ones you have access to.'));
    if (r.x) bits.push(r.x + ' more than the ' + RV.SEARCH_LIMIT + ' loaded here. Search another way below to narrow it down.');
    if (r.l) bits.push(plural(r.l, 'result') + ' that may be a living person' + (r.o ? '. That can\'t be this person, who lived too long ago.' : '.'));
    if (!bits.length) return;
    var list = el('ul', { class: 'mb-1 ps-3' }, bits.map(function (t) { return el('li', { text: t }); }));
    if (!RV.found(r)) { d.appendChild(el('div', { class: 'muted small' }, ['Not shown:', list])); return; }
    if (!left) { d.appendChild(el('div', { class: 'soft2' }, ['You checked the results that aren\'t shown here:', list, btn('Undo', 'btn-secondary', function () { act(p, function (x) { x.c = 0; }); }, 'Undo checking the hidden results')])); return; }
    d.appendChild(el('div', { class: 'warn' }, [el('strong', { text: 'Check these before adding anyone.' }), ' WikiTree also found:', list,
      el('div', { class: 'd-flex flex-wrap gap-2 align-items-center' }, [link(searchUrl(who), 'Open WikiTree\'s own search'), btn('I checked, and none is this person', 'btn-secondary', function () { act(p, function (x) { x.c = RV.found(x); }); })])]));
  }
  function searchUrl(who) { return RV.ownSearch(who.FirstName, who.LastNameAtBirth, yearOf(who.BirthDate), yearOf(who.DeathDate)); }
  function yearOf(text) { var d = WBE.parseMatchDate(text); return d ? d.year : ''; }

  /* ---------- Saving progress to a file, and loading it ---------- */
  function exportProgress() {
    if (!C.ged) return;
    var deaths = {}, added = UI.addedDeaths();
    C.list.forEach(function (p) { var d = added[p.key]; if (d) deaths[p.key] = { m: RV.mark(p), date: d.date, place: d.place || '', at: d.at || '' }; });
    var recs = kept(), n = Object.keys(recs).length;
    var a = el('a', { href: URL.createObjectURL(new Blob([RV.progressFile(C.name, recs, deaths, CFG.VERSION, UI.today())], { type: 'application/json' })), download: C.name.replace(/\.(ged|gedcom|gdz)$/i, '') + ' progress ' + UI.today() + '.json' });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
    var hid = Object.keys(C.recs).some(function (k) { var r = C.recs[k]; return [r.a].concat(r.p, r.r).some(restricted); });
    progressNote('Exported progress for ' + plural(n, 'person', 'people') + '.' + (hid ? ' Decisions about private profiles were left out.' : ''));
  }
  function progressNote(text, bad) { var n = $('cmpFileNote'); n.textContent = text; n.className = bad ? 'warn mt-2' : 'form-text'; }
  function loadProgress(text) {
    var d = RV.readProgress(text), byMark = {}, used = 0, clash = 0, add = {}, skipped = 0;
    C.all.forEach(function (p) { byMark[p.key] = RV.mark(p); });
    var own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
    // Death dates first, because they decide who may be living
    C.all.forEach(function (p) { var x = own(d.deaths, p.key) && d.deaths[p.key]; if (x && x.m === byMark[p.key] && p.living) add[p.key] = { date: x.date, place: x.place, at: x.at }; });
    if (Object.keys(add).length) UI.addDeaths(add);
    var keys = Object.keys(d.people);
    keys.forEach(function (k) {
      var p = person(k), x = d.people[k]; if (!p || x.m !== byMark[k]) { skipped++; return; }
      if (C.recs[k] && x.a && C.recs[k].a !== x.a && (C.recs[k].a || C.recs[k].r.indexOf(x.a) >= 0)) clash++;
      C.recs[k] = RV.merge(C.recs[k], x); used++;
    });
    save(); C.err = ''; render();
    progressNote('Loaded progress for ' + plural(used, 'person', 'people') + '.' + (Object.keys(add).length ? ' Added ' + plural(Object.keys(add).length, 'death date') + '.' : '') +
      (clash ? ' For ' + plural(clash, 'person', 'people') + ', the file has a different match from yours. Yours was kept, and the other is listed on their card to review.' : '') +
      (skipped ? ' ' + plural(skipped, 'person', 'people') + ' in the file ' + (skipped === 1 ? 'wasn\'t' : 'weren\'t') + ' used, because this GEDCOM doesn\'t have them, has a different name or birth date for them, or they may be living.' : ''), !used && keys.length > 0);
  }
  $('cmpExport').addEventListener('click', exportProgress);
  $('cmpLoad').addEventListener('click', function () { $('cmpLoadFile').click(); });
  $('cmpLoadFile').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0], ged = C.ged; e.target.value = ''; if (!file) return;
    if (C.busy) { progressNote('Wait for the search to finish, then load the file.', true); return; }
    file.text().then(function (t) { if (C.ged === ged) loadProgress(t); }).catch(function (err) { progressNote(err.message, true); });
  });

  function visibleNext(p) {
    var rows = UI.sortRows(C.list, C.sorts, SORT, function (a, b) { return a.name < b.name ? -1 : 1; }), at = rows.indexOf(p);
    for (var i = 1; i < rows.length; i++) { var q = rows[(at + i) % rows.length]; if (q !== p && statusOf(q) === 'review') return q; }
    return null;
  }

  $('cmpSearch').addEventListener('click', function () { runBatch(nextUp()); });
  $('cmpStop').addEventListener('click', function () { C.stop = true; });
  $('cmpQ').addEventListener('input', function (e) { C.query = e.target.value; render(); });
  GDM.onChange = function () {
    // After signing out, nothing loaded while signed in stays on the page
    if (lastUser && GDM.user !== lastUser) { C.recs = C.ged ? kept() : {}; P = {}; FAM = {}; HAS_BIO = {}; GONE = {}; PRIV = {}; C.note = null; C.sel = ''; }
    else if (GDM.user !== lastUser) GONE = {}; // signing in may show profiles that were private before
    lastUser = GDM.user;
    drawMember(); render();
  };
  drawMember(); render();
})();
