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

/* === 4. Dashboard รวม (ไบโอ + ตารางเรียน + ฝนตก) === */
window.renderDashboard = function() {
  const exEl = document.getElementById('examDisplay');
  if (currentUser.exam) {
    const diff = Math.ceil((new Date(currentUser.exam.date) - new Date(todayStr())) / 86400000);
    exEl.textContent = diff >= 0 ? `${currentUser.exam.name}: อีก ${diff} วัน (${currentUser.exam.date})` : `${currentUser.exam.name}: ผ่านไปแล้ว`;
  }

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

  const gps = currentUser.campusGps;
  const gpsLabel = gps && gps.enabled && gps.placeName
    ? `พิกัดเรียน: ${gps.placeName} (เปิดตรวจ GPS)`
    : `ตั้งพิกัดสถานที่เรียน (GPS ปิดอยู่)`;

  const toneKey = getCurrentVoiceToneKey();
  const shortNames = { HARSH: 'โหมดหยาบ', STRICT: 'โหมดพูดแรง', POLITE: 'โหมดพูดดี' };

  widgetBox.innerHTML = `${riskHtml}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <button id="rainToggleBtn" class="btn btn-sm" style="width:100%;background:#1e293b;border:1px solid #334155;color:#e2e8f0;padding:10px;" onclick="toggleFocusRain()">
        ${isRaining ? 'ปิดเสียงฝนตก (เล่นอยู่)' : 'เสียงฝนตกอ่านหนังสือ'}
      </button>
      <button id="openGridBtn" class="btn btn-sm" style="width:100%;background:#064e3b;border:1px solid #10b981;color:#6ee7b7;padding:10px;font-weight:bold;" onclick="openTimetableGrid()">
        ตารางเรียน (Grid)
      </button>
    </div>
    <div style="display:grid;grid-template-columns:1.4fr 1fr;gap:8px;margin-top:8px;">
      <button id="campusGpsQuickBtn" class="btn btn-sm" style="width:100%;padding:9px;background:${gps && gps.enabled ? 'rgba(56,189,248,0.15)' : '#0f172a'};border:1px solid ${gps && gps.enabled ? '#38bdf8' : '#334155'};color:${gps && gps.enabled ? '#7dd3fc' : '#94a3b8'};font-weight:bold;" onclick="openCampusGpsModal()">${gpsLabel}</button>
      <button class="btn btn-sm" style="width:100%;padding:9px;background:#1e293b;border:1px solid #a855f7;color:#e9d5ff;font-weight:bold;" onclick="openIgCatalogModal(currentUser.id, currentUser.name)">คลังรูปหลักฐาน (IG)</button>
    </div>
    <button id="roastSettingsQuickBtn" class="btn btn-sm" style="width:100%;margin-top:8px;padding:9px;background:rgba(245,158,11,0.14);border:1px solid #f59e0b;color:#fcd34d;font-weight:bold;" onclick="openAlertSettingsModal()">
      ตั้งค่าเสียงเตือน (${shortNames[toneKey]}) &amp; ทดสอบ
    </button>
  `;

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
    isDragging = true; moved = false; startX = cx; startY = cy;
    origLeft = parseInt(container.style.left || 0, 10);
    origTop = parseInt(container.style.top || 0, 10);
    container.classList.remove('music-snap-anim');
  };

  const onMove = (cx, cy) => {
    if (!isDragging) return;
    const dx = cx - startX, dy = cy - startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
    if (!moved) return;
    window.isMusicTucked = false;
    container.style.left = Math.max(-10, Math.min(window.innerWidth - 44, origLeft + dx)) + 'px';
    container.style.top = Math.max(58, Math.min(window.innerHeight - 90, origTop + dy)) + 'px';
  };

  const onEnd = (e) => {
    if (!isDragging) return;
    isDragging = false;
    container.classList.add('music-snap-anim');
    if (!moved) { toggleLocalPlay(e); return; }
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

/* === 8. ระบบเซิร์ฟเวอร์กลาง & ระบบเพื่อนแบบเกม (GAME FRIEND SYSTEM - REAL-TIME) === */
const FIREBASE_DB_URL = 'https://lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app';
const _baseSaveCurrentUser = window.saveCurrentUser ? window.saveCurrentUser.bind(window) : null;

function safeCloudKey(str) {
  return encodeURIComponent(String(str || '').trim().toLowerCase()).replace(/\./g, '%2E');
}

window.saveCurrentUser = function() {
  if (_baseSaveCurrentUser) _baseSaveCurrentUser();
  if (!currentUser || !currentUser.id) return;

  const key = safeCloudKey(currentUser.id);
  const payload = {
    ...currentUser,
    cloudFriends: Array.isArray(currentUser.cloudFriends) ? currentUser.cloudFriends : [],
    friendRequests: Array.isArray(currentUser.friendRequests) ? currentUser.friendRequests : [],
    sentRequests: Array.isArray(currentUser.sentRequests) ? currentUser.sentRequests : [],
    lastSyncAt: new Date().toLocaleDateString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  };

  fetch(`${FIREBASE_DB_URL}/users/${key}.json`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }).catch(() => {});
};

window.syncCloudSocialState = async function() {
  if (!currentUser || !currentUser.id) return;
  try {
    const res = await fetch(`${FIREBASE_DB_URL}/users/${safeCloudKey(currentUser.id)}.json`);
    const cloudMe = await res.json();
    if (!cloudMe) return;

    currentUser.cloudFriends = Array.isArray(cloudMe.cloudFriends) ? cloudMe.cloudFriends : (currentUser.cloudFriends || []);
    currentUser.friendRequests = Array.isArray(cloudMe.friendRequests) ? cloudMe.friendRequests : [];
    currentUser.sentRequests = Array.isArray(cloudMe.sentRequests) ? cloudMe.sentRequests : [];

    if (_baseSaveCurrentUser) _baseSaveCurrentUser();
    updateTopRightFriendBadge();
  } catch (e) {}
};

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
        id, pass, name, points: 10, hp: 100,
        lastLoginDate: todayStr(), lastPenaltyDate: todayStr(),
        inv: { skip: 0, freeze: 0 }, customRewards: [], exam: null, memo: '', items: [],
        cloudFriends: [], friendRequests: [], sentRequests: [],
        settings: { lang: 'th', theme: 'red', pause: false, roast: 'sarcastic', sound: true, apiKey: '' }
      };
      users[id] = newUser;
      saveUsers(users);
      localStorage.setItem(SESSION_KEY, id);
      bootApp(newUser);
      saveCurrentUser();
    } else {
      const targetUser = cloudUser || users[id];
      if (!targetUser || targetUser.pass !== pass) return alert('User ID หรือรหัสผ่านไม่ถูกต้อง');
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

window.injectTopRightFriendButton = function() {
  const userMenu = document.getElementById('userMenu');
  if (!userMenu || !userMenu.parentElement) return;
  const userDropdown = userMenu.parentElement;

  if (!document.getElementById('topRightFriendsBtn')) {
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'display:flex;align-items:center;gap:8px;';
    userDropdown.parentNode.insertBefore(wrapper, userDropdown);

    const friendBtn = document.createElement('button');
    friendBtn.id = 'topRightFriendsBtn';
    friendBtn.className = 'btn';
    friendBtn.title = 'จัดการเพื่อน & คำขอเป็นเพื่อน';
    friendBtn.style.cssText = 'position:relative;padding:8px 10px;display:inline-flex;align-items:center;justify-content:center;';
    friendBtn.innerHTML = `
      <svg viewBox="0 0 24 24" style="width:18px;height:18px;"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
      <span id="topRightFriendBadge" class="hidden" style="position:absolute;top:-5px;right:-5px;background:#ef4444;color:#fff;font-size:10px;font-weight:800;min-width:18px;height:18px;padding:0 4px;border-radius:999px;display:flex;align-items:center;justify-content:center;border:2px solid #09090b;box-shadow:0 2px 6px rgba(239,68,68,0.6);">0</span>
    `;
    friendBtn.onclick = () => openGameFriendManagerModal('friends');
    wrapper.appendChild(friendBtn);
    wrapper.appendChild(userDropdown);
  }
  updateTopRightFriendBadge();
};

window.updateTopRightFriendBadge = function() {
  const badge = document.getElementById('topRightFriendBadge');
  if (!badge || !currentUser) return;
  const reqCount = Array.isArray(currentUser.friendRequests) ? currentUser.friendRequests.length : 0;
  if (reqCount > 0) {
    badge.textContent = reqCount > 9 ? '9+' : String(reqCount);
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }
};

window.activeFriendTab = 'friends';
window.searchedTargetUser = null;

window.openGameFriendManagerModal = async function(defaultTab = 'friends') {
  window.activeFriendTab = defaultTab;
  let modal = document.getElementById('gameFriendManagerModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'gameFriendManagerModal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.82);backdrop-filter:blur(4px);z-index:10002;display:flex;align-items:center;justify-content:center;padding:14px;';
    document.body.appendChild(modal);
  }
  modal.style.display = 'flex';
  await renderGameFriendManagerModal();
};

window.switchGameFriendTab = function(tabName) {
  window.activeFriendTab = tabName;
  renderGameFriendManagerModal();
};

window.renderGameFriendManagerModal = async function() {
  const modal = document.getElementById('gameFriendManagerModal');
  if (!modal || !currentUser) return;
  await syncCloudSocialState();

  const friendIds = Array.isArray(currentUser.cloudFriends) ? currentUser.cloudFriends : [];
  const incomingReqs = Array.isArray(currentUser.friendRequests) ? currentUser.friendRequests : [];
  const sentReqs = Array.isArray(currentUser.sentRequests) ? currentUser.sentRequests : [];

  modal.innerHTML = `
    <div style="background:var(--card, #121216);border:1px solid var(--border, #272730);border-radius:16px;width:100%;max-width:440px;padding:16px;color:var(--text, #f4f4f6);max-height:88vh;display:flex;flex-direction:column;box-shadow:0 18px 40px rgba(0,0,0,0.75);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div>
          <strong style="font-size:16px;color:#fff;display:flex;align-items:center;gap:6px;">
            <svg viewBox="0 0 24 24" style="width:18px;height:18px;color:var(--accent, #e11d48);"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
            ระบบเพื่อน (Friends)
          </strong>
          <div style="font-size:11px;color:var(--muted, #9ca3af);margin-top:2px;">
            My ID: <strong style="color:#34d399;user-select:all;">${currentUser.id}</strong> (แตะเพื่อคัดลอก)
          </div>
        </div>
        <button onclick="document.getElementById('gameFriendManagerModal').style.display='none'" class="btn btn-danger btn-sm">ปิด</button>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;background:var(--bg, #09090b);padding:5px;border-radius:10px;border:1px solid var(--border, #272730);margin-bottom:12px;">
        <button onclick="switchGameFriendTab('friends')" style="padding:8px;border-radius:7px;border:none;font-size:12px;font-weight:700;cursor:pointer;background:${window.activeFriendTab === 'friends' ? 'var(--accent, #e11d48)' : 'transparent'};color:${window.activeFriendTab === 'friends' ? '#fff' : 'var(--muted, #9ca3af)'};">
          รายชื่อเพื่อน (${friendIds.length})
        </button>
        <button onclick="switchGameFriendTab('add')" style="padding:8px;border-radius:7px;border:none;font-size:12px;font-weight:700;cursor:pointer;background:${window.activeFriendTab === 'add' ? 'var(--accent, #e11d48)' : 'transparent'};color:${window.activeFriendTab === 'add' ? '#fff' : 'var(--muted, #9ca3af)'};">
          เพิ่มเพื่อน &amp; คำขอ
          ${incomingReqs.length > 0 ? `<span style="margin-left:4px;background:#ef4444;color:#fff;font-size:10px;padding:1px 6px;border-radius:999px;">${incomingReqs.length}</span>` : ''}
        </button>
      </div>

      <div id="gameFriendTabBody" style="overflow-y:auto;flex:1;padding-right:2px;">
        <div style="text-align:center;color:var(--muted);font-size:12px;padding:24px;">กำลังโหลดข้อมูลจากเซิร์ฟเวอร์...</div>
      </div>
    </div>
  `;

  let allCloudUsers = {};
  try {
    const res = await fetch(`${FIREBASE_DB_URL}/users.json`);
    allCloudUsers = (await res.json()) || {};
  } catch (e) {}

  const bodyEl = document.getElementById('gameFriendTabBody');
  if (!bodyEl) return;

  if (window.activeFriendTab === 'friends') {
    if (!friendIds.length) {
      bodyEl.innerHTML = `
        <div style="text-align:center;padding:32px 16px;background:var(--card-2, #1a1a20);border:1px dashed var(--border, #272730);border-radius:12px;">
          <div style="font-size:13px;font-weight:bold;color:#fff;margin-bottom:4px;">ยังไม่มีรายชื่อเพื่อน</div>
          <div style="font-size:11px;color:var(--muted);margin-bottom:12px;">ไปที่แท็บ "เพิ่มเพื่อน &amp; คำขอ" เพื่อค้นหาเพื่อนด้วย ID หรือชื่อ</div>
          <button onclick="switchGameFriendTab('add')" class="btn btn-primary btn-sm">+ ค้นหาเพื่อนเลย</button>
        </div>
      `;
      return;
    }

    bodyEl.innerHTML = friendIds.map(fid => {
      const f = allCloudUsers[safeCloudKey(fid)] || Object.values(allCloudUsers).find(u => u.id === fid);
      if (!f) return '';
      const fBio = f.bioData || {};
      const avatarHtml = f.avatar
        ? `<img src="${f.avatar}" style="width:42px;height:42px;border-radius:50%;object-fit:cover;border:2px solid #10b981;flex-shrink:0;">`
        : `<div style="width:42px;height:42px;border-radius:50%;background:#064e3b;border:2px solid #10b981;display:flex;align-items:center;justify-content:center;font-weight:bold;color:#34d399;font-size:15px;flex-shrink:0;">${(f.name || 'U')[0]}</div>`;

      return `
        <div style="background:var(--card-2, #1a1a20);border:1px solid var(--border, #272730);border-radius:12px;padding:11px 12px;margin-bottom:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
              ${avatarHtml}
              <div style="min-width:0;">
                <div style="font-size:13px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${f.name || f.id}</div>
                <div style="font-size:11px;color:var(--muted);">ID: ${f.id} • ${fBio.major || 'นักศึกษา'}</div>
                <div style="font-size:10px;color:#34d399;margin-top:2px;">● อัปเดต: ${f.lastSyncAt || 'ออนไลน์'}</div>
              </div>
            </div>
            <div style="text-align:right;flex-shrink:0;">
              <div style="font-size:13px;font-weight:800;color:#34d399;">${f.points || 0} pts</div>
              <div style="font-size:10px;color:var(--muted);">HP ${f.hp ?? 100}%</div>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:8px;padding-top:8px;border-top:1px solid var(--border, #272730);">
            <button onclick="document.getElementById('gameFriendManagerModal').style.display='none'; openIgCatalogModal('${f.id}', '${f.name || f.id}');" class="btn btn-sm" style="border-color:#a855f7;color:#e9d5ff;">คลังรูป (IG)</button>
            <button onclick="removeCloudFriend('${f.id}', '${f.name || f.id}')" class="btn btn-danger btn-sm">ลบเพื่อน</button>
          </div>
        </div>
      `;
    }).join('');
    return;
  }

  let searchResultHtml = '';
  if (window.searchedTargetUser) {
    const t = window.searchedTargetUser;
    const tBio = t.bioData || {};
    const isAlreadyFriend = friendIds.includes(t.id);
    const isSent = sentReqs.includes(t.id);
    const hasIncomingFromTarget = incomingReqs.some(r => r.id === t.id);

    const tAvatar = t.avatar
      ? `<img src="${t.avatar}" style="width:44px;height:44px;border-radius:50%;object-fit:cover;border:2px solid var(--accent);flex-shrink:0;">`
      : `<div style="width:44px;height:44px;border-radius:50%;background:var(--accent-soft);border:2px solid var(--accent);display:flex;align-items:center;justify-content:center;font-weight:bold;color:var(--accent);font-size:16px;flex-shrink:0;">${(t.name || 'U')[0]}</div>`;

    let actionBtnHtml = '';
    if (isAlreadyFriend) {
      actionBtnHtml = `<span class="badge badge-ok">เป็นเพื่อนกันแล้ว</span>`;
    } else if (hasIncomingFromTarget) {
      actionBtnHtml = `<button onclick="acceptFriendRequest('${t.id}')" class="btn btn-ok btn-sm">ยอมรับคำขอ</button>`;
    } else if (isSent) {
      actionBtnHtml = `<button disabled class="btn btn-sm" style="opacity:0.65;cursor:not-allowed;">ส่งคำขอแล้ว</button>`;
    } else {
      actionBtnHtml = `<button id="sendFriendReqBtn" onclick="sendFriendRequest('${t.id}')" class="btn btn-primary btn-sm">+ ส่งคำขอเป็นเพื่อน</button>`;
    }

    searchResultHtml = `
      <div style="margin-top:10px;background:var(--card-2, #1a1a20);border:1px solid var(--accent, #e11d48);border-radius:12px;padding:11px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
          ${tAvatar}
          <div style="min-width:0;">
            <div style="font-size:13px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${t.name || t.id}</div>
            <div style="font-size:11px;color:var(--muted);">ID: ${t.id} • ${tBio.major || 'นักศึกษา'}</div>
            <div style="font-size:10px;color:#34d399;">${t.points || 0} pts • HP ${t.hp ?? 100}%</div>
          </div>
        </div>
        <div style="flex-shrink:0;">${actionBtnHtml}</div>
      </div>
    `;
  }

  const incomingHtml = incomingReqs.length
    ? incomingReqs.map(req => {
        const latestReqUser = allCloudUsers[safeCloudKey(req.id)] || req;
        const rBio = latestReqUser.bioData || {};
        const rAvatar = latestReqUser.avatar
          ? `<img src="${latestReqUser.avatar}" style="width:40px;height:40px;border-radius:50%;object-fit:cover;border:1.5px solid #f59e0b;flex-shrink:0;">`
          : `<div style="width:40px;height:40px;border-radius:50%;background:#1e293b;border:1.5px solid #f59e0b;display:flex;align-items:center;justify-content:center;font-weight:bold;color:#fbbf24;font-size:14px;flex-shrink:0;">${(latestReqUser.name || 'U')[0]}</div>`;

        return `
          <div style="background:var(--card-2, #1a1a20);border:1px solid var(--border, #272730);border-radius:12px;padding:10px 12px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div style="display:flex;align-items:center;gap:9px;min-width:0;">
              ${rAvatar}
              <div style="min-width:0;">
                <div style="font-size:13px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${latestReqUser.name || req.id}</div>
                <div style="font-size:11px;color:var(--muted);">ID: ${req.id} • ${rBio.major || 'นักศึกษา'}</div>
              </div>
            </div>
            <div style="display:flex;gap:6px;flex-shrink:0;">
              <button onclick="acceptFriendRequest('${req.id}')" class="btn btn-ok btn-sm">ยอมรับ</button>
              <button onclick="declineFriendRequest('${req.id}')" class="btn btn-danger btn-sm">ปฏิเสธ</button>
            </div>
          </div>
        `;
      }).join('')
    : `<div style="text-align:center;color:var(--muted);font-size:12px;padding:18px;background:var(--bg, #09090b);border:1px dashed var(--border);border-radius:10px;">ไม่มีคำขอเป็นเพื่อนที่เข้ามาในขณะนี้</div>`;

  bodyEl.innerHTML = `
    <div style="background:var(--bg, #09090b);border:1px solid var(--border, #272730);border-radius:12px;padding:12px;margin-bottom:14px;">
      <div style="font-size:12px;font-weight:700;color:#fff;margin-bottom:8px;">ค้นหาผู้เล่น (Search Player)</div>
      <div style="display:flex;gap:6px;">
        <input id="gameFriendSearchInput" type="text" placeholder="พิมพ์ ID หรือชื่อเพื่อน..." value="${window.searchedTargetUser ? window.searchedTargetUser.id : ''}" onkeydown="if(event.key==='Enter') searchPlayerProfile()" style="flex:1;" />
        <button id="gameFriendSearchBtn" onclick="searchPlayerProfile()" class="btn btn-primary btn-sm" style="flex-shrink:0;">ค้นหา</button>
      </div>
      ${searchResultHtml}
    </div>
    <div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <span style="font-size:12px;font-weight:700;color:#fff;">คำขอเป็นเพื่อนที่เข้ามา (${incomingReqs.length})</span>
        <button onclick="renderGameFriendManagerModal()" class="btn btn-sm" style="font-size:11px;padding:3px 8px;">รีเฟรช</button>
      </div>
      ${incomingHtml}
    </div>
  `;
};

window.searchPlayerProfile = async function() {
  const inp = document.getElementById('gameFriendSearchInput');
  const btn = document.getElementById('gameFriendSearchBtn');
  const keyword = (inp?.value || '').trim().toLowerCase();
  if (!keyword) return alert('กรุณาพิมพ์ ID หรือชื่อของเพื่อนก่อนกดค้นหาครับ');

  if (btn) { btn.textContent = 'กำลังค้นหา...'; btn.disabled = true; }
  try {
    const res = await fetch(`${FIREBASE_DB_URL}/users.json`);
    const allUsers = (await res.json()) || {};
    const found = Object.values(allUsers).find(u =>
      String(u.id || '').toLowerCase() === keyword ||
      String(u.name || '').toLowerCase() === keyword
    );

    if (!found) {
      window.searchedTargetUser = null;
      alert(`ไม่พบผู้ใช้งาน "${inp.value.trim()}" ในระบบ`);
    } else if (String(found.id).toLowerCase() === String(currentUser.id).toLowerCase()) {
      window.searchedTargetUser = null;
      alert('ไม่สามารถส่งคำขอเป็นเพื่อนถึงตัวเองได้ครับ');
    } else {
      window.searchedTargetUser = found;
    }
    renderGameFriendManagerModal();
  } catch (e) {
    alert('เกิดข้อผิดพลาดในการค้นหา กรุณาลองใหม่อีกครั้ง');
  } finally {
    if (btn) { btn.textContent = 'ค้นหา'; btn.disabled = false; }
  }
};

window.sendFriendRequest = async function(targetId) {
  const btn = document.getElementById('sendFriendReqBtn');
  if (btn) { btn.textContent = 'กำลังส่ง...'; btn.disabled = true; }

  try {
    const targetKey = safeCloudKey(targetId);
    const res = await fetch(`${FIREBASE_DB_URL}/users/${targetKey}.json`);
    const targetUser = await res.json();
    if (!targetUser) return alert('ไม่พบข้อมูลผู้รับคำขอ');

    if (!Array.isArray(targetUser.friendRequests)) targetUser.friendRequests = [];
    if (!Array.isArray(targetUser.cloudFriends)) targetUser.cloudFriends = [];

    if (targetUser.cloudFriends.includes(currentUser.id)) {
      alert('คุณเป็นเพื่อนกับผู้ใช้นี้อยู่แล้ว');
    } else if (!targetUser.friendRequests.some(r => r.id === currentUser.id)) {
      targetUser.friendRequests.push({
        id: currentUser.id,
        name: currentUser.name,
        sentAt: new Date().toISOString()
      });
      await fetch(`${FIREBASE_DB_URL}/users/${targetKey}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(targetUser)
      });
    }

    if (!Array.isArray(currentUser.sentRequests)) currentUser.sentRequests = [];
    if (!currentUser.sentRequests.includes(targetId)) {
      currentUser.sentRequests.push(targetId);
    }
    saveCurrentUser();
    renderGameFriendManagerModal();
  } catch (e) {
    alert('ส่งคำขอไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ต');
  }
};

window.acceptFriendRequest = async function(senderId) {
  try {
    const senderKey = safeCloudKey(senderId);
    const res = await fetch(`${FIREBASE_DB_URL}/users/${senderKey}.json`);
    const senderUser = await res.json();

    if (senderUser) {
      if (!Array.isArray(senderUser.cloudFriends)) senderUser.cloudFriends = [];
      if (!senderUser.cloudFriends.includes(currentUser.id)) {
        senderUser.cloudFriends.push(currentUser.id);
      }
      senderUser.sentRequests = (senderUser.sentRequests || []).filter(id => id !== currentUser.id);
      await fetch(`${FIREBASE_DB_URL}/users/${senderKey}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(senderUser)
      });
    }

    if (!Array.isArray(currentUser.cloudFriends)) currentUser.cloudFriends = [];
    if (!currentUser.cloudFriends.includes(senderId)) {
      currentUser.cloudFriends.push(senderId);
    }
    currentUser.friendRequests = (currentUser.friendRequests || []).filter(r => r.id !== senderId);

    saveCurrentUser();
    updateTopRightFriendBadge();
    renderGameFriendManagerModal();
    if (document.getElementById('friendsSystemModal')?.style.display === 'flex') {
      renderFriendsModalContent();
    }
  } catch (e) {
    alert('เกิดข้อผิดพลาดในการยอมรับคำขอ กรุณาลองใหม่');
  }
};

window.declineFriendRequest = async function(senderId) {
  try {
    currentUser.friendRequests = (currentUser.friendRequests || []).filter(r => r.id !== senderId);
    saveCurrentUser();
    updateTopRightFriendBadge();

    const senderKey = safeCloudKey(senderId);
    const res = await fetch(`${FIREBASE_DB_URL}/users/${senderKey}.json`);
    const senderUser = await res.json();
    if (senderUser && Array.isArray(senderUser.sentRequests)) {
      senderUser.sentRequests = senderUser.sentRequests.filter(id => id !== currentUser.id);
      await fetch(`${FIREBASE_DB_URL}/users/${senderKey}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(senderUser)
      });
    }

    renderGameFriendManagerModal();
  } catch (e) {
    alert('เกิดข้อผิดพลาดในการปฏิเสธคำขอ');
  }
};

window.removeCloudFriend = async function(friendId, friendName) {
  if (!confirm(`ต้องการลบ "${friendName}" ออกจากรายชื่อเพื่อนใช่ไหม?`)) return;
  currentUser.cloudFriends = (currentUser.cloudFriends || []).filter(id => id !== friendId);
  saveCurrentUser();

  try {
    const fKey = safeCloudKey(friendId);
    const res = await fetch(`${FIREBASE_DB_URL}/users/${fKey}.json`);
    const fUser = await res.json();
    if (fUser && Array.isArray(fUser.cloudFriends)) {
      fUser.cloudFriends = fUser.cloudFriends.filter(id => id !== currentUser.id);
      await fetch(`${FIREBASE_DB_URL}/users/${fKey}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fUser)
      });
    }
  } catch (e) {}

  renderGameFriendManagerModal();
  if (document.getElementById('friendsSystemModal')?.style.display === 'flex') {
    renderFriendsModalContent();
  }
};

window.openFriendsModal = function() {
  let modal = document.getElementById('friendsSystemModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'friendsSystemModal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.82);backdrop-filter:blur(4px);z-index:9999;display:flex;align-items:center;justify-content:center;padding:14px;';
    document.body.appendChild(modal);
  }
  modal.style.display = 'flex';
  renderFriendsModalContent();
};

window.renderFriendsModalContent = async function() {
  const modal = document.getElementById('friendsSystemModal');
  if (!modal || !currentUser) return;
  await syncCloudSocialState();
  const friendIds = Array.isArray(currentUser.cloudFriends) ? currentUser.cloudFriends : [];

  modal.innerHTML = `
    <div style="background:var(--card, #121216);border:1px solid var(--border, #272730);border-radius:16px;width:100%;max-width:420px;padding:16px;color:var(--text, #f4f4f6);max-height:90vh;display:flex;flex-direction:column;box-shadow:0 18px 40px rgba(0,0,0,0.75);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div>
          <strong style="font-size:16px;color:#10b981;">ตารางอันดับวินัย (Leaderboard)</strong>
          <div style="font-size:11px;color:var(--muted);">แข่งขันวินัยกับเพื่อน (${friendIds.length} เพื่อน)</div>
        </div>
        <div style="display:flex;gap:6px;">
          <button onclick="renderFriendsModalContent()" class="btn btn-sm" style="color:#38bdf8;border-color:#334155;">รีเฟรช</button>
          <button onclick="document.getElementById('friendsSystemModal').style.display='none'" class="btn btn-danger btn-sm">ปิด</button>
        </div>
      </div>
      <div id="cloudLeaderboardContainer" style="overflow-y:auto;flex:1;padding-right:2px;">
        <div style="text-align:center;color:var(--muted);font-size:12px;padding:24px;">กำลังดึงอันดับล่าสุดจากเซิร์ฟเวอร์กลาง...</div>
      </div>
    </div>
  `;

  let allCloudUsers = {};
  try {
    const res = await fetch(`${FIREBASE_DB_URL}/users.json`);
    allCloudUsers = (await res.json()) || {};
  } catch (e) {}

  const myBio = currentUser.bioData || { major: 'นักสู้ชีวิต', quote: '' };
  const leaderboard = [
    {
      isMe: true, id: currentUser.id, name: currentUser.name,
      points: currentUser.points || 0, hp: currentUser.hp ?? 100,
      major: myBio.major || '', quote: myBio.quote || '', avatar: currentUser.avatar || '',
      classCount: (currentUser.items || []).filter(i => i.type === 'class').length,
      lastSyncAt: 'ออนไลน์ตอนนี้'
    }
  ];

  friendIds.forEach(fid => {
    const fData = allCloudUsers[safeCloudKey(fid)] || Object.values(allCloudUsers).find(u => u.id === fid);
    if (fData) {
      const fBio = fData.bioData || {};
      leaderboard.push({
        isMe: false, id: fData.id, name: fData.name || fData.id,
        points: fData.points || 0, hp: fData.hp ?? 100,
        major: fBio.major || '', quote: fBio.quote || '', avatar: fData.avatar || '',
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
      ? `<img src="${person.avatar}" style="width:38px;height:38px;border-radius:50%;object-fit:cover;border:2px solid ${rankColor};flex-shrink:0;">`
      : `<div style="width:38px;height:38px;border-radius:50%;background:#064e3b;border:2px solid ${rankColor};display:flex;align-items:center;justify-content:center;font-weight:bold;color:#34d399;font-size:14px;flex-shrink:0;">${(person.name || 'U')[0]}</div>`;

    return `
      <div style="background:${person.isMe ? 'rgba(16,185,129,0.12)' : 'var(--card-2, #1a1a20)'};border:1px solid ${person.isMe ? '#10b981' : 'var(--border, #272730)'};border-radius:12px;padding:11px 12px;margin-bottom:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div style="display:flex;align-items:center;gap:9px;min-width:0;">
            <span style="font-weight:800;font-size:14px;color:${rankColor};width:24px;flex-shrink:0;">#${rankNum}</span>
            ${avatarHtml}
            <div style="min-width:0;">
              <div style="font-size:13px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                ${person.name} ${person.isMe ? '<span style="font-size:10px;background:#10b981;color:#020617;padding:1px 6px;border-radius:99px;margin-left:3px;">คุณ</span>' : ''}
              </div>
              <div style="font-size:11px;color:var(--muted);">ID: ${person.id} • ${person.major || 'นักศึกษา'} (${person.classCount} วิชา)</div>
            </div>
          </div>
          <div style="text-align:right;flex-shrink:0;">
            <div style="font-size:14px;font-weight:800;color:#34d399;">${person.points} pts</div>
            <div style="font-size:10px;color:${hpColor};">HP ${person.hp}%</div>
          </div>
        </div>
        ${person.quote ? `<div style="font-size:11px;color:#cbd5e1;margin-top:6px;padding-top:6px;border-top:1px dashed var(--border, #272730);">"${person.quote}"</div>` : ''}
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
          <span style="font-size:10px;color:var(--muted);">อัปเดต: ${person.lastSyncAt}</span>
          <button onclick="openIgCatalogModal('${person.id}', '${person.name}')" class="btn btn-sm" style="border-color:#a855f7;color:#e9d5ff;padding:2px 8px;font-size:10px;">คลังรูป (IG)</button>
        </div>
      </div>
    `;
  }).join('');
};

(function injectFriendsIntoCatMenu() {
  const catMenu = document.getElementById('catMenu');
  if (!catMenu) return;
  const existing = document.getElementById('friendsCustomMenuItem');
  if (existing) existing.remove();

  const btn = document.createElement('button');
  btn.id = 'friendsCustomMenuItem';
  btn.className = 'dropdown-item';
  btn.innerHTML = `
    <svg viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
    <span>7. ตารางอันดับวินัย (Leaderboard)</span>
  `;
  btn.onclick = function() {
    catMenu.classList.add('hidden');
    openFriendsModal();
  };
  catMenu.appendChild(btn);
})();

/* === 9. ระบบกันโกง 3 ชั้น + แคตตาล็อกหลักฐานสไตล์ IG Grid & ระบบรายงาน === */
function calcDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const toRad = x => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

window.captureLivePhotoWithStamp = function(labelText) {
  return new Promise((resolve, reject) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.setAttribute('capture', 'environment');
    inp.style.display = 'none';
    document.body.appendChild(inp);

    inp.onchange = e => {
      const f = e.target.files?.[0];
      inp.remove();
      if (!f) return reject('ไม่ได้ถ่ายรูปยืนยัน');
      const r = new FileReader();
      r.onload = ev => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement('canvas');
          const s = Math.min(1, 540 / img.width);
          c.width = Math.round(img.width * s);
          c.height = Math.round(img.height * s);
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, c.width, c.height);
          const t = new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
          ctx.fillStyle = 'rgba(2,6,23,0.8)';
          ctx.fillRect(0, c.height - 34, c.width, 34);
          ctx.fillStyle = '#34d399';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText(`✓ ${labelText} | ${t}`, 10, c.height - 12);
          resolve(c.toDataURL('image/jpeg', 0.65));
        };
        img.onerror = () => reject('อ่านไฟล์รูปไม่สำเร็จ');
        img.src = ev.target.result;
      };
      r.readAsDataURL(f);
    };
    inp.click();
  });
};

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
      <p style="margin:0 0 12px;font-size:11px;color:#94a3b8;">กำหนดพิกัดมหาวิทยาลัย/อาคารเรียน เพื่อป้องกันการแอบเช็กชื่อจากที่หอพัก</p>
      <label style="display:flex;align-items:center;gap:8px;background:#020617;border:1px solid #1e293b;padding:10px;border-radius:10px;margin-bottom:10px;cursor:pointer;">
        <input id="gpsEnabledChk" type="checkbox" ${gps.enabled ? 'checked' : ''} style="accent-color:#10b981;width:16px;height:16px;">
        <span style="font-size:13px;font-weight:bold;color:#10b981;">เปิดบังคับตรวจ GPS ตอนเช็กชื่อเข้าเรียน</span>
      </label>
      <div style="display:flex;flex-direction:column;gap:8px;font-size:12px;">
        <div>
          <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">ชื่อสถานที่เรียน / มหาวิทยาลัย</label>
          <input id="gpsPlaceInput" type="text" value="${gps.placeName || ''}" placeholder="เช่น มหาวิทยาลัยมหาสารคาม" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;">
        </div>
        <button type="button" id="detectGpsBtn" onclick="detectCurrentCampusGps()" style="background:#1e3a8a;border:1px solid #3b82f6;color:#93c5fd;font-weight:bold;padding:9px;border-radius:8px;cursor:pointer;">ดึงพิกัด GPS ปัจจุบัน (กดตอนอยู่มหาลัย)</button>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <div>
            <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">ละติจูด (Latitude)</label>
            <input id="gpsLatInput" type="number" step="any" value="${gps.lat || ''}" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px;border-radius:8px;">
          </div>
          <div>
            <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">ลองจิจูด (Longitude)</label>
            <input id="gpsLngInput" type="number" step="any" value="${gps.lng || ''}" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px;border-radius:8px;">
          </div>
        </div>
        <div>
          <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">รัศมีที่อนุญาตให้เช็กชื่อ (เมตร)</label>
          <input id="gpsRadiusInput" type="number" value="${gps.radius || 1500}" min="100" max="10000" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;">
        </div>
        <button type="button" onclick="saveCampusGps()" style="background:#10b981;color:#020617;font-weight:bold;border:none;padding:10px;border-radius:10px;cursor:pointer;margin-top:4px;">บันทึกพิกัดสถานที่เรียน</button>
      </div>
    </div>
  `;
  modal.style.display = 'flex';
};

window.detectCurrentCampusGps = function() {
  const btn = document.getElementById('detectGpsBtn');
  if (!navigator.geolocation) return alert('อุปกรณ์นี้ไม่รองรับ GPS');
  if (btn) { btn.textContent = 'กำลังจับสัญญาณดาวเทียม...'; btn.disabled = true; }

  navigator.geolocation.getCurrentPosition(
    pos => {
      document.getElementById('gpsLatInput').value = pos.coords.latitude.toFixed(6);
      document.getElementById('gpsLngInput').value = pos.coords.longitude.toFixed(6);
      document.getElementById('gpsEnabledChk').checked = true;
      if (btn) { btn.textContent = '✓ ดึงพิกัดสำเร็จ! กดบันทึกด้านล่างได้เลย'; btn.disabled = false; }
    },
    () => {
      alert('ไม่สามารถดึงพิกัดได้: กรุณาเปิด Location ในมือถือและอนุญาตสิทธิ์ให้เบราว์เซอร์');
      if (btn) { btn.textContent = 'ดึงพิกัด GPS ปัจจุบัน (ลองใหม่อีกครั้ง)'; btn.disabled = false; }
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
};

window.saveCampusGps = function() {
  const enabled = document.getElementById('gpsEnabledChk').checked;
  const placeName = document.getElementById('gpsPlaceInput').value.trim();
  const lat = parseFloat(document.getElementById('gpsLatInput').value);
  const lng = parseFloat(document.getElementById('gpsLngInput').value);
  const radius = Math.max(100, parseInt(document.getElementById('gpsRadiusInput').value || '1500', 10));

  if (enabled && (!placeName || isNaN(lat) || isNaN(lng))) {
    return alert('กรุณากรอกชื่อสถานที่เรียน และกดดึงพิกัด GPS ให้ครบก่อนเปิดใช้งานครับ');
  }
  currentUser.campusGps = { enabled, placeName, lat, lng, radius };
  saveCurrentUser();
  renderAll();
  alert('บันทึกพิกัดสถานที่เรียนเรียบร้อย!');
  document.getElementById('campusGpsModal').style.display = 'none';
};

function pushProofRecord(typeLabel, title, note, photoDataUrl, gpsStatus, ptsEarned) {
  if (!Array.isArray(currentUser.proofLogs)) currentUser.proofLogs = [];
  currentUser.proofLogs.unshift({
    id: 'pf_' + Date.now(),
    type: typeLabel, title, note: note || '', photo: photoDataUrl || '',
    gpsStatus: gpsStatus || '', pts: ptsEarned || 5, reports: [], penalized: false,
    timeStr: new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  });
  if (currentUser.proofLogs.length > 9) currentUser.proofLogs = currentUser.proofLogs.slice(0, 9);
}

window.attendClass = async function(id, attended) {
  const it = currentUser.items.find(i => i.id === id);
  if (!it) return;
  const today = todayStr();
  if (it.lastCheckedDate === today) return alert('คุณเช็คชื่อวิชานี้ของวันนี้ไปแล้ว!');

  if (!attended) {
    it.lastCheckedDate = today;
    it.done = true;
    if (navigator.vibrate) navigator.vibrate([250, 100, 250]);
    it.absentCount = (it.absentCount || 0) + 1;
    currentUser.points -= 10;
    changeHp(-15);
    const remain = it.maxAbs - it.absentCount;
    saveCurrentUser();
    renderAll();
    return alert(`ขาดเรียน ${it.name}! โดนหัก -10 แต้ม (ขาดไปแล้ว ${it.absentCount}/${it.maxAbs} ครั้ง | เหลือโควตา ${Math.max(0, remain)} ครั้ง)`);
  }

  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const startMins = timeToMins(it.start);
  const endMins = timeToMins(it.end);
  if (nowMins < startMins - 15 || nowMins > Math.max(startMins + 45, endMins)) {
    return alert(`หมดเวลาหรือยังไม่ถึงเวลาเช็กชื่อ!\nวิชา ${it.name} (${it.start}-${it.end}) เช็กชื่อได้เฉพาะช่วงก่อนเริ่ม 15 นาที จนถึงหลังเริ่ม 45 นาทีเท่านั้น`);
  }

  let gpsTag = 'ไม่ได้เปิดตรวจ GPS';
  const gps = currentUser.campusGps;
  if (gps && gps.enabled && !isNaN(gps.lat) && !isNaN(gps.lng)) {
    if (!navigator.geolocation) return alert('อุปกรณ์ไม่รองรับ GPS ไม่สามารถเช็กชื่อได้');
    try {
      const pos = await new Promise((res, rej) => {
        navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 10000 });
      });
      const dist = Math.round(calcDistanceMeters(pos.coords.latitude, pos.coords.longitude, gps.lat, gps.lng));
      if (dist > gps.radius) {
        return alert(`เช็กชื่อไม่ผ่าน! คุณอยู่ห่างจาก "${gps.placeName}" ประมาณ ${dist.toLocaleString()} เมตร (อนุญาตไม่เกิน ${gps.radius.toLocaleString()} เมตร)`);
      }
      gpsTag = `ยืนยัน GPS: ${gps.placeName} (ห่าง ${dist} ม.)`;
    } catch (e) {
      return alert('กรุณาเปิด GPS (Location) และอนุญาตสิทธิ์ตำแหน่งที่ตั้งก่อนกดเข้าเรียนครับ');
    }
  }

  try {
    alert(`ผ่านการตรวจเวลาและพิกัดแล้ว!\nกรุณาถ่ายรูปสดบรรยากาศในห้องเรียน / สไลด์อาจารย์ เพื่อยืนยันรับ +5 แต้ม`);
    const photoUrl = await captureLivePhotoWithStamp(`เข้าเรียน: ${it.name}`);

    it.lastCheckedDate = today;
    it.done = true;
    currentUser.points += 5;
    changeHp(5);
    pushProofRecord('เข้าเรียน', `${it.code ? `[${it.code}] ` : ''}${it.name}`, `เข้าเรียนตรงเวลา (${it.start}-${it.end})`, photoUrl, gpsTag, 5);
    fireConfetti();
    saveCurrentUser();
    renderAll();
    alert(`ยืนยันเข้าเรียน ${it.name} สำเร็จ! +5 แต้ม (โพสต์ลงแคตตาล็อกหลักฐานแล้ว)`);
  } catch (err) {
    alert(`ยกเลิกการเช็กชื่อ: ${err} (ต้องถ่ายรูปสดยืนยันเท่านั้นจึงจะได้แต้ม)`);
  }
};

window.submitProof = async function() {
  const txtEl = document.getElementById('proofText');
  const txt = (txtEl?.value || '').trim();
  if (txt.length < 10) return alert('กรุณาสรุปสิ่งที่ทำ/อ่านอย่างน้อย 10 ตัวอักษร');
  if (/^(.)\1{5,}$/.test(txt.replace(/\s/g, ''))) {
    return alert('ระบบตรวจพบการพิมพ์ข้อความซ้ำมั่วๆ กรุณาพิมพ์สรุปเนื้อหาจริงครับ');
  }
  const lastLog = (currentUser.proofLogs || [])[0];
  if (lastLog && lastLog.note === txt) {
    return alert('ห้ามใช้ข้อความสรุปซ้ำกับภารกิจก่อนหน้าครับ');
  }

  const targetId = (typeof activeFocusId !== 'undefined' && activeFocusId) || activeTimer?.id;
  const it = currentUser.items.find(i => i.id === targetId);
  if (!it) return;

  try {
    alert('กรุณาถ่ายรูปสดผลงาน สมุดจด หรือโต๊ะอ่านหนังสือ เพื่อยืนยันรับ +10 แต้ม');
    const photoUrl = await captureLivePhotoWithStamp(`ภารกิจ: ${it.name}`);

    it.done = true;
    currentUser.points += 10;
    changeHp(5);
    pushProofRecord('ภารกิจสำเร็จ', it.name, txt, photoUrl, 'ยืนยันภาพถ่ายสด', 10);
    if (txtEl) txtEl.value = '';
    document.getElementById('proofModal').classList.add('hidden');
    fireConfetti();
    saveCurrentUser();
    renderAll();
    alert(`ส่งหลักฐานสำเร็จ! รับ +10 แต้ม (โพสต์ลงแคตตาล็อกหลักฐานแล้ว)`);
  } catch (err) {
    alert(`ยกเลิกการส่งงาน: ${err} (ต้องถ่ายรูปหลักฐานสดเท่านั้นจึงจะได้รับแต้ม)`);
  }
};

window.activeIgUserData = null;
window.activeIgFilter = 'ALL';

window.openIgCatalogModal = async function(targetId, targetName) {
  let modal = document.getElementById('igCatalogModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'igCatalogModal';
    modal.style.cssText = 'position:fixed;inset:0;background:#020617;z-index:10000;display:flex;flex-direction:column;color:#fff;overflow-y:auto;';
    document.body.appendChild(modal);
  }
  modal.style.display = 'flex';
  modal.innerHTML = `<div style="margin:auto;color:#94a3b8;font-size:13px;">กำลังโหลดแคตตาล็อกหลักฐานของ ${targetName || currentUser.name}...</div>`;

  const uid = targetId || currentUser.id;
  let userData = null;
  if (uid === currentUser.id) {
    userData = currentUser;
  } else {
    try {
      const res = await fetch(`${FIREBASE_DB_URL}/users/${safeCloudKey(uid)}.json`);
      userData = await res.json();
    } catch (e) {}
  }

  if (!userData) {
    modal.innerHTML = `<div style="margin:auto;text-align:center;"><p>ไม่พบข้อมูลผู้ใช้</p><button onclick="document.getElementById('igCatalogModal').style.display='none'" class="btn btn-danger btn-sm">ปิด</button></div>`;
    return;
  }

  window.activeIgUserData = userData;
  window.activeIgFilter = 'ALL';
  renderIgCatalogBody();
};

window.setIgCatalogFilter = function(filterType) {
  window.activeIgFilter = filterType;
  renderIgCatalogBody();
};

window.renderIgCatalogBody = function() {
  const modal = document.getElementById('igCatalogModal');
  const u = window.activeIgUserData;
  if (!modal || !u) return;

  const isMe = u.id === currentUser.id;
  const bio = u.bioData || { major: 'AC30 MSU', quote: 'วินัยสร้างอิสระ', goal: '' };
  const allLogs = Array.isArray(u.proofLogs) ? u.proofLogs : [];
  const filteredLogs = allLogs.filter(lg => {
    if (window.activeIgFilter === 'CLASS') return lg.type === 'เข้าเรียน';
    if (window.activeIgFilter === 'TASK') return lg.type !== 'เข้าเรียน';
    return true;
  });

  const classCount = (u.items || []).filter(i => i.type === 'class').length;
  const avatarHtml = u.avatar
    ? `<img src="${u.avatar}" style="width:76px;height:76px;border-radius:50%;object-fit:cover;border:2px solid #334155;flex-shrink:0;">`
    : `<div style="width:76px;height:76px;border-radius:50%;background:#0f172a;border:2px solid #334155;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:bold;color:#10b981;flex-shrink:0;">${(u.name || 'U')[0]}</div>`;

  const gridHtml = filteredLogs.length
    ? filteredLogs.map((lg) => {
        const realIdx = allLogs.indexOf(lg);
        const isFlagged = lg.penalized || (Array.isArray(lg.reports) && lg.reports.length > 0);
        return `
          <div onclick="openSingleProofDetail(${realIdx})" style="position:relative;aspect-ratio:1/1;background:#0f172a;overflow:hidden;cursor:pointer;border:0.5px solid #020617;">
            ${lg.photo
              ? `<img src="${lg.photo}" style="width:100%;height:100%;object-fit:cover;filter:${isFlagged ? 'grayscale(80%) brightness(0.6)' : 'none'};">`
              : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:11px;color:#64748b;padding:6px;text-align:center;">${lg.title}</div>`
            }
            <div style="position:absolute;top:5px;right:5px;background:${isFlagged ? '#ef4444' : 'rgba(2,6,23,0.78)'};color:${isFlagged ? '#fff' : '#34d399'};font-size:9px;font-weight:bold;padding:2px 5px;border-radius:4px;">
              ${isFlagged ? 'ผิดกติกา!' : `+${lg.pts || 5}`}
            </div>
            <div style="position:absolute;bottom:0;inset-x:0;background:linear-gradient(transparent,rgba(0,0,0,0.85));padding:10px 5px 4px;font-size:9px;color:#e2e8f0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${lg.title}
            </div>
          </div>
        `;
      }).join('')
    : `<div style="grid-column:1/-1;text-align:center;color:#64748b;font-size:12px;padding:40px 16px;">ยังไม่มีโพสต์หลักฐานภาพถ่ายในหมวดนี้</div>`;

  modal.innerHTML = `
    <div style="position:sticky;top:0;z-index:10;background:#020617;border-bottom:1px solid #1e293b;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;">
      <div style="display:flex;align-items:center;gap:8px;">
        <button onclick="document.getElementById('igCatalogModal').style.display='none'" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;padding:0 4px;">&#8592;</button>
        <strong style="font-size:16px;">${u.id}</strong>
        <span style="font-size:10px;background:#064e3b;color:#34d399;padding:2px 7px;border-radius:99px;">HP ${u.hp ?? 100}%</span>
      </div>
      <button onclick="document.getElementById('igCatalogModal').style.display='none'" style="background:#1e293b;border:none;color:#cbd5e1;font-size:11px;padding:5px 10px;border-radius:8px;cursor:pointer;">ปิดหน้านี้</button>
    </div>

    <div style="padding:14px 16px 10px;max-width:480px;width:100%;margin:0 auto;">
      <div style="display:flex;align-items:center;gap:18px;margin-bottom:10px;">
        ${avatarHtml}
        <div style="flex:1;display:grid;grid-template-columns:repeat(3,1fr);text-align:center;">
          <div><div style="font-size:16px;font-weight:bold;color:#fff;">${allLogs.length}</div><div style="font-size:11px;color:#94a3b8;">หลักฐาน</div></div>
          <div><div style="font-size:16px;font-weight:bold;color:#10b981;">${u.points || 0}</div><div style="font-size:11px;color:#94a3b8;">แต้มสะสม</div></div>
          <div><div style="font-size:16px;font-weight:bold;color:#fff;">${classCount}</div><div style="font-size:11px;color:#94a3b8;">วิชาเรียน</div></div>
        </div>
      </div>

      <div style="font-size:13px;line-height:1.4;margin-bottom:12px;">
        <div style="font-weight:bold;color:#fff;">${u.name}</div>
        <div style="color:#38bdf8;font-size:12px;">${bio.major || 'นักศึกษา'}</div>
        <div style="color:#e2e8f0;font-size:12px;margin-top:2px;">${bio.quote || ''}</div>
        ${bio.goal ? `<div style="color:#94a3b8;font-size:11px;margin-top:2px;">เป้าหมาย: ${bio.goal}</div>` : ''}
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
        ${isMe
          ? `<button onclick="document.getElementById('igCatalogModal').style.display='none'; openBioModal();" style="background:#1e293b;border:none;color:#fff;font-size:12px;font-weight:bold;padding:7px;border-radius:8px;cursor:pointer;">แก้ไขโปรไฟล์ / ไบโอ</button>
             <button onclick="openIgCatalogModal('${u.id}', '${u.name}')" style="background:#1e293b;border:none;color:#38bdf8;font-size:12px;font-weight:bold;padding:7px;border-radius:8px;cursor:pointer;">รีเฟรชคลังรูป</button>`
          : `<button onclick="openIgCatalogModal('${u.id}', '${u.name}')" style="background:#1e293b;border:none;color:#38bdf8;font-size:12px;font-weight:bold;padding:7px;border-radius:8px;cursor:pointer;">รีเฟรชตรวจรูปเพื่อน</button>
             <button onclick="document.getElementById('igCatalogModal').style.display='none'; openFriendsModal();" style="background:#1e293b;border:none;color:#fff;font-size:12px;font-weight:bold;padding:7px;border-radius:8px;cursor:pointer;">กลับหน้าอันดับ</button>`
        }
      </div>
    </div>

    <div style="max-width:480px;width:100%;margin:0 auto;display:grid;grid-template-columns:repeat(3,1fr);border-top:1px solid #1e293b;border-bottom:1px solid #1e293b;">
      <button onclick="setIgCatalogFilter('ALL')" style="background:none;border:none;border-bottom:2px solid ${window.activeIgFilter === 'ALL' ? '#fff' : 'transparent'};color:${window.activeIgFilter === 'ALL' ? '#fff' : '#64748b'};padding:10px;font-size:12px;font-weight:bold;cursor:pointer;">ทั้งหมด (${allLogs.length})</button>
      <button onclick="setIgCatalogFilter('CLASS')" style="background:none;border:none;border-bottom:2px solid ${window.activeIgFilter === 'CLASS' ? '#fff' : 'transparent'};color:${window.activeIgFilter === 'CLASS' ? '#fff' : '#64748b'};padding:10px;font-size:12px;font-weight:bold;cursor:pointer;">เข้าเรียน</button>
      <button onclick="setIgCatalogFilter('TASK')" style="background:none;border:none;border-bottom:2px solid ${window.activeIgFilter === 'TASK' ? '#fff' : 'transparent'};color:${window.activeIgFilter === 'TASK' ? '#fff' : '#64748b'};padding:10px;font-size:12px;font-weight:bold;cursor:pointer;">ภารกิจ/อ่าน</button>
    </div>

    <div style="max-width:480px;width:100%;margin:0 auto;display:grid;grid-template-columns:repeat(3,1fr);gap:2px;padding-bottom:30px;">
      ${gridHtml}
    </div>
  `;
};

window.openSingleProofDetail = function(idx) {
  const u = window.activeIgUserData;
  if (!u || !u.proofLogs || !u.proofLogs[idx]) return;
  const lg = u.proofLogs[idx];
  const isMe = u.id === currentUser.id;
  const reporters = Array.isArray(lg.reports) ? lg.reports : [];
  const alreadyReported = reporters.includes(currentUser.id);

  let detailModal = document.getElementById('singleProofViewer');
  if (!detailModal) {
    detailModal = document.createElement('div');
    detailModal.id = 'singleProofViewer';
    detailModal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.92);z-index:10001;display:flex;align-items:center;justify-content:center;padding:16px;';
    document.body.appendChild(detailModal);
  }
  detailModal.style.display = 'flex';

  detailModal.innerHTML = `
    <div style="background:#0f172a;border:1px solid #334155;border-radius:16px;width:100%;max-width:380px;overflow:hidden;color:#fff;">
      <div style="padding:10px 14px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #1e293b;">
        <div>
          <strong style="font-size:13px;color:#10b981;">${u.name}</strong>
          <div style="font-size:10px;color:#94a3b8;">${lg.timeStr} • ${lg.gpsStatus || ''}</div>
        </div>
        <button onclick="document.getElementById('singleProofViewer').style.display='none'" style="background:#334155;color:#fff;border:none;border-radius:6px;padding:4px 9px;font-size:11px;cursor:pointer;">ปิด</button>
      </div>
      ${lg.photo ? `<img src="${lg.photo}" style="width:100%;max-height:360px;object-fit:contain;background:#020617;display:block;">` : ''}
      <div style="padding:12px 14px;">
        <div style="font-size:13px;font-weight:bold;color:#fff;margin-bottom:4px;">[${lg.type}] ${lg.title}</div>
        <div style="font-size:12px;color:#cbd5e1;margin-bottom:10px;">${lg.note || ''}</div>
        ${lg.penalized ? `<div style="background:rgba(239,68,68,0.18);border:1px solid #ef4444;color:#fca5a5;font-size:11px;padding:8px;border-radius:8px;margin-bottom:8px;">รูปนี้ถูกเพื่อนรายงานว่าผิดกติกา (หัก -15 แต้มแล้ว) โดย: ${reporters.join(', ')}</div>` : ''}
        ${!isMe && !alreadyReported ? `<button id="reportCheatPhotoBtn" onclick="reportFriendFraudPhoto('${u.id}', ${idx})" style="width:100%;background:#ef4444;color:#fff;border:none;font-weight:bold;font-size:12px;padding:10px;border-radius:10px;cursor:pointer;">รายงานรูปผิดกติกา / โกง (หัก -15 แต้ม)</button>` : (!isMe && alreadyReported ? `<div style="text-align:center;font-size:11px;color:#94a3b8;">คุณได้รายงานรูปนี้ไปแล้ว</div>` : '')}
      </div>
    </div>
  `;
};

window.reportFriendFraudPhoto = async function(friendId, logIdx) {
  const reason = prompt('ระบุเหตุผลที่รายงาน (เช่น เอารูปเก่ามาลง / ถ่ายรูปมั่วไม่ได้เข้าเรียนจริง):');
  if (!reason || !reason.trim()) return;

  const btn = document.getElementById('reportCheatPhotoBtn');
  if (btn) { btn.textContent = 'กำลังส่งรายงานและหักแต้ม...'; btn.disabled = true; }

  try {
    const key = safeCloudKey(friendId);
    const res = await fetch(`${FIREBASE_DB_URL}/users/${key}.json`);
    const friendData = await res.json();
    if (!friendData || !friendData.proofLogs || !friendData.proofLogs[logIdx]) {
      return alert('ไม่พบข้อมูลรูปภาพนี้บนเซิร์ฟเวอร์');
    }

    const targetLog = friendData.proofLogs[logIdx];
    if (!Array.isArray(targetLog.reports)) targetLog.reports = [];
    if (targetLog.reports.includes(currentUser.id)) {
      return alert('คุณรายงานรูปนี้ไปแล้วครับ');
    }

    targetLog.reports.push(`${currentUser.id} (${reason.trim()})`);
    if (!targetLog.penalized) {
      targetLog.penalized = true;
      friendData.points = (friendData.points || 0) - 15;
      friendData.hp = Math.max(0, (friendData.hp ?? 100) - 15);
    }

    await fetch(`${FIREBASE_DB_URL}/users/${key}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(friendData)
    });

    alert(`รายงานสำเร็จ! ระบบหัก -15 แต้มจาก "${friendData.name}" และประทับตราผิดกติกาบนรูปเรียบร้อย`);
    document.getElementById('singleProofViewer').style.display = 'none';
    window.activeIgUserData = friendData;
    renderIgCatalogBody();
  } catch (err) {
    alert('เกิดข้อผิดพลาดในการเชื่อมต่อ Cloud กรุณาลองใหม่');
  }
};

(function injectIgCatalogMenu() {
  const catMenu = document.getElementById('catMenu');
  if (!catMenu || document.getElementById('igCatalogMenuItem')) return;

  const btn = document.createElement('button');
  btn.id = 'igCatalogMenuItem';
  btn.className = 'dropdown-item';
  btn.innerHTML = `
    <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/></svg>
    <span>8. คลังหลักฐาน (IG Grid)</span>
  `;
  btn.onclick = function() {
    catMenu.classList.add('hidden');
    openIgCatalogModal(currentUser.id, currentUser.name);
  };
  catMenu.appendChild(btn);
})();

/* === 10. ระบบแจ้งเตือนแถบระบบ + หน้าตั้งค่าระดับคำพูด 3 โหมด (หยาบ / แรง / พูดดี) === */
const VOICE_TONE_PRESETS = {
  HARSH: {
    label: '1. โหมดหยาบ (ด่าปลุกจัดเต็ม)',
    desc: 'ใช้คำแรง กู/มึง ปลุกให้ตื่นตัวทันที',
    preMsg: (name, diff, start) => `เฮ้ย! วิชา ${name} จะเริ่มในอีก ${diff} นาที (${start} น.) มึงไปเรียนได้ยัง ชักช้าเดี๋ยวสายนะเว้ย!`,
    nowMsg: (name, start) => `ถึงเวลาเรียน ${name} (${start} น.) แล้วโว้ย! รีบเข้าห้องแล้วกดถ่ายรูปเช็กชื่อด่วน เดี๋ยวติดเอฟ!`,
    samples: [
      'เฮ้ย! มึงไปเรียนได้ยัง ชักช้าเดี๋ยวสายนะเว้ย ระวังติดเอฟ!',
      'ตื่นได้แล้วโว้ย! ใกล้ถึงเวลาเรียนแล้ว อย่ามัวแต่นอนอืด!',
      'จะสายแล้ว! รีบออกจากหอไปเรียนเดี๋ยวนี้ ไม่งั้นโดนหักแต้มแน่!'
    ]
  },
  STRICT: {
    label: '2. โหมดพูดแรง (จริงจัง ไม่หยาบ)',
    desc: 'เตือนตรงๆ กดดันให้รีบไป แต่ไม่มีคำหยาบ',
    preMsg: (name, diff, start) => `ใกล้ถึงเวลาเรียน ${name} ในอีก ${diff} นาที (${start} น.) แล้วนะ รีบเตรียมตัวออกจากหอได้แล้ว เดี๋ยวจะสาย!`,
    nowMsg: (name, start) => `ถึงเวลาเรียนวิชา ${name} (${start} น.) แล้ว! อย่ามัวแต่ชักช้า รีบเข้าห้องเรียนและกดเช็กชื่อทันที!`,
    samples: [
      'จะสายแล้วนะ! ใกล้ถึงเวลาเรียนแล้ว รีบออกจากหอไปเรียนได้แล้ว อย่ามัวแต่ชักช้า!',
      'หมดเวลาเล่นแล้ว! ถึงเวลาต้องไปเข้าเรียนและทำตามแผนที่วางไว้แล้วนะ!',
      'อย่าผลัดวันประกันพรุ่ง รีบไปเข้าเรียนเดี๋ยวนี้ ก่อนโควตาขาดเรียนจะหมด!'
    ]
  },
  POLITE: {
    label: '3. โหมดพูดดี (สุภาพ ให้กำลังใจ)',
    desc: 'เตือนแบบนุ่มนวล สุภาพ เป็นมิตร',
    preMsg: (name, diff, start) => `อีก ${diff} นาที จะถึงเวลาเรียนวิชา ${name} (${start} น.) แล้วครับ เตรียมตัวออกเดินทางไปเรียนกันเถอะครับ`,
    nowMsg: (name, start) => `ถึงเวลาเรียนวิชา ${name} (${start} น.) แล้วครับ ขอให้ตั้งใจเรียนและอย่าลืมกดเช็กชื่อนะครับ สู้ๆ ครับ!`,
    samples: [
      'ใกล้ถึงเวลาเข้าเรียนแล้วครับ เตรียมตัวออกเดินทางไปเรียนกันเถอะ สู้ๆ นะครับ!',
      'ได้เวลาเรียนแล้วครับ ขอให้วันนี้เป็นการเรียนที่ราบรื่น อย่าลืมเช็กชื่อนะครับ',
      'แวะมาเตือนเบาๆ ครับว่าใกล้ถึงเวลาเรียนแล้ว รีบเดินทางอย่างปลอดภัยนะครับ'
    ]
  }
};

function getCurrentVoiceToneKey() {
  const t = currentUser?.roastTone;
  return VOICE_TONE_PRESETS[t] ? t : 'HARSH';
}

window.speakRoastAlert = function(customMsg) {
  const toneKey = getCurrentVoiceToneKey();
  const preset = VOICE_TONE_PRESETS[toneKey];
  const textToSpeak = customMsg || preset.samples[Math.floor(Math.random() * preset.samples.length)];

  if (navigator.vibrate) {
    navigator.vibrate(toneKey === 'POLITE' ? [200, 100, 200] : [400, 150, 400, 150, 600]);
  }
  try {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(textToSpeak);
      utter.lang = 'th-TH';
      utter.rate = toneKey === 'POLITE' ? 1.0 : 1.08;
      utter.pitch = toneKey === 'POLITE' ? 1.05 : 1.0;
      utter.volume = 1.0;
      window.speechSynthesis.speak(utter);
    }
  } catch (e) {}
  return textToSpeak;
};

window.pushSystemRoastNotification = async function(titleText, bodyText) {
  const spokenText = speakRoastAlert(bodyText);
  if (!('Notification' in window)) return;
  if (Notification.permission === 'default') await Notification.requestPermission();
  if (Notification.permission !== 'granted') return;

  const options = {
    body: spokenText, icon: './logo.png', badge: './logo.png',
    vibrate: [400, 150, 400, 150, 600],
    tag: 'lifeflow-class-roast-' + Date.now(), renotify: true, requireInteraction: true
  };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.showNotification) { await reg.showNotification(titleText, options); return; }
    }
    new Notification(titleText, options);
  } catch (e) {
    try { new Notification(titleText, options); } catch (err) {}
  }
};

window.openAlertSettingsModal = function() {
  let modal = document.getElementById('alertSettingsModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'alertSettingsModal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,23,0.92);z-index:10002;display:flex;align-items:center;justify-content:center;padding:16px;';
    document.body.appendChild(modal);
  }

  const currentTone = getCurrentVoiceToneKey();
  const permGranted = ('Notification' in window) && Notification.permission === 'granted';

  const optionsHtml = Object.entries(VOICE_TONE_PRESETS).map(([key, item]) => {
    const isSelected = currentTone === key;
    const borderCol = isSelected ? '#10b981' : '#1e293b';
    const bgCol = isSelected ? 'rgba(16,185,129,0.12)' : '#020617';
    return `
      <label onclick="selectVoiceTone('${key}')" style="display:block;background:${bgCol};border:1.5px solid ${borderCol};border-radius:12px;padding:11px 12px;margin-bottom:8px;cursor:pointer;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <strong style="font-size:13px;color:${isSelected ? '#34d399' : '#fff'};">${item.label}</strong>
          <input type="radio" name="roastToneRadio" ${isSelected ? 'checked' : ''} style="accent-color:#10b981;width:16px;height:16px;">
        </div>
        <div style="font-size:11px;color:#94a3b8;margin-top:3px;">${item.desc}</div>
        <div style="font-size:11px;color:#cbd5e1;background:#0f172a;padding:6px 8px;border-radius:6px;margin-top:6px;border-left:3px solid ${isSelected ? '#10b981' : '#475569'};">"${item.samples[0]}"</div>
      </label>
    `;
  }).join('');

  modal.innerHTML = `
    <div style="background:#0f172a;border:1px solid #334155;border-radius:16px;width:100%;max-width:400px;padding:18px;color:#fff;position:relative;max-height:90vh;overflow-y:auto;">
      <button onclick="document.getElementById('alertSettingsModal').style.display='none'" style="position:absolute;top:14px;right:14px;background:#ef4444;color:#fff;border:none;border-radius:8px;padding:5px 10px;font-weight:bold;cursor:pointer;">ปิด</button>
      <h3 style="margin:0 0 4px;font-size:16px;color:#38bdf8;">ตั้งค่าเสียงเตือน &amp; ระดับคำพูด</h3>
      <p style="margin:0 0 12px;font-size:11px;color:#94a3b8;">เลือกระดับความโหดของเสียงพูดและข้อความแจ้งเตือนเข้าเรียน</p>
      ${optionsHtml}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px;">
        <button type="button" onclick="testSelectedVoiceTone()" style="background:#10b981;color:#020617;font-weight:bold;border:none;padding:10px;border-radius:10px;cursor:pointer;font-size:12px;">ทดสอบเสียง &amp; แถบเตือน</button>
        <button type="button" onclick="document.getElementById('alertSettingsModal').style.display='none'" style="background:#1e293b;color:#fff;font-weight:bold;border:1px solid #334155;padding:10px;border-radius:10px;cursor:pointer;font-size:12px;">บันทึกและปิด</button>
      </div>
      ${!permGranted ? `<div style="font-size:11px;color:#fca5a5;margin-top:8px;text-align:center;">* กดปุ่ม "ทดสอบเสียง &amp; แถบเตือน" เพื่อกดอนุญาตให้เด้งขึ้นแถบด้านบนมือถือ</div>` : ''}
    </div>
  `;
  modal.style.display = 'flex';
};

window.selectVoiceTone = function(toneKey) {
  if (!VOICE_TONE_PRESETS[toneKey]) return;
  currentUser.roastTone = toneKey;
  saveCurrentUser();
  renderAll();
  openAlertSettingsModal();
};

window.testSelectedVoiceTone = async function() {
  if ('Notification' in window && Notification.permission !== 'granted') {
    const p = await Notification.requestPermission();
    if (p !== 'granted') alert('กรุณากด "อนุญาต (Allow)" การแจ้งเตือนในเบราว์เซอร์ก่อนครับ');
  }
  const toneKey = getCurrentVoiceToneKey();
  const preset = VOICE_TONE_PRESETS[toneKey];
  pushSystemRoastNotification(`LifeFlow • ${preset.label}`, preset.samples[0]);
};

window.notifiedRoastKeys = JSON.parse(localStorage.getItem('lf_roast_notified') || '{}');

function checkUpcomingClassRoast() {
  if (!currentUser || !Array.isArray(currentUser.items)) return;
  const now = new Date();
  const today = todayStr();
  const dow = now.getDay();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const toneKey = getCurrentVoiceToneKey();
  const preset = VOICE_TONE_PRESETS[toneKey];

  currentUser.items.forEach(it => {
    if (it.type !== 'class' || it.lastCheckedDate === today) return;
    const isTodayClass = (it.date === today) || (Number(it.day) === dow) || (it.days && it.days.includes(dow));
    if (!isTodayClass) return;

    const startMins = timeToMins(it.start);
    const diff = startMins - nowMins;

    const keyPre = `${today}_${it.id}_pre`;
    if (diff <= 20 && diff >= 15 && !window.notifiedRoastKeys[keyPre]) {
      window.notifiedRoastKeys[keyPre] = true;
      localStorage.setItem('lf_roast_notified', JSON.stringify(window.notifiedRoastKeys));
      pushSystemRoastNotification(`LifeFlow • ใกล้เข้าเรียน ${it.name}`, preset.preMsg(it.name, diff, it.start));
    }

    const keyNow = `${today}_${it.id}_now`;
    if (diff <= 0 && diff >= -5 && !window.notifiedRoastKeys[keyNow]) {
      window.notifiedRoastKeys[keyNow] = true;
      localStorage.setItem('lf_roast_notified', JSON.stringify(window.notifiedRoastKeys));
      pushSystemRoastNotification(`LifeFlow • ถึงเวลาเรียน ${it.name}`, preset.nowMsg(it.name, it.start));
    }
  });
}

setInterval(checkUpcomingClassRoast, 30000);

(function injectAlertSettingsToUserMenu() {
  const userMenu = document.getElementById('userMenu');
  if (!userMenu || document.getElementById('userMenuAlertSettingsBtn')) return;

  const btn = document.createElement('button');
  btn.id = 'userMenuAlertSettingsBtn';
  btn.className = 'dropdown-item';
  btn.innerHTML = `
    <svg viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
    <span>ตั้งค่าเสียงเตือน (หยาบ/แรง/พูดดี)</span>
  `;
  btn.onclick = function() {
    userMenu.classList.add('hidden');
    openAlertSettingsModal();
  };
  userMenu.insertBefore(btn, userMenu.firstChild);
})();

injectTopRightFriendButton();
setInterval(() => {
  if (currentUser) syncCloudSocialState();
}, 20000);

if (typeof currentUser !== 'undefined' && currentUser) {
  renderAll();
  setTimeout(() => {
    window.saveCurrentUser();
    window.syncCloudSocialState();
  }, 600);
}
/* === 0. IOS / SAFARI VIEWPORT, TOUCH & IN-APP BANNER STYLES === */
(function injectIosCompatibilityStyles() {
  if (document.getElementById('iosCompatStyles')) return;
  const style = document.createElement('style');
  style.id = 'iosCompatStyles';
  style.textContent = `
    html, body {
      min-height: 100dvh;
      -webkit-text-size-adjust: 100%;
      -webkit-tap-highlight-color: transparent;
    }
    input, select, textarea {
      font-size: 16px !important;
    }
    .ios-full-modal {
      min-height: 100dvh;
      height: 100dvh;
      padding-bottom: max(16px, env(safe-area-inset-bottom)) !important;
      padding-top: max(14px, env(safe-area-inset-top)) !important;
    }
    #iosInAppBanner {
      position: fixed;
      top: max(12px, env(safe-area-inset-top));
      left: 12px;
      right: 12px;
      z-index: 20000;
      max-width: 520px;
      margin: 0 auto;
      background: rgba(15, 23, 42, 0.96);
      border: 1.5px solid #f59e0b;
      border-left: 5px solid #ef4444;
      border-radius: 14px;
      padding: 12px 14px;
      color: #fff;
      box-shadow: 0 14px 34px rgba(0, 0, 0, 0.75);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      transform: translateY(-140%);
      opacity: 0;
      transition: transform 0.28s cubic-bezier(0.2, 0.85, 0.3, 1), opacity 0.28s ease;
    }
    #iosInAppBanner.show {
      transform: translateY(0);
      opacity: 1;
    }
  `;
  document.head.appendChild(style);
})();

/* === 0.1 SAFARI-SAFE DATE & TIME HELPERS === */
window.todayStr = function(offsetDays = 0) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + Number(offsetDays || 0));
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

window.parseLocalDateSafe = function(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  }
  const clean = dateStr.trim().split('T')[0];
  const parts = clean.split('-').map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  const fallback = new Date(dateStr);
  return Number.isNaN(fallback.getTime())
    ? new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())
    : new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate());
};

window.timeToMins = function(t) {
  if (!t || typeof t !== 'string') return 0;
  const raw = t.trim();
  const ampmMatch = raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (ampmMatch) {
    let hrs = parseInt(ampmMatch[1], 10);
    const mins = parseInt(ampmMatch[2], 10);
    const period = ampmMatch[4].toUpperCase();
    if (period === 'PM' && hrs < 12) hrs += 12;
    if (period === 'AM' && hrs === 12) hrs = 0;
    return hrs * 60 + mins;
  }
  const parts = raw.split(':').map(v => parseInt(v, 10));
  const h = Number.isNaN(parts[0]) ? 0 : parts[0];
  const m = Number.isNaN(parts[1]) ? 0 : parts[1];
  return h * 60 + m;
};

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
  if (navigator.vibrate) {
    try { navigator.vibrate([60, 40, 100]); } catch (e) {}
  }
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
    if (rainCtx) {
      try { rainCtx.close(); } catch (e) {}
      rainCtx = null;
    }
    isRaining = false;
    if (btn) btn.textContent = 'เสียงฝนตกอ่านหนังสือ';
    return;
  }
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  rainCtx = new AudioCtx();
  if (rainCtx.state === 'suspended') rainCtx.resume().catch(() => {});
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

/* === 4. DASHBOARD รวม (แทรกเต็มความกว้างเหนือ "รายการที่ต้องทำในวันนี้") === */
window.renderDashboard = function() {
  const today = todayStr();
  const exEl = document.getElementById('examDisplay');
  if (currentUser.exam && exEl) {
    const diff = Math.ceil((parseLocalDateSafe(currentUser.exam.date) - parseLocalDateSafe(today)) / 86400000);
    exEl.textContent = diff >= 0 ? `${currentUser.exam.name}: อีก ${diff} วัน (${currentUser.exam.date})` : `${currentUser.exam.name}: ผ่านไปแล้ว`;
  }

  const listEl = document.getElementById('todayList');
  const todayCard = listEl ? listEl.closest('.card') : null;

  let headerBox = document.getElementById('bioMiniHeader');
  if (!headerBox) {
    headerBox = document.createElement('div');
    headerBox.id = 'bioMiniHeader';
  }
  headerBox.style.cssText = 'width:100%;grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;padding:10px 12px;border-radius:12px;background:#0f172a;border:1px solid #1e293b;box-sizing:border-box;';

  let widgetBox = document.getElementById('addonWidgetBox');
  if (!widgetBox) {
    widgetBox = document.createElement('div');
    widgetBox.id = 'addonWidgetBox';
  }
  widgetBox.style.cssText = 'width:100%;grid-column:1/-1;margin-bottom:14px;box-sizing:border-box;';

  if (todayCard && todayCard.parentNode) {
    if (headerBox.parentNode !== todayCard.parentNode || headerBox.nextSibling !== todayCard) {
      todayCard.parentNode.insertBefore(headerBox, todayCard);
    }
    if (widgetBox.parentNode !== todayCard.parentNode || widgetBox.previousSibling !== headerBox) {
      todayCard.parentNode.insertBefore(widgetBox, headerBox.nextSibling);
    }
  } else if (exEl && exEl.closest('.card') && exEl.closest('.card').parentNode) {
    const examCard = exEl.closest('.card');
    examCard.parentNode.insertBefore(headerBox, examCard.nextSibling);
    examCard.parentNode.insertBefore(widgetBox, headerBox.nextSibling);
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

  const riskyClasses = currentUser.items.filter(i => i.type === 'class' && (i.maxAbs - (i.absentCount || 0)) <= 1);
  const riskHtml = riskyClasses.length
    ? `<div style="background:rgba(239,68,68,0.15);border:1px solid #ef4444;color:#fca5a5;padding:10px;border-radius:10px;font-size:13px;margin-bottom:10px;">
        <strong>คำเตือนวิกฤตติด F:</strong> ${riskyClasses.map(c => `${c.name} (เหลือโควตาขาด ${Math.max(0, c.maxAbs - (c.absentCount || 0))} ครั้ง)`).join(', ')}
       </div>` : '';

  const gps = currentUser.campusGps;
  const gpsLabel = gps && gps.enabled && gps.placeName
    ? `พิกัดเรียน: ${gps.placeName} (เปิดตรวจ GPS)`
    : `ตั้งพิกัดสถานที่เรียน (GPS ปิดอยู่)`;

  const toneKey = getCurrentVoiceToneKey();
  const shortNames = { HARSH: 'โหมดหยาบ', STRICT: 'โหมดพูดแรง', POLITE: 'โหมดพูดดี' };

  widgetBox.innerHTML = `${riskHtml}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%;">
      <button id="rainToggleBtn" class="btn btn-sm" style="width:100%;background:#1e293b;border:1px solid #334155;color:#e2e8f0;padding:10px;" onclick="toggleFocusRain()">
        ${isRaining ? 'ปิดเสียงฝนตก (เล่นอยู่)' : 'เสียงฝนตกอ่านหนังสือ'}
      </button>
      <button id="openGridBtn" class="btn btn-sm" style="width:100%;background:#064e3b;border:1px solid #10b981;color:#6ee7b7;padding:10px;font-weight:bold;" onclick="openTimetableGrid()">
        ตารางเรียน (Grid)
      </button>
    </div>
    <div style="display:grid;grid-template-columns:1.4fr 1fr;gap:8px;margin-top:8px;width:100%;">
      <button id="campusGpsQuickBtn" class="btn btn-sm" style="width:100%;padding:9px;background:${gps && gps.enabled ? 'rgba(56,189,248,0.15)' : '#0f172a'};border:1px solid ${gps && gps.enabled ? '#38bdf8' : '#334155'};color:${gps && gps.enabled ? '#7dd3fc' : '#94a3b8'};font-weight:bold;" onclick="openCampusGpsModal()">${gpsLabel}</button>
      <button class="btn btn-sm" style="width:100%;padding:9px;background:#1e293b;border:1px solid #a855f7;color:#e9d5ff;font-weight:bold;" onclick="openIgCatalogModal(currentUser.id, currentUser.name)">คลังรูปหลักฐาน (IG)</button>
    </div>
    <button id="roastSettingsQuickBtn" class="btn btn-sm" style="width:100%;margin-top:8px;padding:9px;background:rgba(245,158,11,0.14);border:1px solid #f59e0b;color:#fcd34d;font-weight:bold;" onclick="openAlertSettingsModal()">
      ตั้งค่าเสียงเตือน (${shortNames[toneKey]}) &amp; ทดสอบ
    </button>
  `;

  const dow = new Date().getDay();
  const allItems = currentUser.items;
  const doneCount = allItems.filter(i => i.type === 'class' ? i.lastCheckedDate === today : i.done).length;
  const pct = allItems.length ? Math.round((doneCount / allItems.length) * 100) : 0;
  document.getElementById('weeklyPctText').textContent = `${pct}%`;
  document.getElementById('weeklyPctBar').style.width = `${pct}%`;
  document.getElementById('weeklyCountText').textContent = `ทำสำเร็จ ${doneCount} / ${allItems.length} รายการ`;

  const todayItems = currentUser.items.filter(i => (i.type === 'class' ? Number(i.day) === dow : i.date === today));
  if (!listEl) return;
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
    modal.className = 'ios-full-modal';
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
    <div style="flex:1;overflow:auto;-webkit-overflow-scrolling:touch;border:1px solid #334155;border-radius:10px;background:#020617;">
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
    modal.className = 'ios-full-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,23,0.92);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;';
    document.body.appendChild(modal);
  }

  const bio = currentUser.bioData || { quote: 'วินัยสร้างอิสระ เป้าหมายคือเกรดนิยม', major: 'สาขาการบัญชี', goal: 'ไม่ติด F และเก็บ A ให้ได้มากที่สุด' };
  const avatarSrc = currentUser.avatar || '';
  const totalClasses = (currentUser.items || []).filter(i => i.type === 'class').length;
  const totalDone = (currentUser.items || []).filter(i => i.done).length;

  modal.innerHTML = `
    <div style="background:#0f172a;border:1px solid #334155;border-radius:16px;width:100%;max-width:400px;padding:20px;color:#fff;position:relative;max-height:86dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;">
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
  const inputEl = e.target;
  const file = inputEl?.files?.[0];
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
      canvas.width = 0;
      canvas.height = 0;
      img.src = '';
      if (inputEl) inputEl.value = '';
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
window.localAudio.setAttribute('playsinline', '');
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
    #floatingMusicContainer { touch-action: none; user-select: none; -webkit-user-select: none; }
    .music-snap-anim { transition: left 0.25s cubic-bezier(.2,.8,.3,1), top 0.25s cubic-bezier(.2,.8,.3,1), transform 0.25s ease; }
  `;
  document.head.appendChild(st);
})();

window.localAudio.addEventListener('ended', () => {
  if (document.getElementById('musicLoopChk')?.checked) {
    window.localAudio.currentTime = 0;
    window.localAudio.play().catch(() => {});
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
  window.localAudio.play().catch(() => {});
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
    window.localAudio.play().catch(() => {});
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

  const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  const vw = window.visualViewport ? window.visualViewport.width : window.innerWidth;

  const isPlaying = !window.localAudio.paused && window.localPlaylist.length > 0;
  const trackName = window.localPlaylist.length
    ? window.localPlaylist[window.currentTrackIdx].name
    : 'เลือกเพลง';

  orb.style.display = window.isMusicExpanded ? 'none' : 'flex';
  card.style.display = window.isMusicExpanded ? 'block' : 'none';

  const orbW = 54;
  const cardW = 285;
  const currentTop = parseInt(container.style.top || (vh - 185), 10);
  const safeTop = Math.max(64, Math.min(vh - 110, currentTop));
  container.style.top = safeTop + 'px';

  if (window.isMusicExpanded) {
    container.style.left = window.musicSide === 'left'
      ? '12px'
      : Math.max(12, vw - cardW - 12) + 'px';
  } else {
    if (window.musicSide === 'left') {
      container.style.left = window.isMusicTucked ? '-32px' : '10px';
    } else {
      container.style.left = window.isMusicTucked
        ? (vw - 22) + 'px'
        : (vw - orbW - 10) + 'px';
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
  const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  const vw = window.visualViewport ? window.visualViewport.width : window.innerWidth;

  const container = document.createElement('div');
  container.id = 'floatingMusicContainer';
  container.className = 'music-snap-anim';
  container.style.cssText = `position:fixed;left:${vw - 64}px;top:${vh - 185}px;z-index:9990;font-family:sans-serif;`;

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
    isDragging = true; moved = false; startX = cx; startY = cy;
    origLeft = parseInt(container.style.left || 0, 10);
    origTop = parseInt(container.style.top || 0, 10);
    container.classList.remove('music-snap-anim');
  };

  const onMove = (cx, cy) => {
    if (!isDragging) return;
    const dx = cx - startX, dy = cy - startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
    if (!moved) return;
    const curVh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const curVw = window.visualViewport ? window.visualViewport.width : window.innerWidth;
    window.isMusicTucked = false;
    container.style.left = Math.max(-10, Math.min(curVw - 44, origLeft + dx)) + 'px';
    container.style.top = Math.max(64, Math.min(curVh - 110, origTop + dy)) + 'px';
  };

  const onEnd = (e) => {
    if (!isDragging) return;
    isDragging = false;
    container.classList.add('music-snap-anim');
    if (!moved) { toggleLocalPlay(e); return; }
    const curVw = window.visualViewport ? window.visualViewport.width : window.innerWidth;
    const curLeft = parseInt(container.style.left || 0, 10);
    window.musicSide = (curLeft + 25) < (curVw / 2) ? 'left' : 'right';
    updateMusicPillUI();
  };

  dragEl.addEventListener('touchstart', e => onStart(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
  window.addEventListener('touchmove', e => { if (isDragging) onMove(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
  window.addEventListener('touchend', onEnd);
  dragEl.addEventListener('mousedown', e => onStart(e.clientX, e.clientY));
  window.addEventListener('mousemove', e => { if (isDragging) onMove(e.clientX, e.clientY); });
  window.addEventListener('mouseup', onEnd);
  window.addEventListener('resize', updateMusicPillUI);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', updateMusicPillUI);
  updateMusicPillUI();
}
createFloatingMusicWidget();

/* === 8. ระบบเซิร์ฟเวอร์กลาง & ระบบเพื่อนแบบเกม (GAME FRIEND SYSTEM - REAL-TIME) === */
const FIREBASE_DB_URL = 'https://lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app';
const _baseSaveCurrentUser = window.saveCurrentUser ? window.saveCurrentUser.bind(window) : null;

function safeCloudKey(str) {
  return encodeURIComponent(String(str || '').trim().toLowerCase()).replace(/\./g, '%2E');
}

window.saveCurrentUser = function() {
  if (_baseSaveCurrentUser) _baseSaveCurrentUser();
  if (!currentUser || !currentUser.id) return;

  const key = safeCloudKey(currentUser.id);
  const payload = {
    ...currentUser,
    cloudFriends: Array.isArray(currentUser.cloudFriends) ? currentUser.cloudFriends : [],
    friendRequests: Array.isArray(currentUser.friendRequests) ? currentUser.friendRequests : [],
    sentRequests: Array.isArray(currentUser.sentRequests) ? currentUser.sentRequests : [],
    lastSyncAt: new Date().toLocaleDateString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  };

  fetch(`${FIREBASE_DB_URL}/users/${key}.json`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }).catch(() => {});
};

window.syncCloudSocialState = async function() {
  if (!currentUser || !currentUser.id) return;
  try {
    const res = await fetch(`${FIREBASE_DB_URL}/users/${safeCloudKey(currentUser.id)}.json`);
    const cloudMe = await res.json();
    if (!cloudMe) return;

    currentUser.cloudFriends = Array.isArray(cloudMe.cloudFriends) ? cloudMe.cloudFriends : (currentUser.cloudFriends || []);
    currentUser.friendRequests = Array.isArray(cloudMe.friendRequests) ? cloudMe.friendRequests : [];
    currentUser.sentRequests = Array.isArray(cloudMe.sentRequests) ? cloudMe.sentRequests : [];

    if (_baseSaveCurrentUser) _baseSaveCurrentUser();
    updateTopRightFriendBadge();
  } catch (e) {}
};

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
        id, pass, name, points: 10, hp: 100,
        lastLoginDate: todayStr(), lastPenaltyDate: todayStr(),
        inv: { skip: 0, freeze: 0 }, customRewards: [], exam: null, memo: '', items: [],
        cloudFriends: [], friendRequests: [], sentRequests: [],
        settings: { lang: 'th', theme: 'red', pause: false, roast: 'sarcastic', sound: true, apiKey: '' }
      };
      users[id] = newUser;
      saveUsers(users);
      localStorage.setItem(SESSION_KEY, id);
      bootApp(newUser);
      saveCurrentUser();
    } else {
      const targetUser = cloudUser || users[id];
      if (!targetUser || targetUser.pass !== pass) return alert('User ID หรือรหัสผ่านไม่ถูกต้อง');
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

window.injectTopRightFriendButton = function() {
  const userMenu = document.getElementById('userMenu');
  if (!userMenu || !userMenu.parentElement) return;
  const userDropdown = userMenu.parentElement;

  if (!document.getElementById('topRightFriendsBtn')) {
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'display:flex;align-items:center;gap:8px;';
    userDropdown.parentNode.insertBefore(wrapper, userDropdown);

    const friendBtn = document.createElement('button');
    friendBtn.id = 'topRightFriendsBtn';
    friendBtn.className = 'btn';
    friendBtn.title = 'จัดการเพื่อน & คำขอเป็นเพื่อน';
    friendBtn.style.cssText = 'position:relative;padding:8px 10px;display:inline-flex;align-items:center;justify-content:center;';
    friendBtn.innerHTML = `
      <svg viewBox="0 0 24 24" style="width:18px;height:18px;"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
      <span id="topRightFriendBadge" class="hidden" style="position:absolute;top:-5px;right:-5px;background:#ef4444;color:#fff;font-size:10px;font-weight:800;min-width:18px;height:18px;padding:0 4px;border-radius:999px;display:flex;align-items:center;justify-content:center;border:2px solid #09090b;box-shadow:0 2px 6px rgba(239,68,68,0.6);">0</span>
    `;
    friendBtn.onclick = () => openGameFriendManagerModal('friends');
    wrapper.appendChild(friendBtn);
    wrapper.appendChild(userDropdown);
  }
  updateTopRightFriendBadge();
};

window.updateTopRightFriendBadge = function() {
  const badge = document.getElementById('topRightFriendBadge');
  if (!badge || !currentUser) return;
  const reqCount = Array.isArray(currentUser.friendRequests) ? currentUser.friendRequests.length : 0;
  if (reqCount > 0) {
    badge.textContent = reqCount > 9 ? '9+' : String(reqCount);
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }
};

window.activeFriendTab = 'friends';
window.searchedTargetUser = null;

window.openGameFriendManagerModal = async function(defaultTab = 'friends') {
  window.activeFriendTab = defaultTab;
  let modal = document.getElementById('gameFriendManagerModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'gameFriendManagerModal';
    modal.className = 'ios-full-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.82);backdrop-filter:blur(4px);z-index:10002;display:flex;align-items:center;justify-content:center;padding:14px;';
    document.body.appendChild(modal);
  }
  modal.style.display = 'flex';
  await renderGameFriendManagerModal();
};

window.switchGameFriendTab = function(tabName) {
  window.activeFriendTab = tabName;
  renderGameFriendManagerModal();
};

window.renderGameFriendManagerModal = async function() {
  const modal = document.getElementById('gameFriendManagerModal');
  if (!modal || !currentUser) return;
  await syncCloudSocialState();

  const friendIds = Array.isArray(currentUser.cloudFriends) ? currentUser.cloudFriends : [];
  const incomingReqs = Array.isArray(currentUser.friendRequests) ? currentUser.friendRequests : [];
  const sentReqs = Array.isArray(currentUser.sentRequests) ? currentUser.sentRequests : [];

  modal.innerHTML = `
    <div style="background:var(--card, #121216);border:1px solid var(--border, #272730);border-radius:16px;width:100%;max-width:440px;padding:16px;color:var(--text, #f4f4f6);max-height:86dvh;display:flex;flex-direction:column;box-shadow:0 18px 40px rgba(0,0,0,0.75);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div>
          <strong style="font-size:16px;color:#fff;display:flex;align-items:center;gap:6px;">
            <svg viewBox="0 0 24 24" style="width:18px;height:18px;color:var(--accent, #e11d48);"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
            ระบบเพื่อน (Friends)
          </strong>
          <div style="font-size:11px;color:var(--muted, #9ca3af);margin-top:2px;">
            My ID: <strong style="color:#34d399;user-select:all;">${currentUser.id}</strong> (แตะเพื่อคัดลอก)
          </div>
        </div>
        <button onclick="document.getElementById('gameFriendManagerModal').style.display='none'" class="btn btn-danger btn-sm">ปิด</button>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;background:var(--bg, #09090b);padding:5px;border-radius:10px;border:1px solid var(--border, #272730);margin-bottom:12px;">
        <button onclick="switchGameFriendTab('friends')" style="padding:8px;border-radius:7px;border:none;font-size:12px;font-weight:700;cursor:pointer;background:${window.activeFriendTab === 'friends' ? 'var(--accent, #e11d48)' : 'transparent'};color:${window.activeFriendTab === 'friends' ? '#fff' : 'var(--muted, #9ca3af)'};">
          รายชื่อเพื่อน (${friendIds.length})
        </button>
        <button onclick="switchGameFriendTab('add')" style="padding:8px;border-radius:7px;border:none;font-size:12px;font-weight:700;cursor:pointer;background:${window.activeFriendTab === 'add' ? 'var(--accent, #e11d48)' : 'transparent'};color:${window.activeFriendTab === 'add' ? '#fff' : 'var(--muted, #9ca3af)'};">
          เพิ่มเพื่อน &amp; คำขอ
          ${incomingReqs.length > 0 ? `<span style="margin-left:4px;background:#ef4444;color:#fff;font-size:10px;padding:1px 6px;border-radius:999px;">${incomingReqs.length}</span>` : ''}
        </button>
      </div>

      <div id="gameFriendTabBody" style="overflow-y:auto;-webkit-overflow-scrolling:touch;flex:1;padding-right:2px;">
        <div style="text-align:center;color:var(--muted);font-size:12px;padding:24px;">กำลังโหลดข้อมูลจากเซิร์ฟเวอร์...</div>
      </div>
    </div>
  `;

  let allCloudUsers = {};
  try {
    const res = await fetch(`${FIREBASE_DB_URL}/users.json`);
    allCloudUsers = (await res.json()) || {};
  } catch (e) {}

  const bodyEl = document.getElementById('gameFriendTabBody');
  if (!bodyEl) return;

  if (window.activeFriendTab === 'friends') {
    if (!friendIds.length) {
      bodyEl.innerHTML = `
        <div style="text-align:center;padding:32px 16px;background:var(--card-2, #1a1a20);border:1px dashed var(--border, #272730);border-radius:12px;">
          <div style="font-size:13px;font-weight:bold;color:#fff;margin-bottom:4px;">ยังไม่มีรายชื่อเพื่อน</div>
          <div style="font-size:11px;color:var(--muted);margin-bottom:12px;">ไปที่แท็บ "เพิ่มเพื่อน &amp; คำขอ" เพื่อค้นหาเพื่อนด้วย ID หรือชื่อ</div>
          <button onclick="switchGameFriendTab('add')" class="btn btn-primary btn-sm">+ ค้นหาเพื่อนเลย</button>
        </div>
      `;
      return;
    }

    bodyEl.innerHTML = friendIds.map(fid => {
      const f = allCloudUsers[safeCloudKey(fid)] || Object.values(allCloudUsers).find(u => u.id === fid);
      if (!f) return '';
      const fBio = f.bioData || {};
      const avatarHtml = f.avatar
        ? `<img src="${f.avatar}" style="width:42px;height:42px;border-radius:50%;object-fit:cover;border:2px solid #10b981;flex-shrink:0;">`
        : `<div style="width:42px;height:42px;border-radius:50%;background:#064e3b;border:2px solid #10b981;display:flex;align-items:center;justify-content:center;font-weight:bold;color:#34d399;font-size:15px;flex-shrink:0;">${(f.name || 'U')[0]}</div>`;

      return `
        <div style="background:var(--card-2, #1a1a20);border:1px solid var(--border, #272730);border-radius:12px;padding:11px 12px;margin-bottom:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
              ${avatarHtml}
              <div style="min-width:0;">
                <div style="font-size:13px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${f.name || f.id}</div>
                <div style="font-size:11px;color:var(--muted);">ID: ${f.id} • ${fBio.major || 'นักศึกษา'}</div>
                <div style="font-size:10px;color:#34d399;margin-top:2px;">● อัปเดต: ${f.lastSyncAt || 'ออนไลน์'}</div>
              </div>
            </div>
            <div style="text-align:right;flex-shrink:0;">
              <div style="font-size:13px;font-weight:800;color:#34d399;">${f.points || 0} pts</div>
              <div style="font-size:10px;color:var(--muted);">HP ${f.hp ?? 100}%</div>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:8px;padding-top:8px;border-top:1px solid var(--border, #272730);">
            <button onclick="document.getElementById('gameFriendManagerModal').style.display='none'; openIgCatalogModal('${f.id}', '${f.name || f.id}');" class="btn btn-sm" style="border-color:#a855f7;color:#e9d5ff;">คลังรูป (IG)</button>
            <button onclick="removeCloudFriend('${f.id}', '${f.name || f.id}')" class="btn btn-danger btn-sm">ลบเพื่อน</button>
          </div>
        </div>
      `;
    }).join('');
    return;
  }

  let searchResultHtml = '';
  if (window.searchedTargetUser) {
    const t = window.searchedTargetUser;
    const tBio = t.bioData || {};
    const isAlreadyFriend = friendIds.includes(t.id);
    const isSent = sentReqs.includes(t.id);
    const hasIncomingFromTarget = incomingReqs.some(r => r.id === t.id);

    const tAvatar = t.avatar
      ? `<img src="${t.avatar}" style="width:44px;height:44px;border-radius:50%;object-fit:cover;border:2px solid var(--accent);flex-shrink:0;">`
      : `<div style="width:44px;height:44px;border-radius:50%;background:var(--accent-soft);border:2px solid var(--accent);display:flex;align-items:center;justify-content:center;font-weight:bold;color:var(--accent);font-size:16px;flex-shrink:0;">${(t.name || 'U')[0]}</div>`;

    let actionBtnHtml = '';
    if (isAlreadyFriend) {
      actionBtnHtml = `<span class="badge badge-ok">เป็นเพื่อนกันแล้ว</span>`;
    } else if (hasIncomingFromTarget) {
      actionBtnHtml = `<button onclick="acceptFriendRequest('${t.id}')" class="btn btn-ok btn-sm">ยอมรับคำขอ</button>`;
    } else if (isSent) {
      actionBtnHtml = `<button disabled class="btn btn-sm" style="opacity:0.65;cursor:not-allowed;">ส่งคำขอแล้ว</button>`;
    } else {
      actionBtnHtml = `<button id="sendFriendReqBtn" onclick="sendFriendRequest('${t.id}')" class="btn btn-primary btn-sm">+ ส่งคำขอเป็นเพื่อน</button>`;
    }

    searchResultHtml = `
      <div style="margin-top:10px;background:var(--card-2, #1a1a20);border:1px solid var(--accent, #e11d48);border-radius:12px;padding:11px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
          ${tAvatar}
          <div style="min-width:0;">
            <div style="font-size:13px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${t.name || t.id}</div>
            <div style="font-size:11px;color:var(--muted);">ID: ${t.id} • ${tBio.major || 'นักศึกษา'}</div>
            <div style="font-size:10px;color:#34d399;">${t.points || 0} pts • HP ${t.hp ?? 100}%</div>
          </div>
        </div>
        <div style="flex-shrink:0;">${actionBtnHtml}</div>
      </div>
    `;
  }

  const incomingHtml = incomingReqs.length
    ? incomingReqs.map(req => {
        const latestReqUser = allCloudUsers[safeCloudKey(req.id)] || req;
        const rBio = latestReqUser.bioData || {};
        const rAvatar = latestReqUser.avatar
          ? `<img src="${latestReqUser.avatar}" style="width:40px;height:40px;border-radius:50%;object-fit:cover;border:1.5px solid #f59e0b;flex-shrink:0;">`
          : `<div style="width:40px;height:40px;border-radius:50%;background:#1e293b;border:1.5px solid #f59e0b;display:flex;align-items:center;justify-content:center;font-weight:bold;color:#fbbf24;font-size:14px;flex-shrink:0;">${(latestReqUser.name || 'U')[0]}</div>`;

        return `
          <div style="background:var(--card-2, #1a1a20);border:1px solid var(--border, #272730);border-radius:12px;padding:10px 12px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div style="display:flex;align-items:center;gap:9px;min-width:0;">
              ${rAvatar}
              <div style="min-width:0;">
                <div style="font-size:13px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${latestReqUser.name || req.id}</div>
                <div style="font-size:11px;color:var(--muted);">ID: ${req.id} • ${rBio.major || 'นักศึกษา'}</div>
              </div>
            </div>
            <div style="display:flex;gap:6px;flex-shrink:0;">
              <button onclick="acceptFriendRequest('${req.id}')" class="btn btn-ok btn-sm">ยอมรับ</button>
              <button onclick="declineFriendRequest('${req.id}')" class="btn btn-danger btn-sm">ปฏิเสธ</button>
            </div>
          </div>
        `;
      }).join('')
    : `<div style="text-align:center;color:var(--muted);font-size:12px;padding:18px;background:var(--bg, #09090b);border:1px dashed var(--border);border-radius:10px;">ไม่มีคำขอเป็นเพื่อนที่เข้ามาในขณะนี้</div>`;

  bodyEl.innerHTML = `
    <div style="background:var(--bg, #09090b);border:1px solid var(--border, #272730);border-radius:12px;padding:12px;margin-bottom:14px;">
      <div style="font-size:12px;font-weight:700;color:#fff;margin-bottom:8px;">ค้นหาผู้เล่น (Search Player)</div>
      <div style="display:flex;gap:6px;">
        <input id="gameFriendSearchInput" type="text" placeholder="พิมพ์ ID หรือชื่อเพื่อน..." value="${window.searchedTargetUser ? window.searchedTargetUser.id : ''}" onkeydown="if(event.key==='Enter') searchPlayerProfile()" style="flex:1;" />
        <button id="gameFriendSearchBtn" onclick="searchPlayerProfile()" class="btn btn-primary btn-sm" style="flex-shrink:0;">ค้นหา</button>
      </div>
      ${searchResultHtml}
    </div>
    <div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <span style="font-size:12px;font-weight:700;color:#fff;">คำขอเป็นเพื่อนที่เข้ามา (${incomingReqs.length})</span>
        <button onclick="renderGameFriendManagerModal()" class="btn btn-sm" style="font-size:11px;padding:3px 8px;">รีเฟรช</button>
      </div>
      ${incomingHtml}
    </div>
  `;
};

window.searchPlayerProfile = async function() {
  const inp = document.getElementById('gameFriendSearchInput');
  const btn = document.getElementById('gameFriendSearchBtn');
  const keyword = (inp?.value || '').trim().toLowerCase();
  if (!keyword) return alert('กรุณาพิมพ์ ID หรือชื่อของเพื่อนก่อนกดค้นหาครับ');

  if (btn) { btn.textContent = 'กำลังค้นหา...'; btn.disabled = true; }
  try {
    const res = await fetch(`${FIREBASE_DB_URL}/users.json`);
    const allUsers = (await res.json()) || {};
    const found = Object.values(allUsers).find(u =>
      String(u.id || '').toLowerCase() === keyword ||
      String(u.name || '').toLowerCase() === keyword
    );

    if (!found) {
      window.searchedTargetUser = null;
      alert(`ไม่พบผู้ใช้งาน "${inp.value.trim()}" ในระบบ`);
    } else if (String(found.id).toLowerCase() === String(currentUser.id).toLowerCase()) {
      window.searchedTargetUser = null;
      alert('ไม่สามารถส่งคำขอเป็นเพื่อนถึงตัวเองได้ครับ');
    } else {
      window.searchedTargetUser = found;
    }
    renderGameFriendManagerModal();
  } catch (e) {
    alert('เกิดข้อผิดพลาดในการค้นหา กรุณาลองใหม่อีกครั้ง');
  } finally {
    if (btn) { btn.textContent = 'ค้นหา'; btn.disabled = false; }
  }
};

window.sendFriendRequest = async function(targetId) {
  const btn = document.getElementById('sendFriendReqBtn');
  if (btn) { btn.textContent = 'กำลังส่ง...'; btn.disabled = true; }

  try {
    const targetKey = safeCloudKey(targetId);
    const res = await fetch(`${FIREBASE_DB_URL}/users/${targetKey}.json`);
    const targetUser = await res.json();
    if (!targetUser) return alert('ไม่พบข้อมูลผู้รับคำขอ');

    if (!Array.isArray(targetUser.friendRequests)) targetUser.friendRequests = [];
    if (!Array.isArray(targetUser.cloudFriends)) targetUser.cloudFriends = [];

    if (targetUser.cloudFriends.includes(currentUser.id)) {
      alert('คุณเป็นเพื่อนกับผู้ใช้นี้อยู่แล้ว');
    } else if (!targetUser.friendRequests.some(r => r.id === currentUser.id)) {
      targetUser.friendRequests.push({
        id: currentUser.id,
        name: currentUser.name,
        sentAt: new Date().toISOString()
      });
      await fetch(`${FIREBASE_DB_URL}/users/${targetKey}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(targetUser)
      });
    }

    if (!Array.isArray(currentUser.sentRequests)) currentUser.sentRequests = [];
    if (!currentUser.sentRequests.includes(targetId)) {
      currentUser.sentRequests.push(targetId);
    }
    saveCurrentUser();
    renderGameFriendManagerModal();
  } catch (e) {
    alert('ส่งคำขอไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ต');
  }
};

window.acceptFriendRequest = async function(senderId) {
  try {
    const senderKey = safeCloudKey(senderId);
    const res = await fetch(`${FIREBASE_DB_URL}/users/${senderKey}.json`);
    const senderUser = await res.json();

    if (senderUser) {
      if (!Array.isArray(senderUser.cloudFriends)) senderUser.cloudFriends = [];
      if (!senderUser.cloudFriends.includes(currentUser.id)) {
        senderUser.cloudFriends.push(currentUser.id);
      }
      senderUser.sentRequests = (senderUser.sentRequests || []).filter(id => id !== currentUser.id);
      await fetch(`${FIREBASE_DB_URL}/users/${senderKey}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(senderUser)
      });
    }

    if (!Array.isArray(currentUser.cloudFriends)) currentUser.cloudFriends = [];
    if (!currentUser.cloudFriends.includes(senderId)) {
      currentUser.cloudFriends.push(senderId);
    }
    currentUser.friendRequests = (currentUser.friendRequests || []).filter(r => r.id !== senderId);

    saveCurrentUser();
    updateTopRightFriendBadge();
    renderGameFriendManagerModal();
    if (document.getElementById('friendsSystemModal')?.style.display === 'flex') {
      renderFriendsModalContent();
    }
  } catch (e) {
    alert('เกิดข้อผิดพลาดในการยอมรับคำขอ กรุณาลองใหม่');
  }
};

window.declineFriendRequest = async function(senderId) {
  try {
    currentUser.friendRequests = (currentUser.friendRequests || []).filter(r => r.id !== senderId);
    saveCurrentUser();
    updateTopRightFriendBadge();

    const senderKey = safeCloudKey(senderId);
    const res = await fetch(`${FIREBASE_DB_URL}/users/${senderKey}.json`);
    const senderUser = await res.json();
    if (senderUser && Array.isArray(senderUser.sentRequests)) {
      senderUser.sentRequests = senderUser.sentRequests.filter(id => id !== currentUser.id);
      await fetch(`${FIREBASE_DB_URL}/users/${senderKey}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(senderUser)
      });
    }

    renderGameFriendManagerModal();
  } catch (e) {
    alert('เกิดข้อผิดพลาดในการปฏิเสธคำขอ');
  }
};

window.removeCloudFriend = async function(friendId, friendName) {
  if (!confirm(`ต้องการลบ "${friendName}" ออกจากรายชื่อเพื่อนใช่ไหม?`)) return;
  currentUser.cloudFriends = (currentUser.cloudFriends || []).filter(id => id !== friendId);
  saveCurrentUser();

  try {
    const fKey = safeCloudKey(friendId);
    const res = await fetch(`${FIREBASE_DB_URL}/users/${fKey}.json`);
    const fUser = await res.json();
    if (fUser && Array.isArray(fUser.cloudFriends)) {
      fUser.cloudFriends = fUser.cloudFriends.filter(id => id !== currentUser.id);
      await fetch(`${FIREBASE_DB_URL}/users/${fKey}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fUser)
      });
    }
  } catch (e) {}

  renderGameFriendManagerModal();
  if (document.getElementById('friendsSystemModal')?.style.display === 'flex') {
    renderFriendsModalContent();
  }
};

window.openFriendsModal = function() {
  let modal = document.getElementById('friendsSystemModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'friendsSystemModal';
    modal.className = 'ios-full-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.82);backdrop-filter:blur(4px);z-index:9999;display:flex;align-items:center;justify-content:center;padding:14px;';
    document.body.appendChild(modal);
  }
  modal.style.display = 'flex';
  renderFriendsModalContent();
};

window.renderFriendsModalContent = async function() {
  const modal = document.getElementById('friendsSystemModal');
  if (!modal || !currentUser) return;
  await syncCloudSocialState();
  const friendIds = Array.isArray(currentUser.cloudFriends) ? currentUser.cloudFriends : [];

  modal.innerHTML = `
    <div style="background:var(--card, #121216);border:1px solid var(--border, #272730);border-radius:16px;width:100%;max-width:420px;padding:16px;color:var(--text, #f4f4f6);max-height:86dvh;display:flex;flex-direction:column;box-shadow:0 18px 40px rgba(0,0,0,0.75);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div>
          <strong style="font-size:16px;color:#10b981;">ตารางอันดับวินัย (Leaderboard)</strong>
          <div style="font-size:11px;color:var(--muted);">แข่งขันวินัยกับเพื่อน (${friendIds.length} เพื่อน)</div>
        </div>
        <div style="display:flex;gap:6px;">
          <button onclick="renderFriendsModalContent()" class="btn btn-sm" style="color:#38bdf8;border-color:#334155;">รีเฟรช</button>
          <button onclick="document.getElementById('friendsSystemModal').style.display='none'" class="btn btn-danger btn-sm">ปิด</button>
        </div>
      </div>
      <div id="cloudLeaderboardContainer" style="overflow-y:auto;-webkit-overflow-scrolling:touch;flex:1;padding-right:2px;">
        <div style="text-align:center;color:var(--muted);font-size:12px;padding:24px;">กำลังดึงอันดับล่าสุดจากเซิร์ฟเวอร์กลาง...</div>
      </div>
    </div>
  `;

  let allCloudUsers = {};
  try {
    const res = await fetch(`${FIREBASE_DB_URL}/users.json`);
    allCloudUsers = (await res.json()) || {};
  } catch (e) {}

  const myBio = currentUser.bioData || { major: 'นักสู้ชีวิต', quote: '' };
  const leaderboard = [
    {
      isMe: true, id: currentUser.id, name: currentUser.name,
      points: currentUser.points || 0, hp: currentUser.hp ?? 100,
      major: myBio.major || '', quote: myBio.quote || '', avatar: currentUser.avatar || '',
      classCount: (currentUser.items || []).filter(i => i.type === 'class').length,
      lastSyncAt: 'ออนไลน์ตอนนี้'
    }
  ];

  friendIds.forEach(fid => {
    const fData = allCloudUsers[safeCloudKey(fid)] || Object.values(allCloudUsers).find(u => u.id === fid);
    if (fData) {
      const fBio = fData.bioData || {};
      leaderboard.push({
        isMe: false, id: fData.id, name: fData.name || fData.id,
        points: fData.points || 0, hp: fData.hp ?? 100,
        major: fBio.major || '', quote: fBio.quote || '', avatar: fData.avatar || '',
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
      ? `<img src="${person.avatar}" style="width:38px;height:38px;border-radius:50%;object-fit:cover;border:2px solid ${rankColor};flex-shrink:0;">`
      : `<div style="width:38px;height:38px;border-radius:50%;background:#064e3b;border:2px solid ${rankColor};display:flex;align-items:center;justify-content:center;font-weight:bold;color:#34d399;font-size:14px;flex-shrink:0;">${(person.name || 'U')[0]}</div>`;

    return `
      <div style="background:${person.isMe ? 'rgba(16,185,129,0.12)' : 'var(--card-2, #1a1a20)'};border:1px solid ${person.isMe ? '#10b981' : 'var(--border, #272730)'};border-radius:12px;padding:11px 12px;margin-bottom:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div style="display:flex;align-items:center;gap:9px;min-width:0;">
            <span style="font-weight:800;font-size:14px;color:${rankColor};width:24px;flex-shrink:0;">#${rankNum}</span>
            ${avatarHtml}
            <div style="min-width:0;">
              <div style="font-size:13px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                ${person.name} ${person.isMe ? '<span style="font-size:10px;background:#10b981;color:#020617;padding:1px 6px;border-radius:99px;margin-left:3px;">คุณ</span>' : ''}
              </div>
              <div style="font-size:11px;color:var(--muted);">ID: ${person.id} • ${person.major || 'นักศึกษา'} (${person.classCount} วิชา)</div>
            </div>
          </div>
          <div style="text-align:right;flex-shrink:0;">
            <div style="font-size:14px;font-weight:800;color:#34d399;">${person.points} pts</div>
            <div style="font-size:10px;color:${hpColor};">HP ${person.hp}%</div>
          </div>
        </div>
        ${person.quote ? `<div style="font-size:11px;color:#cbd5e1;margin-top:6px;padding-top:6px;border-top:1px dashed var(--border, #272730);">"${person.quote}"</div>` : ''}
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
          <span style="font-size:10px;color:var(--muted);">อัปเดต: ${person.lastSyncAt}</span>
          <button onclick="openIgCatalogModal('${person.id}', '${person.name}')" class="btn btn-sm" style="border-color:#a855f7;color:#e9d5ff;padding:2px 8px;font-size:10px;">คลังรูป (IG)</button>
        </div>
      </div>
    `;
  }).join('');
};

(function injectFriendsIntoCatMenu() {
  const catMenu = document.getElementById('catMenu');
  if (!catMenu) return;
  const existing = document.getElementById('friendsCustomMenuItem');
  if (existing) existing.remove();

  const btn = document.createElement('button');
  btn.id = 'friendsCustomMenuItem';
  btn.className = 'dropdown-item';
  btn.innerHTML = `
    <svg viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
    <span>7. ตารางอันดับวินัย (Leaderboard)</span>
  `;
  btn.onclick = function() {
    catMenu.classList.add('hidden');
    openFriendsModal();
  };
  catMenu.appendChild(btn);
})();

/* === 9. ระบบกันโกง 3 ชั้น + แคตตาล็อกหลักฐานสไตล์ IG Grid & ระบบรายงาน === */
function calcDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const toRad = x => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

window.captureLivePhotoWithStamp = function(labelText) {
  return new Promise((resolve, reject) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.setAttribute('capture', 'environment');
    inp.style.cssText = 'position:fixed;left:-9999px;opacity:0;pointer-events:none;';
    document.body.appendChild(inp);

    let settled = false;
    const cleanup = () => {
      try { inp.value = ''; } catch (e) {}
      try { inp.remove(); } catch (e) {}
    };
    const doneResolve = (val) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(val);
    };
    const doneReject = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    inp.onchange = e => {
      const f = e.target.files?.[0];
      if (!f) return doneReject('ไม่ได้ถ่ายรูปยืนยัน');
      const r = new FileReader();
      r.onerror = () => doneReject('อ่านไฟล์รูปไม่สำเร็จ');
      r.onload = ev => {
        const img = new Image();
        img.onerror = () => doneReject('อ่านไฟล์รูปไม่สำเร็จ');
        img.onload = () => {
          try {
            const c = document.createElement('canvas');
            const maxDim = 540;
            const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
            c.width = Math.max(1, Math.round((img.width || 540) * scale));
            c.height = Math.max(1, Math.round((img.height || 540) * scale));
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0, c.width, c.height);
            const t = new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
            ctx.fillStyle = 'rgba(2,6,23,0.8)';
            ctx.fillRect(0, Math.max(0, c.height - 34), c.width, 34);
            ctx.fillStyle = '#34d399';
            ctx.font = 'bold 12px sans-serif';
            ctx.fillText(`✓ ${labelText} | ${t}`, 10, c.height - 12);
            const outUrl = c.toDataURL('image/jpeg', 0.65);
            c.width = 0;
            c.height = 0;
            img.src = '';
            doneResolve(outUrl);
          } catch (drawErr) {
            doneReject('ประมวลผลรูปภาพไม่สำเร็จ');
          }
        };
        img.src = ev.target.result;
      };
      r.readAsDataURL(f);
    };

    inp.click();
  });
};

window.openCampusGpsModal = function() {
  let modal = document.getElementById('campusGpsModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'campusGpsModal';
    modal.className = 'ios-full-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,23,0.92);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;';
    document.body.appendChild(modal);
  }
  const gps = currentUser.campusGps || { enabled: false, placeName: '', lat: '', lng: '', radius: 1500 };

  modal.innerHTML = `
    <div style="background:#0f172a;border:1px solid #334155;border-radius:16px;width:100%;max-width:400px;padding:18px;color:#fff;position:relative;max-height:86dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;">
      <button onclick="document.getElementById('campusGpsModal').style.display='none'" style="position:absolute;top:14px;right:14px;background:#ef4444;color:#fff;border:none;border-radius:8px;padding:5px 10px;font-weight:bold;cursor:pointer;">ปิด</button>
      <h3 style="margin:0 0 4px;font-size:16px;color:#38bdf8;">ตั้งค่าสถานที่เรียน (GPS)</h3>
      <p style="margin:0 0 12px;font-size:11px;color:#94a3b8;">กำหนดพิกัดมหาวิทยาลัย/อาคารเรียน เพื่อป้องกันการแอบเช็กชื่อจากที่หอพัก</p>
      <label style="display:flex;align-items:center;gap:8px;background:#020617;border:1px solid #1e293b;padding:10px;border-radius:10px;margin-bottom:10px;cursor:pointer;">
        <input id="gpsEnabledChk" type="checkbox" ${gps.enabled ? 'checked' : ''} style="accent-color:#10b981;width:16px;height:16px;">
        <span style="font-size:13px;font-weight:bold;color:#10b981;">เปิดบังคับตรวจ GPS ตอนเช็กชื่อเข้าเรียน</span>
      </label>
      <div style="display:flex;flex-direction:column;gap:8px;font-size:12px;">
        <div>
          <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">ชื่อสถานที่เรียน / มหาวิทยาลัย</label>
          <input id="gpsPlaceInput" type="text" value="${gps.placeName || ''}" placeholder="เช่น มหาวิทยาลัยมหาสารคาม" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;">
        </div>
        <button type="button" id="detectGpsBtn" onclick="detectCurrentCampusGps()" style="background:#1e3a8a;border:1px solid #3b82f6;color:#93c5fd;font-weight:bold;padding:9px;border-radius:8px;cursor:pointer;">ดึงพิกัด GPS ปัจจุบัน (กดตอนอยู่มหาลัย)</button>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <div>
            <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">ละติจูด (Latitude)</label>
            <input id="gpsLatInput" type="number" step="any" value="${gps.lat || ''}" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px;border-radius:8px;">
          </div>
          <div>
            <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">ลองจิจูด (Longitude)</label>
            <input id="gpsLngInput" type="number" step="any" value="${gps.lng || ''}" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px;border-radius:8px;">
          </div>
        </div>
        <div>
          <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">รัศมีที่อนุญาตให้เช็กชื่อ (เมตร)</label>
          <input id="gpsRadiusInput" type="number" value="${gps.radius || 1500}" min="100" max="10000" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;">
        </div>
        <button type="button" onclick="saveCampusGps()" style="background:#10b981;color:#020617;font-weight:bold;border:none;padding:10px;border-radius:10px;cursor:pointer;margin-top:4px;">บันทึกพิกัดสถานที่เรียน</button>
      </div>
    </div>
  `;
  modal.style.display = 'flex';
};

window.detectCurrentCampusGps = function() {
  const btn = document.getElementById('detectGpsBtn');
  if (!navigator.geolocation) return alert('อุปกรณ์นี้ไม่รองรับ GPS');
  if (btn) { btn.textContent = 'กำลังจับสัญญาณดาวเทียม...'; btn.disabled = true; }

  navigator.geolocation.getCurrentPosition(
    pos => {
      document.getElementById('gpsLatInput').value = pos.coords.latitude.toFixed(6);
      document.getElementById('gpsLngInput').value = pos.coords.longitude.toFixed(6);
      document.getElementById('gpsEnabledChk').checked = true;
      if (btn) { btn.textContent = '✓ ดึงพิกัดสำเร็จ! กดบันทึกด้านล่างได้เลย'; btn.disabled = false; }
    },
    () => {
      alert('ไม่สามารถดึงพิกัดได้: กรุณาเปิด Location ในมือถือและอนุญาตสิทธิ์ให้เบราว์เซอร์');
      if (btn) { btn.textContent = 'ดึงพิกัด GPS ปัจจุบัน (ลองใหม่อีกครั้ง)'; btn.disabled = false; }
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
};

window.saveCampusGps = function() {
  const enabled = document.getElementById('gpsEnabledChk').checked;
  const placeName = document.getElementById('gpsPlaceInput').value.trim();
  const lat = parseFloat(document.getElementById('gpsLatInput').value);
  const lng = parseFloat(document.getElementById('gpsLngInput').value);
  const radius = Math.max(100, parseInt(document.getElementById('gpsRadiusInput').value || '1500', 10));

  if (enabled && (!placeName || isNaN(lat) || isNaN(lng))) {
    return alert('กรุณากรอกชื่อสถานที่เรียน และกดดึงพิกัด GPS ให้ครบก่อนเปิดใช้งานครับ');
  }
  currentUser.campusGps = { enabled, placeName, lat, lng, radius };
  saveCurrentUser();
  renderAll();
  alert('บันทึกพิกัดสถานที่เรียนเรียบร้อย!');
  document.getElementById('campusGpsModal').style.display = 'none';
};

function pushProofRecord(typeLabel, title, note, photoDataUrl, gpsStatus, ptsEarned) {
  if (!Array.isArray(currentUser.proofLogs)) currentUser.proofLogs = [];
  currentUser.proofLogs.unshift({
    id: 'pf_' + Date.now(),
    type: typeLabel, title, note: note || '', photo: photoDataUrl || '',
    gpsStatus: gpsStatus || '', pts: ptsEarned || 5, reports: [], penalized: false,
    timeStr: new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  });
  if (currentUser.proofLogs.length > 9) currentUser.proofLogs = currentUser.proofLogs.slice(0, 9);
}

window.attendClass = async function(id, attended) {
  const it = currentUser.items.find(i => i.id === id);
  if (!it) return;
  const today = todayStr();
  if (it.lastCheckedDate === today) return alert('คุณเช็คชื่อวิชานี้ของวันนี้ไปแล้ว!');

  if (!attended) {
    it.lastCheckedDate = today;
    it.done = true;
    if (navigator.vibrate) {
      try { navigator.vibrate([250, 100, 250]); } catch (e) {}
    }
    it.absentCount = (it.absentCount || 0) + 1;
    currentUser.points -= 10;
    changeHp(-15);
    const remain = it.maxAbs - it.absentCount;
    saveCurrentUser();
    renderAll();
    return alert(`ขาดเรียน ${it.name}! โดนหัก -10 แต้ม (ขาดไปแล้ว ${it.absentCount}/${it.maxAbs} ครั้ง | เหลือโควตา ${Math.max(0, remain)} ครั้ง)`);
  }

  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const startMins = timeToMins(it.start);
  const endMins = timeToMins(it.end);
  if (nowMins < startMins - 15 || nowMins > Math.max(startMins + 45, endMins)) {
    return alert(`หมดเวลาหรือยังไม่ถึงเวลาเช็กชื่อ!\nวิชา ${it.name} (${it.start}-${it.end}) เช็กชื่อได้เฉพาะช่วงก่อนเริ่ม 15 นาที จนถึงหลังเริ่ม 45 นาทีเท่านั้น`);
  }

  let gpsTag = 'ไม่ได้เปิดตรวจ GPS';
  const gps = currentUser.campusGps;
  if (gps && gps.enabled && !isNaN(gps.lat) && !isNaN(gps.lng)) {
    if (!navigator.geolocation) return alert('อุปกรณ์ไม่รองรับ GPS ไม่สามารถเช็กชื่อได้');
    try {
      const pos = await new Promise((res, rej) => {
        navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 10000 });
      });
      const dist = Math.round(calcDistanceMeters(pos.coords.latitude, pos.coords.longitude, gps.lat, gps.lng));
      if (dist > gps.radius) {
        return alert(`เช็กชื่อไม่ผ่าน! คุณอยู่ห่างจาก "${gps.placeName}" ประมาณ ${dist.toLocaleString()} เมตร (อนุญาตไม่เกิน ${gps.radius.toLocaleString()} เมตร)`);
      }
      gpsTag = `ยืนยัน GPS: ${gps.placeName} (ห่าง ${dist} ม.)`;
    } catch (e) {
      return alert('กรุณาเปิด GPS (Location) และอนุญาตสิทธิ์ตำแหน่งที่ตั้งก่อนกดเข้าเรียนครับ');
    }
  }

  try {
    alert(`ผ่านการตรวจเวลาและพิกัดแล้ว!\nกรุณาถ่ายรูปสดบรรยากาศในห้องเรียน / สไลด์อาจารย์ เพื่อยืนยันรับ +5 แต้ม`);
    const photoUrl = await captureLivePhotoWithStamp(`เข้าเรียน: ${it.name}`);

    it.lastCheckedDate = today;
    it.done = true;
    currentUser.points += 5;
    changeHp(5);
    pushProofRecord('เข้าเรียน', `${it.code ? `[${it.code}] ` : ''}${it.name}`, `เข้าเรียนตรงเวลา (${it.start}-${it.end})`, photoUrl, gpsTag, 5);
    fireConfetti();
    saveCurrentUser();
    renderAll();
    alert(`ยืนยันเข้าเรียน ${it.name} สำเร็จ! +5 แต้ม (โพสต์ลงแคตตาล็อกหลักฐานแล้ว)`);
  } catch (err) {
    alert(`ยกเลิกการเช็กชื่อ: ${err} (ต้องถ่ายรูปสดยืนยันเท่านั้นจึงจะได้แต้ม)`);
  }
};

window.submitProof = async function() {
  const txtEl = document.getElementById('proofText');
  const txt = (txtEl?.value || '').trim();
  if (txt.length < 10) return alert('กรุณาสรุปสิ่งที่ทำ/อ่านอย่างน้อย 10 ตัวอักษร');
  if (/^(.)\1{5,}$/.test(txt.replace(/\s/g, ''))) {
    return alert('ระบบตรวจพบการพิมพ์ข้อความซ้ำมั่วๆ กรุณาพิมพ์สรุปเนื้อหาจริงครับ');
  }
  const lastLog = (currentUser.proofLogs || [])[0];
  if (lastLog && lastLog.note === txt) {
    return alert('ห้ามใช้ข้อความสรุปซ้ำกับภารกิจก่อนหน้าครับ');
  }

  const targetId = (typeof activeFocusId !== 'undefined' && activeFocusId) || activeTimer?.id;
  const it = currentUser.items.find(i => i.id === targetId);
  if (!it) return;

  try {
    alert('กรุณาถ่ายรูปสดผลงาน สมุดจด หรือโต๊ะอ่านหนังสือ เพื่อยืนยันรับ +10 แต้ม');
    const photoUrl = await captureLivePhotoWithStamp(`ภารกิจ: ${it.name}`);

    it.done = true;
    currentUser.points += 10;
    changeHp(5);
    pushProofRecord('ภารกิจสำเร็จ', it.name, txt, photoUrl, 'ยืนยันภาพถ่ายสด', 10);
    if (txtEl) txtEl.value = '';
    document.getElementById('proofModal').classList.add('hidden');
    fireConfetti();
    saveCurrentUser();
    renderAll();
    alert(`ส่งหลักฐานสำเร็จ! รับ +10 แต้ม (โพสต์ลงแคตตาล็อกหลักฐานแล้ว)`);
  } catch (err) {
    alert(`ยกเลิกการส่งงาน: ${err} (ต้องถ่ายรูปหลักฐานสดเท่านั้นจึงจะได้รับแต้ม)`);
  }
};

window.activeIgUserData = null;
window.activeIgFilter = 'ALL';

window.openIgCatalogModal = async function(targetId, targetName) {
  let modal = document.getElementById('igCatalogModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'igCatalogModal';
    modal.className = 'ios-full-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:#020617;z-index:10000;display:flex;flex-direction:column;color:#fff;overflow-y:auto;-webkit-overflow-scrolling:touch;';
    document.body.appendChild(modal);
  }
  modal.style.display = 'flex';
  modal.innerHTML = `<div style="margin:auto;color:#94a3b8;font-size:13px;">กำลังโหลดแคตตาล็อกหลักฐานของ ${targetName || currentUser.name}...</div>`;

  const uid = targetId || currentUser.id;
  let userData = null;
  if (uid === currentUser.id) {
    userData = currentUser;
  } else {
    try {
      const res = await fetch(`${FIREBASE_DB_URL}/users/${safeCloudKey(uid)}.json`);
      userData = await res.json();
    } catch (e) {}
  }

  if (!userData) {
    modal.innerHTML = `<div style="margin:auto;text-align:center;"><p>ไม่พบข้อมูลผู้ใช้</p><button onclick="document.getElementById('igCatalogModal').style.display='none'" class="btn btn-danger btn-sm">ปิด</button></div>`;
    return;
  }

  window.activeIgUserData = userData;
  window.activeIgFilter = 'ALL';
  renderIgCatalogBody();
};

window.setIgCatalogFilter = function(filterType) {
  window.activeIgFilter = filterType;
  renderIgCatalogBody();
};

window.renderIgCatalogBody = function() {
  const modal = document.getElementById('igCatalogModal');
  const u = window.activeIgUserData;
  if (!modal || !u) return;

  const isMe = u.id === currentUser.id;
  const bio = u.bioData || { major: 'AC30 MSU', quote: 'วินัยสร้างอิสระ', goal: '' };
  const allLogs = Array.isArray(u.proofLogs) ? u.proofLogs : [];
  const filteredLogs = allLogs.filter(lg => {
    if (window.activeIgFilter === 'CLASS') return lg.type === 'เข้าเรียน';
    if (window.activeIgFilter === 'TASK') return lg.type !== 'เข้าเรียน';
    return true;
  });

  const classCount = (u.items || []).filter(i => i.type === 'class').length;
  const avatarHtml = u.avatar
    ? `<img src="${u.avatar}" style="width:76px;height:76px;border-radius:50%;object-fit:cover;border:2px solid #334155;flex-shrink:0;">`
    : `<div style="width:76px;height:76px;border-radius:50%;background:#0f172a;border:2px solid #334155;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:bold;color:#10b981;flex-shrink:0;">${(u.name || 'U')[0]}</div>`;

  const gridHtml = filteredLogs.length
    ? filteredLogs.map((lg) => {
        const realIdx = allLogs.indexOf(lg);
        const isFlagged = lg.penalized || (Array.isArray(lg.reports) && lg.reports.length > 0);
        return `
          <div onclick="openSingleProofDetail(${realIdx})" style="position:relative;aspect-ratio:1/1;background:#0f172a;overflow:hidden;cursor:pointer;border:0.5px solid #020617;">
            ${lg.photo
              ? `<img src="${lg.photo}" style="width:100%;height:100%;object-fit:cover;filter:${isFlagged ? 'grayscale(80%) brightness(0.6)' : 'none'};">`
              : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:11px;color:#64748b;padding:6px;text-align:center;">${lg.title}</div>`
            }
            <div style="position:absolute;top:5px;right:5px;background:${isFlagged ? '#ef4444' : 'rgba(2,6,23,0.78)'};color:${isFlagged ? '#fff' : '#34d399'};font-size:9px;font-weight:bold;padding:2px 5px;border-radius:4px;">
              ${isFlagged ? 'ผิดกติกา!' : `+${lg.pts || 5}`}
            </div>
            <div style="position:absolute;bottom:0;inset-x:0;background:linear-gradient(transparent,rgba(0,0,0,0.85));padding:10px 5px 4px;font-size:9px;color:#e2e8f0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${lg.title}
            </div>
          </div>
        `;
      }).join('')
    : `<div style="grid-column:1/-1;text-align:center;color:#64748b;font-size:12px;padding:40px 16px;">ยังไม่มีโพสต์หลักฐานภาพถ่ายในหมวดนี้</div>`;

  modal.innerHTML = `
    <div style="position:sticky;top:0;z-index:10;background:#020617;border-bottom:1px solid #1e293b;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;">
      <div style="display:flex;align-items:center;gap:8px;">
        <button onclick="document.getElementById('igCatalogModal').style.display='none'" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;padding:0 4px;">&#8592;</button>
        <strong style="font-size:16px;">${u.id}</strong>
        <span style="font-size:10px;background:#064e3b;color:#34d399;padding:2px 7px;border-radius:99px;">HP ${u.hp ?? 100}%</span>
      </div>
      <button onclick="document.getElementById('igCatalogModal').style.display='none'" style="background:#1e293b;border:none;color:#cbd5e1;font-size:11px;padding:5px 10px;border-radius:8px;cursor:pointer;">ปิดหน้านี้</button>
    </div>

    <div style="padding:14px 16px 10px;max-width:480px;width:100%;margin:0 auto;">
      <div style="display:flex;align-items:center;gap:18px;margin-bottom:10px;">
        ${avatarHtml}
        <div style="flex:1;display:grid;grid-template-columns:repeat(3,1fr);text-align:center;">
          <div><div style="font-size:16px;font-weight:bold;color:#fff;">${allLogs.length}</div><div style="font-size:11px;color:#94a3b8;">หลักฐาน</div></div>
          <div><div style="font-size:16px;font-weight:bold;color:#10b981;">${u.points || 0}</div><div style="font-size:11px;color:#94a3b8;">แต้มสะสม</div></div>
          <div><div style="font-size:16px;font-weight:bold;color:#fff;">${classCount}</div><div style="font-size:11px;color:#94a3b8;">วิชาเรียน</div></div>
        </div>
      </div>

      <div style="font-size:13px;line-height:1.4;margin-bottom:12px;">
        <div style="font-weight:bold;color:#fff;">${u.name}</div>
        <div style="color:#38bdf8;font-size:12px;">${bio.major || 'นักศึกษา'}</div>
        <div style="color:#e2e8f0;font-size:12px;margin-top:2px;">${bio.quote || ''}</div>
        ${bio.goal ? `<div style="color:#94a3b8;font-size:11px;margin-top:2px;">เป้าหมาย: ${bio.goal}</div>` : ''}
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
        ${isMe
          ? `<button onclick="document.getElementById('igCatalogModal').style.display='none'; openBioModal();" style="background:#1e293b;border:none;color:#fff;font-size:12px;font-weight:bold;padding:7px;border-radius:8px;cursor:pointer;">แก้ไขโปรไฟล์ / ไบโอ</button>
             <button onclick="openIgCatalogModal('${u.id}', '${u.name}')" style="background:#1e293b;border:none;color:#38bdf8;font-size:12px;font-weight:bold;padding:7px;border-radius:8px;cursor:pointer;">รีเฟรชคลังรูป</button>`
          : `<button onclick="openIgCatalogModal('${u.id}', '${u.name}')" style="background:#1e293b;border:none;color:#38bdf8;font-size:12px;font-weight:bold;padding:7px;border-radius:8px;cursor:pointer;">รีเฟรชตรวจรูปเพื่อน</button>
             <button onclick="document.getElementById('igCatalogModal').style.display='none'; openFriendsModal();" style="background:#1e293b;border:none;color:#fff;font-size:12px;font-weight:bold;padding:7px;border-radius:8px;cursor:pointer;">กลับหน้าอันดับ</button>`
        }
      </div>
    </div>

    <div style="max-width:480px;width:100%;margin:0 auto;display:grid;grid-template-columns:repeat(3,1fr);border-top:1px solid #1e293b;border-bottom:1px solid #1e293b;">
      <button onclick="setIgCatalogFilter('ALL')" style="background:none;border:none;border-bottom:2px solid ${window.activeIgFilter === 'ALL' ? '#fff' : 'transparent'};color:${window.activeIgFilter === 'ALL' ? '#fff' : '#64748b'};padding:10px;font-size:12px;font-weight:bold;cursor:pointer;">ทั้งหมด (${allLogs.length})</button>
      <button onclick="setIgCatalogFilter('CLASS')" style="background:none;border:none;border-bottom:2px solid ${window.activeIgFilter === 'CLASS' ? '#fff' : 'transparent'};color:${window.activeIgFilter === 'CLASS' ? '#fff' : '#64748b'};padding:10px;font-size:12px;font-weight:bold;cursor:pointer;">เข้าเรียน</button>
      <button onclick="setIgCatalogFilter('TASK')" style="background:none;border:none;border-bottom:2px solid ${window.activeIgFilter === 'TASK' ? '#fff' : 'transparent'};color:${window.activeIgFilter === 'TASK' ? '#fff' : '#64748b'};padding:10px;font-size:12px;font-weight:bold;cursor:pointer;">ภารกิจ/อ่าน</button>
    </div>

    <div style="max-width:480px;width:100%;margin:0 auto;display:grid;grid-template-columns:repeat(3,1fr);gap:2px;padding-bottom:30px;">
      ${gridHtml}
    </div>
  `;
};

window.openSingleProofDetail = function(idx) {
  const u = window.activeIgUserData;
  if (!u || !u.proofLogs || !u.proofLogs[idx]) return;
  const lg = u.proofLogs[idx];
  const isMe = u.id === currentUser.id;
  const reporters = Array.isArray(lg.reports) ? lg.reports : [];
  const alreadyReported = reporters.includes(currentUser.id);

  let detailModal = document.getElementById('singleProofViewer');
  if (!detailModal) {
    detailModal = document.createElement('div');
    detailModal.id = 'singleProofViewer';
    detailModal.className = 'ios-full-modal';
    detailModal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.92);z-index:10001;display:flex;align-items:center;justify-content:center;padding:16px;';
    document.body.appendChild(detailModal);
  }
  detailModal.style.display = 'flex';

  detailModal.innerHTML = `
    <div style="background:#0f172a;border:1px solid #334155;border-radius:16px;width:100%;max-width:380px;max-height:86dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;color:#fff;">
      <div style="padding:10px 14px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #1e293b;">
        <div>
          <strong style="font-size:13px;color:#10b981;">${u.name}</strong>
          <div style="font-size:10px;color:#94a3b8;">${lg.timeStr} • ${lg.gpsStatus || ''}</div>
        </div>
        <button onclick="document.getElementById('singleProofViewer').style.display='none'" style="background:#334155;color:#fff;border:none;border-radius:6px;padding:4px 9px;font-size:11px;cursor:pointer;">ปิด</button>
      </div>
      ${lg.photo ? `<img src="${lg.photo}" style="width:100%;max-height:360px;object-fit:contain;background:#020617;display:block;">` : ''}
      <div style="padding:12px 14px;">
        <div style="font-size:13px;font-weight:bold;color:#fff;margin-bottom:4px;">[${lg.type}] ${lg.title}</div>
        <div style="font-size:12px;color:#cbd5e1;margin-bottom:10px;">${lg.note || ''}</div>
        ${lg.penalized ? `<div style="background:rgba(239,68,68,0.18);border:1px solid #ef4444;color:#fca5a5;font-size:11px;padding:8px;border-radius:8px;margin-bottom:8px;">รูปนี้ถูกเพื่อนรายงานว่าผิดกติกา (หัก -15 แต้มแล้ว) โดย: ${reporters.join(', ')}</div>` : ''}
        ${!isMe && !alreadyReported ? `<button id="reportCheatPhotoBtn" onclick="reportFriendFraudPhoto('${u.id}', ${idx})" style="width:100%;background:#ef4444;color:#fff;border:none;font-weight:bold;font-size:12px;padding:10px;border-radius:10px;cursor:pointer;">รายงานรูปผิดกติกา / โกง (หัก -15 แต้ม)</button>` : (!isMe && alreadyReported ? `<div style="text-align:center;font-size:11px;color:#94a3b8;">คุณได้รายงานรูปนี้ไปแล้ว</div>` : '')}
      </div>
    </div>
  `;
};

window.reportFriendFraudPhoto = async function(friendId, logIdx) {
  const reason = prompt('ระบุเหตุผลที่รายงาน (เช่น เอารูปเก่ามาลง / ถ่ายรูปมั่วไม่ได้เข้าเรียนจริง):');
  if (!reason || !reason.trim()) return;

  const btn = document.getElementById('reportCheatPhotoBtn');
  if (btn) { btn.textContent = 'กำลังส่งรายงานและหักแต้ม...'; btn.disabled = true; }

  try {
    const key = safeCloudKey(friendId);
    const res = await fetch(`${FIREBASE_DB_URL}/users/${key}.json`);
    const friendData = await res.json();
    if (!friendData || !friendData.proofLogs || !friendData.proofLogs[logIdx]) {
      return alert('ไม่พบข้อมูลรูปภาพนี้บนเซิร์ฟเวอร์');
    }

    const targetLog = friendData.proofLogs[logIdx];
    if (!Array.isArray(targetLog.reports)) targetLog.reports = [];
    if (targetLog.reports.includes(currentUser.id)) {
      return alert('คุณรายงานรูปนี้ไปแล้วครับ');
    }

    targetLog.reports.push(`${currentUser.id} (${reason.trim()})`);
    if (!targetLog.penalized) {
      targetLog.penalized = true;
      friendData.points = (friendData.points || 0) - 15;
      friendData.hp = Math.max(0, (friendData.hp ?? 100) - 15);
    }

    await fetch(`${FIREBASE_DB_URL}/users/${key}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(friendData)
    });

    alert(`รายงานสำเร็จ! ระบบหัก -15 แต้มจาก "${friendData.name}" และประทับตราผิดกติกาบนรูปเรียบร้อย`);
    document.getElementById('singleProofViewer').style.display = 'none';
    window.activeIgUserData = friendData;
    renderIgCatalogBody();
  } catch (err) {
    alert('เกิดข้อผิดพลาดในการเชื่อมต่อ Cloud กรุณาลองใหม่');
  }
};

(function injectIgCatalogMenu() {
  const catMenu = document.getElementById('catMenu');
  if (!catMenu || document.getElementById('igCatalogMenuItem')) return;

  const btn = document.createElement('button');
  btn.id = 'igCatalogMenuItem';
  btn.className = 'dropdown-item';
  btn.innerHTML = `
    <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/></svg>
    <span>8. คลังหลักฐาน (IG Grid)</span>
  `;
  btn.onclick = function() {
    catMenu.classList.add('hidden');
    openIgCatalogModal(currentUser.id, currentUser.name);
  };
  catMenu.appendChild(btn);
})();

/* === 10. ระบบแจ้งเตือนแถบระบบ + FALLBACK BANNER + TTS IOS SAFE === */
const VOICE_TONE_PRESETS = {
  HARSH: {
    label: '1. โหมดหยาบ (ด่าปลุกจัดเต็ม)',
    desc: 'ใช้คำแรง กู/มึง ปลุกให้ตื่นตัวทันที',
    preMsg: (name, diff, start) => `เฮ้ย! วิชา ${name} จะเริ่มในอีก ${diff} นาที (${start} น.) มึงไปเรียนได้ยัง ชักช้าเดี๋ยวสายนะเว้ย!`,
    nowMsg: (name, start) => `ถึงเวลาเรียน ${name} (${start} น.) แล้วโว้ย! รีบเข้าห้องแล้วกดถ่ายรูปเช็กชื่อด่วน เดี๋ยวติดเอฟ!`,
    samples: [
      'เฮ้ย! มึงไปเรียนได้ยัง ชักช้าเดี๋ยวสายนะเว้ย ระวังติดเอฟ!',
      'ตื่นได้แล้วโว้ย! ใกล้ถึงเวลาเรียนแล้ว อย่ามัวแต่นอนอืด!',
      'จะสายแล้ว! รีบออกจากหอไปเรียนเดี๋ยวนี้ ไม่งั้นโดนหักแต้มแน่!'
    ]
  },
  STRICT: {
    label: '2. โหมดพูดแรง (จริงจัง ไม่หยาบ)',
    desc: 'เตือนตรงๆ กดดันให้รีบไป แต่ไม่มีคำหยาบ',
    preMsg: (name, diff, start) => `ใกล้ถึงเวลาเรียน ${name} ในอีก ${diff} นาที (${start} น.) แล้วนะ รีบเตรียมตัวออกจากหอได้แล้ว เดี๋ยวจะสาย!`,
    nowMsg: (name, start) => `ถึงเวลาเรียนวิชา ${name} (${start} น.) แล้ว! อย่ามัวแต่ชักช้า รีบเข้าห้องเรียนและกดเช็กชื่อทันที!`,
    samples: [
      'จะสายแล้วนะ! ใกล้ถึงเวลาเรียนแล้ว รีบออกจากหอไปเรียนได้แล้ว อย่ามัวแต่ชักช้า!',
      'หมดเวลาเล่นแล้ว! ถึงเวลาต้องไปเข้าเรียนและทำตามแผนที่วางไว้แล้วนะ!',
      'อย่าผลัดวันประกันพรุ่ง รีบไปเข้าเรียนเดี๋ยวนี้ ก่อนโควตาขาดเรียนจะหมด!'
    ]
  },
  POLITE: {
    label: '3. โหมดพูดดี (สุภาพ ให้กำลังใจ)',
    desc: 'เตือนแบบนุ่มนวล สุภาพ เป็นมิตร',
    preMsg: (name, diff, start) => `อีก ${diff} นาที จะถึงเวลาเรียนวิชา ${name} (${start} น.) แล้วครับ เตรียมตัวออกเดินทางไปเรียนกันเถอะครับ`,
    nowMsg: (name, start) => `ถึงเวลาเรียนวิชา ${name} (${start} น.) แล้วครับ ขอให้ตั้งใจเรียนและอย่าลืมกดเช็กชื่อนะครับ สู้ๆ ครับ!`,
    samples: [
      'ใกล้ถึงเวลาเข้าเรียนแล้วครับ เตรียมตัวออกเดินทางไปเรียนกันเถอะ สู้ๆ นะครับ!',
      'ได้เวลาเรียนแล้วครับ ขอให้วันนี้เป็นการเรียนที่ราบรื่น อย่าลืมเช็กชื่อนะครับ',
      'แวะมาเตือนเบาๆ ครับว่าใกล้ถึงเวลาเรียนแล้ว รีบเดินทางอย่างปลอดภัยนะครับ'
    ]
  }
};

function getCurrentVoiceToneKey() {
  const t = currentUser?.roastTone;
  return VOICE_TONE_PRESETS[t] ? t : 'HARSH';
}

let _iosVoicesCache = [];
let _iosTtsKeepAliveTimer = null;

function refreshIosVoices() {
  if (!('speechSynthesis' in window)) return [];
  try {
    const list = window.speechSynthesis.getVoices();
    if (Array.isArray(list) && list.length > 0) {
      _iosVoicesCache = list;
    }
  } catch (e) {}
  return _iosVoicesCache;
}

if ('speechSynthesis' in window) {
  refreshIosVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', refreshIosVoices);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
      if (_iosTtsKeepAliveTimer) {
        clearInterval(_iosTtsKeepAliveTimer);
        _iosTtsKeepAliveTimer = null;
      }
    } else {
      refreshIosVoices();
      try {
        if (window.speechSynthesis.paused) window.speechSynthesis.resume();
      } catch (e) {}
    }
  });
}

function playAlertChimeTone(isPolite = false) {
  if (currentUser?.settings?.sound === false) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isPolite ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(isPolite ? 587 : 740, ctx.currentTime);
    osc.frequency.setValueAtTime(isPolite ? 784 : 988, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.16, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.46);
    setTimeout(() => { ctx.close().catch(() => {}); }, 600);
  } catch (e) {}
}

window.showIosInAppBanner = function(titleText, bodyText) {
  if (document.hidden) return;
  let banner = document.getElementById('iosInAppBanner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'iosInAppBanner';
    document.body.appendChild(banner);
  }
  clearTimeout(banner._hideTimer);

  banner.innerHTML = `
    <div style="min-width:0;flex:1;">
      <div style="font-size:12px;font-weight:800;color:#fbbf24;margin-bottom:2px;">${titleText}</div>
      <div style="font-size:13px;color:#f8fafc;line-height:1.4;word-break:break-word;">${bodyText}</div>
    </div>
    <button type="button" onclick="dismissIosInAppBanner()" style="background:#1e293b;color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:4px 9px;font-size:11px;font-weight:bold;flex-shrink:0;cursor:pointer;">ปิด</button>
  `;

  banner.classList.remove('hidden');
  requestAnimationFrame(() => banner.classList.add('show'));

  banner._hideTimer = setTimeout(() => {
    window.dismissIosInAppBanner();
  }, 7500);
};

window.dismissIosInAppBanner = function() {
  const banner = document.getElementById('iosInAppBanner');
  if (!banner) return;
  clearTimeout(banner._hideTimer);
  banner.classList.remove('show');
  setTimeout(() => {
    if (!banner.classList.contains('show')) banner.classList.add('hidden');
  }, 300);
};

window.speakRoastAlert = function(customMsg) {
  const toneKey = getCurrentVoiceToneKey();
  const preset = VOICE_TONE_PRESETS[toneKey];
  const textToSpeak = customMsg || preset.samples[Math.floor(Math.random() * preset.samples.length)];

  if (navigator.vibrate) {
    try {
      navigator.vibrate(toneKey === 'POLITE' ? [200, 100, 200] : [400, 150, 400, 150, 600]);
    } catch (e) {}
  }

  playAlertChimeTone(toneKey === 'POLITE');

  if (currentUser?.settings?.sound === false) return textToSpeak;

  try {
    if ('speechSynthesis' in window && !document.hidden) {
      window.speechSynthesis.cancel();
      if (window.speechSynthesis.paused) window.speechSynthesis.resume();

      const voices = refreshIosVoices();
      const thVoice = voices.find(v => /^th/i.test(v.lang || ''));

      const speakNow = () => {
        if (document.hidden) return;
        const utter = new SpeechSynthesisUtterance(textToSpeak);
        utter.lang = 'th-TH';
        if (thVoice) utter.voice = thVoice;
        utter.rate = toneKey === 'POLITE' ? 1.0 : 1.06;
        utter.pitch = toneKey === 'POLITE' ? 1.05 : 1.0;
        utter.volume = 1.0;

        if (_iosTtsKeepAliveTimer) clearInterval(_iosTtsKeepAliveTimer);
        _iosTtsKeepAliveTimer = setInterval(() => {
          if (!window.speechSynthesis.speaking || document.hidden) {
            clearInterval(_iosTtsKeepAliveTimer);
            _iosTtsKeepAliveTimer = null;
            return;
          }
          try { window.speechSynthesis.resume(); } catch (e) {}
        }, 2500);

        utter.onend = () => {
          if (_iosTtsKeepAliveTimer) {
            clearInterval(_iosTtsKeepAliveTimer);
            _iosTtsKeepAliveTimer = null;
          }
        };
        utter.onerror = () => {
          if (_iosTtsKeepAliveTimer) {
            clearInterval(_iosTtsKeepAliveTimer);
            _iosTtsKeepAliveTimer = null;
          }
        };

        window.speechSynthesis.speak(utter);
      };

      if (voices.length === 0) {
        setTimeout(speakNow, 80);
      } else {
        speakNow();
      }
    }
  } catch (e) {}

  return textToSpeak;
};

window.pushSystemRoastNotification = async function(titleText, bodyText) {
  const spokenText = speakRoastAlert(bodyText);
  window.showIosInAppBanner(titleText, spokenText);

  if (!('Notification' in window)) return;
  try {
    if (Notification.permission === 'default') await Notification.requestPermission();
    if (Notification.permission !== 'granted') return;

    const options = {
      body: spokenText, icon: './logo.png', badge: './logo.png',
      vibrate: [400, 150, 400, 150, 600],
      tag: 'lifeflow-class-roast-' + Date.now(), renotify: true, requireInteraction: true
    };
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.showNotification) { await reg.showNotification(titleText, options); return; }
    }
    new Notification(titleText, options);
  } catch (e) {
    try { new Notification(titleText, { body: spokenText }); } catch (err) {}
  }
};

window.openAlertSettingsModal = function() {
  let modal = document.getElementById('alertSettingsModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'alertSettingsModal';
    modal.className = 'ios-full-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,23,0.92);z-index:10002;display:flex;align-items:center;justify-content:center;padding:16px;';
    document.body.appendChild(modal);
  }

  const currentTone = getCurrentVoiceToneKey();
  const permGranted = ('Notification' in window) && Notification.permission === 'granted';

  const optionsHtml = Object.entries(VOICE_TONE_PRESETS).map(([key, item]) => {
    const isSelected = currentTone === key;
    const borderCol = isSelected ? '#10b981' : '#1e293b';
    const bgCol = isSelected ? 'rgba(16,185,129,0.12)' : '#020617';
    return `
      <label onclick="selectVoiceTone('${key}')" style="display:block;background:${bgCol};border:1.5px solid ${borderCol};border-radius:12px;padding:11px 12px;margin-bottom:8px;cursor:pointer;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <strong style="font-size:13px;color:${isSelected ? '#34d399' : '#fff'};">${item.label}</strong>
          <input type="radio" name="roastToneRadio" ${isSelected ? 'checked' : ''} style="accent-color:#10b981;width:16px;height:16px;">
        </div>
        <div style="font-size:11px;color:#94a3b8;margin-top:3px;">${item.desc}</div>
        <div style="font-size:11px;color:#cbd5e1;background:#0f172a;padding:6px 8px;border-radius:6px;margin-top:6px;border-left:3px solid ${isSelected ? '#10b981' : '#475569'};">"${item.samples[0]}"</div>
      </label>
    `;
  }).join('');

  modal.innerHTML = `
    <div style="background:#0f172a;border:1px solid #334155;border-radius:16px;width:100%;max-width:400px;padding:18px;color:#fff;position:relative;max-height:86dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;">
      <button onclick="document.getElementById('alertSettingsModal').style.display='none'" style="position:absolute;top:14px;right:14px;background:#ef4444;color:#fff;border:none;border-radius:8px;padding:5px 10px;font-weight:bold;cursor:pointer;">ปิด</button>
      <h3 style="margin:0 0 4px;font-size:16px;color:#38bdf8;">ตั้งค่าเสียงเตือน &amp; ระดับคำพูด</h3>
      <p style="margin:0 0 12px;font-size:11px;color:#94a3b8;">เลือกระดับความโหดของเสียงพูดและข้อความแจ้งเตือนเข้าเรียน</p>
      ${optionsHtml}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px;">
        <button type="button" onclick="testSelectedVoiceTone()" style="background:#10b981;color:#020617;font-weight:bold;border:none;padding:10px;border-radius:10px;cursor:pointer;font-size:12px;">ทดสอบเสียง &amp; แถบเตือน</button>
        <button type="button" onclick="document.getElementById('alertSettingsModal').style.display='none'" style="background:#1e293b;color:#fff;font-weight:bold;border:1px solid #334155;padding:10px;border-radius:10px;cursor:pointer;font-size:12px;">บันทึกและปิด</button>
      </div>
      ${!permGranted ? `<div style="font-size:11px;color:#fca5a5;margin-top:8px;text-align:center;">* บน iOS Safari จะมีแถบแจ้งเตือนเด้งในแอปอัตโนมัติ (หากเพิ่มลงหน้าจอโฮมจะรับแจ้งเตือนระบบได้ด้วย)</div>` : ''}
    </div>
  `;
  modal.style.display = 'flex';
};

window.selectVoiceTone = function(toneKey) {
  if (!VOICE_TONE_PRESETS[toneKey]) return;
  currentUser.roastTone = toneKey;
  saveCurrentUser();
  renderAll();
  openAlertSettingsModal();
};

window.testSelectedVoiceTone = async function() {
  if ('Notification' in window && Notification.permission === 'default') {
    try { await Notification.requestPermission(); } catch (e) {}
  }
  const toneKey = getCurrentVoiceToneKey();
  const preset = VOICE_TONE_PRESETS[toneKey];
  pushSystemRoastNotification(`LifeFlow • ${preset.label}`, preset.samples[0]);
};

window.notifiedRoastKeys = JSON.parse(localStorage.getItem('lf_roast_notified') || '{}');

function checkUpcomingClassRoast() {
  if (!currentUser || !Array.isArray(currentUser.items)) return;
  const now = new Date();
  const today = todayStr();
  const dow = now.getDay();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const toneKey = getCurrentVoiceToneKey();
  const preset = VOICE_TONE_PRESETS[toneKey];

  currentUser.items.forEach(it => {
    if (it.type !== 'class' || it.lastCheckedDate === today) return;
    const isTodayClass = (it.date === today) || (Number(it.day) === dow) || (it.days && it.days.includes(dow));
    if (!isTodayClass) return;

    const startMins = timeToMins(it.start);
    const diff = startMins - nowMins;

    const keyPre = `${today}_${it.id}_pre`;
    if (diff <= 20 && diff >= 15 && !window.notifiedRoastKeys[keyPre]) {
      window.notifiedRoastKeys[keyPre] = true;
      localStorage.setItem('lf_roast_notified', JSON.stringify(window.notifiedRoastKeys));
      pushSystemRoastNotification(`LifeFlow • ใกล้เข้าเรียน ${it.name}`, preset.preMsg(it.name, diff, it.start));
    }

    const keyNow = `${today}_${it.id}_now`;
    if (diff <= 0 && diff >= -5 && !window.notifiedRoastKeys[keyNow]) {
      window.notifiedRoastKeys[keyNow] = true;
      localStorage.setItem('lf_roast_notified', JSON.stringify(window.notifiedRoastKeys));
      pushSystemRoastNotification(`LifeFlow • ถึงเวลาเรียน ${it.name}`, preset.nowMsg(it.name, it.start));
    }
  });
}

setInterval(checkUpcomingClassRoast, 30000);

(function injectAlertSettingsToUserMenu() {
  const userMenu = document.getElementById('userMenu');
  if (!userMenu || document.getElementById('userMenuAlertSettingsBtn')) return;

  const btn = document.createElement('button');
  btn.id = 'userMenuAlertSettingsBtn';
  btn.className = 'dropdown-item';
  btn.innerHTML = `
    <svg viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
    <span>ตั้งค่าเสียงเตือน (หยาบ/แรง/พูดดี)</span>
  `;
  btn.onclick = function() {
    userMenu.classList.add('hidden');
    openAlertSettingsModal();
  };
  userMenu.insertBefore(btn, userMenu.firstChild);
})();

injectTopRightFriendButton();
setInterval(() => {
  if (currentUser) syncCloudSocialState();
}, 20000);

if (typeof currentUser !== 'undefined' && currentUser) {
  renderAll();
  setTimeout(() => {
    window.saveCurrentUser();
    window.syncCloudSocialState();
  }, 600);
}

/* === FIX IOS & ANDROID FORM SAVE CONSISTENCY === */
window.addEventListener('submit', function(e) {
  const form = e.target;
  if (!form || !form.closest('section')) return;
  setTimeout(() => {
    try {
      if (typeof saveCurrentUser === 'function') saveCurrentUser();
      if (typeof renderAll === 'function') renderAll();
    } catch (err) {}
  }, 120);
}, true);
