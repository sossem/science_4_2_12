/*
 * 앱 동작입니다. 내용은 data/climate.js, 설정은 js/config.js에서 바꿉니다.
 */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG;
  var DATA = window.APP_DATA;
  var ART = window.APP_ART;
  var NEWS = window.APP_NEWS;
  var QUIZ = window.APP_QUIZ;

  var STEPS = [
    { key: 'start', label: '시작' },
    { key: 'letters', label: '① 편지 읽기' },
    { key: 'terms', label: '② 용어 살펴보기' },
    { key: 'match', label: '③ 예 알아보기' },
    { key: 'scrap', label: '④ 사례 찾기' },
    { key: 'reply', label: '⑤ 답장 쓰기' },
    { key: 'quiz', label: '⑥ 퀴즈 게임' },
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
      quiz: { res: {}, tries: {}, idx: 0, phase: 'main', retry: [], retryIdx: 0, retryRes: {}, done: false, first: null, passed: false },
      game: { best: 0, plays: 0, last: null },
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
    if (key === 'quiz' && !state.quiz.done && !state.quiz.passed) {
      return '퀴즈를 끝까지 풀면 마무리로 갈 수 있어요. (남은 문제 ' + quizLeft() + '개)';
    }
    return '';
  }

  /* ---------- 화면 그리기 ---------- */

  var app = $('#app');
  var drag = null;

  function go(step) {
    if (step < 0 || step >= STEPS.length) return;
    stopGame();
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
        '<li><b>답장 쓰기</b> 편지 한 통을 골라 답장을 써요.</li>' +
        '<li><b>퀴즈 게임</b> 퀴즈를 풀고 보너스 게임에 도전해요.</li></ol>' +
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
        '<p class="guide">기후 신문을 읽거나 스마트 기기로 사례를 찾아 스크랩해요. 찾은 곳(출처)을 꼭 밝혀요.</p>' +
        '<div class="scrap-tabs" role="tablist">' +
        '<button type="button" role="tab" class="tab" data-tab="paper" aria-selected="' + (scrapTab === 'paper') + '">📰 기후 신문 읽기</button>' +
        '<button type="button" role="tab" class="tab" data-tab="self" aria-selected="' + (scrapTab === 'self') + '">🔎 직접 찾기</button></div>' +
        '<div class="scrap-layout">' +
        (scrapTab === 'paper' ? paperHtml() : '<div class="card scrap-form">' +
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
        '<button type="button" class="btn primary" id="sc-add">스크랩</button></div>') +
        '<div class="scrap-list"><h3>나의 스크랩 <span class="count">' + n + '개</span></h3>' +
        (n ? state.scraps.map(scrapCard).join('') : '<p class="empty">아직 스크랩한 사례가 없어요.</p>') +
        (n >= CFG.minScraps ? '<p class="small-note">더 찾았다면 계속 스크랩해도 좋아요.</p>' : '') +
        '</div></div>' +
        navButtons('scrap');
    },
    bind: function () {
      $all('[data-tab]').forEach(function (b) {
        b.addEventListener('click', function () {
          scrapTab = b.getAttribute('data-tab'); render();
          var nb = $('[data-tab="' + scrapTab + '"]'); if (nb) nb.focus();
        });
      });
      $all('[data-del]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (!window.confirm('이 스크랩을 지울까요?')) return;
          state.scraps.splice(Number(b.getAttribute('data-del')), 1);
          save(); render();
        });
      });
      if (scrapTab === 'paper') { bindPaper(); return; }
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
    }
  };

  /* ④-1 기후 신문 읽기 (data/news.js) */

  var scrapTab = 'paper';
  var openArticle = null;
  var newsDraft = {};   // 기사 id -> { tries, picked, kind, result, what, msg, msgKind }

  function articleById(id) { return NEWS.articles.filter(function (a) { return a.id === id; })[0]; }
  function isScrapped(id) { return state.scraps.some(function (s) { return s.articleId === id; }); }

  function paperHtml() {
    return '<div class="paper">' +
      '<div class="paper-masthead"><p class="paper-name">' + esc(NEWS.paper) + '</p>' +
      '<p class="paper-notice">' + esc(NEWS.notice) + '</p></div>' +
      '<p class="small-note paper-how">① 기사 제목을 눌러 읽어요. ② 어떤 현상인지 골라요. ③ 한 줄로 정리해 스크랩해요.</p>' +
      NEWS.articles.map(articleHtml).join('') + '</div>';
  }

  function articleHtml(a) {
    var open = openArticle === a.id;
    var done = isScrapped(a.id);
    var d = newsDraft[a.id] || {};
    var html = '<article class="news-card' + (open ? ' is-open' : '') + (done ? ' is-scrapped' : '') + '" id="news-' + a.id + '">' +
      '<button type="button" class="news-head" data-news="' + a.id + '" aria-expanded="' + open + '">' +
      '<span class="news-emoji" aria-hidden="true">' + a.emoji + '</span>' +
      '<span class="news-title">' + esc(a.headline) + '</span>' +
      '<span class="news-badge">' + (done ? '✓ 스크랩함' : open ? '접기' : '읽기') + '</span></button>';
    if (!open) return html + '</article>';
    html += '<div class="news-body">' + a.body.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') +
      '<p class="news-src">' + esc(NEWS.paper) + ' (학습용 기사)</p></div>';
    if (done) return html + '<p class="feedback good"><span aria-hidden="true">○</span> 스크랩한 기사예요. 오른쪽 "나의 스크랩"에서 볼 수 있어요.</p></article>';
    var kinds = DATA.scrapKinds.filter(function (k) { return k !== '기타'; });
    html += '<div class="news-scrap">' +
      '<fieldset class="field"><legend>1. 기사 속 현상은 무엇인가요?</legend><div class="kind-chips">' +
      kinds.map(function (k) {
        var cls = d.kind && k === a.kind ? ' is-right' : (d.picked === k && k !== a.kind ? ' is-wrong' : '');
        var mark = cls === ' is-right' ? '○ ' : cls === ' is-wrong' ? '✕ ' : '';
        return '<button type="button" class="chip' + cls + '" data-akind="' + esc(k) + '"' + (d.kind ? ' disabled' : '') + '>' + mark + esc(k) + '</button>';
      }).join('') + '</div></fieldset>' +
      '<p class="feedback ' + (d.msgKind || '') + '" aria-live="polite">' + (d.msg || '') + '</p>';
    if (d.kind) {
      html += '<p class="news-meta">언제: <b>' + esc(a.when) + '</b> · 어디서: <b>' + esc(a.where) + '</b></p>' +
        '<label class="field"><span>2. 어떤 일이 있었는지 내 말로 한 줄 정리해요</span>' +
        '<textarea id="news-what" rows="2" maxlength="150" placeholder="' + esc(a.summary) + '">' + esc(d.what || '') + '</textarea></label>' +
        '<p class="feedback" id="news-fb" aria-live="polite"></p>' +
        '<button type="button" class="btn primary" id="news-add">스크랩</button>';
    }
    return html + '</div></article>';
  }

  function bindPaper() {
    $all('[data-news]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-news');
        openArticle = openArticle === id ? null : id;
        render();
        var el = $('#news-' + id);
        if (el) { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); var h = $('.news-head', el); if (h) h.focus({ preventScroll: true }); }
      });
    });
    if (!openArticle) return;
    var a = articleById(openArticle);
    var d = newsDraft[a.id] || (newsDraft[a.id] = { tries: 0 });
    $all('[data-akind]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-akind');
        d.picked = k;
        if (k === a.kind) {
          d.kind = a.kind; d.result = d.tries ? 'second' : 'first';
          d.msg = '<span aria-hidden="true">○</span> 맞아요! 이 기사는 ' + esc(a.kind) + '에 대한 기사예요.'; d.msgKind = 'good';
        } else {
          d.tries += 1;
          if (d.tries >= 2) {
            d.kind = a.kind; d.result = 'shown';
            d.msg = '정답은 "' + esc(a.kind) + '"' + ieyo(a.kind) + '. 기사를 다시 읽고 ' + esc(a.kind) + '에 대한 문장을 찾아봐요.'; d.msgKind = 'info';
          } else {
            d.msg = '다시 생각해 봐요. ' + esc(a.hint); d.msgKind = 'hint';
          }
        }
        render();
        var t = $('#news-what') || $('#news-' + a.id + ' .feedback');
        if (t) t.scrollIntoView({ block: 'center', behavior: 'smooth' });
      });
    });
    var ta = $('#news-what');
    if (ta) ta.addEventListener('input', function () { d.what = ta.value; });
    var add = $('#news-add');
    if (add) add.addEventListener('click', function () {
      var what = String(d.what || '').trim();
      if (!what) { say($('#news-fb'), '2번 칸이 비어 있어요. 기사에서 어떤 일이 있었는지 한 줄로 써 봐요.', 'hint'); ta.focus(); return; }
      if (textLen(what) < 8) { say($('#news-fb'), '조금 더 자세히 써 봐요. 무슨 일이 있었는지 한 문장으로 써요.', 'hint'); ta.focus(); return; }
      state.scraps.push({
        kind: a.kind, when: a.when, where: a.where, what: what,
        source: NEWS.paper + ' 「' + a.headline + '」 (학습용 기사)',
        articleId: a.id, kindResult: d.result
      });
      delete newsDraft[a.id];
      save(); render();
    });
  }

  function scrapCard(s, i) {
    return '<div class="scrap-card"><p class="scrap-head">' + (s.articleId ? '<span aria-hidden="true">📰</span> ' : '') +
      '<span class="kind-tag kind-' + esc(s.kind) + '">' + esc(s.kind) + '</span> ' +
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

  // ⑥ 퀴즈 게임 (data/quiz.js)
  var qUI = {};   // 지금 문제의 화면 상태: { picked, msg, kind, answered }

  function quizChoices(q) { return q.type === 'ox' ? ['○ 맞아요', '✕ 아니에요'] : q.choices; }
  function quizAnswer(q) { return q.type === 'ox' ? (q.answer ? 0 : 1) : q.answer; }

  function quizLeft() {
    var z = state.quiz, n = QUIZ.questions.length;
    if (z.done) return 0;
    if (z.phase === 'retry') return z.retry.length - z.retryIdx - (qUI.answered ? 1 : 0);
    return n - Object.keys(z.res).length + 0;
  }

  function firstCount() {
    var z = state.quiz;
    return QUIZ.questions.filter(function (q, i) { return z.res[i] === 'first'; }).length;
  }

  SCREENS.quiz = {
    html: function () {
      var z = state.quiz, n = QUIZ.questions.length;
      var body;
      if (z.done) {
        var first = z.first == null ? firstCount() : z.first;
        body = '<div class="card quiz-done">' +
          '<p class="quiz-score">🏅 처음 풀 때 한 번에 맞힌 문제: <b>' + first + '개</b> / ' + n + '개</p>' +
          '<p>' + (first === n ? '모든 문제를 한 번에 맞혔어요. 대단해요!' : '틀렸던 문제도 다시 풀어 보았어요. 끝까지 잘했어요.') + '</p>' +
          '<button type="button" class="btn ghost" id="quiz-again">퀴즈 다시 풀기</button> <span class="small-note">다시 풀어도 처음 기록은 남아요.</span></div>' +
          '<div class="card game" id="game">' + gameHtml() + '</div>';
      } else {
        var idx = z.phase === 'retry' ? z.retry[z.retryIdx] : z.idx;
        var q = QUIZ.questions[idx];
        var ans = quizAnswer(q);
        var label = z.phase === 'retry'
          ? '틀렸던 문제 다시 풀기 ' + (z.retryIdx + 1) + ' / ' + z.retry.length
          : '문제 ' + (z.idx + 1) + ' / ' + n;
        var pct = z.phase === 'retry' ? (z.retryIdx / z.retry.length) : (z.idx / n);
        body = '<div class="card quiz-card">' +
          '<div class="quiz-top"><span class="quiz-label">' + esc(label) + '</span>' +
          '<span class="quiz-type">' + (q.type === 'ox' ? '○✕ 퀴즈' : '고르기 퀴즈') + '</span></div>' +
          '<div class="quiz-bar" aria-hidden="true"><span style="transform:scaleX(' + pct.toFixed(3) + ')"></span></div>' +
          '<p class="quiz-q">' + esc(q.q) + '</p>' +
          '<div class="choices' + (q.type === 'ox' ? ' ox' : '') + '">' + quizChoices(q).map(function (c, i) {
            var cls = '', mark = '';
            if (qUI.answered && i === ans) { cls = 'is-right'; mark = q.type === 'ox' ? '' : '<span class="mark" aria-hidden="true">○</span> '; }
            else if (qUI.picked === i) { cls = 'is-wrong'; mark = q.type === 'ox' ? '' : '<span class="mark" aria-hidden="true">✕</span> '; }
            return '<button type="button" class="choice ' + cls + '" data-q="' + i + '"' + (qUI.answered ? ' disabled' : '') + '>' + mark + esc(c) + '</button>';
          }).join('') + '</div>' +
          '<p class="feedback ' + (qUI.kind || '') + '" aria-live="polite">' + (qUI.msg || '') + '</p>' +
          (qUI.answered ? '<button type="button" class="btn primary" id="quiz-next">' + quizNextLabel() + '</button>' : '') +
          '</div>';
      }
      return '<h2>⑥ 퀴즈 게임</h2>' +
        '<p class="guide">오늘 배운 것을 퀴즈로 확인해요. 퀴즈를 다 풀면 보너스 게임에 도전할 수 있어요.</p>' +
        body + navButtons('quiz');
    },
    bind: function () {
      $all('[data-q]').forEach(function (b) {
        b.addEventListener('click', function () { answerQuiz(Number(b.getAttribute('data-q'))); });
      });
      var nx = $('#quiz-next');
      if (nx) nx.addEventListener('click', nextQuiz);
      var ag = $('#quiz-again');
      if (ag) ag.addEventListener('click', function () {
        var z = state.quiz;
        if (z.first == null) z.first = firstCount();
        z.res = {}; z.tries = {}; z.idx = 0; z.phase = 'main'; z.retry = []; z.retryIdx = 0; z.retryRes = {}; z.done = false;
        qUI = {}; stopGame(); G = null;
        save(); render();
      });
      if (state.quiz.done) bindGame();
    }
  };

  function quizNextLabel() {
    var z = state.quiz, n = QUIZ.questions.length;
    if (z.phase === 'main' && z.idx < n - 1) return '다음 문제';
    if (z.phase === 'retry' && z.retryIdx < z.retry.length - 1) return '다음 문제';
    if (z.phase === 'main' && QUIZ.questions.some(function (q, i) { return z.res[i] !== 'first'; })) return '틀렸던 문제 다시 풀기';
    return '결과 보기';
  }

  function answerQuiz(i) {
    var z = state.quiz;
    if (qUI.answered) return;
    var idx = z.phase === 'retry' ? z.retry[z.retryIdx] : z.idx;
    var q = QUIZ.questions[idx];
    var ans = quizAnswer(q);
    var answerText = q.type === 'ox' ? (q.answer ? '○' : '✕') : quizChoices(q)[ans];
    if (z.phase === 'retry') {
      qUI.answered = true;
      if (i === ans) { z.retryRes[idx] = 'ok'; qUI.msg = '<span aria-hidden="true">○</span> 맞아요! ' + esc(q.explain); qUI.kind = 'good'; }
      else { z.retryRes[idx] = 'no'; qUI.picked = i; qUI.msg = '정답은 "' + esc(answerText) + '"' + ieyo(answerText) + '. ' + esc(q.explain); qUI.kind = 'info'; }
    } else if (i === ans) {
      z.res[idx] = z.tries[idx] ? 'second' : 'first';
      qUI.answered = true; qUI.msg = '<span aria-hidden="true">○</span> 맞아요! ' + esc(q.explain); qUI.kind = 'good';
    } else {
      z.tries[idx] = (z.tries[idx] || 0) + 1;
      qUI.picked = i;
      if (z.tries[idx] >= 2) {
        z.res[idx] = 'shown'; qUI.answered = true;
        qUI.msg = '정답은 "' + esc(answerText) + '"' + ieyo(answerText) + '. ' + esc(q.explain); qUI.kind = 'info';
      } else {
        qUI.msg = '다시 생각해 봐요. ' + esc(q.hint); qUI.kind = 'hint';
      }
    }
    save(); render();
    var f = $('#quiz-next') || $('.quiz-card .feedback');
    if (f) f.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if ($('#quiz-next')) $('#quiz-next').focus({ preventScroll: true });
  }

  function nextQuiz() {
    var z = state.quiz, n = QUIZ.questions.length;
    qUI = {};
    if (z.phase === 'main') {
      if (z.idx < n - 1) { z.idx += 1; }
      else {
        z.retry = QUIZ.questions.map(function (q, i) { return i; }).filter(function (i) { return z.res[i] !== 'first'; });
        if (z.retry.length) { z.phase = 'retry'; z.retryIdx = 0; }
        else { z.done = true; }
      }
    } else if (z.retryIdx < z.retry.length - 1) {
      z.retryIdx += 1;
    } else {
      z.done = true;
    }
    if (z.done && z.first == null) z.first = firstCount();
    if (z.done) z.passed = true;
    save(); render();
    var h = $('.quiz-q') || $('.quiz-done');
    if (h) h.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  /* 보너스 게임: 기후 신호 분류 */
  var G = null;   // { running, left, score, miss, order, pos, msg, kind, finished, newBest }

  function stopGame() {
    if (G && G.timer) { clearInterval(G.timer); G.timer = null; }
    if (G) G.running = false;
  }

  function binLabel(id) { return QUIZ.gameBins.filter(function (b) { return b.id === id; })[0].label; }

  function gameHtml() {
    var best = state.game.best;
    var head = '<h3>🎮 보너스 게임: 기후 신호 분류</h3>';
    if (!G || (!G.running && !G.finished)) {
      return head + '<p>카드에 나온 일이 어떤 현상인지 알맞은 칸을 눌러요. 시간은 <b>' + CFG.gameSeconds + '초</b>예요.</p>' +
        '<p class="small-note">내 최고 기록: ' + best + '개</p>' +
        '<button type="button" class="btn primary big" id="game-start">게임 시작</button>';
    }
    if (G.finished) {
      return head + '<p class="game-result">⏰ 시간 끝! <b>' + G.score + '개</b> 맞혔어요.</p>' +
        '<p>' + (G.newBest ? '내 최고 기록을 새로 세웠어요!' : '내 최고 기록은 ' + best + '개예요. 한 번 더 도전해 볼까요?') + '</p>' +
        '<button type="button" class="btn primary" id="game-start">한 번 더</button>';
    }
    var card = QUIZ.gameCards[G.order[G.pos % G.order.length]];
    return head +
      '<div class="game-top"><span class="game-time" id="game-time">⏱ 남은 시간 ' + G.left + '초</span>' +
      '<span class="game-score">맞힌 수 <b>' + G.score + '</b>개</span></div>' +
      '<div class="game-timebar" aria-hidden="true"><span id="game-timebar" style="transform:scaleX(' + (G.left / CFG.gameSeconds).toFixed(3) + ')"></span></div>' +
      '<p class="game-card" id="game-card">' + esc(card.text) + '</p>' +
      '<div class="game-bins">' + QUIZ.gameBins.map(function (b) {
        return '<button type="button" class="bin bin-' + b.id + '" data-bin="' + b.id + '"><span aria-hidden="true">' + b.emoji + '</span> ' + esc(b.label) + '</button>';
      }).join('') + '</div>' +
      '<p class="feedback ' + (G.kind || '') + '" aria-live="polite">' + (G.msg || '') + '</p>';
  }

  function drawGame() {
    var box = $('#game');
    if (!box) return;
    box.innerHTML = gameHtml();
    bindGame();
  }

  function bindGame() {
    var st = $('#game-start');
    if (st) st.addEventListener('click', startGame);
    $all('[data-bin]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!G || !G.running) return;
        var card = QUIZ.gameCards[G.order[G.pos % G.order.length]];
        var pick = b.getAttribute('data-bin');
        if (pick === card.kind) {
          G.score += 1; G.msg = '<span aria-hidden="true">○</span> 맞아요! ' + esc(binLabel(card.kind)); G.kind = 'good';
        } else {
          G.miss += 1; G.msg = '<span aria-hidden="true">✕</span> "' + esc(card.text) + '"는 ' + esc(binLabel(card.kind)) + ' 칸이에요.'; G.kind = 'hint';
        }
        G.pos += 1;
        if (G.pos % G.order.length === 0) G.order = shuffle(G.order);
        drawGame();
        var nb = $('[data-bin="' + pick + '"]'); if (nb) nb.focus({ preventScroll: true });
      });
    });
  }

  function startGame() {
    stopGame();
    G = { running: true, finished: false, left: CFG.gameSeconds, score: 0, miss: 0, pos: 0, msg: '', kind: '',
      order: shuffle(QUIZ.gameCards.map(function (c, i) { return i; })) };
    drawGame();
    var box = $('#game'); if (box) box.scrollIntoView({ block: 'start', behavior: 'smooth' });
    G.timer = setInterval(function () {
      if (!G || !G.running) return;
      G.left -= 1;
      if (G.left <= 0) { endGame(); return; }
      var t = $('#game-time'); if (t) t.textContent = '⏱ 남은 시간 ' + G.left + '초';
      var bar = $('#game-timebar'); if (bar) bar.style.transform = 'scaleX(' + (G.left / CFG.gameSeconds).toFixed(3) + ')';
    }, 1000);
  }

  function endGame() {
    stopGame();
    G.finished = true;
    G.newBest = G.score > state.game.best;
    if (G.newBest) state.game.best = G.score;
    state.game.plays += 1;
    state.game.last = G.score;
    save();
    drawGame();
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
        '<section><h4>⑥ 퀴즈 게임</h4><ul>' +
        '<li>퀴즈: ' + (state.quiz.first == null ? '아직 안 했어요' : '처음 풀 때 한 번에 맞힌 문제 ' + state.quiz.first + '개 / ' + QUIZ.questions.length + '개') + '</li>' +
        '<li>보너스 게임: ' + (state.game.plays ? '내 최고 기록 ' + state.game.best + '개 (' + state.game.plays + '번 도전)' : '도전하지 않았어요') + '</li>' +
        '</ul></section>' +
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
        stopGame(); G = null; qUI = {};
        newsDraft = {}; openArticle = null; scrapTab = 'paper';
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
