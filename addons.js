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

// แสดงรูปโปรไฟล์ + ไบโอสั้นๆ บนหน้าหลักอัตโนมัติ (เกาะตำแหน่งจาก widgetBox ชัวร์ 100%)
function injectBioMiniHeader() {
  if (!currentUser) return;
  const widgetBox = document.getElementById('addonWidgetBox');
  if (!widgetBox) return;

  let headerBox = document.getElementById('bioMiniHeader');
  if (!headerBox) {
    headerBox = document.createElement('div');
    headerBox.id = 'bioMiniHeader';
    headerBox.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;padding:10px 12px;border-radius:12px;background:#0f172a;border:1px solid #1e293b;';
    widgetBox.parentNode.insertBefore(headerBox, widgetBox);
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
    <button onclick="openBioModal()" class="btn btn-sm" style="background:#10b981;color:#020617;font-weight:bold;flex-shrink:0;">หน้าไบโอ</button>
  `;
}

const _prevRenderDashBio = window.renderDashboard;
window.renderDashboard = function() {
  if (_prevRenderDashBio) _prevRenderDashBio();
  injectBioMiniHeader();
};
if (currentUser) injectBioMiniHeader();
/* === 7. เครื่องเล่นเพลงลอยแบบแคปซูลหุบ-กางได้ (FLOATING COLLAPSIBLE MUSIC PILL) === */
window.localPlaylist = [];
window.currentTrackIdx = 0;
window.localAudio = new Audio();
window.isMusicExpanded = false;

// เพิ่ม CSS แอนิเมชันแผ่นเสียงหมุน + ชื่อเพลงเลื่อน
(function injectMusicPillStyles() {
  if (document.getElementById('musicPillStyles')) return;
  const st = document.createElement('style');
  st.id = 'musicPillStyles';
  st.textContent = `
    @keyframes spinDisc { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
    @keyframes marqueeText { 0% { transform: translateX(0%); } 100% { transform: translateX(-50%); } }
    .disc-spinning { animation: spinDisc 6s linear infinite; }
    .disc-paused { animation-play-state: paused; }
    .music-marquee-wrap { overflow: hidden; white-space: nowrap; width: 105px; mask-image: linear-gradient(90deg, #000 80%, transparent); }
    .music-marquee-inner { display: inline-block; padding-right: 24px; }
    .music-marquee-active { animation: marqueeText 7s linear infinite; }
  `;
  document.head.appendChild(st);
})();

window.localAudio.addEventListener('ended', () => {
  if (document.getElementById('musicLoopChk')?.checked) {
    window.localAudio.currentTime = 0;
    window.localAudio.play();
  } else {
    nextLocalTrack();
  }
});

window.localAudio.addEventListener('timeupdate', () => {
  const seek = document.getElementById('musicSeekBar');
  const timeLbl = document.getElementById('musicTimeLbl');
  if (seek && window.localAudio.duration) {
    seek.value = (window.localAudio.currentTime / window.localAudio.duration) * 100;
  }
  if (timeLbl && window.localAudio.duration) {
    const curM = Math.floor(window.localAudio.currentTime / 60);
    const curS = String(Math.floor(window.localAudio.currentTime % 60)).padStart(2, '0');
    const durM = Math.floor(window.localAudio.duration / 60);
    const durS = String(Math.floor(window.localAudio.duration % 60)).padStart(2, '0');
    timeLbl.textContent = `${curM}:${curS} / ${durM}:${durS}`;
  }
});

window.handleLocalMusicSelect = function(e) {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;
  window.localPlaylist.forEach(item => URL.revokeObjectURL(item.url));
  window.localPlaylist = files.map(f => ({
    name: f.name.replace(/\.[^/.]+$/, ''),
    url: URL.createObjectURL(f)
  }));
  window.currentTrackIdx = 0;
  playLocalTrack(0);
};

window.playLocalTrack = function(idx) {
  if (!window.localPlaylist.length) return;
  window.currentTrackIdx = (idx + window.localPlaylist.length) % window.localPlaylist.length;
  const track = window.localPlaylist[window.currentTrackIdx];
  window.localAudio.src = track.url;
  window.localAudio.play();
  if (typeof isRaining !== 'undefined' && isRaining && typeof toggleFocusRain === 'function') {
    toggleFocusRain();
  }
  updateMusicPillUI();
};

window.toggleLocalPlay = function(e) {
  if (e) e.stopPropagation();
  if (!window.localPlaylist.length) {
    window.isMusicExpanded = true;
    updateMusicPillUI();
    document.getElementById('localMusicInput')?.click();
    return;
  }
  if (window.localAudio.paused) {
    window.localAudio.play();
  } else {
    window.localAudio.pause();
  }
  updateMusicPillUI();
};

window.toggleMusicExpand = function(state) {
  window.isMusicExpanded = typeof state === 'boolean' ? state : !window.isMusicExpanded;
  updateMusicPillUI();
};

window.nextLocalTrack = function() {
  if (window.localPlaylist.length) playLocalTrack(window.currentTrackIdx + 1);
};

window.prevLocalTrack = function() {
  if (window.localPlaylist.length) playLocalTrack(window.currentTrackIdx - 1);
};

window.updateMusicPillUI = function() {
  const pill = document.getElementById('floatingMusicPill');
  const card = document.getElementById('floatingMusicCard');
  if (!pill || !card) return;

  const isPlaying = !window.localAudio.paused && window.localPlaylist.length > 0;
  const trackName = window.localPlaylist.length
    ? window.localPlaylist[window.currentTrackIdx].name
    : 'ยังไม่ได้เลือกเพลง';

  // สลับโหมดหุบ vs กาง
  pill.style.display = window.isMusicExpanded ? 'none' : 'flex';
  card.style.display = window.isMusicExpanded ? 'block' : 'none';

  // อัปเดตตัวหุบ (Mini Pill)
  const disc = document.getElementById('pillDiscVisual');
  const iconWrap = document.getElementById('pillPlayIcon');
  const pillTitle = document.getElementById('pillTrackTitle');

  if (disc) {
    disc.className = isPlaying ? 'disc-spinning' : 'disc-spinning disc-paused';
  }
  if (iconWrap) {
    iconWrap.innerHTML = isPlaying
      ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="#fff"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>'
      : '<svg width="14" height="14" viewBox="0 0 24 24" fill="#fff"><polygon points="6,4 20,12 6,20"/></svg>';
  }
  if (pillTitle) {
    if (trackName.length > 14 && isPlaying) {
      pillTitle.innerHTML = `<span class="music-marquee-inner music-marquee-active">${trackName} &nbsp;&bull;&nbsp; ${trackName}</span>`;
    } else {
      pillTitle.innerHTML = `<span class="music-marquee-inner">${trackName}</span>`;
    }
  }

  // อัปเดตตัวกาง (Expanded Card)
  const cardTitle = document.getElementById('cardTrackTitle');
  const cardPlayBtn = document.getElementById('cardPlayPauseBtn');
  if (cardTitle) {
    cardTitle.textContent = window.localPlaylist.length
      ? `${window.currentTrackIdx + 1}/${window.localPlaylist.length} : ${trackName}`
      : 'กดปุ่ม "เลือกเพลง" เพื่อเปิดไฟล์ในเครื่อง';
  }
  if (cardPlayBtn) {
    cardPlayBtn.textContent = isPlaying ? 'หยุด' : 'เล่น';
  }
};

function createFloatingMusicWidget() {
  if (document.getElementById('floatingMusicContainer')) return;

  const container = document.createElement('div');
  container.id = 'floatingMusicContainer';
  container.style.cssText = 'position:fixed;right:0;bottom:84px;z-index:9990;font-family:sans-serif;';

  container.innerHTML = `
    <input type="file" id="localMusicInput" accept="audio/*" multiple style="display:none;" onchange="handleLocalMusicSelect(event)">

    <!-- 1. โหมดหุบเป็นแคปซูลติดขอบขวา (เหมือน Reels) -->
    <div id="floatingMusicPill" style="display:flex;align-items:center;gap:10px;background:rgba(15,23,42,0.95);backdrop-filter:blur(8px);border:1px solid #334155;border-right:none;border-radius:999px 0 0 999px;padding:6px 12px 6px 7px;box-shadow:-4px 4px 16px rgba(0,0,0,0.5);">
      <!-- แผ่นเสียงกลม + ปุ่มเล่น/หยุดตรงกลาง -->
      <div onclick="toggleLocalPlay(event)" style="position:relative;width:38px;height:38px;border-radius:50%;cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center;">
        <div id="pillDiscVisual" style="position:absolute;inset:0;border-radius:50%;background:conic-gradient(#10b981,#064e3b,#34d399,#022c22,#10b981);border:2px solid #34d399;"></div>
        <div id="pillPlayIcon" style="position:relative;z-index:2;width:22px;height:22px;border-radius:50%;background:rgba(2,6,23,0.75);display:flex;align-items:center;justify-content:center;"></div>
      </div>

      <!-- ชื่อเพลง + ปุ่มดูเพลง -->
      <div onclick="toggleMusicExpand(true)" style="cursor:pointer;min-width:0;">
        <div id="pillTrackTitle" class="music-marquee-wrap" style="font-size:12px;font-weight:bold;color:#f8fafc;line-height:1.2;"></div>
        <div style="font-size:11px;color:#38bdf8;font-weight:bold;margin-top:2px;">ดูเพลง</div>
      </div>
    </div>

    <!-- 2. โหมดกางเต็มกล่องควบคุม -->
    <div id="floatingMusicCard" style="display:none;width:290px;margin-right:12px;background:#0f172a;border:1px solid #334155;border-radius:16px;padding:12px;box-shadow:0 10px 25px rgba(0,0,0,0.75);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <span style="font-size:11px;color:#10b981;font-weight:bold;">เครื่องเล่นเพลงในเครื่อง</span>
        <div style="display:flex;gap:6px;">
          <label for="localMusicInput" style="background:#064e3b;border:1px solid #10b981;color:#6ee7b7;font-size:11px;padding:3px 8px;border-radius:6px;cursor:pointer;font-weight:bold;">เลือกเพลง</label>
          <button onclick="toggleMusicExpand(false)" style="background:#1e293b;border:1px solid #334155;color:#cbd5e1;font-size:11px;padding:3px 8px;border-radius:6px;cursor:pointer;">หุบเก็บ</button>
        </div>
      </div>

      <div id="cardTrackTitle" style="font-size:12px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:6px;"></div>

      <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
        <input id="musicSeekBar" type="range" min="0" max="100" value="0" style="flex:1;accent-color:#10b981;height:4px;" oninput="if(window.localAudio.duration) window.localAudio.currentTime = (this.value/100)*window.localAudio.duration">
        <span id="musicTimeLbl" style="font-size:10px;color:#94a3b8;min-width:56px;text-align:right;">0:00 / 0:00</span>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;">
        <div style="display:flex;gap:5px;">
          <button onclick="prevLocalTrack()" style="background:#1e293b;border:1px solid #334155;color:#fff;font-size:11px;padding:5px 8px;border-radius:6px;cursor:pointer;">ก่อนหน้า</button>
          <button id="cardPlayPauseBtn" onclick="toggleLocalPlay()" style="background:#10b981;border:none;color:#020617;font-size:11px;font-weight:bold;padding:5px 12px;border-radius:6px;cursor:pointer;">เล่น</button>
          <button onclick="nextLocalTrack()" style="background:#1e293b;border:1px solid #334155;color:#fff;font-size:11px;padding:5px 8px;border-radius:6px;cursor:pointer;">ถัดไป</button>
        </div>
        <label style="font-size:11px;color:#94a3b8;display:flex;align-items:center;gap:4px;cursor:pointer;">
          <input id="musicLoopChk" type="checkbox" style="accent-color:#10b981;"> วนซ้ำ
        </label>
      </div>
    </div>
  `;

  document.body.appendChild(container);
  updateMusicPillUI();
}

createFloatingMusicWidget();
  /* === 8. ระบบเซิร์ฟเวอร์กลาง & แอดเพื่อนแบบเรียลไทม์ (FIREBASE CLOUD SYNC & REAL-TIME FRIENDS) === */
const FIREBASE_DB_URL = 'https://lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app';

// แปลงชื่อ ID ให้ปลอดภัยสำหรับใช้เป็น Key ใน Firebase
function safeCloudKey(str) {
  return encodeURIComponent(String(str || '').trim().toLowerCase()).replace(/\./g, '%2E');
}

// 1. บันทึกข้อมูลขึ้น Cloud อัตโนมัติทุกครั้งที่ saveCurrentUser() ทำงาน
const _origSaveCurrentUserCloud = window.saveCurrentUser;
window.saveCurrentUser = function() {
  if (_origSaveCurrentUserCloud) _origSaveCurrentUserCloud();
  if (!currentUser || !currentUser.id) return;

  const key = safeCloudKey(currentUser.id);
  const payload = {
    ...currentUser,
    lastSyncAt: new Date().toLocaleDateString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  };

  fetch(`${FIREBASE_DB_URL}/users/${key}.json`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }).catch(() => {});
};

// 2. เชื่อมระบบสมัครสมาชิก & ล็อกอินข้ามเครื่องเข้ากับ Firebase
(function hookCloudAuthSystem() {
  // จับปุ่มกด Login / Register บนหน้าล็อกอิน
  document.addEventListener('click', async function(e) {
    const btn = e.target.closest('button');
    if (!btn) return;
    const txt = btn.textContent || '';

    // กรณีกดปุ่มเข้าสู่ระบบ (Login)
    if (txt.includes('เข้าสู่ระบบ') || txt.includes('Login')) {
      const inputs = Array.from(document.querySelectorAll('input')).filter(i => i.offsetParent !== null && (i.type === 'text' || i.type === 'password'));
      if (inputs.length >= 2) {
        const rawId = inputs[0].value.trim();
        const rawPass = inputs[1].value.trim();
        if (!rawId || !rawPass) return;

        // เช็กในเครื่องก่อน ถ้าไม่มีให้ดึงจาก Cloud ทันที
        const localUsers = JSON.parse(localStorage.getItem('lf_users') || '{}');
        if (!localUsers[rawId]) {
          e.preventDefault();
          e.stopPropagation();
          const origLabel = btn.textContent;
          btn.textContent = 'กำลังตรวจสอบบน Cloud...';
          btn.disabled = true;

          try {
            const res = await fetch(`${FIREBASE_DB_URL}/users/${safeCloudKey(rawId)}.json`);
            const cloudUser = await res.json();
            if (cloudUser && cloudUser.password === rawPass) {
              localUsers[rawId] = cloudUser;
              localStorage.setItem('lf_users', JSON.stringify(localUsers));
              localStorage.setItem('lf_current_user', rawId);
              alert(`ดึงข้อมูลบัญชี "${cloudUser.name}" จาก Cloud สำเร็จ!`);
              location.reload();
              return;
            } else if (cloudUser) {
              alert('รหัสผ่านไม่ถูกต้อง (Cloud)');
            } else {
              alert('ไม่พบบัญชีนี้ทั้งในเครื่องและบน Cloud กรุณากดสมัครสมาชิกก่อน');
            }
          } catch (err) {
            alert('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์กลางได้ กรุณาเช็กอินเทอร์เน็ต');
          } finally {
            btn.textContent = origLabel;
            btn.disabled = false;
          }
        }
      }
    }
  }, true);

  // ซิงค์บัญชีที่ล็อกอินอยู่ปัจจุบันขึ้น Cloud ทันทีที่เปิดแอป
  if (typeof currentUser !== 'undefined' && currentUser && currentUser.id) {
    setTimeout(() => { window.saveCurrentUser(); }, 1000);
  }
})();

// 3. ค้นหาและแอดเพื่อนจากชื่อ ID หรือ ชื่อแสดงผล บน Cloud
window.searchAndAddCloudFriend = async function() {
  const inp = document.getElementById('cloudFriendSearchInput');
  const btn = document.getElementById('cloudFriendSearchBtn');
  const keyword = (inp?.value || '').trim().toLowerCase();
  if (!keyword) return alert('กรุณาพิมพ์ ID หรือ ชื่อของเพื่อนก่อนครับ');

  const origText = btn ? btn.textContent : 'ค้นหา & แอด';
  if (btn) { btn.textContent = 'กำลังค้นหา...'; btn.disabled = true; }

  try {
    const res = await fetch(`${FIREBASE_DB_URL}/users.json`);
    const allUsers = await res.json();
    if (!allUsers) {
      alert('ยังไม่มีข้อมูลผู้ใช้บนเซิร์ฟเวอร์กลาง');
      return;
    }

    const userList = Object.values(allUsers);
    const found = userList.find(u =>
      String(u.id || '').toLowerCase() === keyword ||
      String(u.name || '').toLowerCase() === keyword
    );

    if (!found) {
      alert(`ไม่พบผู้ใช้ที่ชื่อหรือ ID "${inp.value.trim()}" (ให้เพื่อนเปิดแอป 1 ครั้งเพื่อซิงค์ข้อมูลขึ้นระบบก่อน)`);
      return;
    }

    if (String(found.id).toLowerCase() === String(currentUser.id).toLowerCase()) {
      alert('ไม่สามารถแอดตัวเองเป็นเพื่อนได้ครับ');
      return;
    }

    if (!Array.isArray(currentUser.cloudFriends)) currentUser.cloudFriends = [];
    if (!currentUser.cloudFriends.includes(found.id)) {
      currentUser.cloudFriends.push(found.id);
      saveCurrentUser();
      alert(`เพิ่ม "${found.name}" (ID: ${found.id}) เป็นเพื่อนเรียบร้อย!`);
    } else {
      alert(`คุณเป็นเพื่อนกับ "${found.name}" อยู่แล้ว ระบบอัปเดตคะแนนล่าสุดให้แล้วครับ`);
    }

    if (inp) inp.value = '';
    renderFriendsModalContent();
  } catch (err) {
    alert('เกิดข้อผิดพลาดในการเชื่อมต่อ Cloud กรุณาลองใหม่อีกครั้ง');
  } finally {
    if (btn) { btn.textContent = origText; btn.disabled = false; }
  }
};

// 4. ลบเพื่อนออกจากรายการ
window.removeCloudFriend = function(friendId, friendName) {
  if (!confirm(`ต้องการลบ "${friendName}" ออกจากรายชื่อเพื่อนใช่ไหม?`)) return;
  currentUser.cloudFriends = (currentUser.cloudFriends || []).filter(id => id !== friendId);
  saveCurrentUser();
  renderFriendsModalContent();
};

// 5. เปิดหน้าต่างเพื่อน & ดึงคะแนนล่าสุดของเพื่อนทุกคนแบบเรียลไทม์
window.openFriendsModal = function() {
  let modal = document.getElementById('friendsSystemModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'friendsSystemModal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,23,0.92);z-index:9999;display:flex;align-items:center;justify-content:center;padding:14px;';
    document.body.appendChild(modal);
  }
  modal.style.display = 'flex';
  renderFriendsModalContent();
};

window.renderFriendsModalContent = async function() {
  const modal = document.getElementById('friendsSystemModal');
  if (!modal || !currentUser) return;

  const friendIds = Array.isArray(currentUser.cloudFriends) ? currentUser.cloudFriends : [];

  modal.innerHTML = `
    <div style="background:#0f172a;border:1px solid #334155;border-radius:16px;width:100%;max-width:420px;padding:16px;color:#fff;max-height:90vh;display:flex;flex-direction:column;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div>
          <strong style="font-size:16px;color:#10b981;">เพื่อน & อันดับ (Cloud Real-time)</strong>
          <div style="font-size:11px;color:#94a3b8;">ID ของคุณ: <strong style="color:#34d399;">${currentUser.id}</strong> (บอก ID นี้ให้เพื่อนแอดได้ทันที)</div>
        </div>
        <button onclick="document.getElementById('friendsSystemModal').style.display='none'" style="background:#ef4444;color:#fff;border:none;border-radius:8px;padding:5px 10px;font-weight:bold;cursor:pointer;">ปิด</button>
      </div>

      <!-- ช่องค้นหาและแอดเพื่อนด้วย ID หรือชื่อ -->
      <div style="background:#020617;border:1px solid #1e293b;border-radius:12px;padding:10px;margin-bottom:12px;">
        <div style="font-size:11px;color:#38bdf8;font-weight:bold;margin-bottom:6px;">แอดเพื่อนใหม่ (พิมพ์ ID หรือ ชื่อในแอปของเพื่อน)</div>
        <div style="display:flex;gap:6px;">
          <input id="cloudFriendSearchInput" type="text" placeholder="เช่น eggykhai หรือชื่อเพื่อน..." style="flex:1;background:#0f172a;border:1px solid #334155;color:#fff;font-size:12px;padding:8px 10px;border-radius:8px;">
          <button id="cloudFriendSearchBtn" onclick="searchAndAddCloudFriend()" style="background:#10b981;color:#020617;border:none;font-weight:bold;font-size:12px;padding:8px 14px;border-radius:8px;cursor:pointer;flex-shrink:0;">แอดเพื่อน</button>
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <span style="font-size:12px;font-weight:bold;color:#e2e8f0;">ตารางอันดับวินัย (${friendIds.length} เพื่อน)</span>
        <button onclick="renderFriendsModalContent()" style="background:#1e293b;border:1px solid #334155;color:#38bdf8;font-size:10px;padding:3px 8px;border-radius:6px;cursor:pointer;">รีเฟรชแต้มล่าสุด</button>
      </div>

      <div id="cloudLeaderboardContainer" style="overflow-y:auto;flex:1;padding-right:2px;">
        <div style="text-align:center;color:#94a3b8;font-size:12px;padding:20px;">กำลังดึงข้อมูลล่าสุดจากเซิร์ฟเวอร์กลาง...</div>
      </div>
    </div>
  `;

  // ดึงข้อมูลล่าสุดของเพื่อนทุกคนจาก Firebase
  let allCloudUsers = {};
  try {
    const res = await fetch(`${FIREBASE_DB_URL}/users.json`);
    allCloudUsers = (await res.json()) || {};
  } catch (e) {}

  const myBio = currentUser.bioData || { major: 'นักสู้ชีวิต', quote: '' };
  const leaderboard = [
    {
      isMe: true,
      id: currentUser.id,
      name: currentUser.name,
      points: currentUser.points || 0,
      hp: currentUser.hp ?? 100,
      major: myBio.major || '',
      quote: myBio.quote || '',
      avatar: currentUser.avatar || '',
      classCount: (currentUser.items || []).filter(i => i.type === 'class').length,
      lastSyncAt: 'ออนไลน์ตอนนี้'
    }
  ];

  friendIds.forEach(fid => {
    const fData = allCloudUsers[safeCloudKey(fid)] || Object.values(allCloudUsers).find(u => u.id === fid);
    if (fData) {
      const fBio = fData.bioData || {};
      leaderboard.push({
        isMe: false,
        id: fData.id,
        name: fData.name || fData.id,
        points: fData.points || 0,
        hp: fData.hp ?? 100,
        major: fBio.major || '',
        quote: fBio.quote || '',
        avatar: fData.avatar || '',
        classCount: (fData.items || []).filter(i => i.type === 'class').length,
        lastSyncAt: fData.lastSyncAt || 'ซิงค์แล้ว'
      });
    }
  });

  leaderboard.sort((a, b) => b.points - a.points);

  const container = document.getElementById('cloudLeaderboardContainer');
  if (!container) return;

  container.innerHTML = leaderboard.map((person, idx) => {
    const rankNum = idx + 1;
    const rankColor = rankNum === 1 ? '#facc15' : (rankNum === 2 ? '#cbd5e1' : (rankNum === 3 ? '#d97706' : '#64748b'));
    const hpColor = person.hp > 50 ? '#10b981' : (person.hp > 20 ? '#f59e0b' : '#ef4444');
    const avatarHtml = person.avatar
      ? `<img src="${person.avatar}" style="width:36px;height:36px;border-radius:50%;object-fit:cover;border:1.5px solid ${rankColor};flex-shrink:0;">`
      : `<div style="width:36px;height:36px;border-radius:50%;background:#064e3b;border:1.5px solid ${rankColor};display:flex;align-items:center;justify-content:center;font-weight:bold;color:#34d399;font-size:14px;flex-shrink:0;">${(person.name || 'U')[0]}</div>`;

    return `
      <div style="background:${person.isMe ? 'rgba(16,185,129,0.12)' : '#020617'};border:1px solid ${person.isMe ? '#10b981' : '#1e293b'};border-radius:12px;padding:10px 12px;margin-bottom:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;">
            <span style="font-weight:bold;font-size:13px;color:${rankColor};width:22px;flex-shrink:0;">#${rankNum}</span>
            ${avatarHtml}
            <div style="min-width:0;">
              <div style="font-size:13px;font-weight:bold;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                ${person.name} ${person.isMe ? '<span style="font-size:10px;background:#10b981;color:#020617;padding:1px 6px;border-radius:99px;margin-left:3px;">คุณ</span>' : ''}
              </div>
              <div style="font-size:10px;color:#94a3b8;">ID: ${person.id} • ${person.major || 'นักศึกษา'} (${person.classCount} วิชา)</div>
            </div>
          </div>
          <div style="text-align:right;flex-shrink:0;">
            <div style="font-size:14px;font-weight:bold;color:#34d399;">${person.points} pts</div>
            <div style="font-size:10px;color:${hpColor};">HP ${person.hp}%</div>
          </div>
        </div>
        ${person.quote ? `<div style="font-size:11px;color:#cbd5e1;margin-top:6px;padding-top:6px;border-top:1px dashed #1e293b;">"${person.quote}"</div>` : ''}
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
          <span style="font-size:10px;color:#64748b;">อัปเดต: ${person.lastSyncAt}</span>
          ${!person.isMe ? `<button onclick="removeCloudFriend('${person.id}', '${person.name}')" style="background:transparent;border:1px solid #ef4444;color:#ef4444;font-size:10px;padding:2px 8px;border-radius:6px;cursor:pointer;">ลบเพื่อน</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
};

// 6. แทรกเมนู "7. เพื่อน & อันดับ (Friends)" ต่อจาก "6. วิเคราะห์เวลาว่าง" ภายในกล่องเมนูซ้ายบนเท่านั้น
(function injectFriendsCustomMenu() {
  const tryInject = () => {
    if (document.getElementById('friendsCustomMenuItem')) return;

    // หา "ปุ่มรายการที่ 6" ที่อยู่ลึกที่สุด (Leaf element) และไม่ใช่กล่องใหญ่
    const candidates = Array.from(document.querySelectorAll('div, button, a, li')).filter(el => {
      const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
      return txt.startsWith('6. วิเคราะห์เวลาว่าง') && txt.length < 35;
    });

    // เลือกตัวที่อยู่ชั้นในสุด (รายการเมนูจริง ไม่ใช่กล่องครอบ)
    const targetItem = candidates[candidates.length - 1];
    if (!targetItem || !targetItem.parentElement) return;

    const friendItem = targetItem.cloneNode(true);
    friendItem.id = 'friendsCustomMenuItem';
    friendItem.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
        <circle cx="9" cy="7" r="4"></circle>
        <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
        <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
      </svg>
      <span>7. เพื่อน &amp; อันดับ (Friends)</span>
    `;
    friendItem.onclick = function(e) {
      e.stopPropagation();
      const mainMenuBtn = Array.from(document.querySelectorAll('button, div')).find(
        el => el.id !== 'friendsCustomMenuItem' && (el.textContent || '').trim().startsWith('หน้าหลัก (Today)') && el.textContent.length < 30
      );
      if (mainMenuBtn) mainMenuBtn.click();
      openFriendsModal();
    };

    // แทรกต่อท้ายรายการที่ 6 โดยตรง
    targetItem.insertAdjacentElement('afterend', friendItem);
  };

  tryInject();
  document.addEventListener('click', () => setTimeout(tryInject, 50));
  setInterval(tryInject, 1000);
})();
