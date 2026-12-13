'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const show = (id, value) => { $(id).hidden = !value; };
  const say = (id, value) => { $(id).textContent = value; };
  const native = location.protocol === 'file:';
  const origin = native ? new URLSearchParams(location.search).get('server') : location.origin;
  const pattern = /^[a-zA-Z0-9_-]{32}$/;
  const suggestions = ['我还要再写一会儿，给你留了靠窗的位置。', '窗外在下雨。你忙你的，我在这儿。', '今天就到这里吧，晚安。', '一起读几页书吗？不用回我。'];
  const seats = [...document.querySelectorAll('[data-seat]')];
  const times = [...document.querySelectorAll('[data-min]')];
  const storage = {
    get(k) { try { return localStorage.getItem('lamp:' + k); } catch { return null; } },
    set(k, v) { try { if (v) localStorage.setItem('lamp:' + k, v); else localStorage.removeItem('lamp:' + k); } catch { notify('浏览器无法保存座位，请保留此页。'); } }
  };
  let room, key, invite, timer, tick, toastTimer, audio, offset = 0, version = 0;
  let selected = 'left', minutes = 30, index = 0, busy = false, phase = 'write';
  const opposite = seat => seat === 'left' ? 'right' : 'left';
  const now = () => Date.now() + offset;
  const remaining = t => Math.max(0, Math.ceil((t - now()) / 60000));
  const url = () => origin + '/lamp/#' + invite;
  function notify(text) {
    say('toast', text); show('toast', true);
    clearTimeout(toastTimer); toastTimer = setTimeout(() => show('toast', false), 2700);
  }
  function dialog(title, info, label = '知道了', action = () => {}, input = false) {
    say('dialogTitle', title); say('info', info); say('confirm', label);
    $('link').value = ''; show('link', input);
    $('confirm').onclick = () => {
      if (input && !parseLink($('link').value.trim())) { say('info', '请粘贴来自本服务的完整留灯链接。'); return; }
      $('dialog').close(); action();
    };
    $('dialog').showModal();
    if (input) $('link').focus();
  }
  function parseLink(link) {
    try {
      const u = new URL(link);
      const id = u.hash.slice(1);
      return u.origin === origin && u.pathname === '/lamp/' && pattern.test(id) ? id : '';
    } catch { return ''; }
  }
  function credential() {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_');
  }
  async function request(action, body) {
    const res = await fetch(origin + '/api/lamps/' + action, {
      method: 'POST', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
      headers: { 'Content-Type':'application/json' }, body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000)
    });
    if (res.status === 410) return null;
    if (!res.ok) throw new Error(res.status === 429 ? '留灯次数有点多，请稍后重试。' : '暂时无法同步，请稍后再试。');
    return res.json();
  }
  function lights(left, right, labels) {
    for (const b of seats) {
      const side = b.dataset.seat, on = side === 'left' ? left : right;
      $('art').classList.toggle('lit-' + side, on);
      b.setAttribute('aria-pressed', String(on)); b.disabled = phase !== 'write' || busy;
      b.firstElementChild.textContent = labels[side];
    }
  }
  function selectSeat(side) {
    selected = side;
    lights(side === 'left', side === 'right', { [side]:'我的座位', [opposite(side)]:side === 'left' ? '换到右边' : '换到左边' });
  }
  function setScreen(next) {
    phase = next;
    for (const id of ['writer','duration','message','clock','sharing','url','resume','paste','exit','desktop','error']) show(id, false);
    show('action', true); $('action').disabled = false;
    clearTimeout(timer); clearInterval(tick);
    version++;
  }
  function compose() {
    setScreen('write'); room = null; invite = key = '';
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    say('message',''); $('url').value = '';
    selectSeat(selected);
    say('title','给你留一盏灯'); say('hint','点一下画面选座。另一张椅子，留给想念的人。');
    say('privacy','链接持有人可查看留言。无需注册，随时能撤回。');
    say('action','点亮，生成邀请');
    for (const id of ['writer','duration','paste']) show(id, true);
    show('resume', pattern.test(storage.get('last') || ''));
  }
  function end(reason = '这盏灯已经熄了') {
    setScreen('end'); lights(false,false,{left:'左座',right:'右座'});
    if (storage.get('last') === invite) storage.set('last', '');
    if (invite) storage.set(invite, '');
    room = null; key = ''; say('message',''); $('url').value = '';
    say('title',reason); say('hint','下次想起对方，再留一盏就好。');
    say('privacy','临时邀请不会建立长期配对。'); say('action','再留一盏灯');
    show('desktop', !native); show('paste', true);
  }
  function updateClock() {
    if (!room) return;
    const h = remaining(room.hostEnd), g = remaining(room.guestEnd);
    if ((!h && !g) || (room.role === 'visitor' && !h)) return end();
    if ((!h && room.note) || (room.role === 'guest' && !g) || (!g && room.guestEnd)) {
      if (!h) room.note = '';
      if (!g) room.guestEnd = 0;
      if (room.role === 'guest' && !g) return end('你的灯已经熄了');
      renderRoom();
      return;
    }
    const host = room.role === 'host', s = room.seat;
    const active = { [s]:!!h, [opposite(s)]:!!g };
    lights(active.left, active.right, {
      [s]: h ? (host ? '我的灯' : '对方的灯') : '已熄灯',
      [opposite(s)]: g ? (host ? '对方的灯' : '我的灯') : '空座'
    });
    const text = [h && (host ? '我的灯' : '对方的灯') + '还亮 ' + h + ' 分钟',g && (host ? '对方的灯' : '我的灯') + '还亮 ' + g + ' 分钟'];
    say('clock', text.filter(Boolean).join(' · '));
  }
  function renderRoom() {
    const { role, note, guestEnd, hostEnd } = room;
    const visitor = role === 'visitor', host = role === 'host', together = guestEnd > now() && hostEnd > now();
    const canShare = host && !room.claimed && hostEnd > now();
    setScreen(role);
    say('title', visitor ? '有人给你留了盏灯' : together ? '两盏灯都亮了' : canShare ? '靠窗的位置留好了' : '安静地坐一会儿');
    say('hint', visitor ? '看一眼就好。只有你点灯，对方才会知道。' : together ? '你忙你的，我也在。' : canShare ? '把链接发给一个人。打开不会通知你。' : '灯会按各自选择的时间熄灭。');
    say('message',note); show('message',!!note); show('clock', true);
    show('duration',visitor); show('sharing', canShare); show('share',canShare && !!navigator.share);
    show('action',visitor || canShare); say('action',visitor ? '我也坐一会儿' : '复制邀请链接');
    say('privacy',canShare ? '持链接的人可看留言。只发给你想邀请的人。' : '灯亮只表示主动分享，不代表在线。');
    show('exit',true); say('exit',visitor ? '只看看，先离开' : host ? '撤回邀请' : '提前熄灯');
    updateClock();
    if (room) tick = setInterval(updateClock, 1000);
  }
  function accept(data) {
    if (!data) return end('邀请已结束或座位已被认领');
    offset = data.now - Date.now();
    const changed = !room || ['role','guestEnd','hostEnd','claimed','note'].some(k => data[k] !== room[k]);
    room = data;
    if (room.role !== 'visitor') {
      storage.set(invite, key); storage.set('last', invite);
    }
    if (changed) renderRoom();
    else updateClock();
    show('error',false);
    schedule();
  }
  function schedule(ms = 4500) {
    clearTimeout(timer);
    if (room && !document.hidden) timer = setTimeout(refresh, ms);
  }
  function offline(text) {
    say('error', text); show('error', true);
  }
  async function refresh() {
    if (busy || !invite) return;
    const stamp = ++version;
    try {
      const data = await request('view', { invite,key });
      if (version === stamp) accept(data);
    } catch {
      if (stamp !== version) return;
      offline('同步中断，画面为上次状态。恢复连接后会重新检查。');
      if (!room) { show('action',true); say('action','重新连接'); show('exit',true); say('exit','返回'); }
      else schedule(9000);
    }
  }
  function open(id) {
    if (!pattern.test(id)) return end('邀请链接不完整');
    setScreen('loading'); room = null; invite = id; key = storage.get(id) || '';
    lights(false,false,{left:'左座',right:'右座'});
    say('title','正在打开图书馆…'); say('hint',''); say('privacy',''); show('action',false);
    void refresh();
  }
  async function change(action) {
    if (busy) return;
    busy = true; ++version; clearTimeout(timer);
    for (const b of [...times, ...seats, $('suggest'), $('note'), $('paste'), $('resume')]) b.disabled = true; show('error',false);
    $('action').disabled = $('exit').disabled = true;
    try {
      if (action === 'create') {
        const data = await request(action, { seat:selected, note:$('note').value, minutes });
        invite = data.invite; key = data.key;
        $('note').value = ''; say('count','0 / 80');
        accept(data);
      } else if (action === 'join') {
        key = storage.get(invite) || key || credential(); storage.set(invite, key);
        const data = await request(action, { invite, key, minutes });
        if (!data) await recoverSeat(); else accept(data);
      } else {
        await request('leave', {invite,key});
        end(phase === 'host' ? '邀请已撤回' : '你的灯已经熄了');
      }
    } catch (err) {
      offline(err.message.startsWith('留灯次数') ? err.message : '没有收到确认，请检查网络。不会自动重复发送。');
      if (room) schedule(2500);
    } finally {
      busy = false; $('action').disabled = $('exit').disabled = false;
      for (const b of [...times, $('suggest'), $('note'), $('paste'), $('resume')]) b.disabled = false;
      for (const b of seats) b.disabled = phase !== 'write';
    }
  }
  async function recoverSeat() {
    key = storage.get(invite) || key;
    accept(await request('view',{invite,key}));
  }
  $('action').onclick = async () => {
    if (phase === 'write') return change('create');
    if (phase === 'visitor') return change('join');
    if (phase === 'end') return compose();
    if (phase === 'loading') return refresh();
    if (phase === 'host') {
      try { await navigator.clipboard.writeText(url()); notify('已复制，发给想邀请的人吧'); }
      catch { $('url').value = url(); show('url',true); $('url').select(); notify('请手动复制链接'); }
    }
  };
  $('share').onclick = () => navigator.share({title:'TickAlong',text:'给你留了靠窗的位置。',url:url()}).catch(e => { if (e.name !== 'AbortError') notify('请使用复制链接'); });
  $('exit').onclick = () => {
    if (!room || phase === 'visitor') return compose();
    const host = phase === 'host';
    dialog(host ? '撤回这次邀请？' : '现在熄灯？',host ? '链接和留言立即失效，两盏灯都会熄灭。' : '只熄灭你自己的灯。对方不会收到离开提醒。',host ? '确认撤回' : '确认熄灯', () => change('leave'));
  };
  $('paste').onclick = () => dialog('打开邀请','链接只用于进入这次房间，不会绑定账号。','打开',() => open(parseLink($('link').value.trim())), true);
  $('resume').onclick = () => open(storage.get('last'));
  $('help').onclick = () => dialog('雨夜图书馆', '点一下座位，选好时长，把邀请链接发给一位朋友。座位被认领前，持链接的人都能看到留言。请勿填写敏感信息。\n\n点灯后，本设备会记住最近一盏灯的席位。请用原浏览器回来，撤回邀请会结束整个房间。'+(native ? '' : '\n\n想常来？在手机浏览器的分享或菜单中选择“添加到主屏幕”。'));
  $('note').oninput = () => say('count',$('note').value.length+' / 80');
  $('suggest').onclick = () => { $('note').value = suggestions[index++ % suggestions.length]; $('note').oninput(); };
  seats.forEach(b => b.onclick = () => selectSeat(b.dataset.seat));
  times.forEach(b => b.onclick = () => {
    minutes = Number(b.dataset.min);
    times.forEach(t => t.setAttribute('aria-pressed',String(t === b)));
  });
  $('rain').onclick = async () => {
    try {
      if (!audio) {
        audio = new AudioContext();
        const buffer = audio.createBuffer(1, audio.sampleRate * 6, audio.sampleRate);
        const samples = buffer.getChannelData(0);
        for (let i=0;i<samples.length;i++) samples[i] = Math.random()*2-1;
        const source = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain();
        source.buffer = buffer; source.loop = true; filter.frequency.value = 1300; gain.gain.value = .085;
        source.connect(filter).connect(gain).connect(audio.destination); source.start();
      }
      if ($('rain').getAttribute('aria-pressed') === 'true') await audio.suspend(); else await audio.resume();
      $('rain').setAttribute('aria-pressed',String(audio.state === 'running'));
    } catch { notify('当前环境无法播放雨声'); }
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else if (room) refresh(); });
  window.addEventListener('online',() => { if (room || phase === 'loading') refresh(); });
  if (native) { $('home').removeAttribute('href'); $('home').removeAttribute('aria-label'); }
  else if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});
  window.addEventListener('hashchange', () => {
    if (busy) return;
    if (location.hash) open(location.hash.slice(1)); else compose();
  });
  if (location.hash) open(location.hash.slice(1));
  else if (pattern.test(storage.get('last') || '')) open(storage.get('last'));
  else compose();
})();
