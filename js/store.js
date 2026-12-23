// 데이터 저장소 — 세 가지 방식으로 동작한다.
//  1) cloud    : 정식 사이트. config.js에 Supabase 주소와 키가 있으면 진짜 회원가입·로그인, 서버 저장, 실시간 공유.
//  2) artifact : Claude 공유 페이지에서 열면, 초대받은 친구들과 Claude 저장소를 함께 쓴다. (로그인은 Claude 계정)
//  3) local    : 그 외(파일을 직접 열 때). 이 브라우저(localStorage)에만 저장하고 자체 로그인을 쓴다.
// 화면 코드는 어느 방식인지 몰라도 되도록, 아래 함수들의 모양을 똑같이 맞춰 두었다.
window.Store = (() => {
  const CFG = window.MOYEO_CONFIG || {};
  const KEY = 'moyeo-db-v2';
  let local;
  try { local = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (!local || !local.users) local = { users: [], session: null, projects: [] };
  const saveLocal = () => { try { localStorage.setItem(KEY, JSON.stringify(local)); } catch (e) {} };

  let mode = (window.claude && window.claude.use) ? 'artifact'
    : (CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase) ? 'cloud' : 'local';
  const S = {
    ready: mode === 'local', canWrite: true,
    db: null, user: null, myId: null, myName: '',
    sb: null, cloudUser: null, channel: null,
    projects: [], listeners: [], unsubMeetings: null, watching: null
  };
  const emit = (kind, info) => S.listeners.forEach(f => f(kind, info));
  const onChange = f => S.listeners.push(f);

  const stable = v => Array.isArray(v) ? '[' + v.map(stable).join(',') + ']'
    : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'
    : JSON.stringify(v ?? null);
  const plain = v => JSON.parse(JSON.stringify(v));
  const pendingRemote = {}, unsaved = new Set(), queue = {}, lastWritten = {};
  const enqueue = (key, fn, failMsg) => (queue[key] = (queue[key] || Promise.resolve()).then(fn).then(r => {
    if (r && r.error) throw r.error; return r;
  }).catch(e => { console.error(e); U.toast(failMsg || '저장하지 못했어요. 인터넷 연결을 확인해 주세요'); }));

  async function init() {
    if (mode === 'artifact') return initArtifact();
    if (mode === 'cloud') return initCloud();
  }

  /* =================== 1) cloud: Supabase =================== */
  const fromRow = r => ({
    id: r.id, name: r.name, team: r.team || '', course: r.course || '', size: r.size, color: r.color,
    deadline: r.deadline || '', ownerId: r.owner_id, code: r.code, created: r.created_at,
    meetingCount: (r.meetings && r.meetings[0] && r.meetings[0].count) || 0,
    tasks: r.tasks || [], roles: r.roles || [], assign: r.assign || {},
    next: { date: '', time: '', place: '', ...(r.next || {}) },
    members: [
      ...(r.project_members || []).slice().sort((a, b) => (a.joined_at || '').localeCompare(b.joined_at || ''))
        .map(m => ({ id: m.user_id, name: m.name, owner: m.user_id === r.owner_id, status: 'joined' })),
      ...(r.guests || []).map(g => ({ id: null, name: g.name, status: 'guest' }))
    ]
  });
  const toRow = p => ({
    name: p.name, team: p.team, course: p.course, size: p.size, color: p.color, deadline: p.deadline || null,
    tasks: p.tasks, roles: p.roles, assign: p.assign, next: p.next,
    guests: p.members.filter(m => m.status === 'guest').map(m => ({ name: m.name })),
    updated_by: S.cloudUser.id, updated_at: new Date().toISOString()
  });
  const mFromRow = r => ({ id: r.id, date: r.date, title: r.title || '', att: r.att || [], dur: r.dur || 0, blocks: r.blocks || [] });
  const ko = e => {
    const m = (e && e.message) || String(e);
    if (/already registered|already been registered/i.test(m)) return '이미 가입된 이메일이에요';
    if (/Invalid login/i.test(m)) return '이메일 또는 비밀번호가 맞지 않아요';
    if (/not confirmed/i.test(m)) return '메일함에서 인증 링크를 먼저 눌러 주세요';
    if (/Password should be/i.test(m)) return '비밀번호는 8자 이상이어야 해요';
    if (/rate limit|too many/i.test(m)) return '요청이 너무 많아요. 잠시 후 다시 시도해 주세요';
    if (/invalid_code/.test(m)) return '초대 코드가 올바르지 않아요';
    if (/project_full/.test(m)) return '이 프로젝트는 정원이 다 찼어요';
    if (/Failed to fetch|NetworkError/i.test(m)) return '서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요';
    return m;
  };

  async function initCloud() {
    S.sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
    try {
      const { data } = await S.sb.auth.getSession();
      // 메일 인증 링크로 들어온 경우 주소에 붙은 토큰을 지운다
      if (/access_token|error_description|type=signup/.test(location.hash)) history.replaceState(null, '', location.pathname + '#home');
      await setSession(data.session);
    } catch (e) { console.error(e); U.toast(ko(e)); }
    S.sb.auth.onAuthStateChange((ev, session) => {
      if (ev === 'SIGNED_OUT') { S.cloudUser = null; S.projects = []; emit('auth'); }
      if (ev === 'SIGNED_IN' && !S.cloudUser && session) setSession(session).then(() => emit('auth'));
    });
    S.ready = true;
  }
  async function setSession(session) {
    if (!session) { S.cloudUser = null; return; }
    const u = session.user;
    let name = (u.user_metadata && u.user_metadata.name) || '';
    const { data } = await S.sb.from('profiles').select('name').eq('id', u.id).maybeSingle();
    if (data && data.name) name = data.name;
    S.cloudUser = { id: u.id, email: u.email, name: name || u.email.split('@')[0] };
    await loadProjects();
  }
  async function loadProjects() {
    if (!S.cloudUser) return;
    const { data, error } = await S.sb.from('projects').select('*, project_members(user_id, name, joined_at), meetings(count)').order('created_at', { ascending: false });
    if (error) { console.error(error); U.toast('프로젝트를 불러오지 못했어요'); return; }
    S.projects = data.map(r => {
      const cur = S.projects.find(p => p.id === r.id), p = fromRow(r);
      if (cur) { Object.assign(cur, p); return cur; }
      return { ...p, meetings: [] };
    });
  }
  function watchCloud(p, isEditing) {
    if (S.watching === p.id) return;
    if (S.channel) S.sb.removeChannel(S.channel);
    S.watching = p.id;
    S.sb.from('meetings').select('*').eq('project_id', p.id).then(({ data, error }) => {
      if (error) { console.error(error); return U.toast('회의록을 불러오지 못했어요'); }
      const fresh = (data || []).map(mFromRow);
      p.meetings = [...fresh, ...p.meetings.filter(m => unsaved.has(m.id) && !fresh.some(f => f.id === m.id))];
      emit('meetings', { pid: p.id, conflicts: [] });
    });
    S.channel = S.sb.channel('project-' + p.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meetings', filter: 'project_id=eq.' + p.id }, pl => {
        const conflicts = [], changed = [];
        if (pl.eventType === 'DELETE') { p.meetings = p.meetings.filter(m => m.id !== pl.old.id); changed.push(pl.old.id); }
        else {
          if (pl.new.updated_by === S.cloudUser.id) return;       // 내가 쓴 내용
          const m = mFromRow(pl.new), i = p.meetings.findIndex(x => x.id === m.id);
          changed.push(m.id);
          if (i < 0) p.meetings.push(m);
          else if (isEditing(m.id)) { pendingRemote[m.id] = m; conflicts.push(m.id); }
          else p.meetings[i] = m;
        }
        emit('meetings', { pid: p.id, conflicts, changed });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'projects', filter: 'id=eq.' + p.id }, pl => {
        if (pl.new.updated_by === S.cloudUser.id) return;
        const joined = p.members.filter(m => m.status === 'joined');
        Object.assign(p, fromRow({ ...pl.new, project_members: [] }));
        p.members = [...joined, ...p.members];
        emit('projects');
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_members', filter: 'project_id=eq.' + p.id }, () => {
        loadProjects().then(() => emit('projects'));
      })
      .subscribe();
  }

  /* =================== 2) artifact: Claude 공유 저장소 =================== */
  async function initArtifact() {
    const timeout = new Promise(r => setTimeout(() => r([null, null]), 20000));
    const [db, user] = await Promise.race([Promise.all([claude.use('db'), claude.use('user')]), timeout]);
    if (!db || !user) { mode = 'local'; S.ready = true; return; }
    S.db = db; S.user = user;
    try { S.myId = await user.id(); } catch (e) {}
    try { const p = await user.me(); S.myName = (p && p.name) || ''; } catch (e) {}
    try { const c = await user.can('data.write'); S.canWrite = c !== false; } catch (e) {}
    await new Promise(resolve => {
      const t = setTimeout(() => { S.ready = true; resolve(); }, 10000);
      db.collection('projects').onSnapshot(snap => {
        clearTimeout(t);
        const seen = new Set();
        snap.docs.forEach(d => {
          const data = plain(d.data()), id = d.id || data.id; seen.add(id);
          const cur = S.projects.find(p => p.id === id);
          if (cur) delete cur._new;
          if (lastWritten['projects/' + id] === stable(data)) return;
          if (cur) Object.assign(cur, data); else S.projects.push({ ...data, id, meetings: [] });
        });
        S.projects = S.projects.filter(p => seen.has(p.id) || p._new);
        S.projects.sort((a, b) => (b.created || '').localeCompare(a.created || ''));
        S.ready = true; resolve(); emit('projects');
      }, err => { console.error(err); S.ready = true; resolve(); emit('error'); });
    });
  }
  function watchArtifact(p, isEditing) {
    if (S.watching === p.id) return;
    S.unsubMeetings && S.unsubMeetings();
    S.watching = p.id;
    S.unsubMeetings = S.db.collection(`projects/${p.id}/meetings`).onSnapshot(snap => {
      const seen = new Set(), conflicts = [], changed = [];
      snap.docs.forEach(d => {
        const data = plain(d.data()); seen.add(data.id);
        if (lastWritten[`projects/${p.id}/meetings/${data.id}`] === stable(data)) return;
        const i = p.meetings.findIndex(m => m.id === data.id);
        if (i < 0) { p.meetings.push(data); changed.push(data.id); }
        else if (stable(p.meetings[i]) !== stable(data)) {
          changed.push(data.id);
          if (isEditing(data.id)) { pendingRemote[data.id] = data; conflicts.push(data.id); }
          else p.meetings[i] = data;
        }
      });
      p.meetings = p.meetings.filter(m => seen.has(m.id) || unsaved.has(m.id));
      emit('meetings', { pid: p.id, conflicts, changed });
    }, err => console.error(err));
  }
  function aWrite(path, data) {
    const copy = plain(data); lastWritten[path] = stable(copy);
    return enqueue(path, () => S.db.doc(path).set(copy), S.canWrite ? null : '보기 전용이라 저장할 수 없어요');
  }
  const aDel = path => enqueue(path, () => S.db.doc(path).delete());
  const META = ['id', 'name', 'team', 'course', 'size', 'color', 'deadline', 'ownerId', 'code', 'members', 'tasks', 'roles', 'assign', 'next', 'created'];
  const metaOf = p => Object.fromEntries(META.map(k => [k, p[k] ?? null]));

  /* =================== 공통 함수 =================== */
  function watch(p, isEditing) {
    if (mode === 'cloud') return watchCloud(p, isEditing);
    if (mode === 'artifact') return watchArtifact(p, isEditing);
  }
  function takeRemote(p, id) {
    const d = pendingRemote[id]; if (!d) return;
    const i = p.meetings.findIndex(m => m.id === id); if (i >= 0) p.meetings[i] = d;
    delete pendingRemote[id];
  }

  // 계정
  const me = () => mode === 'cloud' ? S.cloudUser
    : mode === 'artifact' ? { id: S.myId, name: S.myName || '나' }
    : (local.users.find(u => u.id === local.session) || null);

  async function signup({ name, email, pw }) {
    email = email.trim().toLowerCase(); name = name.trim();
    if (mode === 'cloud') {
      const { data, error } = await S.sb.auth.signUp({ email, password: pw, options: { data: { name }, emailRedirectTo: location.origin + location.pathname } });
      if (error) throw new Error(ko(error));
      if (!data.session) return { confirm: true };          // 메일 인증이 켜져 있는 경우
      await setSession(data.session); return S.cloudUser;
    }
    if (local.users.some(u => u.email === email)) throw new Error('이미 가입된 이메일이에요');
    const u = { id: U.uid(), name, email, pw: await U.hash(pw) };
    local.users.push(u); local.session = u.id; saveLocal();
    return u;
  }
  async function login(email, pw) {
    email = email.trim().toLowerCase();
    if (mode === 'cloud') {
      const { data, error } = await S.sb.auth.signInWithPassword({ email, password: pw });
      if (error) throw new Error(ko(error));
      await setSession(data.session); return S.cloudUser;
    }
    const u = local.users.find(x => x.email === email);
    if (!u || !u.pw || u.pw !== await U.hash(pw)) throw new Error('이메일 또는 비밀번호가 맞지 않아요');
    local.session = u.id; saveLocal();
    return u;
  }
  async function logout() {
    if (mode === 'cloud') { S.cloudUser = null; S.projects = []; S.watching = null; if (S.channel) S.sb.removeChannel(S.channel); await S.sb.auth.signOut(); return; }
    local.session = null; saveLocal();
  }
  function demo() {
    let u = local.users.find(x => x.id === 'demo');
    if (!u) { u = { id: 'demo', name: '고냥이', email: 'demo@moyeo.app', pw: '' }; local.users.push(u); }
    if (!local.projects.some(p => p.ownerId === 'demo')) local.projects.unshift(sampleProject(u));
    local.session = u.id; saveLocal();
  }

  // 프로젝트
  const myMember = p => mode === 'local' ? p.members.find(m => m.email === me()?.email) : p.members.find(m => m.id && m.id === me()?.id);
  const mine = () => {
    if (mode !== 'local') return S.projects;
    const u = me(); if (!u) return [];
    return local.projects.filter(p => p.ownerId === u.id || p.members.some(m => m.email === u.email));
  };
  const get = id => (mode === 'local' ? local.projects : S.projects).find(p => p.id === id);
  const refresh = () => mode === 'cloud' ? loadProjects() : Promise.resolve();

  async function create(d) {
    const u = me();
    const roles = ['발표', 'PPT 제작', '자료 조사', '회의록 정리'];
    if (mode === 'cloud') {
      const { data, error } = await S.sb.rpc('create_project', { p: { ...d, roles }, my_name: d.nick || u.name });
      if (error) throw new Error(ko(error));
      await loadProjects();
      return get(data);
    }
    const p = {
      id: U.uid(), name: d.name, team: d.team, course: d.course, size: d.size, color: d.color, deadline: d.deadline,
      ownerId: u.id, code: U.uid().slice(0, 6).toUpperCase(), created: new Date().toISOString(),
      members: [mode === 'artifact' ? { id: S.myId, name: d.nick || u.name, owner: true, status: 'joined' } : { name: u.name, email: u.email, owner: true, status: 'joined' }],
      meetings: [], tasks: [], roles, assign: {}, next: { date: '', time: '', place: '' }
    };
    if (mode === 'artifact') { p._new = true; S.projects.unshift(p); aWrite('projects/' + p.id, metaOf(p)); }
    else { local.projects.unshift(p); saveLocal(); }
    return p;
  }
  async function joinByCode(code) {
    const { data, error } = await S.sb.rpc('join_project', { p_code: code, my_name: me().name });
    if (error) throw new Error(ko(error));
    await loadProjects();
    return data;
  }
  function remove(id) {
    if (mode === 'cloud') { S.projects = S.projects.filter(x => x.id !== id); return enqueue('p:' + id, () => S.sb.from('projects').delete().eq('id', id), '삭제하지 못했어요'); }
    if (mode === 'artifact') {
      const p = get(id);
      (p ? p.meetings : []).forEach(m => aDel(`projects/${id}/meetings/${m.id}`));
      aDel('projects/' + id); S.projects = S.projects.filter(x => x.id !== id); return;
    }
    local.projects = local.projects.filter(p => p.id !== id); saveLocal();
  }
  function saveMeta(p) {
    if (mode === 'cloud') return enqueue('p:' + p.id, () => S.sb.from('projects').update(toRow(p)).eq('id', p.id));
    if (mode === 'artifact') return aWrite('projects/' + p.id, metaOf(p));
    saveLocal();
  }
  function saveMeeting(p, m) {
    if (mode === 'local') return saveLocal();
    unsaved.add(m.id);
    const done = () => unsaved.delete(m.id);
    if (mode === 'cloud') return enqueue('m:' + m.id, () => S.sb.from('meetings').upsert({
      id: m.id, project_id: p.id, date: m.date, title: m.title, att: m.att, dur: m.dur || 0, blocks: m.blocks,
      updated_by: S.cloudUser.id, updated_at: new Date().toISOString()
    })).then(done);
    return aWrite(`projects/${p.id}/meetings/${m.id}`, m).then(done);
  }
  function deleteMeeting(p, id) {
    if (mode === 'cloud') return enqueue('m:' + id, () => S.sb.from('meetings').delete().eq('id', id));
    if (mode === 'artifact') return aDel(`projects/${p.id}/meetings/${id}`);
    saveLocal();
  }
  // 팀원 참여 (Claude 공유 페이지에서 '참여하기')
  function join(p, name) {
    const g = p.members.findIndex(m => m.status !== 'joined' && m.name === name);
    const m = { id: me().id, name, status: 'joined' };
    if (g >= 0) p.members[g] = m; else p.members.push(m);
    return saveMeta(p);
  }
  // 팀원 내보내기
  function removeMember(p, i) {
    const m = p.members[i]; if (!m) return;
    p.members.splice(i, 1); delete p.assign[m.name];
    if (mode === 'cloud' && m.status === 'joined') {
      enqueue('mem:' + p.id + m.id, () => S.sb.from('project_members').delete().eq('project_id', p.id).eq('user_id', m.id), '내보내지 못했어요');
    }
    return saveMeta(p);
  }

  /* ---------- 예시 데이터 (내 컴퓨터 모드 데모용) ---------- */
  function sampleProject(u) {
    const b = (t, x, done) => ({ id: U.uid(), t, x, done: !!done });
    return {
      id: 'demo-strategy', name: '국내 패션 플랫폼 경쟁 전략', team: '경영전략 3조', course: '경영전략 · 기말 발표',
      size: 5, color: '#E0D9FF', deadline: '2027-01-13', ownerId: u.id, code: 'MOY3JO', created: '2026-12-01',
      members: [
        { name: u.name, email: u.email, owner: true, status: 'joined' },
        { name: '민지', email: 'minji@sogang.ac.kr', status: 'joined' },
        { name: '준호', email: 'junho@sogang.ac.kr', status: 'joined' },
        { name: '서연', email: 'seoyeon@sogang.ac.kr', status: 'joined' },
        { name: '지우', email: 'jiwoo@sogang.ac.kr', status: 'invited' }
      ],
      meetings: [
        { id: 'm1', date: '2026-12-09', title: '1차 회의 · 주제 정하기', att: ['고냥이', '민지', '준호', '서연'], dur: 2460, blocks: [
          b('h', '안건'), b('ul', '주제 후보 3개 비교: 패션 플랫폼, 배달앱, OTT'), b('ul', '발표 형식과 분량 확인'),
          b('h', '논의 내용'), b('p', '자료가 가장 많고 다들 관심 있는 패션 플랫폼으로 기울었음. 무신사, 29CM, 에이블리 비교가 재밌을 것 같다는 의견.'),
          b('h', '결정 사항'), b('decision', '주제는 국내 패션 플랫폼의 경쟁 전략으로 확정'), b('decision', '발표는 15분, 질의응답 5분'),
          b('h', '다음까지 할 일'), b('todo', '각자 플랫폼 하나씩 기본 자료 찾아오기', true)] },
        { id: 'm2', date: '2026-12-16', title: '2차 회의 · 분석 틀', att: ['고냥이', '민지', '준호'], dur: 3120, blocks: [
          b('h', '안건'), b('ul', '분석 틀 정하기'), b('ul', '역할 나누기'),
          b('h', '논의 내용'), b('p', '5 Forces만 쓰면 뻔하다는 의견이 있어서 고객 설문을 같이 하기로 함.'),
          b('h', '결정 사항'), b('decision', '분석 틀은 5 Forces + 고객 설문 30명'), b('decision', '역할은 가챠로 공평하게 정하기'),
          b('h', '다음까지 할 일'), b('todo', '설문 문항 초안 (서연)'), b('todo', '경쟁사 3곳 사례 조사 (민지)', true)] },
        { id: 'm3', date: '2026-12-23', title: '3차 회의 · 중간 점검', att: ['고냥이', '민지', '준호', '서연'], dur: 1980, blocks: [
          b('h', '진행 상황'), b('ul', '경쟁사 조사 완료, 설문은 초안 단계'),
          b('h', '결정 사항'), b('decision', '설문은 12/28까지 배포하고 30명 받기'),
          b('h', '다음까지 할 일'), b('todo', 'PPT 템플릿 만들기 (준호)')] }
      ],
      tasks: [
        { who: '민지', what: '경쟁사 3곳 사례 조사', due: '2026-12-22', done: true },
        { who: '서연', what: '설문 배포하고 30명 받기', due: '2026-12-28', done: false },
        { who: '준호', what: 'PPT 템플릿 만들기', due: '2026-12-29', done: false },
        { who: u.name, what: '분석 틀 정리해서 공유', due: '2026-12-27', done: true }
      ],
      roles: ['발표', 'PPT 제작', '자료 조사', '설문 분석', '회의록 정리'], assign: {},
      next: { date: '2026-12-30', time: '19:00', place: '로욜라도서관 스터디룸' }
    };
  }

  return {
    get mode() { return mode; }, get shared() { return mode === 'artifact'; }, get cloud() { return mode === 'cloud'; },
    get ready() { return S.ready; }, get canWrite() { return S.canWrite; },
    init, onChange, watch, takeRemote, refresh, me, myMember, signup, login, logout, demo,
    mine, get, create, joinByCode, remove, saveMeta, saveMeeting, deleteMeeting, join, removeMember
  };
})();
