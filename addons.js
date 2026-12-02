/* === 1. AI ASSISTANT (รองรับ OpenRouter, Groq, Gemini + ปุ่มลงตารางอัตโนมัติ) === */
window.sendChat = async function(e) {
  e.preventDefault();
  const input = document.getElementById('chatInput');
  const q = input.value.trim();
  if (!q) return;
  input.value = '';

  const box = document.getElementById('chatMsgs');
  box.innerHTML += `<div class="msg-user">${q}</div>`;

  const today = todayStr();
  const freeToday = getFreeSlotsForDate(today).map(([s, e]) => `${minsToTime(s)}-${minsToTime(e)}`).join(', ');
  const pending = currentUser.items.filter(i => !i.done).map(i => `${i.name} (${i.date || 'ทุกสัปดาห์'} ${i.start}-${i.end})`).join('; ');
  const contextStr = `ผู้ใช้: ${currentUser.name}, แต้ม: ${currentUser.points}, HP: ${currentUser.hp}%, เวลาว่างวันนี้: ${freeToday || 'ไม่มี'}, งานค้าง: ${pending || 'ไม่มี'}`;

  const apiKey = currentUser.settings.apiKey;
  if (!apiKey) {
    box.innerHTML += `<div class="msg-ai">ข้อมูลปัจจุบัน:\n• เวลาว่างวันนี้: ${freeToday || 'เต็มทั้งวัน'}\n• งานค้าง: ${pending || 'ไม่มี'}\n(ใส่ API Key ในตั้งค่าเพื่อคุยกับ AI)</div>`;
    box.scrollTop = box.scrollHeight;
    return;
  }

  const msgId = 'ai_' + Date.now();
  box.innerHTML += `<div class="msg-ai" id="${msgId}">กำลังวิเคราะห์ตาราง...</div>`;
  box.scrollTop = box.scrollHeight;

  const sysPrompt = `คุณคือโค้ชวินัยส่วนตัว ตอบกระชับ ตรงประเด็น อ้างอิงข้อมูล: [${contextStr}] หากแนะนำเวลาอ่านหนังสือหรือทำงาน ให้ระบุช่วงเวลาเป็นรูปแบบ HH:MM-HH:MM เสมอ`;

  try {
    let ans = '';
    if (apiKey.startsWith('sk-or-')) {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
        body: JSON.stringify({ model: 'openrouter/free', messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: q }] })
      });
      const data = await res.json();
      ans = data?.choices?.[0]?.message?.content || `OpenRouter Error: ${data?.error?.message || 'เชื่อมต่อไม่ได้'}`;
    } else if (apiKey.startsWith('gsk_')) {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
        body: JSON.stringify({ model: 'llama-3.3-70b-versatile', messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: q }] })
      });
      const data = await res.json();
      ans = data?.choices?.[0]?.message?.content || `Groq Error: ${data?.error?.message || 'เชื่อมต่อไม่ได้'}`;
    } else {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: `${sysPrompt}\nคำถาม: ${q}` }] }] })
      });
      const data = await res.json();
      ans = data?.candidates?.[0]?.content?.parts?.[0]?.text || `Gemini Error: ${data?.error?.message || 'เชื่อมต่อไม่ได้'}`;
    }

    const el = document.getElementById(msgId);
    el.textContent = ans;

    // ตรวจจับช่วงเวลา HH:MM-HH:MM เพื่อสร้างปุ่มกดลงตารางให้อัตโนมัติ
    const timeMatch = ans.match(/(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})/);
    if (timeMatch) {
      const [, st, en] = timeMatch;
      const btn = document.createElement('button');
      btn.className = 'btn btn-primary btn-sm';
      btn.style.cssText = 'display:block; margin-top:8px;';
      btn.textContent = `+ ลงตารางอ่านหนังสือวันนี้ (${st}-${en})`;
      btn.onclick = () => {
        const hrs = Math.max(0.5, Number(((timeToMins(en) - timeToMins(st)) / 60).toFixed(1)));
        currentUser.items.push({ id: 'ai_' + Date.now(), type: 'read', name: 'อ่านหนังสือ (AI จัดให้)', date: todayStr(), start: st, end: en, hours: hrs, done: false });
        saveCurrentUser(); renderAll();
        btn.textContent = '✓ ลงตารางเรียบร้อย'; btn.disabled = true;
      };
      el.appendChild(btn);
    }
  } catch (err) {
    document.getElementById(msgId).textContent = `เครือข่ายขัดข้อง: ${err.message}`;
  }
  box.scrollTop = box.scrollHeight;
};

/* === 2. เอฟเฟกต์พลุฉลอง & มือถือสั่น (Confetti & Haptic) === */
window.fireConfetti = function() {
  if (navigator.vibrate) navigator.vibrate([60, 40, 100]);
  const colors = ['#10b981', '#3b82f6', '#f59e0b', '#ec4899'];
  for (let i = 0; i < 35; i++) {
    const p = document.createElement('div');
    p.style.cssText = `position:fixed;top:45%;left:50%;width:8px;height:8px;background:${colors[i % 4]};border-radius:50%;pointer-events:none;z-index:9999;transition:all 0.9s cubic-bezier(.15,.85,.35,1);`;
    document.body.appendChild(p);
    const angle = (Math.PI * 2 * i) / 35;
    const dist = 70 + Math.random() * 140;
    requestAnimationFrame(() => {
      p.style.transform = `translate(${Math.cos(angle) * dist}px, ${Math.sin(angle) * dist - 40}px) scale(0)`;
      p.style.opacity = '0';
    });
    setTimeout(() => p.remove(), 950);
  }
};

/* === 3. เสียงฝนตก & คลื่นสมาธิอ่านหนังสือ (Web Audio White Noise) === */
let rainCtx = null, rainNode = null, isRaining = false;
window.toggleFocusRain = function() {
  const btn = document.getElementById('rainToggleBtn');
  if (isRaining) {
    if (rainCtx) rainCtx.close();
    isRaining = false;
    if (btn) btn.textContent = 'เปิดเสียงฝนตกอ่านหนังสือ';
    return;
  }
  rainCtx = new (window.AudioContext || window.webkitAudioContext)();
  const bufSize = 2 * rainCtx.sampleRate;
  const noiseBuf = rainCtx.createBuffer(1, bufSize, rainCtx.sampleRate);
  const output = noiseBuf.getChannelData(0);
  let lastOut = 0.0;
  for (let i = 0; i < bufSize; i++) {
    const white = Math.random() * 2 - 1;
    output[i] = (lastOut + (0.02 * white)) / 1.02;
    lastOut = output[i];
    output[i] *= 0.18;
  }
  rainNode = rainCtx.createBufferSource();
  rainNode.buffer = noiseBuf;
  rainNode.loop = true;
  rainNode.connect(rainCtx.destination);
  rainNode.start(0);
  isRaining = true;
  if (btn) btn.textContent = 'ปิดเสียงฝนตก (กำลังเล่น...)';
};

/* === 4. ป้องกันกดเช็คชื่อซ้ำ + สแกนเตือนวิชาเสี่ยงติด F + สถิติรายสัปดาห์ === */
window.attendClass = function(id, attended) {
  const it = currentUser.items.find(i => i.id === id);
  if (!it) return;
  const today = todayStr();
  if (it.lastCheckedDate === today) return alert('คุณเช็คชื่อวิชานี้ของวันนี้ไปแล้ว!');

  it.lastCheckedDate = today;
  it.done = true;

  if (attended) {
    currentUser.points += 5;
    changeHp(5);
    fireConfetti();
    alert(`เช็คชื่อเข้าเรียน ${it.name} สำเร็จ! +5 แต้ม`);
  } else {
    if (navigator.vibrate) navigator.vibrate([250, 100, 250]);
    it.absentCount = (it.absentCount || 0) + 1;
    currentUser.points -= 10;
    changeHp(-15);
    const remain = it.maxAbs - it.absentCount;
    alert(`ขาดเรียน ${it.name}! โดนหัก -10 แต้ม (ขาดไปแล้ว ${it.absentCount}/${it.maxAbs} ครั้ง | เหลือโควตา ${Math.max(0, remain)} ครั้งก่อนหมดสิทธิ์สอบ!)`);
  }
  saveCurrentUser();
  renderAll();
};

window.renderDashboard = function() {
  const exEl = document.getElementById('examDisplay');
  if (currentUser.exam) {
    const diff = Math.ceil((new Date(currentUser.exam.date) - new Date(todayStr())) / 86400000);
    exEl.textContent = diff >= 0 ? `${currentUser.exam.name}: อีก ${diff} วัน (${currentUser.exam.date})` : `${currentUser.exam.name}: ผ่านไปแล้ว`;
  }

  // แทรกปุ่มเสียงฝนตก & แถบสแกนเตือนวิชาใกล้หมดสิทธิ์สอบ (F-Risk)
  let widgetBox = document.getElementById('addonWidgetBox');
  if (!widgetBox) {
    widgetBox = document.createElement('div');
    widgetBox.id = 'addonWidgetBox';
    widgetBox.style.cssText = 'margin-bottom:14px;';
    exEl.parentElement.after(widgetBox);
  }
  const riskyClasses = currentUser.items.filter(i => i.type === 'class' && (i.maxAbs - (i.absentCount || 0)) <= 1);
  const riskHtml = riskyClasses.length
    ? `<div style="background:rgba(239,68,68,0.15);border:1px solid #ef4444;color:#fca5a5;padding:10px;border-radius:10px;font-size:13px;margin-bottom:10px;">
        <strong>คำเตือนวิกฤตติด F:</strong> ${riskyClasses.map(c => `${c.name} (เหลือโควตาขาด ${Math.max(0, c.maxAbs - (c.absentCount || 0))} ครั้ง)`).join(', ')}
       </div>` : '';

    widgetBox.innerHTML = `${riskHtml}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <button id="rainToggleBtn" class="btn btn-sm" style="width:100%;background:#1e293b;border:1px solid #334155;color:#e2e8f0;padding:10px;" onclick="toggleFocusRain()">
        ${isRaining ? 'ปิดเสียงฝนตก (เล่นอยู่)' : 'เสียงฝนตกอ่านหนังสือ'}
      </button>
      <button id="openGridBtn" class="btn btn-sm" style="width:100%;background:#064e3b;border:1px solid #10b981;color:#6ee7b7;padding:10px;font-weight:bold;" onclick="openTimetableGrid()">
        ตารางเรียน (Grid)
      </button>
    </div>`;

  const today = todayStr();
  const dow = new Date().getDay();
  const allItems = currentUser.items;
  const doneCount = allItems.filter(i => i.type === 'class' ? i.lastCheckedDate === today : i.done).length;
  const pct = allItems.length ? Math.round((doneCount / allItems.length) * 100) : 0;
  document.getElementById('weeklyPctText').textContent = `${pct}%`;
  document.getElementById('weeklyPctBar').style.width = `${pct}%`;
  document.getElementById('weeklyCountText').textContent = `ทำสำเร็จ ${doneCount} / ${allItems.length} รายการ`;

  const todayItems = currentUser.items.filter(i => (i.type === 'class' ? Number(i.day) === dow : i.date === today));
  const listEl = document.getElementById('todayList');
  if (!todayItems.length) {
    listEl.innerHTML = '<div style="color:var(--muted); font-size:13px;">วันนี้ยังไม่มีรายการที่ต้องทำ</div>';
    return;
  }

  listEl.innerHTML = todayItems.map(it => {
    const isCheckedToday = it.type === 'class' ? it.lastCheckedDate === today : it.done;
    const statusBadge = isCheckedToday
      ? `<span class="badge badge-ok">เช็คชื่อ / เสร็จแล้ว</span>`
      : `<span class="badge badge-warn">คำเตือน: หากไม่ทำรายการนี้ จะถูกหัก -15 แต้ม</span>`;

    return `
      <div class="item-row">
        <div>
          <div class="flex-center" style="margin-bottom:4px;">
            <strong>${it.code ? `[${it.code}] ` : ''}${it.name}</strong>
            <span style="font-size:12px; color:var(--muted);">(${it.start} - ${it.end} | ${it.hours} ชม.)</span>
          </div>
          ${statusBadge}
        </div>
        <div class="flex-center">
          ${it.type === 'class' && !isCheckedToday ? `
            <button class="btn btn-ok btn-sm" onclick="attendClass('${it.id}', true)">เข้าเรียน (+5)</button>
            <button class="btn btn-danger btn-sm" onclick="attendClass('${it.id}', false)">ขาดเรียน</button>
          ` : (it.type !== 'class' && !isCheckedToday ? `
            <button class="btn btn-primary btn-sm" onclick="startFocusTimer('${it.id}')">เริ่มจับเวลา</button>
            <button class="btn btn-sm" onclick="useSkipPass('${it.id}')">ใช้ Skip Pass</button>
          ` : '')}
        </div>
      </div>`;
  }).join('');
};

if (currentUser) renderAll();
/* === 5. ตารางเรียนแบบตาราง (WEEKLY TIMETABLE GRID) === */
window.openTimetableGrid = function() {
  let modal = document.getElementById('timetableGridModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'timetableGridModal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,23,0.92);z-index:9998;display:flex;flex-direction:column;padding:14px;overflow:hidden;';
    document.body.appendChild(modal);
  }

  const days = [
    { d: 1, name: 'จันทร์' },
    { d: 2, name: 'อังคาร' },
    { d: 3, name: 'พุธ' },
    { d: 4, name: 'พฤหัสฯ' },
    { d: 5, name: 'ศุกร์' },
    { d: 6, name: 'เสาร์' },
    { d: 0, name: 'อาทิตย์' }
  ];
  const hours = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
  const todayDow = new Date().getDay();
  const classes = (currentUser?.items || []).filter(i => i.type === 'class');

  const headerCells = hours.map(h =>
    `<th style="min-width:68px;padding:8px 4px;border:1px solid #334155;background:#0f172a;color:#94a3b8;font-size:11px;text-align:center;">${String(h).padStart(2,'0')}:00</th>`
  ).join('');

  const rowsHtml = days.map(dayObj => {
    const isToday = dayObj.d === todayDow;
    const dayClasses = classes.filter(c => Number(c.day) === dayObj.d);
    let cells = '';
    let skipUntil = 0;

    hours.forEach(h => {
      if (h < skipUntil) return;
      const found = dayClasses.find(c => {
        const startH = Math.floor(timeToMins(c.start) / 60);
        return startH === h;
      });

      if (found) {
        const startH = Math.floor(timeToMins(found.start) / 60);
        const endM = timeToMins(found.end);
        const endH = Math.ceil(endM / 60);
        const span = Math.max(1, Math.min(endH - startH, 20 - h));
        skipUntil = h + span;

        const remain = found.maxAbs - (found.absentCount || 0);
        const isRisk = remain <= 1;
        const bg = isRisk ? 'rgba(239,68,68,0.22)' : 'rgba(16,185,129,0.18)';
        const border = isRisk ? '#ef4444' : '#10b981';

        cells += `<td colspan="${span}" onclick="inspectGridClass('${found.id}')" style="padding:6px;border:1px solid #334155;background:${bg};border-left:3px solid ${border};cursor:pointer;vertical-align:top;">
          <div style="font-size:11px;font-weight:bold;color:#fff;line-height:1.25;">${found.code ? `[${found.code}] ` : ''}${found.name}</div>
          <div style="font-size:10px;color:#cbd5e1;margin-top:3px;">${found.start}-${found.end}</div>
        </td>`;
      } else {
        cells += `<td style="border:1px solid #1e293b;background:${isToday ? 'rgba(16,185,129,0.04)' : 'transparent'};"></td>`;
      }
    });

    return `<tr>
      <th style="position:sticky;left:0;z-index:2;min-width:62px;padding:10px 6px;border:1px solid #334155;background:${isToday ? '#064e3b' : '#0f172a'};color:${isToday ? '#34d399' : '#e2e8f0'};font-size:12px;text-align:center;">
        ${dayObj.name}${isToday ? '<div style="font-size:9px;color:#6ee7b7;">(วันนี้)</div>' : ''}
      </th>
      ${cells}
    </tr>`;
  }).join('');

  modal.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
      <div>
        <strong style="font-size:16px;color:#10b981;">ตารางเรียนรายสัปดาห์</strong>
        <div style="font-size:11px;color:#94a3b8;">เลื่อนซ้าย-ขวาเพื่อดูช่วงเวลา • แตะที่วิชาเพื่อดูโควตาขาดเรียน</div>
      </div>
      <button onclick="document.getElementById('timetableGridModal').style.display='none'" style="background:#ef4444;color:#fff;border:none;padding:6px 12px;border-radius:8px;font-weight:bold;cursor:pointer;">ปิด</button>
    </div>
    <div style="flex:1;overflow:auto;border:1px solid #334155;border-radius:10px;background:#020617;">
      <table style="border-collapse:collapse;width:100%;min-width:860px;">
        <thead>
          <tr>
            <th style="position:sticky;left:0;top:0;z-index:3;background:#0f172a;border:1px solid #334155;padding:8px;color:#10b981;font-size:12px;">วัน / เวลา</th>
            ${headerCells}
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
    <div id="gridClassDetail" style="margin-top:10px;padding:10px;border-radius:10px;background:#0f172a;border:1px solid #334155;font-size:12px;color:#cbd5e1;">
      แตะที่ช่องรายวิชาในตารางเพื่อดูรายละเอียดและสถานะการเช็คชื่อ
    </div>
  `;
  modal.style.display = 'flex';
};

window.inspectGridClass = function(id) {
  const c = currentUser.items.find(i => i.id === id);
  const box = document.getElementById('gridClassDetail');
  if (!c || !box) return;
  const remain = Math.max(0, c.maxAbs - (c.absentCount || 0));
  const isToday = Number(c.day) === new Date().getDay();
  const checked = c.lastCheckedDate === todayStr();

  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
      <div>
        <strong style="color:#fff;font-size:13px;">${c.code ? `[${c.code}] ` : ''}${c.name}</strong>
        <div style="color:#94a3b8;margin-top:2px;">เวลา ${c.start} - ${c.end} (${c.hours} ชม.) | ขาดแล้ว ${c.absentCount || 0}/${c.maxAbs} ครั้ง (เหลือ ${remain} ครั้ง)</div>
      </div>
      ${isToday && !checked ? `
        <div style="display:flex;gap:6px;">
          <button class="btn btn-ok btn-sm" onclick="attendClass('${c.id}', true); openTimetableGrid();">เข้าเรียน (+5)</button>
          <button class="btn btn-danger btn-sm" onclick="attendClass('${c.id}', false); openTimetableGrid();">ขาดเรียน</button>
        </div>` : (checked ? `<span class="badge badge-ok">เช็คชื่อวันนี้แล้ว</span>` : '')}
    </div>
  `;
};

// แทรกปุ่มเปิดตารางเรียนข้างปุ่มเสียงฝนตกอัตโนมัติ
const _origRenderDashboard = window.renderDashboard;
window.renderDashboard = function() {
  _origRenderDashboard();
  const widgetBox = document.getElementById('addonWidgetBox');
  const rainBtn = document.getElementById('rainToggleBtn');
  if (widgetBox && rainBtn && !document.getElementById('openGridBtn')) {
    const row = document.createElement('div');
    row.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px;';
    rainBtn.style.width = '100%';
    rainBtn.parentNode.insertBefore(row, rainBtn);
    row.appendChild(rainBtn);

    const gridBtn = document.createElement('button');
    gridBtn.id = 'openGridBtn';
    gridBtn.className = 'btn btn-sm';
    gridBtn.style.cssText = 'width:100%;background:#064e3b;border:1px solid #10b981;color:#6ee7b7;padding:10px;font-weight:bold;';
    gridBtn.textContent = 'ตารางเรียน (Grid)';
    gridBtn.onclick = openTimetableGrid;
    row.appendChild(gridBtn);
  }
};
if (currentUser) renderAll();

/* === 6. หน้าไบโอ & รูปโปรไฟล์ (PROFILE BIO & AVATAR) === */
window.openBioModal = function() {
  let modal = document.getElementById('bioProfileModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'bioProfileModal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,23,0.92);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;';
    document.body.appendChild(modal);
  }

  const bio = currentUser.bioData || { quote: 'วินัยสร้างอิสระ เป้าหมายคือเกรดนิยม', major: 'สาขาการบัญชี', goal: 'ไม่ติด F และเก็บ A ให้ได้มากที่สุด' };
  const avatarSrc = currentUser.avatar || '';
  const totalClasses = (currentUser.items || []).filter(i => i.type === 'class').length;
  const totalDone = (currentUser.items || []).filter(i => i.done).length;

  modal.innerHTML = `
    <div style="background:#0f172a;border:1px solid #334155;border-radius:16px;width:100%;max-width:400px;padding:20px;color:#fff;position:relative;max-height:90vh;overflow-y:auto;">
      <button onclick="document.getElementById('bioProfileModal').style.display='none'" style="position:absolute;top:14px;right:14px;background:#ef4444;color:#fff;border:none;border-radius:8px;padding:5px 10px;font-weight:bold;cursor:pointer;">ปิด</button>
      
      <div style="text-align:center;margin-bottom:16px;">
        <div style="position:relative;width:96px;height:96px;margin:0 auto 10px;">
          ${avatarSrc 
            ? `<img id="bioAvatarPreview" src="${avatarSrc}" style="width:96px;height:96px;border-radius:50%;object-fit:cover;border:3px solid #10b981;">`
            : `<div id="bioAvatarPreview" style="width:96px;height:96px;border-radius:50%;background:#064e3b;border:3px solid #10b981;display:flex;align-items:center;justify-content:center;font-size:32px;font-weight:bold;color:#34d399;">${(currentUser.name || 'U')[0]}</div>`
          }
          <label for="avatarUploadInput" style="position:absolute;bottom:0;right:0;background:#10b981;color:#020617;font-size:11px;font-weight:bold;padding:4px 8px;border-radius:99px;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,0.5);">เปลี่ยนรูป</label>
          <input type="file" id="avatarUploadInput" accept="image/*" style="display:none;" onchange="handleAvatarUpload(event)">
        </div>
        <h3 style="margin:0;font-size:18px;color:#fff;">${currentUser.name}</h3>
        <div style="font-size:12px;color:#34d399;margin-top:2px;">แต้มสะสม: ${currentUser.points} pts | HP: ${currentUser.hp}%</div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px;text-align:center;">
        <div style="background:#020617;border:1px solid #1e293b;padding:8px;border-radius:10px;">
          <div style="font-size:11px;color:#94a3b8;">วิชาที่ลงเรียน</div>
          <div style="font-size:16px;font-weight:bold;color:#10b981;">${totalClasses} วิชา</div>
        </div>
        <div style="background:#020617;border:1px solid #1e293b;padding:8px;border-radius:10px;">
          <div style="font-size:11px;color:#94a3b8;">ภารกิจที่สำเร็จ</div>
          <div style="font-size:16px;font-weight:bold;color:#3b82f6;">${totalDone} รายการ</div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:10px;font-size:13px;">
        <div>
          <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:4px;">คณะ / สาขา / ชั้นปี</label>
          <input id="bioMajorInput" type="text" value="${bio.major}" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;">
        </div>
        <div>
          <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:4px;">เป้าหมายเทอมนี้ (Goal)</label>
          <input id="bioGoalInput" type="text" value="${bio.goal}" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;">
        </div>
        <div>
          <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:4px;">ไบโอ / คติเตือนใจ (Bio)</label>
          <textarea id="bioQuoteInput" rows="2" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;resize:none;">${bio.quote}</textarea>
        </div>
        <button onclick="saveBioProfile()" style="background:#10b981;color:#020617;font-weight:bold;border:none;padding:10px;border-radius:10px;cursor:pointer;margin-top:4px;">บันทึกข้อมูลไบโอ</button>
      </div>
    </div>
  `;
  modal.style.display = 'flex';
};

window.handleAvatarUpload = function(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(ev) {
    const img = new Image();
    img.onload = function() {
      const canvas = document.createElement('canvas');
      const size = 250;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      currentUser.avatar = canvas.toDataURL('image/jpeg', 0.8);
      saveCurrentUser();
      openBioModal();
      renderAll();
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
};

window.saveBioProfile = function() {
  currentUser.bioData = {
    major: document.getElementById('bioMajorInput').value.trim(),
    goal: document.getElementById('bioGoalInput').value.trim(),
    quote: document.getElementById('bioQuoteInput').value.trim()
  };
  saveCurrentUser();
  renderAll();
  alert('บันทึกหน้าไบโอและโปรไฟล์เรียบร้อย!');
  document.getElementById('bioProfileModal').style.display = 'none';
};

// แสดงรูปโปรไฟล์ + ไบโอสั้นๆ บนการ์ดหน้าหลักอัตโนมัติ
const _prevRenderDashBio = window.renderDashboard;
window.renderDashboard = function() {
  _prevRenderDashBio();
  const hpBar = document.getElementById('hpBar') || document.querySelector('[style*="หลอดเลือดวินัย"]')?.parentElement;
  const profileCard = document.querySelector('.card') || document.getElementById('examDisplay')?.parentElement?.previousElementSibling;
  if (!profileCard) return;

  let headerBox = document.getElementById('bioMiniHeader');
  if (!headerBox) {
    headerBox = document.createElement('div');
    headerBox.id = 'bioMiniHeader';
    headerBox.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid #1e293b;';
    profileCard.insertBefore(headerBox, profileCard.firstChild);
  }

  const bio = currentUser.bioData || { quote: 'วินัยสร้างอิสระ เป้าหมายคือเกรดนิยม', major: 'สาขาการบัญชี' };
  const avatarHtml = currentUser.avatar
    ? `<img src="${currentUser.avatar}" style="width:46px;height:46px;border-radius:50%;object-fit:cover;border:2px solid #10b981;flex-shrink:0;">`
    : `<div style="width:46px;height:46px;border-radius:50%;background:#064e3b;border:2px solid #10b981;display:flex;align-items:center;justify-content:center;font-weight:bold;color:#34d399;flex-shrink:0;">${(currentUser.name || 'U')[0]}</div>`;

  headerBox.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;min-width:0;">
      ${avatarHtml}
      <div style="min-width:0;">
        <div style="font-size:11px;color:#34d399;font-weight:bold;">${bio.major || 'นักสู้ชีวิต'}</div>
        <div style="font-size:12px;color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">"${bio.quote || 'กดแก้ไขไบโอเพื่อเพิ่มคติเตือนใจ'}"</div>
      </div>
    </div>
    <button onclick="openBioModal()" class="btn btn-sm" style="background:#1e293b;border:1px solid #334155;color:#e2e8f0;flex-shrink:0;">หน้าไบโอ</button>
  `;
};
if (currentUser) renderAll();
