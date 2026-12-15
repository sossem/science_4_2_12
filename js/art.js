/*
 * ③ 그림 카드에 쓰는 SVG 그림입니다. 이 앱을 위해 새로 그렸습니다.
 * 색 규칙: 더위 = 주황·빨강, 추위 = 파랑, 가뭄 = 갈색·노랑, 비·눈 = 남색·회색
 */
window.APP_ART = (function () {
  function thermo(x, level, color) {
    // level: 0(아주 낮음) ~ 1(아주 높음)
    var top = 20, bottom = 100, h = (bottom - top) * level;
    return '<g class="thermo">' +
      '<rect x="' + (x - 7) + '" y="' + (top - 6) + '" width="14" height="' + (bottom - top + 12) + '" rx="7" fill="#fff" stroke="#475569" stroke-width="2.5"/>' +
      '<rect x="' + (x - 3) + '" y="' + (bottom - h) + '" width="6" height="' + (h + 4) + '" fill="' + color + '" class="thermo-bar"/>' +
      '<circle cx="' + x + '" cy="' + (bottom + 10) + '" r="11" fill="' + color + '" stroke="#475569" stroke-width="2.5"/>' +
      '</g>';
  }

  var art = {
    heat:
      '<svg viewBox="0 0 200 140" xmlns="http://www.w3.org/2000/svg">' +
      '<rect width="200" height="140" fill="#fff4e0"/>' +
      '<rect y="112" width="200" height="28" fill="#f6c28b"/>' +
      '<g class="spin-slow" style="transform-origin:62px 46px"><g stroke="#f97316" stroke-width="4" stroke-linecap="round">' +
      '<line x1="62" y1="8" x2="62" y2="18"/><line x1="62" y1="74" x2="62" y2="84"/><line x1="24" y1="46" x2="34" y2="46"/><line x1="90" y1="46" x2="100" y2="46"/>' +
      '<line x1="35" y1="19" x2="42" y2="26"/><line x1="82" y1="66" x2="89" y2="73"/><line x1="35" y1="73" x2="42" y2="66"/><line x1="82" y1="26" x2="89" y2="19"/></g></g>' +
      '<circle cx="62" cy="46" r="22" fill="#fb923c"/><circle cx="62" cy="46" r="15" fill="#fdba74"/>' +
      '<g class="wave" fill="none" stroke="#ef4444" stroke-width="3" stroke-linecap="round">' +
      '<path d="M20 104 q6 -6 12 0 t12 0 t12 0"/><path d="M80 98 q6 -6 12 0 t12 0 t12 0"/></g>' +
      thermo(165, 0.92, '#ef4444') +
      '<g transform="translate(118 64)"><circle cx="0" cy="0" r="13" fill="#fde68a" stroke="#92400e" stroke-width="2"/>' +
      '<path d="M-5 4 q5 4 10 0" stroke="#92400e" stroke-width="2" fill="none"/><circle cx="-4" cy="-3" r="1.6" fill="#92400e"/><circle cx="4" cy="-3" r="1.6" fill="#92400e"/>' +
      '<path class="drip" d="M12 -6 q3 5 0 7 q-3 -2 0 -7z" fill="#38bdf8"/>' +
      '<rect x="-9" y="13" width="18" height="26" rx="6" fill="#f97316"/></g>' +
      '</svg>',

    cold:
      '<svg viewBox="0 0 200 140" xmlns="http://www.w3.org/2000/svg">' +
      '<rect width="200" height="140" fill="#e0f2fe"/>' +
      '<rect y="112" width="200" height="28" fill="#f8fafc"/>' +
      '<path d="M10 40 h110 v-8 h-110z" fill="#64748b"/>' +
      '<g fill="#bae6fd" stroke="#38bdf8" stroke-width="1.5">' +
      '<path d="M18 40 l5 34 l5 -34z"/><path d="M38 40 l4 22 l4 -22z"/><path d="M56 40 l5 40 l5 -40z"/><path d="M78 40 l4 26 l4 -26z"/><path d="M98 40 l5 32 l5 -32z"/></g>' +
      '<g class="snow" fill="#fff" stroke="#93c5fd" stroke-width="1">' +
      '<circle cx="30" cy="92" r="4"/><circle cx="70" cy="100" r="3.5"/><circle cx="110" cy="90" r="4"/><circle cx="140" cy="20" r="3.5"/><circle cx="50" cy="16" r="3"/></g>' +
      thermo(165, 0.08, '#2563eb') +
      '<g transform="translate(130 76)"><circle cx="0" cy="0" r="12" fill="#fde68a" stroke="#1e3a8a" stroke-width="2"/>' +
      '<rect x="-13" y="-3" width="26" height="6" rx="3" fill="#ef4444"/>' +
      '<rect x="-9" y="12" width="18" height="24" rx="6" fill="#2563eb"/></g>' +
      '</svg>',

    drought:
      '<svg viewBox="0 0 200 140" xmlns="http://www.w3.org/2000/svg">' +
      '<rect width="200" height="140" fill="#fef9c3"/>' +
      '<circle cx="165" cy="30" r="18" fill="#facc15"/>' +
      '<rect y="70" width="200" height="70" fill="#d6a76c"/>' +
      '<g stroke="#7c4a1e" stroke-width="2.5" fill="none" stroke-linecap="round">' +
      '<path d="M10 90 l18 8 l-6 14 l20 10"/><path d="M60 80 l10 16 l-12 10 l16 20"/><path d="M110 92 l14 4 l2 16 l18 8"/><path d="M160 84 l-8 16 l14 10 l-4 18"/></g>' +
      '<ellipse cx="70" cy="62" rx="55" ry="12" fill="#c08a4f" stroke="#7c4a1e" stroke-width="2"/>' +
      '<ellipse class="puddle" cx="70" cy="64" rx="16" ry="4" fill="#60a5fa"/>' +
      '<path d="M125 62 v-14" stroke="#65a30d" stroke-width="3"/><path d="M125 50 q-10 2 -12 10 M125 52 q8 4 6 12" stroke="#a16207" stroke-width="3" fill="none"/>' +
      '</svg>',

    storm:
      '<svg viewBox="0 0 200 140" xmlns="http://www.w3.org/2000/svg">' +
      '<rect width="200" height="140" fill="#cbd5e1"/>' +
      '<g fill="#475569"><circle cx="40" cy="26" r="18"/><circle cx="66" cy="20" r="20"/><circle cx="92" cy="28" r="16"/><rect x="28" y="26" width="76" height="18" rx="9"/></g>' +
      '<g class="rain" stroke="#1e3a8a" stroke-width="2.5" stroke-linecap="round">' +
      '<line x1="34" y1="50" x2="30" y2="62"/><line x1="48" y1="54" x2="44" y2="66"/><line x1="62" y1="50" x2="58" y2="62"/><line x1="76" y1="54" x2="72" y2="66"/><line x1="90" y1="50" x2="86" y2="62"/>' +
      '<line x1="40" y1="70" x2="36" y2="82"/><line x1="56" y1="74" x2="52" y2="86"/><line x1="70" y1="70" x2="66" y2="82"/><line x1="84" y1="74" x2="80" y2="86"/></g>' +
      '<rect x="0" y="100" width="112" height="40" fill="#3b82f6" opacity=".75" class="flood"/>' +
      '<rect x="20" y="84" width="16" height="30" fill="#64748b"/><circle cx="28" cy="80" r="8" fill="#94a3b8"/>' +
      '<g transform="translate(118 0)"><rect width="82" height="140" fill="#e2e8f0"/>' +
      '<path d="M12 80 l30 -24 l30 24z" fill="#b45309"/><rect x="18" y="80" width="48" height="36" fill="#fde68a"/>' +
      '<path d="M8 82 q34 -34 68 0 l0 -6 q-34 -36 -68 0z" fill="#fff"/>' +
      '<rect x="0" y="112" width="82" height="28" fill="#fff"/>' +
      '<g class="snow" fill="#fff"><circle cx="14" cy="20" r="3.5"/><circle cx="40" cy="34" r="3"/><circle cx="64" cy="16" r="3.5"/><circle cx="26" cy="50" r="3"/><circle cx="70" cy="46" r="3"/></g></g>' +
      '</svg>'
  };

  return {
    get: function (name) { return art[name] || ''; }
  };
})();
