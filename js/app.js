/* GEDCOM Desk: page logic */
(function () {
  var CFG = window.DESK_CONFIG || {};
  var S = { cc7: null, ged: null, list: null, csvName: '', gedName: '', filter: 'missing', sorts: [], colf: {}, query: '', selKey: '', showExport: false };
  var LABEL = { missing: 'Needs profile', possible: 'Possible match', match: 'On WikiTree' };
  var RANK = { missing: 0, possible: 1, match: 2 };
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'class') n.className = attrs[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c == null) return; n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function link(href, text) { return /^https:\/\//.test(href) ? el('a', { href: href, target: '_blank', rel: 'noopener', text: text }) : document.createTextNode(text); }
  // Grow a text box to fit its text, up to a limit; the corner handle still resizes it.
  function fitArea(t) {
    setTimeout(function () { if (t.scrollHeight) t.style.height = Math.min(Math.max(t.scrollHeight + 4, 120), 520) + 'px'; }, 0);
  }
  // After picking a person, bring their card into view if it isn't already.
  function toCard(id) {
    var d = $(id); if (!d || !d.getBoundingClientRect) return;
    var t = d.getBoundingClientRect().top;
    if (t < 0 || t > (window.innerHeight || 800) - 120) { try { d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { d.scrollIntoView(); } }
  }
  /* What compare.js shares with this file. It sets UI.onGedcom and UI.onShow. */
  var UI = window.GDUI = { el: el, link: link, toCard: toCard, showError: showError, livingNote: livingNote, hiddenSearch: hiddenSearch, deathNote: deathNote, eraChips: eraChips, pre1500Note: pre1500Note, pre1700Note: pre1700Note, birthPlace: birthPlace, addedDeaths: addedDeaths, addDeaths: addDeaths,
    drawHead: drawHead, sortRows: sortRows, colMatch: colMatch, cleanWtid: cleanWtid, today: today, api: function (q) { return wtApi(q); } };
  function showError(msg) { var e = $('error'); e.textContent = msg; e.hidden = !msg; }

  function focusId() {
    if (!S.cc7) return '';
    for (var i = 0; i < S.cc7.length; i++) if (String(S.cc7[i]['Degree']).trim() === '0') return S.cc7[i]['WikiTree ID'];
    // A living or private focus person may be left out of the CC7 file, but the
    // file name still names them: CC7_Bentschneider-5_2026-12-10_....csv
    var m = /CC7_([^_\s]+-\d+)_/i.exec(S.csvName || '');
    return m ? m[1] : (S.cc7[0]['WikiTree ID'] || '');
  }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

  function birthPlace(p) { return p.birthPlace ? p.birthPlace + (p.bapPlace ? ' (baptism place)' : '') : ''; }
  // The file's text. A zipped GEDCOM 7 file (.gdz) is unpacked here in the browser.
  function fileText(file, kind) {
    function plain() { return new Promise(function (done, fail) { var r = new FileReader(); r.onload = function () { done(String(r.result || '')); }; r.onerror = function () { fail(new Error('the browser could not open it')); }; r.readAsText(file); }); }
    return kind === 'csv' ? plain() : file.slice(0, 4).arrayBuffer().then(function (b) { return GF.isZip(new Uint8Array(b)) ? file.arrayBuffer().then(GF.unzipGED) : plain(); });
  }
  var picked = {};
  function readFile(input, kind) {
    var file = input.files && input.files[0];
    if (!file) return;
    picked[kind] = file;
    fileText(file, kind).then(function (text) {
      if (picked[kind] !== file) return; // another file was chosen meanwhile
      showError('');
      if (kind === 'csv') {
        var cc = GF.parseCSV(text);
        if (!cc.length) { showError('That CSV has no "WikiTree ID" column. Use the CC7 Views CSV download.'); return; }
        S.cc7 = cc; S.csvName = file.name;
        $('csvStatus').textContent = file.name + ': ' + cc.length + ' WikiTree profiles';
        if (!$('tabname').dataset.touched) $('tabname').value = focusId() + ' ' + today();
      } else {
        var g = GF.parseGED(text);
        var n = Object.keys(g.people).length;
        if (!n) { showError('No people were found in that GEDCOM file.'); return; }
        S.ged = g; S.gedName = file.name; S.origDeath = null;
        $('gedStatus').textContent = $('cmpGedStatus').textContent = file.name + ': ' + n + ' people' + (/^7\b/.test(g.version) ? ' (GEDCOM 7)' : '');
      }
      S.selKey = '';
      rebuild();
    }).catch(function (err) { showError('Something went wrong reading ' + file.name + ': ' + err.message + '.'); });
  }

  /* Table headers shared by the GEDCOM list and work lists.
     Sorting: each header click adds that column to the sort (1st, 2nd, ...); a second click
     reverses it, a third takes it off. "Clear sorting" removes them all.
     Filtering: a box under each header keeps only rows whose text in that column contains
     what is typed. For dates and degrees, <, >, <=, >=, or = with a number compares the year
     or degree (for example <1700 or <=6). */
  function sortRows(rows, sorts, keys, tie) {
    if (!sorts.length) return rows;
    return rows.slice().sort(function (a, b) {
      for (var i = 0; i < sorts.length; i++) {
        var kf = keys[sorts[i].key]; if (!kf) continue;
        var x = kf(a), y = kf(b);
        if (!x && y) return 1;
        if (x && !y) return -1;
        var c = (x < y ? -1 : x > y ? 1 : 0) * sorts[i].dir;
        if (c) return c;
      }
      return tie(a, b);
    });
  }
  function colMatch(text, num, f) {
    f = String(f || '').trim(); if (!f) return true;
    var m = f.match(/^(<=|>=|<|>|=)\s*(\d+)$/);
    if (m) {
      if (num == null || num === '') return false;
      var n = Number(num), v = Number(m[2]);
      return m[1] === '<' ? n < v : m[1] === '>' ? n > v : m[1] === '<=' ? n <= v : m[1] === '>=' ? n >= v : n === v;
    }
    return GF.norm(text).indexOf(GF.norm(f)) >= 0 || String(text).toLowerCase().indexOf(f.toLowerCase()) >= 0;
  }
  function drawHead(tr, cols, st, redraw, noteEl) {
    tr.textContent = '';
    cols.forEach(function (c) {
      var i = -1; st.sorts.forEach(function (x, j) { if (x.key === c[0]) i = j; });
      var s = i >= 0 ? st.sorts[i] : null;
      var mark = s ? ' ' + (st.sorts.length > 1 ? (i + 1) : '') + (s.dir === 1 ? '▲' : '▼') : ' ⇅';
      tr.appendChild(el('th', { scope: 'col', style: 'width:' + c[2], 'aria-sort': s && i === 0 ? (s.dir === 1 ? 'ascending' : 'descending') : 'none' }, [
        el('button', { type: 'button', class: 'sorth', title: 'Sort by ' + c[1] + (st.sorts.length && !s ? ' next' : ''), onclick: function () {
          if (!s) st.sorts.push({ key: c[0], dir: 1 });
          else if (s.dir === 1) s.dir = -1;
          else st.sorts.splice(i, 1);
          redraw();
        } }, [c[1], el('span', { 'aria-hidden': 'true', text: mark })])
      ]));
    });
    // The filter boxes are made once for each set of columns, so typing in them keeps focus.
    var head = tr.parentNode, keys = cols.map(function (c) { return c[0]; }).join(','), fr = head.querySelector('tr.colfilters');
    if (!fr || fr.dataset.cols !== keys) {
      if (fr) fr.remove();
      fr = el('tr', { class: 'colfilters' }); fr.dataset.cols = keys;
      cols.forEach(function (c) {
        var inp = el('input', { type: 'search', class: 'form-control form-control-sm', 'aria-label': 'Filter ' + c[1], placeholder: c[0] === 'born' || c[0] === 'died' ? 'e.g. <1700' : c[0] === 'deg' ? '<=6' : 'Filter' });
        inp.value = st.colf[c[0]] || '';
        inp.addEventListener('input', function () { st.colf[c[0]] = inp.value; redraw(); });
        fr.appendChild(el('th', null, [inp]));
      });
      head.appendChild(fr);
    }
    noteEl.textContent = '';
    noteEl.hidden = !st.sorts.length;
    if (st.sorts.length) {
      var names = st.sorts.map(function (x) { var c = cols.filter(function (k) { return k[0] === x.key; })[0]; return (c ? c[1] : x.key) + (x.dir === 1 ? ' (up)' : ' (down)'); });
      noteEl.appendChild(document.createTextNode('Sorted by ' + names.join(', then ') + '. '));
      noteEl.appendChild(el('button', { type: 'button', class: 'btn btn-link btn-sm p-0 align-baseline', text: 'Clear sorting', onclick: function () { st.sorts.length = 0; redraw(); } }));
    }
  }

  function fromOf(p) { return p.status === 'missing' ? (p.firstAnchor ? p.firstAnchor.wtid : '') : p.wtid; }
  var COLTEXT = {
    name: function (p) { return p.name; },
    born: function (p) { return p.birthText + ' ' + birthPlace(p); },
    died: function (p) { return p.deathText + ' ' + (p.deathPlace || ''); },
    from: function (p) { var a = p.firstAnchor; return p.status === 'missing' ? (a ? a.addAs + ' of ' + a.wtid : 'no relative on WikiTree yet') : p.wtid; },
    deg: function (p) { return p.deg == null ? '' : String(p.deg); },
    status: function (p) { var dn = doneOf(p), cl = claimOf(p); return (dn ? 'Done ' + (dn.wtid || '') : LABEL[p.status]) + (p.pre1500 ? ' Pre-1500' : '') + (p.srcCheck && p.srcCheck.needsSource ? ' Pre-1700 source needed' : '') + (cl ? ' Claimed by ' + cl.by : ''); }
  };
  var COLNUM = { born: function (p) { return GF.year(p.birthIso); }, died: function (p) { return GF.year(p.deathIso); }, deg: function (p) { return p.deg; } };
  var KEYF = {
    name: function (p) { return p.sur + ' ' + p.giv; },
    born: function (p) { return p.birthIso || ''; },
    died: function (p) { return p.deathIso || ''; },
    from: function (p) { return fromOf(p).toLowerCase(); },
    status: function (p) { return String(RANK[p.status]); },
    deg: function (p) { return p.deg == null ? '' : ('00' + p.deg).slice(-3); }
  };
  /* Build the list. People who may be living are left out of everything shown, sent, or exported.
     A death date someone adds here (saved on this computer only) counts as part of the GEDCOM. */
  function rebuild() {
    if (S.ged) applyDeaths();
    S.all = S.cc7 && S.ged ? GF.build(S.ged, S.cc7) : null;
    S.list = S.all ? S.all.filter(function (p) { return !p.living; }) : null;
    S.nLiving = S.all ? S.all.length - S.list.length : 0;
    if (S.list) { if (!$('degFrom').dataset.touched) $('degFrom').value = focusId(); computeDegrees(); }
    render();
    if (S.ged && UI.onGedcom) UI.onGedcom(S.ged, S.gedName);
  }
  var DEATH_KEY = 'gedcomDeskDeaths';
  function deathsAll() { try { return JSON.parse(localStorage.getItem(DEATH_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function addedDeath(key) { return deathsAll()[S.gedName + '|' + key] || null; }
  function setDeath(key, val) {
    var all = deathsAll(), k = S.gedName + '|' + key;
    if (val) all[k] = val; else delete all[k];
    try { localStorage.setItem(DEATH_KEY, JSON.stringify(all)); } catch (e) {}
  }
  // For progress files: the death dates added for this GEDCOM, by GEDCOM ID
  function addedDeaths() {
    var all = deathsAll(), pre = S.gedName + '|', out = {};
    Object.keys(all).forEach(function (k) { if (k.indexOf(pre) === 0) out[k.slice(pre.length)] = all[k]; });
    return out;
  }
  function addDeaths(map) { Object.keys(map).forEach(function (k) { setDeath(k, map[k]); }); rebuild(); }
  function deathNote(p, removed) {
    var ad = addedDeath(p.key); if (!ad) return null;
    return el('div', { class: 'soft2' }, ['You added the death date ' + (GF.wtDate(ad.date).text || ad.date) + (ad.place ? ' in ' + ad.place : '') + ' on this computer' + (ad.at ? ' on ' + ad.at : '') + '. Add a source for it on WikiTree. ',
      el('button', { type: 'button', class: 'btn btn-secondary btn-sm', text: 'Remove it', onclick: function () { setDeath(p.key, null); removed(); rebuild(); } })]);
  }
  function applyDeaths() {
    S.origDeath = S.origDeath || {};
    Object.keys(S.ged.people).forEach(function (id) {
      var p = S.ged.people[id];
      if (!S.origDeath[id]) S.origDeath[id] = { death: p.death, flag: p.deathFlag };
      var a = addedDeath(id), o = S.origDeath[id];
      if (a) { p.death = { kind: 'DEAT', date: a.date, place: a.place || '', node: null }; p.deathFlag = true; }
      else { p.death = o.death; p.deathFlag = o.flag; }
    });
  }
  /* people: everyone, hidden ones included. shown: called with a person once their death date is added. */
  function hiddenSearch(people, shown) {
    var box = el('div', { class: 'hiddenfind mt-2' });
    var q = el('input', { type: 'search', class: 'form-control form-control-sm', placeholder: 'Name of someone not shown', 'aria-label': 'Search the people not shown' });
    var res = el('div', { class: 'small', 'aria-live': 'polite' });
    function find() {
      var t = GF.norm(q.value); res.textContent = '';
      if (!t) return;
      var hits = people.filter(function (p) { return p.living && GF.norm(p.name).indexOf(t) >= 0; }).slice(0, 10);
      if (!hits.length) { res.appendChild(el('div', { class: 'muted', text: 'Nobody by that name is hidden.' })); return; }
      hits.forEach(function (p) {
        var d = el('input', { type: 'text', class: 'form-control form-control-sm', placeholder: 'Death date, e.g. 12 Mar 1998', 'aria-label': 'Death date for ' + p.name });
        var pl = el('input', { type: 'text', class: 'form-control form-control-sm', placeholder: 'Death place (optional)', 'aria-label': 'Death place for ' + p.name });
        res.appendChild(el('div', { class: 'wtres d-flex flex-wrap gap-2 align-items-center' }, [
          el('strong', { text: p.name }), p.birthText ? ' born ' + p.birthText : '', d, pl,
          el('button', { type: 'button', class: 'btn btn-secondary btn-sm', text: 'Add death date', onclick: function () {
            var v = d.value.trim();
            if (!/\d{4}/.test(v)) { d.focus(); res.insertBefore(el('div', { class: 'warn', text: 'Type a death date with a year, such as 12 Mar 1998, 1998, or about 1998.' }), res.firstChild); return; }
            setDeath(p.key, { date: v.replace(/^about\s+/i, 'ABT ').replace(/^before\s+/i, 'BEF ').replace(/^after\s+/i, 'AFT '), place: pl.value.trim(), at: today() });
            shown(p); rebuild();
          } })
        ]));
      });
    }
    box.appendChild(el('label', { class: 'ct small', text: 'Have a death date for someone who isn\'t shown? Find them here:' }));
    box.appendChild(el('div', { class: 'd-flex gap-2' }, [q, el('button', { type: 'button', class: 'btn btn-secondary btn-sm', text: 'Find', onclick: find })]));
    q.addEventListener('keydown', function (e) { if (e.key === 'Enter') find(); });
    box.appendChild(res);
    return box;
  }
  var DONE_KEY = 'gedcomDeskDone' + (GF.WT.dev ? 'Dev' : '');
  var doneCache = null;
  function doneAll() { if (doneCache) return doneCache; try { doneCache = JSON.parse(localStorage.getItem(DONE_KEY) || '{}') || {}; } catch (e) { doneCache = {}; } return doneCache; }
  function markOf(p) { return doneAll()[S.gedName + '|' + p.key] || null; }
  function doneOf(p) { var m = markOf(p); return m && !m.claimed ? m : null; }
  function claimOf(p) { var m = markOf(p); return m && m.claimed ? m : null; }
  function setDone(p, val) {
    var all = doneAll(), k = S.gedName + '|' + p.key;
    if (val) all[k] = val; else delete all[k];
    doneCache = all;
    try { localStorage.setItem(DONE_KEY, JSON.stringify(all)); } catch (e) { showError('This browser would not save the done mark.'); }
  }
  function cleanWtid(v) {
    v = String(v || '').trim().replace(/^https?:\/\/[^\/]*wikitree\.com\/wiki\//i, '').replace(/[#?].*$/, '');
    return /^[^\s<>"'\/]+-\d+$/.test(v) ? v : '';
  }

  var COLS = [['name', 'Name', '27%'], ['born', 'Born', '19%'], ['died', 'Died', '16%'], ['from', 'Add from', '20%'], ['deg', 'Degrees', '7%'], ['status', 'Status', '11%']];

  /* Degrees from a chosen profile. From the CC7's own focus, each matched person
     starts at their CC7 degree; from any other profile, only that person starts (at 0).
     Each parent, child, sibling, or spouse step in the GEDCOM adds one. */
  function livingNote(n) {
    if (!n) return null;
    return el('span', null, [n + (n === 1 ? ' person isn\'t' : ' people aren\'t') + ' shown because they may be living (no death recorded, and born in the last 100 years, or a close relative was). See WikiTree\'s ', link('https://www.wikitree.com/wiki/Help:Living_People', 'help page on living people'), '.']);
  }

  /* Pre-1700 people need a reliable source before they're added (Help:Reliable_Sources). */
  function pre1700Text(treeOnly) {
    return treeOnly ? 'Pre-1700: the GEDCOM\'s sources for this person are family trees, which never count as reliable for pre-1700 profiles.'
      : 'Pre-1700: the GEDCOM lists no source for this person, so the GEDCOM is the only source.';
  }
  var PRE1500_TEXT = 'Pre-1500: only members with Pre-1500 Certification can add or edit this profile.';
  function pre1500Note() {
    return el('div', { class: 'warn' }, [PRE1500_TEXT + ' Without it, you can still work with a certified member. See ', link('https://www.wikitree.com/wiki/Help:Pre-1500_Profiles', 'Help:Pre-1500 Profiles'), '.']);
  }
  /* The list's date chips. Pre-1500 stays once a person is on WikiTree, because editing needs certification
     too. Beside it, the source chip is just "Source needed". */
  function eraChips(p, needsSource) {
    if (!p.pre1500 && !needsSource) return null;
    return el('div', null, [p.pre1500 ? el('span', { class: 'chip pre1500', text: 'Pre-1500', title: PRE1500_TEXT }) : null, p.pre1500 && needsSource ? ' ' : null,
      needsSource ? el('span', { class: 'chip pre1700', text: p.pre1500 ? 'Source needed' : 'Pre-1700: source needed', title: pre1700Text(p.srcCheck.treeOnly) }) : null]);
  }
  function pre1700Note(treeOnly) {
    return el('div', { class: 'warn' }, [pre1700Text(treeOnly) + ' WikiTree requires a reliable source, such as a church or civil record, before a pre-1700 profile is added. See ', link('https://www.wikitree.com/wiki/Help:Reliable_Sources', 'Help:Reliable Sources'), '.']);
  }

  function computeDegrees() {
    var from = cleanWtid($('degFrom').value) || focusId(), seeds = {}, found = false;
    var isFocus = from.toLowerCase() === focusId().toLowerCase();
    S.all.forEach(function (p) {
      if (p.status !== 'match') return;
      if (p.wtid.toLowerCase() === from.toLowerCase()) { seeds[p.key] = 0; found = true; }
      else if (isFocus && p.cc7Degree != null) seeds[p.key] = p.cc7Degree;
    });
    if (isFocus && !found) S.all.forEach(function (p) { if (seeds[p.key] != null) found = true; });
    var dist = found ? GF.degrees(S.ged, seeds) : {};
    S.all.forEach(function (p) { p.deg = dist[p.key] != null ? dist[p.key] : null; });
    S.degFrom = from; S.degOk = found;
    var n = $('degNote');
    if (!found && isFocus) n.textContent = 'No one in this GEDCOM matched a profile in the CC7, so distances can\'t be worked out yet.';
    else if (!found) n.textContent = from + ' isn\'t matched to anyone in this GEDCOM, so distances can\'t be worked out from it. Try another profile from the CC7.';
    else n.textContent = 'Counts parent, child, sibling, and spouse steps, the way WikiTree counts degrees. ' + (isFocus ? 'This uses the CC7\'s own Degree column, so it works even when ' + from + ' is living and left out of the CC7. People already on WikiTree count from their CC7 degree, so this is the degree each person would have once added.' : 'This uses the GEDCOM\'s links from ' + from + '.');
  }
  function inDeg(p) { var m = $('degMax').value; return !m || (p.deg != null && p.deg <= parseInt(m, 10)); }

  function filtered() {
    var q = S.query.toLowerCase().trim();
    var out = S.list.filter(function (p) {
      if (!inDeg(p)) return false;
      var dn = !!doneOf(p);
      if (S.filter === 'pre1700') { if (dn || p.status === 'match' || !(p.srcCheck && p.srcCheck.needsSource)) return false; }
      else if (S.filter === 'pre1500') { if (dn || !p.pre1500) return false; }
      else if (S.filter === 'done') { if (!dn) return false; }
      else if (S.filter !== 'all' && (dn || p.status !== S.filter)) return false;
      return !q || (p.name + ' ' + p.birthPlace + ' ' + p.deathPlace + ' ' + p.wtid).toLowerCase().indexOf(q) >= 0;
    });
    out = out.filter(function (p) {
      for (var k in S.colf) { if (S.colf[k] && COLTEXT[k] && !colMatch(COLTEXT[k](p), COLNUM[k] ? COLNUM[k](p) : null, S.colf[k])) return false; }
      return true;
    });
    out = sortRows(out, S.sorts, KEYF, function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; });
    return out;
  }

  function render() {
    if ($('sharedMode').hidden) return;
    var has = !!S.list;
    $('empty').hidden = has; $('data').hidden = !has;
    if (!has) return;
    var counts = { missing: 0, possible: 0, match: 0 };
    var nDone = 0;
    S.list.forEach(function (p) { if (!inDeg(p)) return; if (doneOf(p)) nDone++; else counts[p.status]++; });
    $('nMissing').textContent = counts.missing; $('nPossible').textContent = counts.possible;
    $('nMatch').textContent = counts.match; $('nAll').textContent = S.list.length;
    var ln = $('livingNote'); ln.textContent = ''; ln.hidden = !S.nLiving; if (S.nLiving) { ln.appendChild(livingNote(S.nLiving)); ln.appendChild(hiddenSearch(S.all, function (p) { S.selKey = p.key; S.filter = 'all'; setTimeout(function () { toCard('detail'); }, 0); })); }

    var nPre = S.list.filter(function (p) { return inDeg(p) && !doneOf(p) && p.status !== 'match' && p.srcCheck && p.srcCheck.needsSource; }).length;
    var tabs = $('tabs'); tabs.textContent = '';
    var tabDefs = [['missing', 'Needs profile (' + counts.missing + ')'], ['possible', 'Possible matches (' + counts.possible + ')'], ['match', 'On WikiTree (' + counts.match + ')'], ['done', 'Done (' + nDone + ')'], ['all', 'Everyone (' + S.list.filter(inDeg).length + ')']];
    if (nPre) tabDefs.splice(2, 0, ['pre1700', 'Pre-1700, source needed (' + nPre + ')']);
    var nPre15 = S.list.filter(function (p) { return inDeg(p) && !doneOf(p) && p.pre1500; }).length;
    if (nPre15) tabDefs.splice(2, 0, ['pre1500', 'Pre-1500 (' + nPre15 + ')']);
    tabDefs.forEach(function (t) {
      tabs.appendChild(el('button', { type: 'button', class: 'btn btn-sm tab', 'aria-pressed': S.filter === t[0] ? 'true' : 'false', text: t[1], onclick: function () { S.filter = t[0]; render(); } }));
    });

    drawHead($('thead'), COLS, S, render, $('sortNote'));

    var rows = filtered(), LIMIT = 250, tb = $('tbody'); tb.textContent = '';
    rows.slice(0, LIMIT).forEach(function (p) {
      var a = p.firstAnchor, dn = doneOf(p);
      tb.appendChild(el('tr', { class: (p.key === S.selKey ? 'sel ' : '') + (dn ? 'done' : '') }, [
        el('td', null, [el('button', { type: 'button', class: 'pick', text: p.name, onclick: function () { S.selKey = p.key; render(); toCard('detail'); } })]),
        el('td', null, [el('div', { text: p.birthText }), el('div', { class: 'sub', text: birthPlace(p) })]),
        el('td', null, [el('div', { text: p.deathText }), el('div', { class: 'sub', text: p.deathPlace || '' })]),
        el('td', null, [el('div', { text: p.status === 'missing' ? (a ? a.addAs + ' of ' + a.wtid : 'no relative on WikiTree yet') : p.wtid })]),
        el('td', { class: 'mono' }, [p.deg == null ? '' : String(p.deg)]),
        el('td', null, [dn ? el('span', { class: 'chip done', text: '✓ Done' }) : el('span', { class: 'chip ' + p.status, text: LABEL[p.status] }),
          !dn ? eraChips(p, p.status !== 'match' && p.srcCheck && p.srcCheck.needsSource) : null, dn && dn.wtid ? el('div', { class: 'sub', text: dn.wtid }) : null, claimOf(p) ? el('div', { class: 'sub', text: 'Claimed by ' + claimOf(p).by }) : null])
      ]));
    });
    $('shownNote').textContent = rows.length > LIMIT ? 'Showing the first ' + LIMIT + ' of ' + rows.length + '. Search to narrow the list.' : (rows.length ? rows.length + ' shown.' : 'Nobody here.');

    $('exportBox').hidden = !S.showExport;
    $('exportBtn').textContent = S.showExport ? 'Hide spreadsheet' : 'Spreadsheet of everyone missing';
    if (S.showExport) $('exp').value = exportTSV();
    renderDetail();
  }

  function renderDetail() {
    var d = $('detail'), p = null;
    S.list.forEach(function (x) { if (x.key === S.selKey) p = x; });
    d.textContent = '';
    if (!p) { d.appendChild(el('div', { class: 'muted', text: 'Pick a name in the list to see where to add them and the fields to paste.' })); return; }
    var data = document.createElement('script');
    data.type = 'application/json'; data.id = 'gedcom-desk-person-data';
    data.textContent = JSON.stringify(p.sourcer).replace(/</g, '\\u003c');
    d.appendChild(data);
    try { history.replaceState(null, '', '#person=' + encodeURIComponent(p.key.replace(/@/g, ''))); } catch (e) {}
    d.appendChild(el('h2', { text: p.name }));
    d.appendChild(el('div', null, [el('span', { class: 'chip ' + p.status, text: LABEL[p.status] }), p.deg != null ? ' ' + p.deg + ' degree' + (p.deg === 1 ? '' : 's') + ' from ' + S.degFrom : null]));
    var dn = doneOf(p), db = el('div', { class: 'donebox' });
    if (dn) {
      db.appendChild(el('div', null, [el('span', { class: 'chip done', text: '✓ Done' }), ' ', dn.wtid ? link(GF.WT.www + '/wiki/' + encodeURIComponent(dn.wtid), dn.wtid) : null, ' ' + (dn.at ? 'marked ' + dn.at : '')]));
      db.appendChild(el('button', { type: 'button', class: 'btn btn-secondary btn-sm', text: 'Undo done', onclick: function () { setDone(p, null); render(); } }));
    } else {
      var cl = claimOf(p);
      if (cl) {
        db.appendChild(el('div', { class: 'w-100' }, [el('span', { class: 'chip possible', text: 'Claimed' }), ' by ' + cl.by + (cl.at ? ' on ' + cl.at : '')]));
        db.appendChild(el('button', { type: 'button', class: 'btn btn-secondary btn-sm', text: 'Release', onclick: function () { setDone(p, null); render(); } }));
      } else {
        db.appendChild(el('button', { type: 'button', class: 'btn btn-primary btn-sm', text: 'Claim', onclick: function () {
          var w = $('who').value.trim();
          if (!w) { showError('Type your WikiTree ID in "Your WikiTree ID" (in step 3) first, so it shows who claimed this person.'); $('who').focus(); return; }
          try { localStorage.setItem('gedcomDeskWho', w); } catch (e) {}
          showError(''); setDone(p, { claimed: true, by: w, at: today() }); render();
        } }));
      }
      db.appendChild(el('label', { for: 'newWtid', class: 'ct small', text: 'New WikiTree ID (optional)' }));
      var inp = el('input', { id: 'newWtid', type: 'text', placeholder: 'Surname-123' });
      db.appendChild(inp);
      db.appendChild(el('button', { type: 'button', class: 'btn btn-secondary btn-sm', text: 'Mark as done', onclick: function () {
        var raw = inp.value.trim(), w = cleanWtid(raw);
        if (raw && !w) { showError('That doesn\'t look like a WikiTree ID. Use the form Surname-123, or leave it blank.'); return; }
        showError(''); setDone(p, { wtid: w, at: today() }); render();
      } }));
    }
    d.appendChild(db);
    var ad = deathNote(p, function () { S.selKey = ''; });
    if (ad) d.appendChild(ad);
    d.appendChild(wtCheckBox(whoFrom(p.sourcer, p.name),
      $('newWtid') ? function (id) { $('newWtid').value = id; $('newWtid').focus(); } : null));
    if (p.living && p.status === 'missing') d.appendChild(el('div', { class: 'warn', text: 'No death is recorded and the birth is less than ' + GF.LIVING_YEARS + ' years ago, so this person may be living. Check WikiTree\'s privacy rules before adding them.' }));
    if (p.status !== 'missing') d.appendChild(el('div', null, [p.status === 'match' ? 'Matches the CC7 profile ' : p.byGedcom ? 'Check this profile first: ' : 'Close to the CC7 profile, so check it first: ', link(p.wtUrl, p.wtid)]));
    if (p.why) d.appendChild(el('div', { class: 'sub', text: p.why }));
    var box = el('div', null, [el('div', { class: 'ct small', text: 'Add from these WikiTree profiles' })]);
    p.anchors.forEach(function (a) { box.appendChild(el('div', { class: 'd-flex flex-wrap gap-2 align-items-center' }, [el('span', null, [link(a.url, a.wtid), ' (' + a.name + ', ' + a.role + ')']), addPersonButton(a.wtid, a.addAs, p.sex)])); });
    if (!p.anchors.length) box.appendChild(el('div', { class: 'muted', text: p.status === 'missing' ? 'None of their close relatives are on WikiTree yet. Add a parent, spouse or child first, then come back to this person.' : 'None.' }));
    d.appendChild(box);
    d.appendChild(el('div', { class: 'soft2' }, ['With this person open, click WikiTree Sourcer and choose Save Person Data. Then, on the Add ' + (p.firstAnchor ? p.firstAnchor.addAs : 'Person') + ' page on WikiTree, choose Set Fields from Person Data.']));
    if (p.fsUrl) d.appendChild(el('div', { class: 'muted' }, ['FamilySearch ID ' + p.fsid + ': ', link(p.fsUrl, 'open it on FamilySearch'), '.']));
    var f = el('div', null, [el('div', { class: 'ct small', text: 'Add Person fields' })]);
    p.fields.filter(function (x) { return x.value; }).forEach(function (x) { f.appendChild(el('div', { class: 'frow' }, [el('div', { class: 'l', text: x.label }), el('div', { class: 'v', text: x.value })])); });
    d.appendChild(f);
    function ta(id, label, val, h) {
      d.appendChild(el('label', { for: id, class: 'ct small', text: label }));
      var t = el('textarea', { id: id, readonly: 'readonly', style: 'height:' + h + 'px', onfocus: function (e) { e.target.select(); } });
      t.value = val; d.appendChild(t); fitArea(t);
    }
    ta('fields', 'Fields as text', p.copy, 150);
    ta('bio', 'Biography and sources to paste', p.bio, 200);
    d.appendChild(el('div', { class: 'muted', text: p.sourceCount ? p.sourceCount + ' source' + (p.sourceCount > 1 ? 's' : '') + ' came from the GEDCOM. Check each one before saving.' : 'The GEDCOM has no sources for this person, so add at least one before saving.' }));
    if (p.pre1500) d.appendChild(pre1500Note());
    if (p.status !== 'match' && p.srcCheck && p.srcCheck.needsSource) d.appendChild(pre1700Note(p.srcCheck.treeOnly));
  }

  /* Check WikiTree for a person: a name search, or one WikiTree ID. Each button press is one
     request to the WikiTree API (public data only, no sign-in). The API answers pages on
     apps.wikitree.com, so this works on the Apps server but not from a copy on your computer. */
  var WT_API = GF.WT.api, WT_APP = 'GEDCOMDesk';
  var WT_FIELDS = 'Name,FirstName,MiddleName,LastNameAtBirth,LastNameCurrent,BirthDate,DeathDate,BirthLocation,DeathLocation,BirthDateDecade,DeathDateDecade,IsLiving';
  /* The development site asks for its own password (WT-2860). The browser adds it if the member has already typed it
     there, so it is never in this app. 'include' is what lets the browser do that. It also sends a sign-in to that site. */
  function wtApi(params, address) {
    params.appId = WT_APP;
    var q = Object.keys(params).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); }).join('&');
    return fetch((address || WT_API) + '?' + q, { credentials: GF.WT.dev && !address ? 'include' : 'omit' }).then(function (r) { if (!r.ok) throw new Error('WikiTree answered ' + r.status); return r.json(); });
  }
  function wtYear(d) { var m = String(d || '').match(/^(\d{4})/); return m && m[1] !== '0000' ? m[1] : ''; }
  function wtLine(pr) {
    var nm = [pr.FirstName, pr.MiddleName].filter(Boolean).join(' ') + ' ' + (pr.LastNameAtBirth || '') + (pr.LastNameCurrent && pr.LastNameCurrent !== pr.LastNameAtBirth ? ' (' + pr.LastNameCurrent + ')' : '');
    var yrs = wtYear(pr.BirthDate) || wtYear(pr.DeathDate) ? ' (' + (wtYear(pr.BirthDate) || '?') + '–' + (wtYear(pr.DeathDate) || '') + ')' : '';
    return nm.trim() + yrs + (pr.BirthLocation ? ', born in ' + pr.BirthLocation : '');
  }
  /* What to search WikiTree with, from the person's Sourcer data (file mode and list mode alike). */
  function whoFrom(sd, fallbackName) {
    sd = sd || {};
    var nm = sd.name || {}, parts = String(fallbackName || '').split(' ');
    function iso(d) {
      d = String(d || '').trim().replace(/^about\s+/i, 'ABT ').replace(/^before\s+/i, 'BEF ').replace(/^after\s+/i, 'AFT ');
      var w = GF.wtDate(d); return { iso: w.date || '', year: GF.year(w.date) };
    }
    var b = iso(sd.birth && sd.birth.date), dd = iso(sd.death && sd.death.date);
    return {
      given: nm.given || parts.slice(0, -1).join(' '), surname: nm.surname || parts.slice(-1).join(''), married: nm.married || [],
      gender: sd.gender === 'male' ? 'Male' : sd.gender === 'female' ? 'Female' : '',
      birthIso: b.iso, birthYear: b.year, deathIso: dd.iso, deathYear: dd.year,
      birthPlace: (sd.birth && sd.birth.place) || '', deathPlace: (sd.death && sd.death.place) || ''
    };
  }
  function placeWords(s) { return GF.norm(s).split(' ').filter(function (w) { return w.length > 3; }); }
  /* "Add person" button: opens WikiTree's Add page (Special:EditFamily) for the relative on WikiTree,
     the way the Headstone Photo Tool does, so WikiTree Sourcer's "Set Fields from Person Data" can fill it.
     EditFamily needs the relative's numeric profile Id, so one click makes one getProfile request
     (appId GEDCOMDesk). The new tab opens straight away, so the browser doesn't block it. */
  function editFamilyWho(addAs, sex) {
    if (addAs === 'parent') return sex === 'F' || sex === 'female' ? 'mother' : sex === 'M' || sex === 'male' ? 'father' : '';
    return { child: 'child', spouse: 'spouse', sibling: 'sibling' }[addAs] || '';
  }
  function addPersonButton(wtid, addAs, sex) {
    var who = editFamilyWho(addAs, sex);
    var label = who ? 'Add ' + who + ' of ' + wtid : 'Add person';
    return el('button', { type: 'button', class: 'btn btn-primary btn-sm', text: label + ' ↗', onclick: function () {
      var tab = window.open('about:blank', '_blank');
      var profileUrl = GF.WT.www + '/wiki/' + encodeURIComponent(wtid);
      wtApi({ action: 'getProfile', key: wtid, fields: 'Id,Name' }).then(function (res) {
        var pr = res && res[0] && res[0].profile;
        var url = pr && pr.Id && who ? GF.WT.www + '/index.php?title=Special:EditFamily&u=' + encodeURIComponent(pr.Id) + '&who=' + who : profileUrl;
        if (tab) tab.location.href = url; else window.open(url, '_blank');
      }).catch(function () { if (tab) tab.location.href = profileUrl; else window.open(profileUrl, '_blank'); });
    } });
  }

  function wtCheckBox(who, useId) {
    var box = el('div', { class: 'wtcheck' }, [el('div', { class: 'ct small', text: 'Check WikiTree' })]);
    var out = el('div', { class: 'small', 'aria-live': 'polite' });
    function show(list, total) {
      out.textContent = '';
      if (!list.length) { out.appendChild(el('div', { class: 'muted', text: 'WikiTree found nobody by that name and those dates.' })); return; }
      list.forEach(function (pr) {
        if (!pr.Name) { out.appendChild(el('div', { class: 'muted', text: 'A private profile that the WikiTree API doesn\'t show.' })); return; }
        out.appendChild(el('div', { class: 'wtres' }, [link(GF.WT.www + '/wiki/' + encodeURIComponent(pr.Name), pr.Name), ' ' + wtLine(pr) + ' ',
          useId ? el('button', { type: 'button', class: 'btn btn-secondary btn-sm', text: 'Use this ID', onclick: function () { useId(pr.Name); } }) : null]));
      });
      if (total > list.length) out.appendChild(el('div', { class: 'muted', text: 'Showing ' + list.length + ' of ' + total + '. Open WikiTree\'s own search to see the rest.' }));
    }
    function fail(err) { out.textContent = ''; out.appendChild(el('div', { class: 'warn', text: 'WikiTree couldn\'t be checked (' + err.message + '). ' + GF.reachHelp('This works on the Apps server only.') })); }
    var sb = el('button', { type: 'button', class: 'btn btn-secondary btn-sm', text: 'Search WikiTree for ' + (who.given.split(' ')[0] + ' ' + who.surname).trim(), onclick: function () {
      out.textContent = 'Searching WikiTree…';
      // Name, gender, and full dates go to WikiTree's search. Its results are then checked here:
      // anyone whose birth or death year is more than 5 years off is left out, and the rest are
      // sorted by how close the dates are and whether the places share words.
      var full = function (d) { return /^\d{4}-\d\d-\d\d$/.test(d || '') && !/-00/.test(d); };
      var q = { action: 'searchPerson', FirstName: who.given.split(' ')[0] || '', LastName: who.surname || '', fields: WT_FIELDS, limit: 50 };
      if (who.gender) q.Gender = who.gender;
      var late = who.birthYear > RV.LAST_BIRTH_YEAR;
      if (full(who.birthIso) && !late) q.BirthDate = who.birthIso;
      if (full(who.deathIso)) q.DeathDate = who.deathIso;
      if (q.BirthDate || q.DeathDate) q.dateSpread = 5;
      wtApi(q).then(function (res) {
        var r = (res && res[0]) || {}, all = r.matches || [], off = 0, priv = 0, liv = 0;
        var bw = placeWords(who.birthPlace), dw = placeWords(who.deathPlace);
        var kept = all.filter(function (m) {
          if (!m.Name) { priv++; return false; }
          if (RV.mayBeLiving(m)) { liv++; return false; }
          var by = parseInt(wtYear(m.BirthDate), 10), dy = parseInt(wtYear(m.DeathDate), 10);
          if ((who.birthYear && by && Math.abs(by - who.birthYear) > 5) || (who.deathYear && dy && Math.abs(dy - who.deathYear) > 5)) { off++; return false; }
          var sc = 0;
          if (who.birthYear && by) sc += 5 - Math.abs(by - who.birthYear); else sc -= 3;
          if (who.deathYear && dy) sc += 5 - Math.abs(dy - who.deathYear); else if (who.deathYear) sc -= 3;
          var mb = placeWords(m.BirthLocation), md = placeWords(m.DeathLocation);
          if (bw.some(function (w) { return mb.indexOf(w) >= 0; })) sc += 3;
          if (dw.some(function (w) { return md.indexOf(w) >= 0; })) sc += 3;
          m._sc = sc; return true;
        }).sort(function (a, b) { return b._sc - a._sc; }).slice(0, 10);
        show(kept, kept.length);
        var notes = [];
        if (late) notes.push('WikiTree doesn\'t search birth dates after ' + RV.LAST_BIRTH_YEAR + ', so this search used ' + (q.DeathDate ? 'the death date.' : 'only the name.'));
        if (off) notes.push(off + ' with a birth or death year more than 5 years off ' + (off === 1 ? 'was' : 'were') + ' left out.');
        if (priv) notes.push(priv + ' private profile' + (priv === 1 ? '' : 's') + ' that the API doesn\'t show.');
        if (liv) notes.push(liv + (liv === 1 ? ' result isn\'t' : ' results aren\'t') + ' shown because the person may be living.');
        if ((r.total || 0) > all.length) notes.push('WikiTree found ' + r.total + ' in all, and the closest 50 were checked. Open WikiTree\'s own search for the rest.');
        notes.forEach(function (t) { out.appendChild(el('div', { class: 'muted', text: t })); });
      }).catch(fail);
    } });
    var idIn = el('input', { type: 'text', placeholder: 'Surname-123', 'aria-label': 'WikiTree ID to check' });
    var ib = el('button', { type: 'button', class: 'btn btn-secondary btn-sm', text: 'Check this ID', onclick: function () {
      var id = cleanWtid(idIn.value.trim());
      if (!id) { out.textContent = 'Type a WikiTree ID in the form Surname-123.'; return; }
      out.textContent = 'Checking ' + id + '…';
      wtApi({ action: 'getProfile', key: id, fields: WT_FIELDS }).then(function (res) {
        var r = (res && res[0]) || {};
        if (!r.profile || !r.profile.Name) { out.textContent = ''; out.appendChild(el('div', { class: 'muted', text: r.status && r.status !== 0 ? 'WikiTree has no profile ' + id + '.' : id + ' is private, so the WikiTree API doesn\'t show its details.' })); return; }
        if (RV.mayBeLiving(r.profile)) { out.textContent = id + ' may be a living person, so it isn\'t shown.'; return; }
        show([r.profile], 1);
      }).catch(fail);
    } });
    var url = RV.ownSearch(who.given, who.surname, who.birthYear, who.deathYear);
    box.appendChild(el('div', { class: 'd-flex flex-wrap gap-2 align-items-center' }, [sb, link(url, 'Open WikiTree\'s own search')]));
    box.appendChild(el('div', { class: 'd-flex flex-wrap gap-2 align-items-center mt-2' }, [idIn, ib]));
    box.appendChild(out);
    return box;
  }

  function exportTSV() {
    var clean = function (v) { return String(v || '').replace(/[\t\r\n]+/g, ' '); };
    var head = ['Name', 'Birth date', 'Birth place', 'Death date', 'Death place', 'Add as', 'From WikiTree ID', 'FamilySearch ID', 'May be living'];
    return [head.join('\t')].concat(S.list.filter(function (p) { return p.status === 'missing'; }).map(function (p) {
      var a = p.firstAnchor;
      return [p.name, p.birthText, p.birthPlace, p.deathText, p.deathPlace, a ? a.addAs : '', a ? a.wtid : '', p.fsid, p.living ? 'yes' : ''].map(clean).join('\t');
    })).join('\n');
  }

  /* ---------- GEDCOM Desk sheet ---------- */
  var DESK_HEADERS = ['Work status', 'Claimed by', 'New WikiTree ID', 'Notes', 'Match', 'Name', 'Born', 'Birth place', 'Died', 'Death place', 'Add as', 'From profile', 'FamilySearch ID', 'May be living', 'Sources in GEDCOM', 'Fields to paste', 'Biography to paste', 'GEDCOM ID', 'Degrees', 'Sourcer data'];
  function deskPeople() {
    var inc = $('incPossible').checked;
    return S.list.filter(function (p) { return inDeg(p) && (p.status === 'missing' || (inc && p.status === 'possible')); });
  }
  /* Which WikiTree IDs are public, as the API answers without a sign-in. Kept only while the page is open. The sheet
     is about the real WikiTree, so the real API is asked, also from a test copy. One request for up to 100 IDs. */
  var pub = {}, CHECK_MAX = 100, REAL_API = 'https://api.wikitree.com/api.php';
  function checkPublic(ids) {
    return wtApi({ action: 'getPeople', keys: ids.join(','), fields: 'Id,Name,Privacy' }, REAL_API).then(function (res) {
      var r = GF.readPublic(res, ids); Object.keys(r).forEach(function (k) { pub[k] = r[k]; });
    });
  }
  function shareOf(p) { var dn = doneOf(p); return GF.shareable(p, pub, dn ? dn.wtid : ''); }
  // The CC7's focus person, unless that is the member making the list, who gives their own ID anyway
  function focusToCheck(who) { var f = focusId(); return f && f.toLowerCase() !== who.toLowerCase() ? f : ''; }
  function idsToCheck(who) {
    var seen = {}, out = [], f = focusToCheck(who);
    function add(id) { var k = id.toLowerCase(); if (!seen[k]) { seen[k] = 1; out.push(id); } }
    if (f && pub[f.toLowerCase()] === undefined) add(f);
    deskPeople().forEach(function (p) { shareOf(p).check.forEach(add); });
    return out;
  }
  function deskRows() {
    var out = { rows: [], missing: 0, possible: 0, leftOut: 0, noRelative: 0 };
    deskPeople().forEach(function (p) {
      var ok = shareOf(p), a = ok.anchor, dn = doneOf(p);
      if (ok.leaveOut) { out.leftOut++; return; }
      out[p.status]++;
      var hidden = p.status === 'missing' && !a && p.anchors.length;
      if (hidden) out.noRelative++;
      var from = p.status === 'missing' ? (a ? a.wtid : '') : ok.wtid;
      var addAs = p.status === 'missing' ? (a ? a.addAs + ' of' : 'needs a relative first') : 'check this profile';
      var others = ok.others.length ? 'The GEDCOM gives the WikiTree ID ' + ok.others.join(' and ') + '. Check it too.' : '';
      out.rows.push([dn ? 'Created' : 'Open', '', ok.doneId, [p.note, others, p.bapPlace ? 'The birth place is the baptism place.' : '', p.pre1500 ? PRE1500_TEXT + ' See Help:Pre-1500_Profiles.' : '', p.srcCheck && p.srcCheck.needsSource ? pre1700Text(p.srcCheck.treeOnly) + ' See Help:Reliable_Sources.' : ''].filter(Boolean).join(' '), LABEL[p.status], p.name, p.birthText, p.birthPlace || '', p.deathText, p.deathPlace || '', addAs, from, p.fsid, p.living ? 'yes' : '', p.sourceCount, p.copy, p.bio, p.key, p.deg == null ? '' : p.deg, JSON.stringify(p.sourcer)]);
    });
    return out;
  }
  // Google drops the #gid part when it sends someone through an account chooser,
  // so the tab is also named in the query, which survives the redirect.
  function tabUrl(u) {
    var m = /^(https:\/\/docs\.google\.com\/spreadsheets\/d\/[\w-]+)[^#]*#gid=(\d+)/.exec(String(u || ''));
    return m ? m[1] + '/edit?gid=' + m[2] + '#gid=' + m[2] : u;
  }
  function deskStatus(nodes) { var s = $('deskStatus'); s.textContent = ''; (Array.isArray(nodes) ? nodes : [nodes]).forEach(function (n) { s.appendChild(typeof n === 'string' ? document.createTextNode(n) : n); }); }
  function send() {
    if (!CFG.DESK_URL) { deskStatus('The GEDCOM Desk sheet isn\'t connected yet, so this button can\'t add a tab. Use "Spreadsheet of everyone missing" for now.'); return; }
    var who = $('who').value.trim();
    if (!who) { deskStatus('Add your WikiTree ID first, so the team knows who made this list.'); $('who').focus(); return; }
    try { localStorage.setItem('gedcomDeskWho', who); } catch (e) {}
    if (!deskPeople().length) { deskStatus('Nobody needs a profile in this list, so there is nothing to send.'); return; }
    checkThenSend(who, 0);
  }
  /* Up to 100 profiles are checked for each click (Project:WikiTree Apps). Nothing is sent until every ID is checked. */
  function checkThenSend(who, loaded) {
    var ids = idsToCheck(who), btn = $('sendBtn');
    if (!ids.length) { sendRows(who); return; }
    if (loaded >= CHECK_MAX) {
      btn.disabled = false;
      deskStatus([ids.length + ' more WikiTree ' + (ids.length === 1 ? 'ID' : 'IDs') + ' to check before the list can be sent. Nothing has been sent yet. ',
        el('button', { type: 'button', class: 'btn btn-secondary btn-sm', text: 'Check the next ' + Math.min(ids.length, CHECK_MAX), onclick: send })]);
      return;
    }
    var batch = ids.slice(0, CHECK_MAX - loaded);
    btn.disabled = true; deskStatus('Checking that ' + ids.length + ' WikiTree ' + (ids.length === 1 ? 'profile is' : 'profiles are') + ' public…');
    checkPublic(batch).then(function () { checkThenSend(who, loaded + batch.length); }).catch(function (err) {
      btn.disabled = false; deskStatus('GEDCOM Desk couldn\'t check which profiles are public (' + err.message + '), so nothing was sent. This works on the Apps server only. Try again in a minute.');
    });
  }
  function sendRows(who) {
    var made = deskRows(), btn = $('sendBtn'), left = [];
    if (made.leftOut) left.push(made.leftOut + (made.leftOut === 1 ? ' possible match was' : ' possible matches were') + ' left out because the WikiTree profile isn\'t public or wasn\'t found.');
    if (made.noRelative) left.push(made.noRelative + (made.noRelative === 1 ? ' person has' : ' people have') + ' no "From profile", because their relatives\' profiles aren\'t public or weren\'t found.');
    left = left.length ? ' ' + left.join(' ') : '';
    if (!made.rows.length) { btn.disabled = false; deskStatus('There is nothing to send.' + left); return; }
    var focus = focusId(), f = focusToCheck(who), hide = f && !pub[f.toLowerCase()];
    var tab = $('tabname').value.trim() || (focus + ' ' + today()), csv = S.csvName;
    // File names and tab names usually start with the focus person's ID
    if (hide) { tab = tab.split(focus).join('Work list'); csv = 'CC7 file'; focus = ''; left += ' The CC7 is for a profile that isn\'t public, so its WikiTree ID was left out too.'; }
    var payload = { action: 'create', tab: tab, focus: focus, createdBy: who, csv: csv, gedcom: S.gedName, missing: made.missing, possible: made.possible, headers: DESK_HEADERS, rows: made.rows };
    btn.disabled = true; deskStatus('Adding the work list to the sheet…');
    fetch(CFG.DESK_URL, { method: 'POST', body: JSON.stringify(payload) })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        btn.disabled = false;
        if (!res || !res.ok) { deskStatus('The sheet said no: ' + ((res && res.error) || 'unknown problem') + '.'); return; }
        deskStatus(['Added ' + res.rows + ' people to the work list "' + res.tab + '". ', el('a', { href: '#list=' + encodeURIComponent(res.tab), text: 'Open the work list', onclick: function (ev) { ev.preventDefault(); openWorkList(res.tab); } }), ' or ', link(tabUrl(res.url), 'see it in the sheet'), '.' + left]);
        loadLists();
      })
      .catch(function (err) { btn.disabled = false; deskStatus('The sheet couldn\'t be reached (' + err.message + '). Check your connection and try again.'); });
  }
  function loadLists() {
    var box = $('deskLists'); box.textContent = '';
    if (!CFG.DESK_URL) {
      if (CFG.SHEET_URL) box.appendChild(el('div', { class: 'muted' }, ['Work lists live in the ', link(CFG.SHEET_URL, 'GEDCOM Desk sheet'), '.']));
      return;
    }
    box.appendChild(el('div', { class: 'muted', text: 'Looking for work lists on the desk…' }));
    fetch(CFG.DESK_URL + '?action=list').then(function (r) { return r.json(); }).then(function (res) {
      box.textContent = '';
      box.appendChild(el('h2', { class: 'h5', text: 'Work lists already on the desk' }));
      if (!res || !res.ok || !res.lists || !res.lists.length) { box.appendChild(el('div', { class: 'muted', text: 'None yet. Load the two files below to make the first one.' })); return; }
      box.appendChild(el('p', { class: 'form-text mt-0', text: 'Click a list to work from it here. You don\'t need the files.' }));
      var ul = el('ul', { class: 'lists' });
      res.lists.slice(-15).reverse().forEach(function (l) {
        ul.appendChild(el('li', null, [el('a', { href: '#list=' + encodeURIComponent(l.tab), text: l.tab, onclick: function (ev) { ev.preventDefault(); openWorkList(l.tab); } }), ' by ' + l.createdBy + ', ' + l.created + ' (' + l.rows + ' people)']));
      });
      box.appendChild(ul);
    }).catch(function () { box.textContent = ''; box.appendChild(el('div', { class: 'muted' }, ['The work lists couldn\'t be loaded just now. ', CFG.SHEET_URL ? link(CFG.SHEET_URL, 'Open the GEDCOM Desk sheet') : '', '.'])); });
  }


  /* ---------- Working from a list on the desk ---------- */
  var W = { tab: '', headers: [], rows: [], filter: 'Open', query: '', sel: '', busy: false, sorts: [], colf: {} };
  function yearOf(t) { var m = /(\d{4})/.exec(t || ''); return m ? m[1] : ''; }
  var WCOLS = [['name', 'Name', '26%'], ['born', 'Born', '17%'], ['died', 'Died', '17%'], ['from', 'Add from', '17%'], ['deg', 'Degrees', '7%'], ['status', 'Work status', '16%']];
  function wDeg(r) { var v = wc(r, 'Degrees'); return /^\d+$/.test(v) ? parseInt(v, 10) : null; }
  function wInDeg(r) { var m = $('wlDeg').value; if (!m) return true; var d = wDeg(r); return d != null && d <= parseInt(m, 10); }
  var WKEY = {
    name: function (r) { var n = wc(r, 'Name').trim(), i = n.lastIndexOf(' '); return (i > 0 ? n.slice(i + 1) + ' ' + n.slice(0, i) : n).toLowerCase(); },
    born: function (r) { return yearOf(wc(r, 'Born')); },
    died: function (r) { return yearOf(wc(r, 'Died')); },
    from: function (r) { return wc(r, 'From profile').toLowerCase(); },
    status: function (r) { return String(WST.indexOf(wStatus(r))) + wc(r, 'Claimed by').toLowerCase(); },
    deg: function (r) { var d = wDeg(r); return d == null ? '' : ('00' + d).slice(-3); }
  };
  var WST = ['Open', 'Claimed', 'Created', 'Skip'];
  var WTEXT = {
    name: function (r) { return wc(r, 'Name'); },
    born: function (r) { return wc(r, 'Born') + ' ' + wc(r, 'Birth place'); },
    died: function (r) { return wc(r, 'Died') + ' ' + wc(r, 'Death place'); },
    from: function (r) { return wc(r, 'From profile') + ' ' + wc(r, 'Add as'); },
    deg: function (r) { var d = wDeg(r); return d == null ? '' : String(d); },
    status: function (r) { var st = wStatus(r); return (st === 'Created' ? 'Done' : st === 'Skip' ? 'Skipped' : st) + ' ' + wc(r, 'Claimed by') + ' ' + wc(r, 'New WikiTree ID'); }
  };
  var WNUM = { born: function (r) { var y = yearOf(wc(r, 'Born')); return y ? Number(y) : null; }, died: function (r) { var y = yearOf(wc(r, 'Died')); return y ? Number(y) : null; }, deg: function (r) { return wDeg(r); } };
  var WCHIP = { Open: 'missing', Claimed: 'possible', Created: 'done', Skip: 'skip' };
  function wc(r, h) { var i = W.headers.indexOf(h); return i < 0 ? '' : (r[i] || ''); }
  function wSet(r, h, v) { var i = W.headers.indexOf(h); if (i >= 0) r[i] = v; }
  function wStatus(r) { var s = wc(r, 'Work status'); return WST.indexOf(s) >= 0 ? s : 'Open'; }
  function wWho() { var v = $('wlWho').value.trim(); try { localStorage.setItem('gedcomDeskWho', v); } catch (e) {} $('who').value = v; return v; }
  function wMsg(nodes, red) { var m = $('wlMsg'); m.textContent = ''; m.className = 'mt-2' + (red ? ' status red' : ''); (Array.isArray(nodes) ? nodes : [nodes]).forEach(function (n) { if (n != null) m.appendChild(typeof n === 'string' ? document.createTextNode(n) : n); }); }
  function setMode(list) {
    $('wlMode').hidden = !list; $('fileMode').hidden = !!list; $('deskListsBox').hidden = !!list;
    showError('');
    // Only the person on screen may carry Sourcer data, so Sourcer reads the right one.
    var old = list ? $('detail') : $('wlDetail');
    if (old) old.textContent = '';
    if (!list) render();
  }
  /* The two modes: "compare" (Compare with WikiTree, in compare.js) and "shared" (Shared work, in this file).
     Only the mode on screen may hold a person's Sourcer data, so Sourcer never reads a hidden person. */
  var MODE_KEY = 'gedcomDeskMode', listsLoaded = false;
  function showMode(mode) {
    var shared = mode === 'shared';
    $('sharedMode').hidden = !shared; $('cmpMode').hidden = shared;
    $('modeShared').setAttribute('aria-pressed', shared ? 'true' : 'false');
    $('modeCompare').setAttribute('aria-pressed', shared ? 'false' : 'true');
    try { localStorage.setItem(MODE_KEY, shared ? 'shared' : 'compare'); } catch (e) {}
    showError('');
    if (!shared) {
      $('detail').textContent = ''; $('wlDetail').textContent = '';
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      if (UI.onShow) UI.onShow();
      return;
    }
    if (!listsLoaded) { listsLoaded = true; loadLists(); }
    if ($('wlMode').hidden) render(); else if (!$('wlBody').hidden) wRender();
  }
  function openWorkList(tab, keepSel) {
    if (!CFG.DESK_URL) return;
    showMode('shared');
    $('deskNote').hidden = true;
    setMode(true);
    try { history.replaceState(null, '', '#list=' + encodeURIComponent(tab)); } catch (e) {}
    W.tab = tab; if (!keepSel) { W.sel = ''; W.query = ''; $('wlQ').value = ''; W.colf = {}; W.sorts = []; var ofr = document.querySelector('#wlHead') && document.querySelector('#wlHead').parentNode.querySelector('tr.colfilters'); if (ofr) ofr.remove(); }
    $('wlTitle').textContent = tab; $('wlSub').textContent = '';
    $('wlBody').hidden = true; wMsg('Opening the work list…');
    $('wlWho').value = $('who').value;
    fetch(CFG.DESK_URL + '?action=open&tab=' + encodeURIComponent(tab)).then(function (r) { return r.json(); }).then(function (res) {
      if (res && res.ok && res.headers) {
        W.headers = res.headers; W.rows = res.rows || [];
        var cLiv = W.headers.indexOf('May be living');
        W.nLiving = 0;
        if (cLiv >= 0) W.rows = W.rows.filter(function (r) { if (String(r[cLiv]).toLowerCase() === 'yes') { W.nLiving++; return false; } return true; });
        if (W.headers.indexOf('GEDCOM ID') < 0) { wMsg('This tab doesn\'t look like a GEDCOM Desk work list.', true); return; }
        var ds = $('wlDeg'), has = W.headers.indexOf('Degrees') >= 0;
        W.hasDeg = has; ds.hidden = !has; ds.textContent = '';
        ds.appendChild(el('option', { value: '', text: 'Any distance' }));
        for (var k = 1; k <= 10; k++) ds.appendChild(el('option', { value: String(k), text: 'Within ' + k + ' degree' + (k === 1 ? '' : 's') }));
        wMsg(''); $('wlBody').hidden = false; wRender(); return;
      }
      if (res && res.ok && res.lists) wMsg('The sheet\'s script needs the new version before lists can open here. See "Updating the sheet\'s script" in SETUP.txt.', true);
      else wMsg('The work list couldn\'t be opened: ' + ((res && res.error) || 'unknown problem') + '.', true);
    }).catch(function (err) { wMsg('The sheet couldn\'t be reached (' + err.message + '). Check your connection and try again.', true); });
  }
  function wFiltered() {
    var q = W.query.toLowerCase().trim();
    var out = W.rows.filter(function (r) {
      if (!wInDeg(r)) return false;
      if (W.filter !== 'All' && wStatus(r) !== W.filter) return false;
      return !q || (wc(r, 'Name') + ' ' + wc(r, 'Birth place') + ' ' + wc(r, 'Death place') + ' ' + wc(r, 'From profile') + ' ' + wc(r, 'Claimed by')).toLowerCase().indexOf(q) >= 0;
    });
    out = out.filter(function (r) {
      for (var k in W.colf) { if (W.colf[k] && WTEXT[k] && !colMatch(WTEXT[k](r), WNUM[k] ? WNUM[k](r) : null, W.colf[k])) return false; }
      return true;
    });
    out = sortRows(out, W.sorts, WKEY, function (a, b) { return WKEY.name(a) < WKEY.name(b) ? -1 : 1; });
    return out;
  }
  function wRender() {
    if ($('sharedMode').hidden) return;
    var counts = { Open: 0, Claimed: 0, Created: 0, Skip: 0 };
    W.rows.forEach(function (r) { if (wInDeg(r)) counts[wStatus(r)]++; });
    var shown = counts.Open + counts.Claimed + counts.Created + counts.Skip;
    $('wlSub').textContent = shown + (shown === W.rows.length ? '' : ' of ' + W.rows.length) + ' people: ' + counts.Open + ' open, ' + counts.Claimed + ' claimed, ' + counts.Created + ' created, and ' + counts.Skip + ' skipped.';
    var tabs = $('wlTabs'); tabs.textContent = '';
    [['Open', 'Open'], ['Claimed', 'Claimed'], ['Created', 'Done'], ['Skip', 'Skipped'], ['All', 'Everyone']].forEach(function (t) {
      var n = t[0] === 'All' ? counts.Open + counts.Claimed + counts.Created + counts.Skip : counts[t[0]];
      tabs.appendChild(el('button', { type: 'button', class: 'btn btn-sm tab', 'aria-pressed': W.filter === t[0] ? 'true' : 'false', text: t[1] + ' (' + n + ')', onclick: function () { W.filter = t[0]; wRender(); } }));
    });
    var cols = WCOLS.filter(function (c) { return c[0] !== 'deg' || W.hasDeg; });
    drawHead($('wlHead'), cols, W, wRender, $('wlSortNote'));
    var rows = wFiltered(), LIMIT = 300, tb = $('wlRows'); tb.textContent = '';
    rows.slice(0, LIMIT).forEach(function (r) {
      var id = wc(r, 'GEDCOM ID'), st = wStatus(r), by = wc(r, 'Claimed by'), nw = wc(r, 'New WikiTree ID');
      tb.appendChild(el('tr', { class: (id === W.sel ? 'sel ' : '') + (st === 'Created' || st === 'Skip' ? 'done' : '') }, [
        el('td', null, [el('button', { type: 'button', class: 'pick', text: wc(r, 'Name'), onclick: function () { W.sel = id; wRender(); toCard('wlDetail'); } })]),
        el('td', null, [el('div', { text: wc(r, 'Born') }), el('div', { class: 'sub', text: wc(r, 'Birth place') })]),
        el('td', null, [el('div', { text: wc(r, 'Died') }), el('div', { class: 'sub', text: wc(r, 'Death place') })]),
        el('td', null, [el('div', { text: wc(r, 'From profile') }), el('div', { class: 'sub', text: wc(r, 'Add as') })]),
        W.hasDeg ? el('td', { class: 'mono' }, [wDeg(r) == null ? '' : String(wDeg(r))]) : null,
        el('td', null, [el('span', { class: 'chip ' + WCHIP[st], text: st === 'Created' ? '✓ Done' : st }), (by || nw) ? el('div', { class: 'sub', text: [by, nw].filter(Boolean).join(', ') }) : null])
      ]));
    });
    var wln = $('wlLiving'); wln.textContent = ''; wln.hidden = !W.nLiving; if (W.nLiving) wln.appendChild(livingNote(W.nLiving));
    $('wlNote').textContent = (rows.length > LIMIT ? 'Showing the first ' + LIMIT + ' of ' + rows.length + '. Search to narrow the list.' : (rows.length ? rows.length + ' shown.' : 'Nobody here.')) +
      (W.hasDeg ? '' : ' This list was made before GEDCOM Desk counted degrees, so it has none. To work by distance, load a new CC7 and the GEDCOM above and send a new list.');
    wDetail();
  }
  function wSave(r, status, by, wtid) {
    if (W.busy) return;
    W.busy = true;
    var payload = { action: 'update', tab: W.tab, gedcomId: wc(r, 'GEDCOM ID'), status: status, claimedBy: by, newWtid: wtid };
    wMsg('Saving to the sheet…');
    fetch(CFG.DESK_URL, { method: 'POST', body: JSON.stringify(payload) }).then(function (x) { return x.json(); }).then(function (res) {
      W.busy = false;
      if (res && res.ok) {
        if (res.row && res.row.length === W.headers.length) for (var i = 0; i < res.row.length; i++) r[i] = res.row[i];
        else { wSet(r, 'Work status', status); wSet(r, 'Claimed by', by); wSet(r, 'New WikiTree ID', wtid); }
        wMsg('Saved. Everyone who opens this list now sees it.'); wRender(); return;
      }
      if (res && res.error === 'unknown action') wMsg('The sheet\'s script needs the new version before changes can be saved here. See "Updating the sheet\'s script" in SETUP.txt.', true);
      else wMsg('The sheet didn\'t save it: ' + ((res && res.error) || 'unknown problem') + '.', true);
    }).catch(function (err) { W.busy = false; wMsg('The sheet couldn\'t be reached (' + err.message + '). Nothing was saved.', true); });
  }
  function wDetail() {
    var d = $('wlDetail'), r = null;
    W.rows.forEach(function (x) { if (wc(x, 'GEDCOM ID') === W.sel) r = x; });
    d.textContent = '';
    if (!r) { d.appendChild(el('div', { class: 'muted', text: 'Pick a name in the list to see where to add them, claim them, and mark them done.' })); return; }
    var sd = wc(r, 'Sourcer data');
    if (sd) {
      try {
        JSON.parse(sd);
        var data = document.createElement('script');
        data.type = 'application/json'; data.id = 'gedcom-desk-person-data';
        data.textContent = sd.replace(/</g, '\\u003c');
        d.appendChild(data);
      } catch (e) { sd = ''; }
    }
    var st = wStatus(r), by = wc(r, 'Claimed by'), nw = wc(r, 'New WikiTree ID');
    d.appendChild(el('h2', { text: wc(r, 'Name') }));
    d.appendChild(el('div', null, [el('span', { class: 'chip ' + WCHIP[st], text: st === 'Created' ? '✓ Done' : st }), by ? ' ' + (st === 'Open' ? '' : 'by ' + by) : null, nw ? ' as ' : null, nw ? link(GF.WT.www + '/wiki/' + encodeURIComponent(nw), nw) : null]));
    if (wc(r, 'May be living') === 'yes') d.appendChild(el('div', { class: 'warn', text: 'No death is recorded and the birth is less than ' + GF.LIVING_YEARS + ' years ago, so this person may be living. Check WikiTree\'s privacy rules before adding them.' }));

    var box = el('div', { class: 'donebox' }), me = wWho;
    if (st === 'Open') {
      box.appendChild(el('button', { type: 'button', class: 'btn btn-primary btn-sm', text: 'Claim', onclick: function () { var w = me(); if (!w) { wMsg('Add your WikiTree ID at the top first, so the team knows who claimed this person.', true); $('wlWho').focus(); return; } wSave(r, 'Claimed', w, nw); } }));
    }
    if (st === 'Open' || st === 'Claimed') {
      box.appendChild(el('label', { for: 'wlNew', class: 'ct small', text: 'New WikiTree ID' }));
      var inp = el('input', { id: 'wlNew', type: 'text', placeholder: 'Surname-123' }); inp.value = nw;
      box.appendChild(inp);
      box.appendChild(el('button', { type: 'button', class: 'btn btn-secondary btn-sm', text: 'Mark as done', onclick: function () {
        var raw = inp.value.trim(), w = cleanWtid(raw);
        if (raw && !w) { wMsg('That doesn\'t look like a WikiTree ID. Use the form Surname-123, or leave it blank.', true); return; }
        if (!w || w === nw || pub[w.toLowerCase()]) { wSave(r, 'Created', by || me(), w); return; }
        if (W.busy) return;
        // Everyone with the list can see this ID, so it is checked first (one request)
        W.busy = true; wMsg('Checking that ' + w + ' is public…');
        checkPublic([w]).then(function () {
          W.busy = false;
          if (pub[w.toLowerCase()]) { wSave(r, 'Created', by || me(), w); return; }
          delete pub[w.toLowerCase()]; // a new profile can take a moment to reach the API
          wMsg(w + ' isn\'t a public profile, or WikiTree\'s API doesn\'t have it yet. Nothing was saved. If you just made it, try again in a minute. If it\'s private, leave the ID blank and click Mark as done.', true);
        }).catch(function (err) { W.busy = false; wMsg('The WikiTree ID couldn\'t be checked (' + err.message + '). Nothing was saved. Try again in a minute, or leave the ID blank.', true); });
      } }));
      box.appendChild(el('button', { type: 'button', class: 'btn btn-secondary btn-sm', text: 'Skip', onclick: function () { wSave(r, 'Skip', by || me(), nw); } }));
    }
    if (st === 'Claimed') box.insertBefore(el('div', { class: 'w-100' }, [el('span', { class: 'chip possible', text: 'Claimed' }), ' by ' + (by || 'someone')]), box.firstChild);
    if (st !== 'Open') box.appendChild(el('button', { type: 'button', class: 'btn btn-secondary btn-sm', text: st === 'Claimed' ? 'Release' : 'Reopen', onclick: function () { wSave(r, 'Open', '', st === 'Created' ? nw : ''); } }));
    d.appendChild(box);
    var sdObj = null; try { sdObj = sd ? JSON.parse(sd) : null; } catch (e) {}
    d.appendChild(wtCheckBox(whoFrom(sdObj, wc(r, 'Name')),
      $('wlNew') ? function (id) { $('wlNew').value = id; $('wlNew').focus(); } : null));

    var from = wc(r, 'From profile'), addAs = wc(r, 'Add as');
    var fb = el('div', null, [el('div', { class: 'ct small', text: 'Add from' })]);
    if (from && addAs && addAs !== 'check this profile') fb.appendChild(el('div', { class: 'd-flex flex-wrap gap-2 align-items-center' }, [link(GF.WT.www + '/wiki/' + encodeURIComponent(from), from), addPersonButton(from, addAs.replace(/ of$/, ''), sdObj && sdObj.gender)]));
    else if (from) fb.appendChild(el('div', null, ['Check this profile first: ', link(GF.WT.www + '/wiki/' + encodeURIComponent(from), from)]));
    else fb.appendChild(el('div', { class: 'muted', text: addAs === 'needs a relative first' ? 'No close relative with a public WikiTree profile was found. Add a parent, spouse, or child first.' : 'No profile was named.' }));
    d.appendChild(fb);
    if (sd) d.appendChild(el('div', { class: 'soft2', text: 'With this person open, click WikiTree Sourcer and choose Save Person Data. Then, on the Add page on WikiTree, choose Set Fields from Person Data.' }));
    else d.appendChild(el('div', { class: 'muted', text: 'This list was made before version 1.3.0, so WikiTree Sourcer can\'t read it. Paste the fields below, or make the list again to use Sourcer.' }));
    var fs = wc(r, 'FamilySearch ID');
    if (fs) d.appendChild(el('div', { class: 'muted' }, ['FamilySearch ID ' + fs + ': ', link('https://www.familysearch.org/tree/person/details/' + encodeURIComponent(fs), 'open it on FamilySearch'), '.']));
    function ta(id, label, val, h) {
      if (!val) return;
      d.appendChild(el('label', { for: id, class: 'ct small', text: label }));
      var t = el('textarea', { id: id, readonly: 'readonly', style: 'height:' + h + 'px', onfocus: function (e) { e.target.select(); } });
      t.value = val; d.appendChild(t); fitArea(t);
    }
    ta('wlFields', 'Fields to paste', wc(r, 'Fields to paste'), 150);
    ta('wlBio', 'Biography and sources to paste', wc(r, 'Biography to paste'), 200);
    var n = wc(r, 'Sources in GEDCOM');
    d.appendChild(el('div', { class: 'muted', text: n && n !== '0' ? n + ' source' + (n === '1' ? '' : 's') + ' came from the GEDCOM. Check each one before saving.' : 'The GEDCOM has no sources for this person, so add at least one before saving.' }));
    if (wc(r, 'Notes')) d.appendChild(el('div', null, [el('div', { class: 'ct small', text: 'Notes in the sheet' }), el('div', { text: wc(r, 'Notes') })]));
  }
  $('wlDelete').addEventListener('click', function () {
    var tab = W.tab; if (!tab || W.busy) return;
    if (!window.confirm('Delete the work list "' + tab + '" for everyone? Its tab is removed from the shared sheet. The sheet\'s version history can still bring it back.')) return;
    W.busy = true; wMsg('Deleting the work list…');
    fetch(CFG.DESK_URL, { method: 'POST', body: JSON.stringify({ action: 'delete', tab: tab }) })
      .then(function (r) { return r.json(); }).then(function (res) {
        W.busy = false;
        if (res && res.ok) { setMode(false); try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} loadLists(); var n = $('deskNote'); n.textContent = 'The work list "' + tab + '" was deleted.'; n.hidden = false; return; }
        if (res && res.error === 'unknown action') wMsg('The sheet\'s script needs the new version before lists can be deleted here. See "Updating the sheet\'s script" in SETUP.txt.', true);
        else wMsg('The work list wasn\'t deleted: ' + ((res && res.error) || 'unknown problem') + '.', true);
      }).catch(function (err) { W.busy = false; wMsg('The sheet couldn\'t be reached (' + err.message + '). Nothing was deleted.', true); });
  });
  $('wlBack').addEventListener('click', function () { setMode(false); try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} loadLists(); });
  $('wlDeg').addEventListener('change', wRender);
  $('degMax').addEventListener('change', function () { render(); });
  $('degFrom').addEventListener('change', function (e) { e.target.dataset.touched = '1'; if (S.list) { computeDegrees(); render(); } });
  $('wlQ').addEventListener('input', function (e) { W.query = e.target.value; wRender(); });
  $('wlWho').addEventListener('change', wWho);

  $('csvfile').addEventListener('change', function (e) { readFile(e.target, 'csv'); });
  $('gedfile').addEventListener('change', function (e) { readFile(e.target, 'ged'); });
  $('q').addEventListener('input', function (e) { S.query = e.target.value; render(); });
  $('exportBtn').addEventListener('click', function () { S.showExport = !S.showExport; render(); });
  $('exp').addEventListener('focus', function (e) { e.target.select(); });
  $('tabname').addEventListener('input', function (e) { e.target.dataset.touched = '1'; });
  $('sendBtn').addEventListener('click', send);
  try { $('who').value = localStorage.getItem('gedcomDeskWho') || ''; } catch (e) {}
  $('Version').textContent = 'GEDCOM Desk v' + (CFG.VERSION || '') + (CFG.RELEASED ? ' (' + CFG.RELEASED + ')' : '');
  $('siteNote').hidden = !GF.WT.dev;
  $('modeCompare').addEventListener('click', function () { showMode('compare'); });
  $('modeShared').addEventListener('click', function () { showMode('shared'); });
  $('cmpGed').addEventListener('change', function (e) { readFile(e.target, 'ged'); });
  var hm = /^#list=(.+)$/.exec(location.hash || ''), lastMode = '';
  try { lastMode = localStorage.getItem(MODE_KEY) || ''; } catch (e) {}
  if (hm) { try { openWorkList(decodeURIComponent(hm[1])); } catch (e) {} }
  else showMode(lastMode === 'shared' ? 'shared' : 'compare');
})();
