/* GEDCOM Desk: signing in with WikiTree, for Compare with WikiTree.
   This follows authentication.md in the WikiTree API documentation. The member signs in at
   api.wikitree.com, which sends them back here with a one-time code. GEDCOM Desk never sees a password.
   Only the member's user ID and WikiTree ID are kept, in this browser.

   Requests: 2 after signing in (confirm the code, read the member's own profile), and the same number each
   time the page opens while signed in (check the sign-in, read the profile). Signing out is 1.
   These requests carry the sign-in, and so do the searches in Compare with WikiTree while someone is signed
   in, so WikiTree can include private profiles that member may see. Shared work's requests never do. */
(function () {
  var API = 'https://api.wikitree.com/api.php', KEY = 'gedcomDeskUser', TKEY = 'gedcomDeskTryAs', CFG = window.DESK_CONFIG || {};
  var known = { level: 'family', pre1700: false, pre1500: false };
  function as(o) { var r = {}; Object.keys(known).forEach(function (k) { r[k] = k in o ? o[k] : known[k]; }); return r; }
  var AS = {
    guest: as({ level: 'guest' }), family: as({}), genealogist: as({ level: 'genealogist' }),
    pre1700: as({ level: 'genealogist', pre1700: true }), pre1500: as({ level: 'genealogist', pre1700: true, pre1500: true }),
    unknown: { level: null, pre1700: null, pre1500: null }
  };
  var M = window.GDM = {
    user: null, info: null, busy: false, err: '', onChange: function () {},
    // The menu for testing each level. Never in the live folder, whatever config.js says.
    testing: CFG.TEST_LEVELS === true && !/\/gedcom-desk\//.test(location.pathname), test: '',
    TESTS: [['', 'My real account'], ['guest', 'Guest Member'], ['family', 'Family Member'], ['genealogist', 'Wiki Genealogist'], ['pre1700', 'Pre-1700 certified'], ['pre1500', 'Pre-1500 certified'], ['unknown', 'Level not known']],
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
  function loadInfo() {
    var F = RV.MEMBER_FIELDS;
    return post({ action: 'getProfile', key: M.user.name, fields: ['Id', 'Name', F.level, F.pre1700, F.pre1500].join(',') }).then(function (res) { M.info = RV.readMember(res && res[0] && res[0].profile); });
  }
  function run(job) {
    M.busy = true;
    job.catch(function (err) { M.err = 'Your WikiTree sign-in couldn\'t be checked (' + err.message + '). Signing in works on the Apps server only.'; }).then(function () { M.busy = false; M.onChange(); });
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
