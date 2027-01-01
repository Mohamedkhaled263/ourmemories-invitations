/* Document model for one invitation.
   One invitation = one JSON document. It is the only thing the editor writes and
   the only thing the renderer reads. Three places, in this order of authority:
     the link (#d=...), this phone (localStorage), the file she exported. */
(function (global) {
  'use strict';

  var VER = '1';

  /* ---------- base64url over UTF-8 ---------- */
  function bytesToB64(bytes) {
    var s = '', i, n = bytes.length;
    for (i = 0; i < n; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64ToBytes(b64) {
    var s = b64.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s), out = new Uint8Array(bin.length), i;
    for (i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function utf8Bytes(str) { return new TextEncoder().encode(str); }
  function utf8Text(bytes) { return new TextDecoder().decode(bytes); }

  function hasStreams() {
    return typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
  }
  function pipe(bytes, stream) {
    var cs = new Blob([bytes]).stream().pipeThrough(stream);
    return new Response(cs).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }

  /* ---------- encode / decode the whole document into a URL fragment ---------- */
  function encode(doc) {
    var json = JSON.stringify(doc);
    var raw = utf8Bytes(json);
    if (!hasStreams()) return Promise.resolve(VER + 'j.' + bytesToB64(raw));
    return pipe(raw, new CompressionStream('gzip')).then(function (gz) {
      var packed = VER + 'z.' + bytesToB64(gz);
      var plain = VER + 'j.' + bytesToB64(raw);
      // a tiny document is not worth the gzip wrapper
      return packed.length < plain.length ? packed : plain;
    }).catch(function () { return VER + 'j.' + bytesToB64(raw); });
  }

  function decode(str) {
    if (!str) return Promise.resolve(null);
    var m = /^(\d)([zj])\.(.+)$/.exec(str);
    if (!m) return Promise.resolve(null);
    var kind = m[2], body = m[3];
    try {
      var bytes = b64ToBytes(body);
      if (kind === 'j' || !hasStreams()) {
        return Promise.resolve(kind === 'j' ? JSON.parse(utf8Text(bytes)) : null);
      }
      return pipe(bytes, new DecompressionStream('gzip')).then(function (out) {
        return JSON.parse(utf8Text(out));
      });
    } catch (e) { return Promise.resolve(null); }
  }

  function fromHash() {
    var h = (location.hash || '').replace(/^#/, '');
    var q = new URLSearchParams(h);
    var d = q.get('d');
    if (!d && h.indexOf('d=') === 0) d = h.slice(2);
    return decode(d);
  }

  /* ---------- this phone ---------- */
  function storeKey(doc) { return 'inv:doc:' + (doc && doc.id ? doc.id : 'current'); }
  function save(doc) {
    try {
      localStorage.setItem(storeKey(doc), JSON.stringify(doc));
      localStorage.setItem('inv:doc:last', doc && doc.id ? doc.id : 'current');
    } catch (e) { /* private mode or full: the link still carries the work */ }
  }
  function load(id) {
    try {
      var key = 'inv:doc:' + (id || localStorage.getItem('inv:doc:last') || 'current');
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  /* ---------- deep merge: occasion defaults under the customer's own values ---------- */
  function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
  function merge(base, over) {
    if (Array.isArray(base)) return Array.isArray(over) ? over.slice() : base.slice();
    if (!isObj(base)) return over === undefined ? base : over;
    var out = {}, k;
    for (k in base) if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k];
    if (isObj(over)) for (k in over) {
      if (!Object.prototype.hasOwnProperty.call(over, k)) continue;
      out[k] = isObj(base[k]) ? merge(base[k], over[k]) : over[k];
    }
    return out;
  }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  /* ---------- occasion -> fresh document ---------- */
  function fromOccasion(occ, keep) {
    var d = clone(occ.doc || {});
    d.occasion = occ.id;
    d.layout = clone(occ.layout || []);
    d.theme = d.theme || {};
    d.theme.colors = clone(occ.palette || {});
    if (occ.backgrounds) d.backgrounds = clone(occ.backgrounds);
    if (occ.music) d.music = clone(occ.music);
    if (!d.cover) d.cover = 'envelope';
    if (occ.eyebrowEn) {
      d.event = d.event || {};
      d.event.invitationTypeEn = occ.eyebrowEn;
    }
    if (keep) {
      ['couple', 'event', 'venue', 'rsvp'].forEach(function (k) {
        if (keep[k]) d[k] = merge(d[k] || {}, keep[k]);
      });
      if (keep.couple && keep.couple.groom) d.couple.groom = keep.couple.groom;
      if (keep.couple && keep.couple.bride) d.couple.bride = keep.couple.bride;
    }
    d.id = (d.id || 'invite') + '';
    return d;
  }

  global.InviteDoc = {
    version: VER,
    encode: encode, decode: decode, fromHash: fromHash,
    save: save, load: load, merge: merge, clone: clone, fromOccasion: fromOccasion,
    storeKey: storeKey
  };
})(window);
