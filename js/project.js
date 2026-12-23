// 프로젝트 화면: 회의록, 결정 모아보기, 할 일·카톡 공유, 역할 가챠, 팀원, 설정
window.Project = (() => {
  const { $, esc, md, dday, ymd, today, parse, WEEK, uid, shuffle, PASTELS, pastel } = U;
  let P = null, view = 'notes', selDate = null, selId = null, calY, calM, autoPick = false;
  let recTimer = null, recSec = 0, recFor = null, saveT = null, spinning = false;
  const saveP = () => Store.saveMeta(P);
  const saveM = m => Store.saveMeeting(P, m);
  let pendM = null;
  const saveMSoon = m => { pendM = m; clearTimeout(saveT); saveT = setTimeout(flushM, 500); };
  const flushM = () => { clearTimeout(saveT); if (pendM) { saveM(pendM); pendM = null; } };
  // 내가 이 회의록에 아직 저장 안 된 수정이 있는지 (있으면 팀원 변경과 충돌로 본다)
  const isEditing = id => !!pendM && pendM.id === id;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const NAV = [['notes', '회의록'], ['decisions', '결정 모아보기'], ['tasks', '할 일 · 카톡 공유'], ['gacha', '역할 가챠'], ['team', '팀원'], ['settings', '프로젝트 설정']];
  const byDate = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
  const meeting = () => P.meetings.find(m => m.id === selId);
  const decisions = m => m.blocks.filter(b => b.t === 'decision' && b.x.trim());
  const allDecisions = () => P.meetings.reduce((n, m) => n + decisions(m).length, 0);
  const names = () => P.members.map(m => m.name);
  const avatar = (m, i, cls = '') => `<span class="av ${cls}${m.status === 'invited' ? ' inv' : ''}" style="background:${pastel(i)}" title="${esc(m.name)}">${esc(m.name.slice(0, 1))}</span>`;
  const fmtDur = s => s ? `${Math.floor(s / 60)}분` : '';

  /* ---------- 열기 ---------- */
  function open(p) {
    if (!P || P.id !== p.id) {
      P = p; view = 'notes';
      const last = p.meetings.slice().sort(byDate).pop();
      selId = last ? last.id : null; selDate = last ? last.date : ymd(today());
      autoPick = !last;   // 공유 모드에서 회의록이 나중에 도착하면 최근 회의를 골라준다
      const d = parse(selDate); calY = d.getFullYear(); calM = d.getMonth();
    } else P = p;
    Store.watch(P, isEditing);
    shell();
    if (Project.justCreated) { Project.justCreated = false; invite(true); }
  }

  function shell() {
    const u = Store.me();
    $('app').innerHTML = `<div class="ws" style="--pc:${esc(P.color)}">
      <aside class="side">
        <a class="logo" href="#projects"><span class="lc">${Cat.svg(34)}</span><span>모여</span></a>
        <div class="pj"><span class="sw"></span><div><b>${esc(P.name)}</b><small>${esc(P.team)}</small></div></div>
        <nav>${NAV.map(([k, l]) => `<button class="nav${view === k ? ' on' : ''}" data-view="${k}">${l}${k === 'decisions' ? `<span class="cnt" id="decCnt">${allDecisions()}</span>` : ''}</button>`).join('')}</nav>
        <div class="side-b"><a href="#projects">← 프로젝트 목록</a><div>${esc((Store.myMember(P) || u).name)}님${Store.shared ? '' : ' · <button class="linkbtn" data-act="logout">로그아웃</button>'}</div></div>
      </aside>
      <main class="main">
        <header class="phead">
          <div><p class="crumb">${esc(P.team)}${P.course ? ' · ' + esc(P.course) : ''}</p><h1>${esc(P.name)}</h1></div>
          <div class="phead-r">
            <div class="dd"><b>${dday(P.deadline)}</b><small>${md(P.deadline)} 마감</small></div>
            <div class="avs">${P.members.map((m, i) => avatar(m, i)).join('')}</div>
            <button class="btn" data-act="invite">팀원 초대하기</button>
          </div>
        </header>
        ${joinBar()}
        <div id="view"></div>
      </main></div>`;
    renderView();
  }

  function renderView() {
    ({ notes, decisionsView, tasks, gacha, team, settings })[view === 'decisions' ? 'decisionsView' : view]();
  }
  function go(v) {
    view = v;
    document.querySelectorAll('.nav').forEach(n => n.classList.toggle('on', n.dataset.view === v));
    renderView();
  }

  /* ---------- 회의록 ---------- */
  function notes() {
    $('view').innerHTML = `<div class="notes">
      <div class="nleft">
        <div class="box">
          <div class="calhd"><button class="iconbtn" data-cal="-1" aria-label="이전 달">‹</button><h4 id="calT"></h4><button class="iconbtn" data-cal="1" aria-label="다음 달">›</button></div>
          <div class="cal" id="cal"></div>
          <div class="legend"><span>● 회의한 날</span><span class="lg nx">다음 회의</span><span class="lg dl">마감일</span></div>
        </div>
        <button class="btn full" data-act="newnote" style="margin:14px 0">+ 새 회의록</button>
        <div class="box"><h4 style="font-size:18px">모든 회의</h4><ul class="mlist" id="mlist"></ul></div>
      </div>
      <div id="doc"></div></div>`;
    renderCal(); renderList(); renderDoc();
  }

  function renderCal() {
    $('calT').textContent = `${calY}년 ${calM + 1}월`;
    const first = new Date(calY, calM, 1), days = new Date(calY, calM + 1, 0).getDate();
    const has = new Set(P.meetings.map(m => m.date)), t = ymd(today());
    let h = [...WEEK].map(w => `<span class="h">${w}</span>`).join('') + '<span></span>'.repeat(first.getDay());
    for (let d = 1; d <= days; d++) {
      const k = ymd(new Date(calY, calM, d));
      const c = [has.has(k) && 'has', k === P.next.date && 'nx', k === P.deadline && 'dl', k === t && 'today', k === selDate && 'sel'].filter(Boolean).join(' ');
      h += `<button class="${c}" data-day="${k}" aria-label="${md(k)}${has.has(k) ? ' 회의 있음' : ''}">${d}</button>`;
    }
    $('cal').innerHTML = h;
  }

  function renderList() {
    const list = P.meetings.slice().sort(byDate).reverse();
    $('mlist').innerHTML = list.map(m => {
      const n = decisions(m).length;
      return `<li class="${m.id === selId ? 'on' : ''}"><button data-open="${m.id}"><span class="d">${md(m.date)}${n ? ` · <span class="stars">★ 결정 ${n}</span>` : ''}</span><span class="t">${esc(m.title || '제목 없는 회의')}</span></button></li>`;
    }).join('') || '<li class="mut" style="padding:8px 4px">아직 회의록이 없어요</li>';
  }

  function renderDoc() {
    const m = meeting();
    if (!m) {
      $('doc').innerHTML = `<div class="nonote">${Cat.svg(130)}<div><h3>${md(selDate)}에는 회의가 없었어요</h3>
        <p class="mut">이 날짜로 회의록을 만들어 둘까요?</p><button class="btn" data-act="newnote" data-date="${selDate}" style="margin-top:12px">이 날 회의록 만들기</button></div></div>`;
      return;
    }
    const sameDay = P.meetings.filter(x => x.date === m.date);
    const rec = recFor === m.id;
    $('doc').innerHTML = `<article class="doc">
      ${sameDay.length > 1 ? `<div class="sameday">이 날 회의 ${sameDay.length}개: ${sameDay.map(x => `<button class="chip" aria-pressed="${x.id === m.id}" data-open="${x.id}">${esc(x.title || '제목 없음')}</button>`).join('')}</div>` : ''}
      <input class="doc-title" id="mTitle" value="${esc(m.title)}" placeholder="회의 제목" aria-label="회의 제목">
      <div class="doc-meta">
        <input type="date" id="mDate" value="${m.date}" aria-label="회의 날짜">
        <div class="rec${rec ? ' on' : ''}"><span class="dot"></span><span id="recT">${rec ? clock(recSec) : (m.dur ? '회의 시간 ' + fmtDur(m.dur) : '00:00')}</span></div>
        <button class="btn sm${rec ? '' : ' ghost'}" data-act="rec">${rec ? '회의 끝내기' : '회의 시작'}</button>
        <button class="linkbtn mut" data-act="delnote" style="margin-left:auto">회의록 삭제</button>
      </div>
      <div class="att"><span class="mut">참석</span>${names().map(n => `<button class="chip" data-att="${esc(n)}" aria-pressed="${m.att.includes(n)}">${esc(n)}</button>`).join('')}</div>
      <div class="tools"><span class="mut">블록 추가</span>
        <button data-add="p">텍스트</button><button data-add="h">소제목</button><button data-add="ul">목록</button><button data-add="todo">체크</button>
        <button data-add="decision" class="dec">★ 결정 사항</button>
        <span class="mut hint">빠른 입력: # 소제목 · - 목록 · [] 체크 · ! 결정</span></div>
      <div class="blocks" id="blocks">${m.blocks.map(blockHtml).join('')}</div>
      <button class="addline" data-add="p">+ 클릭해서 이어 쓰기</button>
    </article>`;
  }

  const PH = { p: '내용을 적어보세요', h: '소제목', ul: '목록', todo: '할 일', decision: '결정한 내용을 적어주세요' };
  function blockHtml(b) {
    const head = b.t === 'ul' ? '•' : b.t === 'todo' ? `<input type="checkbox" data-chk="${b.id}" ${b.done ? 'checked' : ''} aria-label="완료">` : b.t === 'decision' ? '★ 결정' : '';
    return `<div class="blk b-${b.t}${b.done ? ' done' : ''}" data-id="${b.id}"><span class="bh">${head}</span><div class="bx" contenteditable="true" data-ph="${PH[b.t]}">${esc(b.x)}</div><button class="bdel" data-bdel="${b.id}" aria-label="블록 삭제" tabindex="-1">×</button></div>`;
  }
  function renderBlocks(focusId, atStart) {
    $('blocks').innerHTML = meeting().blocks.map(blockHtml).join('');
    if (focusId) focusBlock(focusId, atStart);
    $('decCnt').textContent = allDecisions();
  }
  function focusBlock(id, atStart) {
    const el = document.querySelector(`.blk[data-id="${id}"] .bx`); if (!el) return;
    el.focus();
    const r = document.createRange(); r.selectNodeContents(el); r.collapse(!!atStart);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  function addBlock(t, afterId) {
    const m = meeting(), b = { id: uid(), t, x: '', done: false };
    const i = afterId ? m.blocks.findIndex(x => x.id === afterId) + 1 : m.blocks.length;
    m.blocks.splice(i, 0, b); saveM(m); renderBlocks(b.id);
  }

  const TEMPLATE = () => [['h', '안건'], ['ul', ''], ['h', '논의 내용'], ['p', ''], ['h', '결정 사항'], ['decision', ''], ['h', '다음까지 할 일'], ['todo', '']]
    .map(([t, x]) => ({ id: uid(), t, x, done: false }));
  function newNote(date) {
    const d = date || ymd(today());
    const n = P.meetings.length + 1;
    const m = { id: uid(), date: d, title: `${n}차 회의`, att: names(), dur: 0, blocks: TEMPLATE() };
    P.meetings.push(m); saveM(m);
    selId = m.id; selDate = d; const dd = parse(d); calY = dd.getFullYear(); calM = dd.getMonth();
    if (view !== 'notes') go('notes'); else { renderCal(); renderList(); renderDoc(); }
    setTimeout(() => $('mTitle') && $('mTitle').select(), 0);
  }
  const clock = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  /* ---------- 결정 모아보기 ---------- */
  function decisionsView() {
    $('view').innerHTML = `<div class="vhead"><div><h2>결정 모아보기</h2><p class="mut" style="margin:4px 0 0">회의록의 ★ 결정 사항 블록이 날짜순으로 여기 모여요.</p></div>
      <input id="dq" type="search" placeholder="결정 사항 검색" aria-label="결정 사항 검색"></div><div id="dlist"></div>`;
    const draw = () => {
      const q = $('dq').value.trim();
      const hi = s => q ? esc(s).split(esc(q)).join(`<mark>${esc(q)}</mark>`) : esc(s);
      const groups = P.meetings.slice().sort(byDate).reverse()
        .map(m => [m, decisions(m).filter(b => !q || b.x.includes(q))]).filter(([, ds]) => ds.length);
      $('dlist').innerHTML = groups.map(([m, ds]) => `<section class="dgroup"><div class="dg-d"><b>${md(m.date)}</b><span class="mut">${esc(m.title)}</span><br><button class="linkbtn" data-open="${m.id}">회의록 보기 →</button></div>
        <ul class="dlist">${ds.map(b => `<li>${hi(b.x)}</li>`).join('')}</ul></section>`).join('')
        || `<div class="nonote" style="min-height:360px">${Cat.svg(110)}<div><h3>${q ? '찾는 결정이 없어요' : '아직 모인 결정이 없어요'}</h3><p class="mut">회의록에서 ★ 결정 사항 블록을 쓰면 여기에 모여요.</p></div></div>`;
    };
    $('dq').addEventListener('input', draw); draw();
  }

  /* ---------- 할 일 · 카톡 공유 ---------- */
  function tasks() {
    $('view').innerHTML = `<div class="two">
      <div>
        <div class="box"><h3>다음 회의</h3>
          <div class="frow3"><div><label class="f" for="nD">날짜</label><input type="date" id="nD" value="${esc(P.next.date)}"></div>
          <div><label class="f" for="nT">시간</label><input type="time" id="nT" value="${esc(P.next.time)}"></div>
          <div><label class="f" for="nP">장소</label><input id="nP" value="${esc(P.next.place)}" placeholder="예: 도서관 스터디룸"></div></div></div>
        <div class="box" style="margin-top:18px"><h3>할 일 배정</h3>
          <form class="row3" id="tf">
            <div><label class="f" for="tW">누가</label><select id="tW">${names().map(n => `<option>${esc(n)}</option>`).join('')}</select></div>
            <div><label class="f" for="tX">무엇을</label><input id="tX" placeholder="할 일"></div>
            <div><label class="f" for="tD">언제까지</label><input type="date" id="tD"></div>
            <button class="btn" type="submit">추가</button></form>
          <ul class="tasks" id="tl"></ul></div>
        <div class="box" style="margin-top:18px"><h3>누가 얼마나 했나</h3><p class="mut" style="margin:-6px 0 10px">완료한 할 일이 기록으로 남아서 무임승차를 줄여요.</p><div class="contrib" id="ct"></div></div>
      </div>
      <div class="box sticky"><h3>카톡 공유</h3><p class="mut" style="margin:-6px 0 12px">단톡방에 붙여넣을 메시지예요. 최근 회의의 결정 사항도 같이 들어가요.</p>
        <div class="phone"><div class="sender">${esc(P.team)} 단톡방 미리보기</div><div class="bubble" id="msg"></div></div>
        <button class="btn full" data-act="copymsg" style="margin-top:14px">메시지 복사</button></div></div>`;
    drawTasks();
    ['nD', 'nT', 'nP'].forEach(id => $(id).addEventListener('input', () => {
      P.next = { date: $('nD').value, time: $('nT').value, place: $('nP').value }; saveP(); $('msg').textContent = message();
    }));
    $('tf').addEventListener('submit', e => {
      e.preventDefault();
      const x = $('tX').value.trim(); if (!x) return;
      P.tasks.push({ who: $('tW').value, what: x, due: $('tD').value, done: false }); saveP();
      $('tX').value = ''; drawTasks();
    });
  }
  function drawTasks() {
    $('tl').innerHTML = P.tasks.map((t, i) => `<li class="${t.done ? 'done' : ''}"><input type="checkbox" data-ti="${i}" ${t.done ? 'checked' : ''} aria-label="완료">
      <span class="tx"><b>${esc(t.who)}</b> ${esc(t.what)}${t.due ? ` <span class="mut">~${md(t.due)}</span>` : ''}</span><button class="bdel" data-tdel="${i}" aria-label="삭제" style="opacity:1">×</button></li>`).join('')
      || '<li class="mut">아직 할 일이 없어요</li>';
    $('ct').innerHTML = P.members.map((m, i) => {
      const all = P.tasks.filter(t => t.who === m.name), d = all.filter(t => t.done).length, p = all.length ? Math.round(d / all.length * 100) : 0;
      return `<div class="crow">${avatar(m, i, 'sm')}<b>${esc(m.name)}</b><div class="pbar"><i style="width:${p}%;background:${pastel(i)}"></i></div><span class="mut">${d}/${all.length}</span></div>`;
    }).join('');
    $('msg').textContent = message();
  }
  function message() {
    const last = P.meetings.slice().sort(byDate).pop();
    const L = [`[${P.team}] ${last ? last.title : '회의'} 정리`];
    if (last && decisions(last).length) L.push('', '■ 결정 사항', ...decisions(last).map(b => `· ${b.x}`));
    if (P.next.date) L.push('', '■ 다음 회의', `${md(P.next.date)} ${P.next.time} · ${P.next.place}`);
    const roles = P.members.filter(m => P.assign[m.name]).map(m => `· ${m.name}: ${P.assign[m.name].join(', ')}`);
    if (roles.length) L.push('', '■ 역할', ...roles);
    const todo = P.tasks.filter(t => !t.done).map(t => `· ${t.who}: ${t.what}${t.due ? ` (~${md(t.due)})` : ''}`);
    L.push('', '■ 남은 할 일', ...(todo.length ? todo : ['· 모두 완료!']), '', `■ 마감까지 ${dday(P.deadline)}`);
    return L.join('\n');
  }

  /* ---------- 역할 가챠 ---------- */
  function gacha() {
    $('view').innerHTML = `<div class="two">
      <div class="box"><h3>참여하는 팀원</h3><p class="mut" style="margin:-6px 0 8px">팀원 탭에서 초대한 사람도 함께 뽑혀요.</p>
        <div class="chips">${P.members.map((m, i) => `<span class="pchip" style="background:${pastel(i)}">${esc(m.name)}</span>`).join('')}</div>
        <h3 style="margin-top:22px">뽑을 역할</h3>
        <div class="chips" id="rl"></div>
        <form class="add" id="rf"><input id="ri" placeholder="역할 추가 (예: 설문 분석)" aria-label="역할"><button class="btn" type="submit">추가</button></form>
        <p class="mut" style="margin-top:14px">역할이 사람보다 많으면 누군가는 두 개를 받고, 적으면 남는 사람은 '서포트'가 돼요.</p></div>
      <div class="machine" id="mc"><div class="mh">${Cat.svg(64)}<div><h3>역할 가챠</h3><p>5초 뒤에 운명이 공개돼요</p></div></div>
        <div class="res" id="res"></div><button class="btn big inv full" data-act="spin">가챠 돌리기</button></div></div>`;
    drawRoles(); drawResult(false);
    $('rf').addEventListener('submit', e => {
      e.preventDefault(); const v = $('ri').value.trim();
      if (v) { P.roles.push(v); saveP(); $('ri').value = ''; drawRoles(); }
    });
  }
  function drawRoles() {
    $('rl').innerHTML = P.roles.map((r, i) => `<span class="chip on">${esc(r)}<button class="cx" data-rdel="${i}" aria-label="${esc(r)} 빼기">×</button></span>`).join('') || '<span class="mut">역할을 추가해 주세요</span>';
  }
  function drawResult(pop) {
    const has = P.members.some(m => P.assign[m.name]);
    $('res').innerHTML = has ? P.members.map((m, i) => `<div class="cap${pop ? ' pop' : ''}" style="background:${pastel(i)};animation-delay:${i * 0.15}s"><span class="nm">${esc(m.name)}</span><span class="rl">${esc((P.assign[m.name] || ['서포트']).join(', '))}</span></div>`).join('')
      : `<p class="empty">버튼을 누르면 5초 카운트다운이 시작돼요.<br>누가 발표할지, 이제 고양이가 정해줄게요.</p>`;
  }
  function spin() {
    if (spinning || !P.roles.length) { if (!P.roles.length) U.toast('뽑을 역할을 먼저 추가해 주세요'); return; }
    spinning = true;
    const people = shuffle(names()), roles = shuffle(P.roles), result = {};
    roles.forEach((r, i) => { const n = people[i % people.length]; (result[n] = result[n] || []).push(r); });
    const ov = document.createElement('div'); ov.className = 'count'; $('mc').appendChild(ov);
    let n = 5;
    const tick = () => {
      if (!$('mc')) { spinning = false; return; }          // 다른 화면으로 나간 경우
      if (n === 0) {
        ov.remove(); P.assign = result; saveP(); drawResult(!reduceMotion); spinning = false;
        if ($('msg')) $('msg').textContent = message();
        return;
      }
      ov.innerHTML = `<div>${Cat.svg(90, { happy: n <= 2 })}<div class="num${reduceMotion ? '' : ' tick'}">${n}</div><p>${['', '거의 다 왔어요!', '두구두구…', '누가 발표일까?', '긴장되죠?', '두근두근…'][n]}</p></div>`;
      n--; setTimeout(tick, 1000);
    };
    tick();
  }

  /* ---------- 팀원 ---------- */
  function team() {
    const joined = P.members.filter(m => m.status === 'joined').length;
    const pill = m => m.status === 'invited' ? '<span class="pill inv">초대 보냄</span>' : m.status === 'guest' ? '<span class="pill inv">이름만 추가</span>' : '<span class="pill">참여 중</span>';
    $('view').innerHTML = `<div class="vhead"><div><h2>팀원 ${joined}/${P.size}명</h2><p class="mut" style="margin:4px 0 0">${Store.shared ? '초대받은 친구가 이 페이지에 들어와 \'참여하기\'를 누르면 팀원이 돼요.' : '초대받은 사람은 링크로 들어오면 팀원이 돼요.'}</p></div><button class="btn" data-act="invite">팀원 초대하기</button></div>
      <div class="box"><div class="mrow mh2"><span></span><span>이름</span><span>${Store.shared ? '' : '이메일'}</span><span>상태</span><span></span></div>
      ${P.members.map((m, i) => `<div class="mrow">${avatar(m, i, 'lg')}<b>${esc(m.name)}${m.owner ? ' <span class="pill own">만든 사람</span>' : ''}${Store.shared && m.id && m.id === Store.me().id ? ' <span class="pill own">나</span>' : ''}</b><span class="mut">${esc(m.email || '')}</span>
        ${pill(m)}<span class="acts">${m.status === 'invited' ? `<button class="linkbtn" data-accept="${i}">수락 처리</button>` : ''}${m.owner ? '' : `<button class="linkbtn mut" data-mdel="${i}">내보내기</button>`}</span></div>`).join('')}</div>`;
  }

  function invite(fresh) {
    const full = P.members.length >= P.size;
    if (Store.shared) {
      U.modal(`<div class="mtop">${Cat.svg(80, { happy: true })}<div><h2>${fresh ? '프로젝트가 만들어졌어요!' : '팀원 초대하기'}</h2><p class="mut" style="margin:0">친구들이 이 페이지에 들어오면 같은 회의록을 함께 보고 고칠 수 있어요.</p></div></div>
        <ol class="steps">
          <li><b>이 페이지를 친구에게 공유하기</b><br><span class="mut">화면 오른쪽 위 공유 버튼에서 친구 이메일을 넣고, 글을 쓸 수 있게 <b>편집</b> 권한으로 초대해 주세요. 친구도 Claude 계정으로 로그인해야 해요.</span></li>
          <li><b>친구가 '${esc(P.name)}' 열기</b><br><span class="mut">함께 쓰는 프로젝트 목록에서 이 프로젝트를 누르면 돼요.</span></li>
          <li><b>'참여하기' 누르기</b><br><span class="mut">팀에서 쓸 이름을 적으면 팀원 목록, 가챠, 할 일에 들어가요.</span></li>
        </ol>
        <h3 style="font-size:20px;margin:18px 0 8px">Claude를 안 쓰는 팀원은 이름만 추가</h3>
        ${full ? `<p class="mut">정원(${P.size}명)이 다 찼어요. 프로젝트 설정에서 인원을 늘릴 수 있어요.</p>` : `<form id="invf" class="add"><input id="iN" placeholder="이름" aria-label="이름" required><button class="btn" type="submit">추가</button></form>
        <p class="mut" style="margin-top:8px">이름만 추가한 팀원도 가챠와 할 일 배정에 들어가요. 회의록은 다른 팀원이 대신 정리해 주세요.</p>`}`, ov => {
        const f = ov.querySelector('#invf');
        f && f.addEventListener('submit', e => {
          e.preventDefault();
          P.members.push({ id: null, name: ov.querySelector('#iN').value.trim(), status: 'guest' });
          saveP(); U.close(); U.toast('팀원을 추가했어요'); shell();
        });
      });
      return;
    }
    const link = Store.cloud ? `${location.origin}${location.pathname}#join-${P.code}` : `https://moyeo.app/invite/${P.code}`;
    U.modal(`<div class="mtop">${Cat.svg(80, { happy: true })}<div><h2>${fresh ? '프로젝트가 만들어졌어요!' : '팀원 초대하기'}</h2><p class="mut" style="margin:0">${fresh ? '이제 팀원을 불러볼까요? 링크를 단톡방에 보내면 돼요.' : '링크를 단톡방에 보내거나 이메일로 초대하세요.'}</p></div></div>
      <div class="linkbox"><code>${esc(link)}</code><button class="btn sm" id="cpl">링크 복사</button></div>
      ${Store.cloud ? `<p class="mut">링크를 받은 친구가 로그인(또는 가입)하면 바로 팀원이 돼요. 초대 코드: <b>${esc(P.code)}</b></p>
      <h3 style="font-size:20px;margin:18px 0 8px">가입 안 한 팀원은 이름만 추가</h3>
      ${full ? `<p class="mut">정원(${P.size}명)이 다 찼어요. 프로젝트 설정에서 인원을 늘릴 수 있어요.</p>` : `<form id="invg" class="add"><input id="gN" placeholder="이름" aria-label="이름" required><button class="btn" type="submit">추가</button></form>`}` : `
      <h3 style="font-size:20px;margin:18px 0 8px">이메일로 초대</h3>
      ${full ? `<p class="mut">정원(${P.size}명)이 다 찼어요. 프로젝트 설정에서 인원을 늘릴 수 있어요.</p>` : `<form id="invf" class="frow3">
        <input id="iN" placeholder="이름" aria-label="이름" required><input id="iE" type="email" placeholder="이메일" aria-label="이메일" required><button class="btn" type="submit">초대</button></form>`}
      <p class="mut" style="margin-top:14px">내 컴퓨터 모드라 실제 메일은 가지 않고 팀원 목록에 '초대 보냄'으로 추가돼요.</p>`}`, ov => {
      const g = ov.querySelector('#invg');
      g && g.addEventListener('submit', e => {
        e.preventDefault();
        P.members.push({ id: null, name: ov.querySelector('#gN').value.trim(), status: 'guest' });
        saveP(); U.close(); U.toast('팀원을 추가했어요'); shell();
      });
      ov.querySelector('#cpl').addEventListener('click', () => U.copy(`[모여] ${P.team} 팀플방에 초대합니다!\n${link}`));
      const f = ov.querySelector('#invf');
      f && f.addEventListener('submit', e => {
        e.preventDefault();
        P.members.push({ name: ov.querySelector('#iN').value.trim(), email: ov.querySelector('#iE').value.trim(), status: 'invited' });
        saveP(); U.close(); U.toast('초대를 보냈어요'); shell();
      });
    });
  }

  /* ---------- 공유 모드: 참여하기 ---------- */
  function joinBar() {
    if (!Store.shared) return '';
    if (!Store.canWrite) return '<p class="note in">지금은 보기 전용이에요. 함께 고치려면 이 페이지를 공유한 친구에게 편집 권한을 받아 주세요.</p>';
    if (Store.myMember(P)) return '';
    return `<form class="joinbar" id="joinf">${Cat.svg(44, { happy: true })}<b>이 프로젝트에 참여할까요?</b>
      <input id="jn" value="${esc(Store.me().name)}" placeholder="팀에서 쓸 내 이름" aria-label="팀에서 쓸 내 이름" required><button class="btn" type="submit">참여하기</button></form>`;
  }
  document.addEventListener('submit', e => {
    if (e.target.id !== 'joinf') return;
    e.preventDefault();
    const name = $('jn').value.trim(); if (!name) return;
    Store.join(P, name); shell(); U.toast(`${name}님, 환영해요!`);
  });

  /* ---------- 다른 팀원의 변경 반영 ---------- */
  function remote(kind, info) {
    if (!P || !document.querySelector('.ws')) return;
    const busy = document.activeElement?.closest?.('input, select, textarea, .bx, .modal');
    if (kind === 'meetings') {
      if (info && info.pid !== P.id) return;
      const dc = $('decCnt'); if (dc) dc.textContent = allDecisions();
      if (info && info.conflicts.includes(selId)) return showConflict();
      const typing = document.activeElement?.closest?.('.doc');
      if (view === 'notes' && typing && info && (info.changed || []).includes(selId)) {
        renderCal(); renderList(); return showUpdated();
      }
      if (view === 'notes') {
        if (!meeting()) {
          let m = P.meetings.find(x => x.date === selDate);
          if (!m && autoPick && P.meetings.length) m = P.meetings.slice().sort(byDate).pop();
          if (m) { selId = m.id; selDate = m.date; const dd = parse(m.date); calY = dd.getFullYear(); calM = dd.getMonth(); }
          else selId = null;
        }
        autoPick = false;
        renderCal(); renderList();
        if (!document.activeElement?.closest?.('.doc')) renderDoc();
      } else if (!busy) renderView();
      return;
    }
    if (!busy) shell();
  }
  // 내가 쓰는 중에 팀원이 다른 부분을 고친 경우: 데이터는 이미 최신, 화면만 새로 그리면 된다
  function showUpdated() {
    if ($('conflict')) return;
    const d = document.createElement('div');
    d.className = 'conflict soft'; d.id = 'conflict';
    d.innerHTML = `<span>팀원이 이 회의록을 고쳤어요.</span><button class="btn sm" id="takeR">최신 내용 보기</button>`;
    document.querySelector('.doc')?.prepend(d);
    $('takeR').addEventListener('click', () => { flushM(); renderDoc(); });
  }
  function showConflict() {
    if ($('conflict')) return;
    const d = document.createElement('div');
    d.className = 'conflict'; d.id = 'conflict';
    d.innerHTML = `<span>다른 팀원이 이 회의록을 방금 고쳤어요.</span><button class="btn sm" id="takeR">팀원 버전 불러오기</button><button class="linkbtn" id="keepR">내 버전 유지</button>`;
    document.querySelector('.doc')?.prepend(d);
    $('takeR').addEventListener('click', () => { Store.takeRemote(P, selId); renderDoc(); });
    $('keepR').addEventListener('click', () => { d.remove(); saveM(meeting()); });
  }

  /* ---------- 설정 ---------- */
  function settings() {
    let color = P.color;
    $('view').innerHTML = `<form class="fbox" id="sf" style="max-width:720px">
      <h3 style="font-size:26px;margin-bottom:18px">프로젝트 설정</h3>
      <div class="fgrp"><label class="f" for="eN">프로젝트 이름</label><input id="eN" value="${esc(P.name)}" required></div>
      <div class="frow"><div class="fgrp"><label class="f" for="eT">팀 이름</label><input id="eT" value="${esc(P.team)}" required></div>
        <div class="fgrp"><label class="f" for="eC">과목</label><input id="eC" value="${esc(P.course)}"></div></div>
      <div class="frow"><div class="fgrp"><label class="f" for="eS">인원</label><input id="eS" type="number" min="${P.members.length}" max="12" value="${P.size}"></div>
        <div class="fgrp"><label class="f" for="eD">최종 발표 · 제출일</label><input id="eD" type="date" value="${esc(P.deadline)}"></div></div>
      <div class="fgrp"><span class="f">프로젝트 색</span><div class="swatches" id="sw">${PASTELS.map(p => `<button type="button" class="swatch" style="background:${p.c}" data-c="${p.c}" aria-label="${p.n}" aria-pressed="${p.c === color}"><span>${p.n}</span></button>`).join('')}</div></div>
      <div class="acts"><button class="btn" type="submit">저장</button><button type="button" class="linkbtn mut" data-act="delproj" style="margin-left:auto">프로젝트 삭제</button></div></form>`;
    $('sw').addEventListener('click', e => {
      const b = e.target.closest('.swatch'); if (!b) return; color = b.dataset.c;
      $('sw').querySelectorAll('.swatch').forEach(x => x.setAttribute('aria-pressed', x === b));
      document.querySelector('.ws').style.setProperty('--pc', color);
    });
    $('sf').addEventListener('submit', e => {
      e.preventDefault();
      Object.assign(P, { name: $('eN').value.trim(), team: $('eT').value.trim(), course: $('eC').value.trim(), size: Math.max(P.members.length, +$('eS').value || P.size), deadline: $('eD').value || P.deadline, color });
      saveP(); shell(); U.toast('저장했어요');
    });
  }

  /* ---------- 이벤트 (한 곳에서 처리) ---------- */
  document.addEventListener('click', e => {
    if (!P || !document.querySelector('.ws')) return;
    const t = e.target.closest('button,a,input[type=checkbox]'); if (!t) return;
    const d = t.dataset;
    if (d.view) return go(d.view);
    if (d.cal) { calM += +d.cal; if (calM < 0) { calM = 11; calY--; } if (calM > 11) { calM = 0; calY++; } return renderCal(); }
    if (d.day) { selDate = d.day; const m = P.meetings.find(x => x.date === d.day); selId = m ? m.id : null; renderCal(); renderList(); return renderDoc(); }
    if (d.open) {
      const m = P.meetings.find(x => x.id === d.open); selId = m.id; selDate = m.date;
      const dd = parse(m.date); calY = dd.getFullYear(); calM = dd.getMonth();
      return view === 'notes' ? (renderCal(), renderList(), renderDoc()) : go('notes');
    }
    if (d.add) { if (!meeting()) return; return addBlock(d.add, null); }
    if (d.bdel) { const m = meeting(); const i = m.blocks.findIndex(b => b.id === d.bdel); m.blocks.splice(i, 1); saveM(m); return renderBlocks(m.blocks[Math.max(0, i - 1)]?.id); }
    if (d.chk) { const b = meeting().blocks.find(x => x.id === d.chk); b.done = t.checked; saveM(meeting()); t.closest('.blk').classList.toggle('done', b.done); return; }
    if (d.att) { const m = meeting(); m.att = m.att.includes(d.att) ? m.att.filter(n => n !== d.att) : [...m.att, d.att]; saveM(m); return t.setAttribute('aria-pressed', m.att.includes(d.att)); }
    if (d.ti) { P.tasks[d.ti].done = t.checked; saveP(); return drawTasks(); }
    if (d.tdel) { P.tasks.splice(d.tdel, 1); saveP(); return drawTasks(); }
    if (d.rdel) { P.roles.splice(d.rdel, 1); saveP(); return drawRoles(); }
    if (d.accept) { P.members[d.accept].status = 'joined'; saveP(); shell(); return; }
    if (d.mdel) { const m = P.members[d.mdel]; return U.ask(`${m.name}님을 프로젝트에서 내보낼까요?`, '내보내기', () => { Store.removeMember(P, +d.mdel); shell(); }); }
    switch (d.act) {
      case 'invite': return invite(false);
      case 'newnote': return newNote(d.date);
      case 'spin': return spin();
      case 'copymsg': return U.copy(message());
      case 'rec': return toggleRec();
      case 'delnote': return U.ask('이 회의록을 삭제할까요?', '삭제', () => {
        Store.deleteMeeting(P, selId); P.meetings = P.meetings.filter(m => m.id !== selId);
        const m = P.meetings.find(x => x.date === selDate); selId = m ? m.id : null; notes(); $('decCnt').textContent = allDecisions();
      });
      case 'delproj': return U.ask(`'${P.name}' 프로젝트를 삭제할까요? 회의록도 모두 사라져요.`, '삭제', () => { Store.remove(P.id); P = null; location.hash = 'projects'; });
    }
  });

  function toggleRec() {
    const m = meeting();
    if (recFor) {
      const done = P.meetings.find(x => x.id === recFor);
      if (done) { done.dur = (done.dur || 0) + recSec; saveM(done); }
      clearInterval(recTimer); recTimer = null; recFor = null; recSec = 0;
      return renderDoc();
    }
    recFor = m.id; recSec = 0;
    recTimer = setInterval(() => { recSec++; const el = $('recT'); if (el && selId === recFor) el.textContent = clock(recSec); }, 1000);
    renderDoc();
  }

  // 회의록 입력
  document.addEventListener('input', e => {
    if (!P) return;
    if (e.target.id === 'mTitle') { meeting().title = e.target.value; saveMSoon(meeting()); return renderList(); }
    if (e.target.id === 'mDate') {
      const m = meeting(); if (!e.target.value) return;
      m.date = selDate = e.target.value; saveM(m); const dd = parse(m.date); calY = dd.getFullYear(); calM = dd.getMonth();
      return (renderCal(), renderList());
    }
    const bx = e.target.closest && e.target.closest('.bx'); if (!bx) return;
    const id = bx.parentElement.dataset.id, b = meeting().blocks.find(x => x.id === id);
    b.x = bx.innerText.replace(/\n$/, '');
    // 빠른 입력: '# ', '- ', '[] ', '! '
    if (b.t === 'p') {
      const map = [['# ', 'h'], ['- ', 'ul'], ['[] ', 'todo'], ['! ', 'decision']].find(([k]) => b.x.startsWith(k));
      if (map) { b.t = map[1]; b.x = b.x.slice(map[0].length); saveM(meeting()); return renderBlocks(id); }
    }
    saveMSoon(meeting());
    if (b.t === 'decision') { $('decCnt').textContent = allDecisions(); renderList(); }
  });

  document.addEventListener('keydown', e => {
    if (!P) return;
    const bx = e.target.closest && e.target.closest('.bx'); if (!bx || e.isComposing) return;
    const m = meeting(), id = bx.parentElement.dataset.id, i = m.blocks.findIndex(x => x.id === id), b = m.blocks[i];
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if ((b.t === 'ul' || b.t === 'todo') && !b.x) { b.t = 'p'; saveM(m); return renderBlocks(id); }   // 빈 목록에서 Enter → 일반 텍스트
      return addBlock(['ul', 'todo'].includes(b.t) ? b.t : 'p', id);
    }
    if (e.key === 'Backspace' && !bx.innerText.trim() && m.blocks.length > 1) {
      e.preventDefault();
      if (b.t !== 'p') { b.t = 'p'; saveM(m); return renderBlocks(id); }
      m.blocks.splice(i, 1); saveM(m); return renderBlocks(m.blocks[Math.max(0, i - 1)].id);
    }
  });
  document.addEventListener('paste', e => {
    const bx = e.target.closest && e.target.closest('.bx'); if (!bx) return;
    e.preventDefault();
    document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
  });
  document.addEventListener('focusout', e => { if (e.target.closest && e.target.closest('.bx, #mTitle')) flushM(); });

  return { open, remote, justCreated: false };
})();
