// 메인, 로그인, 회원가입, 프로젝트 목록, 새 프로젝트 화면
window.Pages = (() => {
  const { $, esc, dday, md, PASTELS } = U;
  const app = () => $('app');

  const logo = `<a class="logo" href="#home"><span class="lc">${Cat.svg(34)}</span><span>모여</span></a>`;
  function bar(dark) {
    const u = Store.me();
    return `<header class="bar${dark ? ' dark' : ''}">${logo}<div class="bar-r">${u
      ? `<span>${esc(u.name)}님</span><a class="btn sm ${dark ? 'inv' : ''}" href="#projects">${Store.shared ? '함께 쓰는 프로젝트' : '내 프로젝트'}</a>${Store.shared ? '' : '<button class="linkbtn" data-act="logout">로그아웃</button>'}`
      : `<a class="btn sm ghost${dark ? ' line' : ''}" href="#login">로그인</a><a class="btn sm${dark ? ' inv' : ''}" href="#signup">회원가입</a>`}</div></header>`;
  }

  /* ---------- 메인 ---------- */
  const FEATS = [
    ['#FFD6E0', '날짜만 누르면 그날 회의록', '캘린더에서 날짜를 누르면 그날 정리한 회의록이 바로 열려요.'],
    ['#E0D9FF', '결정 사항은 따로 모아보기', '회의 중 정한 중요한 결정만 한곳에 모여요. "그때 뭐로 정했지?"는 이제 끝.'],
    ['#CFF2D8', '역할은 가챠로 공평하게', '5초 카운트다운 뒤 공개! 발표 떠넘기기는 그만.'],
    ['#CDE8FF', '카톡방에 바로 공유', '다음 회의 일정과 할 일이 정리된 메시지를 한 번에 복사해요.']
  ];
  function home() {
    const u = Store.me();
    app().innerHTML = `<div class="landing">${bar(true)}
      <section class="hero">
        <div>
          <p class="kicker">대학생 팀플 회의 매니저</p>
          <h1>모여</h1>
          <p class="lead">회의록 정리, 다음 일정, 할 일 분배까지.<br>안경 쓴 고양이가 팀플 회의를 대신 챙겨줄게요.</p>
          <div class="cta">${u
            ? `<p class="welcome">${esc(u.name)}님, 오늘도 모여볼까요?</p><a class="btn big inv" href="#projects">회의 시작하기</a>`
            : `<a class="btn big inv" href="#signup">무료로 시작하기</a><a class="btn big line" href="#login">로그인</a>`}</div>
          ${u || Store.mode !== 'local' ? '' : '<button class="linkbtn demo" data-act="demo">가입 없이 데모로 둘러보기</button>'}
        </div>
        <div class="blob">${Cat.svg(330, { body: true, wave: true })}</div>
      </section>
      <section class="feats">${FEATS.map(([c, t, d]) => `<div class="feat" style="background:${c}"><h3>${t}</h3><p>${d}</p></div>`).join('')}</section>
      <footer class="foot">모여 · 시제품 v0.2</footer></div>`;
  }

  /* ---------- 로그인 · 회원가입 ---------- */
  function authShell(title, sub, form, alt) {
    app().innerHTML = `<div class="auth">${bar(false)}
      <div class="acard"><div class="peek">${Cat.svg(110, { happy: true })}</div>
        <h2>${title}</h2><p class="c">${sub}</p>${form}<p class="alt">${alt}</p></div>
      ${Store.cloud ? '' : '<p class="mut" style="text-align:center">내 컴퓨터 모드라 계정은 이 브라우저에만 저장돼요.</p>'}</div>`;
  }
  function login() {
    authShell('다시 만나서 반가워요', '이메일로 로그인해 주세요',
      `<form id="fLogin">
        <div class="fgrp"><label class="f" for="lEmail">이메일</label><input id="lEmail" type="email" autocomplete="email" required></div>
        <div class="fgrp"><label class="f" for="lPw">비밀번호</label><input id="lPw" type="password" autocomplete="current-password" required></div>
        <p class="err" id="err" aria-live="polite"></p><button class="btn full big" type="submit">로그인</button></form>`,
      `아직 계정이 없나요? <a href="#signup" class="ul">회원가입</a>`);
    $('fLogin').addEventListener('submit', async e => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true;
      try { await Store.login($('lEmail').value, $('lPw').value); afterAuth(); }
      catch (er) { $('err').textContent = er.message; btn.disabled = false; return; }
    });
  }
  function signup() {
    authShell('모여에 오신 걸 환영해요', '1분이면 가입 끝!',
      `<form id="fSign">
        <div class="fgrp"><label class="f" for="sName">이름</label><input id="sName" autocomplete="name" required></div>
        <div class="fgrp"><label class="f" for="sEmail">이메일</label><input id="sEmail" type="email" autocomplete="email" placeholder="학교 메일도 좋아요" required></div>
        <div class="frow">
          <div class="fgrp"><label class="f" for="sPw">비밀번호</label><input id="sPw" type="password" autocomplete="new-password" minlength="8" required></div>
          <div class="fgrp"><label class="f" for="sPw2">비밀번호 확인</label><input id="sPw2" type="password" autocomplete="new-password" required></div>
        </div>
        <p class="mut" style="margin:-4px 0 0">비밀번호는 8자 이상</p>
        <p class="err" id="err" aria-live="polite"></p><button class="btn full big" type="submit">가입하기</button></form>`,
      `이미 계정이 있나요? <a href="#login" class="ul">로그인</a>`);
    $('fSign').addEventListener('submit', async e => {
      e.preventDefault();
      if ($('sPw').value.length < 8) return ($('err').textContent = '비밀번호는 8자 이상이어야 해요');
      if ($('sPw').value !== $('sPw2').value) return ($('err').textContent = '비밀번호가 서로 달라요');
      const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true;
      try {
        const r = await Store.signup({ name: $('sName').value, email: $('sEmail').value, pw: $('sPw').value });
        if (r && r.confirm) {
          document.querySelector('.acard').innerHTML = `<div class="peek">${Cat.svg(110, { happy: true })}</div><h2>메일함을 확인해 주세요</h2>
            <p class="c">${esc($('sEmail').value)}(으)로 인증 메일을 보냈어요.<br>메일의 링크를 누르면 가입이 끝나고 바로 로그인돼요.</p>
            <a class="btn full" href="#login">로그인 화면으로</a><p class="mut" style="text-align:center;margin-top:14px">메일이 안 보이면 스팸함도 확인해 주세요.</p>`;
          return;
        }
        U.toast('가입 완료! 환영해요'); afterAuth();
      } catch (er) { $('err').textContent = er.message; btn.disabled = false; }
    });
  }

  // 로그인 뒤: 초대 링크로 들어왔던 사람은 그 프로젝트로
  function afterAuth() {
    let code = null; try { code = localStorage.getItem('moyeo-join'); localStorage.removeItem('moyeo-join'); } catch (e) {}
    location.hash = code ? 'join-' + code : 'projects';
  }

  /* ---------- 프로젝트 목록 ---------- */
  function projects() {
    const u = Store.me(), list = Store.mine();
    app().innerHTML = `<div class="page">${bar(false)}<div class="wrap">
      <div class="ph"><div><p class="mut" style="margin:0 0 4px">${Store.shared ? '이 페이지에 초대된 친구들과 함께 쓰는' : esc(u.name) + '님의'}</p><h1>프로젝트</h1></div>
        ${Store.canWrite ? '<a class="btn" href="#new">+ 새 프로젝트</a>' : ''}</div>
      ${Store.shared && !Store.canWrite ? '<p class="note">지금은 보기 전용이에요. 함께 쓰려면 이 페이지를 공유한 친구에게 편집 권한을 받아 주세요.</p>' : ''}
      <div class="pgrid">${list.map(p => {
        const joined = p.members.filter(m => m.status === 'joined').length;
        const join = Store.shared ? (Store.myMember(p) ? '<span class="tagj">참여 중</span>' : '<span class="tagj off">참여 전</span>') : '';
        return `<a class="pcard" href="#p-${esc(p.id)}" style="background:${esc(p.color)}">
          <div>${join}<p class="tm">${esc(p.team)}${p.course ? ' · ' + esc(p.course) : ''}</p><h3>${esc(p.name)}</h3></div>
          <div class="pc-b"><div class="stats"><span>팀원 ${joined}/${p.size}명</span><span>회의 ${p.meetings.length || p.meetingCount || 0}회</span></div><span class="dd">${dday(p.deadline)}</span></div></a>`;
      }).join('')}
        ${Store.canWrite ? '' : '<!--'}<a class="pcard pnew" href="#new"><div>${Cat.svg(80)}<p class="jua" style="font-size:22px;margin:10px 0 0;color:var(--ink)">새 프로젝트 만들기</p><p class="mut" style="margin:4px 0 0">팀플이 시작됐나요?</p></div></a>${Store.canWrite ? '' : '-->'}
      </div></div></div>`;
  }

  /* ---------- 새 프로젝트 ---------- */
  function newProject() {
    let color = PASTELS[5].c;
    app().innerHTML = `<div class="page">${bar(false)}<div class="wrap">
      <div class="ph"><div><a href="#projects" class="mut">← 프로젝트 목록</a><h1 style="margin-top:6px">새 프로젝트</h1></div></div>
      <div class="nform">
        <form class="fbox" id="fNew">
          <div class="fgrp"><label class="f" for="nName">프로젝트 이름</label><input id="nName" placeholder="예: 국내 패션 플랫폼 경쟁 전략" required></div>
          <div class="frow">
            <div class="fgrp"><label class="f" for="nTeam">팀 이름</label><input id="nTeam" placeholder="예: 경영전략 3조" required></div>
            <div class="fgrp"><label class="f" for="nCourse">과목</label><input id="nCourse" placeholder="예: 경영전략"></div>
          </div>
          <div class="frow">
            <div class="fgrp"><label class="f" for="nSize">인원 (나 포함)</label><input id="nSize" type="number" min="2" max="12" value="4" required></div>
            <div class="fgrp"><label class="f" for="nDead">최종 발표 · 제출일</label><input id="nDead" type="date" required></div>
          </div>
          ${Store.shared ? `<div class="fgrp"><label class="f" for="nNick">팀에서 쓸 내 이름</label><input id="nNick" value="${esc(Store.me().name)}" required></div>` : ''}
          <div class="fgrp"><span class="f">프로젝트 색</span><div class="swatches" id="sw">${PASTELS.map(p =>
            `<button type="button" class="swatch" style="background:${p.c}" data-c="${p.c}" aria-label="${p.n}" aria-pressed="${p.c === color}"><span>${p.n}</span></button>`).join('')}</div></div>
          <button class="btn big full" type="submit" style="margin-top:10px">프로젝트 만들기</button>
        </form>
        <div class="preview"><p class="mut">미리보기</p><div class="pcard" id="pv"></div>
          <div class="tip">${Cat.svg(64, { happy: true })}<p>${Store.shared ? '만들고 나면 친구들을 초대하는 방법을 알려드릴게요.' : '만들고 나면 팀원 초대 링크를 바로 보내드릴게요.'}</p></div></div>
      </div></div></div>`;
    const pv = () => {
      $('pv').style.background = color;
      $('pv').innerHTML = `<div><p class="tm">${esc($('nTeam').value || '팀 이름')}${$('nCourse').value ? ' · ' + esc($('nCourse').value) : ''}</p><h3>${esc($('nName').value || '프로젝트 이름')}</h3></div>
        <div class="pc-b"><div class="stats"><span>팀원 1/${esc($('nSize').value || '?')}명</span><span>회의 0회</span></div><span class="dd">${dday($('nDead').value)}</span></div>`;
    };
    $('fNew').addEventListener('input', pv);
    $('sw').addEventListener('click', e => {
      const b = e.target.closest('.swatch'); if (!b) return;
      color = b.dataset.c;
      $('sw').querySelectorAll('.swatch').forEach(x => x.setAttribute('aria-pressed', x === b));
      pv();
    });
    $('fNew').addEventListener('submit', async e => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true;
      let p;
      try { p = await Store.create({ name: $('nName').value.trim(), team: $('nTeam').value.trim(), course: $('nCourse').value.trim(),
        size: Math.max(2, +$('nSize').value || 4), deadline: $('nDead').value, color, nick: $('nNick') ? $('nNick').value.trim() : '' }); }
      catch (er) { U.toast(er.message); btn.disabled = false; return; }
      if (!p) { btn.disabled = false; return; }
      Project.justCreated = true;
      location.hash = 'p-' + p.id;
    });
    pv();
  }

  return { home, login, signup, projects, newProject };
})();
