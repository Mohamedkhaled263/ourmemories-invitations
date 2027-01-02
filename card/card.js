/* One card, driven by the invitation document we already store.
   URL: card/index.html?o=<order id>        -> QR opens i/?o=<id>
        card/index.html?d=<packed document> -> QR opens i/?d=<packed>
        no query                            -> the sample document, for design work */
(function(){
  var q = new URLSearchParams(location.search);
  var orderId = q.get('o') || '';
  var packed  = q.get('d') || '';
  var docUrl  = q.get('doc') || '';

  function inviteUrl(){
    var u = new URL('../i/', location.href);
    if (orderId) u.searchParams.set('o', orderId);
    else if (packed) u.searchParams.set('d', packed);
    return u.href;
  }

  function drawQR(url){
    var qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    var box = document.getElementById('qr');
    box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    var svg = box.querySelector('svg');
    if (svg){ svg.removeAttribute('width'); svg.removeAttribute('height'); }
    box.setAttribute('data-url', url);
  }

  var AR = '٠١٢٣٤٥٦٧٨٩';

  function paint(doc){
    var c = doc.couple || {}, e = doc.event || {}, v = doc.venue || {};
    var g = (c.groom && (c.groom.ar || c.groom.en)) || '';
    var b = (c.bride && (c.bride.ar || c.bride.en)) || '';
    document.getElementById('names').textContent = (g && b) ? (g + ' و' + b) : (g || b || 'دعوة');
    document.getElementById('mono').textContent = c.monogram || '';
    document.getElementById('date').textContent = e.dateAr || e.dateEn || '';
    document.getElementById('time').textContent = e.timeAr || '';
    document.getElementById('venue').textContent = v.nameAr || v.nameEn || '';
    document.title = (g && b ? g + ' و' + b : 'دعوة') + ' — كارت الدعوة';

    var occ = e.type || 'wedding';
    var art = document.getElementById('art');
    var tries = [];
    if (doc.cover && doc.cover !== 'envelope') tries.push('../assets/om/img/covers/' + doc.cover + '.webp');
    tries.push('../assets/om/img/covers/' + occ + '-01.webp');
    tries.push('../assets/om/img/covers/wedding-02.webp');
    (function next(i){
      if (i >= tries.length){ art.style.backgroundImage = 'linear-gradient(160deg,#5A1626,#2A0A12)'; return; }
      var im = new Image();
      im.onload  = function(){ art.style.backgroundImage = 'url("' + tries[i] + '")'; };
      im.onerror = function(){ next(i + 1); };
      im.src = tries[i];
    })(0);
  }

  function boot(){
    drawQR(inviteUrl());
    var open = document.getElementById('open-invite');
    if (open) open.href = inviteUrl();
    var pr = document.getElementById('print');
    if (pr) pr.addEventListener('click', function(){ window.print(); });
    if (packed && window.D && D.decode){
      D.decode(packed).then(paint).catch(function(){
        fetch('../ahmed-sara.json').then(function(r){ return r.json(); }).then(paint);
      });
    } else {
      fetch(docUrl || '../ahmed-sara.json').then(function(r){ return r.json(); }).then(paint).catch(function(){});
    }
  }
  boot();
})();
