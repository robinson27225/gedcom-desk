/* GEDCOM Desk: signing in with WikiTree, for Compare with WikiTree.
   This follows authentication.md in the WikiTree API documentation. The member signs in at
   api.wikitree.com (or the development site, in the test folder), which sends them back here with a one-time code. GEDCOM Desk never sees a password.
   Only the member's user ID and WikiTree ID are kept, in this browser. Their level, Honor Code, and
   certifications are asked for each time and never stored.

   Requests: 2 after signing in (confirm the code, then getUserInfo), and the same number each
   time the page opens while signed in (check the sign-in, then getUserInfo). Signing out is 1.
   These requests carry the sign-in, and so do the searches in Compare with WikiTree while someone is signed
   in, so WikiTree can include private profiles that member may see. Shared work's requests never do,
   except on the development site, where the browser needs the same setting to add that site's password. */
(function () {
  var API = GF.WT.api, KEY = 'gedcomDeskUser' + (GF.WT.dev ? 'Dev' : ''), TKEY = 'gedcomDeskTryAs', CFG = window.DESK_CONFIG || {};
  function as(level, honor, pre1700, pre1500) { return { level: level, honor: honor, pre1700: pre1700, pre1500: pre1500 }; }
  var AS = {
    guest: as('guest', false, false, false), family: as('family', false, false, false), genealogist: as('family', true, false, false),
    pre1700: as('family', true, true, false), pre1500: as('family', true, true, true), unknown: as(null, null, null, null)
  };
  var M = window.GDM = {
    user: null, info: null, busy: false, err: '', onChange: function () {},
    // The menu for testing each level. Never in the live folder, whatever config.js says.
    testing: CFG.TEST_LEVELS === true && !/\/gedcom-desk\//.test(location.pathname), test: '',
    TESTS: [['', 'My real account'], ['guest', 'Guest Member'], ['family', 'Family Member, Honor Code not signed'], ['genealogist', 'Family Member, Honor Code signed'], ['pre1700', 'Pre-1700 certified'], ['pre1500', 'Pre-1500 certified'], ['unknown', 'Level not known']],
    member: function () { return M.test ? AS[M.test] : M.user ? M.info || AS.unknown : null; },
    setTest: function (v) { M.test = AS[v] ? v : ''; try { sessionStorage.setItem(TKEY, M.test); } catch (e) {} M.onChange(); }
  };
  if (M.testing) { try { var t = sessionStorage.getItem(TKEY); if (AS[t]) M.test = t; } catch (e) {} }

  function post(q) {
    q.appId = 'GEDCOMDesk';
    return fetch(API, { method: 'POST', credentials: 'include', body: new URLSearchParams(q) }).then(function (r) { if (!r.ok) throw new Error('WikiTree answered ' + r.status); return r.json(); });
  }
  M.post = post;
  function keep(u) { M.user = u; try { if (u) localStorage.setItem(KEY, JSON.stringify(u)); else localStorage.removeItem(KEY); } catch (e) {} }
  // The member's level, Honor Code, and certifications. Without them the member stays signed in, but can't add people.
  function loadInfo() {
    var u = M.user, why = '';
    return post({ action: 'getUserInfo' }).then(function (res) { return RV.readMember(res, u); }, function (err) { why = ' (' + err.message + ')'; return AS.unknown; }).then(function (info) {
      if (M.user !== u) return;
      M.info = info;
      if (!info.level) M.err = 'You\'re signed in, but WikiTree didn\'t send your member level' + why + '. You can search and review, but adding is off.';
    });
  }
  function run(job) {
    M.busy = true;
    job.catch(function (err) { M.err = 'Your WikiTree sign-in couldn\'t be checked (' + err.message + '). ' + GF.reachHelp('Signing in works on the Apps server only.'); }).then(function () { M.busy = false; M.onChange(); });
  }
  M.signIn = function () {
    var f = document.createElement('form'); f.method = 'POST'; f.action = API;
    [['action', 'clientLogin'], ['returnURL', location.origin + location.pathname], ['appId', 'GEDCOMDesk']].forEach(function (x) { var i = document.createElement('input'); i.type = 'hidden'; i.name = x[0]; i.value = x[1]; f.appendChild(i); });
    document.body.appendChild(f); f.submit();
  };
  M.signOut = function () {
    keep(null); M.info = null; M.err = '';
    run(post({ action: 'clientLogin', doLogout: 1 })); M.onChange();
  };

  var code = new URLSearchParams(location.search).get('authcode'), old = null;
  try { old = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  if (code) {
    // Take the one-time code out of the address bar straight away
    history.replaceState(null, '', location.pathname);
    run(post({ action: 'clientLogin', authcode: code }).then(function (r) {
      var c = (r && r.clientLogin) || {};
      if (c.result !== 'Success' || !c.username) { keep(null); M.err = 'WikiTree didn\'t confirm the sign-in. Try signing in again.'; return; }
      keep({ id: c.userid, name: c.username }); return loadInfo();
    }));
  } else if (old && old.id && old.name) {
    run(post({ action: 'clientLogin', checkLogin: old.id }).then(function (r) {
      if (((r && r.clientLogin) || {}).result !== 'ok') { keep(null); return; }
      M.user = old; return loadInfo();
    }));
  }
})();
