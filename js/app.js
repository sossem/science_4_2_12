/*
 * 앱 동작입니다. 내용은 data/climate.js, 설정은 js/config.js에서 바꿉니다.
 */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG;
  var DATA = window.APP_DATA;
  var ART = window.APP_ART;

  var STEPS = [
    { key: 'start', label: '시작' },
    { key: 'letters', label: '① 편지 읽기' },
    { key: 'terms', label: '② 용어 살펴보기' },
    { key: 'match', label: '③ 예 알아보기' },
    { key: 'scrap', label: '④ 사례 찾기' },
    { key: 'reply', label: '⑤ 답장 쓰기' },
    { key: 'finish', label: '마무리' }
  ];

  /* ---------- 저장 ---------- */

  function freshState() {
    return {
      student: { num: '', name: '' },
      step: 0,
      maxStep: 0,
      letters: {},          // id -> { open, tries, done, correct, picked }
      terms: {},            // word -> true (알아요)
      termOpen: {},         // word -> true (뜻 보기)
      match: { placed: {}, tries: {}, first: {}, done: false, bank: null },
      scraps: [],           // { kind, when, where, what, source }
      reply: { letter: '', text: '' },
      learned: ''
    };
  }

  var state = load();

  function load() {
    try {
      var raw = localStorage.getItem(CFG.storageKey);
      if (raw) {
        var s = JSON.parse(raw);
        var base = freshState();
        Object.keys(base).forEach(function (k) { if (s[k] === undefined) s[k] = base[k]; });
        return s;
      }
    } catch (e) { /* 저장소를 못 써도 앱은 동작한다 */ }
    return freshState();
  }

  function save() {
    try { localStorage.setItem(CFG.storageKey, JSON.stringify(state)); } catch (e) { /* 무시 */ }
  }

  /* ---------- 도움 함수 ---------- */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // 받침에 따라 "이에요/예요"를 고른다.
  function ieyo(word) {
    var c = String(word).charCodeAt(String(word).length - 1);
    var hasBatchim = c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 !== 0;
    return hasBatchim ? '이에요' : '예요';
  }

  function textLen(s) { return String(s || '').replace(/\s/g, '').length; }

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function letterById(id) { return DATA.letters.filter(function (l) { return l.id === id; })[0]; }
  function sceneById(id) { return DATA.scenes.filter(function (s) { return s.id === id; })[0]; }

  function say(el, html, kind) {
    if (!el) return;
    el.className = 'feedback ' + (kind || '');
    el.innerHTML = html;
  }

  /* ---------- 단계 조건 ---------- */

  function lettersLeft() {
    return DATA.letters.filter(function (l) { return !(state.letters[l.id] && state.letters[l.id].done); }).length;
  }
  function matchLeft() {
    return DATA.scenes.filter(function (s) { return !state.match.placed[s.id]; }).length;
  }

  // 다음 단계로 갈 수 없으면 까닭을, 갈 수 있으면 ''를 돌려준다.
  function blockReason(key) {
    if (key === 'start') {
      if (!String(state.student.num).trim()) return '번호를 써야 해요.';
      if (CFG.requireName && !String(state.student.name).trim()) return '이름을 써야 해요.';
    }
    if (key === 'letters') {
      var l = lettersLeft();
      if (l) return '편지 ' + l + '통의 질문에 더 답하면 다음으로 갈 수 있어요.';
    }
    if (key === 'match' && !state.match.done) {
      return '그림 카드 ' + matchLeft() + '장에 제목을 더 붙이면 다음으로 갈 수 있어요.';
    }
    if (key === 'scrap') {
      var need = CFG.minScraps - state.scraps.length;
      if (need > 0) return '사례를 ' + need + '개 더 스크랩하면 다음으로 갈 수 있어요.';
    }
    if (key === 'reply') {
      if (!state.reply.letter) return '답장을 쓸 편지를 먼저 골라요.';
      var more = CFG.minReplyLength - textLen(state.reply.text);
      if (more > 0) return more + '글자 더 쓰면 다음으로 갈 수 있어요.';
    }
    return '';
  }

  /* ---------- 화면 그리기 ---------- */

  var app = $('#app');
  var drag = null;

  function go(step) {
    if (step < 0 || step >= STEPS.length) return;
    state.step = step;
    if (step > state.maxStep) state.maxStep = step;
    save();
    render();
    window.scrollTo(0, 0);
    var h = $('#screen h2');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }

  function renderProgress() {
    var nav = $('#progress');
    if (state.step === 0) { nav.innerHTML = ''; nav.hidden = true; return; }
    nav.hidden = false;
    nav.innerHTML = '<ol>' + STEPS.slice(1).map(function (s, i) {
      var idx = i + 1;
      var cls = idx === state.step ? 'is-now' : (idx < state.maxStep || (idx === state.maxStep && !blockReason(s.key)) ? 'is-done' : '');
      var can = idx <= state.maxStep;
      return '<li><button type="button" class="step-chip ' + cls + '" data-go="' + idx + '"' +
        (can ? '' : ' disabled') + (idx === state.step ? ' aria-current="step"' : '') + '>' +
        esc(s.label) + (cls === 'is-done' && idx !== state.step ? ' <span aria-hidden="true">✓</span>' : '') +
        '</button></li>';
    }).join('') + '</ol>';
  }

  function navButtons(key) {
    var reason = blockReason(key);
    var isLast = state.step === STEPS.length - 2;
    return '<div class="step-nav">' +
      '<button type="button" class="btn ghost" data-prev>이전</button>' +
      '<div class="step-nav-next">' +
      '<p class="hint-line" id="block-reason" aria-live="polite">' + esc(reason) + '</p>' +
      '<button type="button" class="btn primary" data-next' + (reason ? ' disabled' : '') + '>' +
      (isLast ? '마무리하기' : '다음') + '</button></div></div>';
  }

  function refreshNav() {
    var key = STEPS[state.step].key;
    var reason = blockReason(key);
    var r = $('#block-reason');
    var b = $('[data-next]');
    if (r) r.textContent = reason;
    if (b) b.disabled = !!reason;
    renderProgress();
  }

  function render() {
    if (drag) { drag.destroy(); drag = null; }
    renderProgress();
    var key = STEPS[state.step].key;
    var screen = SCREENS[key];
    app.innerHTML = '<section id="screen" class="screen screen-' + key + '">' + screen.html() + '</section>';
    if (screen.bind) screen.bind();
    $all('[data-prev]').forEach(function (b) { b.addEventListener('click', function () { go(state.step - 1); }); });
    $all('[data-next]').forEach(function (b) {
      b.addEventListener('click', function () { if (!blockReason(key)) go(state.step + 1); });
    });
    // 쓰기 칸을 누르면 화상 키보드에 가리지 않게
    $all('input, textarea').forEach(function (el) {
      el.addEventListener('focus', function () {
        setTimeout(function () { try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* 무시 */ } }, 300);
      });
    });
  }

  /* ---------- 화면들 ---------- */

  var SCREENS = {};

  // 시작
  SCREENS.start = {
    html: function () {
      var started = state.maxStep > 0;
      return '<div class="hero">' +
        '<div class="hero-art" aria-hidden="true">✉️</div>' +
        '<p class="eyebrow">' + esc(CFG.subtitle) + '</p>' +
        '<h1 class="title">' + esc(CFG.title) + '</h1>' +
        '<p class="lead">2056년에서 편지 두 통이 도착했어요. 기후변화를 알아보고 답장을 써 봐요.</p></div>' +
        '<div class="card start-card">' +
        '<div class="field-row">' +
        '<label class="field small"><span>번호</span><input id="s-num" type="number" inputmode="numeric" min="1" max="99" value="' + esc(state.student.num) + '" placeholder="예) 7"></label>' +
        '<label class="field"><span>이름</span><input id="s-name" type="text" maxlength="10" autocomplete="off" value="' + esc(state.student.name) + '" placeholder="내 이름"></label>' +
        '</div>' +
        '<h2 class="mission-title">오늘의 미션</h2>' +
        '<ol class="mission">' +
        '<li><b>편지 읽기</b> 미래에서 온 편지 두 통을 읽어요.</li>' +
        '<li><b>용어 살펴보기</b> 기후변화와 관련된 말을 알아봐요.</li>' +
        '<li><b>예 알아보기</b> 그림 카드에 알맞은 제목을 붙여요.</li>' +
        '<li><b>사례 찾기</b> 최근에 일어난 사례를 ' + CFG.minScraps + '개 이상 찾아요.</li>' +
        '<li><b>답장 쓰기</b> 편지 한 통을 골라 답장을 써요.</li></ol>' +
        '<p class="hint-line" id="block-reason" aria-live="polite">' + esc(blockReason('start')) + '</p>' +
        '<div class="start-actions">' +
        '<button type="button" class="btn primary big" id="s-go"' + (blockReason('start') ? ' disabled' : '') + '>' +
        (started ? '이어서 하기' : '편지 열기') + '</button>' +
        (started ? '<button type="button" class="btn ghost" data-reset>처음부터 다시</button>' : '') +
        '</div></div>';
    },
    bind: function () {
      function upd() {
        state.student.num = $('#s-num').value.trim();
        state.student.name = $('#s-name').value.trim();
        save();
        var r = blockReason('start');
        $('#block-reason').textContent = r;
        $('#s-go').disabled = !!r;
      }
      $('#s-num').addEventListener('input', upd);
      $('#s-name').addEventListener('input', upd);
      $('#s-go').addEventListener('click', function () {
        if (blockReason('start')) return;
        go(state.maxStep > 0 ? state.maxStep : 1);
      });
      bindReset();
    }
  };

  // ① 편지 읽기
  SCREENS.letters = {
    html: function () {
      return '<h2>① 미래에서 온 편지 읽기</h2>' +
        '<p class="guide">편지 봉투를 눌러 열어 봐요. 읽고 나서 아래 질문에 답해요.</p>' +
        '<div class="letters">' + DATA.letters.map(letterHtml).join('') + '</div>' +
        navButtons('letters');
    },
    bind: function () {
      $all('[data-open]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.getAttribute('data-open');
          var rec = state.letters[id] || (state.letters[id] = { tries: 0 });
          rec.open = true; justOpened = id; save(); render(); justOpened = null;
          var el = $('#letter-' + id);
          if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
        });
      });
      $all('[data-choice]').forEach(function (b) {
        b.addEventListener('click', function () {
          var parts = b.getAttribute('data-choice').split(':');
          answerLetter(parts[0], Number(parts[1]));
        });
      });
    }
  };

  var justOpened = null;

  function letterHtml(l) {
    var rec = state.letters[l.id] || {};
    if (!rec.open) {
      return '<div class="letter-wrap" id="letter-' + l.id + '"><button type="button" class="envelope" data-open="' + l.id + '">' +
        '<span class="env-stamp" aria-hidden="true">' + l.stamp + '</span>' +
        '<span class="env-from">보낸 사람: ' + esc(l.from) + '</span>' +
        '<span class="env-open">눌러서 열기</span></button></div>';
    }
    var choices = l.choices.map(function (c, i) {
      var cls = '';
      var mark = '';
      if (rec.done && i === l.answer) { cls = 'is-right'; mark = '<span class="mark" aria-hidden="true">○</span> '; }
      else if (rec.picked === i && i !== l.answer) { cls = 'is-wrong'; mark = '<span class="mark" aria-hidden="true">✕</span> '; }
      return '<button type="button" class="choice ' + cls + '" data-choice="' + l.id + ':' + i + '"' + (rec.done ? ' disabled' : '') + '>' + mark + esc(c) + '</button>';
    }).join('');
    var fb = '';
    if (rec.done && rec.correct) fb = '<span aria-hidden="true">○</span> 맞아요! ' + esc(l.explain);
    else if (rec.done) fb = '정답은 "' + esc(l.choices[l.answer]) + '"' + ieyo(l.choices[l.answer]) + '. ' + esc(l.explain);
    else if (rec.tries === 1) fb = '다시 생각해 봐요. ' + esc(l.hint);
    var fresh = justOpened === l.id;
    return '<article class="letter-wrap opened" id="letter-' + l.id + '">' +
      '<div class="letter-paper' + (fresh ? ' just-opened' : '') + '"><p class="letter-from">' + l.stamp + ' ' + esc(l.from) + '의 편지</p>' +
      l.body.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + '</div>' +
      '<div class="quiz"><p class="q">' + esc(l.question) + '</p><div class="choices">' + choices + '</div>' +
      '<p class="feedback ' + (rec.done ? (rec.correct ? 'good' : 'info') : (rec.tries ? 'hint' : '')) + '" aria-live="polite">' + fb + '</p></div>' +
      '</article>';
  }

  function answerLetter(id, i) {
    var l = letterById(id);
    var rec = state.letters[id];
    if (!rec || rec.done) return;
    rec.picked = i;
    if (i === l.answer) {
      rec.done = true; rec.correct = true;
      rec.result = rec.tries === 0 ? 'first' : 'second';
    } else {
      rec.tries = (rec.tries || 0) + 1;
      if (rec.tries >= 2) { rec.done = true; rec.correct = false; rec.result = 'shown'; }
    }
    save(); render();
    var q = $('#letter-' + id + ' .feedback');
    if (q) q.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  // ② 용어 살펴보기
  SCREENS.terms = {
    html: function () {
      var known = DATA.terms.filter(function (t) { return state.terms[t.word]; }).length;
      return '<h2>② 기후변화와 관련된 용어 살펴보기</h2>' +
        '<p class="guide">① 알고 있는 용어에 "알아요"를 눌러요. ② "뜻 보기"로 뜻을 확인해요.</p>' +
        '<div class="terms">' + DATA.terms.map(function (t, i) {
          var on = !!state.terms[t.word];
          var open = !!state.termOpen[t.word];
          return '<div class="term-card' + (on ? ' is-known' : '') + '">' +
            '<p class="term-word">' + esc(t.word) + '</p>' +
            '<div class="term-actions">' +
            '<button type="button" class="btn toggle" data-know="' + i + '" aria-pressed="' + on + '">' + (on ? '✓ 알아요' : '알아요') + '</button>' +
            '<button type="button" class="btn ghost" data-mean="' + i + '" aria-expanded="' + open + '">' + (open ? '뜻 접기' : '뜻 보기') + '</button></div>' +
            (open ? '<p class="term-desc">' + esc(t.desc) + '</p>' : '') + '</div>';
        }).join('') + '</div>' +
        '<p class="count-line" aria-live="polite">내가 아는 용어: <b>' + known + '개</b> / ' + DATA.terms.length + '개</p>' +
        '<div class="tip">💡 <b>기후</b>는 한 지역에서 오랫동안 나타나는 날씨의 평균적인 모습이에요. 하루 이틀 날씨가 아니라 여러 해를 비교해야 기후가 변했는지 알 수 있어요.</div>' +
        navButtons('terms');
    },
    bind: function () {
      $all('[data-know]').forEach(function (b) {
        b.addEventListener('click', function () {
          var w = DATA.terms[Number(b.getAttribute('data-know'))].word;
          state.terms[w] = !state.terms[w]; save(); render();
          var nb = $('[data-know="' + b.getAttribute('data-know') + '"]'); if (nb) nb.focus();
        });
      });
      $all('[data-mean]').forEach(function (b) {
        b.addEventListener('click', function () {
          var w = DATA.terms[Number(b.getAttribute('data-mean'))].word;
          state.termOpen[w] = !state.termOpen[w]; save(); render();
          var nb = $('[data-mean="' + b.getAttribute('data-mean') + '"]'); if (nb) nb.focus();
        });
      });
    }
  };

  // ③ 기후변화를 알려 주는 예 알아보기
  var lastMatchMsg = { html: '', kind: '' };

  SCREENS.match = {
    html: function () {
      var m = state.match;
      if (!m.bank) { m.bank = shuffle(DATA.scenes.map(function (s) { return s.id; })); save(); }
      var bank = m.bank.filter(function (id) { return !m.placed[id]; });
      return '<h2>③ 기후변화를 알려 주는 예 알아보기</h2>' +
        '<p class="guide">그림을 살펴보고, 알맞은 제목 카드를 끌어다 놓아요. 카드를 누른 뒤 자리를 눌러도 돼요.</p>' +
        '<div id="match-board">' +
        (bank.length ? '<div class="bank" aria-label="제목 카드">' + bank.map(function (id) {
          return '<div class="title-card" data-title="' + id + '">' + esc(sceneById(id).title) + '</div>';
        }).join('') + '</div>' : '') +
        '<div class="scenes">' + DATA.scenes.map(function (s) {
          var placed = m.placed[s.id];
          var first = m.first[s.id];
          var mark = placed ? (first === 'first' ? '<span class="mark ok">○ 한 번에</span>' : first === 'second' ? '<span class="mark ok">○ 두 번 만에</span>' : '<span class="mark info">정답 확인</span>') : '';
          var pic = s.image ? '<img src="' + esc(s.image) + '" alt="' + esc(s.clue) + '">' : ART.get(s.art);
          return '<figure class="scene scene-' + s.id + (placed ? ' is-placed' : '') + '">' +
            '<div class="scene-art" role="img" aria-label="' + esc(s.clue) + '">' + pic + '</div>' +
            '<figcaption>' + esc(s.clue) + '</figcaption>' +
            '<div class="slot' + (placed ? ' is-filled' : '') + '" data-slot="' + s.id + '" aria-label="' + (placed ? '붙인 제목: ' + esc(s.title) : '제목 붙이는 자리') + '">' +
            (placed ? '<span class="placed-title">' + esc(s.title) + '</span>' + mark : '<span class="slot-empty">제목을 여기에</span>') +
            '</div></figure>';
        }).join('') + '</div></div>' +
        '<p class="feedback ' + lastMatchMsg.kind + '" id="match-fb" aria-live="polite">' + lastMatchMsg.html + '</p>' +
        (m.done ? '<div class="tip">💡 <b>정리</b> 무더위, 강추위, 가뭄, 폭우와 폭설이 예년보다 얼마나 자주, 얼마나 심하게 일어나는지 비교하면 기후가 변했다는 것을 알 수 있어요.</div>' +
          '<p class="more"><button type="button" class="btn ghost" id="match-again">다시 해 보기</button> <span class="small-note">다시 해도 처음 기록은 남아요.</span></p>' : '') +
        navButtons('match');
    },
    bind: function () {
      var board = $('#match-board');
      drag = window.PointerDrag.attach({
        root: board,
        itemSelector: '.title-card',
        zoneSelector: '.slot:not(.is-filled)',
        canDrop: function (item, zone) { return !zone.classList.contains('is-filled'); },
        onDrop: function (item, zone) { placeTitle(item.getAttribute('data-title'), zone.getAttribute('data-slot')); }
      });
      var again = $('#match-again');
      if (again) again.addEventListener('click', function () {
        state.match.placed = {}; state.match.tries = {};
        state.match.bank = shuffle(DATA.scenes.map(function (s) { return s.id; }));
        lastMatchMsg = { html: '', kind: '' };
        save(); render();
      });
    }
  };

  function placeTitle(titleId, sceneId) {
    var m = state.match;
    var scene = sceneById(sceneId);
    if (m.placed[sceneId]) return;
    if (titleId === sceneId) {
      m.placed[sceneId] = true;
      if (!m.first[sceneId]) m.first[sceneId] = (m.tries[sceneId] || 0) === 0 ? 'first' : 'second';
      lastMatchMsg = { html: '<span aria-hidden="true">○</span> 맞아요! ' + esc(scene.explain), kind: 'good' };
    } else {
      m.tries[sceneId] = (m.tries[sceneId] || 0) + 1;
      if (m.tries[sceneId] >= 2) {
        m.placed[sceneId] = true;
        if (!m.first[sceneId]) m.first[sceneId] = 'shown';
        lastMatchMsg = { html: '정답은 "' + esc(scene.title) + '"' + ieyo(scene.title) + '. ' + esc(scene.explain), kind: 'info' };
      } else {
        lastMatchMsg = { html: '다시 생각해 봐요. ' + esc(scene.hint), kind: 'hint' };
      }
    }
    if (DATA.scenes.every(function (s) { return m.placed[s.id]; })) {
      m.done = true;
      lastMatchMsg.html += ' 그림 카드 4장에 제목을 모두 붙였어요.';
    }
    save(); render();
  }

  // ④ 사례 찾기
  var scrapDraft = { kind: '', when: '', where: '', what: '', source: '' };

  SCREENS.scrap = {
    html: function () {
      var n = state.scraps.length;
      return '<h2>④ 최근에 일어난 기후변화 사례 찾기</h2>' +
        '<p class="guide">스마트 기기로 사례를 찾아 스크랩해요. 찾은 곳(출처)을 꼭 밝혀요.</p>' +
        '<div class="scrap-layout"><div class="card scrap-form">' +
        '<div class="search-words"><span>이렇게 찾아봐요:</span> ' + DATA.searchWords.map(function (w) { return '<span class="kw">' + esc(w) + '</span>'; }).join(' ') + '</div>' +
        '<div class="tip small">🔎 믿을 만한 곳(기상청, 방송사, 신문사 누리집 등)에서 찾았는지 확인해요.</div>' +
        '<fieldset class="field"><legend>1. 어떤 현상인가요?</legend><div class="kind-chips">' +
        DATA.scrapKinds.map(function (k) {
          return '<button type="button" class="chip" data-kind="' + esc(k) + '" aria-pressed="' + (scrapDraft.kind === k) + '">' + esc(k) + '</button>';
        }).join('') + '</div></fieldset>' +
        '<div class="field-row"><label class="field"><span>2. 언제</span><input id="sc-when" type="text" maxlength="20" value="' + esc(scrapDraft.when) + '" placeholder="예) 지난여름"></label>' +
        '<label class="field"><span>3. 어디서</span><input id="sc-where" type="text" maxlength="20" value="' + esc(scrapDraft.where) + '" placeholder="예) 우리 지역"></label></div>' +
        '<label class="field"><span>4. 어떤 일이 있었나요?</span><textarea id="sc-what" rows="3" maxlength="200" placeholder="예) 다른 해보다 무더운 날이 더 많았어요.">' + esc(scrapDraft.what) + '</textarea></label>' +
        '<label class="field"><span>5. 출처 (찾은 곳)</span><input id="sc-source" type="text" maxlength="60" value="' + esc(scrapDraft.source) + '" placeholder="예) ○○방송 누리집 뉴스"></label>' +
        '<p class="feedback" id="scrap-fb" aria-live="polite"></p>' +
        '<button type="button" class="btn primary" id="sc-add">스크랩</button></div>' +
        '<div class="scrap-list"><h3>나의 스크랩 <span class="count">' + n + '개</span></h3>' +
        (n ? state.scraps.map(scrapCard).join('') : '<p class="empty">아직 스크랩한 사례가 없어요.</p>') +
        (n >= CFG.minScraps ? '<p class="small-note">더 찾았다면 계속 스크랩해도 좋아요.</p>' : '') +
        '</div></div>' +
        navButtons('scrap');
    },
    bind: function () {
      $all('[data-kind]').forEach(function (b) {
        b.addEventListener('click', function () {
          scrapDraft.kind = b.getAttribute('data-kind');
          $all('[data-kind]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        });
      });
      [['#sc-when', 'when'], ['#sc-where', 'where'], ['#sc-what', 'what'], ['#sc-source', 'source']].forEach(function (p) {
        $(p[0]).addEventListener('input', function (e) { scrapDraft[p[1]] = e.target.value; });
      });
      $('#sc-add').addEventListener('click', function () {
        var d = scrapDraft;
        var miss = !d.kind ? ['1번 "어떤 현상"을 골라야 해요.', null]
          : !d.when.trim() ? ['2번 "언제" 칸이 비어 있어요.', '#sc-when']
          : !d.where.trim() ? ['3번 "어디서" 칸이 비어 있어요.', '#sc-where']
          : !d.what.trim() ? ['4번 "어떤 일이 있었나요?" 칸이 비어 있어요.', '#sc-what']
          : !d.source.trim() ? ['5번 "출처" 칸이 비어 있어요. 찾은 곳을 밝혀요.', '#sc-source'] : null;
        if (miss) {
          say($('#scrap-fb'), esc(miss[0]), 'hint');
          if (miss[1]) $(miss[1]).focus();
          return;
        }
        state.scraps.push({ kind: d.kind, when: d.when.trim(), where: d.where.trim(), what: d.what.trim(), source: d.source.trim() });
        scrapDraft = { kind: '', when: '', where: '', what: '', source: '' };
        save(); render();
        say($('#scrap-fb'), '<span aria-hidden="true">○</span> 스크랩했어요.', 'good');
      });
      $all('[data-del]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (!window.confirm('이 스크랩을 지울까요?')) return;
          state.scraps.splice(Number(b.getAttribute('data-del')), 1);
          save(); render();
        });
      });
    }
  };

  function scrapCard(s, i) {
    return '<div class="scrap-card"><p class="scrap-head"><span class="kind-tag kind-' + esc(s.kind) + '">' + esc(s.kind) + '</span> ' +
      esc(s.when) + ' · ' + esc(s.where) + '</p><p>' + esc(s.what) + '</p>' +
      '<p class="src">출처: ' + esc(s.source) + '</p>' +
      '<button type="button" class="btn ghost small-btn" data-del="' + i + '">지우기</button></div>';
  }

  // ⑤ 답장 쓰기
  SCREENS.reply = {
    html: function () {
      var r = state.reply;
      var l = r.letter ? letterById(r.letter) : null;
      return '<h2>⑤ 미래에서 온 편지에 답장 쓰기</h2>' +
        '<p class="guide">① 답장을 쓸 편지를 골라요. ② 오늘 알게 된 것을 넣어 답장을 써요.</p>' +
        '<div class="pick-letter">' + DATA.letters.map(function (x) {
          return '<button type="button" class="pick" data-pick="' + x.id + '" aria-pressed="' + (r.letter === x.id) + '">' +
            '<span aria-hidden="true">' + x.stamp + '</span> ' + esc(x.from) + '에게<br><small>' + esc(x.choices[x.answer]) + '</small></button>';
        }).join('') + '</div>' +
        (l ? '<details class="reread"><summary>' + esc(l.from) + '의 편지 다시 보기</summary>' +
          l.body.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + '</details>' +
          '<div class="reply-paper"><label for="reply-text" class="reply-to">' + esc(l.from.replace(/^\S+\s/, '')) + '에게</label>' +
          '<textarea id="reply-text" rows="8" maxlength="600" placeholder="' + esc(DATA.replyPlaceholders[l.id] || '') + '">' + esc(r.text) + '</textarea>' +
          '<p class="reply-from">' + esc(state.student.num ? state.student.num + '번 ' : '') + esc(state.student.name) + ' 씀</p></div>' +
          '<div class="reply-tools">' +
          (r.letter === 'example' && state.scraps.length ? '<button type="button" class="btn ghost" id="add-scrap">내 스크랩 넣기</button>' : '') +
          '<span class="count-line" id="reply-count" aria-live="polite"></span></div>' : '') +
        navButtons('reply');
    },
    bind: function () {
      $all('[data-pick]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.getAttribute('data-pick');
          if (state.reply.letter === id) return;
          var t = state.reply.text;
          var isFrameOnly = !textLen(t) || Object.keys(DATA.replyFrames).some(function (k) { return t.trim() === DATA.replyFrames[k].trim(); });
          if (!isFrameOnly && !window.confirm('편지를 바꾸면 지금 쓴 답장이 지워져요. 바꿀까요?')) return;
          state.reply.letter = id;
          state.reply.text = DATA.replyFrames[id] || '';
          save(); render();
          var ta = $('#reply-text');
          if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
        });
      });
      var ta = $('#reply-text');
      if (ta) {
        updCount();
        ta.addEventListener('input', function () { state.reply.text = ta.value; save(); updCount(); refreshNav(); });
      }
      var add = $('#add-scrap');
      if (add) add.addEventListener('click', function () {
        var s = state.scraps.map(function (x) { return x.when + ' ' + x.where + '에서 ' + x.what.replace(/[.。]\s*$/, ''); }).join('. ') + '.';
        var t = state.reply.text;
        state.reply.text = t + (t && !/\s$/.test(t) ? ' ' : '') + s;
        save(); render();
        var nt = $('#reply-text');
        if (nt) { nt.focus(); nt.setSelectionRange(nt.value.length, nt.value.length); }
      });
    }
  };

  function updCount() {
    var c = $('#reply-count');
    if (!c) return;
    var n = textLen(state.reply.text);
    c.textContent = '지금 ' + n + '글자 (띄어쓰기 빼고)' + (n >= CFG.minReplyLength ? ' ✓' : ' / ' + CFG.minReplyLength + '글자 넘게 써요');
  }

  // 마무리
  SCREENS.finish = {
    html: function () {
      var lt = state.reply.letter ? letterById(state.reply.letter) : null;
      var known = DATA.terms.filter(function (t) { return state.terms[t.word]; }).map(function (t) { return t.word; });
      var resultWord = { first: '○ 한 번에 맞혔어요', second: '○ 두 번 만에 맞혔어요', shown: '정답을 보고 알았어요' };
      return '<h2>마무리: 나의 기록</h2>' +
        '<p class="guide">오늘 한 활동을 모아 봤어요. 마지막으로 알게 된 점을 한 줄로 써요.</p>' +
        '<div id="record" class="record">' +
        '<div class="record-head"><p class="eyebrow">' + esc(CFG.subtitle) + '</p><h3 class="title">' + esc(CFG.title) + '</h3>' +
        '<p>' + esc(state.student.num) + '번 ' + esc(state.student.name) + '</p></div>' +
        '<section><h4>① 편지 읽기</h4><ul>' + DATA.letters.map(function (l) {
          var rec = state.letters[l.id] || {};
          return '<li>' + esc(l.from) + ': ' + esc(l.choices[l.answer]) + ' — ' + esc(resultWord[rec.result] || '아직 안 했어요') + '</li>';
        }).join('') + '</ul></section>' +
        '<section><h4>② 내가 아는 용어</h4><p>' + (known.length ? known.map(esc).join(', ') : '고르지 않았어요') + '</p></section>' +
        '<section><h4>③ 기후변화를 알려 주는 예</h4><ul class="two-col">' + DATA.scenes.map(function (s) {
          return '<li>' + esc(s.title) + ' — ' + esc(resultWord[state.match.first[s.id]] || '아직 안 했어요') + '</li>';
        }).join('') + '</ul></section>' +
        '<section><h4>④ 내가 찾은 사례 (' + state.scraps.length + '개)</h4><ul>' + state.scraps.map(function (s) {
          return '<li><b>[' + esc(s.kind) + ']</b> ' + esc(s.when) + ' · ' + esc(s.where) + ': ' + esc(s.what) + ' <span class="src">(출처: ' + esc(s.source) + ')</span></li>';
        }).join('') + '</ul></section>' +
        '<section><h4>⑤ ' + (lt ? esc(lt.from) + '에게 쓴 답장' : '답장') + '</h4><p class="reply-print">' + esc(state.reply.text).replace(/\n/g, '<br>') + '</p></section>' +
        '<section class="learned"><h4>오늘 알게 된 점 한 줄</h4>' +
        '<label for="learned" class="q">기후가 변했다는 것을 어떻게 알 수 있나요?</label>' +
        '<textarea id="learned" rows="2" maxlength="150" placeholder="예) 예년과 비교해 무더위가 더 길어진 것으로 알 수 있어요.">' + esc(state.learned) + '</textarea>' +
        '<p class="learned-print">' + esc(state.learned) + '</p></section>' +
        '</div>' +
        '<p class="cheer">' + esc(cheer()) + '</p>' +
        '<p class="feedback" id="save-fb" aria-live="polite"></p>' +
        '<div class="finish-actions">' +
        '<button type="button" class="btn ghost" data-prev>이전</button>' +
        '<button type="button" class="btn primary" id="do-print">인쇄하기</button>' +
        '<button type="button" class="btn primary" id="do-image">이미지 저장</button>' +
        '<button type="button" class="btn ghost" data-reset>처음부터 다시</button></div>';
    },
    bind: function () {
      var ta = $('#learned');
      ta.addEventListener('input', function () {
        state.learned = ta.value; save();
        $('.learned-print').textContent = ta.value;
      });
      $('#do-print').addEventListener('click', function () { window.print(); });
      $('#do-image').addEventListener('click', saveImage);
      bindReset();
    }
  };

  function cheer() {
    var n = state.scraps.length;
    return '오늘 기후변화 사례를 ' + n + '개나 찾고 미래에 답장을 보냈어요. 멋진 기후 탐험가예요!';
  }

  function bindReset() {
    $all('[data-reset]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!window.confirm('지금까지 한 기록이 모두 지워져요. 처음부터 다시 할까요?')) return;
        state = freshState();
        scrapDraft = { kind: '', when: '', where: '', what: '', source: '' };
        lastMatchMsg = { html: '', kind: '' };
        try { localStorage.removeItem(CFG.storageKey); } catch (e) { /* 무시 */ }
        render();
      });
    });
  }

  /* ---------- 이미지 저장 ---------- */

  var H2C_URL = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';

  function loadHtml2canvas() {
    return new Promise(function (resolve, reject) {
      if (window.html2canvas) return resolve(window.html2canvas);
      var s = document.createElement('script');
      s.src = H2C_URL;
      s.onload = function () { window.html2canvas ? resolve(window.html2canvas) : reject(); };
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  function saveImage() {
    var fb = $('#save-fb');
    say(fb, '이미지를 만들고 있어요. 잠깐 기다려요.', '');
    var el = $('#record');
    el.classList.add('is-capturing');
    loadHtml2canvas()
      .then(function (h2c) { return (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () { return h2c; }); })
      .then(function (h2c) { return h2c(el, { scale: 2, backgroundColor: '#ffffff' }); })
      .then(function (canvas) {
        el.classList.remove('is-capturing');
        var a = document.createElement('a');
        a.download = '기후변화_' + (state.student.num || '') + '번_' + (state.student.name || '') + '.png';
        a.href = canvas.toDataURL('image/png');
        document.body.appendChild(a); a.click(); a.remove();
        say(fb, '<span aria-hidden="true">○</span> 이미지를 저장했어요.', 'good');
      })
      .catch(function () {
        el.classList.remove('is-capturing');
        say(fb, '이미지 저장이 잘 안 됐어요. "인쇄하기"를 누르고 "PDF로 저장"을 골라 봐요.', 'hint');
      });
  }

  /* ---------- 시작 ---------- */

  $('#progress').addEventListener('click', function (e) {
    var b = e.target.closest('[data-go]');
    if (b && !b.disabled) go(Number(b.getAttribute('data-go')));
  });

  // 교사용: 주소 끝에 #step=3 을 붙이면 (이미 지나간 단계라면) 그 단계로 바로 갑니다.
  var m = /step=(\d+)/.exec(location.hash);
  if (m && Number(m[1]) <= state.maxStep) state.step = Number(m[1]);

  render();
})();
