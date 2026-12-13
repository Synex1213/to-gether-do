'use strict';
(() => {
  const THEMES = [['white','白','#fff'],['black','黑','#22252a'],['blue','蓝','#779cc5'],['gray','灰','#95999d']];
  const PANELS = {status:statusPanel,tasks:taskPanel,play:playPanel,settings:settingsPanel};
  const ACTIVITIES = [['study','学习'],['work','工作'],['eat','吃饭'],['idle','休息'],['sleep','睡觉'],['commute','通勤']];
  const today = () => new Date(Date.now()+8*3600000).toISOString().slice(0,10);
  const initial = () => ({theme:'white',feature:'status',expanded:true,quick:null,activity:'复习第三章',activityKey:'study',focus:'focusing',mood:'normal',expired:false,duration:0,statusDraft:'',taskDraft:'',date:today(),tasks:[{id:1,text:'读完今天的章节',done:true},{id:2,text:'整理课堂笔记',done:false}],nextId:3,replied:false,partnerFocus:'focusing',catchCount:0,pinned:true,locked:false,snap:true});
  let state = initial();
  let toastTimer;
  const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const rootFor = id => document.querySelector(`[data-widget="${id}"]`);
  const notify = message => { const el=document.getElementById('demo-toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2600); };
  const themeButtons = () => THEMES.map(([key,label,color])=>`<button type="button" data-theme-key="${key}" style="--swatch:${color}" aria-label="${label}色主题" title="${label}色主题" aria-pressed="${state.theme===key}"></button>`).join('');
  const focusLabel = key => ({available:'🟢 可打扰',focusing:'🎯 专注中',slacking:'🐟 摸鱼中'})[key];
  function person(mine) {
    const activity=mine?state.activity:'写一份报告';
    return `<button type="button" class="demo-person" data-person="${mine?'mine':'partner'}" data-action="${mine?'open-status':'open-tasks'}" aria-label="${mine?'阿然（我）':'小林'}的演示状态" title="${mine?'点击改状态；右键可快速切换':'点击看演示计划'}"><span class="demo-avatar" aria-hidden="true">${mine?'然':'林'}</span><span class="demo-person-summary"><span class="demo-person-top"><span class="demo-person-name">${mine?'阿然 · 我':'小林'}</span><span class="demo-person-time">${mine&&state.expired?'已到期':'刚刚'}</span></span><span class="demo-person-activity">${mine&&state.expired?'待更新 · ':''}${escape(activity)}</span>${mine&&state.expired?'':`<span class="demo-focus-label">${focusLabel(mine?state.focus:state.partnerFocus)}</span>`}</span></button>`;
  }
  function statusPanel() {
    return `<section class="demo-card"><div class="demo-card-title">我的状态<button type="button" class="demo-btn demo-btn-ghost" data-action="rest">休息一下</button></div><form class="demo-form" data-form="status"><input class="demo-input" aria-label="演示当前事项" name="activity" maxlength="100" placeholder="此刻在做什么…" value="${escape(state.statusDraft)}"><button class="demo-btn">分享</button></form><div class="demo-chips">${[['available','🟢 可打扰'],['focusing','🎯 专注中'],['slacking','🐟 摸鱼中']].map(([key,label])=>`<button type="button" class="demo-chip ${state.focus===key?'active':''}" data-focus="${key}">${label}</button>`).join('')}</div><div class="demo-chips">${ACTIVITIES.map(([key,label])=>`<button type="button" class="demo-chip ${state.activityKey===key?'active':''}" data-activity="${key}">${label}</button>`).join('')}</div><div class="demo-chips">${[['normal','😐 平常'],['happy','😊 开心'],['tired','😴 有点累'],['missyou','🙂 想聊聊']].map(([key,label])=>`<button type="button" class="demo-chip ${state.mood===key?'active':''}" data-mood="${key}">${label}</button>`).join('')}</div></section>`;
  }
  function taskPanel() {
    return `<section class="demo-card"><div class="demo-card-title">我的计划 <span>${state.tasks.filter(t=>t.done).length}/${state.tasks.length}</span></div><form class="demo-form" data-form="task"><input class="demo-input" aria-label="演示添加任务" name="task" maxlength="100" placeholder="给自己加一件事…" value="${escape(state.taskDraft)}"><button class="demo-btn">添加</button></form><p class="demo-muted">${state.date===today()?'今天':escape(state.date)} · 示例计划</p>${state.tasks.map(t=>`<div class="demo-task ${t.done?'done':''}"><button type="button" data-task="${t.id}" aria-label="${t.done?'取消完成':'完成任务'}：${escape(t.text)}">${t.done?'✓':''}</button><span>${escape(t.text)}</span></div>`).join('')}</section><section class="demo-card"><div class="demo-card-title">伙伴的计划</div><div class="demo-task"><span>把报告的初稿写完</span><button type="button" class="demo-btn demo-btn-ghost" data-action="reply">💪 回应</button></div>${state.replied?'<p class="demo-reply">💪 一起加油！（示例回应）</p>':''}</section>`;
  }
  function playPanel() {
    return `<section class="demo-card"><div class="demo-card-title">摸鱼与抓包</div><div class="demo-slack-actions"><button type="button" class="demo-btn demo-btn-ghost" data-action="slack">${state.focus==='slacking'?'结束摸鱼':'摸个鱼 🐟'}</button><button type="button" class="demo-btn demo-btn-ghost" data-action="catch" ${state.partnerFocus==='slacking'?'':'disabled'}>抓个正着</button></div><p class="demo-muted">${state.partnerFocus==='slacking'?'示例伙伴正在摸鱼，可以试试抓包。':'抓到了！示例伙伴已经结束摸鱼。'}</p><div class="demo-stats"><div><strong>0</strong>我被抓</div><div><strong>${state.catchCount}</strong>伙伴被抓</div></div></section>`;
  }
  function settingsPanel() {
    return `<section class="demo-card"><div class="demo-card-title">小窗设置</div>${[['pinned','始终置顶'],['snap','靠近边缘自动吸附'],['locked','锁定窗口位置']].map(([key,label])=>`<label class="demo-setting">${label}<input type="checkbox" data-setting="${key}" ${state[key]?'checked':''}></label>`).join('')}<label class="demo-setting">状态有效期<select data-setting="duration" aria-label="演示状态有效期">${[[0,'不限时间'],[30,'30 分钟'],[60,'1 小时'],[120,'2 小时']].map(([n,label])=>`<option value="${n}" ${state.duration===n?'selected':''}>${label}</option>`).join('')}</select></label><button type="button" class="demo-btn demo-btn-ghost" data-action="expire">预览到期状态</button></section>`;
  }
  const controlAttributes = ['data-action','data-theme-key','data-task','data-activity','data-focus','data-mood','data-setting','data-demo-date','name'];
  function preserveWidgetPosition(root, resetScroll) {
    const previous = root.querySelector('.widget-content');
    const scrollTop = resetScroll ? 0 : previous?.scrollTop ?? 0;
    const active = document.activeElement;
    const attribute = root.contains(active) && controlAttributes.find(name => active.hasAttribute(name));
    const value = attribute && active.getAttribute(attribute);
    const wasQuick = attribute && Boolean(active.closest('.demo-quick'));
    return () => {
      if (scrollTop) root.querySelector('.widget-content').scrollTop = scrollTop;
      if (!attribute) return;
      const replacement = [...root.querySelectorAll(`[${attribute}]`)].find(control =>
        control.getAttribute(attribute) === value && Boolean(control.closest('.demo-quick')) === wasQuick);
      if (replacement && !replacement.disabled) replacement.focus({preventScroll:true});
    };
  }
  function renderWidget(id, resetScroll) {
    const hero = id === 'hero';
    const compact = hero || !state.expanded;
    const root = rootFor(id);
    const restorePosition = preserveWidgetPosition(root, resetScroll);
    root.innerHTML = `
      <div class="product-widget ${compact ? 'compact' : ''}" data-theme="${state.theme}">
        <div class="widget-title">
          <span class="widget-brand"><img src="/icon.png" alt="">TickAlong</span>
          <div class="widget-buttons">
            <button type="button" data-action="pin" aria-label="演示切换置顶" aria-pressed="${state.pinned}">置顶</button>
            <button type="button" data-action="expand" aria-expanded="${!compact}" title="${hero ? '在下方展开产品演示' : '展开或收起演示小窗'}">${compact ? '展开' : '收起'}</button>
          </div>
        </div>
        <div class="widget-content">${person(false)}${person(true)}${compact ? '' : PANELS[state.feature]()}</div>
        <div class="widget-footer">
          <input type="date" value="${state.date}" max="${today()}" aria-label="${hero ? '首屏' : '功能'}演示计划日期" data-demo-date>
          <div class="widget-themes" ${hero ? '' : 'id="theme-palette"'} role="group" aria-label="小窗演示配色">${themeButtons()}</div>
        </div>
        ${state.quick === id ? `
          <div class="demo-quick" role="dialog" aria-label="演示快速改状态">
            <div class="demo-quick-title">快速改状态<button type="button" data-action="close-quick" aria-label="关闭演示菜单">×</button></div>
            <div class="demo-quick-grid">${ACTIVITIES.map(([key,label]) => `<button type="button" class="demo-btn demo-btn-ghost" data-activity="${key}">${label}</button>`).join('')}</div>
          </div>` : ''}
      </div>`;
    restorePosition();
  }
  function render({resetScroll = false} = {}) {
    renderWidget('hero', false);renderWidget('demo', resetScroll);
    document.getElementById('demo-panel').setAttribute('aria-labelledby','feature-'+state.feature);
    for(const tab of document.querySelectorAll('.feature-guide [data-feature]')){const selected=tab.dataset.feature===state.feature;tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;}
  }
  function selectFeature(key) {
    if(!Object.hasOwn(PANELS,key))return;
    const changed = state.feature !== key || !state.expanded;
    state.feature=key;state.expanded=true;state.quick=null;
    if(key==='play')state.partnerFocus='slacking';
    render({resetScroll:changed});
    if (changed) rootFor('demo').querySelectorAll('.demo-card').forEach(card => card.classList.add('demo-changing'));
  }
  function goToDemo(feature) {
    selectFeature(feature);
    document.getElementById('feature-'+feature).focus({preventScroll:true});
    document.getElementById('demo').scrollIntoView?.({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button){if(state.quick&&!event.target.closest('.demo-quick')){state.quick=null;render();}return;}
    const form=button.closest('[data-form]');
    if(form){event.preventDefault();submitDemoForm(form);return;}
    const widget=button.closest('[data-widget]')?.dataset.widget;
    if(button.dataset.feature){selectFeature(button.dataset.feature);return;}
    if(button.dataset.themeKey){if(THEMES.some(t=>t[0]===button.dataset.themeKey)){state.theme=button.dataset.themeKey;render();}return;}
    if(button.dataset.activity){
      const wasQuick = state.quick;
      state.activityKey=button.dataset.activity;state.activity=ACTIVITIES.find(a=>a[0]===state.activityKey)[1];state.focus=['study','work'].includes(state.activityKey)?'focusing':'available';state.expired=false;state.quick=null;
      render();
      if (wasQuick) rootFor(wasQuick).querySelector('[data-person="mine"]').focus({preventScroll:true});
      notify('状态已更新');
      return;
    }
    if(button.dataset.focus){state.focus=button.dataset.focus;state.expired=false;render();return;}
    if(button.dataset.mood){state.mood=button.dataset.mood;render();return;}
    if(button.dataset.task){
      const task=state.tasks.find(t=>String(t.id)===button.dataset.task);
      if(task){
        task.done=!task.done;
        render();
        if(task.done) rootFor(widget).querySelector(`[data-task="${task.id}"]`).closest('.demo-task').classList.add('just-checked');
      }
      return;
    }
    if(button.id==='demo-reset'){state=initial();render({resetScroll:true});notify('已重置演示');return;}
    switch(button.dataset.action){
      case 'open-status':widget==='hero'?goToDemo('status'):selectFeature('status');break;
      case 'open-tasks':widget==='hero'?goToDemo('tasks'):selectFeature('tasks');break;
      case 'expand':if(widget==='hero')goToDemo(state.feature);else{state.expanded=!state.expanded;state.quick=null;render();}break;
      case 'pin':state.pinned=!state.pinned;render();notify('窗口置顶在桌面版生效');break;
      case 'rest':state.activity='休息一下';state.activityKey='idle';state.focus='available';state.expired=false;render();break;
      case 'reply':state.replied=true;render();break;
      case 'slack':state.focus=state.focus==='slacking'?'available':'slacking';state.expired=false;render();break;
      case 'catch':if(state.partnerFocus==='slacking'){state.catchCount++;state.partnerFocus='available';render();notify('抓到了！');}break;
      case 'expire':state.expired=true;render();notify('状态已到期');break;
      case 'close-quick':state.quick=null;render();rootFor(widget).querySelector('[data-person="mine"]').focus({preventScroll:true});break;
    }
  });
  document.addEventListener('input',event=>{if(event.target.name==='activity')state.statusDraft=event.target.value;if(event.target.name==='task')state.taskDraft=event.target.value;});
  function submitDemoForm(form){
    const kind = form.dataset.form;
    const input=form.querySelector('input');const value=input.value.trim();if(!value){notify(kind==='status'?'请输入当前事项':'请输入计划');return;}
    if(kind==='status'){state.activity=value.slice(0,100);state.statusDraft='';state.expired=false;notify('状态已更新');}
    else{if(state.tasks.length>=8){notify('演示最多添加 8 项计划');return;}state.tasks.push({id:state.nextId++,text:value.slice(0,100),done:false});state.taskDraft='';}
    render();
    rootFor('demo').querySelector(`[data-form="${kind}"] input`).focus({preventScroll:true});
  }
  document.addEventListener('submit',event=>{const form=event.target.closest('[data-form]');if(form){event.preventDefault();submitDemoForm(form);}});
  document.addEventListener('change',event=>{
    if(event.target.hasAttribute('data-demo-date')){
      const value=event.target.value;
      if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value>today()){render();return;}
      state.date=value;if(event.target.closest('[data-widget]')?.dataset.widget==='hero')goToDemo('tasks');else selectFeature('tasks');return;
    }
    const key=event.target.dataset.setting;
    if(['pinned','snap','locked'].includes(key)){state[key]=event.target.checked;render();notify('窗口设置在桌面版生效');}
    if(key==='duration') state.duration=Number(event.target.value);
  });
  document.addEventListener('contextmenu',event=>{
    if(!event.target.closest('[data-person="mine"]'))return;event.preventDefault();state.quick=event.target.closest('[data-widget]').dataset.widget;render();rootFor(state.quick).querySelector('.demo-quick [data-activity]')?.focus();
  });
  document.addEventListener('keydown',event=>{
    const tab=event.target.closest('.feature-guide [role="tab"]');
    if(tab){
      const next = 'ArrowRight';
      const previous = 'ArrowLeft';
      if ([next, previous, 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        const tabs = [...tab.parentElement.children];
        const index = tabs.indexOf(tab);
        const last = tabs.length - 1;
        const destination = {Home: 0, End: last, [next]: (index + 1) % tabs.length, [previous]: (index + last) % tabs.length};
        const selected = tabs[destination[event.key]];
        selectFeature(selected.dataset.feature);
        selected.focus();
      }
    }
    if(event.key==='Escape'&&state.quick){const id=state.quick;state.quick=null;render();rootFor(id).querySelector('[data-person="mine"]')?.focus();}
    if((event.key==='ContextMenu'||event.key==='F10'&&event.shiftKey)&&event.target.matches('[data-person="mine"]')){event.preventDefault();state.quick=event.target.closest('[data-widget]').dataset.widget;render();rootFor(state.quick).querySelector('.demo-quick [data-activity]')?.focus();}
  });
  render();document.getElementById('year').textContent=new Date().getFullYear();
  fetch('/api/release', {signal:AbortSignal.timeout(8000)}).then(r=>{if(!r.ok)throw new Error('Unavailable');return r.json();}).then(release=>{
    if(!/^\d+\.\d+\.\d+$/.test(release.version))return;
    document.querySelectorAll('[data-release-version]').forEach(el=>el.textContent='v'+release.version);
  }).catch(()=>{});
  async function checkService() {
    const notice = document.getElementById('service-notice');
    try {
      const response = await fetch('/api/health', {cache:'no-store',signal:AbortSignal.timeout(8000)});
      const health = await response.json();
      notice.hidden = health.sync === 'available';
      notice.textContent = health.sync === 'available' ? '' : '同步服务暂不可用 · 产品演示与下载仍可使用';
    } catch (_) {
      notice.hidden = false;
      notice.textContent = '暂时无法确认同步状态 · 可先体验演示或下载安装包';
    }
  }
  void checkService();
  window.addEventListener('online', () => void checkService());
  document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') void checkService(); });
  if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
})();

document.getElementById('try-light').addEventListener('click', function () {
  const on = this.parentElement.classList.toggle('lit');
  this.setAttribute('aria-pressed', String(on));
  document.getElementById('light-label').textContent = on ? '两盏灯都亮了 · 熄灯' : '点亮另一盏灯';
});
