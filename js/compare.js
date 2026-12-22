/* GEDCOM Desk: Compare with WikiTree. Load a GEDCOM, search WikiTree for each person, and accept or
   reject each possible match. The rules are in review.js; shared page helpers come from app.js.

   Requests to the WikiTree API, all made after a click:
   - Search: one searchPerson request a person, SEARCH_BATCH people a click, one at a time.
   - Opening a person with possible matches: up to 3 getPeople requests (profiles, sources, family).
   - Check a WikiTree ID: one getPeople request, then the same as opening the person. */
(function () {
  var UI = window.GDUI, el = UI.el, link = UI.link, CFG = window.DESK_CONFIG || {};
  var $ = function (id) { return document.getElementById(id); };
  var BATCH = CFG.SEARCH_BATCH || 10, FAMILY_BATCH = 10, GAP = 400;
  var KEY = 'gedcomDeskReview';
  var C = { ged: null, name: '', all: [], list: [], recs: {}, filter: 'all', query: '', sel: '', sorts: [], colf: {}, busy: false, stop: false, reqs: 0, open: {}, msg: '', err: '', dropped: 0 };
  // WikiTree profiles loaded on this page, by WikiTree ID. Never saved.
  var P = {}, FAM = {}, HAS_BIO = {}, GONE = {}, LOADING = {};
  var LABEL = { unsearched: 'Not searched', review: 'To review', matched: 'Matched', none: 'No match' };
  var RANK = { review: 0, unsearched: 1, matched: 2, none: 3 };
  function wtUrl(id) { return 'https://www.wikitree.com/wiki/' + encodeURIComponent(id); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many || one + 's'); }

  /* ---------- Saved decisions (WikiTree IDs only, in this browser) ---------- */
  function readAll() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function save() {
    var all = readAll(), keep = {};
    Object.keys(C.recs).forEach(function (k) { var r = C.recs[k]; if (r.a || r.r.length || r.p.length || r.s) keep[k] = r; });
    all[C.name] = keep;
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { UI.showError('This browser would not save your decisions, so they will be lost when you close the page.'); }
  }
  function rec(p) { return C.recs[p.key] || (C.recs[p.key] = RV.newRec(RV.mark(p))); }
  function statusOf(p) { return RV.status(C.recs[p.key]); }
  // Pre-1700 with no reliable source in the GEDCOM. Not for people already matched to a profile.
  function needsSource(p) { return !!(p.srcCheck && p.srcCheck.needsSource) && statusOf(p) !== 'matched'; }
  function person(key) { for (var i = 0; i < C.list.length; i++) if (C.list[i].key === key) return C.list[i]; return null; }

  UI.onGedcom = function (ged, name) {
    var changed = ged !== C.ged;
    C.ged = ged; C.name = name;
    C.all = GF.build(ged, []);
    C.list = C.all.filter(function (p) { return !p.living; });
    if (changed) {
      C.stop = true; C.sel = ''; C.filter = 'all'; C.query = ''; $('cmpQ').value = ''; C.open = {}; C.msg = ''; C.recs = {}; C.dropped = 0;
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
    render();
  };
  UI.onShow = function () { render(); };

  /* ---------- WikiTree requests ---------- */
  function api(q) {
    C.reqs++; showReqs();
    return UI.api(q).then(function (res) {
      var r = res && res[0];
      if (r && typeof r.status === 'string' && /limit|too many/i.test(r.status)) throw new Error('WikiTree said: ' + r.status.slice(0, 200));
      return res;
    });
  }
  function showReqs() {
    $('cmpReq').textContent = 'Each person is one request to WikiTree, and opening a person with possible matches is up to 3 more. ' + plural(C.reqs, 'request') + ' so far on this page.';
  }
  function failText(err) { return 'WikiTree couldn\'t be reached (' + err.message + '). Searching works on the Apps server only.'; }

  function search(p, over) {
    var q = RV.searchParams(RV.who(p), over);
    if (!q) return Promise.resolve(false);
    var r = rec(p);
    return api(q).then(function (res) {
      var out = RV.readSearch(res);
      out.found.forEach(function (pr) { if (GONE[pr.Name]) { out[GONE[pr.Name] === 'living' ? 'living' : 'priv']++; return; } if (!HAS_BIO[pr.Name]) P[pr.Name] = pr; RV.addCandidate(r, pr.Name); });
      r.s = UI.today(); if (RV.who(p).note) r.n = 1; r.v = out.priv; r.l = out.living; r.x = out.more;
      return true;
    });
  }
  function searchable(p) { return !!RV.searchParams(RV.who(p)); }
  // The next people to search: not searched yet, whichever tab is open, but keeping any text filters
  function nextUp() { return visible('all').filter(function (p) { return !(C.recs[p.key] || {}).s && statusOf(p) !== 'matched' && searchable(p); }).slice(0, BATCH); }
  function runBatch() {
    var todo = nextUp(), ged = C.ged, i = 0; if (!todo.length || C.busy) return;
    C.busy = true; C.stop = false;
    function finish(text) {
      C.busy = false; if (C.ged === ged) { save(); C.msg = text; }
      render();
    }
    (function step() {
      if (C.ged !== ged) return finish('');
      if (C.stop || i >= todo.length) return finish('Searched ' + plural(i, 'person', 'people') + '. ' + plural(todo.slice(0, i).filter(function (p) { return statusOf(p) === 'review'; }).length, 'has', 'have') + ' possible matches to review.');
      var p = todo[i];
      C.msg = 'Searching for ' + p.name + ' (' + (i + 1) + ' of ' + todo.length + ')…'; progress();
      search(p).then(function () { i++; if (C.ged === ged) save(); setTimeout(step, GAP); })
        .catch(function (err) { finish('Stopped after ' + plural(i, 'person', 'people') + '. ' + failText(err)); });
    })();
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
    });
  }
  function takeProfiles(ids, got) {
    ids.forEach(function (id) {
      var pr = got.of(id);
      if (RV.isPrivate(pr)) return drop(id, 'private');
      if (RV.mayBeLiving(pr)) return drop(id, 'living');
      P[id] = pr; HAS_BIO[id] = true;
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
    var done = function () { delete LOADING[key]; if (C.ged === ged) { save(); if (C.sel === key) render(); } };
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
      P[s.wt.Name] = P[s.wt.Name] || s.wt;
      if (RV.addCandidate(rec(q), s.wt.Name, [s.role, id])) n++;
    });
    return n;
  }
  function accept(p, id) {
    var ged = C.ged; C.err = ''; RV.accept(rec(p), id); save();
    var after = function () {
      if (C.ged !== ged || rec(p).a !== id) return;
      var n = suggestFamily(p, id); save();
      C.note = { key: p.key, text: n ? plural(n, 'relative') + ' in the GEDCOM now ' + (n === 1 ? 'has' : 'have') + ' a possible match from this family, ready to review.' : '' };
      render();
    };
    render(); focusCard();
    if (FAM[id]) after(); else loadDetails(p, [id]).then(after, function () {});
  }
  function act(p, fn) { C.err = ''; fn(rec(p)); save(); render(); focusCard(); }
  function focusCard() { var h = $('cmpDetail').querySelector('h2'); if (h) h.focus({ preventScroll: true }); }

  /* ---------- The list ---------- */
  var COLS = [['name', 'Name', '36%'], ['born', 'Born', '22%'], ['died', 'Died', '20%'], ['status', 'Status', '22%']];
  function wtText(p) { var r = C.recs[p.key]; return !r ? '' : r.a ? r.a : r.p.length ? plural(r.p.length, 'possible match', 'possible matches') : ''; }
  var TEXT = {
    name: function (p) { return p.name; }, born: function (p) { return p.birthText + ' ' + (p.birthPlace || ''); },
    died: function (p) { return p.deathText + ' ' + (p.deathPlace || ''); }, status: function (p) { return LABEL[statusOf(p)] + ' ' + wtText(p) + (p.pre1500 ? ' Pre-1500' : '') + (needsSource(p) ? ' Pre-1700 source needed' : ''); }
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
      if (tab === 'pre1500' ? !p.pre1500 : tab === 'pre1700' ? !needsSource(p) : tab !== 'all' && statusOf(p) !== tab) return false;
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
    var nPre15 = C.list.filter(function (p) { return p.pre1500; }).length;
    if ((!nPre && C.filter === 'pre1700') || (!nPre15 && C.filter === 'pre1500')) C.filter = 'all';
    var defs = [['review', 'To review', n.review], ['unsearched', 'Not searched', n.unsearched], ['matched', 'Matched', n.matched], ['none', 'No match', n.none], ['all', 'Everyone', C.list.length]];
    if (nPre) defs.splice(4, 0, ['pre1700', 'Pre-1700, source needed', nPre]);
    if (nPre15) defs.splice(4, 0, ['pre1500', 'Pre-1500', nPre15]);
    defs.forEach(function (t) {
      tabs.appendChild(el('button', { type: 'button', class: 'btn btn-sm tab', 'aria-pressed': C.filter === t[0] ? 'true' : 'false', text: t[1] + ' (' + t[2] + ')', onclick: function () { C.filter = t[0]; render(); } }));
    });
    UI.drawHead($('cmpHead'), COLS, C, render, $('cmpSortNote'));
    var rows = visible(), LIMIT = 250, tb = $('cmpRows'); tb.textContent = '';
    rows.slice(0, LIMIT).forEach(function (p) {
      var s = statusOf(p), r = C.recs[p.key];
      tb.appendChild(el('tr', { class: p.key === C.sel ? 'sel' : '' }, [
        el('td', null, [el('button', { type: 'button', class: 'pick', text: p.name, onclick: function () { pick(p); } })]),
        el('td', null, [el('div', { text: p.birthText }), el('div', { class: 'sub', text: p.birthPlace || '' })]),
        el('td', null, [el('div', { text: p.deathText }), el('div', { class: 'sub', text: p.deathPlace || '' })]),
        el('td', null, [el('span', { class: 'chip ' + s, text: LABEL[s] }),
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
      el('div', { class: 'famline' }, [el('strong', { text: 'Born: ' }), [p.birthText, p.birthPlace].filter(Boolean).join(', ') || 'not given']),
      el('div', { class: 'famline' }, [el('strong', { text: 'Died: ' }), [p.deathText, p.deathPlace].filter(Boolean).join(', ') || 'not given']),
      p.sourcer.name.married.length ? el('div', { class: 'famline' }, [el('strong', { text: 'Married name: ' }), p.sourcer.name.married.join(', ')]) : null]);
    famLines(fam, gedRel, p.key).forEach(function (x) { b.appendChild(x); });
    b.appendChild(el('div', { class: 'famline' }, [el('strong', { text: 'Sources: ' }), p.sourceCount ? String(p.sourceCount) : 'none']));
    return b;
  }
  function oneRequest(p, job) {
    if (C.busy) return;
    C.busy = true; C.err = ''; C.msg = ''; var ged = C.ged; render();
    job().then(function () { C.busy = false; if (C.ged !== ged) return render(); save(); if (needsLoad(p)) loadDetails(p).catch(function () {}); render(); })
      .catch(function (err) { C.busy = false; C.err = err.plain ? err.message : failText(err); render(); });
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
            return getPeople([id], RV.DETAIL_FIELDS, { bioFormat: 'wiki' }).then(function (g) {
              var pr = g.of(id), bad = !pr ? 'WikiTree didn\'t return a profile for ' + id + '.' : RV.isPrivate(pr) ? id + ' is private, so WikiTree doesn\'t show its details here.' : RV.mayBeLiving(pr) ? id + ' may be a living person, so it isn\'t shown.' : '';
              if (bad) { var e2 = new Error(bad); e2.plain = true; throw e2; }
              P[pr.Name] = pr; HAS_BIO[pr.Name] = true; delete GONE[pr.Name];
              var x = rec(p); if (x.r.indexOf(pr.Name) >= 0) RV.reopen(x, pr.Name); else RV.addCandidate(x, pr.Name);
            });
          });
        } }, [w.box, el('button', { type: 'submit', class: 'btn btn-secondary btn-sm', text: 'Check this ID' })]),
        el('div', { class: 'mt-2' }, [link('https://www.wikitree.com/index.php?title=Special:SearchPerson&wpFirst=' + encodeURIComponent(who.FirstName.split(' ')[0] || '') + '&wpLast=' + encodeURIComponent(who.LastNameAtBirth || ''), 'Open WikiTree\'s own search')])
      ];
    });
  }
  /* Draw the card again without losing what someone is typing or where the keyboard focus was. */
  var drawnFor = '';
  function renderCard() {
    var d = $('cmpDetail'), at = document.activeElement, inside = d.contains(at), id = inside ? at.id : '', typed = {};
    if (drawnFor === C.sel) d.querySelectorAll('input').forEach(function (i) { typed[i.id] = i.value; });
    drawCard(d); drawnFor = C.sel;
    Object.keys(typed).forEach(function (k) { var i = $(k); if (i) i.value = typed[k]; });
    if (inside) { var t = (id && $(id)) || d.querySelector('h2'); if (t) t.focus({ preventScroll: true }); }
  }
  function drawCard(d) {
    var p = person(C.sel); d.textContent = '';
    if (!p) { d.appendChild(el('div', { class: 'muted', text: 'Pick a name in the list to see their possible matches.' })); return; }
    var r = C.recs[p.key] || RV.newRec(RV.mark(p)), s = RV.status(r);
    d.appendChild(el('h2', { text: p.name, tabindex: '-1' }));
    d.appendChild(el('div', null, [el('span', { class: 'chip ' + s, text: LABEL[s] }), r.s ? el('span', { class: 'sub', text: ' Searched ' + r.s }) : null]));
    d.appendChild(gedBox(p));
    if (p.pre1500) d.appendChild(UI.pre1500Note());
    if (needsSource(p)) d.appendChild(UI.pre1700Note(p.srcCheck.treeOnly));
    var dn = UI.deathNote(p, function () { C.sel = ''; }); if (dn) d.appendChild(dn);
    if (C.err) d.appendChild(el('div', { class: 'warn', role: 'alert', text: C.err }));
    if (C.note && C.note.key === p.key && C.note.text && r.a) d.appendChild(el('div', { class: 'soft2', role: 'status', text: C.note.text }));

    var who = RV.who(p);
    if (who.note) d.appendChild(el('div', { class: 'soft2' }, ['Searches use the surname ', el('strong', { text: who.LastNameAtBirth }), ', without "' + who.note + '", which looks like a note. If it is part of the name, use Search another way below.']));
    var can = searchable(p), sb = btn(r.s ? 'Search again' : 'Search WikiTree for ' + p.name, r.s ? 'btn-secondary' : 'btn-primary', function () { oneRequest(p, function () { return search(p); }); });
    sb.disabled = C.busy;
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
    if (r.s && !r.p.length && !r.a) d.appendChild(el('div', { class: 'soft2', text: r.r.length ? 'You rejected every possible match, so nobody on WikiTree is matched to this person.' : 'WikiTree\'s search found nobody to review with this name and date.' }));
    var notes = [];
    if (r.v) notes.push(plural(r.v, 'private profile') + ' also came up. WikiTree doesn\'t show private profiles here, so check its own search.');
    if (r.l) notes.push(plural(r.l, 'result') + (r.l === 1 ? ' isn\'t' : ' aren\'t') + ' shown because the person may be living.');
    if (r.x) notes.push('WikiTree found ' + r.x + ' more than the ' + RV.SEARCH_LIMIT + ' loaded. Search another way to narrow it down.');
    notes.forEach(function (t) { d.appendChild(el('div', { class: 'muted small', text: t })); });
    if (r.r.length) d.appendChild(fold(p.key + '|rejected', 'small', ['Rejected (' + r.r.length + ')'], function () {
      return r.r.map(function (id) { return el('div', { class: 'wtres d-flex flex-wrap gap-2 align-items-center' }, [link(wtUrl(id), id), P[id] ? el('span', { text: RV.wtName(P[id]) }) : null, btn('Undo', 'btn-secondary', function () { act(p, function (x) { RV.reopen(x, id); }); if (needsLoad(p)) { loadDetails(p).catch(function () {}); render(); } }, 'Undo rejecting ' + id)]); });
    }));
    d.appendChild(searchTools(p, r));
  }
  function visibleNext(p) {
    var rows = UI.sortRows(C.list, C.sorts, SORT, function (a, b) { return a.name < b.name ? -1 : 1; }), at = rows.indexOf(p);
    for (var i = 1; i < rows.length; i++) { var q = rows[(at + i) % rows.length]; if (q !== p && statusOf(q) === 'review') return q; }
    return null;
  }

  $('cmpSearch').addEventListener('click', runBatch);
  $('cmpStop').addEventListener('click', function () { C.stop = true; });
  $('cmpQ').addEventListener('input', function (e) { C.query = e.target.value; render(); });
  render();
})();
