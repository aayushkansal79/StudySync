const S = {
  get: k => { try { return JSON.parse(localStorage.getItem('sos_'+k)); } catch(e) { return null; } },
  set: (k,v) => localStorage.setItem('sos_'+k, JSON.stringify(v)),
};

const today = () => new Date().toISOString().split('T')[0];
const fmt = ms => {
  let s = Math.floor(ms/1000), h = Math.floor(s/3600), m = Math.floor((s%3600)/60), ss = s%60;
  if(h) return h+'h '+m+'m';
  return m+'m '+ss+'s';
};
const fmtHM = secs => {
  let h = Math.floor(secs/3600), m = Math.floor((secs%3600)/60);
  return h+'h '+m+'m';
};

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3500);
}

function beep(freq=440, dur=0.3, type='sine') {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g); g.connect(ctx.destination);
    o.frequency.value = freq; o.type = type;
    g.gain.setValueAtTime(0.4, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.start(); o.stop(ctx.currentTime + dur);
  } catch(e) {}
}

//NAV

document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    item.classList.add('active');
    document.getElementById('page-'+item.dataset.page).classList.add('active');
    if(item.dataset.page === 'dashboard') refreshDashboard();
    if(item.dataset.page === 'progress') refreshProgress();
    if(item.dataset.page === 'weekly') refreshWeekly();
    closeSidebar();
  });
});

document.getElementById('menuToggle').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('open');
});
function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
}

//THEME

let isDark = S.get('theme') !== 'light';
function applyTheme() {
  document.body.classList.toggle('light-mode', !isDark);
  document.getElementById('themeBtn').textContent = isDark ? '🌙' : '☀️';
}
applyTheme();
document.getElementById('themeBtn').addEventListener('click', () => {
  isDark = !isDark;
  S.set('theme', isDark ? 'dark' : 'light');
  applyTheme();
});

//TIMER

let timerMode = 'pomodoro';
let isStudyPhase = true;
let timerRunning = false;
let timerInterval = null;
let timerTotalSecs = 25 * 60;
let timerCurrent = timerTotalSecs;
let sessionCount = S.get('sessionCount') || 0;
let customStudyMins = 25, customBreakMins = 5;

const CIRCUMFERENCE = 2 * Math.PI * 106;
const timerProgress = document.getElementById('timerProgress');
timerProgress.style.strokeDasharray = CIRCUMFERENCE;

function updateTimerRing() {
  const pct = timerCurrent / timerTotalSecs;
  timerProgress.style.strokeDashoffset = CIRCUMFERENCE * (1 - pct);
  document.getElementById('timerRing').classList.toggle('break', !isStudyPhase);
}

function updateTimerDisplay() {
  const m = Math.floor(timerCurrent/60);
  const s = timerCurrent%60;
  document.getElementById('timerDisplay').textContent = m+':'+(s<10?'0':'')+s;
  document.getElementById('timerModeLabel').textContent = timerMode === 'stopwatch' ? 'STOPWATCH' : (isStudyPhase ? 'STUDY' : 'BREAK');
  document.getElementById('timerSessionCount').textContent = 'Session #'+(sessionCount+1);
  updateTimerRing();
}

function startPauseTimer() {
  if(timerRunning) {
    clearInterval(timerInterval); timerRunning = false;
    document.getElementById('startPauseBtn').textContent = '▶';
  } else {
    timerRunning = true;
    document.getElementById('startPauseBtn').textContent = '⏸';
    timerInterval = setInterval(() => {
      timerCurrent--;
      updateTimerDisplay();
      if(timerCurrent <= 0) timerComplete();
    }, 1000);
  }
}

function resetTimer() {
  clearInterval(timerInterval); timerRunning = false;
  isStudyPhase = true;
  timerTotalSecs = (timerMode === 'custom' ? customStudyMins : 25) * 60;
  timerCurrent = timerTotalSecs;
  document.getElementById('startPauseBtn').textContent = '▶';
  document.getElementById('timerProgress').style.stroke = 'var(--accent)';
  updateTimerDisplay();
}

function skipPhase() {
  clearInterval(timerInterval); timerRunning = false;
  isStudyPhase = !isStudyPhase;
  const studyMins = timerMode === 'custom' ? customStudyMins : 25;
  const breakMins = timerMode === 'custom' ? customBreakMins : 5;
  timerTotalSecs = (isStudyPhase ? studyMins : breakMins) * 60;
  timerCurrent = timerTotalSecs;
  document.getElementById('startPauseBtn').textContent = '▶';
  updateTimerDisplay();
}

function timerComplete() {
  clearInterval(timerInterval); timerRunning = false;
  document.getElementById('startPauseBtn').textContent = '▶';
  beep(880, 0.5); setTimeout(() => beep(660, 0.4), 400); setTimeout(() => beep(880, 0.6), 700);
  if(isStudyPhase) {
    sessionCount++;
    S.set('sessionCount', sessionCount);
    // Log session
    const studyMins = timerMode === 'custom' ? customStudyMins : 25;
    logSession(studyMins * 60);
    showToast('🎉 Study session complete! Take a break.');
    isStudyPhase = false;
    const breakMins = timerMode === 'custom' ? customBreakMins : 5;
    timerTotalSecs = breakMins * 60;
  } else {
    showToast('⏱ Break over! Ready for next session?');
    isStudyPhase = true;
    const studyMins = timerMode === 'custom' ? customStudyMins : 25;
    timerTotalSecs = studyMins * 60;
  }
  timerCurrent = timerTotalSecs;
  updateTimerDisplay();
  if(Notification.permission === 'granted') {
    new Notification('StudyOS', { body: isStudyPhase ? 'Break over! Let\'s study.' : 'Study session complete!', icon: '' });
  }
}

function logSession(durationSecs) {
  const sessions = S.get('sessions') || [];
  sessions.unshift({ date: today(), time: new Date().toLocaleTimeString(), duration: durationSecs });
  if(sessions.length > 50) sessions.pop();
  S.set('sessions', sessions);
  // Update daily study data
  const daily = S.get('dailyStudy') || {};
  daily[today()] = (daily[today()] || 0) + durationSecs;
  S.set('dailyStudy', daily);
  // Streak
  updateStreak();
  renderSessionLog();
}

function renderSessionLog() {
  const sessions = S.get('sessions') || [];
  const el = document.getElementById('sessionLog');
  if(!sessions.length) { el.innerHTML = '<div class="empty-state"><div class="em-icon">⏰</div>No sessions yet. Start studying!</div>'; return; }
  el.innerHTML = sessions.slice(0,8).map(s => `
    <div class="session-item">
      <span>🍅 Study Session</span>
      <div style="text-align:right">
        <div class="s-time">${fmtHM(s.duration)}</div>
        <div class="s-date">${s.date} ${s.time}</div>
      </div>
    </div>`).join('');
}

// Timer modes
document.querySelectorAll('.mode-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    timerMode = btn.dataset.mode;
    clearInterval(timerInterval); timerRunning = false;
    if(timerMode === 'stopwatch') {
      document.getElementById('timerView').style.display = 'none';
      document.getElementById('stopwatchView').style.display = 'block';
    } else {
      document.getElementById('timerView').style.display = 'block';
      document.getElementById('stopwatchView').style.display = 'none';
      document.getElementById('customTimerPanel').style.display = timerMode === 'custom' ? 'block' : 'none';
      resetTimer();
    }
  });
});

document.getElementById('startPauseBtn').addEventListener('click', startPauseTimer);
document.getElementById('resetBtn').addEventListener('click', resetTimer);
document.getElementById('skipBtn').addEventListener('click', skipPhase);

function applyCustomTimer() {
  customStudyMins = parseInt(document.getElementById('customStudy').value) || 25;
  customBreakMins = parseInt(document.getElementById('customBreak').value) || 5;
  resetTimer();
  showToast(`Custom timer set: ${customStudyMins}m study / ${customBreakMins}m break`);
}

// Request notification permission
if(Notification && Notification.permission === 'default') Notification.requestPermission();

//STOPWATCH 

let swRunning = false, swTime = 0, swInterval = null, lapCount = 0;

function fmtSW(ms) {
  let s = Math.floor(ms/1000), h = Math.floor(s/3600);
  let m = Math.floor((s%3600)/60), ss = s%60;
  return (h?h+':':'')+(m<10?'0':'')+m+':'+(ss<10?'0':'')+ss;
}

document.getElementById('swStartPause').addEventListener('click', () => {
  if(swRunning) {
    clearInterval(swInterval); swRunning = false;
    document.getElementById('swStartPause').textContent = '▶';
  } else {
    swRunning = true;
    document.getElementById('swStartPause').textContent = '⏸';
    const start = Date.now() - swTime;
    swInterval = setInterval(() => {
      swTime = Date.now() - start;
      document.getElementById('stopwatchDisplay').textContent = fmtSW(swTime);
    }, 100);
  }
});

document.getElementById('swReset').addEventListener('click', () => {
  clearInterval(swInterval); swRunning = false; swTime = 0; lapCount = 0;
  document.getElementById('stopwatchDisplay').textContent = '00:00:00';
  document.getElementById('swStartPause').textContent = '▶';
  document.getElementById('lapList').innerHTML = '';
});

document.getElementById('swLap').addEventListener('click', () => {
  if(!swTime) return;
  lapCount++;
  const el = document.createElement('div');
  el.className = 'session-item';
  el.innerHTML = `<span>Lap ${lapCount}</span><span class="s-time">${fmtSW(swTime)}</span>`;
  document.getElementById('lapList').prepend(el);
});

//TASKS

let taskFilter = 'all';

function getTasks() { return S.get('tasks') || []; }
function saveTasks(tasks) { S.set('tasks', tasks); }

function addTask() {
  const name = document.getElementById('taskNameInput').value.trim();
  if(!name) return;
  const task = {
    id: Date.now(),
    name,
    category: document.getElementById('taskCategory').value,
    priority: document.getElementById('taskPriority').value,
    done: false,
    created: new Date().toLocaleString(),
    completedAt: null,
  };
  const tasks = getTasks();
  tasks.unshift(task);
  saveTasks(tasks);
  document.getElementById('taskNameInput').value = '';
  renderTasks();
  beep(440, 0.1);
  showToast('✅ Task added!');
}

document.getElementById('taskNameInput').addEventListener('keydown', e => { if(e.key === 'Enter') addTask(); });

function toggleTask(id) {
  const tasks = getTasks();
  const t = tasks.find(t => t.id === id);
  if(!t) return;
  t.done = !t.done;
  t.completedAt = t.done ? new Date().toLocaleString() : null;
  saveTasks(tasks);
  if(t.done) {
    // Track completed tasks
    const ct = S.get('completedTasks') || 0;
    S.set('completedTasks', ct + 1);
    // Category tracker
    const cats = S.get('taskCategories') || {};
    cats[t.category] = (cats[t.category] || 0) + 1;
    S.set('taskCategories', cats);
    beep(660, 0.2);
    showToast('🎉 Task completed!');
  }
  renderTasks();
}

function deleteTask(id) {
  let tasks = getTasks().filter(t => t.id !== id);
  saveTasks(tasks);
  renderTasks();
}

function renderTasks() {
  let tasks = getTasks();
  if(taskFilter === 'pending') tasks = tasks.filter(t => !t.done);
  else if(taskFilter === 'done') tasks = tasks.filter(t => t.done);
  else if(['study','coding','revision','personal'].includes(taskFilter)) tasks = tasks.filter(t => t.category === taskFilter);
  else if(taskFilter === 'high') tasks = tasks.filter(t => t.priority === 'high');

  const el = document.getElementById('taskListContainer');
  if(!tasks.length) { el.innerHTML = '<div class="empty-state"><div class="em-icon">📋</div>No tasks found</div>'; }
  else {
    el.innerHTML = tasks.map(t => `
      <div class="task-item ${t.done?'done':''}">
        <div class="task-checkbox ${t.done?'checked':''}" onclick="toggleTask(${t.id})"></div>
        <div class="task-body">
          <div class="task-name">${t.name}</div>
          <div class="task-meta">
            <span class="tag ${t.category}">${catLabel(t.category)}</span>
            <span class="tag ${t.priority}">${priLabel(t.priority)}</span>
          </div>
          ${t.done && t.completedAt ? `<div class="task-done-time">✔ Completed: ${t.completedAt}</div>` : `<div class="task-done-time">Added: ${t.created}</div>`}
        </div>
        <button class="task-del" onclick="deleteTask(${t.id})">🗑</button>
      </div>`).join('');
  }

  // History
  const done = getTasks().filter(t => t.done);
  const hist = document.getElementById('taskHistoryContainer');
  if(!done.length) { hist.innerHTML = '<div class="empty-state"><div class="em-icon">✨</div>Complete tasks to see history</div>'; }
  else {
    hist.innerHTML = done.map(t => `
      <div class="session-item">
        <div>
          <div>${t.name}</div>
          <div class="s-date"><span class="tag ${t.category}" style="font-size:9px">${catLabel(t.category)}</span></div>
        </div>
        <div style="text-align:right">
          <div class="s-time">✔ Done</div>
          <div class="s-date">${t.completedAt || ''}</div>
        </div>
      </div>`).join('');
  }
}

function catLabel(c) { return {study:'📚 Study',coding:'💻 Coding',revision:'🔁 Revision',personal:'🌱 Personal'}[c]||c; }
function priLabel(p) { return {high:'🔴 High',medium:'🟡 Medium',low:'🟢 Low'}[p]||p; }

document.querySelectorAll('.filter-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    taskFilter = chip.dataset.filter;
    renderTasks();
  });
});

//WEEKLY TARGET

function saveWeeklyTarget() {
  const t = parseInt(document.getElementById('weeklyTargetInput').value) || 40;
  S.set('weeklyTarget', t);
  refreshWeekly();
  showToast(`🎯 Weekly target set: ${t} hours`);
}

function getWeekDates() {
  const dates = [];
  const now = new Date();
  const day = now.getDay(); // 0=Sun
  const mon = new Date(now); mon.setDate(now.getDate() - (day === 0 ? 6 : day-1));
  for(let i=0;i<7;i++) {
    const d = new Date(mon); d.setDate(mon.getDate()+i);
    dates.push(d.toISOString().split('T')[0]);
  }
  return dates;
}

function refreshWeekly() {
  const target = S.get('weeklyTarget') || 40;
  document.getElementById('weeklyTargetInput').value = target;
  const daily = S.get('dailyStudy') || {};
  const weekDates = getWeekDates();
  let totalSecs = 0;
  weekDates.forEach(d => { totalSecs += (daily[d] || 0); });
  const targetSecs = target * 3600;
  const pct = Math.min(100, Math.round(totalSecs/targetSecs*100));
  document.getElementById('weeklyDone').textContent = fmtHM(totalSecs);
  document.getElementById('weeklyBarFill').style.width = pct+'%';
  document.getElementById('weeklyPercText').textContent = pct+'% completed';
  const remain = Math.max(0, targetSecs - totalSecs);
  document.getElementById('weeklyRemain').textContent = fmtHM(remain)+' remaining';

  // Day bars
  const dayNames = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const todayStr = today();
  const maxSecs = Math.max(...weekDates.map(d => daily[d]||0), 1);
  document.getElementById('dayBars').innerHTML = weekDates.map((d,i) => {
    const secs = daily[d] || 0;
    const h = Math.max(4, Math.round((secs/maxSecs)*100));
    const isToday = d === todayStr;
    return `<div class="day-bar-wrap">
      <div style="font-size:10px;color:var(--text3);margin-bottom:2px">${fmtHM(secs)}</div>
      <div class="day-bar-outer"><div class="day-bar-inner ${isToday?'today':''}" style="height:${h}%"></div></div>
      <div class="day-label ${isToday?'':''}' style="${isToday?'color:var(--accent3)':''}">${dayNames[i]}</div>
    </div>`;
  }).join('');
}

//STREAK

function updateStreak() {
  const daily = S.get('dailyStudy') || {};
  const studiedDays = Object.keys(daily).filter(d => daily[d] > 0).sort();
  let streak = 0;
  const t = new Date();
  for(let i=0;;i++) {
    const d = new Date(t); d.setDate(t.getDate()-i);
    const key = d.toISOString().split('T')[0];
    if(daily[key] && daily[key] > 0) { streak++; } else { break; }
  }
  S.set('streak', streak);
  document.getElementById('sideStreak').textContent = streak;
  return streak;
}

//PROGRESS

function refreshProgress() {
  const daily = S.get('dailyStudy') || {};
  const total = Object.values(daily).reduce((a,b)=>a+b,0);
  const sessions = S.get('sessions') || [];
  const completed = S.get('completedTasks') || 0;
  document.getElementById('progTotalTime').textContent = fmtHM(total);
  document.getElementById('progTotalSessions').textContent = sessions.length;
  document.getElementById('progTotalTasks').textContent = completed;

  // Heatmap (28 days)
  const cells = [];
  const maxVal = Math.max(...Object.values(daily), 1);
  for(let i=27;i>=0;i--) {
    const d = new Date(); d.setDate(d.getDate()-i);
    const key = d.toISOString().split('T')[0];
    const val = daily[key] || 0;
    let lvl = '';
    if(val > 0) { const p = val/maxVal; lvl = p>0.75?'l4':p>0.5?'l3':p>0.25?'l2':'l1'; }
    cells.push(`<div class="heat-cell ${lvl}" title="${key}: ${fmtHM(val)}"></div>`);
  }
  document.getElementById('heatmap').innerHTML = cells.join('');

  // Category breakdown
  const cats = S.get('taskCategories') || {};
  const catNames = {study:'📚 Study',coding:'💻 Coding',revision:'🔁 Revision',personal:'🌱 Personal'};
  const catColors = {study:'var(--accent)',coding:'var(--accent3)',revision:'var(--accent4)',personal:'var(--accent2)'};
  const total2 = Object.values(cats).reduce((a,b)=>a+b,0)||1;
  document.getElementById('categoryBreakdown').innerHTML = Object.entries(cats).map(([cat,cnt]) => `
    <div style="margin-bottom:12px">
      <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:5px">
        <span>${catNames[cat]||cat}</span><span style="color:var(--text3)">${cnt} tasks</span>
      </div>
      <div style="height:8px;background:var(--surface2);border-radius:4px;overflow:hidden">
        <div style="height:100%;width:${Math.round(cnt/total2*100)}%;background:${catColors[cat]||'var(--accent)'};border-radius:4px;transition:width 0.5s"></div>
      </div>
    </div>`).join('') || '<div class="empty-state"><div class="em-icon">📊</div>Complete tasks to see breakdown</div>';
}

//DASHBOARD

function refreshDashboard() {
  const now = new Date();
  const h = now.getHours();
  const greet = h<12?'morning':h<17?'afternoon':'evening';
  document.getElementById('greeting').textContent = greet;
  document.getElementById('dashDate').textContent = now.toLocaleDateString('en-IN', {weekday:'long',year:'numeric',month:'long',day:'numeric'});

  const daily = S.get('dailyStudy') || {};
  document.getElementById('dashTodayHours').textContent = fmtHM(daily[today()]||0);
  document.getElementById('dashSessions').textContent = (S.get('sessions')||[]).filter(s=>s.date===today()).length;
  document.getElementById('dashTasks').textContent = S.get('completedTasks')||0;

  const target = S.get('weeklyTarget')||40;
  const weekDates = getWeekDates();
  let weekSecs = 0;
  weekDates.forEach(d => weekSecs += (daily[d]||0));
  const pct = Math.min(100,Math.round(weekSecs/(target*3600)*100));
  document.getElementById('dashWeekDone').textContent = fmtHM(weekSecs);
  document.getElementById('dashWeekTarget').textContent = target+'h';
  document.getElementById('dashWeekBar').style.width = pct+'%';

  const streak = updateStreak();
  document.getElementById('dashStreak').textContent = streak;

  // Task preview
  const tasks = getTasks().filter(t=>!t.done).slice(0,4);
  const el = document.getElementById('dashTaskPreview');
  if(!tasks.length) el.innerHTML = '<div class="empty-state"><div class="em-icon">✨</div>All tasks done!</div>';
  else el.innerHTML = tasks.map(t => `
    <div class="plan-item">
      <div class="plan-checkbox ${t.done?'checked':''}" onclick="toggleTask(${t.id});refreshDashboard()"></div>
      <div class="plan-text">${t.name} <span class="tag ${t.priority}" style="font-size:9px;margin-left:4px">${priLabel(t.priority)}</span></div>
    </div>`).join('');
}

// PLANNER

function addPlanItem(type) {
  const inputs = {daily:'dailyPlanInput',weekly:'weeklyPlanInput',goals:'goalInput'};
  const lists = {daily:'dailyPlanList',weekly:'weeklyPlanList',goals:'goalsList'};
  const input = document.getElementById(inputs[type]);
  const text = input.value.trim();
  if(!text) return;
  const plans = S.get('plans_'+type) || [];
  plans.push({id:Date.now(), text, done:false});
  S.set('plans_'+type, plans);
  input.value = '';
  renderPlanList(type);
}

function togglePlan(type, id) {
  const plans = S.get('plans_'+type) || [];
  const p = plans.find(p=>p.id===id);
  if(p) p.done = !p.done;
  S.set('plans_'+type, plans);
  renderPlanList(type);
}

function deletePlan(type, id) {
  const plans = (S.get('plans_'+type)||[]).filter(p=>p.id!==id);
  S.set('plans_'+type, plans);
  renderPlanList(type);
}

function renderPlanList(type) {
  const lists = {daily:'dailyPlanList',weekly:'weeklyPlanList',goals:'goalsList'};
  const plans = S.get('plans_'+type) || [];
  const el = document.getElementById(lists[type]);
  if(!plans.length) { el.innerHTML = '<div class="empty-state"><div class="em-icon">📝</div>Nothing planned yet</div>'; return; }
  el.innerHTML = plans.map(p => `
    <div class="plan-item ${p.done?'done':''}">
      <div class="plan-checkbox ${p.done?'checked':''}" onclick="togglePlan('${type}',${p.id})"></div>
      <div class="plan-text">${p.text}</div>
      <button class="plan-del" onclick="deletePlan('${type}',${p.id})">🗑</button>
    </div>`).join('');
}

function saveNotes() {
  S.set('notes', document.getElementById('notesArea').value);
  showToast('📝 Notes saved!');
}

// Planner tabs
document.querySelectorAll('.plan-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.plan-tab').forEach(t=>t.classList.remove('active'));
    document.querySelectorAll('.planner-content').forEach(c=>c.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('ptab-'+tab.dataset.ptab).classList.add('active');
  });
});

// Planner input Enter
['dailyPlanInput','weeklyPlanInput','goalInput'].forEach((id,i) => {
  const types = ['daily','weekly','goals'];
  document.getElementById(id).addEventListener('keydown', e => { if(e.key==='Enter') addPlanItem(types[i]); });
});

// INIT

updateTimerDisplay();
renderSessionLog();
renderTasks();
refreshDashboard();
['daily','weekly','goals'].forEach(t => renderPlanList(t));
const savedNotes = S.get('notes');
if(savedNotes) document.getElementById('notesArea').value = savedNotes;
const savedTarget = S.get('weeklyTarget');
if(savedTarget) document.getElementById('weeklyTargetInput').value = savedTarget;