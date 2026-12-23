// 모여 — 화면 이동(라우터)
// 주소 뒤 #home, #login, #signup, #projects, #new, #p-프로젝트ID 로 화면이 바뀐다.
(() => {
  const cur = () => location.hash.slice(1) || 'home';

  function route() {
    const h = cur();
    if (!Store.ready) { U.$('app').innerHTML = `<div class="loading">${Cat.svg(120, { happy: true })}<p>모여를 불러오는 중이에요…</p></div>`; return; }
    // 공유 모드에서는 Claude 계정으로 로그인되어 있으니 로그인 화면이 필요 없다
    if (Store.shared && (h === 'login' || h === 'signup')) { location.hash = 'projects'; return; }
    // 초대 링크: #join-코드
    if (h.startsWith('join-')) {
      const code = h.slice(5);
      if (!Store.cloud) { location.hash = 'projects'; return; }
      if (!Store.me()) { try { localStorage.setItem('moyeo-join', code); } catch (e) {} U.toast('초대받은 프로젝트에 참여하려면 로그인해 주세요'); location.hash = 'login'; return; }
      U.$('app').innerHTML = `<div class="loading">${Cat.svg(120, { happy: true })}<p>프로젝트에 참여하는 중이에요…</p></div>`;
      Store.joinByCode(code).then(pid => { U.toast('팀원이 되었어요!'); location.hash = 'p-' + pid; })
        .catch(er => { U.toast(er.message); location.hash = 'projects'; });
      return;
    }
    const needLogin = h === 'projects' || h === 'new' || h.startsWith('p-');
    if (needLogin && !Store.me()) { location.hash = 'login'; return; }
    U.close();
    if (h.startsWith('p-')) {
      const p = Store.get(h.slice(2));
      if (!p) { location.hash = 'projects'; return; }
      Project.open(p);
    } else {
      ({ home: Pages.home, login: Pages.login, signup: Pages.signup, projects: Pages.projects, new: Pages.newProject }[h] || Pages.home)();
    }
    scrollTo(0, 0);
  }

  // 다른 팀원이 바꾼 내용이 들어왔을 때
  Store.onChange((kind, info) => {
    const h = cur();
    if (kind === 'auth') return route();
    if (kind === 'projects') {
      if (h === 'projects' || h === 'home') return route();
      if (h.startsWith('p-')) {
        const p = Store.get(h.slice(2));
        if (!p) { U.toast('이 프로젝트가 삭제되었어요'); location.hash = 'projects'; return; }
        Project.remote('meta');
      }
    }
    if (kind === 'meetings' && h.startsWith('p-')) Project.remote('meetings', info);
  });

  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    if (a.dataset.act === 'logout') { Promise.resolve(Store.logout()).then(() => { location.hash = 'home'; route(); }); }
    if (a.dataset.act === 'demo') { Store.demo(); location.hash = 'projects'; }
  });
  addEventListener('hashchange', () => {
    route();
    if (cur() === 'projects' && Store.cloud) Store.refresh().then(() => cur() === 'projects' && route());   // 목록은 들어올 때마다 새로
  });

  route();
  Store.init().then(route);

  // 내 컴퓨터에서 웹서버로 열었을 때만 '앱으로 설치' 기능(PWA)을 켠다
  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !window.claude) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
