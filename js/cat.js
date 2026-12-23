// 모여의 메인 캐릭터: 하얀 안경을 쓴 까만 고양이
window.Cat = (() => {
  const INK = '#141414', PINK = '#FFB3C7';

  // 120x120 상자 안의 얼굴
  const head = (happy) => `
    <path d="M16 44 L24 4 L52 30 Z" fill="${INK}"/><path d="M104 44 L96 4 L68 30 Z" fill="${INK}"/>
    <path d="M25 30 L28 14 L40 26 Z" fill="${PINK}"/><path d="M95 30 L92 14 L80 26 Z" fill="${PINK}"/>
    <ellipse cx="60" cy="64" rx="47" ry="41" fill="${INK}"/>
    ${happy
      ? `<path d="M34 63 Q40 56 46 63 M74 63 Q80 56 86 63" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"/>`
      : `<circle cx="40" cy="62" r="5" fill="#fff"/><circle cx="80" cy="62" r="5" fill="#fff"/>`}
    <g fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round">
      <circle cx="40" cy="61" r="15"/><circle cx="80" cy="61" r="15"/>
      <path d="M55 59 Q60 55 65 59"/><path d="M25 58 L15 54"/><path d="M95 58 L105 54"/>
    </g>
    <ellipse cx="27" cy="83" rx="7" ry="4" fill="${PINK}" opacity=".75"/><ellipse cx="93" cy="83" rx="7" ry="4" fill="${PINK}" opacity=".75"/>
    <path d="M56 79 L64 79 L60 84 Z" fill="${PINK}"/>
    <path d="M51 88 Q55.5 93 60 88 Q64.5 93 69 88" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <g stroke="#fff" stroke-width="1.6" opacity=".8"><path d="M14 76 L1 73 M14 82 L1 84 M106 76 L119 73 M106 82 L119 84"/></g>`;

  function svg(size = 120, o = {}) {
    const label = 'role="img" aria-label="하얀 안경을 쓴 까만 고양이"';
    if (!o.body) return `<svg class="cat" width="${size}" height="${size}" viewBox="0 0 120 120" ${label}>${head(o.happy)}</svg>`;
    return `<svg class="cat" width="${size}" height="${size}" viewBox="0 0 200 200" ${label}>
      <path d="M148 170 Q196 160 184 112" stroke="${INK}" stroke-width="14" fill="none" stroke-linecap="round"/>
      <ellipse cx="100" cy="152" rx="52" ry="42" fill="${INK}"/>
      <ellipse cx="76" cy="190" rx="16" ry="9" fill="${INK}"/><ellipse cx="124" cy="190" rx="16" ry="9" fill="${INK}"/>
      <g transform="translate(40 12)">${head(o.happy)}</g>
      ${o.wave ? `<g class="wave"><ellipse cx="156" cy="112" rx="13" ry="17" fill="${INK}"/><ellipse cx="156" cy="106" rx="5" ry="4" fill="${PINK}"/></g>` : ''}
    </svg>`;
  }
  return { svg };
})();
