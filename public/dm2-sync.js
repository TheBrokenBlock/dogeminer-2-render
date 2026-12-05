/* Dogeminer 2 self-host: optional account + cloud save sync.
   Sign-in is NOT required to play. The game saves locally in localStorage
   under these keys (found in the game bundles — see README):
     dogeminer2020 (full game, current), dogeminer2017 (legacy),
     dogeminer_demo2020, dogeminer_demo_full2020, dm2SteamSaveSlot (slot selector)
   Values are the game's own LZString-compressed save strings — we sync them verbatim. */
(function () {
  var SAVE_KEYS = ['dogeminer2020', 'dogeminer2017', 'dogeminer_demo2020', 'dogeminer_demo_full2020', 'dm2SteamSaveSlot'];
  var $ = function (id) { return document.getElementById(id); };
  function localSave() {
    var keys = {}, any = false;
    SAVE_KEYS.forEach(function (k) { var v = null; try { v = localStorage.getItem(k); } catch (e) {} if (v !== null) { keys[k] = v; any = true; } });
    return any ? { keys: keys, updatedAt: Date.now() } : null;
  }
  function applySave(save) {
    SAVE_KEYS.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    Object.keys(save.keys || {}).forEach(function (k) { try { localStorage.setItem(k, save.keys[k]); } catch (e) {} });
  }
  function sameSave(a, b) { return JSON.stringify((a && a.keys) || null) === JSON.stringify((b && b.keys) || null); }
  function api(path, opts) {
    return fetch(path, Object.assign({ headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin' }, opts || {})).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status)); return j; });
    });
  }
  function setStatus(msg) { var el = $('dm2-status'); if (el) el.textContent = msg; }
  function show(el, on) { if (el) el.style.display = on ? '' : 'none'; }

  function refresh() {
    return api('/api/auth/me').then(function (me) {
      var signed = !!me.username;
      show($('dm2-signedout'), !signed); show($('dm2-signedin'), signed);
      if (signed) { $('dm2-username').textContent = me.username; setStatus('Signed in as ' + me.username + '.'); }
      else setStatus('Not signed in. The game plays and saves locally just fine.');
      return signed;
    }).catch(function () { setStatus('Account server not reachable — playing locally only.'); });
  }

  function checkConflict() {
    var local = localSave();
    return api('/api/save').then(function (res) {
      var cloud = res.save;
      show($('dm2-conflict'), false); show($('dm2-loadcloud'), false); show($('dm2-uploadlocal'), false);
      if (local && cloud && !sameSave(local, cloud)) { show($('dm2-conflict'), true); setStatus('You have a local save AND a different cloud save. Choose which one to keep — nothing is overwritten until you pick.'); }
      else if (!local && cloud) { show($('dm2-loadcloud'), true); setStatus('No local save here, but a cloud save exists.'); }
      else if (local && !cloud) { show($('dm2-uploadlocal'), true); setStatus('You have a local save that is not in the cloud yet.'); }
      else if (local && cloud) setStatus('Local and cloud saves match. You are synced.');
    });
  }

  function wire() {
    if (!$('dm2-account')) return;
    $('dm2-login-btn').addEventListener('click', function () {
      api('/api/auth/login', { method: 'POST', body: JSON.stringify({ username: $('dm2-user').value.trim(), password: $('dm2-pass').value }) })
        .then(function () { return refresh(); }).then(checkConflict)
        .catch(function (e) { setStatus('Sign-in failed: ' + e.message); });
    });
    $('dm2-signup-btn').addEventListener('click', function () {
      api('/api/auth/signup', { method: 'POST', body: JSON.stringify({ username: $('dm2-user').value.trim(), password: $('dm2-pass').value }) })
        .then(function () { return refresh(); }).then(checkConflict)
        .catch(function (e) { setStatus('Sign-up failed: ' + e.message); });
    });
    $('dm2-logout-btn').addEventListener('click', function () {
      api('/api/auth/logout', { method: 'POST', body: '{}' }).then(refresh).catch(function () {});
    });
    $('dm2-keep-local').addEventListener('click', function () {
      var local = localSave(); if (!local) return;
      api('/api/save', { method: 'PUT', body: JSON.stringify(local) }).then(function () { setStatus('Local save uploaded — cloud overwritten with your current save.'); return checkConflict(); })
        .catch(function (e) { setStatus('Upload failed: ' + e.message); });
    });
    $('dm2-keep-cloud').addEventListener('click', function () {
      api('/api/save').then(function (res) { if (res.save) { applySave(res.save); setStatus('Cloud save applied — reloading the game…'); setTimeout(function () { location.reload(); }, 600); } })
        .catch(function (e) { setStatus('Load failed: ' + e.message); });
    });
    $('dm2-loadcloud-btn').addEventListener('click', function () { $('dm2-keep-cloud').click(); });
    $('dm2-uploadlocal-btn').addEventListener('click', function () { $('dm2-keep-local').click(); });
    $('dm2-sync-btn').addEventListener('click', checkConflict);
    refresh();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
