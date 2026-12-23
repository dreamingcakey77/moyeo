// 공통 도우미 함수
window.U = (() => {
  const $ = id => document.getElementById(id);

  // 사용자가 입력한 글자를 화면에 안전하게 넣기 위한 처리
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // 'YYYY-MM-DD' 문자열 <-> 날짜 (현지 시간 기준)
  const parse = s => { const [y, m, d] = (s || '').split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const WEEK = '일월화수목금토';
  const md = s => { if (!s) return ''; const d = parse(s); return `${d.getMonth() + 1}/${d.getDate()}(${WEEK[d.getDay()]})`; };
  const dday = s => {
    if (!s) return 'D-?';
    const n = Math.round((parse(s) - today()) / 864e5);
    return n > 0 ? `D-${n}` : n === 0 ? 'D-DAY' : `D+${-n}`;
  };

  const uid = () => Math.random().toString(36).slice(2, 10);
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // 비밀번호는 그대로 저장하지 않고 SHA-256으로 바꿔 저장 (시제품용)
  async function hash(s) {
    try {
      const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('moyeo:' + s));
      return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
    } catch (e) {
      let h = 0; for (const c of 'moyeo:' + s) h = (h * 31 + c.charCodeAt(0)) | 0; return 'x' + h;
    }
  }

  // 프로젝트 파스텔 색
  const PASTELS = [
    { c: '#FFD6E0', n: '딸기우유' }, { c: '#FFE2C6', n: '복숭아' }, { c: '#FFF3B0', n: '레몬' },
    { c: '#CFF2D8', n: '민트' }, { c: '#CDE8FF', n: '하늘' }, { c: '#E0D9FF', n: '라벤더' },
    { c: '#EFE1D1', n: '라떼' }, { c: '#E6E6EE', n: '구름' }
  ];
  const pastel = i => PASTELS[i % PASTELS.length].c;

  // 토스트 알림
  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }

  // 모달 창
  function modal(html, onMount) {
    close();
    const ov = document.createElement('div');
    ov.className = 'ov'; ov.id = 'ov';
    ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><button class="iconbtn mx" data-close aria-label="닫기">×</button>${html}</div>`;
    ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-close]')) close(); });
    document.body.appendChild(ov);
    onMount && onMount(ov);
    const f = ov.querySelector('input,button.btn'); f && f.focus();
  }
  function close() { const o = $('ov'); o && o.remove(); }
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

  // 확인 창 (브라우저 confirm 대신)
  function ask(text, yes, onYes) {
    modal(`<h2>${esc(text)}</h2><div class="acts" style="margin-top:22px"><button class="btn" id="askYes">${esc(yes)}</button><button class="btn ghost" data-close>취소</button></div>`,
      ov => ov.querySelector('#askYes').addEventListener('click', () => { close(); onYes(); }));
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('복사했어요'); }
    catch (e) { toast('복사가 막혀 있어요. 직접 선택해서 복사해 주세요'); }
  }

  return { $, esc, parse, ymd, today, WEEK, md, dday, uid, shuffle, hash, PASTELS, pastel, toast, modal, close, ask, copy };
})();
