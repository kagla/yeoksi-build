// 문의를 화면 이동 없이 보낸다. 실패하면 쓴 내용이 그대로 남는다.
(function () {
  var form = document.getElementById('form'), say = document.getElementById('say'), done = document.getElementById('done');
  if (!form || !window.fetch || !window.AbortController) return;
  var button = form.querySelector('button'), label = button.textContent, busy = false;

  // 같은 문의를 다시 눌러도 메일이 두 통 가지 않게 하는 표. 내용을 고치면 새로 만든다.
  function newToken() {
    var bytes = crypto.getRandomValues(new Uint8Array(16));
    form.elements.token.value = Array.from(bytes, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  newToken();
  form.addEventListener('input', function () { if (!busy) newToken(); });

  function fail(message) {
    say.textContent = message + ' 쓰신 내용은 그대로 있습니다.';
    say.hidden = false;
    say.scrollIntoView({ block: 'nearest' });
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (busy) return;
    var body = new FormData(form), stop = new AbortController();
    var timer = setTimeout(function () { stop.abort(); }, 80000);
    busy = true; button.disabled = true; button.textContent = '보내는 중입니다'; say.hidden = true;
    form.querySelectorAll('input,textarea,select').forEach(function (el) { el.disabled = true; });
    fetch(form.getAttribute('action'), { method: 'POST', body: body, headers: { Accept: 'application/json' }, signal: stop.signal })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data.ok !== true || !data.number) { fail(data.message || '보내지 못했습니다.'); return; }
        document.getElementById('number').textContent = data.number;
        form.reset(); newToken(); form.hidden = true; done.hidden = false; done.focus();
      })
      .catch(function () { fail('접수됐는지 확인하지 못했습니다. 다시 보내기를 눌러주세요. 이미 접수됐다면 두 번 가지 않습니다.'); })
      .finally(function () {
        clearTimeout(timer); busy = false; button.disabled = false; button.textContent = say.hidden ? label : '다시 보내기';
        form.querySelectorAll('input,textarea,select').forEach(function (el) { el.disabled = false; });
      });
  });
  document.getElementById('again').addEventListener('click', function () { done.hidden = true; form.hidden = false; form.elements.name.focus(); });
})();

// 첫 화면. 공사 단계를 고르면 3D 건물이 그 단계까지 올라가고 아래 설명이 함께 바뀐다.
(function () {
  var root = document.documentElement, canvas = document.getElementById('cv'), photo = document.getElementById('photo'), hero = document.querySelector('.hero'), dark = document.getElementById('dark');
  var tabs = document.querySelectorAll('.tabs button'), panels = document.querySelectorAll('.panels > div'), scene = null, now = 1, night = false;
  function draw() {
    tabs.forEach(function (b, i) { b.setAttribute('aria-pressed', String(i === now)); b.classList.toggle('past', i < now); });
    panels.forEach(function (p, i) { p.classList.toggle('on', i === now); });
    if (scene) scene.stage(now); else if (!root.classList.contains('d3')) photo.src = 'site-' + now + '.jpg';
  }
  tabs.forEach(function (b, i) { b.addEventListener('click', function () { now = i; draw(); }); });
  dark.addEventListener('click', function () { night = !night; dark.setAttribute('aria-pressed', String(night)); hero.classList.toggle('night', night); if (scene) scene.night(night); });
  // 휴대폰에서 밤 풍경 단추가 설명 칸 바로 위에 오게 한다.
  function dock() { hero.style.setProperty('--dock', document.querySelector('.dock').offsetHeight + 'px'); }
  addEventListener('resize', dock);
  // 3D를 쓸 수 없으면 같은 단계의 그림으로 바꾼다.
  function flat() { scene = null; night = false; hero.classList.remove('night'); root.classList.remove('d3'); draw(); }
  document.querySelector('.tabs').hidden = false; draw(); dock(); if (document.fonts) document.fonts.ready.then(dock);
  if (!root.classList.contains('d3')) return;
  function load() {
    var font = document.fonts ? Promise.race([document.fonts.load('900 40px "Gothic A1"', '든든건설공사안내상가주택새로짓기지층현장사무실14').catch(function () {}), new Promise(function (r) { setTimeout(r, 2500); })]) : null;
    Promise.all([import('./scene.js'), font]).then(function (all) {
      return all[0].start(canvas, { sign: '든든건설', still: matchMedia('(prefers-reduced-motion: reduce)').matches, onLost: flat, above: function () { return document.querySelector('.copy').getBoundingClientRect().bottom - canvas.getBoundingClientRect().top; }, cover: function () { return Math.max(0, canvas.getBoundingClientRect().bottom - document.querySelector('.dock').getBoundingClientRect().top); } });
    }).then(function (s) { scene = s; draw(); if (night) s.night(true); canvas.classList.add('on'); }).catch(flat);
  }
  if (document.readyState === 'complete') load(); else addEventListener('load', load);
})();

// 공사 종류를 누르면 문의 양식에서 그 종류가 골라진다.
document.querySelectorAll('[data-kind]').forEach(function (a) { a.addEventListener('click', function () { var k = document.getElementById('kind'); k.value = a.dataset.kind; k.dispatchEvent(new Event('input', { bubbles: true })); }); });

// 엑셀 파일이나 구글 시트에 적은 시공 사례와 소식을 보여준다. 읽지 못하면 index.html 에 적힌 내용이 그대로 남는다.
(function () {
  if (!window.fetch) return;
  var last = '';
  // 시트에 적힌 글은 태그로 해석하지 않고 글자로만 넣는다.
  function add(parent, tag, text, name) {
    var el = document.createElement(tag);
    if (text) el.textContent = text;
    if (name) el.className = name;
    parent.appendChild(el);
    return el;
  }
  function drawMenu(items) {
    var box = document.getElementById('cases'); box.textContent = '';
    items.forEach(function (item) {
      if (!item.photo) return;
      var one = add(box, 'figure'), img = add(one, 'img'), words = add(one, 'figcaption');
      img.alt = item.name; img.loading = 'lazy'; img.width = 800; img.height = 1000;
      img.onerror = function () { one.remove(); };
      img.src = 'work-' + item.photo + '.jpg';
      add(words, 'h3', item.name);
      if (item.text) add(words, 'p', item.text);
    });
  }
  function drawNews(items) {
    var section = document.getElementById('news'), box = section.querySelector('.two > div'), notice = document.getElementById('notice'), top = null;
    box.textContent = ''; section.hidden = !items.length;
    document.querySelector('header nav a[href="#news"]').hidden = !items.length;
    items.forEach(function (item) {
      var one = add(box, 'details'), head = add(one, 'summary', item.title);
      if (item.date) add(head, 'span', item.date);
      if (item.text) add(one, 'p', item.text);
      if (item.top && !top) top = { title: item.title, one: one };
    });
    notice.hidden = !top;
    if (top) { notice.textContent = top.title; notice.onclick = function () { top.one.open = true; }; }
  }
  function draw(data) {
    var now = JSON.stringify([data.menu, data.news]);
    if (now !== last) { last = now; if (data.menu) drawMenu(data.menu); if (data.news) drawNews(data.news); }
    return data;
  }
  function read(url) { return fetch(url, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(draw); }
  // 읽어 둔 내용을 먼저 보여준다. 구글 시트를 쓰고 1분이 지난 것이면 시트를 다시 읽는다.
  read('content.php').then(function (data) { if (data.more) return read('content.php?refresh=1'); }).catch(function () {});
})();
