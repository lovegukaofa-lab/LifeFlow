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

    const timeMatch = ans.match(/(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})/);
    if (timeMatch) {
      const [, st, en] = timeMatch;
      const btn = document.createElement('button');
      btn.className = 'btn btn-primary btn-sm';
      btn.style.cssText = 'display:block; margin-top:8px;';
      btn.textContent = `+ ลงตารางอ่านหนังสือวันนี้ (${st}-${en})`;
      btn.onclick = () => {
        const hrs = Math.max(0.5, Number(((timeToMins(en) - timeToMins(st)) / 60).toFixed(1)));
        currentUser.items.push({ id: 'ai_' + Date.now(), type: 'reading', name: 'อ่านหนังสือ (AI จัดให้)', date: todayStr(), start: st, end: en, hours: hrs, done: false });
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

/* === 3. เสียงฝนตกอ่านหนังสือ (Web Audio White Noise) === */
let rainCtx = null, rainNode = null, isRaining = false;
window.toggleFocusRain = function() {
  const btn = document.getElementById('rainToggleBtn');
  if (isRaining) {
    if (rainCtx) rainCtx.close();
    isRaining = false;
    if (btn) btn.textContent = 'เสียงฝนตกอ่านหนังสือ';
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
  if (btn) btn.textContent = 'ปิดเสียงฝนตก (เล่นอยู่)';
};

/* === 4. ป้องกันเช็คชื่อซ้ำ + สแกนเตือนติด F + Dashboard รวม (ไบโอ + ตารางเรียน + ฝนตก) === */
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

  // การ์ดหน้าไบโอขนาดย่อ
  let headerBox = document.getElementById('bioMiniHeader');
  if (!headerBox) {
    headerBox = document.createElement('div');
    headerBox.id = 'bioMiniHeader';
    headerBox.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;padding:10px 12px;border-radius:12px;background:#0f172a;border:1px solid #1e293b;';
    exEl.parentElement.after(headerBox);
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

  // กล่องปุ่มเสียงฝนตก & ตารางเรียน Grid & คำเตือนติด F
  let widgetBox = document.getElementById('addonWidgetBox');
  if (!widgetBox) {
    widgetBox = document.createElement('div');
    widgetBox.id = 'addonWidgetBox';
    widgetBox.style.cssText = 'margin-bottom:14px;';
    headerBox.after(widgetBox);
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
    { d: 1, name: 'จันทร์' }, { d: 2, name: 'อังคาร' }, { d: 3, name: 'พุธ' },
    { d: 4, name: 'พฤหัสฯ' }, { d: 5, name: 'ศุกร์' }, { d: 6, name: 'เสาร์' }, { d: 0, name: 'อาทิตย์' }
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
      const found = dayClasses.find(c => Math.floor(timeToMins(c.start) / 60) === h);

      if (found) {
        const startH = Math.floor(timeToMins(found.start) / 60);
        const endH = Math.ceil(timeToMins(found.end) / 60);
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

/* === 7. เครื่องเล่นเพลงลอยตัว ลากย้ายได้ & ชิดขอบจอได้ (DRAGGABLE EDGE-SNAP MUSIC DISC) === */
window.localPlaylist = [];
window.currentTrackIdx = 0;
window.localAudio = new Audio();
window.isMusicExpanded = false;
window.isMusicTucked = false;
window.musicSide = 'right';

(function injectMusicPillStyles() {
  if (document.getElementById('musicPillStyles')) return;
  const st = document.createElement('style');
  st.id = 'musicPillStyles';
  st.textContent = `
    @keyframes spinDisc { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
    .disc-spinning { animation: spinDisc 6s linear infinite; }
    .disc-paused { animation-play-state: paused; }
    #floatingMusicContainer { touch-action: none; user-select: none; }
    .music-snap-anim { transition: left 0.25s cubic-bezier(.2,.8,.3,1), top 0.25s cubic-bezier(.2,.8,.3,1), transform 0.25s ease; }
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
  if (window.isMusicTucked) {
    window.toggleMusicTuck(false);
    return;
  }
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
  if (window.isMusicExpanded) window.isMusicTucked = false;
  updateMusicPillUI();
};

window.toggleMusicTuck = function(state, e) {
  if (e) e.stopPropagation();
  window.isMusicTucked = typeof state === 'boolean' ? state : !window.isMusicTucked;
  if (window.isMusicTucked) window.isMusicExpanded = false;
  updateMusicPillUI();
};

window.nextLocalTrack = function() {
  if (window.localPlaylist.length) playLocalTrack(window.currentTrackIdx + 1);
};

window.prevLocalTrack = function() {
  if (window.localPlaylist.length) playLocalTrack(window.currentTrackIdx - 1);
};

window.updateMusicPillUI = function() {
  const container = document.getElementById('floatingMusicContainer');
  const orb = document.getElementById('floatingMusicOrb');
  const card = document.getElementById('floatingMusicCard');
  if (!container || !orb || !card) return;

  const isPlaying = !window.localAudio.paused && window.localPlaylist.length > 0;
  const trackName = window.localPlaylist.length
    ? window.localPlaylist[window.currentTrackIdx].name
    : 'เลือกเพลง';

  orb.style.display = window.isMusicExpanded ? 'none' : 'flex';
  card.style.display = window.isMusicExpanded ? 'block' : 'none';

  const orbW = 54;
  const cardW = 285;
  const currentTop = parseInt(container.style.top || (window.innerHeight - 175), 10);
  const safeTop = Math.max(58, Math.min(window.innerHeight - 90, currentTop));
  container.style.top = safeTop + 'px';

  if (window.isMusicExpanded) {
    container.style.left = window.musicSide === 'left'
      ? '12px'
      : Math.max(12, window.innerWidth - cardW - 12) + 'px';
  } else {
    if (window.musicSide === 'left') {
      container.style.left = window.isMusicTucked ? '-32px' : '10px';
    } else {
      container.style.left = window.isMusicTucked
        ? (window.innerWidth - 22) + 'px'
        : (window.innerWidth - orbW - 10) + 'px';
    }
  }

  const disc = document.getElementById('pillDiscVisual');
  const iconWrap = document.getElementById('pillPlayIcon');
  const tuckBtn = document.getElementById('orbTuckBtn');

  if (disc) disc.className = isPlaying ? 'disc-spinning' : 'disc-spinning disc-paused';
  if (iconWrap) {
    iconWrap.innerHTML = isPlaying
      ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="#fff"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>'
      : '<svg width="15" height="15" viewBox="0 0 24 24" fill="#fff"><polygon points="6,4 20,12 6,20"/></svg>';
  }
  if (tuckBtn) {
    if (window.musicSide === 'left') {
      tuckBtn.innerHTML = window.isMusicTucked ? '&rsaquo;' : '&lsaquo;';
      tuckBtn.style.right = '-6px';
      tuckBtn.style.left = 'auto';
    } else {
      tuckBtn.innerHTML = window.isMusicTucked ? '&lsaquo;' : '&rsaquo;';
      tuckBtn.style.left = '-6px';
      tuckBtn.style.right = 'auto';
    }
  }

  const cardTitle = document.getElementById('cardTrackTitle');
  const cardPlayBtn = document.getElementById('cardPlayPauseBtn');
  if (cardTitle) {
    cardTitle.textContent = window.localPlaylist.length
      ? `${window.currentTrackIdx + 1}/${window.localPlaylist.length} : ${trackName}`
      : 'กดปุ่ม "เลือกเพลง" เพื่อเปิดไฟล์ในเครื่อง';
  }
  if (cardPlayBtn) cardPlayBtn.textContent = isPlaying ? 'หยุด' : 'เล่น';
};

function createFloatingMusicWidget() {
  if (document.getElementById('floatingMusicContainer')) return;

  const container = document.createElement('div');
  container.id = 'floatingMusicContainer';
  container.className = 'music-snap-anim';
  container.style.cssText = `position:fixed;left:${window.innerWidth - 64}px;top:${window.innerHeight - 175}px;z-index:9990;font-family:sans-serif;`;

  container.innerHTML = `
    <input type="file" id="localMusicInput" accept="audio/*" multiple style="display:none;" onchange="handleLocalMusicSelect(event)">

    <div id="floatingMusicOrb" style="display:flex;flex-direction:column;align-items:center;gap:4px;">
      <div style="position:relative;width:50px;height:50px;">
        <div id="musicOrbDragTarget" style="position:relative;width:50px;height:50px;border-radius:50%;cursor:grab;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(0,0,0,0.65);">
          <div id="pillDiscVisual" style="position:absolute;inset:0;border-radius:50%;background:conic-gradient(#10b981,#064e3b,#34d399,#022c22,#10b981);border:2.5px solid #34d399;"></div>
          <div id="pillPlayIcon" style="position:relative;z-index:2;width:24px;height:24px;border-radius:50%;background:rgba(2,6,23,0.82);display:flex;align-items:center;justify-content:center;"></div>
        </div>
        <button id="orbTuckBtn" onclick="toggleMusicTuck(null, event)" title="หุบชิดขอบ" style="position:absolute;top:-4px;left:-6px;z-index:4;width:20px;height:20px;border-radius:50%;background:#0f172a;border:1px solid #38bdf8;color:#38bdf8;font-size:13px;font-weight:bold;line-height:1;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;">&rsaquo;</button>
      </div>
      <button onclick="toggleMusicExpand(true)" style="background:rgba(15,23,42,0.92);border:1px solid #334155;color:#38bdf8;font-size:10px;font-weight:bold;padding:2px 7px;border-radius:99px;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,0.5);">เพลง</button>
    </div>

    <div id="floatingMusicCard" style="display:none;width:285px;background:#0f172a;border:1px solid #334155;border-radius:16px;padding:12px;box-shadow:0 10px 25px rgba(0,0,0,0.8);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <span style="font-size:11px;color:#10b981;font-weight:bold;">เครื่องเล่นเพลงในเครื่อง</span>
        <div style="display:flex;gap:5px;">
          <label for="localMusicInput" style="background:#064e3b;border:1px solid #10b981;color:#6ee7b7;font-size:11px;padding:3px 8px;border-radius:6px;cursor:pointer;font-weight:bold;">เลือกเพลง</label>
          <button onclick="toggleMusicExpand(false)" style="background:#1e293b;border:1px solid #334155;color:#cbd5e1;font-size:11px;padding:3px 8px;border-radius:6px;cursor:pointer;">ย่อ</button>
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

  const dragEl = document.getElementById('musicOrbDragTarget');
  let isDragging = false, moved = false, startX = 0, startY = 0, origLeft = 0, origTop = 0;

  const onStart = (cx, cy) => {
    isDragging = true;
    moved = false;
    startX = cx;
    startY = cy;
    origLeft = parseInt(container.style.left || 0, 10);
    origTop = parseInt(container.style.top || 0, 10);
    container.classList.remove('music-snap-anim');
  };

  const onMove = (cx, cy) => {
    if (!isDragging) return;
    const dx = cx - startX;
    const dy = cy - startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
    if (!moved) return;
    window.isMusicTucked = false;
    const newLeft = Math.max(-10, Math.min(window.innerWidth - 44, origLeft + dx));
    const newTop = Math.max(58, Math.min(window.innerHeight - 90, origTop + dy));
    container.style.left = newLeft + 'px';
    container.style.top = newTop + 'px';
  };

  const onEnd = (e) => {
    if (!isDragging) return;
    isDragging = false;
    container.classList.add('music-snap-anim');
    if (!moved) {
      toggleLocalPlay(e);
      return;
    }
    const curLeft = parseInt(container.style.left || 0, 10);
    window.musicSide = (curLeft + 25) < (window.innerWidth / 2) ? 'left' : 'right';
    updateMusicPillUI();
  };

  dragEl.addEventListener('touchstart', e => onStart(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
  window.addEventListener('touchmove', e => { if (isDragging) onMove(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
  window.addEventListener('touchend', onEnd);

  dragEl.addEventListener('mousedown', e => onStart(e.clientX, e.clientY));
  window.addEventListener('mousemove', e => { if (isDragging) onMove(e.clientX, e.clientY); });
  window.addEventListener('mouseup', onEnd);

  window.addEventListener('resize', updateMusicPillUI);
  updateMusicPillUI();
}
createFloatingMusicWidget();

/* === 8. ระบบเซิร์ฟเวอร์กลาง + ตารางอันดับคลีนๆ & หน้าต่างจัดการเพื่อนสไตล์เกม === */
const FIREBASE_DB_URL = 'https://lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app';

function safeCloudKey(str) {
  return encodeURIComponent(String(str || '').trim().toLowerCase()).replace(/\./g, '%2E');
}

// 8.1 ซิงค์ข้อมูลขึ้น Firebase ทุกครั้งที่บันทึกในเครื่อง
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

// 8.2 ระบบสมัครสมาชิก & ล็อกอินข้ามเครื่อง
window.handleAuth = async function(e) {
  e.preventDefault();
  const id = document.getElementById('authId').value.trim();
  const pass = document.getElementById('authPass').value.trim();
  const name = document.getElementById('authDisplayName').value.trim();
  const btn = document.getElementById('authSubmitBtn');
  const users = getUsers();

  if (!id || !pass) return alert('กรุณากรอก User ID และรหัสผ่าน');

  const origLabel = btn.textContent;
  btn.textContent = 'กำลังเชื่อมต่อเซิร์ฟเวอร์กลาง...';
  btn.disabled = true;

  try {
    const res = await fetch(`${FIREBASE_DB_URL}/users/${safeCloudKey(id)}.json`);
    const cloudUser = await res.json();

    if (authMode === 'register') {
      if (!name) return alert('กรุณากรอกชื่อผู้ใช้งาน (Display Name)');
      if (users[id] || cloudUser) return alert('User ID นี้มีผู้ใช้งานแล้ว กรุณาใช้ ID อื่น');

      const newUser = {
        id, pass, name,
        points: 10, hp: 100,
        lastLoginDate: todayStr(),
        lastPenaltyDate: todayStr(),
        inv: { skip: 0, freeze: 0 },
        customRewards: [],
        exam: null,
        memo: '',
        items: [],
        cloudFriends: [],
        settings: { lang: 'th', theme: 'red', pause: false, roast: 'sarcastic', sound: true, apiKey: '' }
      };
      users[id] = newUser;
      saveUsers(users);
      localStorage.setItem(SESSION_KEY, id);
      bootApp(newUser);
      saveCurrentUser();
    } else {
      const targetUser = cloudUser || users[id];
      if (!targetUser || targetUser.pass !== pass) {
        return alert('User ID หรือรหัสผ่านไม่ถูกต้อง');
      }
      users[id] = targetUser;
      saveUsers(users);
      localStorage.setItem(SESSION_KEY, id);
      bootApp(targetUser);
    }
  } catch (err) {
    if (authMode === 'login' && users[id] && users[id].pass === pass) {
      localStorage.setItem(SESSION_KEY, id);
      bootApp(users[id]);
    } else {
      alert('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์กลางได้ กรุณาตรวจสอบอินเทอร์เน็ต');
    }
  } finally {
    btn.textContent = origLabel;
    btn.disabled = false;
  }
};

function getUnifiedFriendIds() {
  const a = Array.isArray(currentUser?.cloudFriends) ? currentUser.cloudFriends : [];
  const b = Array.isArray(currentUser?.friends) ? currentUser.friends : [];
  return Array.from(new Set([...a, ...b])).filter(id => id && id !== currentUser?.id);
}

function setUnifiedFriendIds(list) {
  const clean = Array.from(new Set(list)).filter(id => id && id !== currentUser?.id);
  currentUser.cloudFriends = clean;
  currentUser.friends = clean;
}

// 8.3 เช็กคำขอเป็นเพื่อน & อัปเดตจุดแดงแจ้งเตือนที่มุมขวาบน
window.cachedFriendRequests = [];
window.cachedAllCloudUsers = {};

window.syncFriendStateFromCloud = async function() {
  if (!currentUser || !currentUser.id) return [];
  try {
    const myKey = safeCloudKey(currentUser.id);
    const [reqRes, myFriendsRes, allUsersRes] = await Promise.all([
      fetch(`${FIREBASE_DB_URL}/users/${myKey}/friendRequests.json`),
      fetch(`${FIREBASE_DB_URL}/users/${myKey}/cloudFriends.json`),
      fetch(`${FIREBASE_DB_URL}/users.json`)
    ]);

    let reqs = (await reqRes.json()) || [];
    if (!Array.isArray(reqs)) reqs = Object.values(reqs);
    reqs = reqs.filter(r => r && r.fromId);
    window.cachedFriendRequests = reqs;

    window.cachedAllCloudUsers = (await allUsersRes.json()) || {};

    let cloudList = (await myFriendsRes.json()) || [];
    if (!Array.isArray(cloudList)) cloudList = Object.values(cloudList);
    const currentList = getUnifiedFriendIds();
    const merged = Array.from(new Set([...currentList, ...cloudList.filter(Boolean)]));
    if (merged.length !== currentList.length) {
      setUnifiedFriendIds(merged);
      saveCurrentUser();
    }

    const badge = document.getElementById('headerFriendBadge');
    if (badge) {
      if (reqs.length > 0) {
        badge.textContent = reqs.length > 9 ? '9+' : reqs.length;
        badge.style.display = 'flex';
      } else {
        badge.style.display = 'none';
      }
    }
    return reqs;
  } catch (e) {
    return window.cachedFriendRequests || [];
  }
};

// 8.4 ปุ่มไอคอนรูปเพื่อนที่มุมขวาบน (ข้างชื่อโปรไฟล์ ผู้กล้าหนี F)
window.injectHeaderFriendButton = function() {
  const userMenuBtn = document.getElementById('userMenuBtn') || document.querySelector('[onclick*="userMenu"]');
  if (!userMenuBtn || !userMenuBtn.parentElement) return;
  if (document.getElementById('headerFriendQuickBtn')) return;

  const parent = userMenuBtn.parentElement;
  if (getComputedStyle(parent).display !== 'flex') {
    parent.style.display = 'flex';
    parent.style.alignItems = 'center';
    parent.style.gap = '6px';
  }

  const btn = document.createElement('button');
  btn.id = 'headerFriendQuickBtn';
  btn.type = 'button';
  btn.title = 'จัดการเพื่อน & คำขอ';
  btn.style.cssText = 'position:relative;width:36px;height:36px;border-radius:10px;background:#0f172a;border:1px solid #334155;color:#e2e8f0;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;padding:0;';
  btn.innerHTML = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>
      <circle cx="9" cy="7" r="4"/>
      <path d="M22 21v-2a4 4 0 0 0-3-3.87"/>
      <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
    </svg>
    <span id="headerFriendBadge" style="display:none;position:absolute;top:-5px;right:-5px;min-width:17px;height:17px;padding:0 4px;border-radius:99px;background:#ef4444;color:#fff;font-size:10px;font-weight:bold;align-items:center;justify-content:center;border:2px solid #020617;">0</span>
  `;
  btn.onclick = (e) => {
    e.stopPropagation();
    openGameFriendDrawer('FRIENDS');
  };

  parent.insertBefore(btn, userMenuBtn);
};

setInterval(injectHeaderFriendButton, 1200);

// 8.5 หน้าหลักตารางอันดับวินัย (Leaderboard Modal) — คลีนๆ ไม่มีช่องแอดเพื่อนรกสายตา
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

  modal.innerHTML = `
    <div style="background:#0f172a;border:1px solid #334155;border-radius:16px;width:100%;max-width:420px;padding:16px;color:#fff;max-height:88vh;display:flex;flex-direction:column;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div>
          <strong style="font-size:16px;color:#10b981;">ตารางอันดับวินัย (Leaderboard)</strong>
          <div style="font-size:11px;color:#94a3b8;">จัดอันดับแต้มวินัยของคุณและเพื่อนแบบเรียลไทม์</div>
        </div>
        <div style="display:flex;gap:6px;">
          <button onclick="renderFriendsModalContent()" style="background:#1e293b;border:1px solid #334155;color:#38bdf8;font-size:11px;padding:5px 9px;border-radius:8px;cursor:pointer;">รีเฟรช</button>
          <button onclick="document.getElementById('friendsSystemModal').style.display='none'" style="background:#ef4444;color:#fff;border:none;border-radius:8px;padding:5px 10px;font-weight:bold;cursor:pointer;">ปิด</button>
        </div>
      </div>

      <div id="cloudLeaderboardContainer" style="overflow-y:auto;flex:1;padding-right:2px;">
        <div style="text-align:center;color:#94a3b8;font-size:12px;padding:24px;">กำลังโหลดตารางอันดับ...</div>
      </div>
    </div>
  `;

  await syncFriendStateFromCloud();
  const friendIds = getUnifiedFriendIds();
  const allCloudUsers = window.cachedAllCloudUsers || {};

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
    const fData = allCloudUsers[safeCloudKey(fid)] || Object.values(allCloudUsers).find(u => u && u.id === fid);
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
      ? `<img src="${person.avatar}" style="width:38px;height:38px;border-radius:50%;object-fit:cover;border:1.5px solid ${rankColor};flex-shrink:0;">`
      : `<div style="width:38px;height:38px;border-radius:50%;background:#064e3b;border:1.5px solid ${rankColor};display:flex;align-items:center;justify-content:center;font-weight:bold;color:#34d399;font-size:14px;flex-shrink:0;">${(person.name || 'U')[0]}</div>`;

    return `
      <div style="background:${person.isMe ? 'rgba(16,185,129,0.12)' : '#020617'};border:1px solid ${person.isMe ? '#10b981' : '#1e293b'};border-radius:12px;padding:10px 12px;margin-bottom:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;">
            <span style="font-weight:bold;font-size:14px;color:${rankColor};width:24px;flex-shrink:0;">#${rankNum}</span>
            ${avatarHtml}
            <div style="min-width:0;">
              <div style="font-size:13px;font-weight:bold;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                ${person.name} ${person.isMe ? '<span style="font-size:10px;background:#10b981;color:#020617;padding:1px 6px;border-radius:99px;margin-left:3px;">คุณ</span>' : ''}
              </div>
              <div style="font-size:10px;color:#94a3b8;">${person.major || 'นักศึกษา'} • ${person.classCount} วิชา</div>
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
          ${typeof openIgCatalogModal === 'function' ? `<button onclick="openIgCatalogModal('${person.id}', '${person.name}')" style="background:#1e293b;border:1px solid #a855f7;color:#e9d5ff;font-size:10px;padding:2px 8px;border-radius:6px;cursor:pointer;">คลังรูป (IG)</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
};

// 8.6 หน้าต่างจัดการเพื่อนสไตล์เกม (2 แท็บ: รายชื่อเพื่อน | เพิ่มเพื่อน & คำขอ)
window.activeFriendTab = 'FRIENDS';
window.searchedTargetUser = null;

window.openGameFriendDrawer = async function(initialTab) {
  if (initialTab) window.activeFriendTab = initialTab;
  let modal = document.getElementById('gameFriendModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'gameFriendModal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,23,0.92);z-index:10000;display:flex;align-items:center;justify-content:center;padding:14px;';
    document.body.appendChild(modal);
  }
  modal.style.display = 'flex';
  modal.innerHTML = `<div style="background:#0f172a;border:1px solid #334155;border-radius:16px;padding:24px;color:#94a3b8;font-size:13px;">กำลังเชื่อมต่อข้อมูลเพื่อน...</div>`;

  await syncFriendStateFromCloud();
  renderGameFriendDrawerBody();
};

window.switchGameFriendTab = function(tabName) {
  window.activeFriendTab = tabName;
  renderGameFriendDrawerBody();
};

window.renderGameFriendDrawerBody = function() {
  const modal = document.getElementById('gameFriendModal');
  if (!modal || !currentUser) return;

  const friendIds = getUnifiedFriendIds();
  const reqs = window.cachedFriendRequests || [];
  const allCloud = window.cachedAllCloudUsers || {};

  // แท็บ 1: รายชื่อเพื่อน (My Friends)
  let tab1Html = '';
  if (!friendIds.length) {
    tab1Html = `
      <div style="text-align:center;padding:32px 16px;color:#64748b;font-size:12px;">
        <div style="margin-bottom:8px;">ยังไม่มีรายชื่อเพื่อนในระบบ</div>
        <button onclick="switchGameFriendTab('ADD')" style="background:#10b981;color:#020617;border:none;font-weight:bold;font-size:12px;padding:7px 14px;border-radius:8px;cursor:pointer;">+ ค้นหาและเพิ่มเพื่อน</button>
      </div>
    `;
  } else {
    tab1Html = friendIds.map(fid => {
      const f = allCloud[safeCloudKey(fid)] || Object.values(allCloud).find(u => u && u.id === fid) || { id: fid, name: fid, points: 0, hp: 100 };
      const fBio = f.bioData || {};
      const isOnline = f.lastSyncAt && f.lastSyncAt.includes(new Date().toLocaleDateString('th-TH', { day: '2-digit', month: 'short' }));
      const avatarHtml = f.avatar
        ? `<img src="${f.avatar}" style="width:42px;height:42px;border-radius:50%;object-fit:cover;border:2px solid #334155;flex-shrink:0;">`
        : `<div style="width:42px;height:42px;border-radius:50%;background:#064e3b;border:2px solid #10b981;display:flex;align-items:center;justify-content:center;font-weight:bold;color:#34d399;font-size:15px;flex-shrink:0;">${(f.name || 'F')[0]}</div>`;

      return `
        <div style="background:#020617;border:1px solid #1e293b;border-radius:12px;padding:10px 12px;margin-bottom:8px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            <div style="position:relative;">
              ${avatarHtml}
              <span style="position:absolute;bottom:0;right:0;width:10px;height:10px;border-radius:50%;background:${isOnline ? '#10b981' : '#64748b'};border:2px solid #020617;"></span>
            </div>
            <div style="min-width:0;">
              <div style="font-size:13px;font-weight:bold;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${f.name}</div>
              <div style="font-size:10px;color:#38bdf8;">ID: ${f.id} • ${fBio.major || 'นักศึกษา'}</div>
              <div style="font-size:10px;color:#64748b;">${isOnline ? 'ออนไลน์' : `อัปเดต: ${f.lastSyncAt || 'ซิงค์แล้ว'}`} • ${f.points || 0} pts</div>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:4px;flex-shrink:0;">
            ${typeof openIgCatalogModal === 'function' ? `<button onclick="document.getElementById('gameFriendModal').style.display='none'; openIgCatalogModal('${f.id}', '${f.name}');" style="background:#1e293b;border:1px solid #a855f7;color:#e9d5ff;font-size:10px;padding:3px 8px;border-radius:6px;cursor:pointer;">คลังรูป</button>` : ''}
            <button onclick="removeGameFriend('${f.id}', '${f.name}')" style="background:transparent;border:1px solid #ef4444;color:#ef4444;font-size:10px;padding:3px 8px;border-radius:6px;cursor:pointer;">ลบเพื่อน</button>
          </div>
        </div>
      `;
    }).join('');
  }

  // แท็บ 2: เพิ่มเพื่อน & คำขอ (Add & Requests)
  let searchResultHtml = '';
  if (window.searchedTargetUser) {
    const t = window.searchedTargetUser;
    const tBio = t.bioData || {};
    const alreadyFriend = friendIds.includes(t.id);
    const sentList = Array.isArray(currentUser.sentRequests) ? currentUser.sentRequests : [];
    const alreadySent = sentList.includes(t.id);

    const tAvatar = t.avatar
      ? `<img src="${t.avatar}" style="width:44px;height:44px;border-radius:50%;object-fit:cover;border:2px solid #38bdf8;flex-shrink:0;">`
      : `<div style="width:44px;height:44px;border-radius:50%;background:#1e3a8a;border:2px solid #38bdf8;display:flex;align-items:center;justify-content:center;font-weight:bold;color:#93c5fd;font-size:16px;flex-shrink:0;">${(t.name || 'U')[0]}</div>`;

    let actionBtn = '';
    if (alreadyFriend) {
      actionBtn = `<span style="font-size:11px;color:#10b981;font-weight:bold;padding:6px 10px;background:rgba(16,185,129,0.15);border-radius:8px;">เป็นเพื่อนกันแล้ว</span>`;
    } else if (alreadySent) {
      actionBtn = `<button disabled style="background:#334155;color:#94a3b8;border:none;font-size:11px;font-weight:bold;padding:7px 12px;border-radius:8px;">ส่งคำขอแล้ว</button>`;
    } else {
      actionBtn = `<button id="sendGameReqBtn" onclick="executeSendFriendRequest('${t.id}')" style="background:#10b981;color:#020617;border:none;font-size:11px;font-weight:bold;padding:7px 12px;border-radius:8px;cursor:pointer;">ส่งคำขอเป็นเพื่อน</button>`;
    }

    searchResultHtml = `
      <div style="background:#0f172a;border:1px solid #38bdf8;border-radius:10px;padding:10px;margin-top:8px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
          ${tAvatar}
          <div style="min-width:0;">
            <div style="font-size:13px;font-weight:bold;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${t.name}</div>
            <div style="font-size:10px;color:#94a3b8;">ID: ${t.id} • ${tBio.major || 'นักศึกษา'} (${t.points || 0} pts)</div>
          </div>
        </div>
        ${actionBtn}
      </div>
    `;
  }

  const reqsListHtml = reqs.length
    ? reqs.map(r => `
        <div style="background:#020617;border:1px solid #1e293b;border-radius:10px;padding:9px 11px;margin-bottom:6px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div style="min-width:0;">
            <div style="font-size:13px;font-weight:bold;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${r.fromName || r.fromId}</div>
            <div style="font-size:10px;color:#94a3b8;">ID: ${r.fromId} • ${r.sentAt || ''}</div>
          </div>
          <div style="display:flex;gap:5px;flex-shrink:0;">
            <button onclick="handleGameFriendResponse('${r.fromId}', true)" style="background:#10b981;color:#020617;border:none;font-size:11px;font-weight:bold;padding:6px 10px;border-radius:7px;cursor:pointer;">ยอมรับ</button>
            <button onclick="handleGameFriendResponse('${r.fromId}', false)" style="background:#ef4444;color:#fff;border:none;font-size:11px;font-weight:bold;padding:6px 10px;border-radius:7px;cursor:pointer;">ปฏิเสธ</button>
          </div>
        </div>
      `).join('')
    : `<div style="text-align:center;color:#64748b;font-size:11px;padding:18px;background:#020617;border-radius:10px;border:1px dashed #1e293b;">ไม่มีคำขอเป็นเพื่อนที่เข้ามาในขณะนี้</div>`;

  const tab2Html = `
    <div style="background:#020617;border:1px solid #1e293b;border-radius:12px;padding:10px;margin-bottom:12px;">
      <div style="font-size:11px;font-weight:bold;color:#38bdf8;margin-bottom:6px;">ค้นหาผู้เล่น (พิมพ์ ID หรือชื่อเพื่อน)</div>
      <div style="display:flex;gap:6px;">
        <input id="gameFriendSearchInput" type="text" placeholder="พิมพ์ ID หรือชื่อ..." style="flex:1;background:#0f172a;border:1px solid #334155;color:#fff;font-size:12px;padding:8px 10px;border-radius:8px;" onkeydown="if(event.key==='Enter') searchPlayerProfile()">
        <button onclick="searchPlayerProfile()" style="background:#3b82f6;color:#fff;border:none;font-weight:bold;font-size:12px;padding:8px 14px;border-radius:8px;cursor:pointer;">ค้นหา</button>
      </div>
      ${searchResultHtml}
    </div>

    <div>
      <div style="font-size:12px;font-weight:bold;color:#e2e8f0;margin-bottom:6px;display:flex;align-items:center;justify-content:space-between;">
        <span>คำขอเป็นเพื่อนที่เข้ามา (${reqs.length})</span>
        <button onclick="openGameFriendDrawer('ADD')" style="background:none;border:none;color:#38bdf8;font-size:10px;cursor:pointer;">รีเฟรชคำขอ</button>
      </div>
      ${reqsListHtml}
    </div>
  `;

  modal.innerHTML = `
    <div style="background:#0f172a;border:1px solid #334155;border-radius:16px;width:100%;max-width:420px;padding:16px;color:#fff;max-height:88vh;display:flex;flex-direction:column;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div>
          <strong style="font-size:16px;color:#fff;">ระบบเพื่อน (Social)</strong>
          <div style="font-size:11px;color:#94a3b8;">My ID: <strong style="color:#10b981;">${currentUser.id}</strong></div>
        </div>
        <button onclick="document.getElementById('gameFriendModal').style.display='none'" style="background:#ef4444;color:#fff;border:none;border-radius:8px;padding:5px 10px;font-weight:bold;cursor:pointer;">ปิด</button>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;background:#020617;padding:4px;border-radius:10px;border:1px solid #1e293b;margin-bottom:12px;">
        <button onclick="switchGameFriendTab('FRIENDS')" style="padding:8px;border:none;border-radius:8px;font-size:12px;font-weight:bold;cursor:pointer;background:${window.activeFriendTab === 'FRIENDS' ? '#10b981' : 'transparent'};color:${window.activeFriendTab === 'FRIENDS' ? '#020617' : '#94a3b8'};">
          รายชื่อเพื่อน (${friendIds.length})
        </button>
        <button onclick="switchGameFriendTab('ADD')" style="position:relative;padding:8px;border:none;border-radius:8px;font-size:12px;font-weight:bold;cursor:pointer;background:${window.activeFriendTab === 'ADD' ? '#10b981' : 'transparent'};color:${window.activeFriendTab === 'ADD' ? '#020617' : '#94a3b8'};">
          เพิ่มเพื่อน & คำขอ
          ${reqs.length > 0 ? `<span style="background:#ef4444;color:#fff;font-size:10px;padding:1px 6px;border-radius:99px;margin-left:4px;">${reqs.length}</span>` : ''}
        </button>
      </div>

      <div style="overflow-y:auto;flex:1;padding-right:2px;">
        ${window.activeFriendTab === 'FRIENDS' ? tab1Html : tab2Html}
      </div>
    </div>
  `;
};

window.searchPlayerProfile = async function() {
  const inp = document.getElementById('gameFriendSearchInput');
  const q = (inp?.value || '').trim().toLowerCase();
  if (!q) return alert('กรุณาพิมพ์ ID หรือชื่อเพื่อนก่อนกดค้นหาครับ');

  await syncFriendStateFromCloud();
  const allUsers = window.cachedAllCloudUsers || {};
  const found = Object.values(allUsers).find(u =>
    u && u.id && (String(u.id).toLowerCase() === q || String(u.name || '').toLowerCase() === q)
  );

  if (!found) {
    window.searchedTargetUser = null;
    renderGameFriendDrawerBody();
    return alert(`ไม่พบผู้ใช้งาน "${inp.value.trim()}" (ให้เพื่อนเปิดแอป 1 ครั้งเพื่อซิงค์โปรไฟล์ขึ้นระบบ)`);
  }
  if (String(found.id).toLowerCase() === String(currentUser.id).toLowerCase()) {
    return alert('นี่คือ ID ของคุณเองครับ');
  }

  window.searchedTargetUser = found;
  renderGameFriendDrawerBody();
};

window.executeSendFriendRequest = async function(targetId) {
  const btn = document.getElementById('sendGameReqBtn');
  if (btn) { btn.textContent = 'กำลังส่ง...'; btn.disabled = true; }

  try {
    const targetKey = safeCloudKey(targetId);
    const reqRes = await fetch(`${FIREBASE_DB_URL}/users/${targetKey}/friendRequests.json`);
    let targetReqs = (await reqRes.json()) || [];
    if (!Array.isArray(targetReqs)) targetReqs = Object.values(targetReqs);
    targetReqs = targetReqs.filter(Boolean);

    if (!targetReqs.some(r => r.fromId === currentUser.id)) {
      targetReqs.push({
        fromId: currentUser.id,
        fromName: currentUser.name,
        sentAt: new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
      });
      await fetch(`${FIREBASE_DB_URL}/users/${targetKey}/friendRequests.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(targetReqs)
      });
    }

    if (!Array.isArray(currentUser.sentRequests)) currentUser.sentRequests = [];
    if (!currentUser.sentRequests.includes(targetId)) currentUser.sentRequests.push(targetId);
    saveCurrentUser();
    renderGameFriendDrawerBody();
  } catch (e) {
    alert('ส่งคำขอไม่สำเร็จ กรุณาลองใหม่');
  }
};

window.handleGameFriendResponse = async function(fromId, accept) {
  try {
    const myKey = safeCloudKey(currentUser.id);
    const friendKey = safeCloudKey(fromId);

    const reqRes = await fetch(`${FIREBASE_DB_URL}/users/${myKey}/friendRequests.json`);
    let myReqs = (await reqRes.json()) || [];
    if (!Array.isArray(myReqs)) myReqs = Object.values(myReqs);
    myReqs = myReqs.filter(r => r && r.fromId !== fromId);

    await fetch(`${FIREBASE_DB_URL}/users/${myKey}/friendRequests.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(myReqs)
    });

    if (accept) {
      const updatedMine = [...getUnifiedFriendIds(), fromId];
      setUnifiedFriendIds(updatedMine);
      saveCurrentUser();

      const fRes = await fetch(`${FIREBASE_DB_URL}/users/${friendKey}/cloudFriends.json`);
      let fList = (await fRes.json()) || [];
      if (!Array.isArray(fList)) fList = Object.values(fList);
      fList = Array.from(new Set([...fList.filter(Boolean), currentUser.id]));

      await fetch(`${FIREBASE_DB_URL}/users/${friendKey}/cloudFriends.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fList)
      });
    }

    await syncFriendStateFromCloud();
    renderGameFriendDrawerBody();
  } catch (e) {
    alert('เกิดข้อผิดพลาด กรุณาลองใหม่');
  }
};

window.removeGameFriend = async function(friendId, friendName) {
  if (!confirm(`ต้องการลบ "${friendName}" ออกจากรายชื่อเพื่อนใช่ไหม?`)) return;
  const remaining = getUnifiedFriendIds().filter(id => id !== friendId);
  setUnifiedFriendIds(remaining);
  saveCurrentUser();
  renderGameFriendDrawerBody();
};

// 8.7 แทรกเมนู "7. ตารางอันดับวินัย (Leaderboard)" เข้าไปใน #catMenu
(function injectFriendsIntoCatMenu() {
  const catMenu = document.getElementById('catMenu');
  if (!catMenu || document.getElementById('friendsCustomMenuItem')) return;

  const btn = document.createElement('button');
  btn.id = 'friendsCustomMenuItem';
  btn.className = 'dropdown-item';
  btn.innerHTML = `
    <svg viewBox="0 0 24 24"><path d="M12 20v-6M6 20V10M18 20v-4"/></svg>
    <span>7. ตารางอันดับวินัย (Leaderboard)</span>
  `;
  btn.onclick = function() {
    catMenu.classList.add('hidden');
    openFriendsModal();
  };
  catMenu.appendChild(btn);
})();

if (currentUser) {
  renderAll();
  injectHeaderFriendButton();
  setTimeout(() => {
    window.saveCurrentUser();
    window.syncFriendStateFromCloud();
  }, 800);
}
setInterval(syncFriendStateFromCloud, 15000);

/* === 9. ระบบกันโกง 3 ชั้น + แคตตาล็อกหลักฐานสไตล์ IG Grid & ระบบรายงาน === */

function calcDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const toRad = x => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

// 9.1 ถ่ายรูปสด + ประทับเวลา (Timestamp Watermark)
function captureLivePhotoWithStamp(labelText) {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.setAttribute('capture', 'environment');

    input.onchange = e => {
      const file = e.target.files?.[0];
      if (!file) return reject('ไม่ได้ถ่ายรูปยืนยัน');

      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxW = 540;
          const scale = Math.min(1, maxW / img.width);
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);

          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          const nowStr = new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
          ctx.fillStyle = 'rgba(2, 6, 23, 0.8)';
          ctx.fillRect(0, canvas.height - 34, canvas.width, 34);
          ctx.fillStyle = '#34d399';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText(`✓ ${labelText} | ${nowStr}`, 10, canvas.height - 12);

          resolve(canvas.toDataURL('image/jpeg', 0.65));
        };
        img.onerror = () => reject('อ่านไฟล์รูปไม่สำเร็จ');
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    };
    input.click();
  });
}

// 9.2 ตั้งค่าพิกัดสถานที่เรียน (GPS)
window.openCampusGpsModal = function() {
  let modal = document.getElementById('campusGpsModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'campusGpsModal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,23,0.92);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;';
    document.body.appendChild(modal);
  }

  const gps = currentUser.campusGps || { enabled: false, placeName: '', lat: '', lng: '', radius: 1500 };

  modal.innerHTML = `
    <div style="background:#0f172a;border:1px solid #334155;border-radius:16px;width:100%;max-width:400px;padding:18px;color:#fff;position:relative;">
      <button onclick="document.getElementById('campusGpsModal').style.display='none'" style="position:absolute;top:14px;right:14px;background:#ef4444;color:#fff;border:none;border-radius:8px;padding:5px 10px;font-weight:bold;cursor:pointer;">ปิด</button>
      <h3 style="margin:0 0 4px;font-size:16px;color:#38bdf8;">ตั้งค่าสถานที่เรียน (GPS)</h3>
      <p style="
