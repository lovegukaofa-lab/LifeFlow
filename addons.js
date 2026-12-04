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
/* === 11. IOS SAFARI FIX: CLASS FORM SAVE & TIME INPUT LAYOUT === */
(function fixIosClassFormAndLayout() {
  if (!document.getElementById('iosTimeInputFixStyle')) {
    const st = document.createElement('style');
    st.id = 'iosTimeInputFixStyle';
    st.textContent = `
      input[type="time"], input[type="date"] {
        min-width: 0 !important;
        width: 100% !important;
        max-width: 100% !important;
        box-sizing: border-box !important;
        -webkit-appearance: none;
      }
      form > div, .grid {
        min-width: 0;
      }
    `;
    document.head.appendChild(st);
  }

  function bindClassFormFallback() {
    const forms = Array.from(document.querySelectorAll('form'));
    forms.forEach(form => {
      if (form.dataset.iosBound === '1') return;
      const btnText = (form.textContent || '');
      if (!btnText.includes('บันทึกตารางเรียน') && !btnText.includes('รหัสวิชา')) return;

      form.dataset.iosBound = '1';
      form.addEventListener('submit', function(e) {
        if (typeof currentUser === 'undefined' || !currentUser) return;
        const prevCount = Array.isArray(currentUser.items) ? currentUser.items.length : 0;

        setTimeout(() => {
          const afterCount = Array.isArray(currentUser.items) ? currentUser.items.length : 0;
          if (afterCount > prevCount) return;

          const textInputs = Array.from(form.querySelectorAll('input[type="text"], input:not([type])'));
          const numInputs = Array.from(form.querySelectorAll('input[type="number"]'));
          const timeInputs = Array.from(form.querySelectorAll('input[type="time"]'));
          const selectEl = form.querySelector('select');

          const code = (textInputs[0]?.value || '').trim();
          const name = (textInputs[1]?.value || textInputs[0]?.value || '').trim();
          const maxAbs = Math.max(0, parseInt(numInputs[0]?.value || '3', 10));
          const start = timeInputs[0]?.value || '';
          const end = timeInputs[1]?.value || '';

          const dayMap = { 'อาทิตย์': 0, 'จันทร์': 1, 'อังคาร': 2, 'พุธ': 3, 'พฤหัสบดี': 4, 'พฤหัสฯ': 4, 'ศุกร์': 5, 'เสาร์': 6 };
          let dayVal = 1;
          if (selectEl) {
            const rawVal = selectEl.value;
            const rawTxt = selectEl.options[selectEl.selectedIndex]?.text?.trim() || '';
            if (!isNaN(parseInt(rawVal, 10))) dayVal = parseInt(rawVal, 10);
            else if (dayMap[rawTxt] !== undefined) dayVal = dayMap[rawTxt];
          }

          if (!name || !start || !end) {
            alert('กรุณากรอกชื่อวิชา เวลาเริ่ม และเวลาเลิกเรียนให้ครบครับ');
            return;
          }

          const minsDiff = timeToMins(end) - timeToMins(start);
          if (minsDiff <= 0) {
            alert('เวลาเลิกเรียนต้องมากกว่าเวลาเริ่มเรียนครับ');
            return;
          }

          if (!Array.isArray(currentUser.items)) currentUser.items = [];
          currentUser.items.push({
            id: 'cls_' + Date.now(),
            type: 'class',
            code,
            name,
            day: dayVal,
            start,
            end,
            hours: Number((minsDiff / 60).toFixed(1)),
            maxAbs,
            absentCount: 0,
            done: false
          });

          if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
          if (typeof renderAll === 'function') renderAll();
          form.reset();
          alert(`บันทึกวิชา "${name}" เรียบร้อยแล้ว!`);
        }, 80);
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindClassFormFallback);
  } else {
    bindClassFormFallback();
  }
  setTimeout(bindClassFormFallback, 800);
})();
/* === 12. CLASS ROOM & SEC + EDIT CLASS MODAL (ADD-ON EXTENSION) === */
(function initClassRoomSecAndEditAddon() {
  const DAY_NAMES_TH = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  const DAY_MAP_TH = {
    'อาทิตย์': 0, 'อา.': 0,
    'จันทร์': 1, 'จ.': 1,
    'อังคาร': 2, 'อ.': 2,
    'พุธ': 3, 'พ.': 3,
    'พฤหัสบดี': 4, 'พฤหัสฯ': 4, 'พฤหัส': 4, 'พฤ.': 4,
    'ศุกร์': 5, 'ศ.': 5,
    'เสาร์': 6, 'ส.': 6
  };

  function formatRoomSecText(item, style = 'parens') {
    if (!item) return '';
    const r = String(item.room ?? '').trim();
    const s = String(item.sec ?? '').trim();
    const parts = [];
    if (r) parts.push(`ห้อง ${r}`);
    if (s) parts.push(`Sec ${s}`);
    if (!parts.length) return '';
    const joined = parts.join(' • ');
    return style === 'parens' ? ` (${joined})` : joined;
  }

  function safeTimeToMins(t) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(t);
    const p = String(t || '0:0').split(':').map(Number);
    return (p[0] || 0) * 60 + (p[1] || 0);
  }

  function safeTodayStr() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  /* --- 1. แทรกช่อง ห้องเรียน (Room) & กลุ่มเรียน (Sec) ในฟอร์มเพิ่มตารางเรียน --- */
  function injectRoomSecInputsIntoClassForm() {
    const forms = Array.from(document.querySelectorAll('form'));
    forms.forEach(form => {
      const txt = form.textContent || '';
      if (!txt.includes('บันทึกตารางเรียน') && !txt.includes('รหัสวิชา')) return;

      if (!form.querySelector('#addonClassRoomInput')) {
        const submitBtn = form.querySelector('button[type="submit"], button');
        const gridWrap = form.querySelector('.grid') || submitBtn?.parentElement || form;

        const roomBox = document.createElement('div');
        roomBox.style.cssText = 'min-width:0;';
        roomBox.innerHTML = `
          <label for="addonClassRoomInput" style="display:block;font-size:12px;color:var(--muted, #94a3b8);margin-bottom:4px;">ห้องเรียน (Room)</label>
          <input id="addonClassRoomInput" type="text" placeholder="เช่น SC-402" style="width:100%;box-sizing:border-box;font-size:16px;" />
        `;

        const secBox = document.createElement('div');
        secBox.style.cssText = 'min-width:0;';
        secBox.innerHTML = `
          <label for="addonClassSecInput" style="display:block;font-size:12px;color:var(--muted, #94a3b8);margin-bottom:4px;">กลุ่มเรียน (Sec)</label>
          <input id="addonClassSecInput" type="text" placeholder="เช่น 01" style="width:100%;box-sizing:border-box;font-size:16px;" />
        `;

        if (submitBtn && submitBtn.parentElement === gridWrap) {
          gridWrap.insertBefore(roomBox, submitBtn);
          gridWrap.insertBefore(secBox, submitBtn);
        } else if (gridWrap !== form) {
          gridWrap.appendChild(roomBox);
          gridWrap.appendChild(secBox);
        } else if (submitBtn) {
          form.insertBefore(roomBox, submitBtn);
          form.insertBefore(secBox, submitBtn);
        } else {
          form.appendChild(roomBox);
          form.appendChild(secBox);
        }
      }

      if (form.dataset.roomSecSaveHooked === '1') return;
      form.dataset.roomSecSaveHooked = '1';

      form.addEventListener('submit', function(e) {
        if (typeof currentUser === 'undefined' || !currentUser) return;
        const roomVal = (document.getElementById('addonClassRoomInput')?.value || '').trim();
        const secVal = (document.getElementById('addonClassSecInput')?.value || '').trim();
        const beforeIds = new Set((currentUser.items || []).map(it => it.id));

        // ตรวจสอบหลังโค้ดหลัก/โค้ดข้อ 11 ทำงานเสร็จ (รองรับทั้ง iOS Safari และ Android)
        setTimeout(() => {
          if (!Array.isArray(currentUser.items)) currentUser.items = [];
          const newlyAdded = currentUser.items.find(it => it.type === 'class' && !beforeIds.has(it.id));

          if (newlyAdded) {
            newlyAdded.room = roomVal;
            newlyAdded.sec = secVal;
            if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
            if (typeof renderAll === 'function') renderAll();
            setTimeout(enhanceClassSectionList, 60);
            return;
          }

          // Fallback กรณีฟอร์มยังไม่ถูกบันทึกโดยตัวจัดการอื่น
          const textInputs = Array.from(form.querySelectorAll('input[type="text"], input:not([type])'))
            .filter(inp => inp.id !== 'addonClassRoomInput' && inp.id !== 'addonClassSecInput');
          const numInputs = Array.from(form.querySelectorAll('input[type="number"]'));
          const timeInputs = Array.from(form.querySelectorAll('input[type="time"]'));
          const selectEl = form.querySelector('select');

          const code = (textInputs[0]?.value || '').trim();
          const name = (textInputs[1]?.value || textInputs[0]?.value || '').trim();
          const maxAbs = Math.max(0, parseInt(numInputs[0]?.value || '3', 10));
          const start = timeInputs[0]?.value || '';
          const end = timeInputs[1]?.value || '';

          let dayVal = 1;
          if (selectEl) {
            const rawVal = selectEl.value;
            const rawTxt = selectEl.options[selectEl.selectedIndex]?.text?.trim() || '';
            if (!isNaN(parseInt(rawVal, 10))) dayVal = parseInt(rawVal, 10);
            else if (DAY_MAP_TH[rawTxt] !== undefined) dayVal = DAY_MAP_TH[rawTxt];
          }

          if (!name || !start || !end) return;
          const minsDiff = safeTimeToMins(end) - safeTimeToMins(start);
          if (minsDiff <= 0) return;

          currentUser.items.push({
            id: 'cls_' + Date.now(),
            type: 'class',
            code,
            name,
            room: roomVal,
            sec: secVal,
            day: dayVal,
            start,
            end,
            hours: Number((minsDiff / 60).toFixed(1)),
            maxAbs,
            absentCount: 0,
            done: false
          });

          if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
          if (typeof renderAll === 'function') renderAll();
          form.reset();
          setTimeout(enhanceClassSectionList, 60);
        }, 140);
      });
    });
  }

  /* --- 2. หน้าต่าง Modal แก้ไขรายวิชาที่บันทึกไปแล้ว --- */
  window.openEditClassModal = function(id) {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;
    const cls = currentUser.items.find(i => i.id === id && i.type === 'class');
    if (!cls) return alert('ไม่พบข้อมูลรายวิชานี้');

    let modal = document.getElementById('editClassModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'editClassModal';
      modal.className = 'ios-full-modal';
      modal.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,23,0.92);backdrop-filter:blur(4px);z-index:10005;display:flex;align-items:center;justify-content:center;padding:16px;';
      document.body.appendChild(modal);
    }

    const dayOptionsHtml = DAY_NAMES_TH.map((dName, idx) =>
      `<option value="${idx}" ${Number(cls.day) === idx ? 'selected' : ''}>${dName}</option>`
    ).join('');

    const esc = (v) => String(v ?? '').replace(/"/g, '&quot;');

    modal.innerHTML = `
      <div style="background:#0f172a;border:1px solid #334155;border-radius:16px;width:100%;max-width:420px;padding:18px;color:#fff;position:relative;max-height:88dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;box-shadow:0 18px 40px rgba(0,0,0,0.8);">
        <button type="button" onclick="document.getElementById('editClassModal').style.display='none'" style="position:absolute;top:14px;right:14px;background:#ef4444;color:#fff;border:none;border-radius:8px;padding:5px 10px;font-weight:bold;cursor:pointer;">ปิด</button>
        <h3 style="margin:0 0 4px;font-size:16px;color:#38bdf8;">แก้ไขข้อมูลรายวิชา</h3>
        <p style="margin:0 0 12px;font-size:11px;color:#94a3b8;">ปรับปรุงรายละเอียดวิชา ห้องเรียน Sec หรือเวลาเรียน</p>

        <div style="display:flex;flex-direction:column;gap:10px;font-size:13px;">
          <div style="display:grid;grid-template-columns:1fr 1.6fr;gap:8px;">
            <div style="min-width:0;">
              <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">รหัสวิชา</label>
              <input id="editClsCode" type="text" value="${esc(cls.code)}" placeholder="เช่น 0902301" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;font-size:16px;">
            </div>
            <div style="min-width:0;">
              <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">ชื่อวิชา *</label>
              <input id="editClsName" type="text" value="${esc(cls.name)}" placeholder="ชื่อวิชา" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;font-size:16px;">
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1.3fr 1fr;gap:8px;">
            <div style="min-width:0;">
              <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">ห้องเรียน (Room)</label>
              <input id="editClsRoom" type="text" value="${esc(cls.room)}" placeholder="เช่น SC-402" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;font-size:16px;">
            </div>
            <div style="min-width:0;">
              <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">กลุ่มเรียน (Sec)</label>
              <input id="editClsSec" type="text" value="${esc(cls.sec)}" placeholder="เช่น 01" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;font-size:16px;">
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div style="min-width:0;">
              <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">วันในสัปดาห์</label>
              <select id="editClsDay" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;font-size:16px;">
                ${dayOptionsHtml}
              </select>
            </div>
            <div style="min-width:0;">
              <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">โควตาขาดเรียนสูงสุด (ครั้ง)</label>
              <input id="editClsMaxAbs" type="number" min="0" value="${Number(cls.maxAbs ?? 3)}" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;font-size:16px;">
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div style="min-width:0;">
              <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">เวลาเริ่ม *</label>
              <input id="editClsStart" type="time" value="${esc(cls.start)}" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px;border-radius:8px;font-size:16px;-webkit-appearance:none;">
            </div>
            <div style="min-width:0;">
              <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">เวลาเลิกเรียน *</label>
              <input id="editClsEnd" type="time" value="${esc(cls.end)}" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px;border-radius:8px;font-size:16px;-webkit-appearance:none;">
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px;">
            <button type="button" onclick="document.getElementById('editClassModal').style.display='none'" style="background:#1e293b;color:#cbd5e1;font-weight:bold;border:1px solid #334155;padding:10px;border-radius:10px;cursor:pointer;">ยกเลิก</button>
            <button type="button" onclick="saveEditedClass('${cls.id}')" style="background:#10b981;color:#020617;font-weight:bold;border:none;padding:10px;border-radius:10px;cursor:pointer;">บันทึกการแก้ไข</button>
          </div>
        </div>
      </div>
    `;
    modal.style.display = 'flex';
  };

  window.saveEditedClass = function(id) {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;
    const cls = currentUser.items.find(i => i.id === id && i.type === 'class');
    if (!cls) return;

    const code = (document.getElementById('editClsCode')?.value || '').trim();
    const name = (document.getElementById('editClsName')?.value || '').trim();
    const room = (document.getElementById('editClsRoom')?.value || '').trim();
    const sec = (document.getElementById('editClsSec')?.value || '').trim();
    const day = parseInt(document.getElementById('editClsDay')?.value ?? cls.day ?? 1, 10);
    const maxAbs = Math.max(0, parseInt(document.getElementById('editClsMaxAbs')?.value || '0', 10));
    const start = (document.getElementById('editClsStart')?.value || '').trim();
    const end = (document.getElementById('editClsEnd')?.value || '').trim();

    if (!name || !start || !end) {
      return alert('กรุณากรอกชื่อวิชา เวลาเริ่ม และเวลาเลิกเรียนให้ครบครับ');
    }

    const minsDiff = safeTimeToMins(end) - safeTimeToMins(start);
    if (minsDiff <= 0) {
      return alert('เวลาเลิกเรียนต้องมากกว่าเวลาเริ่มเรียนครับ');
    }

    cls.code = code;
    cls.name = name;
    cls.room = room;
    cls.sec = sec;
    cls.day = day;
    cls.maxAbs = maxAbs;
    cls.start = start;
    cls.end = end;
    cls.hours = Number((minsDiff / 60).toFixed(1));

    if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
    if (typeof renderAll === 'function') renderAll();
    setTimeout(enhanceClassSectionList, 60);

    const modal = document.getElementById('editClassModal');
    if (modal) modal.style.display = 'none';

    const gridModal = document.getElementById('timetableGridModal');
    if (gridModal && gridModal.style.display === 'flex' && typeof window.openTimetableGrid === 'function') {
      window.openTimetableGrid();
      if (typeof window.inspectGridClass === 'function') window.inspectGridClass(cls.id);
    }

    alert(`บันทึกการแก้ไขวิชา "${name}" เรียบร้อยแล้ว!`);
  };

  /* --- 3.1 อัปเดตหน้าหลัก (renderDashboard) ให้แสดง (ห้อง ... • Sec ...) แบบไม่มี undefined --- */
  const _prevRenderDashboard = window.renderDashboard;
  window.renderDashboard = function() {
    if (typeof _prevRenderDashboard === 'function') _prevRenderDashboard();
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;

    const listEl = document.getElementById('todayList');
    if (!listEl) return;

    const today = safeTodayStr();
    const dow = new Date().getDay();
    const todayClasses = currentUser.items.filter(i => i.type === 'class' && Number(i.day) === dow);
    if (!todayClasses.length) return;

    const rows = Array.from(listEl.querySelectorAll('.item-row'));
    rows.forEach(row => {
      if (row.querySelector('.addon-room-sec-dash')) return;
      const strongEl = row.querySelector('strong');
      if (!strongEl) return;

      const matched = todayClasses.find(c => {
        const prefix = c.code ? `[${c.code}] ${c.name}` : c.name;
        return strongEl.textContent.trim() === prefix.trim() && (row.textContent || '').includes(`${c.start} - ${c.end}`);
      });

      if (!matched) return;
      const roomSecLabel = formatRoomSecText(matched, 'parens');
      if (!roomSecLabel) return;

      const badgeSpan = document.createElement('span');
      badgeSpan.className = 'addon-room-sec-dash';
      badgeSpan.style.cssText = 'color:#38bdf8;font-size:12px;font-weight:600;';
      badgeSpan.textContent = roomSecLabel;
      strongEl.insertAdjacentElement('afterend', badgeSpan);
    });

    void today;
  };

  /* --- 3.2 & 3.3 อัปเดตตาราง Grid รายสัปดาห์ + กล่องรายละเอียด + ปุ่ม "แก้ไข" --- */
  const _prevOpenTimetableGrid = window.openTimetableGrid;
  window.openTimetableGrid = function() {
    if (typeof _prevOpenTimetableGrid === 'function') _prevOpenTimetableGrid();
    const modal = document.getElementById('timetableGridModal');
    if (!modal || typeof currentUser === 'undefined' || !currentUser) return;

    const classes = (currentUser.items || []).filter(i => i.type === 'class');
    const cells = Array.from(modal.querySelectorAll('td[onclick*="inspectGridClass"]'));
    cells.forEach(td => {
      const m = (td.getAttribute('onclick') || '').match(/inspectGridClass\(['"]([^'"]+)['"]\)/);
      if (!m) return;
      const cls = classes.find(c => c.id === m[1]);
      if (!cls) return;

      const roomSecText = formatRoomSecText(cls, 'plain');
      if (!roomSecText || td.querySelector('.addon-grid-room-sec')) return;

      const tag = document.createElement('div');
      tag.className = 'addon-grid-room-sec';
      tag.style.cssText = 'font-size:10px;color:#7dd3fc;margin-top:2px;font-weight:600;';
      tag.textContent = roomSecText;
      td.appendChild(tag);
    });
  };

  const _prevInspectGridClass = window.inspectGridClass;
  window.inspectGridClass = function(id) {
    if (typeof _prevInspectGridClass === 'function') _prevInspectGridClass(id);
    const box = document.getElementById('gridClassDetail');
    const cls = (typeof currentUser !== 'undefined' && currentUser?.items)
      ? currentUser.items.find(i => i.id === id && i.type === 'class')
      : null;
    if (!box || !cls) return;

    const wrap = box.firstElementChild || box;
    const infoCol = wrap.firstElementChild;
    const roomSecLabel = formatRoomSecText(cls, 'parens');

    if (infoCol && roomSecLabel && !infoCol.querySelector('.addon-detail-room-sec')) {
      const strongEl = infoCol.querySelector('strong');
      const sp = document.createElement('span');
      sp.className = 'addon-detail-room-sec';
      sp.style.cssText = 'color:#38bdf8;font-size:12px;font-weight:bold;';
      sp.textContent = roomSecLabel;
      if (strongEl) strongEl.insertAdjacentElement('afterend', sp);
      else infoCol.appendChild(sp);
    }

    let actionGroup = wrap.querySelector('.addon-grid-actions');
    if (!actionGroup) {
      actionGroup = document.createElement('div');
      actionGroup.className = 'addon-grid-actions';
      actionGroup.style.cssText = 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;';
      wrap.appendChild(actionGroup);
    }

    if (!actionGroup.querySelector('.addon-edit-cls-btn')) {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-sm addon-edit-cls-btn';
      editBtn.style.cssText = 'background:#1e3a8a;border:1px solid #3b82f6;color:#93c5fd;font-weight:bold;';
      editBtn.textContent = 'แก้ไข';
      editBtn.onclick = () => window.openEditClassModal(cls.id);
      actionGroup.insertBefore(editBtn, actionGroup.firstChild);
    }
  };

  /* --- 3.4 แทรกป้าย ห้องเรียน / Sec และปุ่ม "แก้ไข" ในหน้ารายการ "1. การเข้าเรียน" --- */
  function enhanceClassSectionList() {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;
    const classes = currentUser.items.filter(i => i.type === 'class');
    if (!classes.length) return;

    const rows = Array.from(document.querySelectorAll('.item-row'));
    rows.forEach(row => {
      if (row.closest('#todayList')) return;
      const rowText = row.textContent || '';

      const matched = classes.find(c => {
        const hasName = c.name && rowText.includes(c.name);
        const hasTime = c.start && c.end && rowText.includes(c.start) && rowText.includes(c.end);
        const hasCode = !c.code || rowText.includes(c.code);
        return hasName && hasTime && hasCode;
      });
      if (!matched) return;

      const roomSecLabel = formatRoomSecText(matched, 'parens');
      const strongEl = row.querySelector('strong');
      let roomBadge = row.querySelector('.addon-list-room-sec');
      if (roomSecLabel && strongEl) {
        if (!roomBadge) {
          roomBadge = document.createElement('span');
          roomBadge.className = 'addon-list-room-sec';
          roomBadge.style.cssText = 'color:#38bdf8;font-size:12px;font-weight:600;';
          strongEl.insertAdjacentElement('afterend', roomBadge);
        }
        roomBadge.textContent = roomSecLabel;
      } else if (roomBadge && !roomSecLabel) {
        roomBadge.remove();
      }

      const actionWrap = row.children[1] || row;
      let editBtn = row.querySelector('.addon-list-edit-btn');
      if (!editBtn) {
        editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn btn-sm addon-list-edit-btn';
        editBtn.style.cssText = 'background:#1e3a8a;border:1px solid #3b82f6;color:#93c5fd;font-weight:bold;';
        editBtn.textContent = 'แก้ไข';
        actionWrap.insertBefore(editBtn, actionWrap.firstChild);
      }
      editBtn.onclick = () => window.openEditClassModal(matched.id);
    });
  }

  /* --- Hook renderAll & MutationObserver --- */
  const _prevRenderAll = window.renderAll;
  window.renderAll = function() {
    if (typeof _prevRenderAll === 'function') _prevRenderAll();
    injectRoomSecInputsIntoClassForm();
    enhanceClassSectionList();
  };

  let _obsTimer = null;
  const observer = new MutationObserver(() => {
    clearTimeout(_obsTimer);
    _obsTimer = setTimeout(() => {
      injectRoomSecInputsIntoClassForm();
      enhanceClassSectionList();
    }, 60);
  });

  function startAddonObservers() {
    injectRoomSecInputsIntoClassForm();
    enhanceClassSectionList();
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
    if (typeof window.renderDashboard === 'function') {
      window.renderDashboard();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startAddonObservers);
  } else {
    startAddonObservers();
  }
})();
/* === 13. IOS SAFARI CAMERA FIX (REMOVE PRE-CAMERA ALERT BLOCKING) === */
(function fixIosSafariCameraTrigger() {
  function runLiveCameraWithStamp(labelText) {
    return new Promise((resolve, reject) => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/*';
      inp.setAttribute('capture', 'environment');
      inp.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0.01;z-index:20001;';
      document.body.appendChild(inp);

      let settled = false;
      const cleanup = () => {
        try { inp.value = ''; } catch (e) {}
        try { inp.remove(); } catch (e) {}
      };
      const finishOk = (val) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(val);
      };
      const finishErr = (msg) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(msg);
      };

      inp.addEventListener('change', (e) => {
        const f = e.target?.files?.[0];
        if (!f) return finishErr('ไม่ได้ถ่ายรูปยืนยัน');
        const r = new FileReader();
        r.onerror = () => finishErr('อ่านไฟล์รูปไม่สำเร็จ');
        r.onload = (ev) => {
          const img = new Image();
          img.onerror = () => finishErr('อ่านไฟล์รูปไม่สำเร็จ');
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
              finishOk(outUrl);
            } catch (err) {
              finishErr('ประมวลผลรูปภาพไม่สำเร็จ');
            }
          };
          img.src = ev.target.result;
        };
        r.readAsDataURL(f);
      }, { once: true });

      try {
        inp.click();
      } catch (err) {
        finishErr('เบราว์เซอร์ไม่อนุญาตให้เปิดกล้อง');
      }
    });
  }

  window.captureLivePhotoWithStamp = runLiveCameraWithStamp;

  window.attendClass = async function(id, attended) {
    const it = currentUser?.items?.find(i => i.id === id);
    if (!it) return;
    const today = typeof todayStr === 'function' ? todayStr() : '';
    if (it.lastCheckedDate === today) return alert('คุณเช็คชื่อวิชานี้ของวันนี้ไปแล้ว!');

    if (!attended) {
      it.lastCheckedDate = today;
      it.done = true;
      if (navigator.vibrate) {
        try { navigator.vibrate([250, 100, 250]); } catch (e) {}
      }
      it.absentCount = (it.absentCount || 0) + 1;
      currentUser.points -= 10;
      if (typeof changeHp === 'function') changeHp(-15);
      const remain = (it.maxAbs || 0) - it.absentCount;
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof renderAll === 'function') renderAll();
      return alert(`ขาดเรียน ${it.name}! โดนหัก -10 แต้ม (ขาดไปแล้ว ${it.absentCount}/${it.maxAbs || 0} ครั้ง | เหลือโควตา ${Math.max(0, remain)} ครั้ง)`);
    }

    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const startMins = typeof timeToMins === 'function' ? timeToMins(it.start) : 0;
    const endMins = typeof timeToMins === 'function' ? timeToMins(it.end) : 1440;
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
        const R = 6371e3;
        const toRad = x => (x * Math.PI) / 180;
        const dLat = toRad(gps.lat - pos.coords.latitude);
        const dLon = toRad(gps.lng - pos.coords.longitude);
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(pos.coords.latitude)) * Math.cos(toRad(gps.lat)) * Math.sin(dLon / 2) ** 2;
        const dist = Math.round(R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))));
        if (dist > gps.radius) {
          return alert(`เช็กชื่อไม่ผ่าน! คุณอยู่ห่างจาก "${gps.placeName}" ประมาณ ${dist.toLocaleString()} เมตร (อนุญาตไม่เกิน ${gps.radius.toLocaleString()} เมตร)`);
        }
        gpsTag = `ยืนยัน GPS: ${gps.placeName} (ห่าง ${dist} ม.)`;
      } catch (e) {
        return alert('กรุณาเปิด GPS (Location) และอนุญาตสิทธิ์ตำแหน่งที่ตั้งก่อนกดเข้าเรียนครับ');
      }
    }

    try {
      const photoUrl = await runLiveCameraWithStamp(`เข้าเรียน: ${it.name}`);
      it.lastCheckedDate = today;
      it.done = true;
      currentUser.points += 5;
      if (typeof changeHp === 'function') changeHp(5);
      if (!Array.isArray(currentUser.proofLogs)) currentUser.proofLogs = [];
      currentUser.proofLogs.unshift({
        id: 'pf_' + Date.now(),
        type: 'เข้าเรียน',
        title: `${it.code ? `[${it.code}] ` : ''}${it.name}`,
        note: `เข้าเรียนตรงเวลา (${it.start}-${it.end})`,
        photo: photoUrl,
        gpsStatus: gpsTag,
        pts: 5,
        reports: [],
        penalized: false,
        timeStr: new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
      });
      if (currentUser.proofLogs.length > 9) currentUser.proofLogs = currentUser.proofLogs.slice(0, 9);
      if (typeof fireConfetti === 'function') fireConfetti();
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof renderAll === 'function') renderAll();
      alert(`ยืนยันเข้าเรียน ${it.name} สำเร็จ! +5 แต้ม (โพสต์ลงแคตตาล็อกหลักฐานแล้ว)`);
    } catch (err) {
      alert(`ยกเลิกการเช็กชื่อ: ${err} (ต้องถ่ายรูปสดยืนยันเท่านั้นจึงจะได้แต้ม)`);
    }
  };
})();
/* === 14. BILINGUAL TH / EN AUTO-TRANSLATOR FOR ADDONS & UI === */
(function initAddonBilingualSupport() {
  const TH_TO_EN_MAP = {
    'หน้าไบโอ': 'Bio Profile',
    'เสียงฝนตกอ่านหนังสือ': 'Rain Sound (Focus)',
    'ปิดเสียงฝนตก (เล่นอยู่)': 'Stop Rain Sound',
    'ตารางเรียน (Grid)': 'Timetable (Grid)',
    'ตั้งพิกัดสถานที่เรียน (GPS ปิดอยู่)': 'Campus GPS (Off)',
    'คลังรูปหลักฐาน (IG)': 'Proof Gallery (IG)',
    'วันนี้ยังไม่มีรายการที่ต้องทำ': 'No tasks or classes scheduled today.',
    'เข้าเรียน (+5)': 'Attend (+5)',
    'ขาดเรียน': 'Absent',
    'เริ่มจับเวลา': 'Start Timer',
    'ใช้ Skip Pass': 'Use Skip Pass',
    'เช็คชื่อ / เสร็จแล้ว': 'Checked / Done',
    'คำเตือน: หากไม่ทำรายการนี้ จะถูกหัก -15 แต้ม': 'Warning: Missing this deducts -15 pts',
    'ตารางเรียนรายสัปดาห์': 'Weekly Timetable Grid',
    'เลื่อนซ้าย-ขวาเพื่อดูช่วงเวลา • แตะที่วิชาเพื่อดูโควตาขาดเรียน': 'Swipe horizontally • Tap a class to view absence quota',
    'วัน / เวลา': 'Day / Time',
    'จันทร์': 'Mon',
    'อังคาร': 'Tue',
    'พุธ': 'Wed',
    'พฤหัสฯ': 'Thu',
    'ศุกร์': 'Fri',
    'เสาร์': 'Sat',
    'อาทิตย์': 'Sun',
    '(วันนี้)': '(Today)',
    'แตะที่ช่องรายวิชาในตารางเพื่อดูรายละเอียดและสถานะการเช็คชื่อ': 'Tap any class cell above to view details and attendance status.',
    'ปิด': 'Close',
    'ยกเลิก': 'Cancel',
    'แก้ไข': 'Edit',
    'บันทึกข้อมูลไบโอ': 'Save Bio Profile',
    'คณะ / สาขา / ชั้นปี': 'Faculty / Major / Year',
    'เป้าหมายเทอมนี้ (Goal)': 'Semester Goal',
    'ไบโอ / คติเตือนใจ (Bio)': 'Bio / Motto',
    'วิชาที่ลงเรียน': 'Enrolled Classes',
    'ภารกิจที่สำเร็จ': 'Completed Tasks',
    'เปลี่ยนรูป': 'Change',
    'เพลง': 'Music',
    'เครื่องเล่นเพลงในเครื่อง': 'Local Audio Player',
    'เลือกเพลง': 'Pick Audio',
    'ย่อ': 'Min',
    'ก่อนหน้า': 'Prev',
    'เล่น': 'Play',
    'หยุด': 'Pause',
    'ถัดไป': 'Next',
    'วนซ้ำ': 'Loop',
    'ระบบเพื่อน (Friends)': 'Friends System',
    'เพิ่มเพื่อน & คำขอ': 'Add & Requests',
    'ค้นหา': 'Search',
    'รีเฟรช': 'Refresh',
    'ยอมรับ': 'Accept',
    'ปฏิเสธ': 'Decline',
    'ลบเพื่อน': 'Remove',
    'ตารางอันดับวินัย (Leaderboard)': 'Discipline Leaderboard',
    '7. ตารางอันดับวินัย (Leaderboard)': '7. Discipline Leaderboard',
    '8. คลังหลักฐาน (IG Grid)': '8. Proof Gallery (IG Grid)',
    'ตั้งค่าเสียงเตือน (หยาบ/แรง/พูดดี)': 'Alert Voice Tone Settings',
    'ตั้งค่าสถานที่เรียน (GPS)': 'Campus GPS Settings',
    'บันทึกพิกัดสถานที่เรียน': 'Save Campus GPS',
    'แก้ไขข้อมูลรายวิชา': 'Edit Class Details',
    'บันทึกการแก้ไข': 'Save Changes',
    'ห้องเรียน (Room)': 'Room',
    'กลุ่มเรียน (Sec)': 'Section (Sec)'
  };

  function getActiveLang() {
    const userLang = (typeof currentUser !== 'undefined' && currentUser?.settings?.lang)
      ? String(currentUser.settings.lang).toLowerCase()
      : '';
    if (userLang === 'en' || userLang === 'th') return userLang;
    const htmlLang = (document.documentElement.lang || '').toLowerCase();
    return htmlLang.startsWith('en') ? 'en' : 'th';
  }

  function translateTextString(str, lang) {
    if (lang !== 'en' || !str) return str;
    const trimmed = str.trim();
    if (TH_TO_EN_MAP[trimmed]) {
      return str.replace(trimmed, TH_TO_EN_MAP[trimmed]);
    }
    return str
      .replace(/^พิกัดเรียน:\s*(.+?)\s*\(เปิดตรวจ GPS\)$/, 'Campus GPS: $1 (Active)')
      .replace(/^ตั้งค่าเสียงเตือน\s*\((.+?)\)\s*&\s*ทดสอบ$/, 'Alert Tone ($1) & Test')
      .replace(/^ทำสำเร็จ\s*(\d+)\s*\/\s*(\d+)\s*รายการ$/, 'Completed $1 / $2 items')
      .replace(/^รายชื่อเพื่อน\s*\((\d+)\)$/, 'Friends ($1)')
      .replace(/^คำขอเป็นเพื่อนที่เข้ามา\s*\((\d+)\)$/, 'Incoming Requests ($1)')
      .replace(/^ทั้งหมด\s*\((\d+)\)$/, 'All ($1)')
      .replace(/^เข้าเรียน$/, 'Classes')
      .replace(/^ภารกิจ\/อ่าน$/, 'Tasks / Study')
      .replace(/ห้อง\s+([^•)]+)/g, 'Room $1');
  }

  function applyAddonLanguage(root = document.body) {
    if (!root) return;
    const lang = getActiveLang();

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const tag = node.parentElement?.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA') return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const nodes = [];
    let current;
    while ((current = walker.nextNode())) nodes.push(current);

    nodes.forEach(node => {
      if (node._origThText === undefined) {
        node._origThText = node.nodeValue;
      }
      if (lang === 'th') {
        if (node.nodeValue !== node._origThText) node.nodeValue = node._origThText;
      } else {
        const translated = translateTextString(node._origThText, 'en');
        if (node.nodeValue !== translated) node.nodeValue = translated;
      }
    });

    const roomInp = document.getElementById('addonClassRoomInput');
    const secInp = document.getElementById('addonClassSecInput');
    if (roomInp) roomInp.placeholder = lang === 'en' ? 'e.g. SC-402' : 'เช่น SC-402';
    if (secInp) secInp.placeholder = lang === 'en' ? 'e.g. 01' : 'เช่น 01';
  }

  // ดักฟังก์ชันสลับภาษาของไฟล์หลัก (ถ้ามี)
  ['setLang', 'toggleLang', 'switchLang', 'changeLang'].forEach(fnName => {
    if (typeof window[fnName] === 'function' && !window[fnName]._langWrapped) {
      const orig = window[fnName];
      const wrapped = function(...args) {
        const res = orig.apply(this, args);
        setTimeout(() => applyAddonLanguage(document.body), 40);
        return res;
      };
      wrapped._langWrapped = true;
      window[fnName] = wrapped;
    }
  });

  // ดักการคลิกปุ่มสลับภาษา TH / EN หรือการเปลี่ยนค่า <select> ภาษา
  document.addEventListener('click', (e) => {
    const btn = e.target?.closest('button, a, [role="button"]');
    if (!btn) return;
    const label = (btn.textContent || '').trim().toUpperCase();
    if (label === 'EN' || label === 'TH' || label === 'TH / EN' || label === 'ENGLISH' || label === 'ไทย') {
      if (typeof currentUser !== 'undefined' && currentUser) {
        if (!currentUser.settings) currentUser.settings = {};
        if (label === 'EN' || label === 'ENGLISH') currentUser.settings.lang = 'en';
        else if (label === 'TH' || label === 'ไทย') currentUser.settings.lang = 'th';
        else currentUser.settings.lang = getActiveLang() === 'en' ? 'th' : 'en';
      }
      setTimeout(() => applyAddonLanguage(document.body), 50);
    }
  }, true);

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (!el || el.tagName !== 'SELECT') return;
    const val = String(el.value || '').toLowerCase();
    if (val === 'en' || val === 'th') {
      if (typeof currentUser !== 'undefined' && currentUser) {
        if (!currentUser.settings) currentUser.settings = {};
        currentUser.settings.lang = val;
      }
      setTimeout(() => applyAddonLanguage(document.body), 50);
    }
  }, true);

  const _prevRenderAllLang = window.renderAll;
  window.renderAll = function() {
    if (typeof _prevRenderAllLang === 'function') _prevRenderAllLang();
    setTimeout(() => applyAddonLanguage(document.body), 30);
  };

  let _langObsTimer = null;
  const langObserver = new MutationObserver(() => {
    clearTimeout(_langObsTimer);
    _langObsTimer = setTimeout(() => applyAddonLanguage(document.body), 60);
  });

  if (document.body) {
    langObserver.observe(document.body, { childList: true, subtree: true });
    applyAddonLanguage(document.body);
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      langObserver.observe(document.body, { childList: true, subtree: true });
      applyAddonLanguage(document.body);
    });
  }
})();
/* === 15. COMPLETE TH / EN TRANSLATOR FOR MENUS, DASHBOARD & WIDGETS === */
(function initCompleteBilingualFix() {
  const EXACT_MAP = {
    'หน้าหลัก (Today\'s Dashboard)': 'Today\'s Dashboard',
    'หน้าหลัก': 'Dashboard',
    '1. การเข้าเรียน': '1. Class Attendance',
    '2. อ่านหนังสือ': '2. Reading',
    '3. ออกกำลังกาย': '3. Workout',
    '4. ทำงาน (Assignments)': '4. Assignments',
    '5. เรียนชดเชย': '5. Make-up Class',
    '6. วิเคราะห์เวลาว่าง': '6. Free Time Analysis',
    '7. Discipline Leaderboard': '7. Discipline Leaderboard',
    '8. Proof Gallery (IG Grid)': '8. Proof Gallery (IG Grid)',
    'สาขาการบัญชี': 'Accounting Major',
    'ตั้งวันสอบ': 'Set Exam Date',
    'รายการที่ต้องทำ "ในวันนี้"': 'Today\'s To-Do List',
    'โน้ตด่วนกันลืม (Quick Memo)': 'Quick Memo',
    'บันทึกโน้ต': 'Save Memo',
    'หลอดเลือดวินัย (HP)': 'Discipline HP',
    'สรุปความสำเร็จรายสัปดาห์': 'Weekly Progress',
    'Bio Profile': 'Bio Profile',
    'Rain Sound (Focus)': 'Rain Sound (Focus)',
    'Timetable (Grid)': 'Timetable (Grid)',
    'Proof Gallery (IG)': 'Proof Gallery (IG)',
    'Checked / Done': 'Checked / Done',
    'Music': 'Music'
  };

  const TONE_NAME_MAP = {
    'โหมดหยาบ': 'Harsh Mode',
    'โหมดพูดแรง': 'Strict Mode',
    'โหมดพูดดี': 'Polite Mode'
  };

  let currentAddonLang = (typeof currentUser !== 'undefined' && currentUser?.settings?.lang === 'en') ? 'en' : 'th';

  function translateLine(raw, lang) {
    if (lang !== 'en' || !raw) return raw;
    let out = raw;
    const trimmed = out.trim();

    if (EXACT_MAP[trimmed]) {
      return out.replace(trimmed, EXACT_MAP[trimmed]);
    }

    for (const [thKey, enVal] of Object.entries(EXACT_MAP)) {
      if (out.includes(thKey)) {
        out = out.split(thKey).join(enVal);
      }
    }

    for (const [thTone, enTone] of Object.entries(TONE_NAME_MAP)) {
      if (out.includes(thTone)) {
        out = out.split(thTone).join(enTone);
      }
    }

    out = out
      .replace(/ตั้งค่าเสียงเตือน\s*\(([^)]+)\)\s*&\s*ทดสอบ/g, 'Alert Voice Tone ($1) & Test')
      .replace(/พิกัดเรียน:\s*([^()]+?)\s*\(เปิดตรวจ GPS\)/g, 'Campus GPS: $1 (Active)')
      .replace(/ตั้งพิกัดสถานที่เรียน\s*\(GPS ปิดอยู่\)/g, 'Set Campus GPS (Off)')
      .replace(/(\d+(?:\.\d+)?)\s*ชม\./g, '$1 hrs')
      .replace(/ทำสำเร็จ\s*(\d+)\s*\/\s*(\d+)\s*รายการ/g, 'Completed $1 / $2 items')
      .replace(/ขาดไปแล้ว\s*(\d+)\/(\d+)\s*ครั้ง/g, 'Absent $1/$2 times')
      .replace(/เหลือโควตาขาด\s*(\d+)\s*ครั้ง/g, '$1 absences left')
      .replace(/วินัยสร้างอิสระ เป้าหมายคือ เรียนให้จบ/g, 'Discipline brings freedom; goal is graduation')
      .replace(/วินัยสร้างอิสระ เป้าหมายคือเกรดนิยม/g, 'Discipline brings freedom; goal is honors');

    return out;
  }

  function runFullTranslation() {
    if (!document.body) return;

    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      const uLang = String(currentUser.settings.lang).toLowerCase();
      if (uLang === 'en' || uLang === 'th') currentAddonLang = uLang;
    }

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p || ['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT'].includes(p.tagName)) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const textNodes = [];
    let n;
    while ((n = walker.nextNode())) textNodes.push(n);

    textNodes.forEach(node => {
      if (node._baseText === undefined) {
        node._baseText = node.nodeValue;
      }
      const target = currentAddonLang === 'en' ? translateLine(node._baseText, 'en') : node._baseText;
      if (node.nodeValue !== target) {
        node.nodeValue = target;
      }
    });
  }

  window.setAddonLanguage = function(lang) {
    currentAddonLang = String(lang || '').toLowerCase() === 'en' ? 'en' : 'th';
    if (typeof currentUser !== 'undefined' && currentUser) {
      if (!currentUser.settings) currentUser.settings = {};
      currentUser.settings.lang = currentAddonLang;
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
    }
    runFullTranslation();
  };

  // ดักทุกการคลิกปุ่มหรือเปลี่ยนตัวเลือกที่เกี่ยวกับภาษา
  document.addEventListener('click', (e) => {
    const el = e.target?.closest('button, a, label, [role="button"], span');
    if (!el) return;
    const txt = (el.textContent || '').trim().toLowerCase();
    if (txt === 'en' || txt.includes('english')) {
      setTimeout(() => window.setAddonLanguage('en'), 40);
    } else if (txt === 'th' || txt.includes('ไทย') || txt.includes('thai')) {
      setTimeout(() => window.setAddonLanguage('th'), 40);
    } else if (txt.includes('th / en') || txt.includes('ภาษา') || txt.includes('language')) {
      setTimeout(() => {
        const cur = (typeof currentUser !== 'undefined' && currentUser?.settings?.lang)
          ? currentUser.settings.lang
          : (currentAddonLang === 'en' ? 'th' : 'en');
        window.setAddonLanguage(cur);
      }, 60);
    }
  }, true);

  document.addEventListener('change', (e) => {
    const sel = e.target;
    if (!sel || sel.tagName !== 'SELECT') return;
    const v = String(sel.value || '').toLowerCase();
    const t = String(sel.options?.[sel.selectedIndex]?.text || '').toLowerCase();
    if (v === 'en' || t.includes('en') || t.includes('english')) {
      setTimeout(() => window.setAddonLanguage('en'), 40);
    } else if (v === 'th' || t.includes('th') || t.includes('ไทย')) {
      setTimeout(() => window.setAddonLanguage('th'), 40);
    }
  }, true);

  let _trTimer = null;
  const mo = new MutationObserver(() => {
    clearTimeout(_trTimer);
    _trTimer = setTimeout(runFullTranslation, 50);
  });

  if (document.body) {
    mo.observe(document.body, { childList: true, subtree: true });
    runFullTranslation();
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      mo.observe(document.body, { childList: true, subtree: true });
      runFullTranslation();
    });
  }
})();
/* === 16. DIRECT TH / EN FORCE SWITCHER & FULL PAGE TRANSLATOR === */
(function initDirectForceLanguageSwitcher() {
  const PHRASE_MAP = [
    ['หน้าหลัก (Today\'s Dashboard)', 'Today\'s Dashboard'],
    ['หน้าหลัก', 'Dashboard'],
    ['1. การเข้าเรียน', '1. Class Attendance'],
    ['2. อ่านหนังสือ', '2. Reading'],
    ['3. ออกกำลังกาย', '3. Workout'],
    ['4. ทำงาน (Assignments)', '4. Assignments'],
    ['5. เรียนชดเชย', '5. Make-up Class'],
    ['6. วิเคราะห์เวลาว่าง', '6. Free Time Analysis'],
    ['7. Discipline Leaderboard', '7. Discipline Leaderboard'],
    ['8. Proof Gallery (IG Grid)', '8. Proof Gallery (IG Grid)'],
    ['สาขาการบัญชี', 'Accounting Major'],
    ['ตั้งวันสอบ', 'Set Exam Date'],
    ['รายการที่ต้องทำ "ในวันนี้"', 'Today\'s To-Do List'],
    ['โน้ตด่วนกันลืม (Quick Memo)', 'Quick Memo'],
    ['บันทึกโน้ต', 'Save Memo'],
    ['หลอดเลือดวินัย (HP)', 'Discipline HP'],
    ['สรุปความสำเร็จรายสัปดาห์', 'Weekly Progress'],
    ['โหมดหยาบ', 'Harsh Mode'],
    ['โหมดพูดแรง', 'Strict Mode'],
    ['โหมดพูดดี', 'Polite Mode'],
    ['วินัยสร้างอิสระ เป้าหมายคือ เรียนให้จบ', 'Discipline brings freedom; goal is graduation'],
    ['วินัยสร้างอิสระ เป้าหมายคือเกรดนิยม', 'Discipline brings freedom; goal is honors'],
    ['เข้าเรียน (+5)', 'Attend (+5)'],
    ['ขาดเรียน', 'Absent'],
    ['เริ่มจับเวลา', 'Start Timer'],
    ['ใช้ Skip Pass', 'Use Skip Pass'],
    ['เช็คชื่อ / เสร็จแล้ว', 'Checked / Done'],
    ['เสียงฝนตกอ่านหนังสือ', 'Rain Sound (Focus)'],
    ['ปิดเสียงฝนตก (เล่นอยู่)', 'Stop Rain Sound'],
    ['ตารางเรียน (Grid)', 'Timetable (Grid)'],
    ['คลังรูปหลักฐาน (IG)', 'Proof Gallery (IG)'],
    ['หน้าไบโอ', 'Bio Profile'],
    ['ห้องเรียน (Room)', 'Room'],
    ['กลุ่มเรียน (Sec)', 'Section (Sec)'],
    ['บันทึกตารางเรียน', 'Save Class'],
    ['รหัสวิชา', 'Course Code'],
    ['ชื่อวิชา', 'Course Name'],
    ['วันในสัปดาห์', 'Day of Week'],
    ['โควตาขาดเรียนสูงสุด (ครั้ง)', 'Max Absences'],
    ['เวลาเริ่ม', 'Start Time'],
    ['เวลาเลิกเรียน', 'End Time'],
    ['จันทร์', 'Mon'],
    ['อังคาร', 'Tue'],
    ['พุธ', 'Wed'],
    ['พฤหัสฯ', 'Thu'],
    ['พฤหัสบดี', 'Thu'],
    ['ศุกร์', 'Fri'],
    ['เสาร์', 'Sat'],
    ['อาทิตย์', 'Sun'],
    ['ชม.', 'hrs']
  ];

  function getLangMode() {
    if (window._forceAddonLang === 'en' || window._forceAddonLang === 'th') {
      return window._forceAddonLang;
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      const l = String(currentUser.settings.lang).toLowerCase();
      if (l === 'en' || l === 'th') return l;
    }
    return 'th';
  }

  function convertToEnglish(text) {
    let out = text;
    for (const [th, en] of PHRASE_MAP) {
      if (out.includes(th)) {
        out = out.split(th).join(en);
      }
    }
    out = out
      .replace(/ตั้งค่าเสียงเตือน\s*\(([^)]+)\)\s*&\s*ทดสอบ/g, 'Alert Voice Tone ($1) & Test')
      .replace(/พิกัดเรียน:\s*([^()]+?)\s*\(เปิดตรวจ GPS\)/g, 'Campus GPS: $1 (Active)')
      .replace(/ตั้งพิกัดสถานที่เรียน\s*\(GPS ปิดอยู่\)/g, 'Set Campus GPS (Off)')
      .replace(/ทำสำเร็จ\s*(\d+)\s*\/\s*(\d+)\s*รายการ/g, 'Completed $1 / $2 items')
      .replace(/ขาดไปแล้ว\s*(\d+)\/(\d+)\s*ครั้ง/g, 'Absent $1/$2 times')
      .replace(/เหลือโควตาขาด\s*(\d+)\s*ครั้ง/g, '$1 absences left');
    return out;
  }

  function applyForceLanguageNow() {
    if (!document.body) return;
    const mode = getLangMode();

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const tag = node.parentElement?.tagName;
        if (!tag || ['SCRIPT', 'STYLE', 'INPUT', 'TEXTAREA'].includes(tag)) {
          return NodeFilter.FILTER_REJECT;
        }
        if (node.parentElement.closest('#addonLangSwitchPill')) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const list = [];
    let n;
    while ((n = walker.nextNode())) list.push(n);

    list.forEach(node => {
      if (node._rawTh === undefined) node._rawTh = node.nodeValue;
      const desired = mode === 'en' ? convertToEnglish(node._rawTh) : node._rawTh;
      if (node.nodeValue !== desired) node.nodeValue = desired;
    });

    const pill = document.getElementById('addonLangSwitchPill');
    if (pill) {
      pill.textContent = mode === 'en' ? 'EN → TH' : 'TH → EN';
      pill.style.background = mode === 'en' ? '#10b981' : '#1e293b';
      pill.style.color = mode === 'en' ? '#020617' : '#38bdf8';
    }
  }

  window.toggleAddonForceLang = function() {
    const next = getLangMode() === 'en' ? 'th' : 'en';
    window._forceAddonLang = next;
    if (typeof currentUser !== 'undefined' && currentUser) {
      if (!currentUser.settings) currentUser.settings = {};
      currentUser.settings.lang = next;
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
    }
    if (typeof window.setLang === 'function') {
      try { window.setLang(next); } catch (e) {}
    }
    if (typeof window.renderAll === 'function') {
      try { window.renderAll(); } catch (e) {}
    }
    applyForceLanguageNow();
  };

  function ensureLangPill() {
    if (document.getElementById('addonLangSwitchPill') || !document.body) return;
    const btn = document.createElement('button');
    btn.id = 'addonLangSwitchPill';
    btn.type = 'button';
    btn.textContent = 'TH → EN';
    btn.style.cssText = 'position:fixed;bottom:14px;left:14px;z-index:9995;background:#1e293b;color:#38bdf8;border:1px solid #38bdf8;border-radius:999px;padding:7px 12px;font-size:11px;font-weight:800;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,0.6);';
    btn.onclick = window.toggleAddonForceLang;
    document.body.appendChild(btn);
  }

  let _t = null;
  const obs = new MutationObserver(() => {
    clearTimeout(_t);
    _t = setTimeout(applyForceLanguageNow, 40);
  });

  function start() {
    ensureLangPill();
    applyForceLanguageNow();
    if (document.body) {
      obs.observe(document.body, { childList: true, subtree: true });
    }
    setInterval(applyForceLanguageNow, 700);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
/* === 17. EXTEND WEEKLY TIMETABLE GRID HOURS UP TO 21:00 === */
(function extendTimetableGridTo21() {
  const EXTENDED_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];
  const DAYS_LIST = [
    { d: 1, name: 'จันทร์' }, { d: 2, name: 'อังคาร' }, { d: 3, name: 'พุธ' },
    { d: 4, name: 'พฤหัสฯ' }, { d: 5, name: 'ศุกร์' }, { d: 6, name: 'เสาร์' }, { d: 0, name: 'อาทิตย์' }
  ];

  function getMinsSafe(t) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(t);
    const p = String(t || '0:0').split(':').map(Number);
    return (p[0] || 0) * 60 + (p[1] || 0);
  }

  const _origOpenGrid = window.openTimetableGrid;
  window.openTimetableGrid = function() {
    if (typeof _origOpenGrid === 'function') _origOpenGrid();
    const modal = document.getElementById('timetableGridModal');
    if (!modal || typeof currentUser === 'undefined' || !currentUser) return;

    const todayDow = new Date().getDay();
    const classes = (currentUser.items || []).filter(i => i.type === 'class');

    const headerCells = EXTENDED_HOURS.map(h =>
      `<th style="min-width:68px;padding:8px 4px;border:1px solid #334155;background:#0f172a;color:#94a3b8;font-size:11px;text-align:center;">${String(h).padStart(2, '0')}:00</th>`
    ).join('');

    const rowsHtml = DAYS_LIST.map(dayObj => {
      const isToday = dayObj.d === todayDow;
      const dayClasses = classes.filter(c => Number(c.day) === dayObj.d);
      let cells = '';
      let skipUntil = -1;

      EXTENDED_HOURS.forEach(h => {
        if (h < skipUntil) return;
        const found = dayClasses.find(c => Math.floor(getMinsSafe(c.start) / 60) === h);

        if (found) {
          const startH = Math.floor(getMinsSafe(found.start) / 60);
          const endH = Math.ceil(getMinsSafe(found.end) / 60);
          const span = Math.max(1, Math.min(endH - startH, 22 - h));
          skipUntil = h + span;

          const remain = (found.maxAbs || 0) - (found.absentCount || 0);
          const isRisk = remain <= 1;
          const bg = isRisk ? 'rgba(239,68,68,0.22)' : 'rgba(16,185,129,0.18)';
          const border = isRisk ? '#ef4444' : '#10b981';

          const r = String(found.room ?? '').trim();
          const s = String(found.sec ?? '').trim();
          const roomSecParts = [];
          if (r) roomSecParts.push(`ห้อง ${r}`);
          if (s) roomSecParts.push(`Sec ${s}`);
          const roomSecHtml = roomSecParts.length
            ? `<div style="font-size:10px;color:#7dd3fc;margin-top:2px;font-weight:600;">${roomSecParts.join(' • ')}</div>`
            : '';

          cells += `<td colspan="${span}" onclick="inspectGridClass('${found.id}')" style="padding:6px;border:1px solid #334155;background:${bg};border-left:3px solid ${border};cursor:pointer;vertical-align:top;">
            <div style="font-size:11px;font-weight:bold;color:#fff;line-height:1.25;">${found.code ? `[${found.code}] ` : ''}${found.name}</div>
            <div style="font-size:10px;color:#cbd5e1;margin-top:3px;">${found.start}-${found.end}</div>
            ${roomSecHtml}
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

    const tableEl = modal.querySelector('table');
    if (tableEl) {
      tableEl.style.minWidth = '1020px';
      tableEl.innerHTML = `
        <thead>
          <tr>
            <th style="position:sticky;left:0;top:0;z-index:3;background:#0f172a;border:1px solid #334155;padding:8px;color:#10b981;font-size:12px;">วัน / เวลา</th>
            ${headerCells}
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      `;
    }
  };
})();
/* === 18. DYNAMIC AUTO-EXPANDING TIMETABLE GRID HOURS AFTER 19:00 === */
(function initDynamicTimetableHours() {
  const DAYS_LIST = [
    { d: 1, name: 'จันทร์' }, { d: 2, name: 'อังคาร' }, { d: 3, name: 'พุธ' },
    { d: 4, name: 'พฤหัสฯ' }, { d: 5, name: 'ศุกร์' }, { d: 6, name: 'เสาร์' }, { d: 0, name: 'อาทิตย์' }
  ];

  function getMinsSafe(t) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(t);
    const p = String(t || '0:0').split(':').map(Number);
    return (p[0] || 0) * 60 + (p[1] || 0);
  }

  const _prevOpenGrid = window.openTimetableGrid;
  window.openTimetableGrid = function() {
    if (typeof _prevOpenGrid === 'function') _prevOpenGrid();
    const modal = document.getElementById('timetableGridModal');
    if (!modal || typeof currentUser === 'undefined' || !currentUser) return;

    const todayDow = new Date().getDay();
    const classes = (currentUser.items || []).filter(i => i.type === 'class');

    // คำนวณชั่วโมงเริ่มต้น (ขั้นต่ำ 08:00) และชั่วโมงสิ้นสุด (ขั้นต่ำ 19:00 และขยายเพิ่มตามวิชาที่เลิกดึกสุด)
    let minHour = 8;
    let maxHour = 19;
    classes.forEach(c => {
      const sMins = getMinsSafe(c.start);
      const eMins = getMinsSafe(c.end);
      if (sMins > 0) {
        minHour = Math.min(minHour, Math.floor(sMins / 60));
      }
      if (eMins > 0) {
        const endCol = Math.max(Math.floor(sMins / 60), Math.ceil(eMins / 60) - 1);
        maxHour = Math.max(maxHour, Math.min(23, endCol));
      }
    });

    const hours = [];
    for (let h = minHour; h <= maxHour; h++) {
      hours.push(h);
    }

    const headerCells = hours.map(h =>
      `<th style="min-width:68px;padding:8px 4px;border:1px solid #334155;background:#0f172a;color:#94a3b8;font-size:11px;text-align:center;">${String(h).padStart(2, '0')}:00</th>`
    ).join('');

    const rowsHtml = DAYS_LIST.map(dayObj => {
      const isToday = dayObj.d === todayDow;
      const dayClasses = classes.filter(c => Number(c.day) === dayObj.d);
      let cells = '';
      let skipUntil = -1;

      hours.forEach(h => {
        if (h < skipUntil) return;
        const found = dayClasses.find(c => Math.floor(getMinsSafe(c.start) / 60) === h);

        if (found) {
          const startH = Math.floor(getMinsSafe(found.start) / 60);
          const endH = Math.ceil(getMinsSafe(found.end) / 60);
          const span = Math.max(1, Math.min(endH - startH, (maxHour + 1) - h));
          skipUntil = h + span;

          const remain = (found.maxAbs || 0) - (found.absentCount || 0);
          const isRisk = remain <= 1;
          const bg = isRisk ? 'rgba(239,68,68,0.22)' : 'rgba(16,185,129,0.18)';
          const border = isRisk ? '#ef4444' : '#10b981';

          const r = String(found.room ?? '').trim();
          const s = String(found.sec ?? '').trim();
          const roomSecParts = [];
          if (r) roomSecParts.push(`ห้อง ${r}`);
          if (s) roomSecParts.push(`Sec ${s}`);
          const roomSecHtml = roomSecParts.length
            ? `<div style="font-size:10px;color:#7dd3fc;margin-top:2px;font-weight:600;">${roomSecParts.join(' • ')}</div>`
            : '';

          cells += `<td colspan="${span}" onclick="inspectGridClass('${found.id}')" style="padding:6px;border:1px solid #334155;background:${bg};border-left:3px solid ${border};cursor:pointer;vertical-align:top;">
            <div style="font-size:11px;font-weight:bold;color:#fff;line-height:1.25;">${found.code ? `[${found.code}] ` : ''}${found.name}</div>
            <div style="font-size:10px;color:#cbd5e1;margin-top:3px;">${found.start}-${found.end}</div>
            ${roomSecHtml}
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

    const tableEl = modal.querySelector('table');
    if (tableEl) {
      tableEl.style.minWidth = `${Math.max(860, 70 + hours.length * 70)}px`;
      tableEl.innerHTML = `
        <thead>
          <tr>
            <th style="position:sticky;left:0;top:0;z-index:3;background:#0f172a;border:1px solid #334155;padding:8px;color:#10b981;font-size:12px;">วัน / เวลา</th>
            ${headerCells}
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      `;
    }
  };
})();
/* === 19. AUTO GPS FACT-CHECK & SYNC FIX FOR FRIEND REPORTS === */
(function initAutoGpsFactCheckAndSyncFix() {
  const FACT_CHECK_PHRASES = [
    ['✓ ยืนยันพิกัดแล้ว (พ้นข้อกล่าวหา)', '✓ GPS Verified (Cleared)'],
    ['✕ ผิดกติกา (หัก -15 แต้ม)', '✕ Rule Violation (-15 pts)'],
    ['ไม่มีข้อมูลพิกัด GPS ยืนยัน', 'No Verified GPS Coordinates'],
    ['ยืนยันพิกัด GPS แล้ว', 'GPS Verified'],
    ['อยู่นอกรัศมีสถานที่เรียน', 'Outside Campus Radius'],
    ['ระยะห่างจากจุดเรียนจริง:', 'Distance from Campus:'],
    ['รายงานรูปผิดกติกา / โกง (หัก -15 แต้ม)', 'Report Rule Violation (-15 pts)'],
    ['พ้นข้อกล่าวหาแล้ว (ยืนยันพิกัด GPS ถูกต้อง)', 'Cleared (Valid Campus GPS Verified)']
  ];

  let _isProcessingPenaltyQueue = false;
  let _isSyncingCloudState = false;

  function isEnLang() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function fcMsg(thText, enText) {
    return isEnLang() ? enText : thText;
  }

  function calcGeoMeters(lat1, lon1, lat2, lon2) {
    const R = 6371e3;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return Math.round(R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))));
  }

  function hasValidCampusGps(gps) {
    return !!(
      gps &&
      gps.lat !== '' &&
      gps.lng !== '' &&
      gps.lat !== null &&
      gps.lng !== null &&
      !Number.isNaN(Number(gps.lat)) &&
      !Number.isNaN(Number(gps.lng))
    );
  }

  async function captureCurrentGpsSnapshot() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return {
        captureCoords: null,
        distanceToCampus: null,
        statusText: fcMsg('ไม่มีข้อมูลพิกัด GPS ยืนยัน', 'No Verified GPS Coordinates')
      };
    }

    const gpsCfg = (typeof currentUser !== 'undefined' && currentUser?.campusGps) ? currentUser.campusGps : null;

    try {
      const pos = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 8000,
          maximumAge: 0
        });
      });

      const coords = {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
        accuracy: Math.round(pos.coords.accuracy || 0),
        capturedAt: new Date().toISOString()
      };

      let distanceToCampus = null;
      let statusText = fcMsg(
        `พิกัด GPS: ${coords.lat}, ${coords.lng} (±${coords.accuracy}m)`,
        `GPS: ${coords.lat}, ${coords.lng} (±${coords.accuracy}m)`
      );

      if (hasValidCampusGps(gpsCfg)) {
        distanceToCampus = calcGeoMeters(coords.lat, coords.lng, Number(gpsCfg.lat), Number(gpsCfg.lng));
        const placeLabel = gpsCfg.placeName || fcMsg('สถานที่เรียน', 'Campus');
        statusText = fcMsg(
          `ยืนยันพิกัด GPS แล้ว: ${placeLabel} (ห่าง ${distanceToCampus.toLocaleString()} ม.)`,
          `GPS Verified: ${placeLabel} (${distanceToCampus.toLocaleString()} m away)`
        );
      }

      return { captureCoords: coords, distanceToCampus, statusText };
    } catch (err) {
      return {
        captureCoords: null,
        distanceToCampus: null,
        statusText: fcMsg('ไม่มีข้อมูลพิกัด GPS ยืนยัน', 'No Verified GPS Coordinates')
      };
    }
  }

  function enrichLatestProofWithSnapshot(snapshot) {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.proofLogs) || !currentUser.proofLogs.length) {
      return;
    }
    const latest = currentUser.proofLogs[0];
    if (!latest) return;

    latest.captureCoords = snapshot.captureCoords;
    latest.distanceToCampus = snapshot.distanceToCampus;
    if (snapshot.statusText) {
      latest.gpsStatus = snapshot.statusText;
    }
    if (!latest.factCheckStatus) {
      latest.factCheckStatus = snapshot.captureCoords ? 'gps_captured' : 'no_gps';
    }
    if (!latest.pendingPenalty) {
      latest.pendingPenalty = null;
    }
  }

  /* --- 1. ดัก attendClass และ submitProof เพื่อฝัง captureCoords & distanceToCampus ณ วินาทีถ่ายรูป --- */
  const _prevAttendClass19 = window.attendClass;
  window.attendClass = async function(id, attended) {
    const it = (typeof currentUser !== 'undefined' && currentUser?.items)
      ? currentUser.items.find(i => i.id === id)
      : null;
    const prevTopId = (typeof currentUser !== 'undefined' && currentUser?.proofLogs?.[0]?.id) || null;

    let gpsSnapshot = null;
    if (attended && it) {
      gpsSnapshot = await captureCurrentGpsSnapshot();
    }

    const result = typeof _prevAttendClass19 === 'function'
      ? await _prevAttendClass19.apply(this, arguments)
      : undefined;

    if (attended && gpsSnapshot && typeof currentUser !== 'undefined' && currentUser?.proofLogs?.[0]) {
      const topLog = currentUser.proofLogs[0];
      if (topLog.id !== prevTopId) {
        enrichLatestProofWithSnapshot(gpsSnapshot);
        if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      }
    }
    return result;
  };

  const _prevSubmitProof19 = window.submitProof;
  window.submitProof = async function() {
    const txtVal = (document.getElementById('proofText')?.value || '').trim();
    const prevTopId = (typeof currentUser !== 'undefined' && currentUser?.proofLogs?.[0]?.id) || null;
    const canCapture = txtVal.length >= 10;

    const gpsSnapshot = canCapture ? await captureCurrentGpsSnapshot() : null;

    const result = typeof _prevSubmitProof19 === 'function'
      ? await _prevSubmitProof19.apply(this, arguments)
      : undefined;

    if (gpsSnapshot && typeof currentUser !== 'undefined' && currentUser?.proofLogs?.[0]) {
      const topLog = currentUser.proofLogs[0];
      if (topLog.id !== prevTopId) {
        enrichLatestProofWithSnapshot(gpsSnapshot);
        if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      }
    }
    return result;
  };

  /* --- 3. ประมวลผลคิวหักแต้ม/HP บนเครื่องเจ้าตัวโดยตรง (Safe Cloud Sync & Penalty Queue) --- */
  function processPendingFraudPenaltiesOnOwner() {
    if (_isProcessingPenaltyQueue) return;
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.proofLogs)) {
      return;
    }

    _isProcessingPenaltyQueue = true;
    try {
      let totalDeductPoints = 0;
      let totalDeductHp = 0;
      let triggeredCount = 0;
      const reasons = [];

      currentUser.proofLogs.forEach((log) => {
        if (!log || log.factCheckStatus !== 'fraud_confirmed') return;
        if (!log.pendingPenalty || log.pendingPenalty.applied !== false) return;

        const amt = Math.abs(Number(log.pendingPenalty.amount ?? 15)) || 15;
        const hpLoss = Math.abs(Number(log.pendingPenalty.hpLoss ?? 15)) || 15;

        log.pendingPenalty.applied = true;
        log.pendingPenalty.appliedAt = new Date().toISOString();
        log.penalized = true;

        totalDeductPoints += amt;
        totalDeductHp += hpLoss;
        triggeredCount += 1;
        if (log.pendingPenalty.reason) reasons.push(log.pendingPenalty.reason);
      });

      if (triggeredCount > 0) {
        currentUser.points = (Number(currentUser.points) || 0) - totalDeductPoints;
        if (typeof window.changeHp === 'function') {
          window.changeHp(-totalDeductHp);
        } else {
          currentUser.hp = Math.max(0, Math.min(100, (Number(currentUser.hp ?? 100)) - totalDeductHp));
        }

        const bannerTitle = fcMsg(
          `ถูกหัก -${totalDeductPoints} แต้ม / -${totalDeductHp}% HP`,
          `Penalty Applied: -${totalDeductPoints} pts / -${totalDeductHp}% HP`
        );
        const reasonSummary = reasons.length ? ` (${reasons.join(', ')})` : '';
        const bannerBody = fcMsg(
          `ตรวจสอบพบว่าพิกัด GPS ไม่ตรง/อยู่นอกพื้นที่ หรือหลักฐานผิดกติกา${reasonSummary}`,
          `GPS location mismatch/outside radius or rule violation confirmed${reasonSummary}`
        );

        if (typeof window.showIosInAppBanner === 'function') {
          window.showIosInAppBanner(bannerTitle, bannerBody);
        }

        if (typeof window.saveCurrentUser === 'function') {
          window.saveCurrentUser();
        }
        if (typeof window.renderAll === 'function') {
          window.renderAll();
        }
      }
    } finally {
      _isProcessingPenaltyQueue = false;
    }
  }

  /* --- Hook saveCurrentUser & syncCloudSocialState เพื่อรัน Penalty Queue อย่างปลอดภัย --- */
  const _prevSaveCurrentUser19 = window.saveCurrentUser;
  window.saveCurrentUser = function() {
    processPendingFraudPenaltiesOnOwner();
    if (typeof _prevSaveCurrentUser19 === 'function') {
      return _prevSaveCurrentUser19.apply(this, arguments);
    }
  };

  const _prevSyncCloudSocialState19 = window.syncCloudSocialState;
  window.syncCloudSocialState = async function() {
    if (_isSyncingCloudState) return;
    _isSyncingCloudState = true;
    try {
      const res = typeof _prevSyncCloudSocialState19 === 'function'
        ? await _prevSyncCloudSocialState19.apply(this, arguments)
        : undefined;

      // ดึง proofLogs ล่าสุดของตัวเองจาก Cloud เพื่อให้คำสั่ง fraud_confirmed / pendingPenalty อัปเดตเข้ามา
      if (typeof currentUser !== 'undefined' && currentUser?.id && typeof FIREBASE_DB_URL !== 'undefined') {
        const keyFn = typeof safeCloudKey === 'function'
          ? safeCloudKey
          : (s) => encodeURIComponent(String(s).trim().toLowerCase()).replace(/\./g, '%2E');

        try {
          const r = await fetch(`${FIREBASE_DB_URL}/users/${keyFn(currentUser.id)}.json`);
          const cloudDoc = await r.json();
          if (cloudDoc && Array.isArray(cloudDoc.proofLogs)) {
            const localLogs = Array.isArray(currentUser.proofLogs) ? currentUser.proofLogs : [];
            currentUser.proofLogs = cloudDoc.proofLogs.map((cLog) => {
              const localMatch = localLogs.find((l) => l.id && cLog.id && l.id === cLog.id);
              if (localMatch?.pendingPenalty?.applied && cLog?.pendingPenalty) {
                return {
                  ...cLog,
                  pendingPenalty: { ...cLog.pendingPenalty, applied: true }
                };
              }
              return cLog;
            });
          }
        } catch (fetchErr) {}
      }

      processPendingFraudPenaltiesOnOwner();
      return res;
    } finally {
      _isSyncingCloudState = false;
    }
  };

  /* --- 2. ระบบตรวจสอบข้อเท็จจริงอัตโนมัติเมื่อเพื่อนกดรายงาน (reportFriendFraudPhoto) --- */
  window.reportFriendFraudPhoto = async function(friendId, logIdx) {
    const promptMsg = fcMsg(
      'ระบุเหตุผลที่รายงาน (เช่น อยู่นอกพื้นที่เรียน / รูปไม่ตรงกับภารกิจ):',
      'Enter reason for reporting (e.g., outside campus / invalid proof):'
    );
    const reasonInput = prompt(promptMsg);
    if (!reasonInput || !reasonInput.trim()) return;
    const reason = reasonInput.trim();

    const btn = document.getElementById('reportCheatPhotoBtn');
    const origBtnText = btn ? btn.textContent : '';
    if (btn) {
      btn.textContent = fcMsg('กำลังตรวจสอบข้อเท็จจริง GPS...', 'Running GPS Fact-Check...');
      btn.disabled = true;
    }

    try {
      const dbUrl = typeof FIREBASE_DB_URL !== 'undefined'
        ? FIREBASE_DB_URL
        : 'https://lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app';
      const keyFn = typeof safeCloudKey === 'function'
        ? safeCloudKey
        : (s) => encodeURIComponent(String(s).trim().toLowerCase()).replace(/\./g, '%2E');

      const key = keyFn(friendId);
      const res = await fetch(`${dbUrl}/users/${key}.json`);
      const friendData = await res.json();

      if (!friendData || !Array.isArray(friendData.proofLogs) || !friendData.proofLogs[logIdx]) {
        alert(fcMsg('ไม่พบข้อมูลรูปภาพนี้บนเซิร์ฟเวอร์', 'Proof record not found on server.'));
        return;
      }

      const targetLog = friendData.proofLogs[logIdx];
      if (!Array.isArray(targetLog.reports)) targetLog.reports = [];

      const reporterId = (typeof currentUser !== 'undefined' && currentUser?.id) ? currentUser.id : 'friend';
      if (targetLog.factCheckStatus === 'verified_clean') {
        alert(fcMsg(
          'หลักฐานนี้ผ่านการตรวจสอบพิกัด GPS แล้ว (พ้นข้อกล่าวหา)',
          'This proof has already passed GPS verification (cleared).'
        ));
        return;
      }

      if (targetLog.factCheckStatus === 'fraud_confirmed' || targetLog.reports.some((r) => String(r).startsWith(reporterId))) {
        alert(fcMsg('คุณได้ดำเนินการกับรูปหลักฐานนี้ไปแล้วครับ', 'You have already reviewed/reported this proof.'));
        return;
      }

      targetLog.reports.push(`${reporterId} (${reason})`);

      const isAttendanceProof =
        String(targetLog.type || '').includes('เข้าเรียน') ||
        String(targetLog.type || '').toLowerCase().includes('class');
      const campusGps = friendData.campusGps || null;
      const coords = targetLog.captureCoords || null;

      let computedDistance = null;
      if (coords && hasValidCampusGps(campusGps)) {
        computedDistance = calcGeoMeters(
          Number(coords.lat),
          Number(coords.lng),
          Number(campusGps.lat),
          Number(campusGps.lng)
        );
        targetLog.distanceToCampus = computedDistance;
      } else if (typeof targetLog.distanceToCampus === 'number') {
        computedDistance = targetLog.distanceToCampus;
      }

      const radiusMeters = Number(campusGps?.radius ?? 1500);
      const isWithinCampusRadius =
        isAttendanceProof &&
        coords &&
        hasValidCampusGps(campusGps) &&
        typeof computedDistance === 'number' &&
        computedDistance <= radiusMeters;

      if (isWithinCampusRadius) {
        // กรณีที่ 1: พิกัดตรงความจริง — ยกฟ้องอัตโนมัติ (ไม่หักแต้ม และไม่แตะยอด points ของเพื่อน)
        targetLog.factCheckStatus = 'verified_clean';
        targetLog.pendingPenalty = null;
        targetLog.penalized = false;
        targetLog.gpsStatus = fcMsg(
          `ยืนยันพิกัด GPS แล้ว: ${campusGps.placeName || 'สถานที่เรียน'} (ห่าง ${computedDistance} ม.)`,
          `GPS Verified: ${campusGps.placeName || 'Campus'} (${computedDistance} m away)`
        );

        await fetch(`${dbUrl}/users/${key}.json`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(friendData)
        });

        alert(fcMsg(
          `ระบบตรวจสอบพิกัด GPS แล้ว: ผู้ใช้อยู่ในสถานที่เรียนจริง (ห่าง ${computedDistance} เมตร) จึงไม่มีการหักแต้ม`,
          `GPS Fact-Check: User is at the actual class location (${computedDistance} m away), so no points were deducted.`
        ));
      } else {
        // กรณีที่ 2: พิกัดไม่ตรง / อยู่นอกพื้นที่ / ไม่มีพิกัด หรือรายงานรูปภารกิจที่มีหลักฐานผิดกติกา — ตัดสินผิดกติกาอัตโนมัติ
        targetLog.factCheckStatus = 'fraud_confirmed';
        targetLog.pendingPenalty = {
          amount: 15,
          hpLoss: 15,
          reason,
          reportedBy: reporterId,
          distanceToCampus: computedDistance,
          applied: false,
          createdAt: new Date().toISOString()
        };

        if (typeof computedDistance === 'number') {
          targetLog.gpsStatus = fcMsg(
            `อยู่นอกรัศมีสถานที่เรียน (ห่าง ${computedDistance.toLocaleString()} ม.)`,
            `Outside Campus Radius (${computedDistance.toLocaleString()} m away)`
          );
        } else if (!coords) {
          targetLog.gpsStatus = fcMsg('ไม่มีข้อมูลพิกัด GPS ยืนยัน', 'No Verified GPS Coordinates');
        }

        // บันทึกเฉพาะสถานะ factCheckStatus & pendingPenalty ลง log โดยไม่หัก points ทับจากเครื่องผู้รายงานโดยตรง
        await fetch(`${dbUrl}/users/${key}.json`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(friendData)
        });

        alert(fcMsg(
          'ระบบตรวจสอบแล้ว: ตัดสินผิดกติกา (fraud_confirmed) และออกคำสั่งหัก -15 แต้ม / -15 HP เข้าคิวรอซิงค์ที่เครื่องเจ้าของบัญชีแล้ว',
          'Fact-Check Complete: Rule violation confirmed (fraud_confirmed); -15 pts / -15 HP penalty queued for owner sync.'
        ));
      }

      const detailModal = document.getElementById('singleProofViewer');
      if (detailModal) detailModal.style.display = 'none';

      window.activeIgUserData = friendData;
      if (typeof window.renderIgCatalogBody === 'function') {
        window.renderIgCatalogBody();
      }
    } catch (err) {
      alert(fcMsg(
        'เกิดข้อผิดพลาดในการตรวจสอบข้อเท็จจริงบน Cloud กรุณาลองใหม่',
        'Error running Cloud fact-check. Please try again.'
      ));
    } finally {
      if (btn) {
        btn.textContent = origBtnText;
        btn.disabled = false;
      }
    }
  };

  /* --- 4. แสดงป้ายสถานะผลการตรวจสอบบนหน้า IG Grid และหน้าดูรูปเดี่ยว --- */
  function getFactCheckBadgeHtml(lg) {
    const status = lg?.factCheckStatus;
    if (status === 'verified_clean') {
      return `<span class="addon-fc-badge" style="display:inline-block;background:rgba(16,185,129,0.18);border:1px solid #10b981;color:#6ee7b7;font-size:10px;font-weight:800;padding:3px 8px;border-radius:999px;margin-bottom:6px;">${fcMsg('✓ ยืนยันพิกัดแล้ว (พ้นข้อกล่าวหา)', '✓ GPS Verified (Cleared)')}</span>`;
    }
    if (status === 'fraud_confirmed' || lg?.penalized) {
      const distVal = lg?.pendingPenalty?.distanceToCampus ?? lg?.distanceToCampus;
      const distText = typeof distVal === 'number'
        ? ` • ${fcMsg('ระยะห่างจากจุดเรียนจริง:', 'Distance from Campus:')} ${distVal.toLocaleString()} ${fcMsg('ม.', 'm')}`
        : ` • ${fcMsg('ไม่มีข้อมูลพิกัด GPS ยืนยัน', 'No Verified GPS Coordinates')}`;
      return `<span class="addon-fc-badge" style="display:inline-block;background:rgba(239,68,68,0.2);border:1px solid #ef4444;color:#fca5a5;font-size:10px;font-weight:800;padding:3px 8px;border-radius:999px;margin-bottom:6px;">${fcMsg('✕ ผิดกติกา (หัก -15 แต้ม)', '✕ Rule Violation (-15 pts)')}${distText}</span>`;
    }
    return '';
  }

  const _prevRenderIgCatalogBody19 = window.renderIgCatalogBody;
  window.renderIgCatalogBody = function() {
    if (typeof _prevRenderIgCatalogBody19 === 'function') {
      _prevRenderIgCatalogBody19.apply(this, arguments);
    }

    const modal = document.getElementById('igCatalogModal');
    const u = window.activeIgUserData;
    if (!modal || !u || !Array.isArray(u.proofLogs)) return;

    const tiles = Array.from(modal.querySelectorAll('div[onclick*="openSingleProofDetail"]'));
    tiles.forEach((tile) => {
      const m = (tile.getAttribute('onclick') || '').match(/openSingleProofDetail\((\d+)\)/);
      if (!m) return;
      const lg = u.proofLogs[Number(m[1])];
      if (!lg) return;

      const existingCorner = tile.querySelector('.addon-ig-fc-corner');
      if (existingCorner) existingCorner.remove();

      const imgEl = tile.querySelector('img');
      if (lg.factCheckStatus === 'verified_clean') {
        if (imgEl) imgEl.style.filter = 'none';
        const tag = document.createElement('div');
        tag.className = 'addon-ig-fc-corner';
        tag.style.cssText = 'position:absolute;top:5px;left:5px;background:rgba(16,185,129,0.92);color:#022c22;font-size:9px;font-weight:800;padding:2px 5px;border-radius:4px;z-index:2;';
        tag.textContent = fcMsg('✓ ยืนยันพิกัดแล้ว', '✓ GPS OK');
        tile.appendChild(tag);
      } else if (lg.factCheckStatus === 'fraud_confirmed' || lg.penalized) {
        if (imgEl) imgEl.style.filter = 'grayscale(80%) brightness(0.6)';
        const distVal = lg?.pendingPenalty?.distanceToCampus ?? lg?.distanceToCampus;
        const tag = document.createElement('div');
        tag.className = 'addon-ig-fc-corner';
        tag.style.cssText = 'position:absolute;top:5px;left:5px;background:rgba(239,68,68,0.92);color:#fff;font-size:9px;font-weight:800;padding:2px 5px;border-radius:4px;z-index:2;';
        tag.textContent = typeof distVal === 'number'
          ? `✕ -15 (${distVal.toLocaleString()}m)`
          : fcMsg('✕ ผิดกติกา -15', '✕ -15 pts');
        tile.appendChild(tag);
      }
    });
  };

  const _prevOpenSingleProofDetail19 = window.openSingleProofDetail;
  window.openSingleProofDetail = function(idx) {
    if (typeof _prevOpenSingleProofDetail19 === 'function') {
      _prevOpenSingleProofDetail19.apply(this, arguments);
    }

    const detailModal = document.getElementById('singleProofViewer');
    const u = window.activeIgUserData;
    const lg = u?.proofLogs?.[idx];
    if (!detailModal || !u || !lg) return;

    const cardBox = detailModal.firstElementChild;
    const bodySection = cardBox?.children?.[2];
    if (!bodySection) return;

    // ล้างป้ายเสริมเก่าก่อนวาดใหม่
    bodySection.querySelectorAll('.addon-fc-detail-box').forEach((el) => el.remove());

    const statusBox = document.createElement('div');
    statusBox.className = 'addon-fc-detail-box';
    statusBox.style.cssText = 'margin-bottom:10px;';

    const distVal = lg?.pendingPenalty?.distanceToCampus ?? lg?.distanceToCampus;
    const gpsSummaryLine = typeof distVal === 'number'
      ? `<div style="font-size:11px;color:#cbd5e1;margin-top:3px;">${fcMsg('ระยะห่างจากจุดเรียนจริง:', 'Distance from Campus:')} <strong style="color:#38bdf8;">${distVal.toLocaleString()} ${fcMsg('เมตร', 'm')}</strong></div>`
      : (!lg.captureCoords
          ? `<div style="font-size:11px;color:#fca5a5;margin-top:3px;">${fcMsg('ไม่มีข้อมูลพิกัด GPS ยืนยัน', 'No Verified GPS Coordinates')}</div>`
          : '');

    statusBox.innerHTML = `${getFactCheckBadgeHtml(lg)}${gpsSummaryLine}`;
    bodySection.insertBefore(statusBox, bodySection.firstChild);

    // ถ้าเป็น verified_clean ให้ซ่อนปุ่มรายงานซ้ำและแสดงข้อความพ้นข้อกล่าวหา
    if (lg.factCheckStatus === 'verified_clean') {
      const repBtn = document.getElementById('reportCheatPhotoBtn');
      if (repBtn) repBtn.style.display = 'none';

      const clearedNote = document.createElement('div');
      clearedNote.className = 'addon-fc-detail-box';
      clearedNote.style.cssText = 'background:rgba(16,185,129,0.14);border:1px solid #10b981;color:#6ee7b7;font-size:11px;padding:8px 10px;border-radius:8px;margin-top:6px;font-weight:700;';
      clearedNote.textContent = fcMsg(
        '✓ ยืนยันพิกัดแล้ว (พ้นข้อกล่าวหา) — ระบบยกฟ้องอัตโนมัติและไม่หักแต้ม',
        '✓ GPS Verified (Cleared) — Auto-dismissed with no point deduction'
      );
      bodySection.appendChild(clearedNote);
    }
  };

  /* --- 5. รองรับ 2 ภาษา (TH / EN) ร่วมกับระบบสลับภาษาในส่วนที่ 16 --- */
  function translateFactCheckDom() {
    if (!document.body) return;
    const enMode = isEnLang();

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p || ['SCRIPT', 'STYLE', 'INPUT', 'TEXTAREA'].includes(p.tagName)) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const textNodes = [];
    let cur;
    while ((cur = walker.nextNode())) textNodes.push(cur);

    textNodes.forEach((node) => {
      if (node._fcOrigText === undefined) node._fcOrigText = node.nodeValue;
      if (!enMode) {
        if (node.nodeValue !== node._fcOrigText) node.nodeValue = node._fcOrigText;
      } else {
        let converted = node._fcOrigText;
        for (const [thStr, enStr] of FACT_CHECK_PHRASES) {
          if (converted.includes(thStr)) {
            converted = converted.split(thStr).join(enStr);
          }
        }
        converted = converted.replace(/ระยะห่างจากจุดเรียนจริง:\s*([\d,]+)\s*ม\./g, 'Distance from Campus: $1 m');
        if (node.nodeValue !== converted) node.nodeValue = converted;
      }
    });
  }

  let _fcTimer = null;
  const fcObserver = new MutationObserver(() => {
    clearTimeout(_fcTimer);
    _fcTimer = setTimeout(translateFactCheckDom, 50);
  });

  if (document.body) {
    fcObserver.observe(document.body, { childList: true, subtree: true });
    translateFactCheckDom();
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      fcObserver.observe(document.body, { childList: true, subtree: true });
      translateFactCheckDom();
    });
  }

  if (typeof currentUser !== 'undefined' && currentUser) {
    processPendingFraudPenaltiesOnOwner();
  }
})();
/* === 20. ZERO/NEGATIVE POINTS PENALTY BADGE & LOCKED THEME === */
(function initZeroNegativePointsPenaltyAndLockedTheme() {
  const DANGER_STYLE_ID = 'lifeflowDangerCrimsonThemeStyle';
  const PENALTY_PHRASES = [
    ['F อยู่ใกล้ ⬇', 'F is near ⬇'],
    ['ไม่สามารถเปลี่ยนรูปหรือคำเตือนใจได้ จนกว่าแต้มจะกลับมามากกว่า 0', 'Cannot change avatar or bio motto until points are greater than 0.'],
    ['🔒 ล็อกธีมสีวิกฤต: ต้องสะสมแต้มให้มากกว่า 0 จึงจะเปลี่ยนสีพื้นหลังได้', '🔒 Critical Theme Locked: Earn more than 0 points to change background theme.']
  ];

  function isDangerPoints(pts) {
    return (Number(pts) || 0) <= 0;
  }

  function isEnActive() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function pText(thStr, enStr) {
    return isEnActive() ? enStr : thStr;
  }

  function getFBadgeHtml() {
    const label = pText('F อยู่ใกล้ ⬇', 'F is near ⬇');
    return `<span class="addon-f-near-badge" style="position:absolute;top:-11px;left:50%;transform:translateX(-50%);z-index:8;background:#dc2626;color:#ffffff;border:1.5px solid #fca5a5;border-radius:999px;padding:1px 7px;font-size:9px;font-weight:900;line-height:1.25;white-space:nowrap;box-shadow:0 3px 10px rgba(220,38,38,0.75);pointer-events:none;">${label}</span>`;
  }

  function attachBadgeToAvatarContainer(container, pts) {
    if (!container) return;
    container.querySelectorAll('.addon-f-near-badge').forEach((el) => el.remove());

    if (!isDangerPoints(pts)) return;

    const computedPos = window.getComputedStyle(container).position;
    if (!computedPos || computedPos === 'static') {
      container.style.position = 'relative';
    }
    container.style.overflow = 'visible';

    const wrap = document.createElement('div');
    wrap.innerHTML = getFBadgeHtml();
    const badge = wrap.firstElementChild;
    if (badge) container.appendChild(badge);
  }

  function decorateAvatarNode(el, pts) {
    if (!el || !el.parentElement) return;
    const parent = el.parentElement;

    if (parent.classList && parent.classList.contains('addon-f-avatar-shell')) {
      attachBadgeToAvatarContainer(parent, pts);
      return;
    }

    if (!isDangerPoints(pts)) return;

    const shell = document.createElement('div');
    shell.className = 'addon-f-avatar-shell';
    const rectW = el.offsetWidth || parseInt(el.style.width, 10) || 42;
    const rectH = el.offsetHeight || parseInt(el.style.height, 10) || 42;
    shell.style.cssText = `position:relative;display:inline-flex;align-items:center;justify-content:center;width:${rectW}px;height:${rectH}px;flex-shrink:0;overflow:visible;`;

    parent.insertBefore(shell, el);
    shell.appendChild(el);
    attachBadgeToAvatarContainer(shell, pts);
  }

  /* --- 2. บังคับเปลี่ยนธีมสีแดงเข้มวิกฤตเมื่อ points <= 0 และล็อกตัวเลือกในหน้า Settings --- */
  function syncDangerThemeAndSettingsLock() {
    const hasUser = typeof currentUser !== 'undefined' && currentUser;
    const danger = hasUser ? isDangerPoints(currentUser.points) : false;

    let styleEl = document.getElementById(DANGER_STYLE_ID);
    if (danger) {
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = DANGER_STYLE_ID;
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = `
        :root,
        [data-theme],
        [data-theme="red"],
        [data-theme="blue"],
        [data-theme="emerald"] {
          --bg: #1a0407 !important;
          --card: #2b060c !important;
          --card-2: #3b0912 !important;
          --border: #7f1d1d !important;
          --accent: #ef4444 !important;
          --accent-hover: #dc2626 !important;
          --accent-soft: rgba(239, 68, 68, 0.24) !important;
        }
        body {
          background: radial-gradient(circle at top, #38070f 0%, #1a0407 65%, #110204 100%) !important;
        }
      `;
    } else if (styleEl) {
      styleEl.remove();
      if (hasUser && typeof window.applyThemeAndSettings === 'function') {
        try { window.applyThemeAndSettings(); } catch (e) {}
      } else if (hasUser && currentUser.settings?.theme) {
        document.documentElement.setAttribute('data-theme', currentUser.settings.theme);
      }
    }

    lockSettingsThemeControls(danger);
  }

  function lockSettingsThemeControls(danger) {
    const secSettings = document.getElementById('sec-settings');
    const setThemeSelect = document.getElementById('set_theme');

    const candidates = [];
    if (setThemeSelect) candidates.push(setThemeSelect);

    if (secSettings) {
      secSettings.querySelectorAll('select').forEach((sel) => {
        const idOrName = `${sel.id || ''} ${sel.name || ''}`.toLowerCase();
        const labelTxt = (sel.parentElement?.textContent || '').toLowerCase();
        if (idOrName.includes('theme') || labelTxt.includes('ธีม') || labelTxt.includes('theme')) {
          if (!candidates.includes(sel)) candidates.push(sel);
        }
      });

      secSettings.querySelectorAll('button').forEach((btn) => {
        const txt = (btn.textContent || '').toLowerCase();
        const dataAttr = `${btn.getAttribute('data-theme') || ''} ${btn.title || ''}`.toLowerCase();
        if (
          dataAttr.includes('theme') ||
          txt.includes('ธีม') ||
          txt.includes('dark red') ||
          txt.includes('deep blue') ||
          txt.includes('emerald')
        ) {
          if (!candidates.includes(btn)) candidates.push(btn);
        }
      });
    }

    candidates.forEach((ctrl) => {
      ctrl.disabled = !!danger;
      ctrl.style.opacity = danger ? '0.55' : '';
      ctrl.style.cursor = danger ? 'not-allowed' : '';
      ctrl.style.pointerEvents = danger ? 'none' : '';

      const parent = ctrl.parentElement;
      if (!parent) return;
      let warnNote = parent.querySelector('.addon-danger-theme-lock-msg');

      if (danger) {
        if (!warnNote) {
          warnNote = document.createElement('div');
          warnNote.className = 'addon-danger-theme-lock-msg';
          warnNote.style.cssText = 'margin-top:6px;font-size:11px;font-weight:700;color:#fca5a5;background:rgba(220,38,38,0.18);border:1px solid #ef4444;padding:6px 8px;border-radius:8px;';
          parent.appendChild(warnNote);
        }
        warnNote.textContent = pText(
          '🔒 ล็อกธีมสีวิกฤต: ต้องสะสมแต้มให้มากกว่า 0 จึงจะเปลี่ยนสีพื้นหลังได้',
          '🔒 Critical Theme Locked: Earn more than 0 points to change background theme.'
        );
      } else if (warnNote) {
        warnNote.remove();
      }
    });
  }

  /* --- 1. ป้ายประจาน "F อยู่ใกล้ ⬇" & ล็อกแก้ไขไบโอ / รูปโปรไฟล์เมื่อ points <= 0 --- */
  function applyDangerBioLock(danger) {
    const modal = document.getElementById('bioProfileModal');
    if (!modal) return;

    const quoteInp = document.getElementById('bioQuoteInput');
    const avatarInp = document.getElementById('avatarUploadInput');
    const avatarLabel = modal.querySelector('label[for="avatarUploadInput"]');
    const saveBtn = Array.from(modal.querySelectorAll('button')).find((b) =>
      (b.textContent || '').includes('บันทึกข้อมูลไบโอ') || (b.textContent || '').includes('Save Bio Profile')
    );

    if (quoteInp) {
      quoteInp.readOnly = !!danger;
      quoteInp.disabled = !!danger;
      quoteInp.style.opacity = danger ? '0.6' : '';
      quoteInp.style.cursor = danger ? 'not-allowed' : '';
    }

    if (avatarInp) {
      avatarInp.disabled = !!danger;
    }

    if (avatarLabel) {
      avatarLabel.style.pointerEvents = danger ? 'none' : '';
      avatarLabel.style.opacity = danger ? '0.45' : '';
      avatarLabel.style.cursor = danger ? 'not-allowed' : 'pointer';
      avatarLabel.onclick = danger
        ? (e) => {
            e.preventDefault();
            alert(pText(
              'ไม่สามารถเปลี่ยนรูปหรือคำเตือนใจได้ จนกว่าแต้มจะกลับมามากกว่า 0',
              'Cannot change avatar or bio motto until points are greater than 0.'
            ));
          }
        : null;
    }

    let lockBanner = modal.querySelector('.addon-bio-penalty-lock-msg');
    if (danger) {
      if (!lockBanner) {
        lockBanner = document.createElement('div');
        lockBanner.className = 'addon-bio-penalty-lock-msg';
        lockBanner.style.cssText = 'background:rgba(220,38,38,0.22);border:1px solid #ef4444;color:#fca5a5;font-size:12px;font-weight:700;padding:9px 11px;border-radius:10px;margin-bottom:10px;line-height:1.4;';
        const formBox = quoteInp?.closest('div[style*="flex-direction:column"]') || quoteInp?.parentElement;
        if (formBox) {
          formBox.insertBefore(lockBanner, formBox.firstChild);
        } else {
          modal.firstElementChild?.appendChild(lockBanner);
        }
      }
      lockBanner.textContent = pText(
        'ไม่สามารถเปลี่ยนรูปหรือคำเตือนใจได้ จนกว่าแต้มจะกลับมามากกว่า 0',
        'Cannot change avatar or bio motto until points are greater than 0.'
      );
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.style.opacity = '0.5';
        saveBtn.style.cursor = 'not-allowed';
      }
    } else {
      if (lockBanner) lockBanner.remove();
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.style.opacity = '';
        saveBtn.style.cursor = 'pointer';
      }
    }
  }

  function decorateAllProfileViews() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    const myPts = Number(currentUser.points) || 0;
    const myDanger = isDangerPoints(myPts);

    // 1) Dashboard bioMiniHeader
    const bioMini = document.getElementById('bioMiniHeader');
    if (bioMini) {
      const miniAvatar = bioMini.querySelector('img') || bioMini.querySelector('div[style*="border-radius:50%"]');
      decorateAvatarNode(miniAvatar, myPts);
    }

    // 2) openBioModal
    const bioModal = document.getElementById('bioProfileModal');
    if (bioModal) {
      const preview = document.getElementById('bioAvatarPreview');
      decorateAvatarNode(preview, myPts);
      applyDangerBioLock(myDanger);
    }

    // 3) renderIgCatalogBody
    const igModal = document.getElementById('igCatalogModal');
    const igUser = window.activeIgUserData || currentUser;
    if (igModal && igUser) {
      const igPts = igUser.id === currentUser.id ? myPts : (Number(igUser.points) || 0);
      const headerSection = igModal.querySelector('div[style*="max-width:480px"]');
      const flexRow = headerSection?.querySelector('div[style*="display:flex;align-items:center;gap:18px"]');
      const igAvatar = flexRow?.firstElementChild;
      if (igAvatar && igAvatar !== flexRow.children[1]) {
        decorateAvatarNode(igAvatar, igPts);
      }
    }

    // 4) renderFriendsModalContent (Leaderboard)
    const lbContainer = document.getElementById('cloudLeaderboardContainer');
    if (lbContainer) {
      const cards = Array.from(lbContainer.children);
      cards.forEach((card) => {
        const txt = card.textContent || '';
        const ptsMatch = txt.match(/(-?\d+)\s*pts/i);
        const rowPts = txt.includes('คุณ')
          ? myPts
          : (ptsMatch ? Number(ptsMatch[1]) : 0);
        const av = card.querySelector('img') || card.querySelector('div[style*="border-radius:50%"]');
        decorateAvatarNode(av, rowPts);
      });
    }

    // 5) renderGameFriendManagerModal (Friends & Search)
    const friendTabBody = document.getElementById('gameFriendTabBody');
    if (friendTabBody) {
      const rows = Array.from(friendTabBody.children);
      rows.forEach((row) => {
        const txt = row.textContent || '';
        const ptsMatch = txt.match(/(-?\d+)\s*pts/i);
        if (!ptsMatch) return;
        const rowPts = Number(ptsMatch[1]);
        const av = row.querySelector('img') || row.querySelector('div[style*="border-radius:50%"]');
        decorateAvatarNode(av, rowPts);
      });
    }
  }

  /* --- 3. บันทึก isDangerZone ลง saveCurrentUser() & ดึง points ล่าสุดของเพื่อนบน Cloud --- */
  const _prevSaveCurrentUser20 = window.saveCurrentUser;
  window.saveCurrentUser = function() {
    if (typeof currentUser !== 'undefined' && currentUser) {
      currentUser.isDangerZone = isDangerPoints(currentUser.points);
    }
    syncDangerThemeAndSettingsLock();
    const res = typeof _prevSaveCurrentUser20 === 'function'
      ? _prevSaveCurrentUser20.apply(this, arguments)
      : undefined;
    setTimeout(decorateAllProfileViews, 20);
    return res;
  };

  const _prevOpenBioModal20 = window.openBioModal;
  window.openBioModal = function() {
    if (typeof _prevOpenBioModal20 === 'function') {
      _prevOpenBioModal20.apply(this, arguments);
    }
    const danger = typeof currentUser !== 'undefined' && currentUser ? isDangerPoints(currentUser.points) : false;
    if (danger) {
      setTimeout(() => {
        alert(pText(
          'ไม่สามารถเปลี่ยนรูปหรือคำเตือนใจได้ จนกว่าแต้มจะกลับมามากกว่า 0',
          'Cannot change avatar or bio motto until points are greater than 0.'
        ));
      }, 60);
    }
    syncDangerThemeAndSettingsLock();
    decorateAllProfileViews();
  };

  const _prevSaveBioProfile20 = window.saveBioProfile;
  window.saveBioProfile = function() {
    if (typeof currentUser !== 'undefined' && currentUser && isDangerPoints(currentUser.points)) {
      return alert(pText(
        'ไม่สามารถเปลี่ยนรูปหรือคำเตือนใจได้ จนกว่าแต้มจะกลับมามากกว่า 0',
        'Cannot change avatar or bio motto until points are greater than 0.'
      ));
    }
    if (typeof _prevSaveBioProfile20 === 'function') {
      return _prevSaveBioProfile20.apply(this, arguments);
    }
  };

  const _prevRenderFriendsModalContent20 = window.renderFriendsModalContent;
  window.renderFriendsModalContent = async function() {
    if (typeof _prevRenderFriendsModalContent20 === 'function') {
      await _prevRenderFriendsModalContent20.apply(this, arguments);
    }
    decorateAllProfileViews();
  };

  const _prevRenderGameFriendManagerModal20 = window.renderGameFriendManagerModal;
  window.renderGameFriendManagerModal = async function() {
    if (typeof _prevRenderGameFriendManagerModal20 === 'function') {
      await _prevRenderGameFriendManagerModal20.apply(this, arguments);
    }
    decorateAllProfileViews();
  };

  const _prevRenderIgCatalogBody20 = window.renderIgCatalogBody;
  window.renderIgCatalogBody = function() {
    if (typeof _prevRenderIgCatalogBody20 === 'function') {
      _prevRenderIgCatalogBody20.apply(this, arguments);
    }
    decorateAllProfileViews();
  };

  const _prevRenderAll20 = window.renderAll;
  window.renderAll = function() {
    if (typeof _prevRenderAll20 === 'function') {
      _prevRenderAll20.apply(this, arguments);
    }
    syncDangerThemeAndSettingsLock();
    decorateAllProfileViews();
  };

  /* --- 4. รองรับ 2 ภาษา (TH / EN) ร่วมกับระบบสลับภาษาในส่วนที่ 16 --- */
  function translatePenaltyTextNodes() {
    if (!document.body) return;
    const enMode = isEnActive();

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p || ['SCRIPT', 'STYLE', 'INPUT', 'TEXTAREA'].includes(p.tagName)) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const textNodes = [];
    let cur;
    while ((cur = walker.nextNode())) textNodes.push(cur);

    textNodes.forEach((node) => {
      if (node._p20Orig === undefined) node._p20Orig = node.nodeValue;
      if (!enMode) {
        if (node.nodeValue !== node._p20Orig) node.nodeValue = node._p20Orig;
      } else {
        let out = node._p20Orig;
        for (const [thStr, enStr] of PENALTY_PHRASES) {
          if (out.includes(thStr)) {
            out = out.split(thStr).join(enStr);
          }
        }
        if (node.nodeValue !== out) node.nodeValue = out;
      }
    });
  }

  let _p20Timer = null;
  const p20Observer = new MutationObserver(() => {
    clearTimeout(_p20Timer);
    _p20Timer = setTimeout(() => {
      syncDangerThemeAndSettingsLock();
      decorateAllProfileViews();
      translatePenaltyTextNodes();
    }, 50);
  });

  if (document.body) {
    p20Observer.observe(document.body, { childList: true, subtree: true });
    syncDangerThemeAndSettingsLock();
    decorateAllProfileViews();
    translatePenaltyTextNodes();
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      p20Observer.observe(document.body, { childList: true, subtree: true });
      syncDangerThemeAndSettingsLock();
      decorateAllProfileViews();
      translatePenaltyTextNodes();
    });
  }
})();
/* === 21. PREVENT CLASS TIME OVERLAP, REVOKE POINTS ON DELETE & ANTI-DUPLICATE CHECK-IN === */
(function initAntiCheatClassOverlapRevokeAndDedup() {
  const DAYS_TH_21 = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  const DAYS_EN_21 = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const DAY_MAP_21 = {
    'อาทิตย์': 0, 'อา.': 0, 'sunday': 0, 'sun': 0,
    'จันทร์': 1, 'จ.': 1, 'monday': 1, 'mon': 1,
    'อังคาร': 2, 'อ.': 2, 'tuesday': 2, 'tue': 2,
    'พุธ': 3, 'พ.': 3, 'wednesday': 3, 'wed': 3,
    'พฤหัสบดี': 4, 'พฤหัสฯ': 4, 'พฤหัส': 4, 'พฤ.': 4, 'thursday': 4, 'thu': 4,
    'ศุกร์': 5, 'ศ.': 5, 'friday': 5, 'fri': 5,
    'เสาร์': 6, 'ส.': 6, 'saturday': 6, 'sat': 6
  };

  let _isAttendingClassLock = false;
  let _isRevokingOnDelete = false;
  let _lastKnownItemsSnapshot = [];

  function isEnMode21() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function msg21(thStr, enStr) {
    return isEnMode21() ? enStr : thStr;
  }

  function safeMins21(t) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(t);
    const p = String(t || '0:0').split(':').map(Number);
    return (p[0] || 0) * 60 + (p[1] || 0);
  }

  function safeToday21() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function normalizeKeyPart(val) {
    return String(val ?? '').trim().toLowerCase().replace(/\s+/g, '');
  }

  function buildDailyClaimKey(today, item) {
    const code = normalizeKeyPart(item?.code);
    const name = normalizeKeyPart(item?.name);
    const start = normalizeKeyPart(item?.start);
    const end = normalizeKeyPart(item?.end);
    return `${today}_${code}_${name}_${start}-${end}`;
  }

  function buildProofTitleForClass(item) {
    return `${item?.code ? `[${item.code}] ` : ''}${item?.name || ''}`.trim();
  }

  function isTodayThaiShort(dateStr) {
    const d = typeof window.parseLocalDateSafe === 'function' ? window.parseLocalDateSafe(dateStr) : new Date();
    return d.toLocaleDateString('th-TH', { day: '2-digit', month: 'short' });
  }

  /* --- 1. Overlap Guard: ตรวจสอบเวลาซ้อนทับของรายวิชา --- */
  function findClassTimeOverlap(dayVal, startStr, endStr, excludeId = null) {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) {
      return null;
    }
    const targetDay = Number(dayVal);
    const newStartMins = safeMins21(startStr);
    const newEndMins = safeMins21(endStr);
    if (Number.isNaN(targetDay) || newEndMins <= newStartMins) return null;

    return currentUser.items.find((item) => {
      if (!item || item.type !== 'class') return false;
      if (excludeId && String(item.id) === String(excludeId)) return false;
      if (Number(item.day) !== targetDay) return false;

      const itemStartMins = safeMins21(item.start);
      const itemEndMins = safeMins21(item.end);
      return newStartMins < itemEndMins && newEndMins > itemStartMins;
    }) || null;
  }

  function formatOverlapAlert(conflictItem) {
    const dIdx = Number(conflictItem.day);
    const dayName = isEnMode21() ? (DAYS_EN_21[dIdx] || '') : (DAYS_TH_21[dIdx] || '');
    const title = `${conflictItem.code ? `[${conflictItem.code}] ` : ''}${conflictItem.name}`;
    return msg21(
      `ไม่สามารถบันทึกได้! เวลาเรียนซ้อนทับกับวิชา "${title}" (วัน${dayName} เวลา ${conflictItem.start} - ${conflictItem.end})`,
      `Cannot save! Class time overlaps with "${title}" (${dayName} ${conflictItem.start} - ${conflictItem.end})`
    );
  }

  function parseClassFormFields(form) {
    const textInputs = Array.from(form.querySelectorAll('input[type="text"], input:not([type])'))
      .filter((inp) => inp.id !== 'addonClassRoomInput' && inp.id !== 'addonClassSecInput');
    const timeInputs = Array.from(form.querySelectorAll('input[type="time"]'));
    const selectEl = form.querySelector('select');

    const code = (document.getElementById('c_code')?.value ?? textInputs[0]?.value ?? '').trim();
    const name = (document.getElementById('c_name')?.value ?? textInputs[1]?.value ?? textInputs[0]?.value ?? '').trim();
    const start = (document.getElementById('c_start')?.value ?? timeInputs[0]?.value ?? '').trim();
    const end = (document.getElementById('c_end')?.value ?? timeInputs[1]?.value ?? '').trim();

    let dayVal = 1;
    const targetSel = document.getElementById('c_day') || selectEl;
    if (targetSel) {
      const rawVal = targetSel.value;
      const rawTxt = (targetSel.options?.[targetSel.selectedIndex]?.text || '').trim().toLowerCase();
      if (!Number.isNaN(parseInt(rawVal, 10))) dayVal = parseInt(rawVal, 10);
      else if (DAY_MAP_21[rawTxt] !== undefined) dayVal = DAY_MAP_21[rawTxt];
    }

    return { code, name, day: dayVal, start, end };
  }

  // ดักจับทั้งตอนกด submit ฟอร์มหลัก และฟอร์ม fallback ในส่วนที่ 11/12
  document.addEventListener('submit', function(e) {
    const form = e.target;
    if (!form || form.tagName !== 'FORM') return;
    if (typeof currentUser === 'undefined' || !currentUser) return;

    const formTxt = form.textContent || '';
    const isClassForm =
      form.closest('#sec-class') ||
      formTxt.includes('บันทึกตารางเรียน') ||
      formTxt.includes('Save Class');
    if (!isClassForm) return;

    const draft = parseClassFormFields(form);
    if (!draft.name || !draft.start || !draft.end) return;

    const conflict = findClassTimeOverlap(draft.day, draft.start, draft.end, null);
    const beforeIds = new Set((currentUser.items || []).map((it) => String(it.id)));

    if (conflict) {
      e.preventDefault();
      e.stopImmediatePropagation();
      alert(formatOverlapAlert(conflict));

      // กวาดลบเผื่อ handler ของส่วนที่ 11/12 ทำงานไปก่อนหน้า
      [0, 60, 160].forEach((delay) => {
        setTimeout(() => {
          if (!Array.isArray(currentUser?.items)) return;
          const hadExtra = currentUser.items.some((it) => it.type === 'class' && !beforeIds.has(String(it.id)));
          if (hadExtra) {
            currentUser.items = currentUser.items.filter((it) => !(it.type === 'class' && !beforeIds.has(String(it.id))));
            if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
            if (typeof window.renderAll === 'function') window.renderAll();
          }
        }, delay);
      });
      return;
    }

    // กรณีบันทึกผ่าน แต่ตรวจซ้ำหลัง iOS fallback เผื่อมีรายการเวลาชนถูก push เข้ามาทีหลัง
    [90, 180].forEach((delay) => {
      setTimeout(() => {
        if (!Array.isArray(currentUser?.items)) return;
        const newlyPushed = currentUser.items.filter((it) => it.type === 'class' && !beforeIds.has(String(it.id)));
        if (!newlyPushed.length) return;

        let removedAny = false;
        newlyPushed.forEach((addedItem) => {
          const dupConflict = findClassTimeOverlap(addedItem.day, addedItem.start, addedItem.end, addedItem.id);
          if (dupConflict) {
            currentUser.items = currentUser.items.filter((it) => String(it.id) !== String(addedItem.id));
            removedAny = true;
          }
        });

        if (removedAny) {
          if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
          if (typeof window.renderAll === 'function') window.renderAll();
        }
      }, delay);
    });
  }, true);

  // ดักจับตอนบันทึกการแก้ไขรายวิชา (saveEditedClass ในส่วนที่ 12)
  const _prevSaveEditedClass21 = window.saveEditedClass;
  window.saveEditedClass = function(id) {
    if (typeof currentUser !== 'undefined' && currentUser && Array.isArray(currentUser.items)) {
      const cls = currentUser.items.find((i) => String(i.id) === String(id) && i.type === 'class');
      if (cls) {
        const day = parseInt(document.getElementById('editClsDay')?.value ?? cls.day ?? 1, 10);
        const start = (document.getElementById('editClsStart')?.value || '').trim();
        const end = (document.getElementById('editClsEnd')?.value || '').trim();

        if (start && end && safeMins21(end) > safeMins21(start)) {
          const conflict = findClassTimeOverlap(day, start, end, cls.id);
          if (conflict) {
            alert(formatOverlapAlert(conflict));
            return;
          }
        }
      }
    }

    if (typeof _prevSaveEditedClass21 === 'function') {
      return _prevSaveEditedClass21.apply(this, arguments);
    }
  };

  /* --- 2. ริบแต้มคืนอัตโนมัติเมื่อลบรายวิชาที่เช็กชื่อไปแล้ว (Revoke Points on Class Delete) --- */
  function revokePointsAndProofForDeletedClass(deletedClassItem) {
    if (!deletedClassItem || deletedClassItem.type !== 'class') return false;
    if (typeof currentUser === 'undefined' || !currentUser) return false;

    const today = safeToday21();
    const todayShort = isTodayThaiShort(today);
    const expectedTitle = buildProofTitleForClass(deletedClassItem);
    const expectedTimeRange = `${deletedClassItem.start}-${deletedClassItem.end}`;

    const checkedTodayFlag = deletedClassItem.lastCheckedDate === today;

    let matchingProofIndices = [];
    if (Array.isArray(currentUser.proofLogs)) {
      currentUser.proofLogs.forEach((lg, idx) => {
        if (!lg) return;
        const isClassLog =
          String(lg.type || '').includes('เข้าเรียน') ||
          String(lg.type || '').toLowerCase().includes('class');
        if (!isClassLog) return;

        const sameTitle = String(lg.title || '').trim() === expectedTitle;
        const sameTime = !expectedTimeRange || String(lg.note || '').includes(expectedTimeRange);
        const isTodayLog = !lg.timeStr || String(lg.timeStr).includes(todayShort);

        if (sameTitle && sameTime && isTodayLog) {
          matchingProofIndices.push(idx);
        }
      });
    }

    if (!checkedTodayFlag && matchingProofIndices.length === 0) {
      return false;
    }

    // คำนวณแต้มที่เคยได้รับจากวิชานี้ในวันนี้ (อย่างน้อย 5 แต้ม)
    const earnedPts = matchingProofIndices.length > 0
      ? matchingProofIndices.reduce((sum, idx) => sum + (Number(currentUser.proofLogs[idx]?.pts) || 5), 0)
      : 5;
    const revokeAmount = Math.max(5, earnedPts);

    currentUser.points = (Number(currentUser.points) || 0) - revokeAmount;

    if (matchingProofIndices.length > 0 && Array.isArray(currentUser.proofLogs)) {
      const idxSet = new Set(matchingProofIndices);
      currentUser.proofLogs = currentUser.proofLogs.filter((_, idx) => !idxSet.has(idx));
    }

    // หมายเหตุ: คงค่าใน currentUser.dailyClaimedClasses ไว้เสมอ เพื่อกันลบแล้วสร้างใหม่มาเช็กชื่อซ้ำในวันเดียวกัน
    alert(msg21(
      `ลบวิชา "${deletedClassItem.name}" ที่เช็กชื่อไปแล้วในวันนี้: ระบบริบคืน -${revokeAmount} แต้ม และลบหลักฐานของวิชานี้ออกแล้ว`,
      `Deleted already checked-in class "${deletedClassItem.name}": Revoked -${revokeAmount} pts and removed today's proof.`
    ));
    return true;
  }

  function syncItemsSnapshotAndDetectRemovedClasses() {
    if (_isRevokingOnDelete) return;
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) {
      _lastKnownItemsSnapshot = [];
      return;
    }

    const currentIds = new Set(currentUser.items.map((it) => String(it.id)));
    const removedClasses = _lastKnownItemsSnapshot.filter(
      (prevIt) => prevIt && prevIt.type === 'class' && !currentIds.has(String(prevIt.id))
    );

    _lastKnownItemsSnapshot = currentUser.items.map((it) => ({ ...it }));

    if (removedClasses.length > 0) {
      _isRevokingOnDelete = true;
      try {
        let anyRevoked = false;
        removedClasses.forEach((cls) => {
          if (revokePointsAndProofForDeletedClass(cls)) {
            anyRevoked = true;
          }
        });
        if (anyRevoked) {
          if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
          if (typeof window.renderAll === 'function') window.renderAll();
        }
      } finally {
        _isRevokingOnDelete = false;
      }
    }
  }

  // ห่อหุ้มฟังก์ชันลบของระบบหลัก (deleteItem / removeItem)
  ['deleteItem', 'removeItem'].forEach((fnName) => {
    if (typeof window[fnName] === 'function' && !window[fnName]._antiCheatDeleteWrapped) {
      const origDeleteFn = window[fnName];
      const wrappedDelete = function(id) {
        const targetItem = (typeof currentUser !== 'undefined' && currentUser?.items)
          ? currentUser.items.find((it) => String(it.id) === String(id))
          : null;

        const res = origDeleteFn.apply(this, arguments);

        // ตรวจสอบว่าถูกลบออกจาก currentUser.items จริงแล้ว
        const stillExists = (typeof currentUser !== 'undefined' && currentUser?.items)
          ? currentUser.items.some((it) => String(it.id) === String(id))
          : false;

        if (targetItem && targetItem.type === 'class' && !stillExists && !_isRevokingOnDelete) {
          _isRevokingOnDelete = true;
          try {
            const revoked = revokePointsAndProofForDeletedClass(targetItem);
            _lastKnownItemsSnapshot = (currentUser?.items || []).map((it) => ({ ...it }));
            if (revoked) {
              if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
              if (typeof window.renderAll === 'function') window.renderAll();
            }
          } finally {
            _isRevokingOnDelete = false;
          }
        }
        return res;
      };
      wrappedDelete._antiCheatDeleteWrapped = true;
      window[fnName] = wrappedDelete;
    }
  });

  // ดักคลิกปุ่มลบในหน้าตารางเรียนเผื่อมีการลบผ่าน DOM หรือ handler อื่น
  document.addEventListener('click', function(e) {
    const btn = e.target?.closest('button');
    if (!btn) return;
    const txt = (btn.textContent || '').trim().toLowerCase();
    const onClickAttr = (btn.getAttribute('onclick') || '').toLowerCase();
    if (txt === 'ลบ' || txt === 'delete' || onClickAttr.includes('deleteitem') || onClickAttr.includes('removeitem')) {
      setTimeout(syncItemsSnapshotAndDetectRemovedClasses, 40);
    }
  }, true);

  /* --- 3. ล็อกกันกดถ่ายรูปเช็กชื่อเบิ้ลบน iOS Safari & กันลบแล้วสร้างใหม่ในวันเดียวกัน --- */
  const _prevAttendClass21 = window.attendClass;
  window.attendClass = async function(id, attended) {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) {
      return;
    }

    const it = currentUser.items.find((i) => String(i.id) === String(id));
    if (!it) return;

    const today = safeToday21();
    if (!Array.isArray(currentUser.dailyClaimedClasses)) {
      currentUser.dailyClaimedClasses = [];
    }
    // ล้างรายการของวันเก่าออกให้เหลือเฉพาะวันนี้เพื่อประหยัดพื้นที่ Cloud
    currentUser.dailyClaimedClasses = currentUser.dailyClaimedClasses.filter((k) =>
      String(k).startsWith(`${today}_`)
    );

    if (attended) {
      // 3.1 ล็อกกันกดรัวบน iOS Safari (Cooldown / In-Flight Lock)
      if (_isAttendingClassLock) {
        return;
      }

      // 3.2 ตรวจสอบประวัติการเช็กชื่อรายวันแยกจาก items (กันลบวิชาแล้วสร้างใหม่ชื่อ/เวลาเดิมในวันเดียวกัน)
      const claimKey = buildDailyClaimKey(today, it);
      if (it.lastCheckedDate === today || currentUser.dailyClaimedClasses.includes(claimKey)) {
        alert(msg21(
          `วิชานี้ (${it.name} เวลา ${it.start}-${it.end}) ได้เช็กชื่อและรับแต้มของวันนี้ไปแล้ว ไม่สามารถเช็กชื่อซ้ำในวันเดียวกันได้`,
          `This class (${it.name} ${it.start}-${it.end}) has already been checked in today. Duplicate check-ins on the same day are blocked.`
        ));
        return;
      }

      _isAttendingClassLock = true;
      const allAttendBtns = Array.from(document.querySelectorAll(`button[onclick*="attendClass('${it.id}'"]`));
      allAttendBtns.forEach((b) => { b.disabled = true; });

      try {
        const res = typeof _prevAttendClass21 === 'function'
          ? await _prevAttendClass21.apply(this, arguments)
          : undefined;

        // หากเช็กชื่อสำเร็จ (it.lastCheckedDate === today) ให้บันทึก claimKey ลง currentUser.dailyClaimedClasses บน Cloud
        if (it.lastCheckedDate === today) {
          if (!currentUser.dailyClaimedClasses.includes(claimKey)) {
            currentUser.dailyClaimedClasses.push(claimKey);
          }
          if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
        }
        return res;
      } finally {
        _isAttendingClassLock = false;
        allAttendBtns.forEach((b) => { b.disabled = false; });
      }
    } else {
      if (typeof _prevAttendClass21 === 'function') {
        return _prevAttendClass21.apply(this, arguments);
      }
    }
  };

  /* --- ซิงก์ currentUser.dailyClaimedClasses กับ Cloud --- */
  const _prevSyncCloud21 = window.syncCloudSocialState;
  window.syncCloudSocialState = async function() {
    const res = typeof _prevSyncCloud21 === 'function'
      ? await _prevSyncCloud21.apply(this, arguments)
      : undefined;

    if (typeof currentUser !== 'undefined' && currentUser?.id && typeof FIREBASE_DB_URL !== 'undefined') {
      const keyFn = typeof safeCloudKey === 'function'
        ? safeCloudKey
        : (s) => encodeURIComponent(String(s).trim().toLowerCase()).replace(/\./g, '%2E');
      try {
        const r = await fetch(`${FIREBASE_DB_URL}/users/${keyFn(currentUser.id)}/dailyClaimedClasses.json`);
        const cloudClaimed = await r.json();
        if (Array.isArray(cloudClaimed)) {
          const today = safeToday21();
          const merged = new Set([
            ...(Array.isArray(currentUser.dailyClaimedClasses) ? currentUser.dailyClaimedClasses : []),
            ...cloudClaimed
          ]);
          currentUser.dailyClaimedClasses = Array.from(merged).filter((k) => String(k).startsWith(`${today}_`));
        }
      } catch (e) {}
    }
    return res;
  };

  /* --- Hook saveCurrentUser & renderAll เพื่ออัปเดต Snapshot และป้ายสถานะ --- */
  const _prevSaveCurrentUser21 = window.saveCurrentUser;
  window.saveCurrentUser = function() {
    if (typeof currentUser !== 'undefined' && currentUser) {
      if (!Array.isArray(currentUser.dailyClaimedClasses)) {
        currentUser.dailyClaimedClasses = [];
      }
      const today = safeToday21();
      currentUser.dailyClaimedClasses = currentUser.dailyClaimedClasses.filter((k) =>
        String(k).startsWith(`${today}_`)
      );
      syncItemsSnapshotAndDetectRemovedClasses();
    }
    if (typeof _prevSaveCurrentUser21 === 'function') {
      return _prevSaveCurrentUser21.apply(this, arguments);
    }
  };

  const _prevRenderAll21 = window.renderAll;
  window.renderAll = function() {
    if (typeof _prevRenderAll21 === 'function') {
      _prevRenderAll21.apply(this, arguments);
    }
    syncItemsSnapshotAndDetectRemovedClasses();
  };

  let _obs21Timer = null;
  const obs21 = new MutationObserver(() => {
    clearTimeout(_obs21Timer);
    _obs21Timer = setTimeout(syncItemsSnapshotAndDetectRemovedClasses, 60);
  });

  if (typeof currentUser !== 'undefined' && Array.isArray(currentUser?.items)) {
    _lastKnownItemsSnapshot = currentUser.items.map((it) => ({ ...it }));
  }

  if (document.body) {
    obs21.observe(document.body, { childList: true, subtree: true });
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      obs21.observe(document.body, { childList: true, subtree: true });
    });
  }
})();
/* === 22. DAILY QUEST SYSTEM & PUBLIC SHAME BANNER (IOS SAFARI & ANDROID) === */
(function initDailyQuestSystem() {
  const DQ_STYLE_ID = 'dqAddonStyles';
  const DQ_SHAME_QUOTES = {
    th: [
      'ไอ้ขี้แพ้! รับเควสระดับภัยพิบัติแล้วหนีหางจุกตูด ดีแต่ปากไร้ความรับผิดชอบ',
      'ประกาศคนขี้ขลาด: กล้ารับเควสภัยพิบัติแต่ทำไม่สำเร็จ โดนริบแต้มเหลือ 0 ประจานทั้งเซิร์ฟ!',
      'จอมอู้แห่งปี! ทิ้งเควสภัยพิบัติกลางทาง ไร้สัจจะ ไร้ความรับผิดชอบ!'
    ],
    en: [
      'TOTAL LOSER! Accepted a Catastrophe Quest and chickened out. All talk, zero accountability!',
      'PUBLIC SHAME: Failed a Catastrophe Quest! Points wiped to 0 and HP dropped to 1%.',
      'ULTIMATE SLACKER: Abandoned a Catastrophe Quest before midnight. Zero discipline!'
    ]
  };

  const DQ_QUEST_POOLS = {
    easy: [
      {
        id: 'dq_e1',
        thTitle: 'อ่านหนังสือทบทวนเบาๆ 30 นาที',
        enTitle: 'Light Study Review for 30 Minutes',
        thDesc: 'หยิบชีทเรียนหรือสรุปวิชามาอ่านทบทวนให้ครบ 30 นาที',
        enDesc: 'Review your lecture notes or study sheets for 30 minutes.'
      },
      {
        id: 'dq_e2',
        thTitle: 'จิบน้ำสะอาดให้ครบ 2 ลิตรวันนี้',
        enTitle: 'Drink 2 Liters of Water Today',
        thDesc: 'ดูแลร่างกาย เติมน้ำให้ครบ 2 ลิตร (ถ่ายรูปขวดน้ำยืนยัน)',
        enDesc: 'Stay hydrated and finish 2 liters of water (snap a photo of your bottle).'
      },
      {
        id: 'dq_e3',
        thTitle: 'จัดโต๊ะอ่านหนังสือให้เป็นระเบียบ',
        enTitle: 'Organize Your Study Desk',
        thDesc: 'เก็บกวาดโต๊ะเรียน/โต๊ะอ่านหนังสือให้พร้อมลุยงาน (ถ่ายรูปโต๊ะที่จัดเสร็จ)',
        enDesc: 'Clean and organize your study desk (snap a photo of the tidy desk).'
      }
    ],
    normal: [
      {
        id: 'dq_n1',
        thTitle: 'อ่านหนังสือต่อเนื่อง 1 ชั่วโมงเต็ม',
        enTitle: 'Continuous 1-Hour Study Session',
        thDesc: 'โฟกัสอ่านหนังสือหรือทำโจทย์แบบห้ามไถโซเชียลครบ 1 ชั่วโมง',
        enDesc: 'Focus on studying or solving problems without social media for 1 full hour.'
      },
      {
        id: 'dq_n2',
        thTitle: 'สรุปเนื้อหาวิชาที่เรียนวันนี้ 1 หน้ากระดาษ',
        enTitle: 'Summarize Today’s Lecture (1 Full Page)',
        thDesc: 'เขียนสรุปใจความสำคัญของวิชาที่เรียนลงสมุด/iPad ให้ครบ 1 หน้า',
        enDesc: 'Write a 1-page summary of today’s class notes on paper or tablet.'
      },
      {
        id: 'dq_n3',
        thTitle: 'ออกกำลังกายเรียกเหงื่อ 45 นาที',
        enTitle: '45-Minute Sweat Workout',
        thDesc: 'เวทเทรนนิ่งหรือคาร์ดิโอให้ครบ 45 นาทีเพื่อปลุกพลังวินัย',
        enDesc: 'Complete 45 minutes of strength training or cardio.'
      }
    ],
    hard: [
      {
        id: 'dq_h1',
        thTitle: 'อ่านหนังสือโหมดโฟกัสเข้มข้น 2 ชั่วโมงเต็ม',
        enTitle: 'Deep Focus Study Session (2 Full Hours)',
        thDesc: 'อ่านหนังสือหรือเตรียมสอบต่อเนื่อง 2 ชั่วโมงเต็มห้ามอู้เด็ดขาด',
        enDesc: 'Study or prepare for exams intensively for 2 full hours without slacking.'
      },
      {
        id: 'dq_h2',
        thTitle: 'เคลียร์งานค้าง / การบ้านให้เสร็จ 2 ชิ้น',
        enTitle: 'Clear 2 Pending Assignments / Tasks',
        thDesc: 'สะสางงานค้างหรือแบบฝึกหัดให้เสร็จสมบูรณ์อย่างน้อย 2 ชิ้นวันนี้',
        enDesc: 'Finish at least 2 pending assignments or problem sets today.'
      },
      {
        id: 'dq_h3',
        thTitle: 'ทำโจทย์เก่า / ข้อสอบย้อนหลัง 2 ชุดเต็ม',
        enTitle: 'Complete 2 Full Past Exam Sets',
        thDesc: 'ฝึกทำข้อสอบเก่าพร้อมตรวจเฉลยละเอียดให้ครบ 2 ชุด',
        enDesc: 'Solve and review 2 complete past exam sets.'
      }
    ],
    catastrophe: [
      {
        id: 'dq_c1',
        thTitle: 'นรกแห่งวินัย: อ่านหนังสือ/เคลียร์งานหนัก 3 ชั่วโมงรวด!',
        enTitle: 'DISCIPLINE HELL: 3-Hour Non-Stop Study / Heavy Work!',
        thDesc: 'อ่านหนังสือหรือเคลียร์งานหนักติดต่อกัน 3 ชั่วโมงเต็ม (รับแล้วห้ามยกเลิก เดิมพันด้วยแต้มทั้งหมด!)',
        enDesc: '3 straight hours of heavy study or work. All points & HP are on the line!'
      },
      {
        id: 'dq_c2',
        thTitle: 'ค่ายนรกเตรียมสอบ: สรุปเนื้อหาทั้งบท + ทำโจทย์ 3 ชั่วโมงเต็ม',
        enTitle: 'EXAM BOOTCAMP: Full Chapter Summary + 3-Hour Drill',
        thDesc: 'สรุปเนื้อหาเข้มข้นพร้อมตะลุยโจทย์ 3 ชั่วโมงเต็มก่อนเที่ยงคืน (พลาด = หมดตัว + แขวนป้ายประจาน!)',
        enDesc: 'Complete a full chapter summary plus 3 hours of drills before midnight (Fail = Wipeout + Public Shame!)'
      }
    ]
  };

  const DQ_TIERS = {
    easy: {
      key: 'easy',
      badgeTh: '🟢 ระดับง่าย (EASY)',
      badgeEn: '🟢 EASY TIER',
      color: '#10b981',
      border: '#059669',
      bgSoft: 'rgba(16, 185, 129, 0.14)',
      rewardPts: 15,
      rewardHp: 10,
      rewardSkip: 0,
      penPts: 10,
      penHp: 10,
      isCatastrophe: false
    },
    normal: {
      key: 'normal',
      badgeTh: '🟡 ระดับปานกลาง (NORMAL)',
      badgeEn: '🟡 NORMAL TIER',
      color: '#f59e0b',
      border: '#d97706',
      bgSoft: 'rgba(245, 158, 11, 0.14)',
      rewardPts: 30,
      rewardHp: 15,
      rewardSkip: 0,
      penPts: 25,
      penHp: 20,
      isCatastrophe: false
    },
    hard: {
      key: 'hard',
      badgeTh: '🔴 ระดับยาก (HARD)',
      badgeEn: '🔴 HARD TIER',
      color: '#ef4444',
      border: '#dc2626',
      bgSoft: 'rgba(239, 68, 68, 0.16)',
      rewardPts: 60,
      rewardHp: 25,
      rewardSkip: 0,
      penPts: 50,
      penHp: 40,
      isCatastrophe: false
    },
    catastrophe: {
      key: 'catastrophe',
      badgeTh: '💀 ระดับภัยพิบัติ (CATASTROPHE)',
      badgeEn: '💀 CATASTROPHE TIER',
      color: '#f43f5e',
      border: '#e11d48',
      bgSoft: 'rgba(225, 29, 72, 0.22)',
      rewardPts: 150,
      rewardHp: 100,
      rewardSkip: 1,
      penPts: 999999,
      penHp: 99,
      isCatastrophe: true
    }
  };

  let _dqAutoPopupShownDate = null;
  let _dqSubmittingProof = false;
  let _dqCloudUsersCache = null;
  let _dqCloudCacheTs = 0;

  function isDqEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function dqTxt(th, en) {
    return isDqEn() ? en : th;
  }

  function dqToday() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function dqEscape(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* --- 0. CSS เฉพาะตัวขึ้นต้นด้วย dq- / addonQuest --- */
  function injectDqStyles() {
    if (document.getElementById(DQ_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = DQ_STYLE_ID;
    style.textContent = `
      @keyframes dqPulseGlow {
        0%, 100% { box-shadow: 0 0 0 0 rgba(245, 158, 11, 0.45); }
        50% { box-shadow: 0 0 14px 2px rgba(245, 158, 11, 0.75); }
      }
      @keyframes dqShameFlame {
        0%, 100% { border-color: #ef4444; box-shadow: 0 0 10px rgba(239, 68, 68, 0.45); }
        50% { border-color: #fb7185; box-shadow: 0 0 18px rgba(225, 29, 72, 0.85); }
      }
      .dq-top-btn {
        position: relative;
        padding: 8px 10px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: linear-gradient(135deg, #1e1b4b 0%, #312e81 100%);
        border: 1px solid #f59e0b;
        color: #fde68a;
        border-radius: 8px;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      .dq-top-btn.dq-has-pending {
        animation: dqPulseGlow 2s infinite;
      }
      .dq-top-badge {
        position: absolute;
        top: -6px;
        right: -6px;
        min-width: 18px;
        height: 18px;
        padding: 0 4px;
        border-radius: 999px;
        background: linear-gradient(135deg, #f59e0b, #ef4444);
        color: #fff;
        font-size: 10px;
        font-weight: 900;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 2px solid #09090b;
        box-shadow: 0 2px 6px rgba(239, 68, 68, 0.7);
      }
      .dq-modal-backdrop {
        position: fixed;
        inset: 0;
        z-index: 10020;
        background: rgba(2, 6, 23, 0.88);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: max(14px, env(safe-area-inset-top)) 14px max(14px, env(safe-area-inset-bottom));
      }
      .dq-modal-card {
        width: 100%;
        max-width: 440px;
        max-height: 88dvh;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        background: #0f172a;
        border: 1.5px solid #334155;
        border-radius: 18px;
        padding: 18px;
        color: #f8fafc;
        box-shadow: 0 22px 50px rgba(0, 0, 0, 0.85);
      }
      .dq-shame-banner {
        background: linear-gradient(135deg, #450a0a 0%, #7f1d1d 50%, #450a0a 100%);
        border: 1.5px solid #ef4444;
        color: #fecaca;
        border-radius: 10px;
        padding: 8px 11px;
        font-size: 12px;
        font-weight: 800;
        line-height: 1.4;
        animation: dqShameFlame 2.2s infinite;
        word-break: break-word;
      }
      .dq-shame-banner-compact {
        background: linear-gradient(90deg, #450a0a, #881337);
        border: 1px solid #f43f5e;
        color: #ffe4e6;
        border-radius: 8px;
        padding: 5px 8px;
        font-size: 11px;
        font-weight: 800;
        margin-top: 6px;
        line-height: 1.35;
      }
    `;
    document.head.appendChild(style);
  }

  /* --- สุ่มเควสประจำวัน (4 ระดับความยาก) --- */
  function rollNewDailyQuestForDate(dateStr) {
    const roll = Math.random();
    let tierKey = 'easy';
    if (roll < 0.35) tierKey = 'easy';
    else if (roll < 0.70) tierKey = 'normal';
    else if (roll < 0.90) tierKey = 'hard';
    else tierKey = 'catastrophe';

    const pool = DQ_QUEST_POOLS[tierKey];
    const picked = pool[Math.floor(Math.random() * pool.length)];
    const tier = DQ_TIERS[tierKey];

    return {
      id: `${picked.id}_${Date.now()}`,
      date: dateStr,
      tier: tierKey,
      thTitle: picked.thTitle,
      enTitle: picked.enTitle,
      thDesc: picked.thDesc,
      enDesc: picked.enDesc,
      rewardPts: tier.rewardPts,
      rewardHp: tier.rewardHp,
      rewardSkip: tier.rewardSkip,
      penPts: tier.penPts,
      penHp: tier.penHp,
      status: 'pending', // 'pending' | 'accepted' | 'declined' | 'completed' | 'failed'
      completed: false,
      acceptedAt: null,
      completedAt: null
    };
  }

  /* --- 5. ตรวจสอบเควสล้มเหลวข้ามวัน & บทลงโทษระดับภัยพิบัติ --- */
  function evaluateOvernightDailyQuestPenalty() {
    if (typeof currentUser === 'undefined' || !currentUser) return false;
    const q = currentUser.dailyQuest;
    if (!q || !q.date) return false;

    const today = dqToday();
    if (q.date < today && q.status === 'accepted' && !q.completed) {
      q.status = 'failed';
      q.failedAt = new Date().toISOString();

      const tier = DQ_TIERS[q.tier] || DQ_TIERS.easy;

      if (q.tier === 'catastrophe') {
        currentUser.points = 0;
        currentUser.hp = 1;
        const quotePool = isDqEn() ? DQ_SHAME_QUOTES.en : DQ_SHAME_QUOTES.th;
        const shameText = quotePool[Math.floor(Math.random() * quotePool.length)];
        currentUser.shameBanner = shameText;

        if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
        if (typeof window.renderAll === 'function') window.renderAll();

        setTimeout(() => {
          alert(dqTxt(
            `💀 หายนะระดับภัยพิบัติ! คุณรับเควส "${q.thTitle}" แล้วทำไม่สำเร็จก่อนเที่ยงคืน!\n• แต้มสะสมถูกริบเหลือ 0 ทันที\n• HP เหลือ 1% ทันที\n• ติดป้ายประจานบนโปรไฟล์ให้เพื่อนทุกคนเห็น จนกว่าจะพิชิตเควสใหม่สำเร็จ!`,
            `💀 CATASTROPHE FAILURE! You failed "${q.enTitle}" before midnight!\n• Points wiped to 0\n• HP dropped to 1%\n• Public Shame Banner pinned to your profile until you clear a new quest!`
          ));
        }, 120);
      } else {
        const penPts = Number(q.penPts ?? tier.penPts) || 10;
        const penHp = Number(q.penHp ?? tier.penHp) || 10;
        currentUser.points = (Number(currentUser.points) || 0) - penPts;
        if (typeof window.changeHp === 'function') {
          window.changeHp(-penHp);
        } else {
          currentUser.hp = Math.max(0, Math.min(100, (Number(currentUser.hp) || 100) - penHp));
        }

        if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
        if (typeof window.renderAll === 'function') window.renderAll();

        setTimeout(() => {
          alert(dqTxt(
            `⚠️ เควสประจำวันล้มเหลว! คุณรับเควส "${q.thTitle}" แต่ไม่ส่งหลักฐานก่อนเที่ยงคืน\nโดนลงโทษหัก -${penPts} แต้ม และ -${penHp}% HP!`,
            `⚠️ DAILY QUEST FAILED! You accepted "${q.enTitle}" but didn't finish before midnight.\nPenalty: -${penPts} pts & -${penHp}% HP!`
          ));
        }, 120);
      }
      return true;
    }
    return false;
  }

  function ensureTodayDailyQuest() {
    if (typeof currentUser === 'undefined' || !currentUser) return null;
    evaluateOvernightDailyQuestPenalty();

    const today = dqToday();
    if (!currentUser.dailyQuest || currentUser.dailyQuest.date !== today) {
      currentUser.dailyQuest = rollNewDailyQuestForDate(today);
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
    }
    return currentUser.dailyQuest;
  }

  /* --- 1. ปุ่มไอคอนเควสประจำวัน (Top-Right Quest Icon) ข้าง #topRightFriendsBtn --- */
  window.injectTopRightQuestButton = function() {
    injectDqStyles();
    if (typeof window.injectTopRightFriendButton === 'function') {
      window.injectTopRightFriendButton();
    }

    const friendBtn = document.getElementById('topRightFriendsBtn');
    const userMenu = document.getElementById('userMenu');
    const wrapper = friendBtn?.parentElement || userMenu?.parentElement?.parentElement;
    if (!wrapper) return;

    let questBtn = document.getElementById('topRightQuestBtn');
    if (!questBtn) {
      questBtn = document.createElement('button');
      questBtn.id = 'topRightQuestBtn';
      questBtn.type = 'button';
      questBtn.className = 'btn dq-top-btn';
      questBtn.title = dqTxt('เควสประจำวัน (Daily Quest)', 'Daily Quest');
      questBtn.innerHTML = `
        <svg viewBox="0 0 24 24" style="width:18px;height:18px;">
          <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/>
          <polyline points="14 2 14 8 20 8"/>
          <path d="M9 15l2 2 4-4"/>
        </svg>
        <span id="topRightQuestBadge" class="dq-top-badge hidden">!</span>
      `;
      questBtn.onclick = () => window.openDailyQuestModal(true);

      if (friendBtn && friendBtn.parentElement === wrapper) {
        wrapper.insertBefore(questBtn, friendBtn);
      } else {
        wrapper.insertBefore(questBtn, wrapper.firstChild);
      }
    }

    updateTopRightQuestBadge();
  };

  window.updateTopRightQuestBadge = function() {
    const btn = document.getElementById('topRightQuestBtn');
    const badge = document.getElementById('topRightQuestBadge');
    if (!btn || !badge || typeof currentUser === 'undefined' || !currentUser) return;

    const q = currentUser.dailyQuest;
    const today = dqToday();
    const isToday = q && q.date === today;

    if (!isToday || q.status === 'pending') {
      badge.textContent = '!';
      badge.classList.remove('hidden');
      btn.classList.add('dq-has-pending');
    } else if (q.status === 'accepted' && !q.completed) {
      badge.textContent = '1';
      badge.classList.remove('hidden');
      btn.classList.add('dq-has-pending');
    } else {
      badge.classList.add('hidden');
      btn.classList.remove('dq-has-pending');
    }
  };

  /* --- 2, 3, 4. หน้าต่างเควสประจำวัน: สุ่ม / รับ-ปฏิเสธ / ส่งหลักฐานถ่ายรูปสด --- */
  window.openDailyQuestModal = function(isManualOpen = false) {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    injectDqStyles();
    const q = ensureTodayDailyQuest();
    if (!q) return;

    const today = dqToday();
    if (!isManualOpen) {
      if (q.status !== 'pending') return;
      if (_dqAutoPopupShownDate === today) return;
      _dqAutoPopupShownDate = today;
    }

    let modal = document.getElementById('addonQuestModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'addonQuestModal';
      modal.className = 'dq-modal-backdrop';
      document.body.appendChild(modal);
    }
    modal.style.display = 'flex';
    renderDailyQuestModalBody();
  };

  window.closeDailyQuestModal = function() {
    const modal = document.getElementById('addonQuestModal');
    if (modal) modal.style.display = 'none';
    updateTopRightQuestBadge();
  };

  window.renderDailyQuestModalBody = function() {
    const modal = document.getElementById('addonQuestModal');
    if (!modal || typeof currentUser === 'undefined' || !currentUser) return;

    const q = ensureTodayDailyQuest();
    const tier = DQ_TIERS[q.tier] || DQ_TIERS.easy;
    const en = isDqEn();
    const title = en ? q.enTitle : q.thTitle;
    const desc = en ? q.enDesc : q.thDesc;
    const tierBadge = en ? tier.badgeEn : tier.badgeTh;

    const rewardSummary = tier.isCatastrophe
      ? dqTxt('+150 แต้ม, ฟื้นฟู HP เต็ม 100% + บัตร Skip Pass 1 ใบ', '+150 pts, Full 100% HP + 1 Skip Pass')
      : dqTxt(`+${q.rewardPts} แต้ม, +${q.rewardHp}% HP`, `+${q.rewardPts} pts, +${q.rewardHp}% HP`);

    const penaltySummary = tier.isCatastrophe
      ? dqTxt(
          'แต้มสะสมถูกริบเหลือ 0 ทันที, HP เหลือ 1% ทันที และติดป้ายประจาน (Shame Tag) แขวนด่าบนโปรไฟล์!',
          'Points wiped to 0, HP dropped to 1%, and Public Shame Banner pinned to your profile!'
        )
      : dqTxt(`-${q.penPts} แต้ม, -${q.penHp}% HP`, `-${q.penPts} pts, -${q.penHp}% HP`);

    const shameNoticeHtml = currentUser.shameBanner
      ? `<div class="dq-shame-banner" style="margin-bottom:12px;">
          <div style="font-size:10px;text-transform:uppercase;letter-spacing:1px;color:#fda4af;margin-bottom:2px;">
            ${dqTxt('🔥 คุณกำลังติดสถานะประจาน (SHAME TAG)', '🔥 ACTIVE PUBLIC SHAME STATUS')}
          </div>
          <div>"${dqEscape(currentUser.shameBanner)}"</div>
          <div style="font-size:11px;color:#fecdd3;font-weight:500;margin-top:4px;">
            ${dqTxt('* พิชิตเควสวันนี้ให้สำเร็จเพื่อปลดล็อกป้ายประจานนี้ออก!', '* Complete today’s quest to remove this shame banner!')}
          </div>
        </div>`
      : '';

    let statusSectionHtml = '';

    if (q.status === 'pending') {
      statusSectionHtml = `
        <div style="background:rgba(245,158,11,0.12);border:1px solid #f59e0b;border-radius:10px;padding:10px;font-size:12px;color:#fde68a;margin-bottom:14px;line-height:1.45;">
          <strong>${dqTxt('⚠️ กติกาคำท้า:', '⚠️ QUEST RULE:')}</strong>
          ${dqTxt(
            'กด "ปฏิเสธ" ตอนนี้จะไม่เสียแต้มใดๆ แต่หากกด "รับคำท้า" แล้วทำไม่สำเร็จก่อนเที่ยงคืน (23:59 น.) จะโดนบทลงโทษทันที!',
            'Declining now costs 0 pts. If you ACCEPT and fail before midnight (23:59), penalties trigger immediately!'
          )}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1.35fr;gap:8px;">
          <button type="button" onclick="declineTodayDailyQuest()" class="btn" style="background:#1e293b;border-color:#475569;color:#cbd5e1;padding:11px;font-weight:700;">
            ${dqTxt('ปฏิเสธ / ไม่รับเควสนี้', 'Decline Quest')}
          </button>
          <button type="button" onclick="acceptTodayDailyQuest()" class="btn btn-primary" style="background:${tier.border};border-color:${tier.color};color:#fff;padding:11px;font-weight:800;">
            ${dqTxt('⚔️ รับคำท้า / ยอมรับเควส', '⚔️ Accept Challenge')}
          </button>
        </div>
      `;
    } else if (q.status === 'accepted' && !q.completed) {
      statusSectionHtml = `
        <div style="background:rgba(56,189,248,0.12);border:1px solid #38bdf8;border-radius:10px;padding:10px;font-size:12px;color:#bae6fd;margin-bottom:12px;line-height:1.45;">
          <strong>${dqTxt('⏳ กำลังทำภารกิจ (เส้นตาย 23:59 น.)', '⏳ QUEST IN PROGRESS (Deadline 23:59)')}</strong><br/>
          ${dqTxt(
            'เมื่อทำเสร็จแล้ว ให้พิมพ์สรุปสิ่งที่ทำอย่างน้อย 15 ตัวอักษร แล้วกดถ่ายรูปสดยืนยันหลักฐาน',
            'Once finished, write a summary (min 15 chars) and snap a live photo proof.'
          )}
        </div>
        <div style="margin-bottom:12px;">
          <label for="dqProofSummaryInput" style="display:block;font-size:12px;color:#94a3b8;margin-bottom:5px;">
            ${dqTxt('สรุปสิ่งที่ทำสำเร็จ (อย่างน้อย 15 ตัวอักษร) *', 'Summary of what you completed (min 15 chars) *')}
          </label>
          <textarea id="dqProofSummaryInput" rows="3" placeholder="${dqTxt('เช่น อ่านหนังสือบทที่ 5 จบครบตามเวลาและสรุปโน้ตเรียบร้อยแล้ว...', 'e.g. Completed Chapter 5 review and wrote full study notes...')}" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:10px;border-radius:10px;font-size:16px;resize:none;"></textarea>
        </div>
        <button id="dqSubmitProofBtn" type="button" onclick="completeTodayDailyQuest()" class="btn btn-ok" style="width:100%;padding:12px;font-size:14px;font-weight:800;background:#10b981;color:#020617;border:none;">
          ${dqTxt('📸 ส่งหลักฐานสำเร็จเควส (ถ่ายรูปสด)', '📸 Submit Proof & Complete Quest')}
        </button>
      `;
    } else if (q.status === 'completed' || q.completed) {
      statusSectionHtml = `
        <div style="background:rgba(16,185,129,0.16);border:1.5px solid #10b981;border-radius:12px;padding:14px;text-align:center;color:#6ee7b7;">
          <div style="font-size:16px;font-weight:900;margin-bottom:4px;">
            ${dqTxt('🏆 พิชิตเควสประจำวันนี้สำเร็จแล้ว!', '🏆 DAILY QUEST COMPLETED!')}
          </div>
          <div style="font-size:12px;color:#d1fae5;">
            ${dqTxt('รับรางวัลเรียบร้อยแล้ว กลับมาสุ่มเควสใหม่ได้พรุ่งนี้!', 'Rewards claimed! Come back tomorrow for a new quest.')}
          </div>
        </div>
      `;
    } else if (q.status === 'declined') {
      statusSectionHtml = `
        <div style="background:#1e293b;border:1px solid #334155;border-radius:12px;padding:14px;text-align:center;color:#94a3b8;">
          <div style="font-size:14px;font-weight:800;color:#e2e8f0;margin-bottom:4px;">
            ${dqTxt('ปฏิเสธเควสของวันนี้แล้ว', 'Today’s Quest Declined')}
          </div>
          <div style="font-size:12px;">
            ${dqTxt('ไม่เสียแต้มและไม่เสีย HP กลับมาสุ่มเควสใหม่ได้ในวันพรุ่งนี้', 'No points or HP lost. Come back tomorrow for a new roll!')}
          </div>
        </div>
      `;
    } else if (q.status === 'failed') {
      statusSectionHtml = `
        <div style="background:rgba(239,68,68,0.18);border:1.5px solid #ef4444;border-radius:12px;padding:14px;text-align:center;color:#fca5a5;">
          <div style="font-size:15px;font-weight:900;margin-bottom:4px;">
            ${dqTxt('💀 เควสล้มเหลวและโดนลงโทษแล้ว', '💀 QUEST FAILED & PENALIZED')}
          </div>
          <div style="font-size:12px;">
            ${dqTxt('รับผิดชอบผลของการกระทำ และเตรียมแก้มือในวันพรุ่งนี้!', 'Own your mistake and redeem yourself tomorrow!')}
          </div>
        </div>
      `;
    }

    modal.innerHTML = `
      <div class="dq-modal-card" style="border-color:${tier.border};">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <div>
            <div style="font-size:11px;font-weight:800;letter-spacing:1px;color:#f59e0b;">
              ${dqTxt('DAILY QUEST BOARD • เควสประจำวัน', 'DAILY QUEST BOARD')}
            </div>
            <div style="font-size:11px;color:#94a3b8;">${dqEscape(q.date)}</div>
          </div>
          <button type="button" onclick="closeDailyQuestModal()" class="btn btn-danger btn-sm">
            ${dqTxt('ปิด', 'Close')}
          </button>
        </div>

        ${shameNoticeHtml}

        <div style="background:${tier.bgSoft};border:1.5px solid ${tier.border};border-radius:14px;padding:14px;margin-bottom:14px;">
          <div style="display:inline-block;background:#020617;border:1px solid ${tier.color};color:${tier.color};font-size:11px;font-weight:900;padding:3px 10px;border-radius:999px;margin-bottom:8px;">
            ${tierBadge}
          </div>
          <div style="font-size:16px;font-weight:800;color:#fff;line-height:1.35;margin-bottom:6px;">
            ${dqEscape(title)}
          </div>
          <div style="font-size:12.5px;color:#cbd5e1;line-height:1.45;margin-bottom:12px;">
            ${dqEscape(desc)}
          </div>

          <div style="display:grid;grid-template-columns:1fr;gap:6px;font-size:12px;">
            <div style="background:rgba(2,6,23,0.75);border:1px solid rgba(16,185,129,0.45);border-radius:8px;padding:8px 10px;color:#6ee7b7;">
              <strong>${dqTxt('🎁 รางวัลเมื่อสำเร็จ:', '🎁 Reward:')}</strong> ${rewardSummary}
            </div>
            <div style="background:rgba(2,6,23,0.75);border:1px solid rgba(239,68,68,0.55);border-radius:8px;padding:8px 10px;color:#fca5a5;">
              <strong>${dqTxt('☠️ บทลงโทษหากรับแล้วไม่ทำ:', '☠️ Failure Penalty:')}</strong> ${penaltySummary}
            </div>
          </div>
        </div>

        ${statusSectionHtml}
      </div>
    `;
  };

  /* --- 3. ปุ่มปฏิเสธ & ปุ่มรับคำท้า --- */
  window.declineTodayDailyQuest = function() {
    if (typeof currentUser === 'undefined' || !currentUser || !currentUser.dailyQuest) return;
    currentUser.dailyQuest.status = 'declined';
    currentUser.dailyQuest.declinedAt = new Date().toISOString();
    if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
    updateTopRightQuestBadge();
    closeDailyQuestModal();
    if (typeof window.showIosInAppBanner === 'function') {
      window.showIosInAppBanner(
        dqTxt('ปฏิเสธเควสประจำวันแล้ว', 'Daily Quest Declined'),
        dqTxt('ไม่เสียแต้มและไม่เสีย HP กลับมาลุ้นใหม่พรุ่งนี้!', '0 pts and 0 HP lost. Come back tomorrow!')
      );
    }
  };

  window.acceptTodayDailyQuest = function() {
    if (typeof currentUser === 'undefined' || !currentUser || !currentUser.dailyQuest) return;
    const q = currentUser.dailyQuest;
    if (q.tier === 'catastrophe') {
      const ok = confirm(dqTxt(
        '💀 คำเตือนระดับภัยพิบัติ!\nหากรับเควสนี้แล้วทำไม่สำเร็จก่อนเที่ยงคืน (23:59 น.) แต้มทั้งหมดจะเหลือ 0, HP เหลือ 1% และโดนแขวนป้ายประจานบนโปรไฟล์ให้เพื่อนทุกคนเห็น!\n\nยืนยันจะรับคำท้าหรือไม่?',
        '💀 CATASTROPHE WARNING!\nIf you fail before midnight (23:59), your points drop to 0, HP drops to 1%, and a Public Shame Banner is pinned to your profile!\n\nAccept this challenge?'
      ));
      if (!ok) return;
    }

    q.status = 'accepted';
    q.acceptedAt = new Date().toISOString();
    if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
    updateTopRightQuestBadge();
    renderDailyQuestModalBody();
  };

  /* --- 4. ส่งหลักฐานเพื่อสำเร็จเควส (บังคับพิมพ์ >= 15 ตัวอักษร + ถ่ายรูปสด) --- */
  window.completeTodayDailyQuest = async function() {
    if (_dqSubmittingProof) return;
    if (typeof currentUser === 'undefined' || !currentUser || !currentUser.dailyQuest) return;

    const q = currentUser.dailyQuest;
    if (q.status !== 'accepted' || q.completed) return;

    const summaryEl = document.getElementById('dqProofSummaryInput');
    const summaryText = (summaryEl?.value || '').trim();
    if (summaryText.length < 15) {
      alert(dqTxt(
        'กรุณาพิมพ์สรุปสิ่งที่ทำอย่างน้อย 15 ตัวอักษรเพื่อยืนยันหลักฐานครับ!',
        'Please write a completion summary of at least 15 characters!'
      ));
      summaryEl?.focus();
      return;
    }

    if (/^(.)\1{6,}$/.test(summaryText.replace(/\s/g, ''))) {
      alert(dqTxt(
        'ระบบตรวจพบการพิมพ์ข้อความซ้ำมั่วๆ กรุณาพิมพ์สรุปผลลัพธ์จริงครับ!',
        'Spam/repeated characters detected. Please write a genuine summary!'
      ));
      return;
    }

    const btn = document.getElementById('dqSubmitProofBtn');
    _dqSubmittingProof = true;
    if (btn) btn.disabled = true;

    try {
      const stampLabel = isDqEn() ? `Quest: ${q.enTitle}` : `เควส: ${q.thTitle}`;
      let photoUrl = '';
      if (typeof window.captureLivePhotoWithStamp === 'function') {
        photoUrl = await window.captureLivePhotoWithStamp(stampLabel);
      } else {
        throw new Error(dqTxt('ไม่พบระบบถ่ายรูปสด', 'Live camera module unavailable'));
      }

      const tier = DQ_TIERS[q.tier] || DQ_TIERS.easy;
      q.completed = true;
      q.status = 'completed';
      q.completedAt = new Date().toISOString();
      q.proofNote = summaryText;

      // มอบรางวัลตามระดับความยาก
      currentUser.points = (Number(currentUser.points) || 0) + (Number(q.rewardPts) || tier.rewardPts);
      if (tier.isCatastrophe) {
        currentUser.hp = 100;
        if (!currentUser.inv) currentUser.inv = { skip: 0, freeze: 0 };
        currentUser.inv.skip = (Number(currentUser.inv.skip) || 0) + 1;
      } else if (typeof window.changeHp === 'function') {
        window.changeHp(Number(q.rewardHp) || tier.rewardHp);
      } else {
        currentUser.hp = Math.min(100, (Number(currentUser.hp) || 0) + (Number(q.rewardHp) || tier.rewardHp));
      }

      // ปลดล็อกป้ายประจาน (ถ้ามี)
      const clearedShame = !!currentUser.shameBanner;
      if (clearedShame) {
        currentUser.shameBanner = '';
      }

      // บันทึกรูปลง proofLogs (IG Grid)
      if (!Array.isArray(currentUser.proofLogs)) currentUser.proofLogs = [];
      currentUser.proofLogs.unshift({
        id: 'pf_dq_' + Date.now(),
        type: dqTxt('เควสประจำวัน', 'Daily Quest'),
        title: isDqEn() ? q.enTitle : q.thTitle,
        note: summaryText,
        photo: photoUrl,
        gpsStatus: dqTxt('ยืนยันภาพถ่ายสด (Daily Quest)', 'Live Photo Verified (Daily Quest)'),
        pts: Number(q.rewardPts) || tier.rewardPts,
        reports: [],
        penalized: false,
        timeStr: new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
      });
      if (currentUser.proofLogs.length > 9) {
        currentUser.proofLogs = currentUser.proofLogs.slice(0, 9);
      }

      if (typeof window.fireConfetti === 'function') window.fireConfetti();
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();

      updateTopRightQuestBadge();
      renderDailyQuestModalBody();

      const bonusMsg = tier.isCatastrophe
        ? dqTxt(' + ฟื้นฟู HP 100% + บัตร Skip Pass 1 ใบ!', ' + Full 100% HP + 1 Skip Pass!')
        : dqTxt(` +${q.rewardHp}% HP!`, ` +${q.rewardHp}% HP!`);
      const shameClearedMsg = clearedShame
        ? dqTxt('\n🔓 ปลดล็อกป้ายประจานออกจากโปรไฟล์เรียบร้อยแล้ว!', '\n🔓 Public Shame Banner removed from your profile!')
        : '';

      alert(dqTxt(
        `🎉 สำเร็จเควสประจำวัน! รับ +${q.rewardPts} แต้ม${bonusMsg}${shameClearedMsg}`,
        `🎉 Daily Quest Completed! Earned +${q.rewardPts} pts${bonusMsg}${shameClearedMsg}`
      ));
    } catch (err) {
      alert(dqTxt(
        `ยกเลิกการส่งหลักฐาน: ${err} (ต้องถ่ายรูปสดยืนยันเท่านั้นจึงจะสำเร็จเควส)`,
        `Submission cancelled: ${err} (Live photo proof is required to complete the quest)`
      ));
    } finally {
      _dqSubmittingProof = false;
      if (btn) btn.disabled = false;
    }
  };

  /* --- 5. แสดงป้ายประจานสีแดงเพลิงทั้ง 4 จุดสำคัญ + ดึงข้อมูลเพื่อนจาก Firebase --- */
  function buildShameBannerHtml(shameText, compact = false) {
    if (!shameText || !String(shameText).trim()) return '';
    const titleLabel = dqTxt('💀 ป้ายประจานความล้มเหลว:', '💀 PUBLIC SHAME TAG:');
    if (compact) {
      return `<div class="dq-shame-banner-compact">🔥 ${titleLabel} "${dqEscape(shameText)}"</div>`;
    }
    return `
      <div class="dq-shame-banner addonQuestShameBox" style="width:100%;margin-bottom:10px;">
        <div style="font-size:10px;letter-spacing:0.8px;color:#fda4af;margin-bottom:2px;">🔥 ${titleLabel}</div>
        <div>"${dqEscape(shameText)}"</div>
      </div>
    `;
  }

  function injectShameIntoDashboard() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    const headerBox = document.getElementById('bioMiniHeader');
    if (!headerBox || !headerBox.parentNode) return;

    const existing = document.getElementById('addonQuestDashShame');
    const shame = String(currentUser.shameBanner || '').trim();

    if (!shame) {
      if (existing) existing.remove();
      return;
    }

    let box = existing;
    if (!box) {
      box = document.createElement('div');
      box.id = 'addonQuestDashShame';
      box.style.cssText = 'width:100%;grid-column:1/-1;box-sizing:border-box;';
    }
    box.innerHTML = buildShameBannerHtml(shame, false);

    if (box.parentNode !== headerBox.parentNode || box.nextSibling !== headerBox) {
      headerBox.parentNode.insertBefore(box, headerBox);
    }
  }

  function injectShameIntoBioModal() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    const modal = document.getElementById('bioProfileModal');
    if (!modal || modal.style.display === 'none') return;

    const card = modal.firstElementChild;
    if (!card) return;
    card.querySelectorAll('.addonQuestBioShame').forEach((el) => el.remove());

    const shame = String(currentUser.shameBanner || '').trim();
    if (!shame) return;

    const wrap = document.createElement('div');
    wrap.className = 'addonQuestBioShame';
    wrap.style.marginTop = '10px';
    wrap.innerHTML = buildShameBannerHtml(shame, false);

    const headerCenter = card.querySelector('div[style*="text-align:center"]');
    if (headerCenter && headerCenter.nextSibling) {
      card.insertBefore(wrap, headerCenter.nextSibling);
    } else {
      card.insertBefore(wrap, card.firstChild);
    }
  }

  function injectShameIntoIgCatalog() {
    const modal = document.getElementById('igCatalogModal');
    const u = window.activeIgUserData || (typeof currentUser !== 'undefined' ? currentUser : null);
    if (!modal || modal.style.display === 'none' || !u) return;

    modal.querySelectorAll('.addonQuestIgShame').forEach((el) => el.remove());
    const shame = String(u.shameBanner || '').trim();
    if (!shame) return;

    const profileBlock = modal.querySelector('div[style*="max-width:480px"]');
    if (!profileBlock) return;

    const wrap = document.createElement('div');
    wrap.className = 'addonQuestIgShame';
    wrap.innerHTML = buildShameBannerHtml(shame, false);
    profileBlock.insertBefore(wrap, profileBlock.firstChild);
  }

  async function fetchCloudUsersMapCached() {
    const now = Date.now();
    if (_dqCloudUsersCache && now - _dqCloudCacheTs < 12000) {
      return _dqCloudUsersCache;
    }
    if (typeof FIREBASE_DB_URL === 'undefined') return {};
    try {
      const res = await fetch(`${FIREBASE_DB_URL}/users.json`);
      const data = await res.json();
      if (data && typeof data === 'object') {
        _dqCloudUsersCache = data;
        _dqCloudCacheTs = now;
        return data;
      }
    } catch (e) {}
    return _dqCloudUsersCache || {};
  }

  async function injectShameIntoLeaderboard() {
    const container = document.getElementById('cloudLeaderboardContainer');
    if (!container || typeof currentUser === 'undefined' || !currentUser) return;

    const cloudUsers = await fetchCloudUsersMapCached();
    const allUsersList = Object.values(cloudUsers || {});
    const cards = Array.from(container.children);

    cards.forEach((card) => {
      card.querySelectorAll('.addonQuestLbShame').forEach((el) => el.remove());
      const txt = card.textContent || '';
      let matchedShame = '';

      if (txt.includes('คุณ') || txt.includes('(You)')) {
        matchedShame = String(currentUser.shameBanner || '').trim();
      } else {
        const idMatch = txt.match(/ID:\s*([^\s•]+)/);
        const targetId = idMatch ? idMatch[1].trim() : '';
        if (targetId) {
          const foundUser = allUsersList.find((u) => String(u?.id || '').trim() === targetId);
          matchedShame = String(foundUser?.shameBanner || '').trim();
        }
      }

      if (matchedShame) {
        const wrap = document.createElement('div');
        wrap.className = 'addonQuestLbShame';
        wrap.innerHTML = buildShameBannerHtml(matchedShame, true);
        card.appendChild(wrap);
      }
    });
  }

  /* --- Extend / Wrap ฟังก์ชันเดิมโดยไม่แก้ไขโค้ดเก่า --- */
  const _prevBootApp22 = window.bootApp;
  window.bootApp = function(user) {
    const res = typeof _prevBootApp22 === 'function' ? _prevBootApp22.apply(this, arguments) : undefined;
    setTimeout(() => {
      ensureTodayDailyQuest();
      window.injectTopRightQuestButton();
      injectShameIntoDashboard();
      window.openDailyQuestModal(false);
    }, 280);
    return res;
  };

  const _prevRenderDashboard22 = window.renderDashboard;
  window.renderDashboard = function() {
    const res = typeof _prevRenderDashboard22 === 'function' ? _prevRenderDashboard22.apply(this, arguments) : undefined;
    injectShameIntoDashboard();
    updateTopRightQuestBadge();
    return res;
  };

  const _prevOpenBioModal22 = window.openBioModal;
  window.openBioModal = function() {
    const res = typeof _prevOpenBioModal22 === 'function' ? _prevOpenBioModal22.apply(this, arguments) : undefined;
    injectShameIntoBioModal();
    return res;
  };

  const _prevRenderIgCatalogBody22 = window.renderIgCatalogBody;
  window.renderIgCatalogBody = function() {
    const res = typeof _prevRenderIgCatalogBody22 === 'function' ? _prevRenderIgCatalogBody22.apply(this, arguments) : undefined;
    injectShameIntoIgCatalog();
    return res;
  };

  const _prevRenderFriendsModalContent22 = window.renderFriendsModalContent;
  window.renderFriendsModalContent = async function() {
    const res = typeof _prevRenderFriendsModalContent22 === 'function'
      ? await _prevRenderFriendsModalContent22.apply(this, arguments)
      : undefined;
    await injectShameIntoLeaderboard();
    return res;
  };

  const _prevSyncCloudSocialState22 = window.syncCloudSocialState;
  window.syncCloudSocialState = async function() {
    evaluateOvernightDailyQuestPenalty();
    const res = typeof _prevSyncCloudSocialState22 === 'function'
      ? await _prevSyncCloudSocialState22.apply(this, arguments)
      : undefined;
    _dqCloudCacheTs = 0;
    updateTopRightQuestBadge();
    return res;
  };

  const _prevSaveCurrentUser22 = window.saveCurrentUser;
  window.saveCurrentUser = function() {
    if (typeof currentUser !== 'undefined' && currentUser) {
      if (currentUser.dailyQuest === undefined) currentUser.dailyQuest = null;
      if (currentUser.shameBanner === undefined) currentUser.shameBanner = '';
    }
    return typeof _prevSaveCurrentUser22 === 'function'
      ? _prevSaveCurrentUser22.apply(this, arguments)
      : undefined;
  };

  const _prevRenderAll22 = window.renderAll;
  window.renderAll = function() {
    const res = typeof _prevRenderAll22 === 'function' ? _prevRenderAll22.apply(this, arguments) : undefined;
    window.injectTopRightQuestButton();
    injectShameIntoDashboard();
    injectShameIntoBioModal();
    injectShameIntoIgCatalog();
    return res;
  };

  /* --- รองรับการสลับภาษา TH / EN ร่วมกับ Section 16 --- */
  const _prevToggleAddonForceLang22 = window.toggleAddonForceLang;
  window.toggleAddonForceLang = function() {
    const res = typeof _prevToggleAddonForceLang22 === 'function'
      ? _prevToggleAddonForceLang22.apply(this, arguments)
      : undefined;
    const modal = document.getElementById('addonQuestModal');
    if (modal && modal.style.display === 'flex') {
      renderDailyQuestModalBody();
    }
    injectShameIntoDashboard();
    injectShameIntoBioModal();
    injectShameIntoIgCatalog();
    injectShameIntoLeaderboard();
    return res;
  };

  /* --- เริ่มทำงานเมื่อโหลดสคริปต์ (รองรับกรณี bootApp ทำงานไปแล้วก่อนโหลด Add-on) --- */
  function startDailyQuestAddon() {
    injectDqStyles();
    window.injectTopRightQuestButton();
    if (typeof currentUser !== 'undefined' && currentUser) {
      ensureTodayDailyQuest();
      injectShameIntoDashboard();
      updateTopRightQuestBadge();
      setTimeout(() => window.openDailyQuestModal(false), 320);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startDailyQuestAddon);
  } else {
    startDailyQuestAddon();
  }
})();
/* === 23. PVP FRIEND BATTLE & ATTACK SHOP SYSTEM (IOS SAFARI & ANDROID) === */
(function initPvpFriendBattleSystem() {
  const PVP_STYLE_ID = 'addonPvpBattleStyles';
  const PVP_DB_URL = typeof FIREBASE_DB_URL !== 'undefined'
    ? FIREBASE_DB_URL
    : 'https://lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app';

  const PVP_ITEMS = [
    {
      id: 'point_bomb',
      icon: '💣',
      thName: 'ระเบิดตัดแต้ม (Point Bomb)',
      enName: 'Point Bomb',
      cost: 30,
      thDesc: 'โจมตีเพื่อนให้เสีย -20 แต้ม ทันที',
      enDesc: 'Blast a friend to deduct -20 points immediately.',
      ptsDmg: 20,
      hpPctDmg: 0,
      leechPts: 0,
      isShield: false,
      isMeteor: false
    },
    {
      id: 'hp_shock',
      icon: '⚡',
      thName: 'สายฟ้ากระชากเลือด (HP Shock)',
      enName: 'HP Shock',
      cost: 40,
      thDesc: 'ช็อตเพื่อนให้หลอดเลือด -25% HP ทันที',
      enDesc: 'Shock a friend to drain -25% HP immediately.',
      ptsDmg: 0,
      hpPctDmg: 25,
      leechPts: 0,
      isShield: false,
      isMeteor: false
    },
    {
      id: 'point_leech',
      icon: '🧲',
      thName: 'มือขโมยแต้ม (Point Leech)',
      enName: 'Point Leech',
      cost: 60,
      thDesc: 'ขโมยแต้มจากเพื่อน -25 แต้ม มาบวกเข้าตัวคุณ +25 แต้ม',
      enDesc: 'Steal -25 points from a friend and add +25 points to yourself.',
      ptsDmg: 25,
      hpPctDmg: 0,
      leechPts: 25,
      isShield: false,
      isMeteor: false
    },
    {
      id: 'meteor_strike',
      icon: '☄️',
      thName: 'อุกกาบาตทำลายล้าง (Meteor Strike)',
      enName: 'Meteor Strike',
      cost: 90,
      thDesc: 'โจมตีรุนแรง -40 แต้ม และ -35% HP พร้อมติดข้อความเยาะเย้ยบนหน้าจอเพื่อน',
      enDesc: 'Devastating strike: -40 pts, -35% HP, plus a taunt banner on friend’s screen.',
      ptsDmg: 40,
      hpPctDmg: 35,
      leechPts: 0,
      isShield: false,
      isMeteor: true
    },
    {
      id: 'mirror_shield',
      icon: '🛡️',
      thName: 'โล่สะท้อนการโจมตี (Mirror Shield)',
      enName: 'Mirror Shield',
      cost: 50,
      thDesc: 'ป้องกันอัตโนมัติ 1 ครั้ง เมื่อถูกโจมตีจะกันดาเมจทั้งหมดและสะท้อน -15 แต้ม ใส่ผู้โจมตี',
      enDesc: 'Auto-blocks 1 incoming attack and reflects -15 points back to the attacker.',
      ptsDmg: 0,
      hpPctDmg: 0,
      leechPts: 0,
      isShield: true,
      isMeteor: false
    }
  ];

  const PVP_METEOR_TAUNTS = {
    th: [
      '☄️ อุกกาบาตถล่มหัว! โดนเพื่อนซัดร่วง -40 แต้ม / -35% HP อย่ามัวแต่อู้ รีบเก็บแต้มมาเอาคืน!',
      '☄️ ตูมมม! โดนเพื่อนถล่มด้วยอุกกาบาตทำลายล้าง แต้มหาย -40 เลือดลด -35% นอนจมกองไฟไปซะ!',
      '☄️ โดนเพื่อนลอบโจมตีด้วยอุกกาบาต! อย่ามัวแต่นั่งเฉย รีบทำเควสแล้วไปล้างแค้นด่วน!'
    ],
    en: [
      '☄️ METEOR IMPACT! Blasted by a friend (-40 pts / -35% HP). Stop slacking and strike back!',
      '☄️ KABOOM! Hit by a Meteor Strike! -40 pts & -35% HP wiped out!',
      '☄️ DEVASTATING AMBUSH! Finish your daily quest and get your revenge!'
    ]
  };

  let _pvpActiveTab = 'shop'; // 'shop' | 'arena'
  let _pvpSelectedTargetId = '';
  let _pvpCloudUsersCache = null;
  let _pvpCloudCacheTs = 0;
  let _pvpProcessingQueue = false;
  let _pvpSendingAttack = false;

  function isPvpEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function pvpTxt(th, en) {
    return isPvpEn() ? en : th;
  }

  function pvpToday() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function pvpSafeKey(id) {
    if (typeof safeCloudKey === 'function') return safeCloudKey(id);
    return encodeURIComponent(String(id || '').trim().toLowerCase()).replace(/\./g, '%2E');
  }

  function pvpEsc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function ensureUserPvpFields() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    if (!currentUser.pvpArsenal || typeof currentUser.pvpArsenal !== 'object') {
      currentUser.pvpArsenal = {};
    }
    PVP_ITEMS.forEach((it) => {
      if (typeof currentUser.pvpArsenal[it.id] !== 'number' || currentUser.pvpArsenal[it.id] < 0) {
        currentUser.pvpArsenal[it.id] = 0;
      }
    });
    if (!Array.isArray(currentUser.incomingPvpAttacks)) {
      currentUser.incomingPvpAttacks = [];
    }
    if (!Array.isArray(currentUser.pvpBattleLogs)) {
      currentUser.pvpBattleLogs = [];
    }
  }

  function checkPvpUnlockConditions() {
    if (typeof currentUser === 'undefined' || !currentUser) {
      return { questDone: false, hasMinPoints: false, unlocked: false, currentPoints: 0 };
    }
    const today = pvpToday();
    const dq = currentUser.dailyQuest;
    const questDone = !!(dq && dq.date === today && dq.completed === true);
    const currentPoints = Number(currentUser.points) || 0;
    const hasMinPoints = currentPoints >= 100;
    return {
      questDone,
      hasMinPoints,
      unlocked: questDone && hasMinPoints,
      currentPoints
    };
  }

  function getTotalArsenalCount() {
    ensureUserPvpFields();
    if (!currentUser?.pvpArsenal) return 0;
    return Object.values(currentUser.pvpArsenal).reduce((sum, n) => sum + (Number(n) || 0), 0);
  }

  /* --- 0. สไตล์ CSS ขึ้นต้นด้วย pvp- / addonPvp --- */
  function injectPvpStyles() {
    if (document.getElementById(PVP_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = PVP_STYLE_ID;
    style.textContent = `
      @keyframes pvpAlertPulse {
        0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.5); }
        50% { box-shadow: 0 0 14px 3px rgba(239, 68, 68, 0.85); }
      }
      .pvp-top-btn {
        position: relative;
        padding: 8px 10px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: linear-gradient(135deg, #3b0712 0%, #7f1d1d 100%);
        border: 1px solid #f43f5e;
        color: #fecdd3;
        border-radius: 8px;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      .pvp-top-btn.pvp-under-attack {
        animation: pvpAlertPulse 1.8s infinite;
      }
      .pvp-top-badge {
        position: absolute;
        top: -6px;
        right: -6px;
        min-width: 18px;
        height: 18px;
        padding: 0 4px;
        border-radius: 999px;
        background: #ef4444;
        color: #fff;
        font-size: 10px;
        font-weight: 900;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 2px solid #09090b;
        box-shadow: 0 2px 6px rgba(239, 68, 68, 0.75);
      }
      .pvp-modal-overlay {
        position: fixed;
        inset: 0;
        z-index: 10025;
        background: rgba(2, 6, 23, 0.9);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: max(12px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom));
        min-height: 100dvh;
        height: 100dvh;
      }
      .pvp-modal-box {
        width: 100%;
        max-width: 460px;
        max-height: 88dvh;
        display: flex;
        flex-direction: column;
        background: #0f172a;
        border: 1.5px solid #be123c;
        border-radius: 18px;
        padding: 16px;
        color: #f8fafc;
        box-shadow: 0 22px 50px rgba(0, 0, 0, 0.85);
      }
      .pvp-scroll-body {
        flex: 1;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        padding-right: 2px;
      }
      .pvp-taunt-banner {
        background: linear-gradient(135deg, #4c0519 0%, #881337 50%, #4c0519 100%);
        border: 1.5px solid #fb7185;
        color: #ffe4e6;
        border-radius: 12px;
        padding: 10px 12px;
        font-size: 12px;
        font-weight: 800;
        margin-bottom: 10px;
        line-height: 1.45;
        box-shadow: 0 6px 18px rgba(225, 29, 72, 0.4);
      }
    `;
    document.head.appendChild(style);
  }

  function playPvpAttackSound(isBlocked = false) {
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.sound === false) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      if (isBlocked) {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, ctx.currentTime);
        osc.frequency.setValueAtTime(780, ctx.currentTime + 0.14);
        osc.frequency.setValueAtTime(1040, ctx.currentTime + 0.28);
      } else {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(240, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(75, ctx.currentTime + 0.42);
      }
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.46);
      setTimeout(() => { ctx.close().catch(() => {}); }, 600);
    } catch (e) {}
  }

  /* --- 2. จุดที่ 1: ปุ่มดาบไขว้ (#topRightPvpBtn) มุมขวาบนข้าง #topRightQuestBtn & #topRightFriendsBtn --- */
  window.injectTopRightPvpButton = function() {
    injectPvpStyles();
    if (typeof window.injectTopRightQuestButton === 'function') {
      window.injectTopRightQuestButton();
    } else if (typeof window.injectTopRightFriendButton === 'function') {
      window.injectTopRightFriendButton();
    }

    const questBtn = document.getElementById('topRightQuestBtn');
    const friendBtn = document.getElementById('topRightFriendsBtn');
    const userMenu = document.getElementById('userMenu');
    const wrapper = questBtn?.parentElement || friendBtn?.parentElement || userMenu?.parentElement?.parentElement;
    if (!wrapper) return;

    let pvpBtn = document.getElementById('topRightPvpBtn');
    if (!pvpBtn) {
      pvpBtn = document.createElement('button');
      pvpBtn.id = 'topRightPvpBtn';
      pvpBtn.type = 'button';
      pvpBtn.className = 'btn pvp-top-btn';
      pvpBtn.title = pvpTxt('ลานประลอง & ร้านค้าไอเทมโจมตี (PvP)', 'PvP Arena & Attack Shop');
      pvpBtn.innerHTML = `
        <svg viewBox="0 0 24 24" style="width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;">
          <polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/>
          <line x1="13" y1="19" x2="19" y2="13"/>
          <line x1="16" y1="16" x2="20" y2="20"/>
          <line x1="19" y1="21" x2="21" y2="19"/>
          <polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5"/>
          <line x1="5" y1="14" x2="9" y2="18"/>
          <line x1="7" y1="17" x2="4" y2="20"/>
          <line x1="3" y1="19" x2="5" y2="21"/>
        </svg>
        <span id="topRightPvpBadge" class="pvp-top-badge hidden">0</span>
      `;
      pvpBtn.onclick = () => window.openPvpBattleModal('shop');

      const anchor = questBtn || friendBtn;
      if (anchor && anchor.parentElement === wrapper) {
        wrapper.insertBefore(pvpBtn, anchor);
      } else {
        wrapper.insertBefore(pvpBtn, wrapper.firstChild);
      }
    }

    updateTopRightPvpBadge();
  };

  window.updateTopRightPvpBadge = function() {
    const btn = document.getElementById('topRightPvpBtn');
    const badge = document.getElementById('topRightPvpBadge');
    if (!btn || !badge || typeof currentUser === 'undefined' || !currentUser) return;

    ensureUserPvpFields();
    const unseenCount = (currentUser.incomingPvpAttacks || []).filter((a) => a && !a.seenByVictim).length;
    if (unseenCount > 0) {
      badge.textContent = unseenCount > 9 ? '9+' : String(unseenCount);
      badge.classList.remove('hidden');
      btn.classList.add('pvp-under-attack');
    } else {
      badge.classList.add('hidden');
      btn.classList.remove('pvp-under-attack');
    }
  };

  /* --- 4. ระบบประมวลผลคิวโจมตี Safe Cloud Queue เมื่อเจ้าตัวเข้าแอปหรือซิงก์ --- */
  async function sendReflectAttackToAttacker(attackerId, originalItemNameTh, originalItemNameEn) {
    if (!attackerId || typeof currentUser === 'undefined' || !currentUser) return;
    try {
      const targetKey = pvpSafeKey(attackerId);
      const res = await fetch(`${PVP_DB_URL}/users/${targetKey}.json`);
      const attackerDoc = await res.json();
      if (!attackerDoc) return;

      if (!Array.isArray(attackerDoc.incomingPvpAttacks)) {
        attackerDoc.incomingPvpAttacks = [];
      }
      attackerDoc.incomingPvpAttacks.push({
        id: 'pvp_ref_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        fromId: currentUser.id,
        fromName: currentUser.name || currentUser.id,
        itemId: 'mirror_reflect',
        itemIcon: '🛡️',
        itemThName: `โล่สะท้อนกลับ (จาก ${originalItemNameTh})`,
        itemEnName: `Mirror Shield Reflect (from ${originalItemNameEn})`,
        ptsDmg: 15,
        hpPctDmg: 0,
        isReflect: true,
        tauntText: '',
        createdAt: new Date().toISOString(),
        processed: false,
        seenByVictim: false
      });
      if (attackerDoc.incomingPvpAttacks.length > 25) {
        attackerDoc.incomingPvpAttacks = attackerDoc.incomingPvpAttacks.slice(-25);
      }

      await fetch(`${PVP_DB_URL}/users/${targetKey}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(attackerDoc)
      });
    } catch (e) {}
  }

  async function processIncomingPvpQueue() {
    if (_pvpProcessingQueue) return;
    if (typeof currentUser === 'undefined' || !currentUser) return;
    ensureUserPvpFields();

    const unprocessed = currentUser.incomingPvpAttacks.filter((atk) => atk && atk.processed !== true);
    if (!unprocessed.length) {
      updateTopRightPvpBadge();
      return;
    }

    _pvpProcessingQueue = true;
    try {
      let anyBlocked = false;
      let anyDamaged = false;
      const alertLines = [];

      for (const atk of unprocessed) {
        atk.processed = true;
        atk.processedAt = new Date().toISOString();

        const hasShield = !atk.isReflect && (Number(currentUser.pvpArsenal?.mirror_shield) || 0) > 0;
        const itemLabel = isPvpEn() ? (atk.itemEnName || atk.itemThName) : (atk.itemThName || atk.itemEnName);
        const attackerName = atk.fromName || atk.fromId || pvpTxt('เพื่อน', 'A friend');

        if (hasShield) {
          currentUser.pvpArsenal.mirror_shield = Math.max(0, (Number(currentUser.pvpArsenal.mirror_shield) || 0) - 1);
          atk.blockedByShield = true;
          anyBlocked = true;

          currentUser.pvpBattleLogs.unshift({
            id: 'log_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            direction: 'defend',
            thText: `🛡️ โล่สะท้อนทำงาน! ป้องกัน "${atk.itemThName}" จาก ${attackerName} และสะท้อน -15 แต้มกลับไป!`,
            enText: `🛡️ Mirror Shield blocked "${atk.itemEnName}" from ${attackerName} and reflected -15 pts back!`,
            timeStr: new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
          });

          alertLines.push(pvpTxt(
            `🛡️ โล่สะท้อนทำงาน! กัน "${itemLabel}" จาก ${attackerName} และสะท้อน -15 แต้มกลับไป!`,
            `🛡️ Mirror Shield blocked "${itemLabel}" from ${attackerName} & reflected -15 pts!`
          ));

          await sendReflectAttackToAttacker(
            atk.fromId,
            atk.itemThName || 'การโจมตี',
            atk.itemEnName || 'Attack'
          );
        } else {
          const ptsLoss = Math.max(0, Number(atk.ptsDmg) || 0);
          const hpLoss = Math.max(0, Number(atk.hpPctDmg) || 0);

          if (ptsLoss > 0) {
            currentUser.points = (Number(currentUser.points) || 0) - ptsLoss;
          }
          if (hpLoss > 0) {
            if (typeof window.changeHp === 'function') {
              window.changeHp(-hpLoss);
            } else {
              currentUser.hp = Math.max(0, Math.min(100, (Number(currentUser.hp ?? 100)) - hpLoss));
            }
          }

          if (atk.tauntText) {
            currentUser.pvpMeteorTaunt = {
              text: atk.tauntText,
              fromName: attackerName,
              expiresAt: Date.now() + 24 * 60 * 60 * 1000
            };
          }

          anyDamaged = true;
          const dmgSummaryTh = [
            ptsLoss > 0 ? `-${ptsLoss} แต้ม` : '',
            hpLoss > 0 ? `-${hpLoss}% HP` : ''
          ].filter(Boolean).join(' และ ');
          const dmgSummaryEn = [
            ptsLoss > 0 ? `-${ptsLoss} pts` : '',
            hpLoss > 0 ? `-${hpLoss}% HP` : ''
          ].filter(Boolean).join(' & ');

          currentUser.pvpBattleLogs.unshift({
            id: 'log_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            direction: 'incoming',
            thText: `${atk.itemIcon || '⚔️'} ถูก ${attackerName} โจมตีด้วย "${atk.itemThName}" (${dmgSummaryTh})`,
            enText: `${atk.itemIcon || '⚔️'} Attacked by ${attackerName} with "${atk.itemEnName}" (${dmgSummaryEn})`,
            timeStr: new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
          });

          alertLines.push(pvpTxt(
            `${atk.itemIcon || '⚔️'} ถูก ${attackerName} โจมตีด้วย "${itemLabel}" (${dmgSummaryTh})`,
            `${atk.itemIcon || '⚔️'} Hit by ${attackerName} using "${itemLabel}" (${dmgSummaryEn})`
          ));
        }
      }

      if (currentUser.pvpBattleLogs.length > 30) {
        currentUser.pvpBattleLogs = currentUser.pvpBattleLogs.slice(0, 30);
      }

      if (navigator.vibrate && anyDamaged) {
        try { navigator.vibrate([300, 120, 300]); } catch (e) {}
      }
      playPvpAttackSound(anyBlocked && !anyDamaged);

      if (typeof window.showIosInAppBanner === 'function' && alertLines.length) {
        window.showIosInAppBanner(
          anyDamaged
            ? pvpTxt('⚔️ แจ้งเตือนการโจมตี PvP!', '⚔️ PvP Attack Alert!')
            : pvpTxt('🛡️ โล่สะท้อนทำงาน!', '🛡️ Mirror Shield Activated!'),
          alertLines.join(' | ')
        );
      }

      updateTopRightPvpBadge();
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();
    } finally {
      _pvpProcessingQueue = false;
    }
  }

  /* --- แสดงข้อความเยาะเย้ยจาก Meteor Strike บน Dashboard (ถ้ามีและยังไม่หมดอายุ) --- */
  function injectMeteorTauntOnDashboard() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    const headerBox = document.getElementById('bioMiniHeader');
    if (!headerBox || !headerBox.parentNode) return;

    const existing = document.getElementById('addonPvpMeteorTauntBox');
    const taunt = currentUser.pvpMeteorTaunt;
    if (!taunt || !taunt.text || (taunt.expiresAt && Date.now() > taunt.expiresAt)) {
      if (existing) existing.remove();
      return;
    }

    let box = existing;
    if (!box) {
      box = document.createElement('div');
      box.id = 'addonPvpMeteorTauntBox';
      box.style.cssText = 'width:100%;grid-column:1/-1;box-sizing:border-box;';
    }
    box.innerHTML = `
      <div class="pvp-taunt-banner" style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
        <div>
          <div style="font-size:10px;color:#fda4af;margin-bottom:2px;">
            ${pvpTxt(`ข้อความเยาะเย้ยจาก ${pvpEsc(taunt.fromName || 'เพื่อน')}:`, `Taunt from ${pvpEsc(taunt.fromName || 'Friend')}:`)}
          </div>
          <div>${pvpEsc(taunt.text)}</div>
        </div>
        <button type="button" onclick="dismissPvpMeteorTaunt()" style="background:#1e293b;border:1px solid #475569;color:#fff;font-size:10px;padding:4px 8px;border-radius:6px;cursor:pointer;flex-shrink:0;">
          ${pvpTxt('รับทราบ', 'OK')}
        </button>
      </div>
    `;

    if (box.parentNode !== headerBox.parentNode || box.nextSibling !== headerBox) {
      headerBox.parentNode.insertBefore(box, headerBox);
    }
  }

  window.dismissPvpMeteorTaunt = function() {
    if (typeof currentUser !== 'undefined' && currentUser) {
      currentUser.pvpMeteorTaunt = null;
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
    }
    const el = document.getElementById('addonPvpMeteorTauntBox');
    if (el) el.remove();
  };

  /* --- 3. Modal ร้านค้า & ลานประลอง (#pvpBattleModal) --- */
  window.openPvpBattleModal = async function(defaultTab = 'shop', targetFriendId = '') {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    injectPvpStyles();
    ensureUserPvpFields();

    if (defaultTab === 'arena' || defaultTab === 'shop') {
      _pvpActiveTab = defaultTab;
    }
    if (targetFriendId) {
      _pvpSelectedTargetId = String(targetFriendId);
    }

    // เคลียร์สถานะแจ้งเตือน Badge เมื่อเปิดหน้า PvP
    let markedSeen = false;
    (currentUser.incomingPvpAttacks || []).forEach((a) => {
      if (a && !a.seenByVictim) {
        a.seenByVictim = true;
        markedSeen = true;
      }
    });
    if (markedSeen) {
      updateTopRightPvpBadge();
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
    }

    let modal = document.getElementById('pvpBattleModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'pvpBattleModal';
      modal.className = 'pvp-modal-overlay';
      document.body.appendChild(modal);
    }
    modal.style.display = 'flex';
    await renderPvpBattleModalBody();
  };

  window.closePvpBattleModal = function() {
    const modal = document.getElementById('pvpBattleModal');
    if (modal) modal.style.display = 'none';
  };

  window.switchPvpModalTab = function(tabName) {
    _pvpActiveTab = tabName === 'arena' ? 'arena' : 'shop';
    renderPvpBattleModalBody();
  };

  window.selectPvpTargetFriend = function(fid) {
    _pvpSelectedTargetId = String(fid || '');
    renderPvpBattleModalBody();
  };

  window.goToDailyQuestFromPvp = function() {
    closePvpBattleModal();
    if (typeof window.openDailyQuestModal === 'function') {
      window.openDailyQuestModal(true);
    }
  };

  async function fetchPvpFriendsCloudMap(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && _pvpCloudUsersCache && now - _pvpCloudCacheTs < 10000) {
      return _pvpCloudUsersCache;
    }
    try {
      const res = await fetch(`${PVP_DB_URL}/users.json`);
      const data = await res.json();
      if (data && typeof data === 'object') {
        _pvpCloudUsersCache = data;
        _pvpCloudCacheTs = now;
        return data;
      }
    } catch (e) {}
    return _pvpCloudUsersCache || {};
  }

  window.buyPvpShopItem = function(itemId) {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    ensureUserPvpFields();

    const item = PVP_ITEMS.find((i) => i.id === itemId);
    if (!item) return;

    const unlock = checkPvpUnlockConditions();
    if (!unlock.questDone) {
      alert(pvpTxt(
        '🔒 ยังไม่สามารถซื้อได้! คุณต้องทำเควสประจำวันของวันนี้ให้สำเร็จก่อน',
        '🔒 Locked! You must complete today’s Daily Quest first.'
      ));
      return;
    }
    if (!unlock.hasMinPoints) {
      alert(pvpTxt(
        `🔒 แต้มสะสมไม่ถึงเกณฑ์ขั้นต่ำ 100 แต้ม (ปัจจุบันมี ${unlock.currentPoints} / 100 แต้ม)`,
        `🔒 Minimum 100 points required to unlock shop (Current: ${unlock.currentPoints} / 100 pts).`
      ));
      return;
    }
    if (unlock.currentPoints < item.cost) {
      alert(pvpTxt(
        `แต้มสะสมไม่พอซื้อ "${item.thName}" (ต้องใช้ ${item.cost} แต้ม)`,
        `Not enough points to buy "${item.enName}" (${item.cost} pts required).`
      ));
      return;
    }

    currentUser.points = unlock.currentPoints - item.cost;
    currentUser.pvpArsenal[item.id] = (Number(currentUser.pvpArsenal[item.id]) || 0) + 1;

    if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
    if (typeof window.renderAll === 'function') window.renderAll();
    renderPvpBattleModalBody();

    const itemName = isPvpEn() ? item.enName : item.thName;
    if (typeof window.showIosInAppBanner === 'function') {
      window.showIosInAppBanner(
        pvpTxt('🛒 ซื้อไอเทมสำเร็จ!', '🛒 Item Purchased!'),
        pvpTxt(
          `ได้รับ ${item.icon} ${itemName} เข้าคลังอาวุธแล้ว (คงเหลือ ${currentUser.points} แต้ม)`,
          `Added ${item.icon} ${itemName} to your arsenal (${currentUser.points} pts left)`
        )
      );
    }
  };

  /* --- 4. ส่งการโจมตีแบบ Safe Cloud Queue --- */
  window.launchPvpAttackOnFriend = async function(itemId) {
    if (_pvpSendingAttack) return;
    if (typeof currentUser === 'undefined' || !currentUser) return;
    ensureUserPvpFields();

    const item = PVP_ITEMS.find((i) => i.id === itemId && !i.isShield);
    if (!item) return;

    const unlock = checkPvpUnlockConditions();
    if (!unlock.hasMinPoints) {
      alert(pvpTxt(
        `🔒 ต้องมีแต้มสะสมขั้นต่ำ 100 แต้มจึงจะเปิดฉากโจมตีเพื่อนได้ (ปัจจุบัน ${unlock.currentPoints} / 100 แต้ม)`,
        `🔒 You need at least 100 points to attack friends (Current: ${unlock.currentPoints} / 100 pts).`
      ));
      return;
    }

    const ownedQty = Number(currentUser.pvpArsenal[item.id]) || 0;
    if (ownedQty <= 0) {
      alert(pvpTxt('คุณไม่มีไอเทมชิ้นนี้ในคลัง กรุณาซื้อจากร้านค้าก่อน', 'You do not own this item. Buy it from the shop first.'));
      return;
    }

    const targetId = String(_pvpSelectedTargetId || '').trim();
    if (!targetId) {
      alert(pvpTxt('กรุณาเลือกเพื่อนเป้าหมายที่ต้องการโจมตีก่อนครับ', 'Please select a target friend first.'));
      return;
    }

    _pvpSendingAttack = true;
    renderPvpBattleModalBody();

    try {
      const targetKey = pvpSafeKey(targetId);
      const res = await fetch(`${PVP_DB_URL}/users/${targetKey}.json`);
      const targetUser = await res.json();

      if (!targetUser) {
        alert(pvpTxt('ไม่พบข้อมูลเพื่อนเป้าหมายบนเซิร์ฟเวอร์', 'Target friend not found on server.'));
        return;
      }

      const targetPts = Number(targetUser.points) || 0;
      const targetHp = Number(targetUser.hp ?? 100);

      // เงื่อนไขป้องกันการซ้ำเติมเป้าหมายที่ปางตาย
      if (targetPts <= 0 || targetHp <= 1) {
        alert(pvpTxt(
          'เป้าหมายอยู่ในสภาพปางตาย ไม่สามารถซ้ำเติมได้',
          'Target is near death (points <= 0 or HP <= 1) and cannot be attacked!'
        ));
        return;
      }

      // เตรียมข้อมูลคิวโจมตี Safe Cloud Queue (ไม่แก้ตัวเลข points / hp ของเพื่อนทับตรงๆ)
      if (!Array.isArray(targetUser.incomingPvpAttacks)) {
        targetUser.incomingPvpAttacks = [];
      }

      let tauntText = '';
      if (item.isMeteor) {
        const pool = isPvpEn() ? PVP_METEOR_TAUNTS.en : PVP_METEOR_TAUNTS.th;
        tauntText = pool[Math.floor(Math.random() * pool.length)];
      }

      const attackPayload = {
        id: 'pvp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        fromId: currentUser.id,
        fromName: currentUser.name || currentUser.id,
        itemId: item.id,
        itemIcon: item.icon,
        itemThName: item.thName,
        itemEnName: item.enName,
        ptsDmg: item.ptsDmg,
        hpPctDmg: item.hpPctDmg,
        isMeteor: item.isMeteor,
        tauntText,
        createdAt: new Date().toISOString(),
        processed: false,
        seenByVictim: false
      };

      targetUser.incomingPvpAttacks.push(attackPayload);
      if (targetUser.incomingPvpAttacks.length > 25) {
        targetUser.incomingPvpAttacks = targetUser.incomingPvpAttacks.slice(-25);
      }

      // อัปเดตเฉพาะคิวโจมตีบน Firebase ของเพื่อน
      await fetch(`${PVP_DB_URL}/users/${targetKey}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(targetUser)
      });

      // หักไอเทมออกจากคลังของผู้โจมตี
      currentUser.pvpArsenal[item.id] = Math.max(0, ownedQty - 1);

      // ถ้าเป็นมือขโมยแต้ม (Point Leech) บวก +25 แต้มเข้าตัวผู้โจมตีทันที
      if (item.leechPts > 0) {
        currentUser.points = (Number(currentUser.points) || 0) + item.leechPts;
      }

      const targetDisplayName = targetUser.name || targetUser.id;
      currentUser.pvpBattleLogs.unshift({
        id: 'log_' + Date.now(),
        direction: 'outgoing',
        thText: `${item.icon} โจมตี ${targetDisplayName} ด้วย "${item.thName}"${item.leechPts > 0 ? ` (+${item.leechPts} แต้มเข้าตัว)` : ''}`,
        enText: `${item.icon} Attacked ${targetDisplayName} with "${item.enName}"${item.leechPts > 0 ? ` (+${item.leechPts} pts gained)` : ''}`,
        timeStr: new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
      });
      if (currentUser.pvpBattleLogs.length > 30) {
        currentUser.pvpBattleLogs = currentUser.pvpBattleLogs.slice(0, 30);
      }

      _pvpCloudCacheTs = 0;
      if (typeof window.fireConfetti === 'function') window.fireConfetti();
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();

      alert(pvpTxt(
        `⚔️ ส่งการโจมตี "${item.thName}" ใส่ ${targetDisplayName} สำเร็จ!${item.leechPts > 0 ? `\n🧲 ดูดแต้มเข้าตัวคุณทันที +${item.leechPts} แต้ม!` : ''}`,
        `⚔️ Launched "${item.enName}" at ${targetDisplayName}!${item.leechPts > 0 ? `\n🧲 Leeched +${item.leechPts} pts immediately!` : ''}`
      ));
    } catch (err) {
      alert(pvpTxt(
        'ไม่สามารถส่งการโจมตีได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่',
        'Failed to launch attack. Please check your connection and try again.'
      ));
    } finally {
      _pvpSendingAttack = false;
      renderPvpBattleModalBody();
    }
  };

  window.renderPvpBattleModalBody = async function() {
    const modal = document.getElementById('pvpBattleModal');
    if (!modal || typeof currentUser === 'undefined' || !currentUser) return;
    ensureUserPvpFields();

    const en = isPvpEn();
    const unlock = checkPvpUnlockConditions();
    const ptsProgressPct = Math.min(100, Math.max(0, Math.round((unlock.currentPoints / 100) * 100)));
    const arsenalTotal = getTotalArsenalCount();
    const shieldCount = Number(currentUser.pvpArsenal.mirror_shield) || 0;

    // กล่องตรวจสอบ 2 เงื่อนไขปลดล็อก
    const cond1Badge = unlock.questDone
      ? `<div style="display:flex;align-items:center;justify-content:space-between;background:rgba(16,185,129,0.14);border:1px solid #10b981;color:#6ee7b7;padding:8px 10px;border-radius:10px;font-size:12px;font-weight:700;">
           <span>✅ ${pvpTxt('เงื่อนไข 1: สำเร็จเควสประจำวันแล้ว', 'Condition 1: Daily Quest Completed')}</span>
         </div>`
      : `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:rgba(239,68,68,0.16);border:1px solid #ef4444;color:#fca5a5;padding:8px 10px;border-radius:10px;font-size:12px;font-weight:700;">
           <span>🔒 ${pvpTxt('เงื่อนไข 1: ต้องทำเควสประจำวันนี้ให้สำเร็จก่อน', 'Condition 1: Complete today’s Daily Quest first')}</span>
           <button type="button" onclick="goToDailyQuestFromPvp()" style="background:#f59e0b;color:#020617;border:none;border-radius:7px;padding:4px 9px;font-size:11px;font-weight:800;cursor:pointer;flex-shrink:0;">
             ${pvpTxt('ไปทำเควส', 'Do Quest')}
           </button>
         </div>`;

    const cond2Badge = unlock.hasMinPoints
      ? `<div style="background:rgba(16,185,129,0.14);border:1px solid #10b981;color:#6ee7b7;padding:8px 10px;border-radius:10px;font-size:12px;font-weight:700;">
           ✅ ${pvpTxt(`เงื่อนไข 2: แต้มสะสมพร้อมรบ (${unlock.currentPoints} / 100 แต้ม)`, `Condition 2: Points Ready (${unlock.currentPoints} / 100 pts)`)}
         </div>`
      : `<div style="background:rgba(245,158,11,0.14);border:1px solid #f59e0b;color:#fde68a;padding:8px 10px;border-radius:10px;font-size:12px;">
           <div style="display:flex;justify-content:space-between;font-weight:700;margin-bottom:5px;">
             <span>🔒 ${pvpTxt('เงื่อนไข 2: แต้มสะสมขั้นต่ำ 100 แต้ม', 'Condition 2: Min 100 Points Required')}</span>
             <span>${unlock.currentPoints} / 100</span>
           </div>
           <div style="width:100%;height:7px;background:#020617;border-radius:999px;overflow:hidden;border:1px solid #334155;">
             <div style="width:${ptsProgressPct}%;height:100%;background:linear-gradient(90deg,#f59e0b,#ef4444);transition:width 0.3s ease;"></div>
           </div>
         </div>`;

    let tabContentHtml = '';

    if (_pvpActiveTab === 'shop') {
      const itemsHtml = PVP_ITEMS.map((item) => {
        const owned = Number(currentUser.pvpArsenal[item.id]) || 0;
        const canAfford = unlock.currentPoints >= item.cost;
        const canBuy = unlock.unlocked && canAfford;

        let lockReason = '';
        if (!unlock.questDone) lockReason = pvpTxt('ล็อก: ทำเควสวันนี้ก่อน', 'Locked: Finish Quest');
        else if (!unlock.hasMinPoints) lockReason = pvpTxt('ล็อก: ต้องมี >= 100 แต้ม', 'Locked: Need >= 100 pts');
        else if (!canAfford) lockReason = pvpTxt('แต้มไม่พอ', 'Insufficient pts');

        return `
          <div style="background:#020617;border:1px solid ${item.isShield ? '#38bdf8' : '#334155'};border-radius:12px;padding:11px 12px;margin-bottom:9px;">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
              <div style="min-width:0;">
                <div style="font-size:14px;font-weight:800;color:#fff;">
                  ${item.icon} ${pvpEsc(en ? item.enName : item.thName)}
                </div>
                <div style="font-size:11.5px;color:#cbd5e1;margin-top:3px;line-height:1.4;">
                  ${pvpEsc(en ? item.enDesc : item.thDesc)}
                </div>
                <div style="display:flex;align-items:center;gap:8px;margin-top:6px;">
                  <span style="font-size:11px;font-weight:800;color:#fbbf24;background:rgba(245,158,11,0.15);border:1px solid rgba(245,158,11,0.4);padding:2px 8px;border-radius:999px;">
                    ${pvpTxt(`ราคา ${item.cost} แต้ม`, `Cost: ${item.cost} pts`)}
                  </span>
                  <span style="font-size:11px;color:#34d399;font-weight:700;">
                    ${pvpTxt(`ในคลัง: ${owned} ชิ้น`, `Owned: ${owned}`)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onclick="buyPvpShopItem('${item.id}')"
                ${canBuy ? '' : 'disabled'}
                style="flex-shrink:0;padding:8px 11px;border-radius:9px;border:none;font-size:11.5px;font-weight:800;cursor:${canBuy ? 'pointer' : 'not-allowed'};background:${canBuy ? '#10b981' : '#1e293b'};color:${canBuy ? '#020617' : '#64748b'};opacity:${canBuy ? '1' : '0.75'};"
              >
                ${canBuy ? pvpTxt('ซื้อไอเทม', 'Buy') : lockReason}
              </button>
            </div>
          </div>
        `;
      }).join('');

      tabContentHtml = `
        <div style="display:flex;flex-direction:column;gap:7px;margin-bottom:12px;">
          ${cond1Badge}
          ${cond2Badge}
        </div>
        ${itemsHtml}
      `;
    } else {
      // แท็บ 2: ลานประลอง & โจมตีเพื่อน (PvP Arena)
      const friendIds = Array.isArray(currentUser.cloudFriends) ? currentUser.cloudFriends : [];
      const cloudMap = await fetchPvpFriendsCloudMap(false);
      const friendsList = friendIds
        .map((fid) => cloudMap[pvpSafeKey(fid)] || Object.values(cloudMap).find((u) => String(u?.id) === String(fid)))
        .filter(Boolean);

      if (friendsList.length && !friendsList.some((f) => String(f.id) === _pvpSelectedTargetId)) {
        _pvpSelectedTargetId = String(friendsList[0].id);
      }

      const selectedFriend = friendsList.find((f) => String(f.id) === _pvpSelectedTargetId) || null;
      const targetPts = Number(selectedFriend?.points) || 0;
      const targetHp = Number(selectedFriend?.hp ?? 100);
      const isTargetNearDeath = selectedFriend ? (targetPts <= 0 || targetHp <= 1) : false;

      const friendSelectorHtml = friendsList.length
        ? `
          <div style="margin-bottom:12px;">
            <label style="display:block;font-size:11.5px;color:#94a3b8;font-weight:700;margin-bottom:5px;">
              ${pvpTxt('🎯 เลือกเป้าหมายโจมตี (จากรายชื่อเพื่อน):', '🎯 Select Target Friend:')}
            </label>
            <select onchange="selectPvpTargetFriend(this.value)" style="width:100%;box-sizing:border-box;background:#020617;border:1.5px solid #f43f5e;color:#fff;padding:9px 10px;border-radius:10px;font-size:16px;font-weight:700;">
              ${friendsList.map((f) => {
                const fPts = Number(f.points) || 0;
                const fHp = Number(f.hp ?? 100);
                const deadTag = (fPts <= 0 || fHp <= 1) ? pvpTxt(' [ปางตาย]', ' [Near Death]') : '';
                return `<option value="${pvpEsc(f.id)}" ${String(f.id) === _pvpSelectedTargetId ? 'selected' : ''}>${pvpEsc(f.name || f.id)} (${fPts} pts | HP ${fHp}%)${deadTag}</option>`;
              }).join('')}
            </select>
            ${isTargetNearDeath ? `
              <div style="margin-top:6px;background:rgba(239,68,68,0.18);border:1px solid #ef4444;color:#fca5a5;font-size:11.5px;font-weight:800;padding:7px 10px;border-radius:8px;">
                ⚠️ ${pvpTxt('เป้าหมายอยู่ในสภาพปางตาย ไม่สามารถซ้ำเติมได้', 'Target is near death and cannot be attacked!')}
              </div>
            ` : ''}
          </div>
        `
        : `
          <div style="text-align:center;padding:18px;background:#020617;border:1px dashed #334155;border-radius:12px;margin-bottom:12px;">
            <div style="font-size:13px;font-weight:700;color:#fff;margin-bottom:4px;">
              ${pvpTxt('ยังไม่มีเพื่อนให้โจมตี', 'No Friends to Attack Yet')}
            </div>
            <div style="font-size:11px;color:#94a3b8;margin-bottom:10px;">
              ${pvpTxt('เพิ่มเพื่อนก่อนจึงจะสามารถเลือกเป้าหมายในลานประลองได้', 'Add friends first to select a target in the arena.')}
            </div>
            <button type="button" onclick="closePvpBattleModal(); openGameFriendManagerModal('add');" class="btn btn-primary btn-sm">
              ${pvpTxt('+ ไปหน้าเพิ่มเพื่อน', '+ Add Friends')}
            </button>
          </div>
        `;

      const attackWeapons = PVP_ITEMS.filter((it) => !it.isShield);
      const arsenalHtml = attackWeapons.map((item) => {
        const qty = Number(currentUser.pvpArsenal[item.id]) || 0;
        const canAttack =
          !_pvpSendingAttack &&
          friendsList.length > 0 &&
          selectedFriend &&
          !isTargetNearDeath &&
          unlock.hasMinPoints &&
          qty > 0;

        let btnLabel = pvpTxt('⚔️ โจมตีเลย!', '⚔️ Attack!');
        if (_pvpSendingAttack) btnLabel = pvpTxt('กำลังยิง...', 'Firing...');
        else if (!unlock.hasMinPoints) btnLabel = pvpTxt('ต้องมี >= 100 แต้ม', 'Need >= 100 pts');
        else if (qty <= 0) btnLabel = pvpTxt('ไม่มีไอเทม', 'Out of stock');
        else if (isTargetNearDeath) btnLabel = pvpTxt('ปางตาย', 'Protected');

        return `
          <div style="background:#020617;border:1px solid ${qty > 0 ? '#be123c' : '#1e293b'};border-radius:11px;padding:10px 12px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
            <div style="min-width:0;">
              <div style="font-size:13px;font-weight:800;color:#fff;">
                ${item.icon} ${pvpEsc(en ? item.enName : item.thName)}
                <span style="font-size:11px;color:#34d399;margin-left:4px;">(x${qty})</span>
              </div>
              <div style="font-size:11px;color:#94a3b8;margin-top:2px;">
                ${pvpEsc(en ? item.enDesc : item.thDesc)}
              </div>
            </div>
            <button
              type="button"
              onclick="launchPvpAttackOnFriend('${item.id}')"
              ${canAttack ? '' : 'disabled'}
              style="flex-shrink:0;padding:8px 11px;border-radius:9px;border:none;font-size:11.5px;font-weight:800;cursor:${canAttack ? 'pointer' : 'not-allowed'};background:${canAttack ? '#e11d48' : '#1e293b'};color:${canAttack ? '#fff' : '#64748b'};"
            >
              ${btnLabel}
            </button>
          </div>
        `;
      }).join('');

      const recentLogs = (currentUser.pvpBattleLogs || []).slice(0, 8);
      const logsHtml = recentLogs.length
        ? recentLogs.map((lg) => `
            <div style="font-size:11px;color:#cbd5e1;padding:6px 8px;background:#020617;border-left:3px solid ${lg.direction === 'outgoing' ? '#f43f5e' : (lg.direction === 'defend' ? '#38bdf8' : '#f59e0b')};border-radius:6px;margin-bottom:5px;">
              <div>${pvpEsc(en ? lg.enText : lg.thText)}</div>
              <div style="font-size:9.5px;color:#64748b;margin-top:2px;">${pvpEsc(lg.timeStr || '')}</div>
            </div>
          `).join('')
        : `<div style="font-size:11px;color:#64748b;text-align:center;padding:10px;">${pvpTxt('ยังไม่มีประวัติการต่อสู้', 'No battle logs yet')}</div>`;

      tabContentHtml = `
        ${!unlock.hasMinPoints ? `<div style="margin-bottom:10px;">${cond2Badge}</div>` : ''}
        <div style="background:rgba(56,189,248,0.12);border:1px solid #38bdf8;border-radius:10px;padding:8px 10px;font-size:12px;color:#bae6fd;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;">
          <span>🛡️ ${pvpTxt('โล่สะท้อนการโจมตี (ทำงานอัตโนมัติ):', 'Mirror Shield (Auto-Defense):')}</span>
          <strong style="color:#38bdf8;">${shieldCount} ${pvpTxt('ชิ้น', 'active')}</strong>
        </div>
        ${friendSelectorHtml}
        <div style="font-size:12px;font-weight:800;color:#fda4af;margin-bottom:7px;">
          ${pvpTxt('🎒 คลังอาวุธโจมตีของคุณ:', '🎒 Your Attack Arsenal:')}
        </div>
        ${arsenalHtml}
        <div style="margin-top:12px;">
          <div style="font-size:12px;font-weight:800;color:#94a3b8;margin-bottom:6px;">
            ${pvpTxt('📜 บันทึกการปะทะล่าสุด:', '📜 Recent Battle Logs:')}
          </div>
          ${logsHtml}
        </div>
      `;
    }

    modal.innerHTML = `
      <div class="pvp-modal-box">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <div>
            <strong style="font-size:16px;color:#fb7185;">
              ⚔️ ${pvpTxt('ลานประลอง & ร้านค้าโจมตี (PvP)', 'PvP Arena & Attack Shop')}
            </strong>
            <div style="font-size:11px;color:#94a3b8;margin-top:2px;">
              ${pvpTxt(`แต้มของคุณ: ${unlock.currentPoints} pts | ไอเทมในคลัง: ${arsenalTotal} ชิ้น`, `Your Points: ${unlock.currentPoints} pts | Arsenal: ${arsenalTotal} items`)}
            </div>
          </div>
          <button type="button" onclick="closePvpBattleModal()" class="btn btn-danger btn-sm">
            ${pvpTxt('ปิด', 'Close')}
          </button>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;background:#020617;padding:5px;border-radius:10px;border:1px solid #334155;margin-bottom:12px;">
          <button type="button" onclick="switchPvpModalTab('shop')" style="padding:8px;border-radius:7px;border:none;font-size:12px;font-weight:800;cursor:pointer;background:${_pvpActiveTab === 'shop' ? '#e11d48' : 'transparent'};color:${_pvpActiveTab === 'shop' ? '#fff' : '#94a3b8'};">
            🛒 ${pvpTxt('ร้านค้าอาวุธโจมตี', 'Attack Shop')}
          </button>
          <button type="button" onclick="switchPvpModalTab('arena')" style="padding:8px;border-radius:7px;border:none;font-size:12px;font-weight:800;cursor:pointer;background:${_pvpActiveTab === 'arena' ? '#e11d48' : 'transparent'};color:${_pvpActiveTab === 'arena' ? '#fff' : '#94a3b8'};">
            ⚔️ ${pvpTxt(`ลานประลอง (${arsenalTotal})`, `PvP Arena (${arsenalTotal})`)}
          </button>
        </div>

        <div class="pvp-scroll-body">
          ${tabContentHtml}
        </div>
      </div>
    `;
  };

  /* --- 2. จุดที่ 2: แทรกปุ่ม "⚔️ โจมตีเพื่อน (PvP)" ในการ์ดรายชื่อเพื่อน และหน้า Leaderboard --- */
  function injectPvpAttackButtonsIntoFriendManager() {
    const bodyEl = document.getElementById('gameFriendTabBody');
    if (!bodyEl || window.activeFriendTab !== 'friends') return;

    const cards = Array.from(bodyEl.children);
    cards.forEach((card) => {
      if (card.querySelector('.addonPvpFriendCardBtn')) return;
      const txt = card.textContent || '';
      const idMatch = txt.match(/ID:\s*([^\s•]+)/);
      const targetId = idMatch ? idMatch[1].trim() : '';
      if (!targetId) return;

      const actionRow = card.querySelector('div[style*="justify-content:flex-end"]');
      if (!actionRow) return;

      const atkBtn = document.createElement('button');
      atkBtn.type = 'button';
      atkBtn.className = 'btn btn-sm addonPvpFriendCardBtn';
      atkBtn.style.cssText = 'background:#881337;border:1px solid #f43f5e;color:#ffe4e6;font-weight:800;';
      atkBtn.textContent = pvpTxt('⚔️ โจมตีเพื่อน (PvP)', '⚔️ Attack (PvP)');
      atkBtn.onclick = () => {
        const fm = document.getElementById('gameFriendManagerModal');
        if (fm) fm.style.display = 'none';
        window.openPvpBattleModal('arena', targetId);
      };
      actionRow.insertBefore(atkBtn, actionRow.firstChild);
    });
  }

  function injectPvpAttackButtonsIntoLeaderboard() {
    const container = document.getElementById('cloudLeaderboardContainer');
    if (!container) return;

    const cards = Array.from(container.children);
    cards.forEach((card) => {
      if (card.querySelector('.addonPvpLbCardBtn')) return;
      const txt = card.textContent || '';
      if (txt.includes('คุณ') || txt.includes('(You)')) return;

      const idMatch = txt.match(/ID:\s*([^\s•]+)/);
      const targetId = idMatch ? idMatch[1].trim() : '';
      if (!targetId) return;

      const bottomRow = card.querySelector('div[style*="justify-content:space-between"][style*="margin-top:6px"]');
      if (!bottomRow) return;

      let btnGroup = bottomRow.querySelector('.addonPvpLbActionGroup');
      if (!btnGroup) {
        btnGroup = document.createElement('div');
        btnGroup.className = 'addonPvpLbActionGroup';
        btnGroup.style.cssText = 'display:flex;align-items:center;gap:5px;flex-wrap:wrap;';
        const existingIgBtn = bottomRow.querySelector('button');
        bottomRow.appendChild(btnGroup);
        if (existingIgBtn) btnGroup.appendChild(existingIgBtn);
      }

      const atkBtn = document.createElement('button');
      atkBtn.type = 'button';
      atkBtn.className = 'btn btn-sm addonPvpLbCardBtn';
      atkBtn.style.cssText = 'background:#881337;border:1px solid #f43f5e;color:#ffe4e6;padding:2px 8px;font-size:10px;font-weight:800;';
      atkBtn.textContent = pvpTxt('⚔️ โจมตีเพื่อน (PvP)', '⚔️ Attack (PvP)');
      atkBtn.onclick = () => {
        const lbModal = document.getElementById('friendsSystemModal');
        if (lbModal) lbModal.style.display = 'none';
        window.openPvpBattleModal('arena', targetId);
      };
      btnGroup.insertBefore(atkBtn, btnGroup.firstChild);
    });
  }

  /* --- Extend / Wrap ฟังก์ชันเดิมโดยไม่แก้ไขโค้ดเก่า --- */
  const _prevBootApp23 = window.bootApp;
  window.bootApp = function(user) {
    const res = typeof _prevBootApp23 === 'function' ? _prevBootApp23.apply(this, arguments) : undefined;
    setTimeout(() => {
      ensureUserPvpFields();
      window.injectTopRightPvpButton();
      injectMeteorTauntOnDashboard();
      processIncomingPvpQueue();
    }, 340);
    return res;
  };

  const _prevRenderDashboard23 = window.renderDashboard;
  window.renderDashboard = function() {
    const res = typeof _prevRenderDashboard23 === 'function' ? _prevRenderDashboard23.apply(this, arguments) : undefined;
    injectMeteorTauntOnDashboard();
    updateTopRightPvpBadge();
    return res;
  };

  const _prevRenderGameFriendManagerModal23 = window.renderGameFriendManagerModal;
  window.renderGameFriendManagerModal = async function() {
    const res = typeof _prevRenderGameFriendManagerModal23 === 'function'
      ? await _prevRenderGameFriendManagerModal23.apply(this, arguments)
      : undefined;
    injectPvpAttackButtonsIntoFriendManager();
    return res;
  };

  const _prevRenderFriendsModalContent23 = window.renderFriendsModalContent;
  window.renderFriendsModalContent = async function() {
    const res = typeof _prevRenderFriendsModalContent23 === 'function'
      ? await _prevRenderFriendsModalContent23.apply(this, arguments)
      : undefined;
    injectPvpAttackButtonsIntoLeaderboard();
    return res;
  };

  const _prevSyncCloudSocialState23 = window.syncCloudSocialState;
  window.syncCloudSocialState = async function() {
    const res = typeof _prevSyncCloudSocialState23 === 'function'
      ? await _prevSyncCloudSocialState23.apply(this, arguments)
      : undefined;

    if (typeof currentUser !== 'undefined' && currentUser?.id) {
      try {
        const r = await fetch(`${PVP_DB_URL}/users/${pvpSafeKey(currentUser.id)}/incomingPvpAttacks.json`);
        const cloudQueue = await r.json();
        if (Array.isArray(cloudQueue)) {
          ensureUserPvpFields();
          const localMap = new Map(currentUser.incomingPvpAttacks.map((a) => [a.id, a]));
          cloudQueue.forEach((cAtk) => {
            if (!cAtk || !cAtk.id) return;
            const localItem = localMap.get(cAtk.id);
            if (localItem) {
              localMap.set(cAtk.id, {
                ...cAtk,
                processed: localItem.processed || cAtk.processed,
                seenByVictim: localItem.seenByVictim || cAtk.seenByVictim,
                blockedByShield: localItem.blockedByShield || cAtk.blockedByShield
              });
            } else {
              localMap.set(cAtk.id, cAtk);
            }
          });
          currentUser.incomingPvpAttacks = Array.from(localMap.values()).slice(-25);
        }
      } catch (e) {}
      await processIncomingPvpQueue();
    }
    return res;
  };

  const _prevSaveCurrentUser23 = window.saveCurrentUser;
  window.saveCurrentUser = function() {
    ensureUserPvpFields();
    return typeof _prevSaveCurrentUser23 === 'function'
      ? _prevSaveCurrentUser23.apply(this, arguments)
      : undefined;
  };

  const _prevRenderAll23 = window.renderAll;
  window.renderAll = function() {
    const res = typeof _prevRenderAll23 === 'function' ? _prevRenderAll23.apply(this, arguments) : undefined;
    window.injectTopRightPvpButton();
    injectMeteorTauntOnDashboard();
    injectPvpAttackButtonsIntoFriendManager();
    injectPvpAttackButtonsIntoLeaderboard();
    return res;
  };

  const _prevToggleAddonForceLang23 = window.toggleAddonForceLang;
  window.toggleAddonForceLang = function() {
    const res = typeof _prevToggleAddonForceLang23 === 'function'
      ? _prevToggleAddonForceLang23.apply(this, arguments)
      : undefined;
    const modal = document.getElementById('pvpBattleModal');
    if (modal && modal.style.display === 'flex') {
      renderPvpBattleModalBody();
    }
    injectMeteorTauntOnDashboard();
    injectPvpAttackButtonsIntoFriendManager();
    injectPvpAttackButtonsIntoLeaderboard();
    return res;
  };

  function startPvpBattleAddon() {
    injectPvpStyles();
    window.injectTopRightPvpButton();
    if (typeof currentUser !== 'undefined' && currentUser) {
      ensureUserPvpFields();
      injectMeteorTauntOnDashboard();
      updateTopRightPvpBadge();
      setTimeout(() => processIncomingPvpQueue(), 450);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startPvpBattleAddon);
  } else {
    startPvpBattleAddon();
  }
})();
       /* === 24. RPG COMPANION FULL-BODY SPRITE ON DASHBOARD (IOS SAFARI & QUICKEDIT SAFE) === */
(function initRpgCompanionSprite() {
  const RPG_STYLE_ID = 'addonRpgCompanionStyles';
  const RPG_BOX_ID = 'addonRpgCompanionBox';
  const RPG_FILE_INPUT_ID = 'addonRpgSpriteFileInput';

  // ตัวละครหลักสไตล์ 1000012736_2.png (หนุ่มผมน้ำตาลเข้มยุ่ง ฮู้ดดำ-ขาว รองเท้าผ้าใบเต็มตัว)
  const DEFAULT_RPG_SPRITE_URL = (function buildDefaultCompanionSprite() {
    if (typeof document === 'undefined') return '';
    try {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, 64, 64);

      const grid = [
        '.................................',
        '.............OOOOOO..............',
        '...........OOBBBBBBBO............',
        '..........OBBBBBBBBBBO...........',
        '........OOBBHHBBBBBBHHBOO........',
        '.......OBBBBBBBBBBBBBBBBBBO......',
        '......OBBHHBBBBBBBBBBBBHHBBO.....',
        '......OBBBBBBBBBBBBBBBBBBBBO.....',
        '.....OBBBBBBDDDDDDDDDBBBBBBBO....',
        '.....OBBBBBDDDDDDDDDDDDBBBBBO....',
        '.....OBBBOOSSSSSSSSSSSSOOBBBO....',
        '.....OBBOOSSSSSSSSSSSSSOOBBBO....',
        '......OO.SSSSSSSSSSSSSSSS.OO.....',
        '........OSSCCSSSSSSCCSSSO........',
        '........OSSEEESSSSSSEEESSO.......',
        '........OSSEEESSSSSSEEESSO.......',
        '........OSSSSSSSSSSSSSSSSO.......',
        '.........OSSSSSSMMSSSSSSO........',
        '..........OSSSSDDDDSSSSO.........',
        '...........OOSSDDDDSSOO..........',
        '.........OOWWWWWWWWWWWWO.........',
        '.......OOWWWWWWWWWWWWWWWWO.......',
        '.....OOWWKKKWWWWWWWWWWKKKWWO.....',
        '....OWWKKKKKKKWWWWWWKKKKKKKWWO...',
        '...OWWKKKKKKKWKKKKKKWKKKKKKKWWO..',
        '..OWWWKKKKKKKWKKKKKKWKKKKKKKWWWO.',
        '..OWWWKKKKKKKWKKKKKKWKKKKKKKWWWO.',
        '..OW.WKKKKKKKWKKKKKKWKKKKKKKW.WO.',
        '..OW.WKKKKKKKWKKKKKKWKKKKKKKW.WO.',
        '..OW.WKKKKKKKWKKKKKKWKKKKKKKW.WO.',
        '..OW.WKKKKKKKWKKKKKKWKKKKKKKW.WO.',
        '..OW.OSSSSSSSWKKKKKKWSSSSSSSO.WO.',
        '..OO.OSSSSSSSWKKKKKKWSSSSSSSO.OO.',
        '.....OOWWWWWWWKKKKKKWWWWWWWO.....',
        '......OOOKKKKKWKKKKKKWKKKKKOOO...',
        '.........OKKKKKWKKKKKKWKKKKO.....',
        '.........OKKKKKWKKKKKKWKKKKO.....',
        '.........OKKKKKWKKKKKKWKKKKO.....',
        '.........OKKKKKWKKKKKKWKKKKO.....',
        '.........OKKKKKWKKKKKKWKKKKO.....',
        '.........OKKKKKWKKKKKKWKKKKO.....',
        '........OOKKKKKO....OKKKKKOO.....',
        '.......OKKKKKKKO....OKKKKKKKO....',
        '.......OKKWWWWKO....OKKWWWWKO....',
        '.......OKKWWWWKO....OKKWWWWKO....',
        '.......OOOOOOOO......OOOOOOOO....',
        '.................................'
      ];

      const palette = {
        'O': '#09090b', // ขอบดำคมชัด
        'B': '#3b2820', // ผมน้ำตาลเข้มหลัก
        'H': '#5c4033', // ไฮไลต์ผมน้ำตาล
        'D': '#241813', // เงาผม / คิ้วเข้ม
        'S': '#f3c5a2', // สีผิว
        'C': '#18181b', // ตาดำ
        'E': '#ffffff', // แววตาขาว
        'M': '#a35d47', // ปาก / แก้ม
        'W': '#f8fafc', // ฮู้ดขาว / แถบเสื้อขาว
        'K': '#18181b'  // เสื้อฮู้ดดำ / กางเกงดำ
      };

      const startX = 15;
      const startY = 8;

      for (let r = 0; r < grid.length; r++) {
        const rowStr = grid[r];
        for (let col = 0; col < rowStr.length; col++) {
          const ch = rowStr[col];
          const color = palette[ch];
          if (!color) continue;
          ctx.fillStyle = color;
          ctx.fillRect(startX + col, startY + r, 1, 1);
        }
      }

      // เงาใต้เท้า
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(21, 55, 22, 2);

      return c.toDataURL('image/png');
    } catch (e) {
      return '';
    }
  })();

  // เลเยอร์อาการบาดเจ็บแบบ Pixel Art (พลาสเตอร์ปิดแผล รอยช้ำ และเม็ดเหงื่อตอนเลือดต่ำ)
  const INJURY_OVERLAY_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" shape-rendering="crispEdges" width="100" height="100" style="position:absolute;inset:0;width:100px;height:100px;pointer-events:none;image-rendering:pixelated;">
    <rect x="16" y="6" width="1" height="2" fill="#38bdf8"/>
    <rect x="16" y="8" width="1" height="1" fill="#bae6fd"/>
    <rect x="8" y="9" width="2" height="1" fill="#991b1b" opacity="0.85"/>
    <rect x="13" y="9" width="3" height="1" fill="#fde68a"/>
    <rect x="14" y="9" width="1" height="1" fill="#f87171"/>
    <rect x="5" y="15" width="1" height="2" fill="#dc2626"/>
    <rect x="15" y="19" width="2" height="1" fill="#ef4444"/>
  </svg>`;

  let _rpgCelebrateTimer = null;
  let _rpgIsCelebrating = false;

  function isRpgEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function rpgTxt(th, en) {
    return isRpgEn() ? en : th;
  }

  function injectRpgCompanionStyles() {
    if (document.getElementById(RPG_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = RPG_STYLE_ID;
    style.textContent = `
      @keyframes rpgIdleBreathe {
        0%, 100% { transform: translateY(0px) scaleY(1); }
        50% { transform: translateY(-3px) scaleY(1.02); }
      }
      @keyframes rpgCriticalShake {
        0%, 100% { transform: translateX(0px) rotate(0deg); }
        20% { transform: translateX(-3px) rotate(-1.5deg); }
        40% { transform: translateX(3px) rotate(1.5deg); }
        60% { transform: translateX(-3px) rotate(-1deg); }
        80% { transform: translateX(3px) rotate(1deg); }
      }
      @keyframes rpgDangerAuraPulse {
        0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.25), inset 0 0 10px rgba(239, 68, 68, 0.2); }
        50% { box-shadow: 0 0 16px 4px rgba(239, 68, 68, 0.75), inset 0 0 16px rgba(239, 68, 68, 0.45); }
      }
      @keyframes rpgCelebrateJump {
        0%, 100% { transform: translateY(0px) scale(1); }
        25% { transform: translateY(-12px) scale(1.05, 0.95); }
        50% { transform: translateY(0px) scale(0.96, 1.04); }
        75% { transform: translateY(-10px) scale(1.04, 0.96); }
      }
      .rpg-window-frame {
        background: #090d16;
        border: 2.5px solid #f8fafc;
        outline: 2px solid #090d16;
        border-radius: 12px;
        padding: 12px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.65);
        color: #f8fafc;
        box-sizing: border-box;
      }
      .rpg-sprite-stage {
        position: relative;
        width: 108px;
        height: 112px;
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-end;
        background: radial-gradient(circle at 50% 65%, rgba(148, 163, 184, 0.16), rgba(15, 23, 42, 0.85) 75%);
        border: 1.5px solid #334155;
        border-radius: 10px;
        padding-top: 14px;
        box-sizing: border-box;
      }
      .rpg-sprite-stage.is-critical {
        border-color: #ef4444;
        background: radial-gradient(circle at 50% 65%, rgba(239, 68, 68, 0.28), rgba(69, 10, 10, 0.88) 78%);
        animation: rpgDangerAuraPulse 1.1s infinite;
      }
      .rpg-char-stack {
        position: relative;
        width: 100px;
        height: 100px;
      }
      .rpg-sprite-img {
        width: 100px;
        height: 100px;
        object-fit: contain;
        image-rendering: pixelated;
        image-rendering: crisp-edges;
        -ms-interpolation-mode: nearest-neighbor;
        display: block;
      }
      .rpg-anim-idle {
        animation: rpgIdleBreathe 2.2s ease-in-out infinite;
      }
      .rpg-anim-critical {
        animation: rpgCriticalShake 0.36s linear infinite;
      }
      .rpg-anim-celebrate {
        animation: rpgCelebrateJump 0.85s ease-in-out 2;
      }
      .rpg-warn-bubble {
        position: absolute;
        top: -10px;
        left: 50%;
        transform: translateX(-50%);
        background: #dc2626;
        color: #ffffff;
        border: 1.5px solid #fef08a;
        border-radius: 6px;
        padding: 1px 6px;
        font-size: 9.5px;
        font-weight: 900;
        white-space: nowrap;
        z-index: 3;
        box-shadow: 0 2px 8px rgba(220, 38, 38, 0.7);
      }
      .rpg-injury-status {
        font-size: 10.5px;
        font-weight: 800;
        color: #fca5a5;
        background: rgba(185, 28, 28, 0.25);
        border: 1px solid rgba(248, 113, 113, 0.55);
        border-radius: 6px;
        padding: 3px 7px;
      }
      .rpg-stat-bar-track {
        width: 100%;
        height: 10px;
        background: #1e293b;
        border: 1.5px solid #e2e8f0;
        border-radius: 4px;
        overflow: hidden;
        box-sizing: border-box;
      }
      .rpg-action-btn {
        background: #1e293b;
        color: #f8fafc;
        border: 1.5px solid #cbd5e1;
        border-radius: 7px;
        padding: 5px 9px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      .rpg-action-btn:active {
        transform: scale(0.97);
      }
    `;
    document.head.appendChild(style);
  }

  function ensureHiddenSpriteInput() {
    let input = document.getElementById(RPG_FILE_INPUT_ID);
    if (!input) {
      input = document.createElement('input');
      input.type = 'file';
      input.id = RPG_FILE_INPUT_ID;
      input.accept = 'image/png,image/*';
      input.style.display = 'none';
      input.addEventListener('change', handleRpgSpriteFileChange);
      document.body.appendChild(input);
    }
    return input;
  }

  function stripNearWhiteBackground(ctx, w, h) {
    try {
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      const visited = new Uint8Array(w * h);
      const queue = [];

      const isNearWhite = (idx) => d[idx] >= 242 && d[idx + 1] >= 242 && d[idx + 2] >= 242 && d[idx + 3] > 0;
      const pushIfBg = (x, y) => {
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const pos = y * w + x;
        if (visited[pos]) return;
        visited[pos] = 1;
        if (isNearWhite(pos * 4)) queue.push(pos);
      };

      for (let x = 0; x < w; x++) {
        pushIfBg(x, 0);
        pushIfBg(x, h - 1);
      }
      for (let y = 0; y < h; y++) {
        pushIfBg(0, y);
        pushIfBg(w - 1, y);
      }

      while (queue.length > 0) {
        const pos = queue.shift();
        d[pos * 4 + 3] = 0;
        const x = pos % w;
        const y = (pos - x) / w;
        pushIfBg(x + 1, y);
        pushIfBg(x - 1, y);
        pushIfBg(x, y + 1);
        pushIfBg(x, y - 1);
      }

      ctx.putImageData(imgData, 0, 0);
    } catch (e) {}
  }

  function handleRpgSpriteFileChange(e) {
    const file = e.target?.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(ev) {
      const img = new Image();
      img.onload = function() {
        try {
          const maxSize = 220;
          const natW = img.naturalWidth || img.width || 100;
          const natH = img.naturalHeight || img.height || 100;
          const scale = Math.min(1, maxSize / Math.max(natW, natH));
          const outW = Math.max(1, Math.round(natW * scale));
          const outH = Math.max(1, Math.round(natH * scale));

          const canvas = document.createElement('canvas');
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, outW, outH);
          ctx.imageSmoothingEnabled = false;
          ctx.webkitImageSmoothingEnabled = false;
          ctx.msImageSmoothingEnabled = false;
          ctx.drawImage(img, 0, 0, outW, outH);
          stripNearWhiteBackground(ctx, outW, outH);

          const resizedDataUrl = canvas.toDataURL('image/png');
          if (typeof currentUser !== 'undefined' && currentUser) {
            currentUser.rpgSprite = resizedDataUrl;
            if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
          }
          window.renderRpgCompanionBox();
          if (typeof window.showIosInAppBanner === 'function') {
            window.showIosInAppBanner(
              rpgTxt('เปลี่ยนตัวละครสำเร็จ', 'Sprite Updated'),
              rpgTxt(`ย่อขนาดเป็น ${outW}x${outH}px แบบคงความคมชัด Pixel แล้ว`, `Resized to ${outW}x${outH}px preserving crisp pixels`)
            );
          }
        } catch (err) {
          alert(rpgTxt('ไม่สามารถประมวลผลรูปภาพได้ กรุณาลองไฟล์ PNG อื่น', 'Could not process image. Please try another PNG file.'));
        }
      };
      img.onerror = function() {
        alert(rpgTxt('ไม่สามารถเปิดไฟล์รูปภาพนี้ได้', 'Unable to load selected image file.'));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  window.triggerRpgSpriteUpload = function() {
    const input = ensureHiddenSpriteInput();
    input.click();
  };

  window.resetRpgCompanionSprite = function() {
    if (typeof currentUser !== 'undefined' && currentUser) {
      currentUser.rpgSprite = DEFAULT_RPG_SPRITE_URL;
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
    }
    window.renderRpgCompanionBox();
    if (typeof window.showIosInAppBanner === 'function') {
      window.showIosInAppBanner(
        rpgTxt('รีเซ็ตชุดเริ่มต้นแล้ว', 'Default Sprite Restored'),
        rpgTxt('กลับไปใช้ตัวละครหลักฮู้ดดำ-ขาวเริ่มต้น', 'Reverted to main black-and-white hoodie sprite')
      );
    }
  };

  window.triggerRpgCompanionCelebrate = function() {
    _rpgIsCelebrating = true;
    window.renderRpgCompanionBox();
    if (_rpgCelebrateTimer) clearTimeout(_rpgCelebrateTimer);
    _rpgCelebrateTimer = setTimeout(() => {
      _rpgIsCelebrating = false;
      window.renderRpgCompanionBox();
    }, 1800);
  };

  function findTodoListAnchorOnDashboard() {
    const candidates = Array.from(document.querySelectorAll('h1, h2, h3, h4, div, span, label'));
    for (const el of candidates) {
      if (el.id === RPG_BOX_ID || el.closest('#' + RPG_BOX_ID)) continue;
      const txt = (el.textContent || '').trim();
      if (!txt || txt.length > 80) continue;
      if (txt.includes('รายการที่ต้องทำในวันนี้') || txt.toLowerCase().includes("today's to-do") || txt.toLowerCase().includes('todo list')) {
        const card = el.closest('.card, .box, .panel, section, article') || el.parentElement;
        if (card && card.parentElement) return card;
      }
    }
    return null;
  }

  window.renderRpgCompanionBox = function() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    injectRpgCompanionStyles();
    ensureHiddenSpriteInput();

    const pts = Number(currentUser.points) || 0;
    const hp = Math.max(0, Math.min(100, Number(currentUser.hp ?? 100)));
    const lv = Math.max(1, Math.floor(pts / 20) + 1);
    const ptsPct = Math.max(0, Math.min(100, pts % 100 === 0 && pts > 0 ? 100 : Math.abs(pts) % 100));
    const isCritical = pts <= 0 || hp <= 30;
    const showInjury = isCritical && !_rpgIsCelebrating;

    let animClass = 'rpg-anim-idle';
    if (_rpgIsCelebrating) {
      animClass = 'rpg-anim-celebrate';
    } else if (isCritical) {
      animClass = 'rpg-anim-critical';
    }

    const spriteSrc = (typeof currentUser.rpgSprite === 'string' && currentUser.rpgSprite.trim())
      ? currentUser.rpgSprite.trim()
      : DEFAULT_RPG_SPRITE_URL;

    let box = document.getElementById(RPG_BOX_ID);
    if (!box) {
      box = document.createElement('div');
      box.id = RPG_BOX_ID;
      box.style.cssText = 'width:100%;margin-bottom:12px;box-sizing:border-box;';
    }

    box.innerHTML = `
      <div class="rpg-window-frame">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;border-bottom:1px solid #334155;padding-bottom:6px;">
          <div style="font-size:12px;font-weight:900;letter-spacing:0.4px;color:#f8fafc;">
            ${rpgTxt('RPG PARTNER • ตัวละครคู่ใจ', 'RPG PARTNER')}
          </div>
          <div style="background:#f8fafc;color:#090d16;font-size:11px;font-weight:900;padding:2px 8px;border-radius:6px;">
            Lv.${lv}
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:14px;">
          <div class="rpg-sprite-stage ${isCritical ? 'is-critical' : ''}">
            ${isCritical ? `<div class="rpg-warn-bubble">${rpgTxt('ใกล้ติด F แล้ว!', 'DANGER: NEAR F!')}</div>` : ''}
            <div class="rpg-char-stack ${animClass}">
              <img src="${spriteSrc}" alt="RPG Character" class="rpg-sprite-img" />
              ${showInjury ? INJURY_OVERLAY_SVG : ''}
            </div>
          </div>

          <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:8px;">
            <div>
              <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:800;margin-bottom:3px;color:#fca5a5;">
                <span>HP</span>
                <span>${hp}%</span>
              </div>
              <div class="rpg-stat-bar-track">
                <div style="width:${hp}%;height:100%;background:#ef4444;transition:width 0.25s ease;"></div>
              </div>
            </div>

            <div>
              <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:800;margin-bottom:3px;color:#93c5fd;">
                <span>PTS</span>
                <span>${pts}</span>
              </div>
              <div class="rpg-stat-bar-track">
                <div style="width:${ptsPct}%;height:100%;background:#3b82f6;transition:width 0.25s ease;"></div>
              </div>
            </div>

            ${showInjury ? `<div class="rpg-injury-status">${rpgTxt('🩸 บาดเจ็บ: มีแผลฟกช้ำ & เหงื่อตก', '🩸 Injured: Bruises & Sweat')}</div>` : ''}

            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:2px;">
              <button type="button" onclick="triggerRpgSpriteUpload()" class="rpg-action-btn">
                ${rpgTxt('เปลี่ยนตัวละคร (.png)', 'Change Sprite (.png)')}
              </button>
              <button type="button" onclick="resetRpgCompanionSprite()" class="rpg-action-btn" style="background:#0f172a;color:#cbd5e1;border-color:#64748b;">
                ${rpgTxt('รีเซ็ตชุดเริ่มต้น', 'Reset Default')}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    const widgetBox = document.getElementById('addonWidgetBox');
    const todoAnchor = findTodoListAnchorOnDashboard();

    if (widgetBox && widgetBox.parentElement) {
      if (widgetBox.nextSibling !== box) {
        widgetBox.parentElement.insertBefore(box, widgetBox.nextSibling);
      }
    } else if (todoAnchor && todoAnchor.parentElement) {
      if (todoAnchor.previousSibling !== box) {
        todoAnchor.parentElement.insertBefore(box, todoAnchor);
      }
    } else {
      const dash = document.getElementById('dashboardView') || document.getElementById('appView') || document.body;
      if (dash && box.parentElement !== dash) {
        dash.appendChild(box);
      }
    }
  };

  /* --- Extend / Wrap ฟังก์ชันเดิมโดยไม่แก้ไขโค้ดเก่า --- */
  const _prevBootApp24 = window.bootApp;
  window.bootApp = function() {
    const res = typeof _prevBootApp24 === 'function' ? _prevBootApp24.apply(this, arguments) : undefined;
    setTimeout(() => window.renderRpgCompanionBox(), 360);
    return res;
  };

  const _prevRenderDashboard24 = window.renderDashboard;
  window.renderDashboard = function() {
    const res = typeof _prevRenderDashboard24 === 'function' ? _prevRenderDashboard24.apply(this, arguments) : undefined;
    window.renderRpgCompanionBox();
    return res;
  };

  const _prevRenderAll24 = window.renderAll;
  window.renderAll = function() {
    const res = typeof _prevRenderAll24 === 'function' ? _prevRenderAll24.apply(this, arguments) : undefined;
    window.renderRpgCompanionBox();
    return res;
  };

  const _prevToggleAddonForceLang24 = window.toggleAddonForceLang;
  window.toggleAddonForceLang = function() {
    const res = typeof _prevToggleAddonForceLang24 === 'function'
      ? _prevToggleAddonForceLang24.apply(this, arguments)
      : undefined;
    window.renderRpgCompanionBox();
    return res;
  };

  ['checkInClass', 'confirmClassCheckIn', 'submitTaskProof', 'completeTask', 'toggleTaskDone', 'claimDailyQuestReward'].forEach((fnName) => {
    const prevFn = window[fnName];
    if (typeof prevFn === 'function') {
      window[fnName] = function() {
        const res = prevFn.apply(this, arguments);
        setTimeout(() => window.triggerRpgCompanionCelebrate(), 120);
        return res;
      };
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(() => window.renderRpgCompanionBox(), 250));
  } else {
    setTimeout(() => window.renderRpgCompanionBox(), 250);
  }
})();
/* === 24.2 MULTI-STAGE RPG INJURY POSES & SMOKE VFX (NON-DESTRUCTIVE APPEND) === */
(function enhanceRpgCompanionInjuryPoses() {
  const INJURY_V2_STYLE_ID = 'addonRpgInjuryV2Styles';
  const INJURY_V2_VFX_CLASS = 'rpg-v2-vfx-layer';

  let _testHurtTimer = null;
  let _testHurtPhase = 0; // 0 = off, 1 = impact/clutch, 2 = collapsed/knockout

  function isInjEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function injTxt(th, en) {
    return isInjEn() ? en : th;
  }

  function injectInjuryV2Styles() {
    if (document.getElementById(INJURY_V2_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = INJURY_V2_STYLE_ID;
    style.textContent = `
      @keyframes rpgClutchWobble {
        0%, 100% { transform: translate(0px, 2px) rotate(-5deg) scaleY(0.96); }
        25% { transform: translate(-2px, 3px) rotate(-8deg) scaleY(0.94); }
        50% { transform: translate(2px, 2px) rotate(-3deg) scaleY(0.96); }
        75% { transform: translate(-2px, 4px) rotate(-7deg) scaleY(0.93); }
      }
      @keyframes rpgKnockoutFall {
        0% { transform: translate(0px, 0px) rotate(0deg); }
        35% { transform: translate(-6px, 6px) rotate(-35deg); }
        70% { transform: translate(-12px, 14px) rotate(-86deg); }
        85% { transform: translate(-12px, 12px) rotate(-80deg); }
        100% { transform: translate(-12px, 14px) rotate(-84deg); }
      }
      @keyframes rpgSmokeRise {
        0% { opacity: 0.9; transform: translateY(0px) scale(0.9); }
        60% { opacity: 0.65; transform: translateY(-10px) scale(1.1); }
        100% { opacity: 0; transform: translateY(-20px) scale(1.25); }
      }
      @keyframes rpgHitSparkFlash {
        0%, 100% { opacity: 0.15; transform: scale(0.9); }
        50% { opacity: 1; transform: scale(1.12); }
      }
      .rpg-pose-wounded {
        transform-origin: 50% 88%;
        animation: rpgClutchWobble 0.75s ease-in-out infinite !important;
      }
      .rpg-pose-knockout {
        transform-origin: 48% 86%;
        animation: rpgKnockoutFall 0.65s cubic-bezier(0.22, 1, 0.36, 1) forwards !important;
      }
      .rpg-v2-smoke {
        animation: rpgSmokeRise 1.4s ease-out infinite;
      }
      .rpg-v2-spark {
        animation: rpgHitSparkFlash 0.55s ease-in-out infinite;
      }
    `;
    document.head.appendChild(style);
  }

  function buildInjuryVfxSvg(isKnockout) {
    return `
      <svg class="${INJURY_V2_VFX_CLASS}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" shape-rendering="crispEdges" width="100" height="100" style="position:absolute;inset:0;width:100px;height:100px;pointer-events:none;image-rendering:pixelated;z-index:2;">
        <!-- กลุ่มควันดำแบบ Pixel ลอยขึ้น -->
        <g class="rpg-v2-smoke">
          <rect x="4" y="13" width="2" height="2" fill="#475569"/>
          <rect x="5" y="11" width="2" height="2" fill="#64748b"/>
          <rect x="18" y="14" width="2" height="2" fill="#475569"/>
          <rect x="17" y="12" width="2" height="2" fill="#94a3b8"/>
        </g>
        ${!isKnockout ? `
        <!-- ประกายกระแทกสีแดง-ส้มตอนทรุด -->
        <g class="rpg-v2-spark">
          <rect x="3" y="8" width="1" height="1" fill="#ef4444"/>
          <rect x="2" y="9" width="2" height="1" fill="#f97316"/>
          <rect x="20" y="9" width="2" height="1" fill="#ef4444"/>
          <rect x="21" y="8" width="1" height="1" fill="#fde047"/>
        </g>` : `
        <!-- ดาวมึน / ควันตอนน็อค 0 HP -->
        <g class="rpg-v2-smoke">
          <rect x="10" y="15" width="3" height="1" fill="#cbd5e1"/>
          <rect x="11" y="13" width="2" height="2" fill="#94a3b8"/>
        </g>`}
      </svg>
    `;
  }

  window.previewRpgInjurySequence = function() {
    if (_testHurtTimer) clearTimeout(_testHurtTimer);
    _testHurtPhase = 1;
    if (typeof window.renderRpgCompanionBox === 'function') window.renderRpgCompanionBox();

    _testHurtTimer = setTimeout(() => {
      _testHurtPhase = 2;
      if (typeof window.renderRpgCompanionBox === 'function') window.renderRpgCompanionBox();

      _testHurtTimer = setTimeout(() => {
        _testHurtPhase = 0;
        if (typeof window.renderRpgCompanionBox === 'function') window.renderRpgCompanionBox();
      }, 2200);
    }, 1800);
  };

  function applyEnhancedInjuryVisuals() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    injectInjuryV2Styles();

    const box = document.getElementById('addonRpgCompanionBox');
    if (!box) return;

    const stage = box.querySelector('.rpg-sprite-stage');
    const stack = box.querySelector('.rpg-char-stack');
    if (!stage || !stack) return;

    // ลบ VFX เก่าก่อนอัปเดต
    stack.querySelectorAll('.' + INJURY_V2_VFX_CLASS).forEach((el) => el.remove());
    stack.classList.remove('rpg-pose-wounded', 'rpg-pose-knockout');

    const pts = Number(currentUser.points) || 0;
    const hp = Math.max(0, Math.min(100, Number(currentUser.hp ?? 100)));

    const isTestMode = _testHurtPhase > 0;
    const isKnockout = _testHurtPhase === 2 || (!isTestMode && hp <= 0);
    const isWounded = _testHurtPhase === 1 || (!isTestMode && !isKnockout && (hp <= 30 || pts <= 0));

    if (isKnockout || isWounded) {
      stage.classList.add('is-critical');
      stack.classList.remove('rpg-anim-idle', 'rpg-anim-critical', 'rpg-anim-celebrate');
      stack.classList.add(isKnockout ? 'rpg-pose-knockout' : 'rpg-pose-wounded');
      stack.insertAdjacentHTML('beforeend', buildInjuryVfxSvg(isKnockout));

      let bubble = stage.querySelector('.rpg-warn-bubble');
      if (!bubble) {
        bubble = document.createElement('div');
        bubble.className = 'rpg-warn-bubble';
        stage.insertBefore(bubble, stage.firstChild);
      }
      bubble.textContent = isKnockout
        ? injTxt('0 HP • น็อคแล้ว!', '0 HP • KNOCKED OUT!')
        : injTxt('บาดเจ็บ! ใกล้ติด F!', 'WOUNDED! NEAR F!');

      const statusEl = box.querySelector('.rpg-injury-status');
      if (statusEl) {
        statusEl.textContent = isKnockout
          ? injTxt('💀 หมดสภาพต่อสู้: ล้มนอน & ควันขึ้น (รีบทำเควสฟื้น HP!)', '💀 Knocked Out: Collapsed & Smoking (Complete quests to heal!)')
          : injTxt('🩸 บาดเจ็บ: โอนเอนกุมแผล & ควันขึ้น', '🩸 Wounded: Staggering & Smoking');
      }
    }

    // เพิ่มปุ่ม "ทดลองเจ็บ" ในแถวปุ่มด้านล่าง (ถ้ายังไม่มี)
    const btnRow = box.querySelector('.rpg-action-btn')?.parentElement;
    if (btnRow && !btnRow.querySelector('.rpg-test-hurt-btn')) {
      const testBtn = document.createElement('button');
      testBtn.type = 'button';
      testBtn.className = 'rpg-action-btn rpg-test-hurt-btn';
      testBtn.style.cssText = 'background:#3f1219;color:#fecdd3;border-color:#fb7185;';
      testBtn.textContent = injTxt('ทดลองเจ็บ', 'Test Hurt');
      testBtn.onclick = () => window.previewRpgInjurySequence();
      btnRow.appendChild(testBtn);
    }
  }

  const _prevRenderRpgBox24_2 = window.renderRpgCompanionBox;
  window.renderRpgCompanionBox = function() {
    const res = typeof _prevRenderRpgBox24_2 === 'function' ? _prevRenderRpgBox24_2.apply(this, arguments) : undefined;
    applyEnhancedInjuryVisuals();
    return res;
  };

  setTimeout(applyEnhancedInjuryVisuals, 480);
})();

/* === 24.3 SET CUSTOM SPRITE AS DEFAULT (NON-DESTRUCTIVE APPEND) === */
(function applyCustomSpriteUrl() {
  const CUSTOM_SPRITE_URL = 'https://i.ibb.co/sdc4xpT2/1000012736.png';

  function syncCustomSprite() {
    if (!CUSTOM_SPRITE_URL || CUSTOM_SPRITE_URL.indexOf('https://') !== 0) return;
    if (typeof currentUser !== 'undefined' && currentUser) {
      currentUser.rpgSprite = CUSTOM_SPRITE_URL;
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
    }
    const img = document.querySelector('#addonRpgCompanionBox .rpg-sprite-img');
    if (img) img.src = CUSTOM_SPRITE_URL;
  }

  const _prevResetSprite24_3 = window.resetRpgCompanionSprite;
  window.resetRpgCompanionSprite = function() {
    const res = typeof _prevResetSprite24_3 === 'function' ? _prevResetSprite24_3.apply(this, arguments) : undefined;
    syncCustomSprite();
    return res;
  };

  const _prevRenderRpgBox24_3 = window.renderRpgCompanionBox;
  window.renderRpgCompanionBox = function() {
    const res = typeof _prevRenderRpgBox24_3 === 'function' ? _prevRenderRpgBox24_3.apply(this, arguments) : undefined;
    const img = document.querySelector('#addonRpgCompanionBox .rpg-sprite-img');
    if (img && CUSTOM_SPRITE_URL && CUSTOM_SPRITE_URL.indexOf('https://') === 0) {
      img.src = CUSTOM_SPRITE_URL;
    }
    return res;
  };

  setTimeout(syncCustomSprite, 500);
})();
/* === 24.4 SPRITE MOTION: JUMP & CHEER ON QUEST CLEAR / SLUMP ON QUEST FAIL (NON-DESTRUCTIVE APPEND) === */
(function initRpgSpriteMotion24_4() {
  const SPRITE_URL = 'https://i.ibb.co/sdc4xpT2/1000012736.png';
  const STYLE_ID = 'lf-rpg-sprite-motion-24-4-style';
  let activeState = ''; // 'cheer' | 'slump' | ''
  let cheerTimer = null;

  function injectMotionCss() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #addonRpgCompanionBox .rpg-sprite-img {
        transform-origin: bottom center;
        will-change: transform, filter;
      }
      @keyframes lfSpriteJumpCheer24_4 {
        0%, 100% {
          transform: translateY(0) scale(1, 1) rotate(0deg);
          filter: brightness(1.05);
        }
        15% {
          transform: translateY(2px) scale(1.07, 0.91) rotate(-2deg);
        }
        38% {
          transform: translateY(-16px) scale(0.95, 1.06) rotate(-7deg);
          filter: brightness(1.15);
        }
        52% {
          transform: translateY(-18px) scale(0.95, 1.06) rotate(7deg);
          filter: brightness(1.15);
        }
        75% {
          transform: translateY(0) scale(1.04, 0.95) rotate(0deg);
        }
      }
      @keyframes lfSpriteSlumpFail24_4 {
        0%, 100% {
          transform: translateY(5px) scale(1.05, 0.89) rotate(-3deg);
          filter: brightness(0.72) saturate(0.75);
        }
        50% {
          transform: translateY(6px) scale(1.06, 0.87) rotate(2deg);
          filter: brightness(0.68) saturate(0.7);
        }
      }
      #addonRpgCompanionBox .rpg-sprite-img.lf-motion-cheer-24-4 {
        animation: lfSpriteJumpCheer24_4 0.75s cubic-bezier(0.22, 1, 0.36, 1) 2;
      }
      #addonRpgCompanionBox .rpg-sprite-img.lf-motion-slump-24-4 {
        animation: lfSpriteSlumpFail24_4 1.8s ease-in-out infinite;
      }
    `;
    document.head.appendChild(style);
  }

  function getSpriteImg() {
    return document.querySelector('#addonRpgCompanionBox .rpg-sprite-img');
  }

  function applySpriteMotionState(state) {
    injectMotionCss();
    activeState = state || '';
    const img = getSpriteImg();
    if (!img) return;

    if (SPRITE_URL && (!img.getAttribute('src') || img.getAttribute('src').indexOf('http') !== 0)) {
      img.src = SPRITE_URL;
    }

    img.classList.remove('lf-motion-cheer-24-4', 'lf-motion-slump-24-4');
    void img.offsetWidth; // รีเซ็ตจังหวะแอนิเมชันให้เริ่มใหม่ลื่นๆ

    if (activeState === 'cheer') {
      img.classList.add('lf-motion-cheer-24-4');
    } else if (activeState === 'slump') {
      img.classList.add('lf-motion-slump-24-4');
    }
  }

  function triggerCheerMotion(durationMs) {
    if (cheerTimer) clearTimeout(cheerTimer);
    applySpriteMotionState('cheer');
    cheerTimer = setTimeout(function() {
      cheerTimer = null;
      const shouldSlump = detectQuestFailedOrLowHp();
      applySpriteMotionState(shouldSlump ? 'slump' : '');
    }, durationMs || 1550);
  }

  function detectQuestFailedOrLowHp() {
    try {
      if (typeof currentUser !== 'undefined' && currentUser) {
        if (currentUser.shameTitle || currentUser.isDangerZone) return true;
        if (typeof currentUser.rpgHp === 'number' && currentUser.rpgHp <= 25) return true;
        const qState = currentUser.dailyQuest || currentUser.questState || currentUser.rpgQuest;
        if (qState && (qState.status === 'failed' || qState.overdue || qState.shameActive)) return true;
      }
    } catch (e) {}

    const boxText = (document.querySelector('#addonRpgCompanionBox')?.innerText || '').toLowerCase();
    if (/ล้มเหลว|พลาด|ค้าง|ติดโทษ|failed|overdue|shame/.test(boxText)) return true;
    return false;
  }

  function refreshMotionFromState() {
    if (cheerTimer) {
      applySpriteMotionState('cheer');
      return;
    }
    applySpriteMotionState(detectQuestFailedOrLowHp() ? 'slump' : '');
  }

  function wrapGlobalFn(fnName, onAfter) {
    const prev = window[fnName];
    if (typeof prev !== 'function') return;
    window[fnName] = function() {
      const res = prev.apply(this, arguments);
      try { onAfter.apply(this, arguments); } catch (e) {}
      return res;
    };
  }

  // ครอบฟังก์ชันที่เกี่ยวกับการเรนเดอร์กล่อง ภารกิจสำเร็จ และภารกิจพลาด (ไม่พังหากฟังก์ชันไหนไม่มี)
  wrapGlobalFn('renderRpgCompanionBox', function() {
    if (SPRITE_URL) {
      const img = getSpriteImg();
      if (img) img.src = SPRITE_URL;
    }
    refreshMotionFromState();
  });

  ['claimDailyQuestReward', 'completeDailyQuest', 'finishDailyQuest', 'onQuestSuccess'].forEach(function(name) {
    wrapGlobalFn(name, function() {
      triggerCheerMotion(1600);
    });
  });

  ['failDailyQuest', 'checkOverdueDailyQuest', 'applyQuestPenalty', 'onQuestFail', 'resetRpgCompanionSprite'].forEach(function(name) {
    wrapGlobalFn(name, function() {
      setTimeout(refreshMotionFromState, 120);
    });
  });

  // เผื่อหน้าเว็บอัปเดต DOM ผ่านปุ่มหรือข้อความภารกิจโดยไม่ได้เรียกฟังก์ชันชื่อตรงกัน
  document.addEventListener('click', function(ev) {
    const btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
    if (!btn) return;
    const label = (btn.innerText || '').trim();
    if (/รับรางวัล|ส่งภารกิจ|ทำสำเร็จ|claim|complete/i.test(label)) {
      setTimeout(function() { triggerCheerMotion(1600); }, 180);
    } else if (/ยอมแพ้|ล้มเหลว|fail|give up/i.test(label)) {
      setTimeout(refreshMotionFromState, 180);
    }
  }, true);

  setTimeout(refreshMotionFromState, 650);
})();
/* === 24.5 AUTO BLINK OVERLAY ON RPG SPRITE (NON-DESTRUCTIVE APPEND) === */
(function initRpgSpriteAutoBlink24_5() {
  const STYLE_ID = 'lf-rpg-sprite-blink-24-5-style';
  const WRAP_CLASS = 'lf-sprite-blink-wrap-24-5';
  const EYELID_CLASS = 'lf-sprite-eyelid-24-5';
  let blinkTimer = null;

  function injectBlinkCss() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .${WRAP_CLASS} {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        line-height: 0;
        pointer-events: none;
      }
      .${WRAP_CLASS} > .rpg-sprite-img {
        pointer-events: auto;
      }
      .${EYELID_CLASS} {
        position: absolute;
        left: 28%;
        width: 44%;
        top: 29%;
        height: 0%;
        background: #1b1824;
        border-radius: 2px;
        opacity: 0;
        pointer-events: none;
        transform-origin: top center;
        transition: height 65ms ease-in-out, opacity 65ms ease-in-out;
        z-index: 2;
      }
      .${EYELID_CLASS}.is-blinking {
        height: 8%;
        opacity: 0.92;
      }
    `;
    document.head.appendChild(style);
  }

  function ensureBlinkOverlay() {
    injectBlinkCss();
    const img = document.querySelector('#addonRpgCompanionBox .rpg-sprite-img');
    if (!img || !img.parentNode) return null;

    let wrap = img.closest('.' + WRAP_CLASS);
    if (!wrap) {
      wrap = document.createElement('span');
      wrap.className = WRAP_CLASS;
      img.parentNode.insertBefore(wrap, img);
      wrap.appendChild(img);
    }

    let lid = wrap.querySelector('.' + EYELID_CLASS);
    if (!lid) {
      lid = document.createElement('span');
      lid.className = EYELID_CLASS;
      lid.setAttribute('aria-hidden', 'true');
      wrap.appendChild(lid);
    }
    return lid;
  }

  function runSingleBlink() {
    const lid = ensureBlinkOverlay();
    if (!lid) return;
    lid.classList.remove('is-blinking');
    void lid.offsetWidth;
    lid.classList.add('is-blinking');
    setTimeout(function() {
      if (lid) lid.classList.remove('is-blinking');
    }, 150);
  }

  function scheduleNextBlink() {
    if (blinkTimer) clearTimeout(blinkTimer);
    const delay = 2600 + Math.floor(Math.random() * 2400); // กระพริบทุก ~2.6 - 5 วินาที
    blinkTimer = setTimeout(function() {
      runSingleBlink();
      scheduleNextBlink();
    }, delay);
  }

  const _prevRender24_5 = window.renderRpgCompanionBox;
  window.renderRpgCompanionBox = function() {
    const res = typeof _prevRender24_5 === 'function' ? _prevRender24_5.apply(this, arguments) : undefined;
    try { ensureBlinkOverlay(); } catch (e) {}
    return res;
  };

  setTimeout(function() {
    ensureBlinkOverlay();
    scheduleNextBlink();
  }, 700);
})();
/* === 24.6 ROAST/CHEER BUBBLES, PERIODIC BANTER & CUSTOM PARTNER NAME (NON-DESTRUCTIVE APPEND) === */
(function initRpgCompanionBanterAndPartner24_6() {
  const STYLE_ID = 'lf-rpg-banter-24-6-style';
  const BUBBLE_ID = 'lf-rpg-speech-bubble-24-6';
  const PARTNER_BAR_ID = 'lf-rpg-partner-bar-24-6';
  const STORAGE_KEY_PREFIX = 'lf_partner_name_24_6_';

  const ROAST_LINES = [
    '{partner} เห็นแล้วนะเนี่ย ทำผิดกฎอีกแล้วเหรอ หัดเกรงใจแต้มบ้างสิ!',
    'แต้มร่วงอีกแล้วจ้า {partner} สงสัยต้องทบทวนวินัยกันใหม่ยาวๆ แล้วมั้ง',
    'โอ้โห พลาดอีกจนได้นะ {partner} สภาพแบบนี้จะรอดถึงสิ้นวันไหมเนี่ย',
    'ทำผิดกฎซ้ำแบบนี้ {partner} คงส่ายหัวรอแล้วล่ะ รีบแก้ตัวด่วน!'
  ];

  const CHEER_LINES = [
    'เยี่ยมเลย! ได้แต้มเพิ่มแล้ว เดี๋ยวเอาไปอวด {partner} ได้เลยนะเนี่ย',
    'มาถูกทางแล้ว! แต้มขึ้นแบบนี้ {partner} ต้องภูมิใจแน่ๆ...มั้งนะ',
    'เก่งเกินคาดแฮะ รักษามาตรฐานนี้ไว้ก่อน {partner} จะจับผิดทัน!',
    'บวกแต้มเข้ากระเป๋าแล้วจ้า ฟอร์มดีแบบนี้ขอให้ยาวไปจนถึง {partner} ชม!'
  ];

  const IDLE_BANTER_LINES = [
    'นั่งเฝ้าอยู่ตรงนี้นะ ไม่ได้เหม่อ...แค่กำลังคิดอยู่ว่า {partner} จะเข้ามาดูเมื่อไหร่',
    'เปิดแอปค้างไว้แบบนี้ แปลว่าตั้งใจทำงาน หรือแค่อยากคุยกับ {partner} กันแน่?',
    'ระบบพร้อมทำงาน แต่คนถือเครื่องพร้อมหรือยัง เดี๋ยว {partner} มาตรวจการบ้านนะ',
    'วันนี้อากาศดีเหมาะกับการไม่ทำผิดกฎนะ...ว่าแต่ {partner} กินอะไรหรือยัง?',
    'ถ้าแต้มนิ่งนานเกินไป ระวัง {partner} จะหาว่าเราอู้งานนะ!'
  ];

  let lastPoints = null;
  let lastFailFlag = false;
  let idleTimer = null;
  let hideTimer = null;
  let lastShownAt = 0;

  function getCurrentUserSafe() {
    try {
      if (typeof currentUser !== 'undefined' && currentUser && typeof currentUser === 'object') {
        return currentUser;
      }
    } catch (e) {}
    try {
      if (window.currentUser && typeof window.currentUser === 'object') {
        return window.currentUser;
      }
    } catch (e) {}
    return null;
  }

  function getPartnerStorageKey() {
    const u = getCurrentUserSafe();
    const uid = u && (u.id || u.uid || u.username || u.name);
    return STORAGE_KEY_PREFIX + (uid ? String(uid) : 'default');
  }

  function getPartnerName() {
    const u = getCurrentUserSafe();
    if (u && typeof u.partnerName === 'string' && u.partnerName.trim()) {
      return u.partnerName.trim();
    }
    try {
      const saved = localStorage.getItem(getPartnerStorageKey());
      if (saved && saved.trim()) return saved.trim();
    } catch (e) {}
    return 'พาร์ทเนอร์';
  }

  function setPartnerName(rawName) {
    const clean = String(rawName || '').trim().slice(0, 24) || 'พาร์ทเนอร์';
    try {
      localStorage.setItem(getPartnerStorageKey(), clean);
    } catch (e) {}
    const u = getCurrentUserSafe();
    if (u) {
      u.partnerName = clean;
      if (typeof window.saveCurrentUser === 'function') {
        try { window.saveCurrentUser(); } catch (e) {}
      }
    }
    syncPartnerInput();
    showBubble('เปลี่ยนชื่อพาร์ทเนอร์เป็น "' + clean + '" แล้วนะ!', 'cheer', 3200, true);
  }

  function formatMsg(tpl) {
    return String(tpl || '').replace(/\{partner\}/g, getPartnerName());
  }

  function pickOne(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${BUBBLE_ID} {
        margin-top: 8px;
        padding: 9px 12px;
        border-radius: 10px;
        font-size: 12.5px;
        line-height: 1.45;
        background: rgba(23, 34, 56, 0.96);
        color: #dbeafe;
        border: 1px solid rgba(147, 197, 253, 0.45);
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.24);
        opacity: 0;
        transform: translateY(4px);
        transition: opacity 0.2s ease, transform 0.2s ease;
        display: none;
        word-break: break-word;
      }
      #${BUBBLE_ID}.is-open {
        display: block;
        opacity: 1;
        transform: translateY(0);
      }
      #${BUBBLE_ID}.tone-roast {
        background: rgba(69, 19, 26, 0.96);
        color: #fecaca;
        border-color: rgba(248, 113, 113, 0.65);
      }
      #${BUBBLE_ID}.tone-cheer {
        background: rgba(16, 52, 34, 0.96);
        color: #bbf7d0;
        border-color: rgba(74, 222, 128, 0.65);
      }
      #${BUBBLE_ID}.tone-banter {
        background: rgba(23, 34, 56, 0.96);
        color: #dbeafe;
        border-color: rgba(147, 197, 253, 0.5);
      }
      #${PARTNER_BAR_ID} {
        margin-top: 8px;
        padding-top: 8px;
        border-top: 1px dashed rgba(148, 163, 184, 0.25);
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
        font-size: 12px;
      }
      #${PARTNER_BAR_ID} .lf-p-lbl-24-6 {
        opacity: 0.9;
        white-space: nowrap;
      }
      #${PARTNER_BAR_ID} .lf-p-inp-24-6 {
        flex: 1 1 110px;
        min-width: 88px;
        padding: 5px 8px;
        border-radius: 7px;
        border: 1px solid rgba(148, 163, 184, 0.4);
        background: rgba(15, 23, 42, 0.72);
        color: #f8fafc;
        font-size: 12px;
      }
      #${PARTNER_BAR_ID} .lf-p-btn-24-6 {
        padding: 5px 10px;
        border-radius: 7px;
        border: 1px solid rgba(96, 165, 250, 0.55);
        background: #2563eb;
        color: #ffffff;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
      }
      #${PARTNER_BAR_ID} .lf-p-test-24-6 {
        padding: 5px 8px;
        border-radius: 7px;
        border: 1px solid rgba(148, 163, 184, 0.35);
        background: rgba(30, 41, 59, 0.85);
        color: #e2e8f0;
        font-size: 11px;
        cursor: pointer;
        white-space: nowrap;
      }
    `;
    document.head.appendChild(style);
  }

  function findTargetHost() {
    const companionBox = document.querySelector('#addonRpgCompanionBox');
    if (companionBox) return companionBox;
    const fallback = document.querySelector('main, .container, #app, body');
    return fallback || document.body;
  }

  function ensureUI() {
    injectStyles();
    const host = findTargetHost();
    if (!host) return null;

    let bubble = document.getElementById(BUBBLE_ID);
    if (!bubble) {
      bubble = document.createElement('div');
      bubble.id = BUBBLE_ID;
      bubble.setAttribute('role', 'status');
      bubble.setAttribute('aria-live', 'polite');
    }
    if (bubble.parentElement !== host) {
      host.appendChild(bubble);
    }

    let bar = document.getElementById(PARTNER_BAR_ID);
    if (!bar) {
      bar = document.createElement('div');
      bar.id = PARTNER_BAR_ID;
      bar.innerHTML =
        '<span class="lf-p-lbl-24-6">พาร์ทเนอร์:</span>' +
        '<input type="text" class="lf-p-inp-24-6" maxlength="24" placeholder="ชื่อพาร์ทเนอร์..." aria-label="ชื่อพาร์ทเนอร์">' +
        '<button type="button" class="lf-p-btn-24-6">บันทึก</button>' +
        '<button type="button" class="lf-p-test-24-6" data-act="banter">คำกวน</button>' +
        '<button type="button" class="lf-p-test-24-6" data-act="cheer">เชียร์</button>' +
        '<button type="button" class="lf-p-test-24-6" data-act="roast">บ่น</button>';

      const input = bar.querySelector('.lf-p-inp-24-6');
      const saveBtn = bar.querySelector('.lf-p-btn-24-6');
      const commit = function() { setPartnerName(input.value); };

      saveBtn.addEventListener('click', commit);
      input.addEventListener('keydown', function(ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          commit();
        }
      });

      bar.addEventListener('click', function(ev) {
        const actBtn = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null;
        if (!actBtn) return;
        const act = actBtn.getAttribute('data-act');
        if (act === 'banter') showBubble(formatMsg(pickOne(IDLE_BANTER_LINES)), 'banter', 4200, true);
        if (act === 'cheer') fireCheer();
        if (act === 'roast') fireRoast();
      });
    }
    if (bar.parentElement !== host) {
      host.appendChild(bar);
    }

    syncPartnerInput();
    return { host, bubble, bar };
  }

  function syncPartnerInput() {
    const input = document.querySelector('#' + PARTNER_BAR_ID + ' .lf-p-inp-24-6');
    if (input && document.activeElement !== input) {
      input.value = getPartnerName();
    }
  }

  function showBubble(text, tone, durationMs, force) {
    const now = Date.now();
    if (!force && now - lastShownAt < 800) return;
    lastShownAt = now;

    const ui = ensureUI();
    if (!ui || !ui.bubble) return;

    const bubble = ui.bubble;
    bubble.textContent = text;
    bubble.classList.remove('tone-roast', 'tone-cheer', 'tone-banter');
    bubble.classList.add('tone-' + (tone || 'banter'), 'is-open');

    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(function() {
      bubble.classList.remove('is-open');
    }, durationMs || 4200);
  }

  function applySpritePose(mode) {
    const img = document.querySelector('#addonRpgCompanionBox .rpg-sprite-img');
    if (!img) return;
    if (mode === 'cheer') {
      img.classList.remove('lf-motion-slump-24-4', 'lf-motion-cheer-24-4');
      void img.offsetWidth;
      img.classList.add('lf-motion-cheer-24-4');
    } else if (mode === 'roast') {
      img.classList.remove('lf-motion-cheer-24-4');
      img.classList.add('lf-motion-slump-24-4');
    }
  }

  function fireCheer(customText) {
    showBubble(customText || formatMsg(pickOne(CHEER_LINES)), 'cheer', 4200, false);
    applySpritePose('cheer');
  }

  function fireRoast(customText) {
    showBubble(customText || formatMsg(pickOne(ROAST_LINES)), 'roast', 4600, false);
    applySpritePose('roast');
  }

  function readPoints() {
    const u = getCurrentUserSafe();
    if (!u) return null;
    const keys = ['points', 'score', 'rpgPoints', 'pts', 'totalPoints', 'exp'];
    for (let i = 0; i < keys.length; i++) {
      const val = u[keys[i]];
      if (typeof val === 'number' && !isNaN(val)) return val;
    }
    return null;
  }

  function readFailState() {
    const u = getCurrentUserSafe();
    if (u && (u.shameTitle || u.isDangerZone)) return true;
    const q = u && (u.dailyQuest || u.questState || u.rpgQuest);
    if (q && (q.status === 'failed' || q.overdue || q.shameActive)) return true;
    const box = document.querySelector('#addonRpgCompanionBox');
    const txt = (box ? box.innerText : '') || '';
    return /ล้มเหลว|ทำผิดกฎ|ผิดกฎ|ค้าง|ติดโทษ|failed|overdue|shame/i.test(txt);
  }

  function pollChanges() {
    ensureUI();
    const pts = readPoints();
    if (pts !== null) {
      if (lastPoints === null) {
        lastPoints = pts;
      } else if (pts > lastPoints) {
        lastPoints = pts;
        fireCheer();
      } else if (pts < lastPoints) {
        lastPoints = pts;
        fireRoast();
      }
    }

    const failedNow = readFailState();
    if (failedNow && !lastFailFlag) {
      fireRoast();
    }
    lastFailFlag = failedNow;
  }

  function scheduleIdleBanter() {
    if (idleTimer) clearTimeout(idleTimer);
    const delay = 20000 + Math.floor(Math.random() * 15000); // เด้งเป็นระยะทุก ~20 - 35 วินาทีตอนเปิดแอป
    idleTimer = setTimeout(function() {
      if (!document.hidden) {
        const b = document.getElementById(BUBBLE_ID);
        if (!b || !b.classList.contains('is-open')) {
          showBubble(formatMsg(pickOne(IDLE_BANTER_LINES)), 'banter', 4200, false);
        }
      }
      scheduleIdleBanter();
    }, delay);
  }

  function wrapFn(name, afterFn) {
    const prev = window[name];
    if (typeof prev !== 'function') return;
    window[name] = function() {
      const res = prev.apply(this, arguments);
      try { afterFn.apply(this, arguments); } catch (e) {}
      return res;
    };
  }

  [
    'renderRpgCompanionBox', 'renderAll', 'saveCurrentUser',
    'claimDailyQuestReward', 'completeDailyQuest', 'finishDailyQuest', 'onQuestSuccess',
    'failDailyQuest', 'checkOverdueDailyQuest', 'applyQuestPenalty', 'onQuestFail', 'deductPoints', 'addPoints'
  ].forEach(function(fn) {
    wrapFn(fn, function() {
      setTimeout(pollChanges, 80);
    });
  });

  if (typeof MutationObserver !== 'undefined' && document.body) {
    const observer = new MutationObserver(function() {
      ensureUI();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  document.addEventListener('visibilitychange', function() {
    if (!document.hidden) {
      pollChanges();
      scheduleIdleBanter();
    }
  });

  setInterval(pollChanges, 2000);

  window.__lf24_6 = {
    setPartnerName: setPartnerName,
    getPartnerName: getPartnerName,
    cheer: fireCheer,
    roast: fireRoast,
    banter: function() { showBubble(formatMsg(pickOne(IDLE_BANTER_LINES)), 'banter', 4200, true); }
  };

  setTimeout(function() {
    ensureUI();
    lastPoints = readPoints();
    lastFailFlag = readFailState();
    scheduleIdleBanter();
  }, 400);
})();
/* === 24.7 CLEAN AUTO BANTER, HEADER PARTNER NAME & SETTINGS INPUT (NON-DESTRUCTIVE APPEND) === */
(function initRpgPartnerAutoAndSettings24_7() {
  const STYLE_ID = 'lf-rpg-partner-24-7-style';
  const SETTINGS_CARD_ID = 'lf-rpg-partner-settings-card-24-7';
  const BUBBLE_ID = 'lf-rpg-speech-bubble-24-6';

  const AUTO_ROASTS = [
    '{partner} เห็นแล้วนะเนี่ย ทำผิดกฎ/โดนหักแต้มอีกแล้วเหรอ หัดเกรงใจแต้มบ้างสิ!',
    'แต้มร่วงอีกแล้วจ้า {partner} สงสัยต้องให้ทบทวนวินัยกันใหม่ยาวๆ แล้วมั้ง',
    'โอ้โห พลาดอีกจนได้นะ {partner} สภาพแบบนี้จะรอดถึงสิ้นวันไหมเนี่ย',
    'ทำผิดกฎซ้ำแบบนี้ {partner} คงส่ายหัวรอแล้วล่ะ รีบแก้ตัวด่วน!'
  ];

  const AUTO_CHEERS = [
    'เยี่ยมเลย! ได้แต้มเพิ่มแล้ว เดี๋ยวเอาไปอวด {partner} ได้เลยนะเนี่ย',
    'มาถูกทางแล้ว! แต้มขึ้นแบบนี้ {partner} ต้องภูมิใจแน่ๆ...มั้งนะ',
    'เก่งเกินคาดแฮะ รักษามาตรฐานนี้ไว้ก่อน {partner} จะจับผิดทัน!',
    'บวกแต้มเข้ากระเป๋าแล้วจ้า ฟอร์มดีแบบนี้ขอให้ยาวไปจนถึง {partner} ชม!'
  ];

  const AUTO_IDLE = [
    'นั่งเฝ้าอยู่ตรงนี้นะ ไม่ได้เหม่อ...แค่กำลังคิดอยู่ว่า {partner} จะเข้ามาดูเมื่อไหร่',
    'เปิดแอปค้างไว้แบบนี้ แปลว่าตั้งใจเรียน หรือแค่อยากคุยกับ {partner} กันแน่?',
    'ระบบพร้อมทำงาน แต่คนถือเครื่องพร้อมหรือยัง เดี๋ยว {partner} มาตรวจการบ้านนะ',
    'วันนี้อากาศดีเหมาะกับการไม่ทำผิดกฎนะ...ว่าแต่ {partner} กินอะไรหรือยัง?',
    'ถ้าแต้มนิ่งนานเกินไป ระวัง {partner} จะหาว่าเราอู้งานนะ!'
  ];

  let lastPtsSnapshot = null;
  let lastHpSnapshot = null;
  let autoLoopTimer = null;
  let lastAutoEventAt = 0;

  function getUserObj() {
    try {
      if (typeof currentUser !== 'undefined' && currentUser) return currentUser;
      if (window.currentUser) return window.currentUser;
    } catch (e) {}
    return null;
  }

  function getStoredPartnerName() {
    const u = getUserObj();
    if (u && typeof u.partnerName === 'string' && u.partnerName.trim()) {
      return u.partnerName.trim();
    }
    try {
      const uid = u && (u.id || u.uid || u.username || u.name);
      const key = 'lf_partner_name_24_6_' + (uid ? String(uid) : 'default');
      const saved = localStorage.getItem(key);
      if (saved && saved.trim()) return saved.trim();
    } catch (e) {}
    return 'RPG PARTNER';
  }

  function savePartnerNameEverywhere(rawName) {
    const clean = String(rawName || '').trim().slice(0, 24) || 'RPG PARTNER';
    const u = getUserObj();
    try {
      const uid = u && (u.id || u.uid || u.username || u.name);
      const key = 'lf_partner_name_24_6_' + (uid ? String(uid) : 'default');
      localStorage.setItem(key, clean);
    } catch (e) {}
    if (u) {
      u.partnerName = clean;
      if (typeof window.saveCurrentUser === 'function') {
        try { window.saveCurrentUser(); } catch (e) {}
      }
    }
    replaceHeaderPartnerName();
    syncSettingsInput();
    triggerAutoSpeech('เปลี่ยนชื่อพาร์ทเนอร์เป็น "' + clean + '" เรียบร้อยแล้วนะ!', 'cheer', true);
  }

  function injectCleanCss() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      /* ซ่อนแถบปุ่มเทสต์เดิมจากหน้าหลัก 24.6 */
      #lf-rpg-partner-bar-24-6 {
        display: none !important;
      }
      /* จัดตำแหน่งกล่องคำพูดให้ลอยสวยๆ ในกล่องตัวละคร */
      #${BUBBLE_ID} {
        margin-top: 10px !important;
        margin-bottom: 2px !important;
        font-weight: 500;
      }
      /* กล่องตั้งชื่อพาร์ทเนอร์ในหน้าตั้งค่า */
      #${SETTINGS_CARD_ID} {
        margin-top: 12px;
        margin-bottom: 12px;
        padding: 12px;
        border-radius: 12px;
        background: rgba(15, 23, 42, 0.75);
        border: 1px solid rgba(148, 163, 184, 0.25);
        color: #f8fafc;
      }
      #${SETTINGS_CARD_ID} .lf-set-title-24-7 {
        font-size: 13px;
        font-weight: 700;
        margin-bottom: 6px;
        color: #93c5fd;
      }
      #${SETTINGS_CARD_ID} .lf-set-row-24-7 {
        display: flex;
        gap: 8px;
        align-items: center;
      }
      #${SETTINGS_CARD_ID} .lf-set-inp-24-7 {
        flex: 1;
        min-width: 0;
        padding: 8px 10px;
        border-radius: 8px;
        border: 1px solid rgba(148, 163, 184, 0.35);
        background: rgba(2, 6, 23, 0.75);
        color: #ffffff;
        font-size: 13px;
      }
      #${SETTINGS_CARD_ID} .lf-set-save-24-7 {
        padding: 8px 14px;
        border-radius: 8px;
        border: none;
        background: #2563eb;
        color: #ffffff;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
      }
    `;
    document.head.appendChild(style);
  }

  /* 1. แทนที่คำว่า RPG PARTNER ในกล่องตัวละครด้วยชื่อพาร์ทเนอร์ */
  function replaceHeaderPartnerName() {
    const box = document.querySelector('#addonRpgCompanionBox');
    if (!box) return;
    const pName = getStoredPartnerName();
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, null, false);
    let node;
    while ((node = walker.nextNode())) {
      const val = node.nodeValue || '';
      if (val.indexOf('RPG PARTNER') !== -1) {
        node.nodeValue = val.replace('RPG PARTNER', pName);
      } else if (node.parentElement && node.parentElement.dataset && node.parentElement.dataset.lfPartnerTitle === '1') {
        const suffix = val.indexOf('•') !== -1 ? val.slice(val.indexOf('•')) : ' • ตัวละครคู่ใจ';
        node.nodeValue = pName + ' ' + suffix.trim();
      }
      if (val.indexOf('ตัวละครคู่ใจ') !== -1 && node.parentElement) {
        node.parentElement.dataset.lfPartnerTitle = '1';
      }
    }
  }

  /* 2. แทรกช่องเปลี่ยนชื่อพาร์ทเนอร์ในหน้าตั้งค่า / Modal ตั้งค่า */
  function injectSettingsPartnerField() {
    injectCleanCss();
    if (document.getElementById(SETTINGS_CARD_ID)) {
      syncSettingsInput();
      return;
    }

    // ค้นหาหน้าตั้งค่าหรือ modal ที่เปิดอยู่หรือมีอยู่แล้ว
    const candidates = Array.from(document.querySelectorAll(
      '#settingsModal, #settingModal, #profileModal, #userSettingsModal, [id*="setting" i], [id*="Setting"], .modal-content, .settings-section'
    ));

    let targetContainer = null;
    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (!el || el.id === 'addonRpgCompanionBox') continue;
      const txt = (el.innerText || '');
      if (/ตั้งค่า|เสียงเตือน|โปรไฟล์|Settings|Profile|Theme/i.test(txt)) {
        targetContainer = el;
        break;
      }
    }

    if (!targetContainer) return;

    const card = document.createElement('div');
    card.id = SETTINGS_CARD_ID;
    card.innerHTML =
      '<div class="lf-set-title-24-7">ชื่อพาร์ทเนอร์คู่ใจ (แสดงแทน RPG PARTNER)</div>' +
      '<div class="lf-set-row-24-7">' +
        '<input type="text" class="lf-set-inp-24-7" maxlength="24" placeholder="ตั้งชื่อพาร์ทเนอร์..." aria-label="ชื่อพาร์ทเนอร์">' +
        '<button type="button" class="lf-set-save-24-7">บันทึกชื่อ</button>' +
      '</div>';

    const inp = card.querySelector('.lf-set-inp-24-7');
    const btn = card.querySelector('.lf-set-save-24-7');
    const doSave = function() { savePartnerNameEverywhere(inp.value); };

    btn.addEventListener('click', doSave);
    inp.addEventListener('keydown', function(e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        doSave();
      }
    });

    targetContainer.appendChild(card);
    syncSettingsInput();
  }

  function syncSettingsInput() {
    const inp = document.querySelector('#' + SETTINGS_CARD_ID + ' .lf-set-inp-24-7');
    if (inp && document.activeElement !== inp) {
      const cur = getStoredPartnerName();
      inp.value = cur === 'RPG PARTNER' ? '' : cur;
    }
  }

  /* 3. ระบบเด้งคำพูดอัตโนมัติ (เชียร์ / บ่น / กวนเป็นระยะ) */
  function formatPartnerLine(tpl) {
    const pName = getStoredPartnerName();
    const displayPartner = pName === 'RPG PARTNER' ? 'พาร์ทเนอร์' : pName;
    return String(tpl || '').replace(/\{partner\}/g, displayPartner);
  }

  function pickRand(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function triggerAutoSpeech(text, tone, force) {
    const now = Date.now();
    if (!force && now - lastAutoEventAt < 1200) return;
    lastAutoEventAt = now;

    if (window.__lf24_6) {
      if (tone === 'cheer' && typeof window.__lf24_6.cheer === 'function') {
        window.__lf24_6.cheer(text);
        return;
      }
      if (tone === 'roast' && typeof window.__lf24_6.roast === 'function') {
        window.__lf24_6.roast(text);
        return;
      }
    }

    const bubble = document.getElementById(BUBBLE_ID);
    if (!bubble) return;
    bubble.textContent = text;
    bubble.classList.remove('tone-roast', 'tone-cheer', 'tone-banter');
    bubble.classList.add('tone-' + (tone || 'banter'), 'is-open');
    setTimeout(function() {
      bubble.classList.remove('is-open');
    }, 4500);
  }

  function getLivePoints() {
    const u = getUserObj();
    if (u) {
      const keys = ['points', 'score', 'rpgPoints', 'pts', 'totalPoints'];
      for (let i = 0; i < keys.length; i++) {
        if (typeof u[keys[i]] === 'number' && !isNaN(u[keys[i]])) return u[keys[i]];
      }
    }
    // สำรอง: อ่านตัวเลข pts จากแถบมุมขวาบนในหน้าจอ
    const topBadge = document.querySelector('#topRightPts, .pts-badge, [id*="Pts"]');
    if (topBadge) {
      const m = (topBadge.innerText || '').match(/(-?\d+)/);
      if (m) return parseInt(m[1], 10);
    }
    return null;
  }

  function getLiveHp() {
    const u = getUserObj();
    if (u && typeof u.rpgHp === 'number') return u.rpgHp;
    return null;
  }

  function checkAutoStatusChanges() {
    replaceHeaderPartnerName();
    injectSettingsPartnerField();

    const curPts = getLivePoints();
    if (curPts !== null) {
      if (lastPtsSnapshot === null) {
        lastPtsSnapshot = curPts;
      } else if (curPts > lastPtsSnapshot) {
        lastPtsSnapshot = curPts;
        triggerAutoSpeech(formatPartnerLine(pickRand(AUTO_CHEERS)), 'cheer', false);
      } else if (curPts < lastPtsSnapshot) {
        lastPtsSnapshot = curPts;
        triggerAutoSpeech(formatPartnerLine(pickRand(AUTO_ROASTS)), 'roast', false);
      }
    }

    const curHp = getLiveHp();
    if (curHp !== null) {
      if (lastHpSnapshot !== null && curHp < lastHpSnapshot) {
        triggerAutoSpeech(formatPartnerLine(pickRand(AUTO_ROASTS)), 'roast', false);
      }
      lastHpSnapshot = curHp;
    }
  }

  function startPeriodicIdleTalk() {
    if (autoLoopTimer) clearTimeout(autoLoopTimer);
    const nextMs = 18000 + Math.floor(Math.random() * 12000); // เด้งอัตโนมัติทุก 18-30 วิขณะเปิดแอป
    autoLoopTimer = setTimeout(function() {
      if (!document.hidden) {
        const bubble = document.getElementById(BUBBLE_ID);
        if (!bubble || !bubble.classList.contains('is-open')) {
          triggerAutoSpeech(formatPartnerLine(pickRand(AUTO_IDLE)), 'banter', false);
        }
      }
      startPeriodicIdleTalk();
    }, nextMs);
  }

  // ดักปุ่มในหน้าหลัก (เช่น เข้าเรียน +5 / ขาดเรียน / เช็คชื่อ / ทดลองเจ็บ) ให้ตอบสนองทันทีอัตโนมัติ
  document.addEventListener('click', function(ev) {
    const btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
    if (!btn) return;
    const label = (btn.innerText || '').trim();
    if (/เข้าเรียน|เช็คชื่อ|เสร็จแล้ว|รับรางวัล|ส่งภารกิจ|\+\d+/.test(label)) {
      setTimeout(function() {
        triggerAutoSpeech(formatPartnerLine(pickRand(AUTO_CHEERS)), 'cheer', false);
      }, 220);
    } else if (/ขาดเรียน|ทดลองเจ็บ|ยอมแพ้|ล้มเหลว|หัก\s*-?\d+/.test(label)) {
      setTimeout(function() {
        triggerAutoSpeech(formatPartnerLine(pickRand(AUTO_ROASTS)), 'roast', false);
      }, 220);
    }
    setTimeout(injectSettingsPartnerField, 180);
  }, true);

  const _prevRender24_7 = window.renderRpgCompanionBox;
  window.renderRpgCompanionBox = function() {
    const res = typeof _prevRender24_7 === 'function' ? _prevRender24_7.apply(this, arguments) : undefined;
    try { replaceHeaderPartnerName(); } catch (e) {}
    return res;
  };

  if (typeof MutationObserver !== 'undefined' && document.body) {
    const obs = new MutationObserver(function() {
      replaceHeaderPartnerName();
      injectSettingsPartnerField();
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  setInterval(checkAutoStatusChanges, 1500);

  setTimeout(function() {
    injectCleanCss();
    replaceHeaderPartnerName();
    injectSettingsPartnerField();
    lastPtsSnapshot = getLivePoints();
    lastHpSnapshot = getLiveHp();
    // เด้งทักทายรอบแรกหลังเปิดหน้าเว็บ ~3.5 วินาทีอัตโนมัติ
    setTimeout(function() {
      if (!document.hidden) {
        triggerAutoSpeech(formatPartnerLine(pickRand(AUTO_IDLE)), 'banter', false);
      }
    }, 3500);
    startPeriodicIdleTalk();
  }, 500);
})();
/* === 25 MOVE PARTNER NAME SETTING INTO SYSTEM SETTINGS PAGE (NON-DESTRUCTIVE APPEND) === */
(function movePartnerNameToSystemSettings25() {
  const STYLE_ID = 'lf-partner-sys-settings-25-style';
  const CARD_ID = 'lf-partner-sys-settings-card-25';
  const LEGACY_CARD_ID = 'lf-rpg-partner-settings-card-24-7';

  function getUserSafe() {
    try {
      if (typeof currentUser !== 'undefined' && currentUser && typeof currentUser === 'object') return currentUser;
      if (window.currentUser && typeof window.currentUser === 'object') return window.currentUser;
    } catch (e) {}
    return null;
  }

  function getStorageKey() {
    const u = getUserSafe();
    const uid = u && (u.id || u.uid || u.username || u.name);
    return 'lf_partner_name_24_6_' + (uid ? String(uid) : 'default');
  }

  function readPartnerName() {
    const u = getUserSafe();
    if (u && typeof u.partnerName === 'string' && u.partnerName.trim()) {
      return u.partnerName.trim();
    }
    try {
      const val = localStorage.getItem(getStorageKey());
      if (val && val.trim()) return val.trim();
    } catch (e) {}
    return '';
  }

  function applyPartnerName(rawName, showFeedback) {
    const trimmed = String(rawName || '').trim().slice(0, 24);
    const finalName = trimmed || 'RPG PARTNER';
    const u = getUserSafe();

    try {
      if (trimmed) {
        localStorage.setItem(getStorageKey(), trimmed);
      } else {
        localStorage.removeItem(getStorageKey());
      }
    } catch (e) {}

    if (u) {
      u.partnerName = trimmed;
      if (typeof window.saveCurrentUser === 'function') {
        try { window.saveCurrentUser(); } catch (e) {}
      }
    }

    updateCompanionHeaderName(finalName);
    syncInputField();

    if (showFeedback && window.__lf24_6 && typeof window.__lf24_6.cheer === 'function') {
      const displayForMsg = trimmed || 'พาร์ทเนอร์';
      window.__lf24_6.cheer('อัปเดตชื่อพาร์ทเนอร์เป็น "' + displayForMsg + '" ในตั้งค่าระบบแล้วนะ!');
    }
  }

  function updateCompanionHeaderName(nameOverride) {
    const box = document.querySelector('#addonRpgCompanionBox');
    if (!box) return;
    const pName = nameOverride || readPartnerName() || 'RPG PARTNER';
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, null, false);
    let node;
    while ((node = walker.nextNode())) {
      const txt = node.nodeValue || '';
      if (txt.indexOf('RPG PARTNER') !== -1) {
        node.nodeValue = txt.replace('RPG PARTNER', pName);
      } else if (node.parentElement && node.parentElement.dataset && node.parentElement.dataset.lfPartnerHeader === '1') {
        const idx = txt.indexOf('•');
        const tail = idx !== -1 ? txt.slice(idx) : '• ตัวละครคู่ใจ';
        node.nodeValue = pName + ' ' + tail.trim();
      }
      if (txt.indexOf('ตัวละครคู่ใจ') !== -1 && node.parentElement) {
        node.parentElement.dataset.lfPartnerHeader = '1';
      }
    }
  }

  function injectStyle25() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      /* ลบการ์ดพาร์ทเนอร์ที่เคยหลุดไปอยู่ในเมนูดรอปดาวน์/ที่อื่น */
      #${LEGACY_CARD_ID} {
        display: none !important;
      }
      #${CARD_ID} {
        margin-top: 12px;
        margin-bottom: 12px;
        padding: 12px;
        border-radius: 10px;
        background: rgba(15, 23, 42, 0.72);
        border: 1px solid rgba(148, 163, 184, 0.25);
      }
      #${CARD_ID} .lf-25-label {
        display: block;
        font-size: 13px;
        font-weight: 600;
        color: #e2e8f0;
        margin-bottom: 6px;
      }
      #${CARD_ID} .lf-25-hint {
        display: block;
        font-size: 11.5px;
        color: #94a3b8;
        margin-top: 5px;
      }
      #${CARD_ID} .lf-25-input {
        width: 100%;
        box-sizing: border-box;
        padding: 9px 11px;
        border-radius: 8px;
        border: 1px solid rgba(148, 163, 184, 0.35);
        background: rgba(2, 6, 23, 0.8);
        color: #ffffff;
        font-size: 13.5px;
      }
    `;
    document.head.appendChild(style);
  }

  function findSystemSettingsContainer() {
    // หาหัวข้อ "ตั้งค่าระบบ (Settings)" หรือฟอร์มที่มี "ชื่อผู้ใช้งาน (Display Name)" และ "บันทึกการตั้งค่า"
    const allEls = Array.from(document.querySelectorAll('div, section, form, aside'));
    let bestMatch = null;
    let bestScore = 0;

    for (let i = 0; i < allEls.length; i++) {
      const el = allEls[i];
      if (!el || el.id === 'addonRpgCompanionBox') continue;
      if (el.offsetParent === null) continue;

      const text = (el.innerText || '');
      if (text.length > 3500) continue; // ข้าม wrapper ใหญ่ทั้งหน้า

      let score = 0;
      if (/ตั้งค่าระบบ\s*\(Settings\)/i.test(text)) score += 4;
      if (/ชื่อผู้ใช้งาน\s*\(Display Name\)/i.test(text)) score += 3;
      if (/บันทึกการตั้งค่า/i.test(text)) score += 3;
      if (/ระดับความแรงของคำด่า/i.test(text)) score += 2;

      if (score >= 6 && (bestMatch === null || text.length < (bestMatch.innerText || '').length)) {
        bestMatch = el;
        bestScore = score;
      }
    }

    return bestScore >= 6 ? bestMatch : null;
  }

  function mountInSystemSettings() {
    injectStyle25();

    // ลบของเก่าจาก 24.7 ถ้าไปค้างอยู่ข้างนอก
    const oldCard = document.getElementById(LEGACY_CARD_ID);
    if (oldCard && oldCard.parentElement) {
      oldCard.parentElement.removeChild(oldCard);
    }

    const settingsBox = findSystemSettingsContainer();
    if (!settingsBox) return;

    let card = document.getElementById(CARD_ID);
    if (!card) {
      card = document.createElement('div');
      card.id = CARD_ID;
      card.innerHTML =
        '<label class="lf-25-label" for="lfPartnerNameSystemInput25">ชื่อพาร์ทเนอร์ (Partner Name)</label>' +
        '<input id="lfPartnerNameSystemInput25" class="lf-25-input" type="text" maxlength="24" placeholder="เช่น ชัชชาติ หรือเว้นว่างเพื่อใช้ RPG PARTNER">' +
        '<span class="lf-25-hint">จะแสดงแทนคำว่า RPG PARTNER บนกล่องตัวละครคู่ใจ และใช้เรียกในคำพูดอัตโนมัติ</span>';

      const inp = card.querySelector('input');
      inp.addEventListener('change', function() {
        applyPartnerName(inp.value, true);
      });
      inp.addEventListener('keydown', function(ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          applyPartnerName(inp.value, true);
        }
      });
    }

    // พยายามแทรกไว้เหนือปุ่ม "บันทึกการตั้งค่า" ในหน้าตั้งค่าระบบ
    const saveBtn = Array.from(settingsBox.querySelectorAll('button')).find(function(b) {
      return /บันทึกการตั้งค่า/i.test((b.innerText || '').trim());
    });

    if (saveBtn && saveBtn.parentElement) {
      if (card.nextElementSibling !== saveBtn && card.parentElement !== saveBtn.parentElement) {
        saveBtn.parentElement.insertBefore(card, saveBtn);
      } else if (card.parentElement !== saveBtn.parentElement) {
        saveBtn.parentElement.insertBefore(card, saveBtn);
      }
    } else if (card.parentElement !== settingsBox) {
      settingsBox.appendChild(card);
    }

    syncInputField();
  }

  function syncInputField() {
    const inp = document.getElementById('lfPartnerNameSystemInput25');
    if (inp && document.activeElement !== inp) {
      inp.value = readPartnerName();
    }
  }

  // ผูกให้ตอนกดปุ่ม "บันทึกการตั้งค่า" ในหน้าตั้งค่าระบบ เซฟชื่อพาร์ทเนอร์ไปด้วยอัตโนมัติ
  document.addEventListener('click', function(ev) {
    const btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
    if (btn && /บันทึกการตั้งค่า/i.test((btn.innerText || '').trim())) {
      const inp = document.getElementById('lfPartnerNameSystemInput25');
      if (inp) {
        applyPartnerName(inp.value, true);
      }
    }
    setTimeout(mountInSystemSettings, 120);
  }, true);

  const _prevRender25 = window.renderRpgCompanionBox;
  window.renderRpgCompanionBox = function() {
    const res = typeof _prevRender25 === 'function' ? _prevRender25.apply(this, arguments) : undefined;
    try { updateCompanionHeaderName(); } catch (e) {}
    return res;
  };

  if (typeof MutationObserver !== 'undefined' && document.body) {
    const obs = new MutationObserver(function() {
      mountInSystemSettings();
      updateCompanionHeaderName();
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  setInterval(function() {
    mountInSystemSettings();
    updateCompanionHeaderName();
  }, 1500);

  setTimeout(function() {
    mountInSystemSettings();
    updateCompanionHeaderName();
  }, 500);
})();
/* === 26. REAL-TIME COUNTDOWN BADGE FOR TODAY'S LIST (#todayList) === */
(function initTodayRealTimeCountdownAddon() {
  const LF_CD_STYLE_ID = 'lfCountdown26Styles';
  let _lfCdIntervalId = null;
  let _lfCdObserver = null;
  let _lfCdSyncTimer = null;

  /* --- 1. ฉีด CSS เฉพาะตัวขึ้นต้นด้วย lfCountdown26 / addonCountdown --- */
  function injectLfCountdownStyles() {
    if (document.getElementById(LF_CD_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = LF_CD_STYLE_ID;
    style.textContent = `
      @keyframes lfCountdown26Blink {
        0%, 100% {
          opacity: 1;
          box-shadow: 0 0 0 0 rgba(245, 158, 11, 0.45);
        }
        50% {
          opacity: 0.72;
          box-shadow: 0 0 10px 2px rgba(245, 158, 11, 0.75);
        }
      }
      .lf-today-countdown.lfCountdown26-badge {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        margin-top: 5px;
        padding: 3px 9px;
        border-radius: 999px;
        font-size: 11.5px;
        font-weight: 700;
        line-height: 1.35;
        font-variant-numeric: tabular-nums;
        letter-spacing: 0.2px;
        border: 1px solid transparent;
        box-sizing: border-box;
        max-width: 100%;
      }
      /* สถานะ: ก่อนถึงเวลาเริ่ม (> 15 นาที) */
      .lfCountdown26-state-upcoming {
        background: rgba(56, 189, 248, 0.14);
        border-color: rgba(56, 189, 248, 0.55) !important;
        color: #7dd3fc;
      }
      /* สถานะ: เหลือไม่เกิน 15 นาทีก่อนเริ่ม (กระพริบสีส้ม/เหลือง) */
      .lfCountdown26-state-urgent {
        background: rgba(245, 158, 11, 0.22);
        border-color: #f59e0b !important;
        color: #fde047;
        animation: lfCountdown26Blink 1.15s ease-in-out infinite;
      }
      /* สถานะ: กำลังอยู่ในคาบเรียน / ช่วงเวลาทำรายการ */
      .lfCountdown26-state-active {
        background: rgba(16, 185, 129, 0.18);
        border-color: #10b981 !important;
        color: #6ee7b7;
      }
      /* สถานะ: เลยเวลาสิ้นสุดแล้วและยังไม่เช็กชื่อ */
      .lfCountdown26-state-overdue {
        background: rgba(239, 68, 68, 0.22);
        border-color: #ef4444 !important;
        color: #fca5a5;
      }
    `;
    document.head.appendChild(style);
  }

  /* --- 2. ตัวช่วยคำนวณเวลา Safari-Safe & แปลงวินาทีเป็น HH:MM:SS / MM:SS --- */
  function lfCdIsEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function lfCdTodayStr() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function lfCdParseTimeToday(hhmmStr, baseNow) {
    if (!hhmmStr || typeof hhmmStr !== 'string') return null;
    const raw = hhmmStr.trim();
    let hrs = 0;
    let mins = 0;

    const ampm = raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i);
    if (ampm) {
      hrs = parseInt(ampm[1], 10);
      mins = parseInt(ampm[2], 10);
      const p = ampm[4].toUpperCase();
      if (p === 'PM' && hrs < 12) hrs += 12;
      if (p === 'AM' && hrs === 12) hrs = 0;
    } else {
      const parts = raw.split(':').map((v) => parseInt(v, 10));
      if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return null;
      hrs = parts[0];
      mins = parts[1];
    }

    return new Date(
      baseNow.getFullYear(),
      baseNow.getMonth(),
      baseNow.getDate(),
      hrs,
      mins,
      0,
      0
    );
  }

  function lfCdFormatHMS(totalSeconds) {
    const safeSec = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(safeSec / 3600);
    const m = Math.floor((safeSec % 3600) / 60);
    const s = safeSec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function lfCdFormatMS(totalSeconds) {
    const safeSec = Math.max(0, Math.floor(totalSeconds));
    const m = Math.floor(safeSec / 60);
    const s = safeSec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  /* --- 3. จับคู่ .item-row ใน #todayList กับรายการที่ยังไม่เสร็จ (!isCheckedToday) --- */
  function syncTodayCountdownBadges() {
    const listEl = document.getElementById('todayList');
    if (!listEl || typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) {
      return;
    }

    const today = lfCdTodayStr();
    const dow = new Date().getDay();
    const todayItems = currentUser.items.filter((i) =>
      i && (i.type === 'class' ? Number(i.day) === dow : i.date === today)
    );

    const rows = Array.from(listEl.querySelectorAll('.item-row'));
    if (!rows.length) return;

    rows.forEach((row, idx) => {
      // จับคู่รายการจากลำดับที่ renderDashboard สร้างขึ้น หรือสำรองด้วยชื่อและเวลา
      let item = todayItems[idx] || null;
      if (item) {
        const expectedTime = `${item.start} - ${item.end}`;
        if (!(row.textContent || '').includes(expectedTime)) {
          item = todayItems.find((cand) => {
            const titleStr = cand.code ? `[${cand.code}] ${cand.name}` : cand.name;
            return (row.textContent || '').includes(titleStr) && (row.textContent || '').includes(`${cand.start} - ${cand.end}`);
          }) || item;
        }
      }

      const existingBadge = row.querySelector('.lf-today-countdown');
      if (!item) {
        if (existingBadge) existingBadge.remove();
        return;
      }

      const isCheckedToday = item.type === 'class'
        ? item.lastCheckedDate === today
        : Boolean(item.done);

      // แสดงเฉพาะรายการที่ยังไม่ได้ทำ / ยังไม่เช็กชื่อ (!isCheckedToday)
      if (isCheckedToday) {
        if (existingBadge) existingBadge.remove();
        return;
      }

      let badge = existingBadge;
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'lf-today-countdown lfCountdown26-badge';

        // แทรกใต้ป้ายสถานะ / ใต้ชื่อรายการในคอลัมน์ข้อมูลด้านซ้ายของ .item-row
        const infoCol = row.firstElementChild || row;
        const warnBadge = infoCol.querySelector('.badge-warn, .badge');
        if (warnBadge) {
          warnBadge.insertAdjacentElement('afterend', badge);
        } else {
          infoCol.appendChild(badge);
        }
      }

      badge.dataset.addonCountdownStart = item.start || '';
      badge.dataset.addonCountdownEnd = item.end || '';
      badge.dataset.addonCountdownType = item.type || 'task';
    });

    updateAllTodayCountdownTicks();
  }

  /* --- 4. อัปเดตตัวเลขเวลานับถอยหลังทุก 1 วินาทีตาม 4 ช่วงเวลา --- */
  function updateAllTodayCountdownTicks() {
    const listEl = document.getElementById('todayList');
    if (!listEl) return;

    const badges = listEl.querySelectorAll('.lf-today-countdown');
    if (!badges.length) return;

    const now = new Date();
    const nowMs = now.getTime();
    const en = lfCdIsEn();

    badges.forEach((badge) => {
      const startStr = badge.dataset.addonCountdownStart;
      const endStr = badge.dataset.addonCountdownEnd;
      const itemType = badge.dataset.addonCountdownType || 'task';
      const isClass = itemType === 'class' || itemType === 'makeup';

      const startDt = lfCdParseTimeToday(startStr, now);
      let endDt = lfCdParseTimeToday(endStr, now);
      if (!startDt || !endDt) return;

      // เผื่อกรณีรายการข้ามเที่ยงคืน (เช่น 22:00 - 00:00)
      if (endDt.getTime() <= startDt.getTime()) {
        endDt = new Date(endDt.getTime() + 24 * 60 * 60 * 1000);
      }

      const startMs = startDt.getTime();
      const endMs = endDt.getTime();
      const fifteenMinsMs = 15 * 60 * 1000;

      let stateClass = 'lfCountdown26-state-upcoming';
      let labelText = '';

      if (nowMs < startMs) {
        const diffStartMs = startMs - nowMs;
        const diffStartSec = Math.ceil(diffStartMs / 1000);

        if (diffStartMs <= fifteenMinsMs) {
          // เงื่อนไข 2: เหลือเวลาไม่เกิน 15 นาทีก่อนเริ่ม (0 < start - now <= 15 นาที)
          stateClass = 'lfCountdown26-state-urgent';
          const mmss = lfCdFormatMS(diffStartSec);
          labelText = en
            ? (isClass ? `🔥 Hurry to class! Starts in ${mmss}` : `🔥 Get ready! Starts in ${mmss}`)
            : (isClass ? `🔥 รีบไปเรียน! เหลืออีก ${mmss}` : `🔥 เตรียมตัวด่วน! เริ่มใน ${mmss}`);
        } else {
          // เงื่อนไข 1: ก่อนถึงเวลาเริ่มเรียน/ทำรายการ (now < start)
          stateClass = 'lfCountdown26-state-upcoming';
          const hhmmss = lfCdFormatHMS(diffStartSec);
          labelText = en
            ? (isClass ? `⏳ Class starts in ${hhmmss}` : `⏳ Starts in ${hhmmss}`)
            : (isClass ? `⏳ อีก ${hhmmss} จะถึงเวลาเรียน` : `⏳ เริ่มใน ${hhmmss}`);
        }
      } else if (nowMs >= startMs && nowMs <= endMs) {
        // เงื่อนไข 3: กำลังอยู่ในคาบเรียน / ช่วงเวลาทำรายการ (start <= now <= end)
        stateClass = 'lfCountdown26-state-active';
        const remainEndSec = Math.ceil((endMs - nowMs) / 1000);
        const hhmmss = lfCdFormatHMS(remainEndSec);
        labelText = en
          ? (isClass ? `🟢 In class now (${hhmmss} left)` : `🟢 In progress (${hhmmss} left)`)
          : (isClass ? `🟢 กำลังเรียนอยู่ (เหลือเวลาอีก ${hhmmss})` : `🟢 กำลังอยู่ในช่วงเวลาทำรายการ (เหลืออีก ${hhmmss})`);
      } else {
        // เงื่อนไข 4: เลยเวลาสิ้นสุดแล้ว (now > end) และยังไม่เช็กชื่อ
        stateClass = 'lfCountdown26-state-overdue';
        labelText = en
          ? (isClass ? '⚠️ Class ended! Check in now before losing quota' : '⚠️ Time expired! Complete & submit now')
          : (isClass ? '⚠️ เลยเวลาเรียนแล้ว (รีบเช็กชื่อก่อนหมดสิทธิ์)' : '⚠️ เลยเวลาที่กำหนดแล้ว (รีบทำให้เสร็จก่อนโดนหักแต้ม)');
      }

      const nextClassName = `lf-today-countdown lfCountdown26-badge ${stateClass}`;
      if (badge.className !== nextClassName) {
        badge.className = nextClassName;
      }
      if (badge.textContent !== labelText) {
        badge.textContent = labelText;
      }
    });
  }

  /* --- 5. จัดการ Timer 1 วินาที (เคลียร์ตัวเก่าเสมอเพื่อป้องกัน Memory Leak) --- */
  function startLfCountdownTicker() {
    if (_lfCdIntervalId !== null) {
      clearInterval(_lfCdIntervalId);
      _lfCdIntervalId = null;
    }
    _lfCdIntervalId = setInterval(() => {
      if (document.hidden) return;
      updateAllTodayCountdownTicks();
    }, 1000);
  }

  /* --- 6. ห่อฟังก์ชัน renderDashboard แบบ Non-destructive --- */
  const _prevRenderDashboard26 = window.renderDashboard;
  window.renderDashboard = function() {
    const res = typeof _prevRenderDashboard26 === 'function'
      ? _prevRenderDashboard26.apply(this, arguments)
      : undefined;
    syncTodayCountdownBadges();
    return res;
  };

  /* --- 7. เฝ้าดู #todayList ด้วย MutationObserver และรองรับสลับแอปบน iOS/Android --- */
  function attachTodayListObserver() {
    const listEl = document.getElementById('todayList');
    if (!listEl) return;

    if (_lfCdObserver) {
      _lfCdObserver.disconnect();
    }

    _lfCdObserver = new MutationObserver((mutations) => {
      // ทำงานเฉพาะเมื่อมีการเปลี่ยนแปลงโครงสร้างแถวรายการ ไม่วนลูปกับข้อความที่อัปเดตทุกวินาที
      const hasStructuralChange = mutations.some((m) =>
        Array.from(m.addedNodes).some((n) => n.nodeType === 1 && !n.classList?.contains('lf-today-countdown')) ||
        Array.from(m.removedNodes).some((n) => n.nodeType === 1 && !n.classList?.contains('lf-today-countdown'))
      );
      if (!hasStructuralChange) return;

      clearTimeout(_lfCdSyncTimer);
      _lfCdSyncTimer = setTimeout(syncTodayCountdownBadges, 25);
    });

    _lfCdObserver.observe(listEl, { childList: true });
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      syncTodayCountdownBadges();
      startLfCountdownTicker();
    }
  });

  window.addEventListener('beforeunload', () => {
    if (_lfCdIntervalId !== null) {
      clearInterval(_lfCdIntervalId);
      _lfCdIntervalId = null;
    }
    if (_lfCdObserver) {
      _lfCdObserver.disconnect();
      _lfCdObserver = null;
    }
  });

  function bootstrapLfTodayCountdown() {
    injectLfCountdownStyles();
    attachTodayListObserver();
    syncTodayCountdownBadges();
    startLfCountdownTicker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrapLfTodayCountdown);
  } else {
    bootstrapLfTodayCountdown();
  }
})();
/* === 27. 24-HOUR EPHEMERAL PROOF GALLERY (IG STORY STYLE) & AUTO-PURGE === */
(function initEphemeralProofGallery27() {
  const LF_PROOF24H_STYLE_ID = 'lfProof24h27Styles';
  const LF_PROOF24H_DURATION_MS = 24 * 60 * 60 * 1000; // 86,400,000 ms (24 ชั่วโมง)
  const LF_PROOF24H_WARN_MS = 2 * 60 * 60 * 1000;     // 7,200,000 ms (2 ชั่วโมง)

  let _addonProof24hPurging = false;
  let _addonProof24hTimer = null;

  function isAddonProof24hEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function p24Txt(thStr, enStr) {
    return isAddonProof24hEn() ? enStr : thStr;
  }

  /* --- 0. สไตล์ CSS เฉพาะตัวขึ้นต้นด้วย lfProof24h27 --- */
  function injectLfProof24h27Styles() {
    if (document.getElementById(LF_PROOF24H_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = LF_PROOF24H_STYLE_ID;
    style.textContent = `
      .lfProof24h27-notice-bar {
        background: rgba(56, 189, 248, 0.12);
        border: 1px solid rgba(56, 189, 248, 0.42);
        color: #bae6fd;
        border-radius: 10px;
        padding: 7px 10px;
        font-size: 11px;
        font-weight: 700;
        text-align: center;
        margin-bottom: 10px;
        line-height: 1.4;
      }
      .lfProof24h27-grid-badge {
        position: absolute;
        top: 5px;
        left: 5px;
        z-index: 3;
        background: rgba(2, 6, 23, 0.84);
        border: 1px solid rgba(148, 163, 184, 0.45);
        color: #e2e8f0;
        font-size: 9px;
        font-weight: 800;
        padding: 2px 5px;
        border-radius: 4px;
        line-height: 1.2;
        pointer-events: none;
        white-space: nowrap;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.55);
      }
      .lfProof24h27-grid-badge.lfProof24h27-urgent {
        background: rgba(220, 38, 38, 0.92);
        border-color: #fecaca;
        color: #ffffff;
      }
      .lfProof24h27-viewer-badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        background: rgba(30, 41, 59, 0.9);
        border: 1px solid #475569;
        color: #e2e8f0;
        font-size: 10.5px;
        font-weight: 800;
        padding: 3px 8px;
        border-radius: 999px;
        margin-bottom: 6px;
      }
      .lfProof24h27-viewer-badge.lfProof24h27-urgent {
        background: rgba(239, 68, 68, 0.22);
        border-color: #ef4444;
        color: #fca5a5;
      }
    `;
    document.head.appendChild(style);
  }

  /* --- 1. คำนวณและแนบค่า createdAt / expiresAt อัตโนมัติ --- */
  function extractTimestampFromLogId(logId) {
    if (!logId) return null;
    const match = String(logId).match(/(\d{13})/);
    if (!match) return null;
    const ts = Number(match[1]);
    // ตรวจสอบว่าเป็น Epoch Milliseconds ที่สมเหตุสมผล (ตั้งแต่ปี 2020 เป็นต้นไป)
    if (!Number.isNaN(ts) && ts >= 1577836800000 && ts <= Date.now() + 86400000) {
      return ts;
    }
    return null;
  }

  function normalizeProofLogTimestamps(log, fallbackNow) {
    if (!log || typeof log !== 'object') return false;
    let changed = false;

    let created = Number(log.createdAt);
    if (!created || Number.isNaN(created) || created <= 0) {
      const parsedIdTs = extractTimestampFromLogId(log.id);
      created = parsedIdTs || fallbackNow;
      log.createdAt = created;
      changed = true;
    }

    let expires = Number(log.expiresAt);
    if (!expires || Number.isNaN(expires) || expires <= created) {
      expires = created + LF_PROOF24H_DURATION_MS;
      log.expiresAt = expires;
      changed = true;
    }

    return changed;
  }

  function stampAllLogsInArray(logsArr) {
    if (!Array.isArray(logsArr)) return false;
    const now = Date.now();
    let anyChanged = false;
    logsArr.forEach((lg) => {
      if (normalizeProofLogTimestamps(lg, now)) {
        anyChanged = true;
      }
    });
    return anyChanged;
  }

  function filterNonExpiredLogs(logsArr) {
    if (!Array.isArray(logsArr)) return [];
    const now = Date.now();
    return logsArr.filter((lg) => {
      if (!lg || typeof lg !== 'object') return false;
      normalizeProofLogTimestamps(lg, now);
      return now < Number(lg.expiresAt);
    });
  }

  /* --- 2. ฟังก์ชันกวาดล้างรูปที่หมดอายุเกิน 24 ชั่วโมง (ห้ามหักแต้มย้อนหลัง) --- */
  window.lfProof24h27PurgeExpired = function(triggerCloudSave = true) {
    if (_addonProof24hPurging) return false;
    if (typeof currentUser === 'undefined' || !currentUser) return false;
    if (!Array.isArray(currentUser.proofLogs)) return false;

    _addonProof24hPurging = true;
    let hasModified = false;

    try {
      const now = Date.now();
      const prevLen = currentUser.proofLogs.length;

      // แนบ createdAt / expiresAt ให้ครบทุกรายการก่อนคัดกรอง
      if (stampAllLogsInArray(currentUser.proofLogs)) {
        hasModified = true;
      }

      // คัดกรองเฉพาะรูปที่ยังไม่หมดอายุ (Date.now() < expiresAt) โดยไม่แตะต้อง currentUser.points หรือ hp
      const validLogs = currentUser.proofLogs.filter((lg) => {
        if (!lg || typeof lg !== 'object') return false;
        return now < Number(lg.expiresAt);
      });

      if (validLogs.length !== prevLen) {
        currentUser.proofLogs = validLogs;
        hasModified = true;
      }

      // อัปเดต activeIgUserData หากกำลังดูคลังของตัวเองอยู่
      if (window.activeIgUserData && window.activeIgUserData.id === currentUser.id) {
        window.activeIgUserData.proofLogs = currentUser.proofLogs;
      }

      if (hasModified && triggerCloudSave && typeof window.saveCurrentUser === 'function') {
        window.saveCurrentUser();
      }
    } finally {
      _addonProof24hPurging = false;
    }

    return hasModified;
  };

  /* --- 3. คำนวณข้อความเวลาถอยหลังสไตล์ IG Story --- */
  function formatRemainingProofTime(expiresAt) {
    const now = Date.now();
    const remainMs = Math.max(0, Number(expiresAt || 0) - now);
    const isUrgent = remainMs < LF_PROOF24H_WARN_MS;

    const totalMins = Math.max(1, Math.ceil(remainMs / 60000));
    if (remainMs >= 60 * 60 * 1000) {
      const hrs = Math.floor(remainMs / (60 * 60 * 1000));
      const label = p24Txt(`⏳ เหลือ ${hrs} ชม.`, `⏳ ${hrs}h left`);
      return { label, isUrgent, remainMs };
    } else {
      const label = p24Txt(`⏳ เหลือ ${totalMins} นาที`, `⏳ ${totalMins}m left`);
      return { label, isUrgent: true, remainMs };
    }
  }

  /* --- 4. ห่อฟังก์ชันเดิมแบบ Non-Destructive --- */
  // 4.1 ห่อ saveCurrentUser เพื่อแนบ createdAt/expiresAt ให้รูปใหม่ทุกใบ (attendClass, submitProof, completeTodayDailyQuest)
  const _prevSaveCurrentUser27 = window.saveCurrentUser;
  window.saveCurrentUser = function() {
    if (typeof currentUser !== 'undefined' && currentUser && Array.isArray(currentUser.proofLogs)) {
      stampAllLogsInArray(currentUser.proofLogs);
      if (!_addonProof24hPurging) {
        window.lfProof24h27PurgeExpired(false);
      }
    }
    if (typeof _prevSaveCurrentUser27 === 'function') {
      return _prevSaveCurrentUser27.apply(this, arguments);
    }
  };

  // 4.2 ห่อ syncCloudSocialState เพื่อกวาดล้างรูปที่หมดอายุตอนเปิดแอป / ซิงก์ Cloud
  const _prevSyncCloudSocialState27 = window.syncCloudSocialState;
  window.syncCloudSocialState = async function() {
    window.lfProof24h27PurgeExpired(true);
    const res = typeof _prevSyncCloudSocialState27 === 'function'
      ? await _prevSyncCloudSocialState27.apply(this, arguments)
      : undefined;
    window.lfProof24h27PurgeExpired(true);
    return res;
  };

  // 4.3 ห่อ openIgCatalogModal เพื่อกวาดล้างรูปตัวเองและกรองรูปเพื่อนที่หมดอายุเกิน 24 ชม.
  const _prevOpenIgCatalogModal27 = window.openIgCatalogModal;
  window.openIgCatalogModal = async function(targetId, targetName) {
    window.lfProof24h27PurgeExpired(true);
    const res = typeof _prevOpenIgCatalogModal27 === 'function'
      ? await _prevOpenIgCatalogModal27.apply(this, arguments)
      : undefined;

    if (window.activeIgUserData && Array.isArray(window.activeIgUserData.proofLogs)) {
      stampAllLogsInArray(window.activeIgUserData.proofLogs);
      window.activeIgUserData.proofLogs = filterNonExpiredLogs(window.activeIgUserData.proofLogs);
      if (typeof window.renderIgCatalogBody === 'function') {
        window.renderIgCatalogBody();
      }
    }
    return res;
  };

  // 4.4 ห่อ renderIgCatalogBody เพื่อกรองรูปหมดอายุ แทรกแถบแจ้งเตือน และติดป้ายนับถอยหลังบนมุมซ้ายบนของรูป
  const _prevRenderIgCatalogBody27 = window.renderIgCatalogBody;
  window.renderIgCatalogBody = function() {
    injectLfProof24h27Styles();

    const u = window.activeIgUserData;
    if (u && Array.isArray(u.proofLogs)) {
      stampAllLogsInArray(u.proofLogs);
      const beforeCount = u.proofLogs.length;
      u.proofLogs = filterNonExpiredLogs(u.proofLogs);

      if (typeof currentUser !== 'undefined' && currentUser && u.id === currentUser.id) {
        currentUser.proofLogs = u.proofLogs;
        if (u.proofLogs.length !== beforeCount && typeof window.saveCurrentUser === 'function') {
          window.saveCurrentUser();
        }
      }
    }

    if (typeof _prevRenderIgCatalogBody27 === 'function') {
      _prevRenderIgCatalogBody27.apply(this, arguments);
    }

    const modal = document.getElementById('igCatalogModal');
    if (!modal || !u) return;

    // แทรกแถบแจ้งเตือนเล็กๆ ใต้ส่วนโปรไฟล์ในหน้า #igCatalogModal
    const profileContainer = modal.querySelector('div[style*="max-width:480px"]');
    if (profileContainer) {
      profileContainer.querySelectorAll('.lfProof24h27-notice-bar').forEach((el) => el.remove());
      const noticeBar = document.createElement('div');
      noticeBar.className = 'lfProof24h27-notice-bar';
      noticeBar.textContent = p24Txt(
        '⏳ รูปหลักฐานทั้งหมดจะถูกลบอัตโนมัติเมื่อครบ 24 ชม.',
        '⏳ All proof photos are automatically deleted after 24 hours.'
      );
      profileContainer.appendChild(noticeBar);
    }

    // ติดป้ายบอกเวลาที่เหลือบนมุมซ้ายบนของแต่ละรูปใน IG Grid
    const tiles = Array.from(modal.querySelectorAll('div[onclick*="openSingleProofDetail"]'));
    tiles.forEach((tile) => {
      const m = (tile.getAttribute('onclick') || '').match(/openSingleProofDetail\((\d+)\)/);
      if (!m) return;
      const lg = u.proofLogs?.[Number(m[1])];
      if (!lg) return;

      tile.querySelectorAll('.lfProof24h27-grid-badge').forEach((el) => el.remove());

      const { label, isUrgent } = formatRemainingProofTime(lg.expiresAt);
      const badge = document.createElement('div');
      badge.className = `lfProof24h27-grid-badge${isUrgent ? ' lfProof24h27-urgent' : ''}`;
      badge.textContent = label;

      // ขยับตำแหน่งลงเล็กน้อยหากมีป้ายสถานะ GPS จาก Section 19 อยู่ที่ top:5px; left:5px
      const existingLeftBadge = tile.querySelector('.addon-ig-fc-corner');
      if (existingLeftBadge) {
        badge.style.top = '24px';
      }

      tile.appendChild(badge);
    });
  };

  // 4.5 ห่อ openSingleProofDetail เพื่อแสดงป้ายบอกเวลาที่เหลือในหน้าดูรูปเดี่ยว (#singleProofViewer)
  const _prevOpenSingleProofDetail27 = window.openSingleProofDetail;
  window.openSingleProofDetail = function(idx) {
    injectLfProof24h27Styles();

    const u = window.activeIgUserData;
    const lg = u?.proofLogs?.[idx];
    if (lg) {
      normalizeProofLogTimestamps(lg, Date.now());
      if (Date.now() >= Number(lg.expiresAt)) {
        window.lfProof24h27PurgeExpired(true);
        if (typeof window.renderIgCatalogBody === 'function') {
          window.renderIgCatalogBody();
        }
        alert(p24Txt(
          'รูปหลักฐานนี้ครบกำหนด 24 ชั่วโมงและถูกลบออกจากคลังอัตโนมัติแล้ว',
          'This proof photo has reached 24 hours and was automatically deleted.'
        ));
        return;
      }
    }

    if (typeof _prevOpenSingleProofDetail27 === 'function') {
      _prevOpenSingleProofDetail27.apply(this, arguments);
    }

    const detailModal = document.getElementById('singleProofViewer');
    if (!detailModal || !lg) return;

    const cardBox = detailModal.firstElementChild;
    const bodySection = cardBox?.children?.[2];
    if (!bodySection) return;

    bodySection.querySelectorAll('.lfProof24h27-viewer-wrap').forEach((el) => el.remove());

    const { label, isUrgent } = formatRemainingProofTime(lg.expiresAt);
    const wrap = document.createElement('div');
    wrap.className = 'lfProof24h27-viewer-wrap';
    wrap.innerHTML = `
      <span class="lfProof24h27-viewer-badge${isUrgent ? ' lfProof24h27-urgent' : ''}">
        ${label} (${p24Txt('ลบอัตโนมัติเมื่อครบ 24 ชม.', 'Auto-deletes at 24h')})
      </span>
    `;
    bodySection.insertBefore(wrap, bodySection.firstChild);
  };

  // รองรับการอัปเดตหน้าต่างทันทีเมื่อกดสลับภาษา TH / EN
  const _prevToggleAddonForceLang27 = window.toggleAddonForceLang;
  window.toggleAddonForceLang = function() {
    const res = typeof _prevToggleAddonForceLang27 === 'function'
      ? _prevToggleAddonForceLang27.apply(this, arguments)
      : undefined;
    const igModal = document.getElementById('igCatalogModal');
    if (igModal && igModal.style.display === 'flex' && typeof window.renderIgCatalogBody === 'function') {
      window.renderIgCatalogBody();
    }
    return res;
  };

  /* --- 5. เริ่มทำงานทันทีเมื่อโหลดสคริปต์ และตรวจสอบทุก 30 วินาที --- */
  function startEphemeralProofGallery27() {
    injectLfProof24h27Styles();
    if (typeof currentUser !== 'undefined' && currentUser) {
      window.lfProof24h27PurgeExpired(true);
    }

    if (_addonProof24hTimer) clearInterval(_addonProof24hTimer);
    _addonProof24hTimer = setInterval(() => {
      if (typeof currentUser === 'undefined' || !currentUser) return;
      const purged = window.lfProof24h27PurgeExpired(true);

      // อัปเดตตัวเลขนับถอยหลังบนหน้า IG Grid แบบเรียลไทม์หากเปิดหน้าต่างค้างไว้
      const igModal = document.getElementById('igCatalogModal');
      if (igModal && igModal.style.display === 'flex' && typeof window.renderIgCatalogBody === 'function') {
        if (purged || !document.hidden) {
          window.renderIgCatalogBody();
        }
      }
    }, 30000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startEphemeralProofGallery27);
  } else {
    startEphemeralProofGallery27();
  }
})();
/* === 28. IOS SAFARI & PWA 100% PARITY ENGINE === */
(function initIosSafariPwaParity28() {
  const LF_IOS28_STYLE_ID = 'lfIos28Styles';
  const LF_IOS28_BANNER_ID = 'lfIos28PwaInstallBanner';
  const LF_IOS28_DISMISS_KEY = 'lfIos28PwaGuideDismissedAt';

  // ตรวจจับอุปกรณ์ iOS / iPadOS (รวมถึง iPadOS ที่รายงาน UserAgent เป็น Macintosh + Touch)
  const lfIos28IsAppleMobile = (function() {
    const ua = navigator.userAgent || '';
    const platform = navigator.platform || '';
    return /iPad|iPhone|iPod/.test(ua) || (platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  })();

  const lfIos28IsStandalone = (function() {
    return window.navigator.standalone === true ||
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  })();

  function lfIos28IsEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function lfIos28Txt(thStr, enStr) {
    return lfIos28IsEn() ? enStr : thStr;
  }

  /* ============================================================================
     1. ระบบปลดล็อกเสียงและเสียงพูด (iOS AudioContext & SpeechSynthesis Unlocker)
     ============================================================================ */
  let lfIos28AudioUnlocked = false;
  let lfIos28SharedAudioCtx = null;
  let lfIos28CachedVoices = [];
  let lfIos28TtsQueue = [];
  let lfIos28TtsSpeaking = false;
  let lfIos28TtsWatchdog = null;

  function lfIos28LoadVoices() {
    if (!('speechSynthesis' in window)) return [];
    try {
      const voices = window.speechSynthesis.getVoices() || [];
      if (voices.length > 0) {
        lfIos28CachedVoices = voices;
      }
    } catch (e) {}
    return lfIos28CachedVoices;
  }

  function lfIos28PickBestVoice(isEn) {
    const voices = lfIos28LoadVoices();
    if (!voices.length) return null;
    if (isEn) {
      return voices.find((v) => /en-US/i.test(v.lang) && /Samantha|Daniel|Alex|Google/i.test(v.name)) ||
             voices.find((v) => /^en/i.test(v.lang)) ||
             null;
    }
    // บังคับเลือกเสียงภาษาไทย (th-TH) ที่มีอยู่ใน iOS (เช่น Kanya / Narisa)
    return voices.find((v) => /th-TH/i.test(v.lang) && /Kanya|Narisa|Siri|Premium/i.test(v.name)) ||
           voices.find((v) => /th[-_]TH/i.test(v.lang)) ||
           voices.find((v) => /^th/i.test(v.lang)) ||
           null;
  }

  function lfIos28UnlockMediaEngines() {
    // 1.1 ปลุก Web Audio API ด้วยเสียงเงียบ 1 เฟรมในจังหวะ User Gesture
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        if (!lfIos28SharedAudioCtx) {
          lfIos28SharedAudioCtx = new AudioCtx();
          window.lfIos28AudioContext = lfIos28SharedAudioCtx;
        }
        if (lfIos28SharedAudioCtx.state === 'suspended') {
          lfIos28SharedAudioCtx.resume().catch(() => {});
        }
        const buffer = lfIos28SharedAudioCtx.createBuffer(1, 1, 22050);
        const source = lfIos28SharedAudioCtx.createBufferSource();
        source.buffer = buffer;
        source.connect(lfIos28SharedAudioCtx.destination);
        source.start(0);
      }
      // ปลุก AudioContext อื่นๆ ที่สคริปต์หลักหรือ Add-on สร้างไว้
      ['rainAudioCtx', 'audioCtx', '_rainCtx', '_sirenCtx'].forEach((key) => {
        const ctx = window[key];
        if (ctx && typeof ctx.resume === 'function' && ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
      });
    } catch (e) {}

    // 1.2 โหลดรายการเสียง speechSynthesis และปลุก Engine แบบเงียบ
    if ('speechSynthesis' in window) {
      lfIos28LoadVoices();
      if (!lfIos28AudioUnlocked) {
        try {
          window.speechSynthesis.cancel();
          const silentUtter = new SpeechSynthesisUtterance(' ');
          silentUtter.volume = 0;
          silentUtter.rate = 10;
          window.speechSynthesis.speak(silentUtter);
        } catch (e) {}
      }
    }

    lfIos28AudioUnlocked = true;
  }

  // แบ่งข้อความยาวเป็นประโยคสั้นๆ ไม่เกิน ~110 ตัวอักษร เพื่อป้องกันบั๊ก iOS TTS ตัดจบกลางประโยคหรือค้าง
  function lfIos28SplitTtsChunks(rawText) {
    const clean = String(rawText || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    const segments = clean.split(/(?<=[.!?\n。！？])\s+|(?<=ครับ|ค่ะ|นะ|จ้า|เลย|ด่วน)\s+/);
    const chunks = [];

    segments.forEach((seg) => {
      let s = seg.trim();
      while (s.length > 110) {
        let cutIdx = s.lastIndexOf(' ', 110);
        if (cutIdx < 40) cutIdx = 110;
        chunks.push(s.slice(0, cutIdx).trim());
        s = s.slice(cutIdx).trim();
      }
      if (s) chunks.push(s);
    });

    return chunks;
  }

  function lfIos28ProcessTtsQueue() {
    if (!('speechSynthesis' in window)) return;
    if (lfIos28TtsWatchdog) {
      clearTimeout(lfIos28TtsWatchdog);
      lfIos28TtsWatchdog = null;
    }

    if (!lfIos28TtsQueue.length) {
      lfIos28TtsSpeaking = false;
      return;
    }

    lfIos28TtsSpeaking = true;
    const item = lfIos28TtsQueue.shift();
    const utter = new SpeechSynthesisUtterance(item.text);
    const isEn = item.isEn;

    utter.lang = isEn ? 'en-US' : 'th-TH';
    const selectedVoice = lfIos28PickBestVoice(isEn);
    if (selectedVoice) {
      utter.voice = selectedVoice;
    }
    utter.rate = item.rate || (lfIos28IsAppleMobile ? 1.02 : 1.05);
    utter.pitch = item.pitch || 1.0;
    utter.volume = 1.0;

    // ถือ Reference ไว้ที่ window ป้องกัน Garbage Collector ของ iOS Safari ลบ object กลางคัน
    window._lfIos28ActiveUtterance = utter;

    let advanced = false;
    const advanceNext = () => {
      if (advanced) return;
      advanced = true;
      if (lfIos28TtsWatchdog) {
        clearTimeout(lfIos28TtsWatchdog);
        lfIos28TtsWatchdog = null;
      }
      setTimeout(lfIos28ProcessTtsQueue, 45);
    };

    utter.onend = advanceNext;
    utter.onerror = advanceNext;

    // Watchdog กัน iOS TTS ค้างไม่ยอมยิง onend
    const estMs = Math.max(3500, item.text.length * 140);
    lfIos28TtsWatchdog = setTimeout(() => {
      try { window.speechSynthesis.cancel(); } catch (e) {}
      advanceNext();
    }, estMs);

    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      window.speechSynthesis.speak(utter);
    } catch (e) {
      advanceNext();
    }
  }

  window.lfIos28SpeakSafe = function(text, opts = {}) {
    if (!('speechSynthesis' in window)) return;
    const isEn = typeof opts.isEn === 'boolean' ? opts.isEn : lfIos28IsEn();
    const chunks = lfIos28SplitTtsChunks(text);
    if (!chunks.length) return;

    try { window.speechSynthesis.cancel(); } catch (e) {}
    lfIos28TtsQueue = chunks.map((chunk) => ({
      text: chunk,
      isEn,
      rate: opts.rate,
      pitch: opts.pitch
    }));
    lfIos28ProcessTtsQueue();
  };

  // ห่อ speakRoastAlert เดิมให้ใช้ระบบแบ่งประโยคและเลือกเสียง th-TH บน iOS
  const _prevSpeakRoastAlert28 = window.speakRoastAlert;
  window.speakRoastAlert = function(text) {
    if (lfIos28IsAppleMobile && 'speechSynthesis' in window) {
      window.lfIos28SpeakSafe(text, { isEn: lfIos28IsEn() });
      return;
    }
    if (typeof _prevSpeakRoastAlert28 === 'function') {
      return _prevSpeakRoastAlert28.apply(this, arguments);
    }
  };

  if ('speechSynthesis' in window) {
    lfIos28LoadVoices();
    window.speechSynthesis.onvoiceschanged = lfIos28LoadVoices;
  }

  /* ============================================================================
     2. ระบบกล้องถ่ายรูปสดและกันหน่วยความจำเต็มบน iOS (Memory-Safe Image Pipeline)
     ============================================================================ */
  let lfIos28PendingCameraRestoreFn = null;
  let lfIos28CameraRestoreTimer = null;

  // บีบอัดและลดขนาดภาพ 12MP+ / HEIC ด้วย createImageBitmap (resizeWidth) เพื่อป้องกัน Safari OOM Crash
  window.lfIos28CompressImageFileSafe = async function(file, options = {}) {
    const maxDim = options.maxDim || 1080;
    const quality = options.quality || 0.78;
    const mimeType = options.mimeType || 'image/jpeg';

    if (!file) return null;

    // เส้นทางที่ 1: ใช้ createImageBitmap พร้อม resizeWidth (ประหยัด RAM บน iOS มากที่สุด)
    if (typeof window.createImageBitmap === 'function') {
      try {
        const probeBmp = await createImageBitmap(file);
        const origW = probeBmp.width || maxDim;
        const origH = probeBmp.height || maxDim;
        probeBmp.close();

        let targetW = origW;
        let targetH = origH;
        if (origW > maxDim || origH > maxDim) {
          if (origW >= origH) {
            targetW = maxDim;
            targetH = Math.round((origH * maxDim) / origW);
          } else {
            targetH = maxDim;
            targetW = Math.round((origW * maxDim) / origH);
          }
        }

        const resizedBmp = await createImageBitmap(file, {
          resizeWidth: targetW,
          resizeHeight: targetH,
          resizeQuality: 'medium'
        });

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d', { alpha: mimeType === 'image/png' });
        ctx.drawImage(resizedBmp, 0, 0, targetW, targetH);
        resizedBmp.close();

        const dataUrl = canvas.toDataURL(mimeType, quality);
        // คืนหน่วยความจำ Canvas ทันทีสำหรับ iOS Safari
        canvas.width = 0;
        canvas.height = 0;
        return dataUrl;
      } catch (err) {
        // หากไฟล์บางฟอร์แมตไม่รองรับ option ของ createImageBitmap ให้ตกลงไปใช้ ObjectURL
      }
    }

    // เส้นทางที่ 2: ใช้ URL.createObjectURL แทน FileReader.readAsDataURL เพื่อไม่ให้กิน RAM 2 เท่า
    return new Promise((resolve, reject) => {
      const objUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { alpha: mimeType === 'image/png' });
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL(mimeType, quality);
          canvas.width = 0;
          canvas.height = 0;
          URL.revokeObjectURL(objUrl);
          resolve(dataUrl);
        } catch (e) {
          URL.revokeObjectURL(objUrl);
          reject(e);
        }
      };
      img.onerror = (err) => {
        URL.revokeObjectURL(objUrl);
        reject(err);
      };
      img.src = objUrl;
    });
  };

  // ห่อ captureLivePhotoWithStamp เพื่อประคอง RAM และคืนค่าปุ่มที่ disable เมื่อผู้ใช้กดยกเลิกกล้องบน iOS
  const _prevCaptureLivePhoto28 = window.captureLivePhotoWithStamp;
  if (typeof _prevCaptureLivePhoto28 === 'function') {
    window.captureLivePhotoWithStamp = function() {
      // บันทึกสถานะปุ่มที่กำลังถูก disable ก่อนเปิดกล้อง
      const lockedButtons = Array.from(document.querySelectorAll('button:disabled')).map((btn) => ({
        btn,
        html: btn.innerHTML
      }));

      if (lfIos28CameraRestoreTimer) clearTimeout(lfIos28CameraRestoreTimer);
      lfIos28PendingCameraRestoreFn = () => {
        lockedButtons.forEach(({ btn, html }) => {
          if (btn && document.body.contains(btn) && btn.disabled) {
            btn.disabled = false;
            if (html) btn.innerHTML = html;
          }
        });
        lfIos28PendingCameraRestoreFn = null;
      };

      const res = _prevCaptureLivePhoto28.apply(this, arguments);
      if (res && typeof res.finally === 'function') {
        return res.finally(() => {
          lfIos28PendingCameraRestoreFn = null;
        });
      }
      return res;
    };
  }

  // ห่อ handleAvatarUpload เพื่อย่อรูปถ่าย 12MP+ ก่อนส่งเข้า Canvas ลดโอกาสหน้าเว็บรีเฟรชเองบน iPhone
  const _prevHandleAvatarUpload28 = window.handleAvatarUpload;
  if (typeof _prevHandleAvatarUpload28 === 'function') {
    window.handleAvatarUpload = async function(inputOrEvent) {
      const file = inputOrEvent?.files?.[0] || inputOrEvent?.target?.files?.[0];
      if (!file || !lfIos28IsAppleMobile) {
        return _prevHandleAvatarUpload28.apply(this, arguments);
      }
      try {
        const safeDataUrl = await window.lfIos28CompressImageFileSafe(file, {
          maxDim: 512,
          quality: 0.85,
          mimeType: 'image/png'
        });
        if (safeDataUrl) {
          const resp = await fetch(safeDataUrl);
          const blob = await resp.blob();
          const safeFile = new File([blob], 'avatar_ios_safe.png', { type: 'image/png' });
          const dt = new DataTransfer();
          dt.items.add(safeFile);
          return _prevHandleAvatarUpload28.call(this, { files: dt.files });
        }
      } catch (e) {}
      return _prevHandleAvatarUpload28.apply(this, arguments);
    };
  }

  // ตรวจจับกรณีผู้ใช้กดยกเลิกกล้องบน iOS (window focus กลับมาแต่ไม่มีไฟล์ถูกเลือก)
  window.addEventListener('focus', () => {
    if (!lfIos28PendingCameraRestoreFn) return;
    if (lfIos28CameraRestoreTimer) clearTimeout(lfIos28CameraRestoreTimer);
    // หน่วง 900ms เผื่อกรณีผู้ใช้กด "Use Photo" แล้ว event 'change' กำลังประมวลผลอยู่
    lfIos28CameraRestoreTimer = setTimeout(() => {
      if (typeof lfIos28PendingCameraRestoreFn === 'function') {
        lfIos28PendingCameraRestoreFn();
      }
    }, 900);
  });

  document.addEventListener('change', (e) => {
    if (e.target && e.target.type === 'file' && e.target.files && e.target.files.length > 0) {
      lfIos28PendingCameraRestoreFn = null;
      if (lfIos28CameraRestoreTimer) clearTimeout(lfIos28CameraRestoreTimer);
    }
  }, true);

  /* ============================================================================
     3. ระบบเครื่องเล่นเพลงในเครื่องบน iOS (iOS Local Audio & Lock Screen Media Session)
     ============================================================================ */
  function lfIos28SetupLocalAudioParity() {
    const musicInput = document.getElementById('localMusicInput');
    if (musicInput) {
      // ปรับ accept ให้ iOS Files App เลือกไฟล์เพลงได้ทุกสกุลยอดนิยม
      musicInput.setAttribute('accept', '.mp3,.m4a,.aac,.wav,.ogg,.flac,audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/wav,audio/*');
    }

    // ค้นหา <audio> element ของเครื่องเล่นเพลงในหน้าเว็บและผูก MediaSession
    const bindAudioMediaSession = (audioEl) => {
      if (!audioEl || audioEl.dataset.lfIos28Bound === '1') return;
      audioEl.dataset.lfIos28Bound = '1';
      audioEl.setAttribute('playsinline', '');
      audioEl.setAttribute('webkit-playsinline', '');

      const updateLockScreenMetadata = () => {
        if (!('mediaSession' in navigator)) return;
        try {
          const titleEl = document.getElementById('localTrackName') ||
                          document.getElementById('musicTrackTitle') ||
                          document.querySelector('[id*="trackName"], [id*="songTitle"]');
          const rawTitle = (titleEl?.textContent || '').trim() ||
                           (audioEl.getAttribute('data-track-name') || '').trim() ||
                           'LifeFlow Local Music';

          navigator.mediaSession.metadata = new MediaMetadata({
            title: rawTitle,
            artist: 'LifeFlow Focus Player',
            album: 'LifeFlow PWA',
            artwork: [
              { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }
            ]
          });
        } catch (e) {}
      };

      audioEl.addEventListener('play', () => {
        updateLockScreenMetadata();
        if ('mediaSession' in navigator) {
          navigator.mediaSession.playbackState = 'playing';
        }
      });

      audioEl.addEventListener('pause', () => {
        if ('mediaSession' in navigator) {
          navigator.mediaSession.playbackState = 'paused';
        }
      });

      // รับประกันการเล่นเพลงถัดไปต่อเนื่องบน iOS Safari
      audioEl.addEventListener('ended', () => {
        setTimeout(() => {
          if (audioEl.paused && typeof window.nextLocalTrack === 'function') {
            window.nextLocalTrack();
          }
        }, 120);
      });

      if ('mediaSession' in navigator) {
        try {
          navigator.mediaSession.setActionHandler('play', () => {
            audioEl.play().catch(() => {});
          });
          navigator.mediaSession.setActionHandler('pause', () => {
            audioEl.pause();
          });
          navigator.mediaSession.setActionHandler('nexttrack', () => {
            if (typeof window.nextLocalTrack === 'function') {
              window.nextLocalTrack();
              setTimeout(updateLockScreenMetadata, 250);
            }
          });
          navigator.mediaSession.setActionHandler('previoustrack', () => {
            if (typeof window.prevLocalTrack === 'function') {
              window.prevLocalTrack();
              setTimeout(updateLockScreenMetadata, 250);
            } else {
              audioEl.currentTime = 0;
            }
          });
        } catch (e) {}
      }
    };

    document.querySelectorAll('audio').forEach(bindAudioMediaSession);

    // ห่อ nextLocalTrack เพื่ออัปเดตหน้าจอล็อกทันทีที่เปลี่ยนเพลง
    const _prevNextLocalTrack28 = window.nextLocalTrack;
    if (typeof _prevNextLocalTrack28 === 'function') {
      window.nextLocalTrack = function() {
        const res = _prevNextLocalTrack28.apply(this, arguments);
        setTimeout(() => {
          document.querySelectorAll('audio').forEach((el) => {
            bindAudioMediaSession(el);
            if (!el.paused && 'mediaSession' in navigator) {
              el.dispatchEvent(new Event('play'));
            }
          });
        }, 180);
        return res;
      };
    }
  }

  /* ============================================================================
     4. ระบบป้องกันหน้าจอเด้งซูม แถบ URL บัง และ Safe Area บน iPhone
     ============================================================================ */
  function lfIos28InjectViewportAndSafeAreaStyles() {
    if (document.getElementById(LF_IOS28_STYLE_ID)) return;

    // อัปเดต meta viewport ให้รองรับ viewport-fit=cover สำหรับ Notch / Dynamic Island
    let metaVp = document.querySelector('meta[name="viewport"]');
    if (metaVp) {
      const content = metaVp.getAttribute('content') || '';
      if (!content.includes('viewport-fit=cover')) {
        metaVp.setAttribute('content', `${content}, viewport-fit=cover`);
      }
    }

    const style = document.createElement('style');
    style.id = LF_IOS28_STYLE_ID;
    style.textContent = `
      /* บังคับ font-size >= 16px กับช่องกรอกข้อมูลทุกตัวเพื่อไม่ให้ iOS Safari ซูมอัตโนมัติ */
      input:not([type="checkbox"]):not([type="radio"]):not([type="range"]),
      select,
      textarea {
        font-size: 16px !important;
      }

      /* รองรับรอยบาก (Notch / Dynamic Island) และ Home Bar ด้านล่าง */
      body {
        padding-top: env(safe-area-inset-top, 0px);
        padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 12px);
        padding-left: env(safe-area-inset-left, 0px);
        padding-right: env(safe-area-inset-right, 0px);
        min-height: 100dvh;
      }

      /* ปรับระยะปลอดภัยให้หน้าต่าง Modal และช่องแชท AI ไม่ถูกคีย์บอร์ดหรือ Home Bar บัง */
      .modal,
      [id*="Modal"],
      #singleProofViewer {
        padding-top: max(12px, env(safe-area-inset-top, 12px));
        padding-bottom: max(16px, env(safe-area-inset-bottom, 16px));
      }

      #chatModal,
      #aiChatModal,
      .lfIos28-kb-adjusted {
        transition: height 0.18s ease-out, bottom 0.18s ease-out;
      }

      /* แถบแนะนำ Add to Home Screen เฉพาะ iOS Safari */
      #${LF_IOS28_BANNER_ID} {
        position: fixed;
        left: 12px;
        right: 12px;
        bottom: calc(env(safe-area-inset-bottom, 0px) + 12px);
        z-index: 99999;
        background: linear-gradient(135deg, rgba(15, 23, 42, 0.97), rgba(30, 41, 59, 0.97));
        border: 1.5px solid #38bdf8;
        border-radius: 14px;
        padding: 12px 14px;
        color: #f8fafc;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.65);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        font-size: 12.5px;
        line-height: 1.45;
      }
      #${LF_IOS28_BANNER_ID} .lfIos28-banner-icon {
        font-size: 22px;
        flex-shrink: 0;
      }
      #${LF_IOS28_BANNER_ID} .lfIos28-banner-close {
        background: rgba(148, 163, 184, 0.2);
        border: 1px solid rgba(148, 163, 184, 0.4);
        color: #e2e8f0;
        border-radius: 8px;
        padding: 5px 9px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        flex-shrink: 0;
      }
    `;
    document.head.appendChild(style);
  }

  function lfIos28SetupVisualViewportKeyboardFix() {
    if (!window.visualViewport) return;

    const adjustForKeyboard = () => {
      const vv = window.visualViewport;
      const keyboardHeight = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      document.documentElement.style.setProperty('--lfIos28-kb-offset', `${keyboardHeight}px`);

      const chatInput = document.getElementById('chatInput');
      if (chatInput) {
        const chatBox = chatInput.closest('#chatModal, #aiChatModal, [id*="chat"], [class*="chat"]');
        if (chatBox) {
          chatBox.classList.add('lfIos28-kb-adjusted');
          if (keyboardHeight > 80) {
            chatBox.style.maxHeight = `${Math.max(240, vv.height - 16)}px`;
            chatBox.style.bottom = `${keyboardHeight}px`;
          } else {
            chatBox.style.maxHeight = '';
            chatBox.style.bottom = '';
          }
        }
        if (document.activeElement === chatInput && keyboardHeight > 80) {
          setTimeout(() => {
            chatInput.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }, 80);
        }
      }

      // เลื่อน input ที่กำลังโฟกัสอยู่ใน Modal ให้อยู่เหนือคีย์บอร์ด
      const activeEl = document.activeElement;
      if (activeEl && /^(INPUT|TEXTAREA|SELECT)$/.test(activeEl.tagName) && keyboardHeight > 80) {
        const parentModal = activeEl.closest('.modal, [id*="Modal"]');
        if (parentModal) {
          parentModal.style.paddingBottom = `${keyboardHeight + 20}px`;
          setTimeout(() => {
            activeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 80);
        }
      } else if (keyboardHeight <= 80) {
        document.querySelectorAll('.modal, [id*="Modal"]').forEach((m) => {
          m.style.paddingBottom = '';
        });
      }
    };

    window.visualViewport.addEventListener('resize', adjustForKeyboard);
    window.visualViewport.addEventListener('scroll', adjustForKeyboard);
  }

  /* ============================================================================
     5. ระบบแจ้งเตือนและตรวจจับเวลาเรียนเมื่อสลับแอปบน iOS (Background Resume & PWA Guide)
     ============================================================================ */
  let lfIos28LastResumeRun = 0;

  function lfIos28RunForegroundResumeSync() {
    const now = Date.now();
    if (now - lfIos28LastResumeRun < 2000) return;
    lfIos28LastResumeRun = now;

    if (typeof currentUser === 'undefined' || !currentUser) return;

    try {
      if (typeof window.checkUpcomingClassRoast === 'function') {
        window.checkUpcomingClassRoast();
      }
    } catch (e) {}

    try {
      if (typeof window.syncCloudSocialState === 'function') {
        window.syncCloudSocialState();
      }
    } catch (e) {}

    try {
      if (typeof window.processIncomingPvpQueue === 'function') {
        window.processIncomingPvpQueue();
      }
    } catch (e) {}

    try {
      if (typeof window.renderDashboard === 'function') {
        window.renderDashboard();
      }
    } catch (e) {}
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      lfIos28RunForegroundResumeSync();
    }
  });

  window.addEventListener('pageshow', (event) => {
    if (event.persisted || document.visibilityState === 'visible') {
      lfIos28RunForegroundResumeSync();
    }
  });

  function lfIos28RenderPwaInstallBanner() {
    // แสดงเฉพาะเมื่อเป็น iOS Safari และยังไม่ได้เปิดแบบ Standalone PWA
    if (!lfIos28IsAppleMobile || lfIos28IsStandalone) return;

    const dismissedAt = Number(localStorage.getItem(LF_IOS28_DISMISS_KEY) || 0);
    // หากผู้ใช้กดปิดไป ให้ซ่อนไว้ 24 ชม. ก่อนแสดงอีกครั้ง
    if (dismissedAt && Date.now() - dismissedAt < 24 * 60 * 60 * 1000) return;

    if (document.getElementById(LF_IOS28_BANNER_ID)) return;

    const banner = document.createElement('div');
    banner.id = LF_IOS28_BANNER_ID;
    banner.innerHTML = `
      <div class="lfIos28-banner-icon">📲</div>
      <div style="flex:1;">
        <div style="font-weight:900; color:#38bdf8; margin-bottom:2px;">
          ${lfIos28Txt('ติดตั้งเป็นแอป iOS (PWA) เพื่อรับแจ้งเตือนเต็มรูปแบบ', 'Install iOS App (PWA) for Full Notifications')}
        </div>
        <div style="color:#cbd5e1; font-size:11.5px;">
          ${lfIos28Txt(
            'แตะปุ่ม <b>แชร์ (Share ⬆️)</b> ด้านล่างของ Safari แล้วเลือก <b>"เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)"</b>',
            'Tap the Safari <b>Share (⬆️)</b> button below and select <b>"Add to Home Screen"</b>'
          )}
        </div>
      </div>
      <button type="button" class="lfIos28-banner-close" id="lfIos28ClosePwaBannerBtn">
        ${lfIos28Txt('รับทราบ', 'Got it')}
      </button>
    `;
    document.body.appendChild(banner);

    const closeBtn = document.getElementById('lfIos28ClosePwaBannerBtn');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        localStorage.setItem(LF_IOS28_DISMISS_KEY, String(Date.now()));
        banner.remove();
      });
    }
  }

  /* ============================================================================
     6. ระบบยืนยันพิกัด GPS บน iOS Safari (Geolocation Permission & Timeout Fallback)
     ============================================================================ */
  function lfIos28PatchGeolocation() {
    if (!navigator.geolocation || navigator.geolocation._lfIos28Patched) return;

    const origGetCurrentPosition = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);

    navigator.geolocation.getCurrentPosition = function(successCb, errorCb, userOptions = {}) {
      const mergedOpts = Object.assign({}, userOptions, {
        maximumAge: Math.max(Number(userOptions.maximumAge || 0), 15000),
        timeout: Math.min(Number(userOptions.timeout || 12000), 12000)
      });

      if (!lfIos28IsAppleMobile) {
        return origGetCurrentPosition(successCb, errorCb, mergedOpts);
      }

      // บน iPhone: ลองดึงพิกัดตามโหมดที่ขอไว้ก่อน หากใช้เวลานานเกินไป (TIMEOUT) ให้สลับเป็นโหมดมาตรฐานอัตโนมัติ
      origGetCurrentPosition(
        successCb,
        (err) => {
          if (err && (err.code === 3 || err.code === 2) && mergedOpts.enableHighAccuracy !== false) {
            origGetCurrentPosition(
              successCb,
              errorCb,
              {
                enableHighAccuracy: false,
                maximumAge: 30000,
                timeout: 10000
              }
            );
          } else if (typeof errorCb === 'function') {
            errorCb(err);
          }
        },
        mergedOpts
      );
    };

    navigator.geolocation._lfIos28Patched = true;
  }

  /* ============================================================================
     7. ระบบ Export / Import ไฟล์สำรองข้อมูลบน iOS (iOS Share Sheet & File Download)
     ============================================================================ */
  window.lfIos28DownloadOrShareFile = async function(contentStr, fileName, mimeType = 'application/json') {
    const blob = contentStr instanceof Blob
      ? contentStr
      : new Blob([contentStr], { type: mimeType });

    // 7.1 บน iOS Safari: ใช้ Web Share API (navigator.share) เพื่อเปิด iOS Share Sheet ("บันทึกลงแอปไฟล์")
    if (lfIos28IsAppleMobile && navigator.share && typeof File !== 'undefined') {
      try {
        const shareFile = new File([blob], fileName, { type: mimeType });
        if (!navigator.canShare || navigator.canShare({ files: [shareFile] })) {
          await navigator.share({
            files: [shareFile],
            title: fileName
          });
          return true;
        }
      } catch (err) {
        // หากผู้ใช้กดยกเลิก Share Sheet ไม่ต้องเปิดแท็บซ้ำ
        if (err && err.name === 'AbortError') return false;
      }
    }

    // 7.2 Fallback: ดาวน์โหลดผ่านลิงก์ หรือเปิด Blob URL ในแท็บสำรองบน iOS
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = fileName;
    a.rel = 'noopener';

    if (lfIos28IsAppleMobile) {
      a.target = '_blank';
    }

    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    setTimeout(() => {
      URL.revokeObjectURL(blobUrl);
    }, 60000);
    return true;
  };

  // ห่อฟังก์ชัน Export ข้อมูลสำรองเดิม (ถ้ามี) ให้รองรับ iOS Share Sheet
  ['exportBackupData', 'exportUserData', 'downloadBackupJson', 'exportData'].forEach((fnName) => {
    const origFn = window[fnName];
    if (typeof origFn === 'function') {
      window[fnName] = function() {
        if (lfIos28IsAppleMobile && typeof currentUser !== 'undefined' && currentUser) {
          try {
            const payload = JSON.stringify(currentUser, null, 2);
            const dateTag = new Date().toISOString().slice(0, 10);
            window.lfIos28DownloadOrShareFile(payload, `lifeflow_backup_${dateTag}.json`, 'application/json');
            return;
          } catch (e) {}
        }
        return origFn.apply(this, arguments);
      };
    }
  });

  // ตรวจสอบ Input สำหรับ Import ไฟล์สำรองบน iOS ให้เลือกไฟล์ .json จากแอป Files ได้ง่ายขึ้น
  function lfIos28FixBackupImportInputs() {
    document.querySelectorAll('input[type="file"]').forEach((inp) => {
      const accept = (inp.getAttribute('accept') || '').toLowerCase();
      if (accept.includes('json')) {
        inp.setAttribute('accept', '.json,application/json,text/plain');
      }
    });
  }

  /* ============================================================================
     เริ่มต้นระบบทั้งหมดแบบ Non-Destructive
     ============================================================================ */
  function lfIos28Boot() {
    lfIos28InjectViewportAndSafeAreaStyles();
    lfIos28SetupVisualViewportKeyboardFix();
    lfIos28SetupLocalAudioParity();
    lfIos28PatchGeolocation();
    lfIos28FixBackupImportInputs();
    lfIos28RenderPwaInstallBanner();

    // ดัก User Gesture ครั้งแรกเพื่อปลดล็อกเสียงและเสียงพูดบน iOS
    const gestureEvents = ['touchstart', 'click', 'keydown'];
    const onFirstGesture = () => {
      lfIos28UnlockMediaEngines();
      gestureEvents.forEach((evt) => {
        document.removeEventListener(evt, onFirstGesture, true);
      });
    };
    gestureEvents.forEach((evt) => {
      document.addEventListener(evt, onFirstGesture, { capture: true, passive: true });
    });

    // เฝ้าดู DOM ที่ถูกสร้างใหม่ (เช่น Modal หรือ Input ใหม่) เพื่อให้มั่นใจว่า font-size >= 16px และ Audio/File Input พร้อมใช้งาน
    const domObserver = new MutationObserver((mutations) => {
      let hasNewNodes = false;
      for (const m of mutations) {
        if (m.addedNodes && m.addedNodes.length > 0) {
          hasNewNodes = true;
          break;
        }
      }
      if (!hasNewNodes) return;

      document.querySelectorAll('audio').forEach((el) => {
        if (el.dataset.lfIos28Bound !== '1') {
          lfIos28SetupLocalAudioParity();
        }
      });
      lfIos28FixBackupImportInputs();
    });

    if (document.body) {
      domObserver.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', lfIos28Boot);
  } else {
    lfIos28Boot();
  }
})();
/* === 29. IOS SAFARI IMMEDIATE ROOM & SEC CAPTURE FIX === */
(function lf28InitImmediateRoomSecCapture() {
  const LF28_BADGE_CLASS = 'lf28-room-sec-badge';
  const LF28_STYLE_ID = 'lf28RoomSecStyles';

  window._lf28DraftRoom = window._lf28DraftRoom || '';
  window._lf28DraftSec = window._lf28DraftSec || '';
  let lf28LockedRoom = '';
  let lf28LockedSec = '';
  let lf28LockTimestamp = 0;
  let lf28LastSavedClassId = null;

  function lf28IsEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function lf28FormatTag(roomVal, secVal) {
    const r = String(roomVal || '').trim();
    const s = String(secVal || '').trim();
    if (!r && !s) return '';
    const isEn = lf28IsEn();
    const parts = [];
    if (r) parts.push(`${isEn ? 'Room' : 'ห้อง'} ${r}`);
    if (s) parts.push(`Sec ${s}`);
    return `(${parts.join(' • ')})`;
  }

  function lf28InjectStyles() {
    if (document.getElementById(LF28_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = LF28_STYLE_ID;
    style.textContent = `
      .${LF28_BADGE_CLASS} {
        display: inline-block;
        margin-left: 6px;
        padding: 1px 6px;
        border-radius: 6px;
        font-size: 11px;
        font-weight: 800;
        color: #38bdf8;
        background: rgba(56, 189, 248, 0.14);
        border: 1px solid rgba(56, 189, 248, 0.35);
        vertical-align: middle;
      }
    `;
    document.head.appendChild(style);
  }

  /* --- 1. ดักจับค่าแบบ Real-time และ Pre-submit (Capture Phase) --- */
  function lf28ReadLiveInputs() {
    const roomEl = document.getElementById('addonClassRoomInput');
    const secEl = document.getElementById('addonClassSecInput');
    if (roomEl && typeof roomEl.value === 'string') {
      const v = roomEl.value.trim();
      if (v !== '' || document.activeElement === roomEl) {
        window._lf28DraftRoom = v;
      }
    }
    if (secEl && typeof secEl.value === 'string') {
      const v = secEl.value.trim();
      if (v !== '' || document.activeElement === secEl) {
        window._lf28DraftSec = v;
      }
    }
  }

  function lf28LockCurrentDraft() {
    lf28ReadLiveInputs();
    const r = String(window._lf28DraftRoom || '').trim();
    const s = String(window._lf28DraftSec || '').trim();
    if (r || s) {
      lf28LockedRoom = r;
      lf28LockedSec = s;
      lf28LockTimestamp = Date.now();
    }
  }

  function lf28GetActiveDraft() {
    lf28ReadLiveInputs();
    // ใช้ค่าที่ล็อกไว้ก่อน form.reset() หากเพิ่งกดบันทึกไม่เกิน 8 วินาที
    if ((lf28LockedRoom || lf28LockedSec) && (Date.now() - lf28LockTimestamp < 8000)) {
      return { room: lf28LockedRoom, sec: lf28LockedSec };
    }
    return {
      room: String(window._lf28DraftRoom || '').trim(),
      sec: String(window._lf28DraftSec || '').trim()
    };
  }

  function lf28ClearDraftCache() {
    window._lf28DraftRoom = '';
    window._lf28DraftSec = '';
    lf28LockedRoom = '';
    lf28LockedSec = '';
    lf28LockTimestamp = 0;
  }

  function lf28IsClassFormTarget(target) {
    if (!target || !(target instanceof Element)) return false;
    const form = target.closest('form');
    if (form && (form.querySelector('#addonClassRoomInput') || form.querySelector('#addonClassSecInput'))) {
      return true;
    }
    const container = target.closest('div, section, form');
    if (container && (container.querySelector('#addonClassRoomInput') || container.querySelector('#addonClassSecInput'))) {
      const btn = target.closest('button, input[type="submit"]');
      if (btn) return true;
    }
    return false;
  }

  // ดักพิมพ์แบบ Real-time
  ['input', 'change', 'keyup', 'blur'].forEach((evtName) => {
    document.addEventListener(evtName, (e) => {
      const id = e.target?.id;
      if (id === 'addonClassRoomInput' || id === 'addonClassSecInput') {
        lf28ReadLiveInputs();
      }
    }, true);
  });

  // ดัก Pre-submit (Capture Phase) ก่อนที่ form.reset() ของโค้ดหลักจะทำงานบน iOS Safari
  ['pointerdown', 'touchstart', 'mousedown', 'click'].forEach((evtName) => {
    document.addEventListener(evtName, (e) => {
      if (lf28IsClassFormTarget(e.target)) {
        lf28LockCurrentDraft();
      }
    }, true);
  });

  document.addEventListener('submit', (e) => {
    if (lf28IsClassFormTarget(e.target)) {
      lf28LockCurrentDraft();
    }
  }, true);

  /* --- 2. ผูกค่า Room & Sec เข้ากับรายวิชาใหม่ทันที (Zero-Delay Hook) --- */
  function lf28AttachRoomSecToNewClasses() {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) {
      return false;
    }

    const draft = lf28GetActiveDraft();
    let attached = false;

    // วนตรวจจากรายการล่าสุดย้อนกลับ เพื่อจับรายวิชาใหม่ที่เพิ่งถูกเพิ่มเข้ามา
    for (let i = currentUser.items.length - 1; i >= 0; i--) {
      const item = currentUser.items[i];
      if (!item || item.type !== 'class') continue;

      const hasRoom = Boolean(String(item.room || '').trim());
      const hasSec = Boolean(String(item.sec || '').trim());

      if (!hasRoom && !hasSec && (draft.room || draft.sec)) {
        if (draft.room) item.room = draft.room;
        if (draft.sec) item.sec = draft.sec;
        lf28LastSavedClassId = item.id;
        attached = true;
        break;
      }

      // หากรายวิชาล่าสุดมีค่าครบแล้วให้หยุดค้นหา
      if (hasRoom || hasSec) break;
    }

    if (attached) {
      lf28ClearDraftCache();
    }
    return attached;
  }

  /* --- 3. ป้องกันการเขียนทับค่าว่าง (Guard Object Properties) --- */
  function lf28ProtectClassItemFields() {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) {
      return;
    }

    currentUser.items.forEach((item) => {
      if (!item || item.type !== 'class' || item._lf28Guarded) return;

      let _roomVal = String(item.room || '').trim();
      let _secVal = String(item.sec || '').trim();

      try {
        Object.defineProperty(item, 'room', {
          configurable: true,
          enumerable: true,
          get() {
            return _roomVal;
          },
          set(nextVal) {
            const cleaned = String(nextVal ?? '').trim();
            // ป้องกัน setTimeout เดิมเอาค่าว่างหลัง form.reset() มาทับค่าที่เพิ่งบันทึกสำเร็จ
            if (cleaned === '' && _roomVal !== '' && item.id === lf28LastSavedClassId) {
              return;
            }
            _roomVal = cleaned;
          }
        });

        Object.defineProperty(item, 'sec', {
          configurable: true,
          enumerable: true,
          get() {
            return _secVal;
          },
          set(nextVal) {
            const cleaned = String(nextVal ?? '').trim();
            if (cleaned === '' && _secVal !== '' && item.id === lf28LastSavedClassId) {
              return;
            }
            _secVal = cleaned;
          }
        });

        item._lf28Guarded = true;
      } catch (e) {}
    });
  }

  /* --- 4. บังคับอัปเดต DOM ทันทีหลัง renderAll() เสร็จ --- */
  window.lf28SyncRoomSecBadges = function() {
    lf28InjectStyles();
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) {
      return;
    }

    const classItems = currentUser.items.filter((it) => it && it.type === 'class' && (it.room || it.sec));
    if (!classItems.length) return;

    // 4.1 อัปเดตในหน้ารายการ "1. การเข้าเรียน" และหน้าหลัก (#todayList)
    const candidateContainers = [
      document.getElementById('todayList'),
      document.getElementById('classList'),
      document.getElementById('attendanceList'),
      document.getElementById('scheduleList')
    ].filter(Boolean);

    // ค้นหาจากทุกการ์ดที่มีปุ่มเช็คชื่อหรือแก้ไขรายวิชา
    const rowNodes = new Set();
    candidateContainers.forEach((box) => {
      box.querySelectorAll('div, li').forEach((el) => {
        if (el.children.length > 0 && el.textContent.trim().length > 0) {
          rowNodes.add(el);
        }
      });
    });

    classItems.forEach((cls) => {
      const tagText = lf28FormatTag(cls.room, cls.sec);
      if (!tagText) return;
      const titleStr = String(cls.title || cls.name || '').trim();
      if (!titleStr) return;

      // อัปเดตป้ายที่มีอยู่แล้วให้ตรงภาษาปัจจุบัน (TH / EN)
      document.querySelectorAll(`.${LF28_BADGE_CLASS}[data-lf28-id="${cls.id}"]`).forEach((b) => {
        if (b.textContent !== tagText) b.textContent = tagText;
      });

      // ค้นหา Element ที่แสดงชื่อวิชานี้ใน #todayList และรายการเข้าเรียน
      rowNodes.forEach((node) => {
        const html = node.innerHTML || '';
        const text = node.textContent || '';
        // ตรวจสอบว่าเป็นแถวของวิชานี้ (จับคู่จาก ID ใน onclick หรือชื่อวิชา + เวลา)
        const matchesId = cls.id && html.includes(String(cls.id));
        const matchesTitle = text.includes(titleStr) && (!cls.start || text.includes(cls.start));

        if (!matchesId && !matchesTitle) return;
        // หลีกเลี่ยงกล่องแม่ชั้นนอกสุด ให้เจาะจงที่กล่องรายการย่อย
        if (node.querySelectorAll('button').length > 4) return;
        if (text.includes(tagText) || text.includes(`Sec ${cls.sec}`) && cls.room && text.includes(cls.room)) {
          return;
        }

        // หา element หัวข้อชื่อวิชาเพื่อแทรกป้ายต่อท้ายทันที
        const titleEl = Array.from(node.querySelectorAll('strong, b, span, div')).find((el) => {
          const t = el.textContent.trim();
          return el.children.length === 0 && t === titleStr;
        });

        if (titleEl && !titleEl.parentElement.querySelector(`.${LF28_BADGE_CLASS}`)) {
          const badge = document.createElement('span');
          badge.className = LF28_BADGE_CLASS;
          badge.setAttribute('data-lf28-id', String(cls.id || ''));
          badge.textContent = tagText;
          titleEl.insertAdjacentElement('afterend', badge);
        }
      });

      // 4.2 อัปเดตในตาราง Grid (Timetable Grid)
      const gridCells = document.querySelectorAll('[onclick*="inspectGridClass"], .grid-class-card, [data-class-id]');
      gridCells.forEach((cell) => {
        const onclickAttr = cell.getAttribute('onclick') || '';
        const dataId = cell.getAttribute('data-class-id') || '';
        const isMatch = (cls.id && (onclickAttr.includes(String(cls.id)) || dataId === String(cls.id))) ||
                        (cell.textContent.includes(titleStr) && (!cls.start || cell.textContent.includes(cls.start)));

        if (!isMatch) return;
        if (cell.textContent.includes(tagText)) return;

        const existingGridBadge = cell.querySelector(`.${LF28_BADGE_CLASS}`);
        if (existingGridBadge) {
          existingGridBadge.textContent = tagText;
          return;
        }

        const badge = document.createElement('div');
        badge.className = LF28_BADGE_CLASS;
        badge.style.marginLeft = '0';
        badge.style.marginTop = '2px';
        badge.style.fontSize = '10px';
        badge.setAttribute('data-lf28-id', String(cls.id || ''));
        badge.textContent = tagText;
        cell.appendChild(badge);
      });
    });
  };

  /* --- 5. ห่อหุ้ม window.saveCurrentUser และ window.renderAll แบบ Non-Destructive --- */
  const _lf28PrevSaveCurrentUser = window.saveCurrentUser;
  window.saveCurrentUser = function() {
    lf28AttachRoomSecToNewClasses();
    lf28ProtectClassItemFields();
    const res = typeof _lf28PrevSaveCurrentUser === 'function'
      ? _lf28PrevSaveCurrentUser.apply(this, arguments)
      : undefined;
    setTimeout(() => {
      if (typeof window.lf28SyncRoomSecBadges === 'function') {
        window.lf28SyncRoomSecBadges();
      }
    }, 0);
    return res;
  };

  const _lf28PrevRenderAll = window.renderAll;
  window.renderAll = function() {
    lf28AttachRoomSecToNewClasses();
    lf28ProtectClassItemFields();
    const res = typeof _lf28PrevRenderAll === 'function'
      ? _lf28PrevRenderAll.apply(this, arguments)
      : undefined;
    window.lf28SyncRoomSecBadges();
    // รันซ้ำอีกครั้งหลัง Microtask เผื่อ Add-on ส่วนอื่นวาด DOM ต่อท้าย
    setTimeout(() => {
      window.lf28SyncRoomSecBadges();
    }, 30);
    return res;
  };

  // รองรับการอัปเดตภาษาของป้าย (ห้อง ... • Sec ...) ทันทีเมื่อกดปุ่มสลับภาษา TH / EN
  const _lf28PrevToggleAddonForceLang = window.toggleAddonForceLang;
  window.toggleAddonForceLang = function() {
    const res = typeof _lf28PrevToggleAddonForceLang === 'function'
      ? _lf28PrevToggleAddonForceLang.apply(this, arguments)
      : undefined;
    window.lf28SyncRoomSecBadges();
    return res;
  };

  // เริ่มทำงานทันทีที่โหลดสคริปต์
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      lf28ProtectClassItemFields();
      window.lf28SyncRoomSecBadges();
    });
  } else {
    lf28ProtectClassItemFields();
    window.lf28SyncRoomSecBadges();
  }
})();
/* === 30. INDEPENDENT RPG LEVEL, EXP, SCALING MAX HP & COMPANION UI ENGINE === */
(function lfExp30InitRpgLevelEngine() {
  const LF_EXP30_STYLE_ID = 'lfExp30Styles';
  const LF_EXP30_BANNER_ID = 'lfExp30LevelUpBanner';

  let _lfExp30Busy = false;
  let _lfExp30LastHpPct = null;
  let _lfExp30BannerTimer = null;

  function lfExp30IsEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function lfExp30Txt(thStr, enStr) {
    return lfExp30IsEn() ? enStr : thStr;
  }

  function lfExp30TodayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function lfExp30YesterdayKey() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  /* ============================================================================
     1. โครงสร้างข้อมูลและสูตรคำนวณ (Data Schema & Formula)
     ============================================================================ */
  window.lfExp30RequiredExpForLevel = function(lv) {
    const safeLv = Math.max(1, Math.floor(Number(lv) || 1));
    return safeLv * 100;
  };

  window.lfExp30GetMaxHp = function(lv) {
    const safeLv = Math.max(1, Math.floor(Number(lv) || 1));
    return 100 + (safeLv - 1) * 20;
  };

  window.lfExp30GetRankTitle = function(lv) {
    const safeLv = Math.max(1, Math.floor(Number(lv) || 1));
    if (safeLv >= 20) {
      return {
        tier: 'sovereign',
        icon: '👑',
        label: lfExp30Txt('ราชันย์ไร้พ่าย', 'Discipline Sovereign')
      };
    }
    if (safeLv >= 10) {
      return {
        tier: 'master',
        icon: '🔮',
        label: lfExp30Txt('จอมเวทผู้คุมเวลา', 'Time Master')
      };
    }
    if (safeLv >= 5) {
      return {
        tier: 'warrior',
        icon: '⚔️',
        label: lfExp30Txt('นักรบแห่งความสม่ำเสมอ', 'Disciplined Warrior')
      };
    }
    return {
      tier: 'novice',
      icon: '🌱',
      label: lfExp30Txt('ผู้เริ่มต้นฝึกวินัย', 'Novice')
    };
  };

  // ตรวจสอบความถูกต้องของ Schema ป้องกัน NaN / Undefined และซิงก์ actualHp <-> hp%
  window.lfExp30NormalizeUserStats = function(userObj) {
    const u = userObj || (typeof currentUser !== 'undefined' ? currentUser : null);
    if (!u || typeof u !== 'object') return false;

    let changed = false;

    let lv = Math.floor(Number(u.level));
    if (!Number.isFinite(lv) || lv < 1) {
      lv = 1;
      u.level = 1;
      changed = true;
    }

    let exp = Math.floor(Number(u.exp));
    if (!Number.isFinite(exp) || exp < 0) {
      exp = 0;
      u.exp = 0;
      changed = true;
    }

    let streak = Math.floor(Number(u.expStreakDays));
    if (!Number.isFinite(streak) || streak < 0) {
      streak = 0;
      u.expStreakDays = 0;
      changed = true;
    }

    const maxHp = window.lfExp30GetMaxHp(lv);
    let rawHpPct = Number(u.hp);
    if (!Number.isFinite(rawHpPct)) {
      rawHpPct = 100;
      u.hp = 100;
      changed = true;
    }
    rawHpPct = Math.max(0, Math.min(100, rawHpPct));

    let actualHp = Number(u.actualHp);
    if (!Number.isFinite(actualHp) || actualHp < 0) {
      actualHp = Math.round((rawHpPct / 100) * maxHp);
      u.actualHp = actualHp;
      changed = true;
    }

    // หากระบบอื่น (เช่น PvP หรือการโดนหัก HP) ปรับค่า currentUser.hp% เปลี่ยนไป ให้คำนวณ actualHp ตามสัดส่วน
    if (_lfExp30LastHpPct !== null && Math.abs(rawHpPct - _lfExp30LastHpPct) >= 1) {
      const expectedPct = Math.round((actualHp / maxHp) * 100);
      if (Math.abs(rawHpPct - expectedPct) >= 1) {
        actualHp = Math.max(0, Math.min(maxHp, Math.round((rawHpPct / 100) * maxHp)));
        u.actualHp = actualHp;
        changed = true;
      }
    }

    actualHp = Math.max(0, Math.min(maxHp, Math.round(actualHp)));
    if (u.actualHp !== actualHp) {
      u.actualHp = actualHp;
      changed = true;
    }

    const syncedPct = Math.max(0, Math.min(100, Math.round((actualHp / maxHp) * 100)));
    if (u.hp !== syncedPct) {
      u.hp = syncedPct;
      changed = true;
    }
    _lfExp30LastHpPct = syncedPct;

    return changed;
  };

  /* ============================================================================
     2. CSS & แบนเนอร์แจ้งเตือน Level Up
     ============================================================================ */
  function lfExp30InjectStyles() {
    if (document.getElementById(LF_EXP30_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = LF_EXP30_STYLE_ID;
    style.textContent = `
      .lfExp30-header-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        flex-wrap: wrap;
        margin-bottom: 6px;
      }
      .lfExp30-rank-badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 10.5px;
        font-weight: 800;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(16, 185, 129, 0.16);
        border: 1px solid rgba(16, 185, 129, 0.45);
        color: #6ee7b7;
        white-space: nowrap;
      }
      .lfExp30-rank-badge.tier-warrior {
        background: rgba(56, 189, 248, 0.16);
        border-color: rgba(56, 189, 248, 0.45);
        color: #7dd3fc;
      }
      .lfExp30-rank-badge.tier-master {
        background: rgba(168, 85, 247, 0.18);
        border-color: rgba(168, 85, 247, 0.5);
        color: #d8b4fe;
      }
      .lfExp30-rank-badge.tier-sovereign {
        background: linear-gradient(90deg, rgba(245, 158, 11, 0.25), rgba(234, 179, 8, 0.25));
        border-color: #fbbf24;
        color: #fde68a;
      }
      .lfExp30-pts-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 10.5px;
        font-weight: 900;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(245, 158, 11, 0.16);
        border: 1px solid rgba(245, 158, 11, 0.45);
        color: #fcd34d;
        white-space: nowrap;
      }
      .lfExp30-streak-pill {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        font-size: 10px;
        font-weight: 800;
        padding: 2px 7px;
        border-radius: 999px;
        background: rgba(249, 115, 22, 0.16);
        border: 1px solid rgba(249, 115, 22, 0.42);
        color: #fdba74;
        white-space: nowrap;
      }
      .lfExp30-bars-wrap {
        display: flex;
        flex-direction: column;
        gap: 6px;
        width: 100%;
        margin-top: 4px;
      }
      .lfExp30-bar-group {
        width: 100%;
      }
      .lfExp30-bar-label {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 10.5px;
        font-weight: 800;
        margin-bottom: 2px;
        color: #e2e8f0;
      }
      .lfExp30-bar-track {
        width: 100%;
        height: 8px;
        background: rgba(15, 23, 42, 0.85);
        border: 1px solid rgba(148, 163, 184, 0.28);
        border-radius: 999px;
        overflow: hidden;
      }
      .lfExp30-bar-fill-hp {
        height: 100%;
        background: linear-gradient(90deg, #ef4444, #f87171);
        border-radius: 999px;
        transition: width 0.35s ease;
      }
      .lfExp30-bar-fill-hp.is-healthy {
        background: linear-gradient(90deg, #f43f5e, #fb7185);
      }
      .lfExp30-bar-fill-exp {
        height: 100%;
        background: linear-gradient(90deg, #10b981, #fbbf24);
        border-radius: 999px;
        transition: width 0.35s ease;
      }
      #${LF_EXP30_BANNER_ID} {
        position: fixed;
        top: max(16px, env(safe-area-inset-top, 16px));
        left: 50%;
        transform: translateX(-50%) translateY(-16px);
        z-index: 100000;
        width: min(92vw, 390px);
        background: linear-gradient(135deg, #064e3b, #0f172a 55%, #78350f);
        border: 2px solid #fbbf24;
        border-radius: 16px;
        padding: 12px 16px;
        color: #fef3c7;
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.75), 0 0 20px rgba(251, 191, 36, 0.35);
        text-align: center;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.25s ease, transform 0.25s ease;
      }
      #${LF_EXP30_BANNER_ID}.is-visible {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
        pointer-events: auto;
      }
    `;
    document.head.appendChild(style);
  }

  function lfExp30ShowLevelUpBanner(newLevel, maxHp, rankObj) {
    lfExp30InjectStyles();
    let banner = document.getElementById(LF_EXP30_BANNER_ID);
    if (!banner) {
      banner = document.createElement('div');
      banner.id = LF_EXP30_BANNER_ID;
      document.body.appendChild(banner);
    }

    banner.innerHTML = `
      <div style="font-size:11px; font-weight:900; letter-spacing:1px; color:#fbbf24; text-transform:uppercase;">
        ✨ ${lfExp30Txt('อัปเลเวลสำเร็จ! (LEVEL UP)', 'LEVEL UP!')} ✨
      </div>
      <div style="font-size:18px; font-weight:900; color:#ffffff; margin:2px 0;">
        Lv.${newLevel} • ${rankObj.icon} ${rankObj.label}
      </div>
      <div style="font-size:12px; font-weight:700; color:#6ee7b7;">
        ${lfExp30Txt(
          `Max HP +20 (เต็ม ${maxHp}/${maxHp}) & ฟื้นฟูเลือดเต็ม 100%!`,
          `Max HP +20 (Full ${maxHp}/${maxHp}) & 100% Full Heal!`
        )}
      </div>
    `;

    requestAnimationFrame(() => {
      banner.classList.add('is-visible');
    });

    if (_lfExp30BannerTimer) clearTimeout(_lfExp30BannerTimer);
    _lfExp30BannerTimer = setTimeout(() => {
      banner.classList.remove('is-visible');
    }, 4500);
  }

  /* ============================================================================
     3. ระบบให้รางวัล EXP, คำนวณ Streak Bonus และจัดการ Level Up
     ============================================================================ */
  function lfExp30UpdateDailyStreak() {
    if (typeof currentUser === 'undefined' || !currentUser) return 0;
    const today = lfExp30TodayKey();
    const yesterday = lfExp30YesterdayKey();
    const lastDate = String(currentUser.lastExpStreakDate || '');

    if (lastDate === today) {
      return Math.max(1, Number(currentUser.expStreakDays) || 1);
    }
    if (lastDate === yesterday) {
      currentUser.expStreakDays = (Math.floor(Number(currentUser.expStreakDays)) || 0) + 1;
    } else {
      currentUser.expStreakDays = 1;
    }
    currentUser.lastExpStreakDate = today;
    return currentUser.expStreakDays;
  }

  window.lfExp30GetStreakBonusRate = function() {
    if (typeof currentUser === 'undefined' || !currentUser) return 0;
    const days = Math.max(0, Math.floor(Number(currentUser.expStreakDays) || 0));
    if (days <= 1) return 0;
    // เพิ่มวันละ +5% สูงสุด +50%
    return Math.min(0.50, (days - 1) * 0.05);
  };

  window.lfExp30GrantExp = function(baseAmount, reasonLabel = '') {
    if (typeof currentUser === 'undefined' || !currentUser) return null;
    const base = Math.max(0, Math.floor(Number(baseAmount) || 0));
    if (base <= 0) return null;

    window.lfExp30NormalizeUserStats(currentUser);
    lfExp30UpdateDailyStreak();

    const bonusRate = window.lfExp30GetStreakBonusRate();
    const gainedExp = Math.round(base * (1 + bonusRate));

    currentUser.exp = (Math.floor(Number(currentUser.exp)) || 0) + gainedExp;
    let currentLv = Math.max(1, Math.floor(Number(currentUser.level) || 1));
    let leveledUpCount = 0;

    while (currentUser.exp >= window.lfExp30RequiredExpForLevel(currentLv)) {
      const req = window.lfExp30RequiredExpForLevel(currentLv);
      currentUser.exp -= req;
      currentLv += 1;
      leveledUpCount += 1;
    }

    currentUser.level = currentLv;

    if (leveledUpCount > 0) {
      const newMaxHp = window.lfExp30GetMaxHp(currentLv);
      currentUser.actualHp = newMaxHp;
      currentUser.hp = 100;
      _lfExp30LastHpPct = 100;

      const rankObj = window.lfExp30GetRankTitle(currentLv);
      lfExp30ShowLevelUpBanner(currentLv, newMaxHp, rankObj);

      try {
        if (typeof window.fireConfetti === 'function') {
          window.fireConfetti();
        }
      } catch (e) {}

      try {
        if (typeof window.triggerRpgCompanionCelebrate === 'function') {
          window.triggerRpgCompanionCelebrate();
        }
      } catch (e) {}
    } else {
      window.lfExp30NormalizeUserStats(currentUser);
    }

    if (!_lfExp30Busy) {
      _lfExp30Busy = true;
      try {
        if (typeof window.saveCurrentUser === 'function') {
          window.saveCurrentUser();
        }
      } finally {
        _lfExp30Busy = false;
      }
    }

    window.lfExp30RenderCompanionUI();
    return { gainedExp, leveledUpCount, level: currentUser.level, exp: currentUser.exp, reason: reasonLabel };
  };

  /* ============================================================================
     4. การอัปเดต UI กล่องตัวละคร (#addonRpgCompanionBox)
     ============================================================================ */
  window.lfExp30RenderCompanionUI = function() {
    lfExp30InjectStyles();
    if (typeof currentUser === 'undefined' || !currentUser) return;

    window.lfExp30NormalizeUserStats(currentUser);

    const box = document.getElementById('addonRpgCompanionBox');
    if (!box) return;

    const lv = Math.max(1, Math.floor(Number(currentUser.level) || 1));
    const curExp = Math.max(0, Math.floor(Number(currentUser.exp) || 0));
    const reqExp = window.lfExp30RequiredExpForLevel(lv);
    const expPct = Math.max(0, Math.min(100, Math.round((curExp / reqExp) * 100)));

    const maxHp = window.lfExp30GetMaxHp(lv);
    const actualHp = Math.max(0, Math.min(maxHp, Math.round(Number(currentUser.actualHp) || 0)));
    const hpPct = Math.max(0, Math.min(100, Math.round((actualHp / maxHp) * 100)));

    const pts = Math.floor(Number(currentUser.points) || 0);
    const streakDays = Math.max(0, Math.floor(Number(currentUser.expStreakDays) || 0));
    const bonusPct = Math.round(window.lfExp30GetStreakBonusRate() * 100);
    const rankObj = window.lfExp30GetRankTitle(lv);

    // 4.1 อัปเดตตัวเลข Lv. เดิมในกล่องตัวละครให้ใช้ currentUser.level จริงแทน Math.floor(pts / 20) + 1
    const textWalker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = textWalker.nextNode())) {
      const val = node.nodeValue || '';
      if (/Lv\.\s*\d+/i.test(val)) {
        const replaced = val.replace(/Lv\.\s*\d+/i, `Lv.${lv}`);
        if (replaced !== val) {
          node.nodeValue = replaced;
        }
      }
    }

    // 4.2 ซ่อนแถบ PTS เดิมในกล่องตัวละคร (ถ้ามี) เพื่อไม่ให้สับสนกับหลอด EXP ใหม่
    box.querySelectorAll('div, span').forEach((el) => {
      if (el.closest('.lfExp30-bars-wrap') || el.closest('.lfExp30-header-row')) return;
      const txt = (el.textContent || '').trim();
      if (/^(PTS|Points)\s*[:：]?\s*-?\d+/i.test(txt) && el.children.length === 0) {
        const row = el.parentElement;
        if (row && row !== box && row.textContent.trim().length < 40) {
          row.style.display = 'none';
        } else {
          el.style.display = 'none';
        }
      }
      if (/^HP\s*[:：]?\s*\d+\s*%/i.test(txt) && el.children.length === 0) {
        const row = el.parentElement;
        if (row && row !== box && row.textContent.trim().length < 30) {
          row.style.display = 'none';
        } else {
          el.style.display = 'none';
        }
      }
    });

    // 4.3 แทรกหรืออัปเดตแถบฉายา + ป้าย PTS Badge มุมบน
    let headerRow = box.querySelector('.lfExp30-header-row');
    if (!headerRow) {
      headerRow = document.createElement('div');
      headerRow.className = 'lfExp30-header-row';
      box.insertBefore(headerRow, box.firstChild);
    }

    headerRow.innerHTML = `
      <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
        <span class="lfExp30-rank-badge tier-${rankObj.tier}">
          ${rankObj.icon} Lv.${lv} ${rankObj.label}
        </span>
        ${streakDays > 1 ? `
          <span class="lfExp30-streak-pill" title="Daily EXP Streak Bonus">
            🔥 ${streakDays}d (+${bonusPct}% EXP)
          </span>
        ` : ''}
      </div>
      <span class="lfExp30-pts-pill">
        🪙 ${pts.toLocaleString()} PTS
      </span>
    `;

    // 4.4 แทรกหรืออัปเดตหลอด HP (actualHp / maxHp (hp%)) และหลอด EXP (currentExp / requiredExp)
    let barsWrap = box.querySelector('.lfExp30-bars-wrap');
    if (!barsWrap) {
      barsWrap = document.createElement('div');
      barsWrap.className = 'lfExp30-bars-wrap';
      box.appendChild(barsWrap);
    }

    barsWrap.innerHTML = `
      <div class="lfExp30-bar-group">
        <div class="lfExp30-bar-label">
          <span>❤️ HP: ${actualHp} / ${maxHp} (${hpPct}%)</span>
          <span style="color:${hpPct <= 30 ? '#f87171' : '#94a3b8'};">
            ${hpPct <= 30 ? lfExp30Txt('⚠️ บาดเจ็บ', '⚠️ Critical') : lfExp30Txt('พร้อมลุย', 'Ready')}
          </span>
        </div>
        <div class="lfExp30-bar-track">
          <div class="lfExp30-bar-fill-hp ${hpPct > 30 ? 'is-healthy' : ''}" style="width:${hpPct}%;"></div>
        </div>
      </div>
      <div class="lfExp30-bar-group">
        <div class="lfExp30-bar-label">
          <span style="color:#6ee7b7;">✨ EXP: ${curExp.toLocaleString()} / ${reqExp.toLocaleString()} (${expPct}%)</span>
          <span style="color:#fcd34d;">Lv.${lv} ➔ ${lv + 1}</span>
        </div>
        <div class="lfExp30-bar-track">
          <div class="lfExp30-bar-fill-exp" style="width:${expPct}%;"></div>
        </div>
      </div>
    `;
  };

  /* ============================================================================
     5. แหล่งที่มาของการได้รับ EXP (Auto EXP Hooks แบบ Non-Destructive)
     ============================================================================ */
  // 5.1 เข้าเรียนตรงเวลา (attendClass = true): รับ +25 EXP
  const _lfExp30PrevAttendClass = window.attendClass;
  if (typeof _lfExp30PrevAttendClass === 'function') {
    window.attendClass = async function(id) {
      const targetItem = (typeof currentUser !== 'undefined' && Array.isArray(currentUser?.items))
        ? currentUser.items.find((it) => String(it.id) === String(id))
        : null;
      const wasDone = Boolean(targetItem?.done);

      const res = await _lfExp30PrevAttendClass.apply(this, arguments);

      const nowDone = Boolean(targetItem?.done);
      if (!wasDone && nowDone) {
        window.lfExp30GrantExp(25, 'attendClass');
      }
      return res;
    };
  }

  // 5.2 ส่งงาน / อ่านหนังสือ / โฟกัส (submitProof): รับ +40 EXP
  const _lfExp30PrevSubmitProof = window.submitProof;
  if (typeof _lfExp30PrevSubmitProof === 'function') {
    window.submitProof = async function() {
      const prevLogsLen = (typeof currentUser !== 'undefined' && Array.isArray(currentUser?.proofLogs))
        ? currentUser.proofLogs.length
        : 0;
      const prevPts = Number(currentUser?.points || 0);

      const res = await _lfExp30PrevSubmitProof.apply(this, arguments);

      const newLogsLen = (typeof currentUser !== 'undefined' && Array.isArray(currentUser?.proofLogs))
        ? currentUser.proofLogs.length
        : 0;
      const newPts = Number(currentUser?.points || 0);

      if (newLogsLen > prevLogsLen || newPts > prevPts) {
        window.lfExp30GrantExp(40, 'submitProof');
      }
      return res;
    };
  }

  // 5.3 สำเร็จเควสประจำวัน (completeTodayDailyQuest): ง่าย +50 | ปานกลาง +100 | ยาก +200 | ภัยพิบัติ +500 EXP
  const _lfExp30PrevCompleteDailyQuest = window.completeTodayDailyQuest;
  if (typeof _lfExp30PrevCompleteDailyQuest === 'function') {
    window.completeTodayDailyQuest = async function() {
      const dqState = (typeof currentUser !== 'undefined' && currentUser)
        ? (currentUser.dailyQuestState || currentUser.todayDailyQuest || {})
        : {};
      const wasCompleted = Boolean(dqState.completed || dqState.status === 'completed');
      const rawTier = String(
        dqState.tier || dqState.difficulty || dqState.quest?.tier || dqState.quest?.difficulty || 'easy'
      ).toLowerCase();

      const res = await _lfExp30PrevCompleteDailyQuest.apply(this, arguments);

      const afterState = (typeof currentUser !== 'undefined' && currentUser)
        ? (currentUser.dailyQuestState || currentUser.todayDailyQuest || {})
        : {};
      const isNowCompleted = Boolean(afterState.completed || afterState.status === 'completed');

      if (!wasCompleted && isNowCompleted) {
        let tierExp = 50;
        if (rawTier.includes('catastrophe') || rawTier.includes('disaster') || rawTier.includes('ภัยพิบัติ')) {
          tierExp = 500;
        } else if (rawTier.includes('hard') || rawTier.includes('ยาก')) {
          tierExp = 200;
        } else if (rawTier.includes('normal') || rawTier.includes('medium') || rawTier.includes('ปานกลาง')) {
          tierExp = 100;
        }
        window.lfExp30GrantExp(tierExp, `dailyQuest:${rawTier}`);
      }
      return res;
    };
  }

  // 5.4 ชนะการโจมตี PvP (launchPvpAttackOnFriend): รับ +30 EXP (ไม่นับรวมการขโมยแต้มจาก Point Leech)
  const _lfExp30PrevLaunchPvpAttack = window.launchPvpAttackOnFriend;
  if (typeof _lfExp30PrevLaunchPvpAttack === 'function') {
    window.launchPvpAttackOnFriend = async function() {
      const prevPts = Number(currentUser?.points || 0);
      const prevLogsLen = Array.isArray(currentUser?.pvpAttackLogs) ? currentUser.pvpAttackLogs.length : 0;

      const res = await _lfExp30PrevLaunchPvpAttack.apply(this, arguments);

      const newPts = Number(currentUser?.points || 0);
      const newLogsLen = Array.isArray(currentUser?.pvpAttackLogs) ? currentUser.pvpAttackLogs.length : 0;

      // เมื่อโจมตีสำเร็จ แต้มจะถูกหักค่าไอเทม (newPts < prevPts) หรือมีการบันทึก Log การโจมตีสำเร็จ
      if (res === true || newPts < prevPts || newLogsLen > prevLogsLen) {
        window.lfExp30GrantExp(30, 'pvpAttackVictory');
      }
      return res;
    };
  }

  /* ============================================================================
     6. ห่อ saveCurrentUser, renderAll และ toggleAddonForceLang (ป้องกัน Infinite Loop)
     ============================================================================ */
  const _lfExp30PrevSaveCurrentUser = window.saveCurrentUser;
  window.saveCurrentUser = function() {
    if (_lfExp30Busy) {
      return typeof _lfExp30PrevSaveCurrentUser === 'function'
        ? _lfExp30PrevSaveCurrentUser.apply(this, arguments)
        : undefined;
    }

    _lfExp30Busy = true;
    let res;
    try {
      if (typeof currentUser !== 'undefined' && currentUser) {
        window.lfExp30NormalizeUserStats(currentUser);
      }
      res = typeof _lfExp30PrevSaveCurrentUser === 'function'
        ? _lfExp30PrevSaveCurrentUser.apply(this, arguments)
        : undefined;
    } finally {
      _lfExp30Busy = false;
    }
    window.lfExp30RenderCompanionUI();
    return res;
  };

  const _lfExp30PrevRenderAll = window.renderAll;
  window.renderAll = function() {
    if (_lfExp30Busy) {
      return typeof _lfExp30PrevRenderAll === 'function'
        ? _lfExp30PrevRenderAll.apply(this, arguments)
        : undefined;
    }

    _lfExp30Busy = true;
    let res;
    try {
      if (typeof currentUser !== 'undefined' && currentUser) {
        window.lfExp30NormalizeUserStats(currentUser);
      }
      res = typeof _lfExp30PrevRenderAll === 'function'
        ? _lfExp30PrevRenderAll.apply(this, arguments)
        : undefined;
    } finally {
      _lfExp30Busy = false;
    }
    window.lfExp30RenderCompanionUI();
    setTimeout(() => {
      window.lfExp30RenderCompanionUI();
    }, 40);
    return res;
  };

  const _lfExp30PrevToggleLang = window.toggleAddonForceLang;
  window.toggleAddonForceLang = function() {
    const res = typeof _lfExp30PrevToggleLang === 'function'
      ? _lfExp30PrevToggleLang.apply(this, arguments)
      : undefined;
    window.lfExp30RenderCompanionUI();
    return res;
  };

  // เริ่มทำงานเมื่อโหลดสคริปต์
  function lfExp30Boot() {
    if (typeof currentUser !== 'undefined' && currentUser) {
      window.lfExp30NormalizeUserStats(currentUser);
    }
    window.lfExp30RenderCompanionUI();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', lfExp30Boot);
  } else {
    lfExp30Boot();
  }
})();
/* === 31. UNIFIED RPG COMPANION FRAME LAYOUT FIX === */
(function lfUiFix31InitCompanionLayout() {
  const LF_UIFIX31_STYLE_ID = 'lfUiFix31Styles';
  const LF_UIFIX31_PTS_ID = 'lfUiFix31HeaderPtsBadge';
  const LF_UIFIX31_STREAK_ID = 'lfUiFix31HeaderStreakBadge';

  let _lfUiFix31Running = false;

  function lfUiFix31IsEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function lfUiFix31InjectStyles() {
    if (document.getElementById(LF_UIFIX31_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = LF_UIFIX31_STYLE_ID;
    style.textContent = `
      /* ซ่อนแถบ header ด้านนอกกรอบจาก Section 30 */
      #addonRpgCompanionBox > .lfExp30-header-row {
        display: none !important;
      }

      /* จัดแถว Header ด้านใน .rpg-window-frame ให้รองรับป้ายฉายา + Streak + PTS */
      .lfUiFix31-header-bar {
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        flex-wrap: wrap !important;
        gap: 6px !important;
      }

      .lfUiFix31-header-right-group {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
        margin-left: auto;
      }

      /* ปรับป้ายเลเวลสีขาวมุมขวาบนให้แสดงฉายาและเลเวลได้ครบถ้วน */
      .lfUiFix31-lv-pill {
        display: inline-flex !important;
        align-items: center !important;
        gap: 4px !important;
        white-space: nowrap !important;
        font-weight: 900 !important;
        padding: 2px 8px !important;
        border-radius: 999px !important;
      }

      #${LF_UIFIX31_STREAK_ID} {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        font-size: 10px;
        font-weight: 800;
        padding: 2px 7px;
        border-radius: 999px;
        background: rgba(249, 115, 22, 0.22);
        border: 1px solid rgba(251, 146, 60, 0.55);
        color: #ffedd5;
        white-space: nowrap;
      }

      #${LF_UIFIX31_PTS_ID} {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 10.5px;
        font-weight: 900;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(245, 158, 11, 0.22);
        border: 1px solid rgba(251, 191, 36, 0.6);
        color: #fef08a;
        white-space: nowrap;
      }

      /* จัดระเบียบหลอดสถานะ .lfExp30-bars-wrap เมื่อย้ายเข้ามาอยู่ในคอลัมน์ด้านขวา */
      .lfUiFix31-right-col .lfExp30-bars-wrap {
        margin-top: 0 !important;
        margin-bottom: 8px !important;
        width: 100% !important;
      }

      /* ซ่อนแถวหลอด HP และ PTS เดิม 2 อันแรกในคอลัมน์ด้านขวา */
      .lfUiFix31-hidden-legacy-stat {
        display: none !important;
      }
    `;
    document.head.appendChild(style);
  }

  window.lfUiFix31ApplyUnifiedLayout = function() {
    if (_lfUiFix31Running) return;
    _lfUiFix31Running = true;

    try {
      lfUiFix31InjectStyles();

      const box = document.getElementById('addonRpgCompanionBox');
      if (!box) return;

      const frame = box.querySelector('.rpg-window-frame');
      if (!frame) return;

      // ดึงข้อมูลจาก Section 30 (มีค่าสำรองป้องกัน Undefined / NaN)
      const lv = (typeof currentUser !== 'undefined' && currentUser)
        ? Math.max(1, Math.floor(Number(currentUser.level) || 1))
        : 1;
      const pts = (typeof currentUser !== 'undefined' && currentUser)
        ? Math.floor(Number(currentUser.points) || 0)
        : 0;
      const streakDays = (typeof currentUser !== 'undefined' && currentUser)
        ? Math.max(0, Math.floor(Number(currentUser.expStreakDays) || 0))
        : 0;
      const bonusPct = typeof window.lfExp30GetStreakBonusRate === 'function'
        ? Math.round(window.lfExp30GetStreakBonusRate() * 100)
        : (streakDays > 1 ? Math.min(50, (streakDays - 1) * 5) : 0);

      const rankObj = typeof window.lfExp30GetRankTitle === 'function'
        ? window.lfExp30GetRankTitle(lv)
        : {
            icon: '🌱',
            label: lfUiFix31IsEn() ? 'Novice' : 'ผู้เริ่มต้นฝึกวินัย'
          };

      /* ========================================================================
         1. จัดการส่วนหัว (Header ของ .rpg-window-frame)
         ======================================================================== */
      // ซ่อน/ลบแถบ .lfExp30-header-row ที่ลอยอยู่นอกกรอบ .rpg-window-frame ด้านบน
      box.querySelectorAll('.lfExp30-header-row').forEach((extHeader) => {
        if (!frame.contains(extHeader)) {
          extHeader.style.display = 'none';
        }
      });

      // ค้นหาป้ายเลเวลสีขาวมุมขวาบนด้านใน .rpg-window-frame (ป้ายที่เขียนว่า Lv.X หรือมีฉายาจากรอบก่อน)
      const frameSpans = Array.from(frame.querySelectorAll('span, div, badge'));
      const lvBadge = frameSpans.find((el) => {
        if (el.id === LF_UIFIX31_PTS_ID || el.id === LF_UIFIX31_STREAK_ID) return false;
        if (el.closest('.lfExp30-bars-wrap') || el.closest('.rpg-sprite-stage')) return false;
        if (el.children.length > 0) return false;
        const t = (el.textContent || '').trim();
        return /^.*Lv\.\s*\d+/i.test(t) && t.length <= 45;
      });

      if (lvBadge) {
        lvBadge.classList.add('lfUiFix31-lv-pill');
        lvBadge.textContent = `${rankObj.icon} Lv.${lv} ${rankObj.label}`;

        const headerBar = lvBadge.parentElement;
        if (headerBar && headerBar !== frame) {
          headerBar.classList.add('lfUiFix31-header-bar');
        }

        // สร้างหรืออัปเดตกลุ่มป้ายด้านขวา (ป้ายฉายา+Lv + Streak + PTS) ในแถว Header เดียวกัน
        let rightGroup = lvBadge.closest('.lfUiFix31-header-right-group');
        if (!rightGroup && lvBadge.parentElement) {
          rightGroup = document.createElement('div');
          rightGroup.className = 'lfUiFix31-header-right-group';
          lvBadge.parentElement.insertBefore(rightGroup, lvBadge);
          rightGroup.appendChild(lvBadge);
        }

        if (rightGroup) {
          // ป้าย Streak (แสดงเมื่อมี Streak > 1 วัน)
          let streakBadge = document.getElementById(LF_UIFIX31_STREAK_ID);
          if (streakDays > 1) {
            if (!streakBadge) {
              streakBadge = document.createElement('span');
              streakBadge.id = LF_UIFIX31_STREAK_ID;
            }
            streakBadge.textContent = `🔥 ${streakDays}d (+${bonusPct}%)`;
            if (streakBadge.parentElement !== rightGroup) {
              rightGroup.appendChild(streakBadge);
            }
          } else if (streakBadge) {
            streakBadge.remove();
          }

          // ป้าย PTS
          let ptsBadge = document.getElementById(LF_UIFIX31_PTS_ID);
          if (!ptsBadge) {
            ptsBadge = document.createElement('span');
            ptsBadge.id = LF_UIFIX31_PTS_ID;
          }
          ptsBadge.textContent = `🪙 ${pts.toLocaleString()} PTS`;
          if (ptsBadge.parentElement !== rightGroup) {
            rightGroup.appendChild(ptsBadge);
          }
        }
      }

      /* ========================================================================
         2. ย้ายหลอดสถานะ (HP และ EXP) เข้าไปแทนที่ด้านในกรอบ
         ======================================================================== */
      const spriteStage = frame.querySelector('.rpg-sprite-stage');
      // ค้นหาคอนเทนเนอร์ด้านขวาของรูปตัวละคร (กล่อง div ที่อยู่ถัดจาก .rpg-sprite-stage)
      let rightCol = spriteStage ? spriteStage.nextElementSibling : null;
      if (!rightCol && spriteStage && spriteStage.parentElement) {
        const siblings = Array.from(spriteStage.parentElement.children);
        rightCol = siblings.find((el) => el !== spriteStage && el.tagName === 'DIV') || null;
      }

      if (rightCol) {
        rightCol.classList.add('lfUiFix31-right-col');

        // ซ่อนหลอด HP และหลอด PTS เดิม (.rpg-stat-bar-track ตัวเดิม 2 อันแรก) พร้อมแถวป้ายกำกับเดิม
        const legacyTracks = Array.from(rightCol.querySelectorAll('.rpg-stat-bar-track')).slice(0, 2);
        legacyTracks.forEach((track) => {
          const statRow = track.parentElement;
          if (statRow && statRow !== rightCol && !statRow.classList.contains('lfExp30-bars-wrap')) {
            statRow.classList.add('lfUiFix31-hidden-legacy-stat');
          } else {
            track.classList.add('lfUiFix31-hidden-legacy-stat');
          }
        });

        // ซ่อนข้อความ HP / PTS เดิมใน rightCol ที่ไม่ได้อยู่ใน .lfExp30-bars-wrap
        Array.from(rightCol.children).forEach((child) => {
          if (child.classList.contains('lfExp30-bars-wrap')) return;
          if (child.querySelector('button')) return; // คงแถวปุ่มเปลี่ยนตัวละคร / รีเซ็ต / ทดลองเจ็บ ไว้เสมอ
          const txt = (child.textContent || '').trim();
          if (/^(HP|PTS|Points)\b/i.test(txt) || child.querySelector('.rpg-stat-bar-track')) {
            child.classList.add('lfUiFix31-hidden-legacy-stat');
          }
        });

        // ย้ายกล่องหลอดสถานะ .lfExp30-bars-wrap เข้าไปแทรกไว้ด้านบนสุดของคอลัมน์ด้านขวา
        const barsWrap = box.querySelector('.lfExp30-bars-wrap');
        if (barsWrap && rightCol && barsWrap.parentElement !== rightCol) {
          rightCol.insertBefore(barsWrap, rightCol.firstChild);
        } else if (barsWrap && rightCol && rightCol.firstChild !== barsWrap) {
          rightCol.insertBefore(barsWrap, rightCol.firstChild);
        }
      }
    } finally {
      _lfUiFix31Running = false;
    }
  };

  /* ============================================================================
     3. ห่อฟังก์ชัน window.lfExp30RenderCompanionUI และ window.renderRpgCompanionBox
     ============================================================================ */
  const _lfUiFix31PrevExpRender = window.lfExp30RenderCompanionUI;
  if (typeof _lfUiFix31PrevExpRender === 'function') {
    window.lfExp30RenderCompanionUI = function() {
      const res = _lfUiFix31PrevExpRender.apply(this, arguments);
      window.lfUiFix31ApplyUnifiedLayout();
      return res;
    };
  }

  const _lfUiFix31PrevBoxRender = window.renderRpgCompanionBox;
  if (typeof _lfUiFix31PrevBoxRender === 'function') {
    window.renderRpgCompanionBox = function() {
      const res = _lfUiFix31PrevBoxRender.apply(this, arguments);
      if (typeof window.lfExp30RenderCompanionUI === 'function') {
        window.lfExp30RenderCompanionUI();
      } else {
        window.lfUiFix31ApplyUnifiedLayout();
      }
      return res;
    };
  }

  const _lfUiFix31PrevToggleLang = window.toggleAddonForceLang;
  if (typeof _lfUiFix31PrevToggleLang === 'function') {
    window.toggleAddonForceLang = function() {
      const res = _lfUiFix31PrevToggleLang.apply(this, arguments);
      if (typeof window.lfExp30RenderCompanionUI === 'function') {
        window.lfExp30RenderCompanionUI();
      } else {
        window.lfUiFix31ApplyUnifiedLayout();
      }
      return res;
    };
  }

  // จัดระเบียบทันทีที่โหลดสคริปต์
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      window.lfUiFix31ApplyUnifiedLayout();
    });
  } else {
    window.lfUiFix31ApplyUnifiedLayout();
  }
})();
/* === 32. IOS SAFARI PERSISTENT TIMETABLE & CLOUD MERGE GUARD === */
(function lfGuard32InitTimetablePersistence() {
  const LF_GUARD32_DB_NAME = 'LifeFlowIosTimetableVault32';
  const LF_GUARD32_STORE_NAME = 'itemsBackupStore';
  const LF_GUARD32_LS_PREFIX = 'lf_backup_items_';
  const LF_GUARD32_STYLE_ID = 'lfGuard32Styles';
  const LF_GUARD32_BTN_ID = 'lfGuard32RecoveryBtn';

  let _lfGuard32Busy = false;
  let _lfGuard32SyncingCloud = false;
  let _lfGuard32DraftClass = null;
  let _lfGuard32DraftLockedAt = 0;
  let _lfGuard32LastKnownItems = [];
  let _lfGuard32ExplicitlyDeletedIds = new Set();

  function lfGuard32IsEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function lfGuard32Txt(thStr, enStr) {
    return lfGuard32IsEn() ? enStr : thStr;
  }

  function lfGuard32GetUserId() {
    if (typeof currentUser !== 'undefined' && currentUser) {
      return String(currentUser.id || currentUser.uid || currentUser.username || 'default_user').trim();
    }
    return String(localStorage.getItem('currentUserId') || localStorage.getItem('lf_last_user_id') || 'default_user').trim();
  }

  function lfGuard32GetFirebaseBaseUrl() {
    if (typeof FIREBASE_DB_URL === 'string' && FIREBASE_DB_URL.trim()) {
      return FIREBASE_DB_URL.trim().replace(/\/+$/, '');
    }
    if (typeof window.FIREBASE_DB_URL === 'string' && window.FIREBASE_DB_URL.trim()) {
      return window.FIREBASE_DB_URL.trim().replace(/\/+$/, '');
    }
    return '';
  }

  function lfGuard32CloneItems(arr) {
    if (!Array.isArray(arr)) return [];
    try {
      return JSON.parse(JSON.stringify(arr.filter((it) => it && typeof it === 'object')));
    } catch (e) {
      return [];
    }
  }

  /* ============================================================================
     1. ระบบจัดเก็บสำรองคู่ขนาน (LocalStorage + IndexedDB Vault)
     ============================================================================ */
  function lfGuard32OpenIdb() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(LF_GUARD32_DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(LF_GUARD32_STORE_NAME)) {
          db.createObjectStore(LF_GUARD32_STORE_NAME, { keyPath: 'userId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function lfGuard32SaveToIdb(userId, itemsArr) {
    if (!userId || !Array.isArray(itemsArr) || itemsArr.length === 0) return false;
    try {
      const db = await lfGuard32OpenIdb();
      return await new Promise((resolve) => {
        const tx = db.transaction(LF_GUARD32_STORE_NAME, 'readwrite');
        const store = tx.objectStore(LF_GUARD32_STORE_NAME);
        store.put({
          userId,
          items: lfGuard32CloneItems(itemsArr),
          updatedAt: Date.now()
        });
        tx.oncomplete = () => {
          db.close();
          resolve(true);
        };
        tx.onerror = () => {
          db.close();
          resolve(false);
        };
      });
    } catch (e) {
      return false;
    }
  }

  async function lfGuard32LoadFromIdb(userId) {
    if (!userId) return [];
    try {
      const db = await lfGuard32OpenIdb();
      return await new Promise((resolve) => {
        const tx = db.transaction(LF_GUARD32_STORE_NAME, 'readonly');
        const store = tx.objectStore(LF_GUARD32_STORE_NAME);
        const req = store.get(userId);
        req.onsuccess = () => {
          db.close();
          const record = req.result;
          resolve(Array.isArray(record?.items) ? lfGuard32CloneItems(record.items) : []);
        };
        req.onerror = () => {
          db.close();
          resolve([]);
        };
      });
    } catch (e) {
      return [];
    }
  }

  function lfGuard32SaveToLocalBackup(userId, itemsArr) {
    if (!userId || !Array.isArray(itemsArr) || itemsArr.length === 0) return;
    try {
      const key = `${LF_GUARD32_LS_PREFIX}${userId}`;
      localStorage.setItem(key, JSON.stringify({
        items: lfGuard32CloneItems(itemsArr),
        updatedAt: Date.now()
      }));
      localStorage.setItem('lf_last_user_id', userId);
    } catch (e) {}
  }

  function lfGuard32LoadFromLocalBackup(userId) {
    if (!userId) return [];
    try {
      const raw = localStorage.getItem(`${LF_GUARD32_LS_PREFIX}${userId}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return lfGuard32CloneItems(parsed);
      if (Array.isArray(parsed?.items)) return lfGuard32CloneItems(parsed.items);
    } catch (e) {}
    return [];
  }

  function lfGuard32GetItemKey(item) {
    if (!item || typeof item !== 'object') return '';
    if (item.id !== undefined && item.id !== null && String(item.id).trim() !== '') {
      return `id:${String(item.id).trim()}`;
    }
    const type = String(item.type || 'item');
    const code = String(item.code || item.title || item.name || '').trim().toLowerCase();
    const day = String(item.day ?? '');
    const start = String(item.start || '');
    return `sig:${type}|${code}|${day}|${start}`;
  }

  function lfGuard32MergeItemLists(primaryItems, secondaryItems) {
    const map = new Map();
    const order = [];

    const ingest = (list, overwrite) => {
      if (!Array.isArray(list)) return;
      list.forEach((it) => {
        if (!it || typeof it !== 'object') return;
        const idStr = it.id !== undefined && it.id !== null ? String(it.id) : '';
        if (idStr && _lfGuard32ExplicitlyDeletedIds.has(idStr)) return;

        const key = lfGuard32GetItemKey(it);
        if (!key) return;

        if (!map.has(key)) {
          map.set(key, Object.assign({}, it));
          order.push(key);
        } else if (overwrite) {
          const prev = map.get(key);
          // คงค่า room / sec / done / absences ไว้ไม่ให้ค่าว่างเขียนทับ
          const merged = Object.assign({}, prev, it);
          if (!merged.room && prev.room) merged.room = prev.room;
          if (!merged.sec && prev.sec) merged.sec = prev.sec;
          map.set(key, merged);
        }
      });
    };

    ingest(secondaryItems, false);
    ingest(primaryItems, true);

    return order.map((k) => map.get(k));
  }

  /* ============================================================================
     2. Safe Cloud Sync แบบ Merge & ป้องกันการเขียนทับข้อมูลว่าง (Empty-Array Guard)
     ============================================================================ */
  async function lfGuard32FetchCloudItems(userId) {
    const dbUrl = lfGuard32GetFirebaseBaseUrl();
    if (!dbUrl || !userId) return null;

    // ตรวจสอบเส้นทางที่แอปหลักใช้เก็บข้อมูลผู้ใช้ใน Firebase Realtime Database
    const candidatePaths = [
      `${dbUrl}/users/${encodeURIComponent(userId)}/items.json`,
      `${dbUrl}/lifeflow_users/${encodeURIComponent(userId)}/items.json`
    ];

    for (const url of candidatePaths) {
      try {
        const res = await fetch(url, { method: 'GET', cache: 'no-store' });
        if (!res.ok) continue;
        const data = await res.json();
        if (data === null) return [];
        if (Array.isArray(data)) {
          return data.filter((it) => it && typeof it === 'object');
        }
        if (typeof data === 'object') {
          return Object.values(data).filter((it) => it && typeof it === 'object');
        }
      } catch (e) {}
    }
    return null;
  }

  async function lfGuard32PushItemsToCloud(userId, itemsArr) {
    const dbUrl = lfGuard32GetFirebaseBaseUrl();
    if (!dbUrl || !userId || !Array.isArray(itemsArr) || itemsArr.length === 0) return false;

    const cleanItems = lfGuard32CloneItems(itemsArr);
    const candidateUserUrls = [
      `${dbUrl}/users/${encodeURIComponent(userId)}.json`,
      `${dbUrl}/lifeflow_users/${encodeURIComponent(userId)}.json`
    ];

    for (const userUrl of candidateUserUrls) {
      try {
        // ตรวจสอบก่อนว่าโหนดผู้ใช้มีอยู่จริงในเส้นทางนี้หรือไม่ เพื่อไม่สร้างโหนดขยะ
        const probe = await fetch(`${userUrl}?shallow=true`, { method: 'GET' });
        if (!probe.ok) continue;
        const exists = await probe.json();
        if (exists !== null) {
          const patchRes = await fetch(userUrl, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: cleanItems })
          });
          if (patchRes.ok) return true;
        }
      } catch (e) {}
    }
    return false;
  }

  window.lfGuard32PersistAndProtectItems = async function(options = {}) {
    if (_lfGuard32Busy) return false;
    if (typeof currentUser === 'undefined' || !currentUser) return false;

    _lfGuard32Busy = true;
    let restoredOrMerged = false;

    try {
      const userId = lfGuard32GetUserId();
      const memItems = Array.isArray(currentUser.items)
        ? currentUser.items.filter((it) => it && typeof it === 'object')
        : [];

      const lsBackup = lfGuard32LoadFromLocalBackup(userId);
      const idbBackup = await lfGuard32LoadFromIdb(userId);
      const bestLocalBackup = lfGuard32MergeItemLists(lsBackup, idbBackup);

      // กรณีพบว่า currentUser.items ว่าง [] หรือ undefined (เช่น Firebase ตัดอาร์เรย์ว่างทิ้ง หรือ Safari ล้าง cache)
      if (memItems.length === 0 && (bestLocalBackup.length > 0 || _lfGuard32LastKnownItems.length > 0)) {
        const recovered = lfGuard32MergeItemLists(bestLocalBackup, _lfGuard32LastKnownItems);
        if (recovered.length > 0) {
          currentUser.items = recovered;
          restoredOrMerged = true;
        }
      } else if (memItems.length > 0 && bestLocalBackup.length > 0 && options.mergeWithBackup) {
        // รวมรายการ (Merge by item.id) เพื่อไม่ให้ตารางเรียนที่เพิ่งบันทึกบน iOS หายไป
        const merged = lfGuard32MergeItemLists(memItems, bestLocalBackup);
        if (merged.length !== memItems.length) {
          currentUser.items = merged;
          restoredOrMerged = true;
        }
      }

      // ถ้า currentUser.items มีข้อมูล (> 0) ให้สำรองลง LocalStorage และ IndexedDB คู่ขนานเสมอ
      if (Array.isArray(currentUser.items) && currentUser.items.length > 0) {
        _lfGuard32LastKnownItems = lfGuard32CloneItems(currentUser.items);
        lfGuard32SaveToLocalBackup(userId, currentUser.items);
        await lfGuard32SaveToIdb(userId, currentUser.items);
      }

      // หากต้องซิงก์แบบ Merge กับ Firebase Cloud
      if (options.syncCloud && !_lfGuard32SyncingCloud) {
        _lfGuard32SyncingCloud = true;
        try {
          const cloudItems = await lfGuard32FetchCloudItems(userId);
          if (Array.isArray(cloudItems)) {
            if (cloudItems.length === 0 && Array.isArray(currentUser.items) && currentUser.items.length > 0) {
              // ฝั่ง Cloud ไม่มีฟิลด์ items (หรือว่าง) -> คงค่าในเครื่องไว้ แล้วอัปโหลดขึ้น Cloud ใหม่ทันที
              await lfGuard32PushItemsToCloud(userId, currentUser.items);
            } else if (cloudItems.length > 0) {
              const mergedWithCloud = lfGuard32MergeItemLists(currentUser.items || [], cloudItems);
              if (mergedWithCloud.length !== (currentUser.items || []).length) {
                currentUser.items = mergedWithCloud;
                restoredOrMerged = true;
              }
              _lfGuard32LastKnownItems = lfGuard32CloneItems(currentUser.items);
              lfGuard32SaveToLocalBackup(userId, currentUser.items);
              await lfGuard32SaveToIdb(userId, currentUser.items);

              // หากในเครื่องมีรายการมากกว่า Cloud ให้ดันรายการที่รวมแล้วขึ้น Cloud ทันที
              if (mergedWithCloud.length > cloudItems.length) {
                await lfGuard32PushItemsToCloud(userId, currentUser.items);
              }
            }
          }
        } finally {
          _lfGuard32SyncingCloud = false;
        }
      }
    } finally {
      _lfGuard32Busy = false;
    }

    if (restoredOrMerged && !options.skipRender && typeof window.renderAll === 'function') {
      window.renderAll();
    }
    return restoredOrMerged;
  };

  /* ============================================================================
     3. แก้ไขฟอร์มบันทึกตารางเรียนบน iOS Safari (#sec-class)
     ============================================================================ */
  function lfGuard32NormalizeDayValue(rawDay) {
    if (rawDay === null || rawDay === undefined) return 1;
    const str = String(rawDay).trim();
    if (/^[0-6]$/.test(str)) {
      return Number(str);
    }
    const lower = str.toLowerCase();
    const dayMap = [
      { day: 0, keys: ['0', 'sun', 'sunday', 'อาทิตย์', 'อา.', 'อา'] },
      { day: 1, keys: ['1', 'mon', 'monday', 'จันทร์', 'จ.', 'จ'] },
      { day: 2, keys: ['2', 'tue', 'tuesday', 'อังคาร', 'อ.', 'อ'] },
      { day: 3, keys: ['3', 'wed', 'wednesday', 'พุธ', 'พ.', 'พ'] },
      { day: 4, keys: ['4', 'thu', 'thursday', 'พฤหัส', 'พฤหัสบดี', 'พฤ.', 'พฤ'] },
      { day: 5, keys: ['5', 'fri', 'friday', 'ศุกร์', 'ศ.', 'ศ'] },
      { day: 6, keys: ['6', 'sat', 'saturday', 'เสาร์', 'ส.', 'ส'] }
    ];
    for (const entry of dayMap) {
      if (entry.keys.some((k) => lower === k || lower.includes(k))) {
        return entry.day;
      }
    }
    return 1;
  }

  function lfGuard32ReadClassFormSnapshot(secClassEl) {
    const root = secClassEl || document.getElementById('sec-class');
    if (!root) return null;

    const getVal = (selectors) => {
      for (const sel of selectors) {
        const el = root.querySelector(sel) || document.querySelector(sel);
        if (el && typeof el.value === 'string' && el.value.trim() !== '') {
          return el.value.trim();
        }
      }
      return '';
    };

    const code = getVal(['#classCode', '#cCode', 'input[name="code"]', 'input[placeholder*="รหัส"]', 'input[placeholder*="Code"]']);
    const name = getVal(['#className', '#cName', '#classTitle', 'input[name="name"]', 'input[name="title"]', 'input[placeholder*="ชื่อวิชา"]', 'input[placeholder*="Subject"]']);
    const rawDay = getVal(['#classDay', '#cDay', 'select[name="day"]', 'select']);
    const start = getVal(['#classStart', '#cStart', 'input[name="start"]', 'input[type="time"]:first-of-type']);
    const end = getVal(['#classEnd', '#cEnd', 'input[name="end"]', 'input[type="time"]:last-of-type']);
    const rawMaxAbs = getVal(['#classMaxAbs', '#cMaxAbs', '#maxAbs', 'input[name="maxAbs"]', 'input[type="number"]']);
    const room = getVal(['#addonClassRoomInput', '#classRoom', 'input[name="room"]']);
    const sec = getVal(['#addonClassSecInput', '#classSec', 'input[name="sec"]']);

    if (!code && !name) return null;

    return {
      code,
      name: name || code,
      title: code && name ? `${code} ${name}` : (name || code),
      day: lfGuard32NormalizeDayValue(rawDay),
      start: start || '09:00',
      end: end || '12:00',
      maxAbs: Math.max(0, Number(rawMaxAbs) || 3),
      room,
      sec
    };
  }

  function lfGuard32LockClassFormDraft() {
    const secClass = document.getElementById('sec-class');
    if (!secClass) return;
    const snap = lfGuard32ReadClassFormSnapshot(secClass);
    if (snap && (snap.code || snap.name)) {
      _lfGuard32DraftClass = snap;
      _lfGuard32DraftLockedAt = Date.now();
    }
  }

  function lfGuard32ShowSavedClassToast(totalClasses, totalItems) {
    const msg = lfGuard32Txt(
      `✅ บันทึกตารางเรียนลงเครื่องและ Cloud สำเร็จ! (มีวิชาเรียนทั้งหมด ${totalClasses} วิชา / รายการทั้งหมด ${totalItems} รายการ)`,
      `✅ Class schedule saved to Device & Cloud! (Total ${totalClasses} classes / ${totalItems} items)`
    );
    if (typeof window.showIosInAppBanner === 'function') {
      window.showIosInAppBanner(msg);
      return;
    }
    let toast = document.getElementById('lfGuard32SavedToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'lfGuard32SavedToast';
      toast.style.cssText = [
        'position:fixed',
        'bottom:max(20px, env(safe-area-inset-bottom, 20px))',
        'left:50%',
        'transform:translateX(-50%)',
        'z-index:100001',
        'background:rgba(6, 78, 59, 0.96)',
        'border:1.5px solid #34d399',
        'color:#ecfdf5',
        'padding:10px 16px',
        'border-radius:12px',
        'font-size:12.5px',
        'font-weight:800',
        'box-shadow:0 10px 28px rgba(0,0,0,0.65)',
        'max-width:92vw',
        'text-align:center'
      ].join(';');
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.style.display = 'block';
    clearTimeout(toast._hideTimer);
    toast._hideTimer = setTimeout(() => {
      toast.style.display = 'none';
    }, 4200);
  }

  // ดักจับค่าฟอร์ม #sec-class แบบ Real-time และ Pre-submit (Capture Phase) ก่อน form.reset()
  ['input', 'change'].forEach((evtName) => {
    document.addEventListener(evtName, (e) => {
      if (e.target && e.target.closest && e.target.closest('#sec-class')) {
        lfGuard32LockClassFormDraft();
      }
    }, true);
  });

  ['pointerdown', 'touchstart', 'mousedown', 'click'].forEach((evtName) => {
    document.addEventListener(evtName, (e) => {
      const btn = e.target?.closest?.('button, input[type="submit"]');
      if (btn && btn.closest('#sec-class')) {
        lfGuard32LockClassFormDraft();
      }
    }, true);
  });

  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (!form || !form.closest('#sec-class')) return;
    lfGuard32LockClassFormDraft();

    // ตรวจสอบหลังโค้ดหลักประมวลผล submit เสร็จว่าตารางเรียนถูกเพิ่มเข้าไปจริงหรือไม่
    const snapshotToVerify = _lfGuard32DraftClass ? Object.assign({}, _lfGuard32DraftClass) : null;
    setTimeout(async () => {
      if (!snapshotToVerify || typeof currentUser === 'undefined' || !currentUser) return;
      if (!Array.isArray(currentUser.items)) currentUser.items = [];

      const exists = currentUser.items.some((it) => {
        if (!it || it.type !== 'class') return false;
        const sameCode = snapshotToVerify.code && String(it.code || '').trim() === snapshotToVerify.code;
        const sameName = snapshotToVerify.name && (
          String(it.name || '').trim() === snapshotToVerify.name ||
          String(it.title || '').includes(snapshotToVerify.name)
        );
        return (sameCode || sameName) &&
               Number(it.day) === Number(snapshotToVerify.day) &&
               String(it.start || '') === String(snapshotToVerify.start || '');
      });

      if (!exists && (Date.now() - _lfGuard32DraftLockedAt < 10000)) {
        // กรณีโค้ดหลักบน iOS Safari พลาดการบันทึกเพราะ form.reset() เร็วเกินไป ให้สร้างรายการชดเชยทันที
        currentUser.items.push({
          id: `cls_ios_${Date.now()}`,
          type: 'class',
          code: snapshotToVerify.code,
          name: snapshotToVerify.name,
          title: snapshotToVerify.title,
          day: snapshotToVerify.day,
          start: snapshotToVerify.start,
          end: snapshotToVerify.end,
          maxAbs: snapshotToVerify.maxAbs,
          absences: 0,
          room: snapshotToVerify.room,
          sec: snapshotToVerify.sec,
          done: false
        });
      } else if (exists) {
        // อัปเดต room / sec ให้รายการล่าสุดเผื่อตกหล่น
        for (let i = currentUser.items.length - 1; i >= 0; i--) {
          const it = currentUser.items[i];
          if (it && it.type === 'class' && Number(it.day) === Number(snapshotToVerify.day) && it.start === snapshotToVerify.start) {
            if (!it.room && snapshotToVerify.room) it.room = snapshotToVerify.room;
            if (!it.sec && snapshotToVerify.sec) it.sec = snapshotToVerify.sec;
            break;
          }
        }
      }

      _lfGuard32DraftClass = null;

      if (typeof window.saveCurrentUser === 'function') {
        window.saveCurrentUser();
      }
      await window.lfGuard32PersistAndProtectItems({ syncCloud: true, skipRender: true });

      if (typeof window.renderAll === 'function') {
        window.renderAll();
      }

      const totalClasses = currentUser.items.filter((it) => it && it.type === 'class').length;
      lfGuard32ShowSavedClassToast(totalClasses, currentUser.items.length);
    }, 60);
  }, true);

  /* ============================================================================
     4. ปุ่มกู้คืนตารางเรียนฉุกเฉินในหน้าตั้งค่า (#sec-settings)
     ============================================================================ */
  function lfGuard32InjectSettingsRecoveryButton() {
    const settingsSec = document.getElementById('sec-settings');
    if (!settingsSec) return;

    if (!document.getElementById(LF_GUARD32_STYLE_ID)) {
      const style = document.createElement('style');
      style.id = LF_GUARD32_STYLE_ID;
      style.textContent = `
        #${LF_GUARD32_BTN_ID} {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          width: 100%;
          margin-top: 10px;
          margin-bottom: 10px;
          padding: 12px 14px;
          border-radius: 12px;
          border: 1.5px solid #38bdf8;
          background: linear-gradient(135deg, rgba(14, 116, 144, 0.35), rgba(30, 58, 138, 0.45));
          color: #e0f2fe;
          font-size: 13.5px;
          font-weight: 800;
          cursor: pointer;
          box-shadow: 0 4px 14px rgba(2, 132, 199, 0.25);
        }
        #${LF_GUARD32_BTN_ID}:active {
          transform: scale(0.98);
        }
      `;
      document.head.appendChild(style);
    }

    let btn = document.getElementById(LF_GUARD32_BTN_ID);
    if (!btn) {
      btn = document.createElement('button');
      btn.id = LF_GUARD32_BTN_ID;
      btn.type = 'button';
      btn.addEventListener('click', window.lfGuard32ManualRecoverTimetable);
      settingsSec.appendChild(btn);
    }

    btn.innerHTML = `🛟 ${lfGuard32Txt(
      'กู้คืนตารางเรียนที่หาย (iOS Recovery)',
      'Recover Missing Timetable (iOS Recovery)'
    )}`;
  }

  window.lfGuard32ManualRecoverTimetable = async function() {
    if (typeof currentUser === 'undefined' || !currentUser) {
      alert(lfGuard32Txt('กรุณาเข้าสู่ระบบก่อนกู้คืนข้อมูล', 'Please log in before recovering data.'));
      return;
    }

    const btn = document.getElementById(LF_GUARD32_BTN_ID);
    if (btn) {
      btn.disabled = true;
      btn.textContent = lfGuard32Txt('⏳ กำลังค้นหาและรวมข้อมูลจาก IndexedDB และ Cloud...', '⏳ Scanning IndexedDB & Cloud...');
    }

    try {
      const userId = lfGuard32GetUserId();
      const beforeCount = Array.isArray(currentUser.items) ? currentUser.items.length : 0;

      const lsBackup = lfGuard32LoadFromLocalBackup(userId);
      const idbBackup = await lfGuard32LoadFromIdb(userId);
      const cloudItems = (await lfGuard32FetchCloudItems(userId)) || [];

      let recovered = lfGuard32MergeItemLists(currentUser.items || [], lsBackup);
      recovered = lfGuard32MergeItemLists(recovered, idbBackup);
      recovered = lfGuard32MergeItemLists(recovered, cloudItems);

      if (recovered.length === 0) {
        alert(lfGuard32Txt(
          'ไม่พบข้อมูลตารางเรียนสำรองใน IndexedDB, LocalStorage หรือ Cloud',
          'No timetable backup found in IndexedDB, LocalStorage, or Cloud.'
        ));
        return;
      }

      currentUser.items = recovered;
      _lfGuard32LastKnownItems = lfGuard32CloneItems(recovered);
      lfGuard32SaveToLocalBackup(userId, recovered);
      await lfGuard32SaveToIdb(userId, recovered);
      await lfGuard32PushItemsToCloud(userId, recovered);

      if (typeof window.saveCurrentUser === 'function') {
        window.saveCurrentUser();
      }
      if (typeof window.renderAll === 'function') {
        window.renderAll();
      }

      const totalClasses = recovered.filter((it) => it && it.type === 'class').length;
      const addedCount = Math.max(0, recovered.length - beforeCount);
      alert(lfGuard32Txt(
        `✅ กู้คืนตารางเรียนสำเร็จ!\n- กู้คืนเพิ่ม: ${addedCount} รายการ\n- วิชาเรียนทั้งหมด: ${totalClasses} วิชา (รวม ${recovered.length} รายการ)\n- อัปโหลดซิงก์ขึ้น Cloud เรียบร้อยแล้ว`,
        `✅ Timetable Recovery Complete!\n- Restored: ${addedCount} new items\n- Total classes: ${totalClasses} (${recovered.length} total items)\n- Synced back to Cloud.`
      ));
    } finally {
      if (btn) {
        btn.disabled = false;
        lfGuard32InjectSettingsRecoveryButton();
      }
    }
  };

  /* ============================================================================
     5. ห่อหุ้ม window.saveCurrentUser, window.bootApp และ window.syncCloudSocialState
     ============================================================================ */
  // ดักจับการลบรายการโดยเจตนา (เช่น deleteItem) เพื่อไม่ให้ระบบกู้คืนรายการที่ผู้ใช้ตั้งใจลบทิ้งกลับมา
  ['deleteItem', 'removeItem', 'deleteClass'].forEach((fnName) => {
    const origDel = window[fnName];
    if (typeof origDel === 'function') {
      window[fnName] = function(id) {
        if (id !== undefined && id !== null) {
          _lfGuard32ExplicitlyDeletedIds.add(String(id));
        }
        const res = origDel.apply(this, arguments);
        if (typeof currentUser !== 'undefined' && currentUser && Array.isArray(currentUser.items)) {
          const userId = lfGuard32GetUserId();
          _lfGuard32LastKnownItems = lfGuard32CloneItems(currentUser.items);
          if (currentUser.items.length > 0) {
            lfGuard32SaveToLocalBackup(userId, currentUser.items);
            lfGuard32SaveToIdb(userId, currentUser.items);
          } else {
            try { localStorage.removeItem(`${LF_GUARD32_LS_PREFIX}${userId}`); } catch (e) {}
          }
        }
        return res;
      };
    }
  });

  // 5.1 ห่อ window.saveCurrentUser แบบ Non-destructive และกัน Infinite Loop
  const _lfGuard32PrevSaveCurrentUser = window.saveCurrentUser;
  window.saveCurrentUser = function() {
    if (_lfGuard32Busy) {
      return typeof _lfGuard32PrevSaveCurrentUser === 'function'
        ? _lfGuard32PrevSaveCurrentUser.apply(this, arguments)
        : undefined;
    }

    if (typeof currentUser !== 'undefined' && currentUser) {
      const userId = lfGuard32GetUserId();
      const curItems = Array.isArray(currentUser.items)
        ? currentUser.items.filter((it) => it && typeof it === 'object')
        : [];

      // ห้ามเอา items: [] ไปเขียนทับข้อมูลในเครื่องที่มีรายการอยู่แล้ว
      if (curItems.length === 0) {
        const lsBackup = lfGuard32LoadFromLocalBackup(userId);
        const fallback = lsBackup.length > 0 ? lsBackup : _lfGuard32LastKnownItems;
        if (fallback.length > 0) {
          currentUser.items = lfGuard32CloneItems(fallback);
        }
      }

      if (Array.isArray(currentUser.items) && currentUser.items.length > 0) {
        _lfGuard32LastKnownItems = lfGuard32CloneItems(currentUser.items);
        lfGuard32SaveToLocalBackup(userId, currentUser.items);
        lfGuard32SaveToIdb(userId, currentUser.items);
      }
    }

    return typeof _lfGuard32PrevSaveCurrentUser === 'function'
      ? _lfGuard32PrevSaveCurrentUser.apply(this, arguments)
      : undefined;
  };

  // 5.2 ห่อ window.bootApp เพื่อกู้คืนจาก LocalStorage / IndexedDB ทันทีที่เปิดแอป
  const _lfGuard32PrevBootApp = window.bootApp;
  if (typeof _lfGuard32PrevBootApp === 'function') {
    window.bootApp = async function() {
      const res = await _lfGuard32PrevBootApp.apply(this, arguments);
      await window.lfGuard32PersistAndProtectItems({ mergeWithBackup: true, syncCloud: true });
      lfGuard32InjectSettingsRecoveryButton();
      return res;
    };
  }

  // 5.3 ห่อ window.syncCloudSocialState เพื่อ Merge ตารางเรียนทุกครั้งที่ซิงก์กับ Firebase
  const _lfGuard32PrevSyncCloud = window.syncCloudSocialState;
  if (typeof _lfGuard32PrevSyncCloud === 'function') {
    window.syncCloudSocialState = async function() {
      if (typeof currentUser !== 'undefined' && currentUser && Array.isArray(currentUser.items) && currentUser.items.length > 0) {
        _lfGuard32LastKnownItems = lfGuard32CloneItems(currentUser.items);
      }
      const res = await _lfGuard32PrevSyncCloud.apply(this, arguments);
      await window.lfGuard32PersistAndProtectItems({ mergeWithBackup: true, syncCloud: true });
      return res;
    };
  }

  // รองรับการอัปเดตภาษาของปุ่มกู้คืนเมื่อสลับภาษา TH / EN
  const _lfGuard32PrevToggleLang = window.toggleAddonForceLang;
  if (typeof _lfGuard32PrevToggleLang === 'function') {
    window.toggleAddonForceLang = function() {
      const res = _lfGuard32PrevToggleLang.apply(this, arguments);
      lfGuard32InjectSettingsRecoveryButton();
      return res;
    };
  }

  // เริ่มทำงานทันทีที่โหลดสคริปต์
  async function lfGuard32Boot() {
    lfGuard32InjectSettingsRecoveryButton();
    if (typeof currentUser !== 'undefined' && currentUser) {
      await window.lfGuard32PersistAndProtectItems({ mergeWithBackup: true, syncCloud: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', lfGuard32Boot);
  } else {
    lfGuard32Boot();
  }
})();
/* === 33. MAKE-UP CLASS ATTENDANCE, EDIT & AUTO-EXPIRY === */
(function initMakeupClassAttendanceEditAndAutoExpiry() {
  const DAYS_INFO = [
    { d: 1, th: 'จันทร์', en: 'Mon' },
    { d: 2, th: 'อังคาร', en: 'Tue' },
    { d: 3, th: 'พุธ', en: 'Wed' },
    { d: 4, th: 'พฤหัสฯ', en: 'Thu' },
    { d: 5, th: 'ศุกร์', en: 'Fri' },
    { d: 6, th: 'เสาร์', en: 'Sat' },
    { d: 0, th: 'อาทิตย์', en: 'Sun' }
  ];

  function isEn33() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function txt33(th, en) {
    return isEn33() ? en : th;
  }

  function safeToday33() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function safeParseDate33(dateStr) {
    if (typeof window.parseLocalDateSafe === 'function') {
      return window.parseLocalDateSafe(dateStr);
    }
    const clean = String(dateStr || '').trim().split('T')[0];
    const p = clean.split('-').map(Number);
    if (p.length === 3 && !p.some(Number.isNaN)) {
      return new Date(p[0], p[1] - 1, p[2]);
    }
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function safeMins33(t) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(t);
    const p = String(t || '0:0').split(':').map(Number);
    return (p[0] || 0) * 60 + (p[1] || 0);
  }

  function esc33(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatRoomSec33(item, parens = false) {
    if (!item) return '';
    const r = String(item.room ?? '').trim();
    const s = String(item.sec ?? '').trim();
    const parts = [];
    if (r) parts.push(`${txt33('ห้อง', 'Room')} ${r}`);
    if (s) parts.push(`Sec ${s}`);
    if (!parts.length) return '';
    const joined = parts.join(' • ');
    return parens ? ` (${joined})` : joined;
  }

  function isDateInCurrentWeek(dateStr) {
    if (!dateStr) return false;
    const target = safeParseDate33(dateStr);
    const now = new Date();
    const todayLocal = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dow = todayLocal.getDay();
    const diffToMonday = dow === 0 ? -6 : 1 - dow;

    const weekStart = new Date(todayLocal.getFullYear(), todayLocal.getMonth(), todayLocal.getDate() + diffToMonday);
    const weekEnd = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6);

    return target.getTime() >= weekStart.getTime() && target.getTime() <= weekEnd.getTime();
  }

  /* --- 4. ระบบลบคาบเรียนชดเชยออกจากระบบและตารางอัตโนมัติเมื่อเลยเวลาเลิกเรียน --- */
  window.purgeExpiredMakeupClasses = function(triggerRender = false) {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) {
      return false;
    }

    const now = new Date();
    const todayLocal = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const nowMins = now.getHours() * 60 + now.getMinutes();

    const beforeLen = currentUser.items.length;
    currentUser.items = currentUser.items.filter((it) => {
      if (!it || it.type !== 'makeup') return true;
      if (!it.date) return true;

      const classDate = safeParseDate33(it.date);
      if (classDate.getTime() < todayLocal.getTime()) {
        return false; // วันที่นัดผ่านไปแล้ว -> ลบทิ้ง
      }
      if (classDate.getTime() === todayLocal.getTime()) {
        const endMins = safeMins33(it.end);
        if (endMins > 0 && nowMins >= endMins) {
          return false; // ถึง/เลยเวลาเลิกเรียนของวันนี้แล้ว -> ลบทิ้ง
        }
      }
      return true;
    });

    const changed = currentUser.items.length !== beforeLen;
    if (changed) {
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (triggerRender && typeof window.renderAll === 'function') {
        window.renderAll();
      }
      const gridModal = document.getElementById('timetableGridModal');
      if (gridModal && gridModal.style.display === 'flex' && typeof window.openTimetableGrid === 'function') {
        window.openTimetableGrid();
      }
    }
    return changed;
  };

  /* --- 1.1 ระบบเช็กชื่อเข้าเรียน / ขาดเรียน สำหรับคาบเรียนชดเชย (Makeup Class) --- */
  let _isAttendingMakeupLock = false;
  window.attendMakeupClass = async function(id, attended) {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;
    const it = currentUser.items.find((i) => String(i.id) === String(id) && i.type === 'makeup');
    if (!it) return;

    const today = safeToday33();
    if (it.lastCheckedDate === today || it.done) {
      return alert(txt33('คุณเช็คชื่อคาบเรียนชดเชยนี้ไปแล้ว!', 'You have already checked in for this make-up class!'));
    }

    if (!attended) {
      if (navigator.vibrate) {
        try { navigator.vibrate([250, 100, 250]); } catch (e) {}
      }
      it.lastCheckedDate = today;
      it.done = true;
      currentUser.points = (Number(currentUser.points) || 0) - 10;
      if (typeof window.changeHp === 'function') {
        window.changeHp(-15);
      } else {
        currentUser.hp = Math.max(0, Math.min(100, (Number(currentUser.hp ?? 100)) - 15));
      }

      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();

      const gridModal = document.getElementById('timetableGridModal');
      if (gridModal && gridModal.style.display === 'flex' && typeof window.openTimetableGrid === 'function') {
        window.openTimetableGrid();
      }

      return alert(txt33(
        `ขาดเรียนชดเชย ${it.name}! โดนหัก -10 แต้ม และ -15% HP (ไม่กระทบโควตาขาดเรียนของวิชาหลัก)`,
        `Missed make-up class ${it.name}! Deducted -10 pts and -15% HP (main class absence quota unaffected).`
      ));
    }

    if (_isAttendingMakeupLock) return;

    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const startMins = safeMins33(it.start);
    const endMins = safeMins33(it.end);
    if (nowMins < startMins - 15 || nowMins > Math.max(startMins + 45, endMins)) {
      return alert(txt33(
        `หมดเวลาหรือยังไม่ถึงเวลาเช็กชื่อ!\nคาบชดเชย ${it.name} (${it.start}-${it.end}) เช็กชื่อได้เฉพาะช่วงก่อนเริ่ม 15 นาที จนถึงหลังเริ่ม 45 นาทีเท่านั้น`,
        `Outside check-in window!\nMake-up class ${it.name} (${it.start}-${it.end}) allows check-in from 15 mins before start up to 45 mins after start.`
      ));
    }

    let gpsTag = txt33('ไม่ได้เปิดตรวจ GPS', 'GPS check disabled');
    let captureCoords = null;
    let distanceToCampus = null;
    const gps = currentUser.campusGps;

    if (gps && gps.enabled && !Number.isNaN(Number(gps.lat)) && !Number.isNaN(Number(gps.lng))) {
      if (!navigator.geolocation) {
        return alert(txt33('อุปกรณ์ไม่รองรับ GPS ไม่สามารถเช็กชื่อได้', 'Device does not support GPS.'));
      }
      try {
        const pos = await new Promise((res, rej) => {
          navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 10000 });
        });
        const R = 6371e3;
        const toRad = (x) => (x * Math.PI) / 180;
        const dLat = toRad(Number(gps.lat) - pos.coords.latitude);
        const dLon = toRad(Number(gps.lng) - pos.coords.longitude);
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(pos.coords.latitude)) * Math.cos(toRad(Number(gps.lat))) * Math.sin(dLon / 2) ** 2;
        const dist = Math.round(R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))));
        if (dist > Number(gps.radius || 1500)) {
          return alert(txt33(
            `เช็กชื่อไม่ผ่าน! คุณอยู่ห่างจาก "${gps.placeName}" ประมาณ ${dist.toLocaleString()} เมตร (อนุญาตไม่เกิน ${Number(gps.radius || 1500).toLocaleString()} เมตร)`,
            `Check-in failed! You are ${dist.toLocaleString()} m away from "${gps.placeName}" (max ${Number(gps.radius || 1500).toLocaleString()} m).`
          ));
        }
        captureCoords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy || 0),
          capturedAt: new Date().toISOString()
        };
        distanceToCampus = dist;
        gpsTag = txt33(
          `ยืนยัน GPS: ${gps.placeName} (ห่าง ${dist} ม.)`,
          `GPS Verified: ${gps.placeName} (${dist} m away)`
        );
      } catch (e) {
        return alert(txt33(
          'กรุณาเปิด GPS (Location) และอนุญาตสิทธิ์ตำแหน่งที่ตั้งก่อนกดเข้าเรียนครับ',
          'Please enable GPS (Location) permission before checking in.'
        ));
      }
    }

    _isAttendingMakeupLock = true;
    try {
      const stampLabel = txt33(`เรียนชดเชย: ${it.name}`, `Make-up Class: ${it.name}`);
      const photoUrl = typeof window.captureLivePhotoWithStamp === 'function'
        ? await window.captureLivePhotoWithStamp(stampLabel)
        : '';

      it.lastCheckedDate = today;
      it.done = true;
      currentUser.points = (Number(currentUser.points) || 0) + 5;
      if (typeof window.changeHp === 'function') {
        window.changeHp(5);
      } else {
        currentUser.hp = Math.min(100, (Number(currentUser.hp ?? 100)) + 5);
      }

      if (!Array.isArray(currentUser.proofLogs)) currentUser.proofLogs = [];
      currentUser.proofLogs.unshift({
        id: 'pf_mk_' + Date.now(),
        type: 'เข้าเรียน',
        title: `[ชดเชย] ${it.code ? `[${it.code}] ` : ''}${it.name}`,
        note: `เข้าเรียนชดเชยตรงเวลา (${it.start}-${it.end})`,
        photo: photoUrl,
        gpsStatus: gpsTag,
        captureCoords,
        distanceToCampus,
        pts: 5,
        reports: [],
        penalized: false,
        timeStr: new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
      });
      if (currentUser.proofLogs.length > 9) {
        currentUser.proofLogs = currentUser.proofLogs.slice(0, 9);
      }

      if (typeof window.fireConfetti === 'function') window.fireConfetti();
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();

      const gridModal = document.getElementById('timetableGridModal');
      if (gridModal && gridModal.style.display === 'flex' && typeof window.openTimetableGrid === 'function') {
        window.openTimetableGrid();
      }

      alert(txt33(
        `ยืนยันเข้าเรียนชดเชย ${it.name} สำเร็จ! +5 แต้ม (โพสต์ลงคลังหลักฐานแล้ว)`,
        `Make-up class ${it.name} check-in confirmed! +5 pts (posted to Proof Gallery).`
      ));
    } catch (err) {
      alert(txt33(
        `ยกเลิกการเช็กชื่อ: ${err} (ต้องถ่ายรูปสดยืนยันเท่านั้นจึงจะได้แต้ม)`,
        `Check-in cancelled: ${err} (Live photo proof is required).`
      ));
    } finally {
      _isAttendingMakeupLock = false;
    }
  };

  /* --- ตรวจสอบและจัดหน้าตาฟอร์มเพิ่มเรียนชดเชย (#sec-makeup) ให้เหมือนหน้าเพิ่มตารางเรียน โดยไม่สร้างช่องซ้ำ --- */
  function alignMakeupFormLikeClassSchedule() {
    const secMakeup = document.getElementById('sec-makeup');
    if (!secMakeup) return;
    const form = secMakeup.querySelector('form');
    if (!form) return;

    // หาช่อง ห้องเรียน (Room) และ กลุ่มเรียน (Sec) เดิมที่มีอยู่แล้วในฟอร์ม
    const allInputs = Array.from(form.querySelectorAll('input'));
    const existingRoomInput = allInputs.find((inp) => {
      const idCls = `${inp.id} ${inp.className} ${inp.name} ${inp.placeholder}`.toLowerCase();
      const lbl = inp.closest('div')?.querySelector('label')?.textContent?.toLowerCase() || '';
      return idCls.includes('room') || lbl.includes('ห้องเรียน') || lbl.includes('room');
    });
    const existingSecInput = allInputs.find((inp) => {
      const idCls = `${inp.id} ${inp.className} ${inp.name} ${inp.placeholder}`.toLowerCase();
      const lbl = inp.closest('div')?.querySelector('label')?.textContent?.toLowerCase() || '';
      return idCls.includes('sec') || lbl.includes('กลุ่มเรียน') || lbl.includes('sec');
    });

    // จัดตำแหน่งปุ่มบันทึกให้อยู่บรรทัดใหม่ด้านล่าง (เหมือนหน้า เพิ่มตารางเรียน)
    const submitBtn = form.querySelector('button[type="submit"], button.btn-ok, button');
    if (submitBtn) {
      const submitContainer = submitBtn.parentElement && submitBtn.parentElement !== form
        ? submitBtn.parentElement
        : submitBtn;
      submitContainer.style.gridColumn = '1 / -1';
      submitContainer.style.marginTop = '4px';
    }

    // ผูกการบันทึก Room / Sec จากช่องเดิมที่มีอยู่แล้ว
    if (form.dataset.makeupRoomSecBound !== '1') {
      form.dataset.makeupRoomSecBound = '1';
      form.addEventListener('submit', function() {
        if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;
        const roomVal = (existingRoomInput?.value || '').trim();
        const secVal = (existingSecInput?.value || '').trim();
        const beforeIds = new Set(currentUser.items.map((it) => String(it.id)));

        setTimeout(() => {
          const added = currentUser.items.find((it) => it.type === 'makeup' && !beforeIds.has(String(it.id)));
          if (added) {
            if (roomVal && !added.room) added.room = roomVal;
            if (secVal && !added.sec) added.sec = secVal;
            if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
            if (typeof window.renderAll === 'function') window.renderAll();
          }
        }, 90);
      });
    }
  }

  /* --- 2. หน้าต่าง Modal แก้ไขคาบเรียนชดเชย (openEditMakeupModal) --- */
  window.openEditMakeupModal = function(id) {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;
    const mk = currentUser.items.find((i) => String(i.id) === String(id) && i.type === 'makeup');
    if (!mk) {
      return alert(txt33('ไม่พบข้อมูลคาบเรียนชดเชยนี้', 'Make-up class record not found.'));
    }

    let modal = document.getElementById('editMakeupModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'editMakeupModal';
      modal.className = 'ios-full-modal';
      modal.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,23,0.92);backdrop-filter:blur(4px);z-index:10030;display:flex;align-items:center;justify-content:center;padding:16px;';
      document.body.appendChild(modal);
    }

    modal.innerHTML = `
      <div style="background:#0f172a;border:1.5px solid #a855f7;border-radius:16px;width:100%;max-width:420px;padding:18px;color:#fff;position:relative;max-height:88dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;box-shadow:0 18px 40px rgba(0,0,0,0.85);">
        <button type="button" onclick="document.getElementById('editMakeupModal').style.display='none'" style="position:absolute;top:14px;right:14px;background:#ef4444;color:#fff;border:none;border-radius:8px;padding:5px 10px;font-weight:bold;cursor:pointer;">${txt33('ปิด', 'Close')}</button>
        <h3 style="margin:0 0 4px;font-size:16px;color:#c084fc;">${txt33('แก้ไขข้อมูลคาบเรียนชดเชย', 'Edit Make-up Class')}</h3>
        <p style="margin:0 0 12px;font-size:11px;color:#94a3b8;">${txt33('ปรับปรุงวันนัด รหัสวิชา ชื่อวิชา ห้องเรียน Sec หรือเวลาเรียน', 'Update date, course code, name, room, sec, or class times')}</p>

        <div style="display:flex;flex-direction:column;gap:10px;font-size:13px;">
          <div style="min-width:0;">
            <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">${txt33('วัน/เดือน/ปี ที่นัด *', 'Scheduled Date *')}</label>
            <input id="editMkDate" type="date" value="${esc33(mk.date)}" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;font-size:16px;-webkit-appearance:none;">
          </div>

          <div style="display:grid;grid-template-columns:1fr 1.6fr;gap:8px;">
            <div style="min-width:0;">
              <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">${txt33('รหัสวิชา', 'Course Code')}</label>
              <input id="editMkCode" type="text" value="${esc33(mk.code)}" placeholder="เช่น LAW301" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;font-size:16px;">
            </div>
            <div style="min-width:0;">
              <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">${txt33('ชื่อวิชา *', 'Course Name *')}</label>
              <input id="editMkName" type="text" value="${esc33(mk.name)}" placeholder="ชื่อวิชา" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;font-size:16px;">
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1.3fr 1fr;gap:8px;">
            <div style="min-width:0;">
              <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">${txt33('ห้องเรียน (Room)', 'Room')}</label>
              <input id="editMkRoom" type="text" value="${esc33(mk.room)}" placeholder="เช่น SC-402" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;font-size:16px;">
            </div>
            <div style="min-width:0;">
              <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">${txt33('กลุ่มเรียน (Sec)', 'Section (Sec)')}</label>
              <input id="editMkSec" type="text" value="${esc33(mk.sec)}" placeholder="เช่น 01" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;font-size:16px;">
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div style="min-width:0;">
              <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">${txt33('เวลาเริ่ม *', 'Start Time *')}</label>
              <input id="editMkStart" type="time" value="${esc33(mk.start)}" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px;border-radius:8px;font-size:16px;-webkit-appearance:none;">
            </div>
            <div style="min-width:0;">
              <label style="color:#94a3b8;font-size:11px;display:block;margin-bottom:3px;">${txt33('เวลาเลิกเรียน *', 'End Time *')}</label>
              <input id="editMkEnd" type="time" value="${esc33(mk.end)}" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px;border-radius:8px;font-size:16px;-webkit-appearance:none;">
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px;">
            <button type="button" onclick="document.getElementById('editMakeupModal').style.display='none'" style="background:#1e293b;color:#cbd5e1;font-weight:bold;border:1px solid #334155;padding:10px;border-radius:10px;cursor:pointer;">${txt33('ยกเลิก', 'Cancel')}</button>
            <button type="button" onclick="saveEditedMakeup('${esc33(mk.id)}')" style="background:#10b981;color:#020617;font-weight:bold;border:none;padding:10px;border-radius:10px;cursor:pointer;">${txt33('บันทึกการแก้ไข', 'Save Changes')}</button>
          </div>
        </div>
      </div>
    `;
    modal.style.display = 'flex';
  };

  window.saveEditedMakeup = function(id) {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;
    const mk = currentUser.items.find((i) => String(i.id) === String(id) && i.type === 'makeup');
    if (!mk) return;

    const date = (document.getElementById('editMkDate')?.value || '').trim();
    const code = (document.getElementById('editMkCode')?.value || '').trim();
    const name = (document.getElementById('editMkName')?.value || '').trim();
    const room = (document.getElementById('editMkRoom')?.value || '').trim();
    const sec = (document.getElementById('editMkSec')?.value || '').trim();
    const start = (document.getElementById('editMkStart')?.value || '').trim();
    const end = (document.getElementById('editMkEnd')?.value || '').trim();

    if (!date || !name || !start || !end) {
      return alert(txt33(
        'กรุณากรอกวันที่ ชื่อวิชา เวลาเริ่ม และเวลาเลิกเรียนให้ครบครับ',
        'Please fill in date, course name, start time, and end time.'
      ));
    }

    const minsDiff = safeMins33(end) - safeMins33(start);
    if (minsDiff <= 0) {
      return alert(txt33('เวลาเลิกเรียนต้องมากกว่าเวลาเริ่มเรียนครับ', 'End time must be after start time.'));
    }

    mk.date = date;
    mk.code = code;
    mk.name = name;
    mk.room = room;
    mk.sec = sec;
    mk.start = start;
    mk.end = end;
    mk.hours = Number((minsDiff / 60).toFixed(1));

    const modal = document.getElementById('editMakeupModal');
    if (modal) modal.style.display = 'none';

    window.purgeExpiredMakeupClasses(false);
    if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
    if (typeof window.renderAll === 'function') window.renderAll();

    const gridModal = document.getElementById('timetableGridModal');
    if (gridModal && gridModal.style.display === 'flex' && typeof window.openTimetableGrid === 'function') {
      window.openTimetableGrid();
      if (currentUser.items.some((i) => String(i.id) === String(id)) && typeof window.inspectGridMakeupClass === 'function') {
        window.inspectGridMakeupClass(id);
      }
    }

    alert(txt33(
      `บันทึกการแก้ไขคาบชดเชย "${name}" เรียบร้อยแล้ว!`,
      `Saved changes to make-up class "${name}"!`
    ));
  };

  /* --- 1.2 ปรับปุ่มของรายการ type === 'makeup' ในหน้าหลัก (#todayList) --- */
  function patchMakeupButtonsInTodayList() {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;
    const listEl = document.getElementById('todayList');
    if (!listEl) return;

    const today = safeToday33();
    const todayMakeups = currentUser.items.filter((i) => i && i.type === 'makeup' && i.date === today);
    if (!todayMakeups.length) return;

    const rows = Array.from(listEl.querySelectorAll('.item-row'));
    rows.forEach((row) => {
      const rowText = row.textContent || '';
      const matched = todayMakeups.find((mk) => {
        const expectedTitle = `${mk.code ? `[${mk.code}] ` : ''}${mk.name}`;
        return rowText.includes(expectedTitle) && rowText.includes(`${mk.start} - ${mk.end}`);
      });
      if (!matched) return;

      const strongEl = row.querySelector('strong');
      if (strongEl && !row.querySelector('.addon-mk-tag-dash')) {
        const tag = document.createElement('span');
        tag.className = 'addon-mk-tag-dash';
        tag.style.cssText = 'background:rgba(168,85,247,0.2);border:1px solid #a855f7;color:#e9d5ff;font-size:10px;font-weight:800;padding:1px 6px;border-radius:6px;';
        tag.textContent = txt33('[ชดเชย]', '[Make-up]');
        strongEl.insertAdjacentElement('beforebegin', tag);
      }

      const roomSecLabel = formatRoomSec33(matched, true);
      if (strongEl && roomSecLabel && !row.querySelector('.addon-mk-roomsec-dash')) {
        const rs = document.createElement('span');
        rs.className = 'addon-mk-roomsec-dash';
        rs.style.cssText = 'color:#c084fc;font-size:12px;font-weight:600;';
        rs.textContent = roomSecLabel;
        strongEl.insertAdjacentElement('afterend', rs);
      }

      const actionWrap = row.children[1];
      if (!actionWrap) return;

      const isChecked = matched.lastCheckedDate === today || matched.done;
      if (isChecked) {
        actionWrap.innerHTML = '';
        return;
      }

      if (!actionWrap.querySelector('.addon-mk-attend-btn')) {
        actionWrap.innerHTML = `
          <button type="button" class="btn btn-ok btn-sm addon-mk-attend-btn" onclick="attendMakeupClass('${esc33(matched.id)}', true)">${txt33('เข้าเรียน (+5)', 'Attend (+5)')}</button>
          <button type="button" class="btn btn-danger btn-sm addon-mk-absent-btn" onclick="attendMakeupClass('${esc33(matched.id)}', false)">${txt33('ขาดเรียน', 'Absent')}</button>
        `;
      }
    });
  }

  /* --- 1.3 ปรับปุ่มและข้อมูลห้อง/Sec ในหน้ารายการเรียนชดเชย (#sec-makeup / #list-makeup) --- */
  function patchMakeupSectionList() {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;
    const listWrap = document.getElementById('list-makeup') || document.getElementById('sec-makeup');
    if (!listWrap) return;

    const today = safeToday33();
    const makeups = currentUser.items.filter((i) => i && i.type === 'makeup');
    const rows = Array.from(listWrap.querySelectorAll('.item-row'));

    rows.forEach((row) => {
      const rowText = row.textContent || '';
      const matched = makeups.find((mk) => {
        const hasName = mk.name && rowText.includes(mk.name);
        const hasTime = mk.start && mk.end && rowText.includes(mk.start) && rowText.includes(mk.end);
        const hasDate = !mk.date || rowText.includes(mk.date);
        return hasName && hasTime && hasDate;
      });
      if (!matched) return;

      // แสดง ห้องเรียน (Room) และ กลุ่มเรียน (Sec) ต่อท้ายชื่อวิชาให้เหมือนหน้า ระบบการเข้าเรียน
      const strongEl = row.querySelector('strong');
      const roomSecLabel = formatRoomSec33(matched, true);
      let rsBadge = row.querySelector('.addon-mk-list-roomsec');
      if (strongEl && roomSecLabel) {
        if (!rsBadge) {
          rsBadge = document.createElement('span');
          rsBadge.className = 'addon-mk-list-roomsec';
          rsBadge.style.cssText = 'color:#93c5fd;font-size:12px;font-weight:600;margin-left:4px;';
          strongEl.insertAdjacentElement('afterend', rsBadge);
        }
        rsBadge.textContent = roomSecLabel;
      } else if (rsBadge && !roomSecLabel) {
        rsBadge.remove();
      }

      const actionWrap = row.children[1] || row;
      // ลบปุ่ม "เริ่มจับเวลา" และ "ใช้ Skip Pass" ออก
      Array.from(actionWrap.querySelectorAll('button')).forEach((btn) => {
        const onClickStr = (btn.getAttribute('onclick') || '').toLowerCase();
        const label = (btn.textContent || '').trim().toLowerCase();
        if (
          onClickStr.includes('startfocustimer') ||
          onClickStr.includes('useskippass') ||
          label.includes('เริ่มจับเวลา') ||
          label.includes('start timer') ||
          label.includes('skip pass')
        ) {
          btn.remove();
        }
      });

      const isToday = matched.date === today;
      const isChecked = matched.lastCheckedDate === today || matched.done;

      if (isToday && !isChecked) {
        if (!actionWrap.querySelector('.addon-mk-sec-attend')) {
          const attBtn = document.createElement('button');
          attBtn.type = 'button';
          attBtn.className = 'btn btn-ok btn-sm addon-mk-sec-attend';
          attBtn.textContent = txt33('เข้าเรียน (+5)', 'Attend (+5)');
          attBtn.onclick = () => window.attendMakeupClass(matched.id, true);

          const absBtn = document.createElement('button');
          absBtn.type = 'button';
          absBtn.className = 'btn btn-danger btn-sm addon-mk-sec-absent';
          absBtn.textContent = txt33('ขาดเรียน', 'Absent');
          absBtn.onclick = () => window.attendMakeupClass(matched.id, false);

          actionWrap.insertBefore(absBtn, actionWrap.firstChild);
          actionWrap.insertBefore(attBtn, actionWrap.firstChild);
        }
      } else {
        actionWrap.querySelectorAll('.addon-mk-sec-attend, .addon-mk-sec-absent').forEach((b) => b.remove());
      }

      // ปุ่ม "แก้ไข" สไตล์เดียวกับหน้าวิชาเรียน
      let editBtn = actionWrap.querySelector('.addon-mk-edit-btn');
      if (!editBtn) {
        editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn btn-sm addon-mk-edit-btn';
        editBtn.style.cssText = 'background:#1e3a8a;border:1px solid #3b82f6;color:#93c5fd;font-weight:bold;';
        editBtn.textContent = txt33('แก้ไข', 'Edit');
        const delBtn = Array.from(actionWrap.querySelectorAll('button')).find((b) =>
          (b.getAttribute('onclick') || '').toLowerCase().includes('delete') ||
          (b.textContent || '').trim() === 'ลบ' ||
          (b.textContent || '').trim().toLowerCase() === 'delete'
        );
        if (delBtn) {
          actionWrap.insertBefore(editBtn, delBtn);
        } else {
          actionWrap.appendChild(editBtn);
        }
      }
      editBtn.onclick = () => window.openEditMakeupModal(matched.id);
    });
  }

  /* --- 3. แสดงคาบเรียนชดเชยในตารางเรียนรายสัปดาห์ (openTimetableGrid) เฉพาะสัปดาห์ปัจจุบัน --- */
  window.inspectGridMakeupClass = function(id) {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;
    const mk = currentUser.items.find((i) => String(i.id) === String(id) && i.type === 'makeup');
    const box = document.getElementById('gridClassDetail');
    if (!mk || !box) return;

    const today = safeToday33();
    const isToday = mk.date === today;
    const checked = mk.lastCheckedDate === today || mk.done;
    const roomSecLabel = formatRoomSec33(mk, true);

    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <div>
          <span style="background:rgba(168,85,247,0.22);border:1px solid #a855f7;color:#e9d5ff;font-size:10px;font-weight:800;padding:2px 6px;border-radius:6px;margin-right:4px;">${txt33('[ชดเชย]', '[Make-up]')}</span>
          <strong style="color:#fff;font-size:13px;">${esc33(mk.code ? `[${mk.code}] ` : '')}${esc33(mk.name)}</strong>
          ${roomSecLabel ? `<span style="color:#c084fc;font-size:12px;font-weight:bold;">${esc33(roomSecLabel)}</span>` : ''}
          <div style="color:#94a3b8;margin-top:3px;">
            ${txt33('วันที่นัด:', 'Date:')} ${esc33(mk.date)} | ${txt33('เวลา', 'Time')} ${esc33(mk.start)} - ${esc33(mk.end)} (${mk.hours || 0} ${txt33('ชม.', 'hrs')})
          </div>
        </div>
        <div class="addon-grid-actions" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" style="background:#1e3a8a;border:1px solid #3b82f6;color:#93c5fd;font-weight:bold;" onclick="openEditMakeupModal('${esc33(mk.id)}')">${txt33('แก้ไข', 'Edit')}</button>
          ${isToday && !checked ? `
            <button type="button" class="btn btn-ok btn-sm" onclick="attendMakeupClass('${esc33(mk.id)}', true)">${txt33('เข้าเรียน (+5)', 'Attend (+5)')}</button>
            <button type="button" class="btn btn-danger btn-sm" onclick="attendMakeupClass('${esc33(mk.id)}', false)">${txt33('ขาดเรียน', 'Absent')}</button>
          ` : (checked ? `<span class="badge badge-ok">${txt33('เช็คชื่อแล้ว', 'Checked In')}</span>` : '')}
        </div>
      </div>
    `;
  };

  const _prevOpenTimetableGrid33 = window.openTimetableGrid;
  window.openTimetableGrid = function() {
    window.purgeExpiredMakeupClasses(false);
    if (typeof _prevOpenTimetableGrid33 === 'function') {
      _prevOpenTimetableGrid33.apply(this, arguments);
    }

    const modal = document.getElementById('timetableGridModal');
    if (!modal || typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;

    const classes = currentUser.items.filter((i) => i && i.type === 'class');
    const weekMakeups = currentUser.items.filter((i) => i && i.type === 'makeup' && isDateInCurrentWeek(i.date));
    if (!weekMakeups.length) return;

    const todayDow = new Date().getDay();

    let minHour = 8;
    let maxHour = 19;
    [...classes, ...weekMakeups].forEach((item) => {
      const sMins = safeMins33(item.start);
      const eMins = safeMins33(item.end);
      if (sMins > 0) minHour = Math.min(minHour, Math.floor(sMins / 60));
      if (eMins > 0) {
        const endCol = Math.max(Math.floor(sMins / 60), Math.ceil(eMins / 60) - 1);
        maxHour = Math.max(maxHour, Math.min(23, endCol));
      }
    });

    const hours = [];
    for (let h = minHour; h <= maxHour; h++) hours.push(h);

    const headerCells = hours.map((h) =>
      `<th style="min-width:68px;padding:8px 4px;border:1px solid #334155;background:#0f172a;color:#94a3b8;font-size:11px;text-align:center;">${String(h).padStart(2, '0')}:00</th>`
    ).join('');

    const rowsHtml = DAYS_INFO.map((dayObj) => {
      const isToday = dayObj.d === todayDow;
      const dayClasses = classes.filter((c) => Number(c.day) === dayObj.d);
      const dayMakeups = weekMakeups.filter((m) => safeParseDate33(m.date).getDay() === dayObj.d);
      let cells = '';
      let skipUntil = -1;

      hours.forEach((h) => {
        if (h < skipUntil) return;
        const foundClass = dayClasses.find((c) => Math.floor(safeMins33(c.start) / 60) === h);
        const foundMakeup = !foundClass
          ? dayMakeups.find((m) => Math.floor(safeMins33(m.start) / 60) === h)
          : null;

        if (foundClass) {
          const startH = Math.floor(safeMins33(foundClass.start) / 60);
          const endH = Math.ceil(safeMins33(foundClass.end) / 60);
          const span = Math.max(1, Math.min(endH - startH, (maxHour + 1) - h));
          skipUntil = h + span;

          const remain = (foundClass.maxAbs || 0) - (foundClass.absentCount || 0);
          const isRisk = remain <= 1;
          const bg = isRisk ? 'rgba(239,68,68,0.22)' : 'rgba(16,185,129,0.18)';
          const border = isRisk ? '#ef4444' : '#10b981';

          const rsPlain = formatRoomSec33(foundClass, false);
          const rsHtml = rsPlain
            ? `<div style="font-size:10px;color:#7dd3fc;margin-top:2px;font-weight:600;">${esc33(rsPlain)}</div>`
            : '';

          cells += `<td colspan="${span}" onclick="inspectGridClass('${esc33(foundClass.id)}')" style="padding:6px;border:1px solid #334155;background:${bg};border-left:3px solid ${border};cursor:pointer;vertical-align:top;">
            <div style="font-size:11px;font-weight:bold;color:#fff;line-height:1.25;">${esc33(foundClass.code ? `[${foundClass.code}] ` : '')}${esc33(foundClass.name)}</div>
            <div style="font-size:10px;color:#cbd5e1;margin-top:3px;">${esc33(foundClass.start)}-${esc33(foundClass.end)}</div>
            ${rsHtml}
          </td>`;
        } else if (foundMakeup) {
          const startH = Math.floor(safeMins33(foundMakeup.start) / 60);
          const endH = Math.ceil(safeMins33(foundMakeup.end) / 60);
          const span = Math.max(1, Math.min(endH - startH, (maxHour + 1) - h));
          skipUntil = h + span;

          const rsPlain = formatRoomSec33(foundMakeup, false);
          const rsHtml = rsPlain
            ? `<div style="font-size:10px;color:#f3e8ff;margin-top:2px;font-weight:600;">${esc33(rsPlain)}</div>`
            : '';

          cells += `<td colspan="${span}" onclick="inspectGridMakeupClass('${esc33(foundMakeup.id)}')" style="padding:6px;border:1px solid #581c87;background:rgba(168,85,247,0.24);border-left:3.5px solid #a855f7;cursor:pointer;vertical-align:top;">
            <div style="display:inline-block;background:#9333ea;color:#fff;font-size:9px;font-weight:900;padding:1px 5px;border-radius:4px;margin-bottom:2px;">${txt33('[ชดเชย]', '[Make-up]')}</div>
            <div style="font-size:11px;font-weight:bold;color:#fff;line-height:1.25;">${esc33(foundMakeup.code ? `[${foundMakeup.code}] ` : '')}${esc33(foundMakeup.name)}</div>
            <div style="font-size:10px;color:#e9d5ff;margin-top:3px;">${esc33(foundMakeup.start)}-${esc33(foundMakeup.end)}</div>
            ${rsHtml}
          </td>`;
        } else {
          cells += `<td style="border:1px solid #1e293b;background:${isToday ? 'rgba(16,185,129,0.04)' : 'transparent'};"></td>`;
        }
      });

      const dayLabel = isEn33() ? dayObj.en : dayObj.th;
      const todayTag = isToday ? `<div style="font-size:9px;color:#6ee7b7;">${txt33('(วันนี้)', '(Today)')}</div>` : '';

      return `<tr>
        <th style="position:sticky;left:0;z-index:2;min-width:62px;padding:10px 6px;border:1px solid #334155;background:${isToday ? '#064e3b' : '#0f172a'};color:${isToday ? '#34d399' : '#e2e8f0'};font-size:12px;text-align:center;">
          ${dayLabel}${todayTag}
        </th>
        ${cells}
      </tr>`;
    }).join('');

    const tableEl = modal.querySelector('table');
    if (tableEl) {
      tableEl.style.minWidth = `${Math.max(860, 70 + hours.length * 70)}px`;
      tableEl.innerHTML = `
        <thead>
          <tr>
            <th style="position:sticky;left:0;top:0;z-index:3;background:#0f172a;border:1px solid #334155;padding:8px;color:#10b981;font-size:12px;">${txt33('วัน / เวลา', 'Day / Time')}</th>
            ${headerCells}
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      `;
    }
  };

  /* --- Extend / Wrap ฟังก์ชันเดิมแบบ Non-destructive --- */
  const _prevBootApp33 = window.bootApp;
  window.bootApp = function() {
    const res = typeof _prevBootApp33 === 'function' ? _prevBootApp33.apply(this, arguments) : undefined;
    setTimeout(() => {
      window.purgeExpiredMakeupClasses(true);
      alignMakeupFormLikeClassSchedule();
      patchMakeupButtonsInTodayList();
      patchMakeupSectionList();
    }, 180);
    return res;
  };

  const _prevRenderDashboard33 = window.renderDashboard;
  window.renderDashboard = function() {
    window.purgeExpiredMakeupClasses(false);
    const res = typeof _prevRenderDashboard33 === 'function' ? _prevRenderDashboard33.apply(this, arguments) : undefined;
    patchMakeupButtonsInTodayList();
    return res;
  };

  const _prevRenderAll33 = window.renderAll;
  window.renderAll = function() {
    window.purgeExpiredMakeupClasses(false);
    const res = typeof _prevRenderAll33 === 'function' ? _prevRenderAll33.apply(this, arguments) : undefined;
    alignMakeupFormLikeClassSchedule();
    patchMakeupButtonsInTodayList();
    patchMakeupSectionList();
    return res;
  };

  const _prevToggleAddonForceLang33 = window.toggleAddonForceLang;
  window.toggleAddonForceLang = function() {
    const res = typeof _prevToggleAddonForceLang33 === 'function'
      ? _prevToggleAddonForceLang33.apply(this, arguments)
      : undefined;
    patchMakeupButtonsInTodayList();
    patchMakeupSectionList();
    const gridModal = document.getElementById('timetableGridModal');
    if (gridModal && gridModal.style.display === 'flex' && typeof window.openTimetableGrid === 'function') {
      window.openTimetableGrid();
    }
    return res;
  };

  let _obs33Timer = null;
  const obs33 = new MutationObserver(() => {
    clearTimeout(_obs33Timer);
    _obs33Timer = setTimeout(() => {
      alignMakeupFormLikeClassSchedule();
      patchMakeupButtonsInTodayList();
      patchMakeupSectionList();
    }, 60);
  });

  function startMakeupAddon33() {
    window.purgeExpiredMakeupClasses(false);
    alignMakeupFormLikeClassSchedule();
    patchMakeupButtonsInTodayList();
    patchMakeupSectionList();
    if (document.body) {
      obs33.observe(document.body, { childList: true, subtree: true });
    }
    setInterval(() => {
      window.purgeExpiredMakeupClasses(true);
    }, 30000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startMakeupAddon33);
  } else {
    startMakeupAddon33();
  }
})();
/* === 34. MAKE-UP CLASS ROOM & SEC CAPTURE + BUDDHIST ERA DATE DISPLAY FIX === */
(function initMakeupRoomSecAndDateFix34() {
  function isEn34() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function txt34(th, en) {
    return isEn34() ? en : th;
  }

  function formatRoomSec34(item, parens = false) {
    if (!item) return '';
    const r = String(item.room ?? '').trim();
    const s = String(item.sec ?? '').trim();
    const parts = [];
    if (r) parts.push(`${txt34('ห้อง', 'Room')} ${r}`);
    if (s) parts.push(`Sec ${s}`);
    if (!parts.length) return '';
    const joined = parts.join(' • ');
    return parens ? ` (${joined})` : joined;
  }

  function findMakeupRoomSecInputs() {
    const secMakeup = document.getElementById('sec-makeup');
    if (!secMakeup) return { roomInput: null, secInput: null };
    const allInputs = Array.from(secMakeup.querySelectorAll('input'));

    const roomInput = allInputs.find((inp) => {
      const meta = `${inp.id} ${inp.className} ${inp.name} ${inp.placeholder}`.toLowerCase();
      const lbl = inp.closest('div')?.querySelector('label')?.textContent?.toLowerCase() || '';
      return meta.includes('room') || meta.includes('sc-402') || lbl.includes('ห้องเรียน') || lbl.includes('room');
    }) || null;

    const secInput = allInputs.find((inp) => {
      const meta = `${inp.id} ${inp.className} ${inp.name} ${inp.placeholder}`.toLowerCase();
      const lbl = inp.closest('div')?.querySelector('label')?.textContent?.toLowerCase() || '';
      return meta.includes('sec') || meta.includes('01') || lbl.includes('กลุ่มเรียน') || lbl.includes('sec');
    }) || null;

    return { roomInput, secInput };
  }

  // เก็บค่า Room และ Sec แบบ Real-time ในจังหวะที่ผู้ใช้พิมพ์ ก่อนที่ form.reset() จะล้างค่าทิ้ง
  let _lastTypedMakeupRoom = '';
  let _lastTypedMakeupSec = '';

  function bindLiveMakeupInputTracker() {
    const { roomInput, secInput } = findMakeupRoomSecInputs();
    if (roomInput && roomInput.dataset.tracked34 !== '1') {
      roomInput.dataset.tracked34 = '1';
      roomInput.addEventListener('input', () => { _lastTypedMakeupRoom = roomInput.value.trim(); });
      roomInput.addEventListener('change', () => { _lastTypedMakeupRoom = roomInput.value.trim(); });
    }
    if (secInput && secInput.dataset.tracked34 !== '1') {
      secInput.dataset.tracked34 = '1';
      secInput.addEventListener('input', () => { _lastTypedMakeupSec = secInput.value.trim(); });
      secInput.addEventListener('change', () => { _lastTypedMakeupSec = secInput.value.trim(); });
    }
  }

  // ดักจับจังหวะกดปุ่มบันทึก / submit ฟอร์มเรียนชดเชย (Capture Phase) ก่อนที่ฟังก์ชันเดิมจะล้างฟอร์ม
  function commitRoomSecToNewestMakeup(capturedRoom, capturedSec) {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;
    const makeups = currentUser.items.filter((i) => i && i.type === 'makeup');
    if (!makeups.length) return;

    // หาตัวล่าสุดที่เพิ่งถูกเพิ่มเข้ามา
    const newest = makeups[makeups.length - 1];
    const first = makeups[0];
    const target = (!newest.room && !newest.sec) ? newest : ((!first.room && !first.sec) ? first : newest);

    if (target) {
      if (capturedRoom) target.room = capturedRoom;
      if (capturedSec) target.sec = capturedSec;
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();
    }
  }

  document.addEventListener('submit', function(e) {
    const secMakeup = document.getElementById('sec-makeup');
    if (!secMakeup || !secMakeup.contains(e.target)) return;

    const { roomInput, secInput } = findMakeupRoomSecInputs();
    const capturedRoom = (roomInput ? roomInput.value : _lastTypedMakeupRoom).trim();
    const capturedSec = (secInput ? secInput.value : _lastTypedMakeupSec).trim();

    if (!capturedRoom && !capturedSec) return;

    setTimeout(() => {
      commitRoomSecToNewestMakeup(capturedRoom, capturedSec);
      if (roomInput) roomInput.value = '';
      if (secInput) secInput.value = '';
      _lastTypedMakeupRoom = '';
      _lastTypedMakeupSec = '';
    }, 30);
  }, true);

  // แปลงวันที่ให้เทียบได้ทั้งรูปแบบ ค.ศ. (2026-12-06) และ พ.ศ. (2569-12-06)
  function getDateVariants(dateStr) {
    const clean = String(dateStr || '').trim().split('T')[0];
    if (!clean) return [];
    const variants = [clean];
    const parts = clean.split('-');
    if (parts.length === 3 && parts[0].length === 4) {
      const y = Number(parts[0]);
      if (!Number.isNaN(y)) {
        if (y > 2400) {
          variants.push(`${y - 543}-${parts[1]}-${parts[2]}`);
        } else {
          variants.push(`${y + 543}-${parts[1]}-${parts[2]}`);
        }
      }
    }
    return variants;
  }

  // บังคับแสดง (ห้อง ... • Sec ...) ในรายการเรียนชดเชยและหน้าหลักให้ครบทุกแถว (รองรับทั้งวันที่ พ.ศ. และ ค.ศ.)
  function renderMakeupRoomSecBadges34() {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;
    const makeups = currentUser.items.filter((i) => i && i.type === 'makeup');
    if (!makeups.length) return;

    const containers = [
      document.getElementById('list-makeup'),
      document.getElementById('sec-makeup'),
      document.getElementById('todayList')
    ].filter(Boolean);

    containers.forEach((wrap) => {
      const rows = Array.from(wrap.querySelectorAll('.item-row'));
      rows.forEach((row) => {
        const rowText = row.textContent || '';
        const matched = makeups.find((mk) => {
          const hasName = mk.name && rowText.includes(mk.name);
          const hasTime = mk.start && mk.end && rowText.includes(mk.start) && rowText.includes(mk.end);
          if (!hasName || !hasTime) return false;
          if (wrap.id === 'todayList') return true;
          const dateVars = getDateVariants(mk.date);
          return !dateVars.length || dateVars.some((dv) => rowText.includes(dv));
        });

        if (!matched) return;

        const strongEl = row.querySelector('strong');
        if (!strongEl) return;

        const label = formatRoomSec34(matched, true);
        let badge = row.querySelector('.addon-mk-list-roomsec, .addon-mk-roomsec-dash, .addon-mk-roomsec-34');

        if (!label) {
          if (badge) badge.remove();
          return;
        }

        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'addon-mk-roomsec-34';
          badge.style.cssText = 'color:#93c5fd;font-size:12px;font-weight:600;margin-left:5px;';
          strongEl.insertAdjacentElement('afterend', badge);
        }
        if (badge.textContent !== label) {
          badge.textContent = label;
        }
      });
    });
  }

  const _prevRenderAll34 = window.renderAll;
  window.renderAll = function() {
    const res = typeof _prevRenderAll34 === 'function' ? _prevRenderAll34.apply(this, arguments) : undefined;
    bindLiveMakeupInputTracker();
    renderMakeupRoomSecBadges34();
    return res;
  };

  const _prevRenderDashboard34 = window.renderDashboard;
  window.renderDashboard = function() {
    const res = typeof _prevRenderDashboard34 === 'function' ? _prevRenderDashboard34.apply(this, arguments) : undefined;
    renderMakeupRoomSecBadges34();
    return res;
  };

  let _obs34Timer = null;
  const obs34 = new MutationObserver(() => {
    clearTimeout(_obs34Timer);
    _obs34Timer = setTimeout(() => {
      bindLiveMakeupInputTracker();
      renderMakeupRoomSecBadges34();
    }, 50);
  });

  function start34() {
    bindLiveMakeupInputTracker();
    renderMakeupRoomSecBadges34();
    if (document.body) {
      obs34.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start34);
  } else {
    start34();
  }
})();
/* === 35. PVP ATTACK DELIVERY & RETRY FIX === */
(function initPvpAttackDeliveryAndRetryFix() {
  const PVP_DB_URL = typeof FIREBASE_DB_URL !== 'undefined'
    ? FIREBASE_DB_URL
    : 'https://lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app';

  const PVP_ITEMS_LOOKUP = {
    point_bomb: {
      id: 'point_bomb',
      icon: '💣',
      thName: 'ระเบิดตัดแต้ม (Point Bomb)',
      enName: 'Point Bomb',
      ptsDmg: 20,
      hpPctDmg: 0,
      leechPts: 0,
      isShield: false,
      isMeteor: false
    },
    hp_shock: {
      id: 'hp_shock',
      icon: '⚡',
      thName: 'สายฟ้ากระชากเลือด (HP Shock)',
      enName: 'HP Shock',
      ptsDmg: 0,
      hpPctDmg: 25,
      leechPts: 0,
      isShield: false,
      isMeteor: false
    },
    point_leech: {
      id: 'point_leech',
      icon: '🧲',
      thName: 'มือขโมยแต้ม (Point Leech)',
      enName: 'Point Leech',
      ptsDmg: 25,
      hpPctDmg: 0,
      leechPts: 25,
      isShield: false,
      isMeteor: false
    },
    meteor_strike: {
      id: 'meteor_strike',
      icon: '☄️',
      thName: 'อุกกาบาตทำลายล้าง (Meteor Strike)',
      enName: 'Meteor Strike',
      ptsDmg: 40,
      hpPctDmg: 35,
      leechPts: 0,
      isShield: false,
      isMeteor: true
    },
    mirror_shield: {
      id: 'mirror_shield',
      icon: '🛡️',
      thName: 'โล่สะท้อนการโจมตี (Mirror Shield)',
      enName: 'Mirror Shield',
      ptsDmg: 0,
      hpPctDmg: 0,
      leechPts: 0,
      isShield: true,
      isMeteor: false
    }
  };

  const PVP_METEOR_TAUNTS_35 = {
    th: [
      '☄️ อุกกาบาตถล่มหัว! โดนเพื่อนซัดร่วง -40 แต้ม / -35% HP อย่ามัวแต่อู้ รีบเก็บแต้มมาเอาคืน!',
      '☄️ ตูมมม! โดนเพื่อนถล่มด้วยอุกกาบาตทำลายล้าง แต้มหาย -40 เลือดลด -35% นอนจมกองไฟไปซะ!',
      '☄️ โดนเพื่อนลอบโจมตีด้วยอุกกาบาต! อย่ามัวแต่นั่งเฉย รีบทำเควสแล้วไปล้างแค้นด่วน!'
    ],
    en: [
      '☄️ METEOR IMPACT! Blasted by a friend (-40 pts / -35% HP). Stop slacking and strike back!',
      '☄️ KABOOM! Hit by a Meteor Strike! -40 pts & -35% HP wiped out!',
      '☄️ DEVASTATING AMBUSH! Finish your daily quest and get your revenge!'
    ]
  };

  let _pvpSendingAttack35 = false;
  let _pvpProcessingQueue35 = false;

  function isPvpEn35() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function pvpTxt35(th, en) {
    return isPvpEn35() ? en : th;
  }

  function pvpSafeKey35(id) {
    if (typeof safeCloudKey === 'function') return safeCloudKey(id);
    return encodeURIComponent(String(id || '').trim().toLowerCase()).replace(/\./g, '%2E');
  }

  function normalizePvpQueueToArray(rawQueue) {
    if (!rawQueue) return [];
    if (Array.isArray(rawQueue)) {
      return rawQueue.filter(item => item && typeof item === 'object');
    }
    if (typeof rawQueue === 'object') {
      return Object.entries(rawQueue)
        .map(([fbKey, val]) => {
          if (!val || typeof val !== 'object') return null;
          return {
            ...val,
            id: val.id || fbKey
          };
        })
        .filter(Boolean);
    }
    return [];
  }

  function ensureUserPvpFields35() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    if (!currentUser.pvpArsenal || typeof currentUser.pvpArsenal !== 'object') {
      currentUser.pvpArsenal = {};
    }
    Object.keys(PVP_ITEMS_LOOKUP).forEach((k) => {
      if (typeof currentUser.pvpArsenal[k] !== 'number' || currentUser.pvpArsenal[k] < 0) {
        currentUser.pvpArsenal[k] = 0;
      }
    });
    currentUser.incomingPvpAttacks = normalizePvpQueueToArray(currentUser.incomingPvpAttacks);
    if (!Array.isArray(currentUser.pvpBattleLogs)) {
      currentUser.pvpBattleLogs = [];
    }
  }

  function sleepMs(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /* --- Helper ยิง Fetch พร้อม Auto-Retry 2 ครั้ง (ห่างกัน 500ms) และตรวจสอบ res.ok --- */
  async function fetchJsonWithRetry(url, options = {}, maxRetries = 2, delayMs = 500) {
    let lastError = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const res = await fetch(url, options);
        if (!res.ok) {
          let errDetail = '';
          try {
            const errBody = await res.text();
            if (errBody) errDetail = ` - ${errBody.slice(0, 120)}`;
          } catch (e) {}
          const httpErr = new Error(`HTTP ${res.status}${res.statusText ? ' ' + res.statusText : ''}${errDetail}`);
          httpErr.httpStatus = res.status;
          throw httpErr;
        }
        const data = await res.json();
        return { res, data };
      } catch (err) {
        lastError = err;
        if (attempt < maxRetries) {
          await sleepMs(delayMs);
        }
      }
    }
    throw lastError || new Error('Unknown network error');
  }

  /* --- 1. ดึงเฉพาะฟิลด์ที่จำเป็นของเป้าหมาย (ไม่โหลดรูป Base64 ขนาดใหญ่ซ้ำซ้อน) --- */
  async function fetchTargetLightProfile(targetKey) {
    const fields = ['id', 'name', 'points', 'hp', 'incomingPvpAttacks'];
    const results = await Promise.all(
      fields.map(async (field) => {
        const { data } = await fetchJsonWithRetry(`${PVP_DB_URL}/users/${targetKey}/${field}.json`, {}, 2, 500);
        return [field, data];
      })
    );

    const profile = {};
    results.forEach(([k, v]) => {
      profile[k] = v;
    });

    if (
      profile.points === null &&
      profile.hp === null &&
      profile.name === null &&
      profile.id === null
    ) {
      return null;
    }
    return profile;
  }

  /* --- 2. ฟังก์ชันสะท้อนกลับเมื่อ Mirror Shield ทำงาน (PATCH เฉพาะคิวโจมตี) --- */
  window.sendReflectAttackToAttacker = async function(attackerId, originalItemNameTh, originalItemNameEn) {
    if (!attackerId || typeof currentUser === 'undefined' || !currentUser) return;
    try {
      const targetKey = pvpSafeKey35(attackerId);
      const { data: rawQueue } = await fetchJsonWithRetry(
        `${PVP_DB_URL}/users/${targetKey}/incomingPvpAttacks.json`,
        {},
        2,
        500
      );

      const queueArr = normalizePvpQueueToArray(rawQueue);
      queueArr.push({
        id: 'pvp_ref_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        fromId: currentUser.id,
        fromName: currentUser.name || currentUser.id,
        itemId: 'mirror_reflect',
        itemIcon: '🛡️',
        itemThName: `โล่สะท้อนกลับ (จาก ${originalItemNameTh})`,
        itemEnName: `Mirror Shield Reflect (from ${originalItemNameEn})`,
        ptsDmg: 15,
        hpPctDmg: 0,
        isReflect: true,
        tauntText: '',
        createdAt: new Date().toISOString(),
        processed: false,
        seenByVictim: false
      });

      const trimmedQueue = queueArr.slice(-25);

      await fetchJsonWithRetry(
        `${PVP_DB_URL}/users/${targetKey}.json`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ incomingPvpAttacks: trimmedQueue })
        },
        2,
        500
      );
    } catch (e) {}
  };

  /* --- 3. ประมวลผลคิวโจมตีขาเข้า (รองรับทั้ง Array และ Object จาก Firebase) --- */
  async function processIncomingPvpQueue35() {
    if (_pvpProcessingQueue35) return;
    if (typeof currentUser === 'undefined' || !currentUser) return;
    ensureUserPvpFields35();

    const unprocessed = currentUser.incomingPvpAttacks.filter((atk) => atk && atk.processed !== true);
    if (!unprocessed.length) {
      if (typeof window.updateTopRightPvpBadge === 'function') window.updateTopRightPvpBadge();
      return;
    }

    _pvpProcessingQueue35 = true;
    try {
      let anyBlocked = false;
      let anyDamaged = false;
      const alertLines = [];

      for (const atk of unprocessed) {
        atk.processed = true;
        atk.processedAt = new Date().toISOString();

        const hasShield = !atk.isReflect && (Number(currentUser.pvpArsenal?.mirror_shield) || 0) > 0;
        const itemLabel = isPvpEn35() ? (atk.itemEnName || atk.itemThName) : (atk.itemThName || atk.itemEnName);
        const attackerName = atk.fromName || atk.fromId || pvpTxt35('เพื่อน', 'A friend');

        if (hasShield) {
          currentUser.pvpArsenal.mirror_shield = Math.max(0, (Number(currentUser.pvpArsenal.mirror_shield) || 0) - 1);
          atk.blockedByShield = true;
          anyBlocked = true;

          currentUser.pvpBattleLogs.unshift({
            id: 'log_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            direction: 'defend',
            thText: `🛡️ โล่สะท้อนทำงาน! ป้องกัน "${atk.itemThName}" จาก ${attackerName} และสะท้อน -15 แต้มกลับไป!`,
            enText: `🛡️ Mirror Shield blocked "${atk.itemEnName}" from ${attackerName} and reflected -15 pts back!`,
            timeStr: new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
          });

          alertLines.push(pvpTxt35(
            `🛡️ โล่สะท้อนทำงาน! กัน "${itemLabel}" จาก ${attackerName} และสะท้อน -15 แต้มกลับไป!`,
            `🛡️ Mirror Shield blocked "${itemLabel}" from ${attackerName} & reflected -15 pts!`
          ));

          await window.sendReflectAttackToAttacker(
            atk.fromId,
            atk.itemThName || 'การโจมตี',
            atk.itemEnName || 'Attack'
          );
        } else {
          const ptsLoss = Math.max(0, Number(atk.ptsDmg) || 0);
          const hpLoss = Math.max(0, Number(atk.hpPctDmg) || 0);

          if (ptsLoss > 0) {
            currentUser.points = (Number(currentUser.points) || 0) - ptsLoss;
          }
          if (hpLoss > 0) {
            if (typeof window.changeHp === 'function') {
              window.changeHp(-hpLoss);
            } else {
              currentUser.hp = Math.max(0, Math.min(100, (Number(currentUser.hp ?? 100)) - hpLoss));
            }
          }

          if (atk.tauntText) {
            currentUser.pvpMeteorTaunt = {
              text: atk.tauntText,
              fromName: attackerName,
              expiresAt: Date.now() + 24 * 60 * 60 * 1000
            };
          }

          anyDamaged = true;
          const dmgSummaryTh = [
            ptsLoss > 0 ? `-${ptsLoss} แต้ม` : '',
            hpLoss > 0 ? `-${hpLoss}% HP` : ''
          ].filter(Boolean).join(' และ ');
          const dmgSummaryEn = [
            ptsLoss > 0 ? `-${ptsLoss} pts` : '',
            hpLoss > 0 ? `-${hpLoss}% HP` : ''
          ].filter(Boolean).join(' & ');

          currentUser.pvpBattleLogs.unshift({
            id: 'log_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            direction: 'incoming',
            thText: `${atk.itemIcon || '⚔️'} ถูก ${attackerName} โจมตีด้วย "${atk.itemThName}" (${dmgSummaryTh})`,
            enText: `${atk.itemIcon || '⚔️'} Attacked by ${attackerName} with "${atk.itemEnName}" (${dmgSummaryEn})`,
            timeStr: new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
          });

          alertLines.push(pvpTxt35(
            `${atk.itemIcon || '⚔️'} ถูก ${attackerName} โจมตีด้วย "${itemLabel}" (${dmgSummaryTh})`,
            `${atk.itemIcon || '⚔️'} Hit by ${attackerName} using "${itemLabel}" (${dmgSummaryEn})`
          ));
        }
      }

      if (currentUser.pvpBattleLogs.length > 30) {
        currentUser.pvpBattleLogs = currentUser.pvpBattleLogs.slice(0, 30);
      }

      if (navigator.vibrate && anyDamaged) {
        try { navigator.vibrate([300, 120, 300]); } catch (e) {}
      }

      if (typeof window.showIosInAppBanner === 'function' && alertLines.length) {
        window.showIosInAppBanner(
          anyDamaged
            ? pvpTxt35('⚔️ แจ้งเตือนการโจมตี PvP!', '⚔️ PvP Attack Alert!')
            : pvpTxt35('🛡️ โล่สะท้อนทำงาน!', '🛡️ Mirror Shield Activated!'),
          alertLines.join(' | ')
        );
      }

      if (typeof window.updateTopRightPvpBadge === 'function') window.updateTopRightPvpBadge();
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();
    } finally {
      _pvpProcessingQueue35 = false;
    }
  }

  /* --- 4. Override window.launchPvpAttackOnFriend (ส่งเฉพาะ PATCH คิวโจมตี + Retry + ปลดล็อกปุ่มเสมอ) --- */
  window.launchPvpAttackOnFriend = async function(itemId) {
    if (_pvpSendingAttack35) return;
    if (typeof currentUser === 'undefined' || !currentUser) return;
    ensureUserPvpFields35();

    const item = PVP_ITEMS_LOOKUP[itemId];
    if (!item || item.isShield) return;

    const currentPoints = Number(currentUser.points) || 0;
    if (currentPoints < 100) {
      alert(pvpTxt35(
        `🔒 ต้องมีแต้มสะสมขั้นต่ำ 100 แต้มจึงจะเปิดฉากโจมตีเพื่อนได้ (ปัจจุบัน ${currentPoints} / 100 แต้ม)`,
        `🔒 You need at least 100 points to attack friends (Current: ${currentPoints} / 100 pts).`
      ));
      return;
    }

    const ownedQty = Number(currentUser.pvpArsenal[item.id]) || 0;
    if (ownedQty <= 0) {
      alert(pvpTxt35(
        'คุณไม่มีไอเทมชิ้นนี้ในคลัง กรุณาซื้อจากร้านค้าก่อน',
        'You do not own this item. Buy it from the shop first.'
      ));
      return;
    }

    const modalSelectEl = document.querySelector('#pvpBattleModal select');
    const targetId = String(modalSelectEl?.value || '').trim();
    if (!targetId) {
      alert(pvpTxt35(
        'กรุณาเลือกเพื่อนเป้าหมายที่ต้องการโจมตีก่อนครับ',
        'Please select a target friend first.'
      ));
      return;
    }

    _pvpSendingAttack35 = true;
    // อัปเดตข้อความปุ่มเฉพาะในหน้า #pvpBattleModal เป็น "กำลังยิง..."
    const pvpModal = document.getElementById('pvpBattleModal');
    if (pvpModal) {
      pvpModal.querySelectorAll('button[onclick^="launchPvpAttackOnFriend"]').forEach((btn) => {
        btn.disabled = true;
        btn.textContent = pvpTxt35('กำลังยิง...', 'Firing...');
      });
    }

    try {
      const targetKey = pvpSafeKey35(targetId);

      // ขั้นตอน 1: ดึงเฉพาะฟิลด์ที่จำเป็นของเป้าหมาย (points, hp, name, id, incomingPvpAttacks) ไม่โหลดรูป Base64
      const targetUser = await fetchTargetLightProfile(targetKey);
      if (!targetUser) {
        alert(pvpTxt35(
          'ไม่พบข้อมูลเพื่อนเป้าหมายบนเซิร์ฟเวอร์',
          'Target friend not found on server.'
        ));
        return;
      }

      const targetPts = Number(targetUser.points) || 0;
      const targetHp = Number(targetUser.hp ?? 100);

      // ป้องกันการซ้ำเติมเป้าหมายปางตาย
      if (targetPts <= 0 || targetHp <= 1) {
        alert(pvpTxt35(
          'เป้าหมายอยู่ในสภาพปางตาย ไม่สามารถซ้ำเติมได้',
          'Target is near death (points <= 0 or HP <= 1) and cannot be attacked!'
        ));
        return;
      }

      // เตรียมคิวโจมตี (รองรับทั้ง Array และ Object เดิมจาก Firebase)
      const existingQueue = normalizePvpQueueToArray(targetUser.incomingPvpAttacks);

      let tauntText = '';
      if (item.isMeteor) {
        const pool = isPvpEn35() ? PVP_METEOR_TAUNTS_35.en : PVP_METEOR_TAUNTS_35.th;
        tauntText = pool[Math.floor(Math.random() * pool.length)];
      }

      const attackPayload = {
        id: 'pvp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        fromId: currentUser.id,
        fromName: currentUser.name || currentUser.id,
        itemId: item.id,
        itemIcon: item.icon,
        itemThName: item.thName,
        itemEnName: item.enName,
        ptsDmg: item.ptsDmg,
        hpPctDmg: item.hpPctDmg,
        isMeteor: item.isMeteor,
        tauntText,
        createdAt: new Date().toISOString(),
        processed: false,
        seenByVictim: false
      };

      const updatedQueue = [...existingQueue, attackPayload].slice(-25);

      // ขั้นตอน 2: PATCH เฉพาะฟิลด์ incomingPvpAttacks เพื่อลด Payload ให้เล็กที่สุด + Retry อัตโนมัติ 2 ครั้ง
      await fetchJsonWithRetry(
        `${PVP_DB_URL}/users/${targetKey}.json`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ incomingPvpAttacks: updatedQueue })
        },
        2,
        500
      );

      // ขั้นตอน 3: หักไอเทมออกจากคลังและบวกแต้มดูดเลือดต่อเมื่อ Firebase ตอบกลับ res.ok สำเร็จแล้วเท่านั้น
      currentUser.pvpArsenal[item.id] = Math.max(0, ownedQty - 1);

      if (item.leechPts > 0) {
        currentUser.points = (Number(currentUser.points) || 0) + item.leechPts;
      }

      const targetDisplayName = targetUser.name || targetUser.id || targetId;
      currentUser.pvpBattleLogs.unshift({
        id: 'log_' + Date.now(),
        direction: 'outgoing',
        thText: `${item.icon} โจมตี ${targetDisplayName} ด้วย "${item.thName}"${item.leechPts > 0 ? ` (+${item.leechPts} แต้มเข้าตัว)` : ''}`,
        enText: `${item.icon} Attacked ${targetDisplayName} with "${item.enName}"${item.leechPts > 0 ? ` (+${item.leechPts} pts gained)` : ''}`,
        timeStr: new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
      });
      if (currentUser.pvpBattleLogs.length > 30) {
        currentUser.pvpBattleLogs = currentUser.pvpBattleLogs.slice(0, 30);
      }

      if (typeof window.fireConfetti === 'function') window.fireConfetti();
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();

      alert(pvpTxt35(
        `⚔️ ส่งการโจมตี "${item.thName}" ใส่ ${targetDisplayName} สำเร็จ!${item.leechPts > 0 ? `\n🧲 ดูดแต้มเข้าตัวคุณทันที +${item.leechPts} แต้ม!` : ''}`,
        `⚔️ Launched "${item.enName}" at ${targetDisplayName}!${item.leechPts > 0 ? `\n🧲 Leeched +${item.leechPts} pts immediately!` : ''}`
      ));
    } catch (err) {
      const errorCodeMsg = err?.message || String(err || 'Unknown Error');
      alert(pvpTxt35(
        `ไม่สามารถส่งการโจมตีได้ (${errorCodeMsg})\nกรุณาลองใหม่อีกครั้ง`,
        `Failed to launch attack (${errorCodeMsg})\nPlease try again.`
      ));
    } finally {
      // ปลดล็อกสถานะและรีเฟรชปุ่มในหน้า #pvpBattleModal เสมอ ป้องกันปุ่มค้างคำว่า "กำลังยิง..."
      _pvpSendingAttack35 = false;
      if (typeof window.renderPvpBattleModalBody === 'function') {
        await window.renderPvpBattleModalBody();
      }
    }
  };

  /* --- 5. Extend syncCloudSocialState เพื่อรองรับ incomingPvpAttacks ทั้ง Array และ Object --- */
  const _prevSyncCloudSocialState35 = window.syncCloudSocialState;
  window.syncCloudSocialState = async function() {
    const res = typeof _prevSyncCloudSocialState35 === 'function'
      ? await _prevSyncCloudSocialState35.apply(this, arguments)
      : undefined;

    if (typeof currentUser !== 'undefined' && currentUser?.id) {
      try {
        const { data: cloudQueueRaw } = await fetchJsonWithRetry(
          `${PVP_DB_URL}/users/${pvpSafeKey35(currentUser.id)}/incomingPvpAttacks.json`,
          {},
          1,
          500
        );
        const cloudQueue = normalizePvpQueueToArray(cloudQueueRaw);
        if (cloudQueue.length) {
          ensureUserPvpFields35();
          const localMap = new Map(currentUser.incomingPvpAttacks.map((a) => [a.id, a]));
          cloudQueue.forEach((cAtk) => {
            if (!cAtk || !cAtk.id) return;
            const localItem = localMap.get(cAtk.id);
            if (localItem) {
              localMap.set(cAtk.id, {
                ...cAtk,
                processed: localItem.processed || cAtk.processed,
                seenByVictim: localItem.seenByVictim || cAtk.seenByVictim,
                blockedByShield: localItem.blockedByShield || cAtk.blockedByShield
              });
            } else {
              localMap.set(cAtk.id, cAtk);
            }
          });
          currentUser.incomingPvpAttacks = Array.from(localMap.values()).slice(-25);
        }
      } catch (e) {}

      await processIncomingPvpQueue35();
    }
    return res;
  };

  if (typeof currentUser !== 'undefined' && currentUser) {
    ensureUserPvpFields35();
    setTimeout(() => processIncomingPvpQueue35(), 550);
  }
})();
/* === 36. DAILY QUEST TIMER, START FLOW, AI PHOTO AUDIT & REWARD CLAWBACK === */
(function initDailyQuestTimerAiAuditAndClawback() {
  const DQ36_STYLE_ID = 'dq36TimerAuditStyles';
  const DQ36_DB_URL = typeof FIREBASE_DB_URL !== 'undefined'
    ? FIREBASE_DB_URL
    : 'https://lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app';

  const TIER_MIN_SECONDS = {
    easy: 5 * 60,         // 5 นาที
    normal: 15 * 60,      // 15 นาที
    hard: 30 * 60,        // 30 นาที
    catastrophe: 45 * 60  // 45 นาที
  };

  const TIER_EXP_VALUES = {
    easy: 50,
    normal: 100,
    hard: 200,
    catastrophe: 500
  };

  let _dq36CountdownTimer = null;
  let _dq36TopBadgeTimer = null;
  let _dq36IsCompleting = false;
  let _dq36IsProcessingClawback = false;
  let _dq36IsSyncing = false;

  function isDq36En() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function dq36Txt(th, en) {
    return isDq36En() ? en : th;
  }

  function dq36Today() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function dq36SafeKey(id) {
    if (typeof safeCloudKey === 'function') return safeCloudKey(id);
    return encodeURIComponent(String(id || '').trim().toLowerCase()).replace(/\./g, '%2E');
  }

  function dq36Esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function injectDq36Styles() {
    if (document.getElementById(DQ36_STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = DQ36_STYLE_ID;
    st.textContent = `
      .dq36-timer-box {
        background: linear-gradient(135deg, #020617 0%, #0f172a 100%);
        border: 1.5px solid #38bdf8;
        border-radius: 14px;
        padding: 14px;
        text-align: center;
        margin-bottom: 12px;
        box-shadow: 0 8px 24px rgba(56, 189, 248, 0.16);
      }
      .dq36-countdown-digits {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 28px;
        font-weight: 900;
        letter-spacing: 2px;
        color: #38bdf8;
        margin: 6px 0;
        text-shadow: 0 0 14px rgba(56, 189, 248, 0.45);
      }
      .dq36-top-timer-pill {
        position: absolute;
        bottom: -9px;
        left: 50%;
        transform: translateX(-50%);
        background: #0284c7;
        color: #ffffff;
        border: 1px solid #bae6fd;
        border-radius: 999px;
        padding: 0 5px;
        font-size: 9px;
        font-weight: 900;
        line-height: 1.3;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        white-space: nowrap;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.75);
        pointer-events: none;
        z-index: 6;
      }
    `;
    document.head.appendChild(st);
  }

  /* --- 1. คำนวณระยะเวลาภารกิจอัตโนมัติ (requiredDurationSec) & ฟอร์แมต HH:MM:SS --- */
  function computeRequiredDurationSec(q) {
    if (!q) return 300;
    const existing = Number(q.requiredDurationSec);
    if (!Number.isNaN(existing) && existing > 0) return Math.round(existing);

    const combinedText = `${q.thTitle || ''} ${q.thDesc || ''} ${q.enTitle || ''} ${q.enDesc || ''}`;

    // จับรูปแบบชั่วโมง (ไทย / อังกฤษ)
    const hrMatch = combinedText.match(/(\d+(?:\.\d+)?)\s*(?:ชั่วโมง|ชม\.?|hours?|hrs?)/i);
    if (hrMatch) {
      const hrs = parseFloat(hrMatch[1]);
      if (!Number.isNaN(hrs) && hrs > 0) {
        return Math.round(hrs * 3600);
      }
    }

    // จับรูปแบบนาที (ไทย / อังกฤษ)
    const minMatch = combinedText.match(/(\d+(?:\.\d+)?)\s*(?:นาที|mins?|minutes?)/i);
    if (minMatch) {
      const mins = parseFloat(minMatch[1]);
      if (!Number.isNaN(mins) && mins > 0) {
        return Math.round(mins * 60);
      }
    }

    const tierKey = String(q.tier || 'easy').toLowerCase();
    return TIER_MIN_SECONDS[tierKey] || 300;
  }

  function formatDurationHms(totalSec) {
    const safeSec = Math.max(0, Math.floor(Number(totalSec) || 0));
    const hh = String(Math.floor(safeSec / 3600)).padStart(2, '0');
    const mm = String(Math.floor((safeSec % 3600) / 60)).padStart(2, '0');
    const ss = String(safeSec % 60).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }

  function formatCompactTimerBadge(totalSec) {
    const safeSec = Math.max(0, Math.floor(Number(totalSec) || 0));
    const hrs = Math.floor(safeSec / 3600);
    const mins = Math.floor((safeSec % 3600) / 60);
    const secs = safeSec % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}h`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function formatHumanDurationLabel(totalSec) {
    const safeSec = Math.max(0, Math.floor(Number(totalSec) || 0));
    const hrs = Math.floor(safeSec / 3600);
    const mins = Math.floor((safeSec % 3600) / 60);
    if (hrs > 0 && mins > 0) {
      return dq36Txt(`${hrs} ชั่วโมง ${mins} นาที`, `${hrs} hr ${mins} min`);
    }
    if (hrs > 0) {
      return dq36Txt(`${hrs} ชั่วโมง`, `${hrs} hour(s)`);
    }
    return dq36Txt(`${Math.max(1, mins)} นาที`, `${Math.max(1, mins)} minute(s)`);
  }

  function getRemainingQuestSeconds(q) {
    if (!q || q.status !== 'in_progress') return 0;
    const reqSec = computeRequiredDurationSec(q);
    const startedAt = Number(q.startedAt) || 0;
    if (!startedAt) return reqSec;
    const elapsedSec = Math.floor((Date.now() - startedAt) / 1000);
    return Math.max(0, reqSec - Math.max(0, elapsedSec));
  }

  function clearDq36CountdownInterval() {
    if (_dq36CountdownTimer) {
      clearInterval(_dq36CountdownTimer);
      _dq36CountdownTimer = null;
    }
  }

  /* --- อัปเดตป้ายเวลาถอยหลังเล็กๆ บนปุ่ม #topRightQuestBtn --- */
  function updateTopRightQuestCountdownBadge() {
    const btn = document.getElementById('topRightQuestBtn');
    if (!btn) return;
    let pill = document.getElementById('dq36TopTimerPill');

    if (typeof currentUser === 'undefined' || !currentUser || !currentUser.dailyQuest) {
      if (pill) pill.remove();
      return;
    }

    const q = currentUser.dailyQuest;
    const isToday = q.date === dq36Today();
    if (!isToday || q.completed || q.status !== 'in_progress') {
      if (pill) pill.remove();
      return;
    }

    const remain = getRemainingQuestSeconds(q);
    if (!pill) {
      pill = document.createElement('span');
      pill.id = 'dq36TopTimerPill';
      pill.className = 'dq36-top-timer-pill';
      btn.appendChild(pill);
    }

    if (remain > 0) {
      pill.textContent = `⏳${formatCompactTimerBadge(remain)}`;
      pill.style.background = '#0284c7';
      pill.style.borderColor = '#bae6fd';
    } else {
      pill.textContent = dq36Txt('พร้อมส่ง!', 'READY');
      pill.style.background = '#059669';
      pill.style.borderColor = '#6ee7b7';
    }
  }

  function ensureGlobalTopBadgeTicker() {
    if (_dq36TopBadgeTimer) return;
    _dq36TopBadgeTimer = setInterval(() => {
      updateTopRightQuestCountdownBadge();
    }, 1000);
  }

  /* --- 1. ปุ่มเริ่มทำภารกิจ (Start Quest) --- */
  window.startTodayDailyQuestTimer = function() {
    if (typeof currentUser === 'undefined' || !currentUser || !currentUser.dailyQuest) return;
    const q = currentUser.dailyQuest;
    if (q.completed || q.status === 'completed' || q.status === 'declined' || q.status === 'failed') return;

    const reqSec = computeRequiredDurationSec(q);
    q.status = 'in_progress';
    q.startedAt = Date.now();
    q.requiredDurationSec = reqSec;

    if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
    if (typeof window.updateTopRightQuestBadge === 'function') window.updateTopRightQuestBadge();
    updateTopRightQuestCountdownBadge();

    if (typeof window.showIosInAppBanner === 'function') {
      window.showIosInAppBanner(
        dq36Txt('▶️ เริ่มจับเวลาทำภารกิจแล้ว!', '▶️ Quest Timer Started!'),
        dq36Txt(
          `ลุยเลย! ระบบกำลังนับถอยหลัง ${formatHumanDurationLabel(reqSec)} จนกว่าจะครบเวลาส่งหลักฐาน`,
          `Timer running for ${formatHumanDurationLabel(reqSec)} until proof submission unlocks.`
        )
      );
    }

    if (typeof window.renderDailyQuestModalBody === 'function') {
      window.renderDailyQuestModalBody();
    }
  };

  /* --- Extend acceptTodayDailyQuest: รับคำท้าแล้วเข้าสู่สถานะ accepted (ยังไม่เริ่มจับเวลา) --- */
  const _prevAcceptTodayDailyQuest36 = window.acceptTodayDailyQuest;
  window.acceptTodayDailyQuest = function() {
    if (typeof currentUser === 'undefined' || !currentUser || !currentUser.dailyQuest) return;
    const q = currentUser.dailyQuest;

    if (typeof _prevAcceptTodayDailyQuest36 === 'function') {
      _prevAcceptTodayDailyQuest36.apply(this, arguments);
    } else {
      q.status = 'accepted';
      q.acceptedAt = new Date().toISOString();
    }

    if (q.status === 'accepted') {
      q.requiredDurationSec = computeRequiredDurationSec(q);
      q.startedAt = null;
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderDailyQuestModalBody === 'function') window.renderDailyQuestModalBody();
    }
  };

  /* --- Extend closeDailyQuestModal เพื่อเคลียร์ Interval กัน Memory Leak --- */
  const _prevCloseDailyQuestModal36 = window.closeDailyQuestModal;
  window.closeDailyQuestModal = function() {
    clearDq36CountdownInterval();
    if (typeof _prevCloseDailyQuestModal36 === 'function') {
      return _prevCloseDailyQuestModal36.apply(this, arguments);
    }
    const modal = document.getElementById('addonQuestModal');
    if (modal) modal.style.display = 'none';
  };

  /* --- Extend renderDailyQuestModalBody แยก 4 ขั้นตอนชัดเจน --- */
  const _prevRenderDailyQuestModalBody36 = window.renderDailyQuestModalBody;
  window.renderDailyQuestModalBody = function() {
    clearDq36CountdownInterval();
    injectDq36Styles();

    if (typeof _prevRenderDailyQuestModalBody36 === 'function') {
      _prevRenderDailyQuestModalBody36.apply(this, arguments);
    }

    const modal = document.getElementById('addonQuestModal');
    if (!modal || typeof currentUser === 'undefined' || !currentUser || !currentUser.dailyQuest) return;

    const q = currentUser.dailyQuest;
    if (q.completed || q.status === 'completed' || q.status === 'pending' || q.status === 'declined' || q.status === 'failed') {
      updateTopRightQuestCountdownBadge();
      return;
    }

    const card = modal.querySelector('.dq-modal-card');
    if (!card) return;

    const reqSec = computeRequiredDurationSec(q);
    q.requiredDurationSec = reqSec;

    // ลบส่วน UI เก่าของ status 'accepted' ที่มาจากส่วนที่ 22 (ช่องพิมพ์สรุป / ปุ่มส่งรูป / กล่องเตือนเดิม)
    const oldInput = document.getElementById('dqProofSummaryInput');
    if (oldInput && oldInput.parentElement) oldInput.parentElement.remove();
    const oldSubmitBtn = document.getElementById('dqSubmitProofBtn');
    if (oldSubmitBtn) oldSubmitBtn.remove();

    Array.from(card.children).forEach((child) => {
      const txt = child.textContent || '';
      if (txt.includes('กำลังทำภารกิจ (เส้นตาย') || txt.includes('QUEST IN PROGRESS (Deadline')) {
        child.remove();
      }
    });
    card.querySelectorAll('.dq36-stage-container').forEach((el) => el.remove());

    const stageWrap = document.createElement('div');
    stageWrap.className = 'dq36-stage-container';

    // ขั้นตอนที่ 2: accepted (กดรับคำท้าแล้ว แต่ยังไม่กดปุ่มเริ่มทำภารกิจ)
    if (q.status === 'accepted') {
      stageWrap.innerHTML = `
        <div style="background:rgba(245,158,11,0.14);border:1.5px solid #f59e0b;border-radius:12px;padding:12px;margin-bottom:12px;color:#fde68a;font-size:12.5px;line-height:1.5;">
          <div style="font-weight:900;font-size:13.5px;color:#fbbf24;margin-bottom:4px;">
            ${dq36Txt('📌 รับคำท้าแล้ว — กดปุ่มเริ่มทำเพื่อเริ่มจับเวลาภารกิจ', '📌 Challenge Accepted — Press Start to Begin Quest Timer')}
          </div>
          <div>
            ${dq36Txt(
              `ระยะเวลาที่ต้องทำภารกิจนี้: <strong>${formatHumanDurationLabel(reqSec)}</strong> (${formatDurationHms(reqSec)})`,
              `Required Quest Duration: <strong>${formatHumanDurationLabel(reqSec)}</strong> (${formatDurationHms(reqSec)})`
            )}
          </div>
          <div style="font-size:11px;color:#cbd5e1;margin-top:4px;">
            ${dq36Txt(
              '* ช่องสรุปผลและกล้องถ่ายรูปส่งหลักฐานจะปลดล็อกอัตโนมัติเมื่อจับเวลาครบกำหนดเท่านั้น',
              '* Summary input and live camera submission unlock only after the countdown completes.'
            )}
          </div>
        </div>
        <button id="dq36StartQuestBtn" type="button" onclick="startTodayDailyQuestTimer()" class="btn btn-primary" style="width:100%;padding:13px;font-size:14px;font-weight:900;background:linear-gradient(135deg,#0284c7,#10b981);border:none;color:#ffffff;border-radius:12px;box-shadow:0 6px 20px rgba(16,185,129,0.35);">
          ${dq36Txt('▶️ เริ่มทำภารกิจ (Start Quest)', '▶️ Start Quest')}
        </button>
      `;
      card.appendChild(stageWrap);
      updateTopRightQuestCountdownBadge();
      return;
    }

    // ขั้นตอนที่ 3 & 4: in_progress (กำลังนับเวลาถอยหลัง หรือ ครบเวลา 00:00:00 แล้ว)
    if (q.status === 'in_progress') {
      const renderInProgressContent = () => {
        if (!document.body.contains(stageWrap) || modal.style.display === 'none') {
          clearDq36CountdownInterval();
          return;
        }
        const remainSec = getRemainingQuestSeconds(q);

        if (remainSec > 0) {
          stageWrap.innerHTML = `
            <div class="dq36-timer-box">
              <div style="font-size:12px;font-weight:800;color:#7dd3fc;">
                ${dq36Txt('⏳ เหลือเวลาทำภารกิจอีก', '⏳ Remaining Quest Time')}
              </div>
              <div id="dq36CountdownDigits" class="dq36-countdown-digits">${formatDurationHms(remainSec)}</div>
              <div style="font-size:11px;color:#94a3b8;">
                ${dq36Txt(
                  'ระบบกำลังจับเวลาแบบ Real-time (ปิดหน้าต่างหรือสลับแอปได้ เวลาเดินต่อเนื่อง)',
                  'Real-time timestamp timer active (safe to close modal or switch apps).'
                )}
              </div>
            </div>
            <button type="button" disabled style="width:100%;padding:12px;font-size:13px;font-weight:800;background:#1e293b;border:1px solid #334155;color:#64748b;border-radius:10px;cursor:not-allowed;">
              ${dq36Txt(`🔒 ล็อกการส่งหลักฐาน (รอครบ ${formatDurationHms(remainSec)})`, `🔒 Submission Locked (${formatDurationHms(remainSec)} left)`)}
            </button>
          `;
        } else {
          // ขั้นตอนที่ 4: ครบเวลา 00:00:00 แล้ว -> ปลดล็อกช่องกรอกสรุป + ปุ่มถ่ายรูปสด
          clearDq36CountdownInterval();
          stageWrap.innerHTML = `
            <div style="background:rgba(16,185,129,0.16);border:1.5px solid #10b981;border-radius:12px;padding:10px 12px;font-size:12px;color:#6ee7b7;margin-bottom:12px;line-height:1.45;">
              <strong>${dq36Txt('✅ ครบเวลาทำภารกิจแล้ว (00:00:00)!', '✅ Quest Timer Completed (00:00:00)!')}</strong><br/>
              ${dq36Txt(
                'กรุณาพิมพ์สรุปสิ่งที่ทำอย่างน้อย 15 ตัวอักษร แล้วถ่ายรูปสดหลักฐานจริง (AI จะตรวจสอบความถูกต้องของภาพ)',
                'Write a summary (min 15 chars) and snap a live photo proof (AI Vision audit active).'
              )}
            </div>
            <div style="margin-bottom:12px;">
              <label for="dqProofSummaryInput" style="display:block;font-size:12px;color:#94a3b8;margin-bottom:5px;">
                ${dq36Txt('สรุปสิ่งที่ทำสำเร็จ (อย่างน้อย 15 ตัวอักษร) *', 'Summary of what you completed (min 15 chars) *')}
              </label>
              <textarea id="dqProofSummaryInput" rows="3" placeholder="${dq36Txt('เช่น อ่านหนังสือบทที่ 5 จบครบตามเวลาและสรุปโน้ตเรียบร้อยแล้ว...', 'e.g. Completed Chapter 5 review and wrote full study notes...')}" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:10px;border-radius:10px;font-size:16px;resize:none;"></textarea>
            </div>
            <button id="dqSubmitProofBtn" type="button" onclick="completeTodayDailyQuest()" class="btn btn-ok" style="width:100%;padding:12px;font-size:14px;font-weight:800;background:#10b981;color:#020617;border:none;border-radius:10px;">
              ${dq36Txt('📸 ส่งหลักฐานสำเร็จเควส (ถ่ายรูปสด)', '📸 Submit Proof & Complete Quest')}
            </button>
          `;
        }
      };

      card.appendChild(stageWrap);
      renderInProgressContent();

      if (getRemainingQuestSeconds(q) > 0) {
        _dq36CountdownTimer = setInterval(() => {
          if (!document.body.contains(stageWrap) || modal.style.display === 'none') {
            clearDq36CountdownInterval();
            return;
          }
          const rem = getRemainingQuestSeconds(q);
          const digitsEl = document.getElementById('dq36CountdownDigits');
          if (rem > 0 && digitsEl) {
            digitsEl.textContent = formatDurationHms(rem);
            const lockBtn = stageWrap.querySelector('button[disabled]');
            if (lockBtn) {
              lockBtn.textContent = dq36Txt(
                `🔒 ล็อกการส่งหลักฐาน (รอครบ ${formatDurationHms(rem)})`,
                `🔒 Submission Locked (${formatDurationHms(rem)} left)`
              );
            }
          } else {
            renderInProgressContent();
          }
        }, 1000);
      }
    }

    updateTopRightQuestCountdownBadge();
  };

  /* --- 2. ด่านที่ 2: ระบบตรวจภาพด้วย AI Vision (Gemini / OpenRouter API Key) --- */
  async function verifyQuestPhotoWithAiVision(photoDataUrl, questTitleTh, questTitleEn, summaryText) {
    const apiKey = String(currentUser?.settings?.apiKey || '').trim();
    if (!apiKey || !photoDataUrl || !photoDataUrl.startsWith('data:image')) {
      return { verified: true, skipped: true };
    }

    const base64Match = photoDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!base64Match) return { verified: true, skipped: true };

    const mimeType = base64Match[1];
    const base64Data = base64Match[2];

    const auditPrompt = [
      'You are a strict anti-cheat photo auditor for a student discipline app.',
      `Quest Name (TH): "${questTitleTh}"`,
      `Quest Name (EN): "${questTitleEn}"`,
      `Student Summary: "${summaryText}"`,
      'Inspect the attached photo carefully:',
      '1. Does this photo show genuine, relevant evidence matching the quest (e.g., study notes, books, solved problems, tidy desk, water bottle, workout gear/environment)?',
      '2. Reject immediately if the photo is just a plain face selfie without work/study context, pitch black/dark/blurry wall/ceiling, or completely unrelated to the quest.',
      'Reply ONLY with strict JSON in this exact format (no markdown): {"valid": true/false, "reasonTh": "เหตุผลสั้นๆ ภาษาไทย", "reasonEn": "Short reason in English"}'
    ].join('\n');

    try {
      let rawText = '';

      if (apiKey.startsWith('sk-or-')) {
        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
          },
          body: JSON.stringify({
            model: 'google/gemini-2.0-flash-001',
            messages: [
              {
                role: 'user',
                content: [
                  { type: 'text', text: auditPrompt },
                  { type: 'image_url', image_url: { url: photoDataUrl } }
                ]
              }
            ]
          })
        });
        const data = await res.json();
        rawText = data?.choices?.[0]?.message?.content || '';
      } else if (!apiKey.startsWith('gsk_')) {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [
                    { text: auditPrompt },
                    { inlineData: { mimeType, data: base64Data } }
                  ]
                }
              ]
            })
          }
        );
        const data = await res.json();
        rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      } else {
        // Groq text-only key: ข้ามการตรวจภาพเพื่อไม่ให้ค้าง
        return { verified: true, skipped: true };
      }

      if (!rawText) return { verified: true, skipped: true };

      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) return { verified: true, skipped: true };

      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed && parsed.valid === false) {
        return {
          verified: false,
          reasonTh: parsed.reasonTh || 'ภาพถ่ายไม่สอดคล้องกับภารกิจที่กำหนด (เช่น ภาพมืด เซลฟี่เปล่า หรือไม่เห็นหลักฐานจริง)',
          reasonEn: parsed.reasonEn || 'Photo does not match the quest requirements (e.g., selfie, dark/blurry, or unrelated object).'
        };
      }
      return { verified: true, skipped: false };
    } catch (e) {
      // หากเครือข่าย AI ขัดข้อง ให้ผ่านไปให้ระบบเพื่อนใน IG Grid ตรวจสอบต่อได้
      return { verified: true, skipped: true };
    }
  }

  /* --- 2. Override completeTodayDailyQuest เพิ่มด่านตรวจเวลาซ้ำ + AI Vision Audit + ฝัง metadata รางวัล --- */
  window.completeTodayDailyQuest = async function() {
    if (_dq36IsCompleting) return;
    if (typeof currentUser === 'undefined' || !currentUser || !currentUser.dailyQuest) return;

    const q = currentUser.dailyQuest;
    if (q.completed || q.status === 'completed') return;

    // ด่านที่ 1: ตรวจสถานะและเวลาซ้ำระดับ Logic (กันแฮกเรียกฟังก์ชันข้ามขั้นตอน)
    const reqSec = computeRequiredDurationSec(q);
    if (q.status !== 'in_progress' || !q.startedAt) {
      alert(dq36Txt(
        '⛔ ยังไม่ได้กดเริ่มทำภารกิจ! กรุณากดปุ่ม "▶️ เริ่มทำภารกิจ (Start Quest)" และรอให้ครบเวลาก่อนส่งหลักฐาน',
        '⛔ Quest timer not started! Press "Start Quest" and complete the countdown before submitting.'
      ));
      return;
    }

    const remainSec = getRemainingQuestSeconds(q);
    if (remainSec > 0) {
      alert(dq36Txt(
        `⏳ ยังทำภารกิจไม่ครบเวลาที่กำหนด! เหลือเวลาอีก ${formatDurationHms(remainSec)}`,
        `⏳ Required duration not reached yet! ${formatDurationHms(remainSec)} remaining.`
      ));
      return;
    }

    const summaryEl = document.getElementById('dqProofSummaryInput');
    const summaryText = (summaryEl?.value || '').trim();
    if (summaryText.length < 15) {
      alert(dq36Txt(
        'กรุณาพิมพ์สรุปสิ่งที่ทำอย่างน้อย 15 ตัวอักษรเพื่อยืนยันหลักฐานครับ!',
        'Please write a completion summary of at least 15 characters!'
      ));
      summaryEl?.focus();
      return;
    }

    if (/^(.)\1{6,}$/.test(summaryText.replace(/\s/g, ''))) {
      alert(dq36Txt(
        'ระบบตรวจพบการพิมพ์ข้อความซ้ำมั่วๆ กรุณาพิมพ์สรุปผลลัพธ์จริงครับ!',
        'Spam/repeated characters detected. Please write a genuine summary!'
      ));
      return;
    }

    const btn = document.getElementById('dqSubmitProofBtn');
    const origBtnText = btn ? btn.textContent : '';
    _dq36IsCompleting = true;
    if (btn) btn.disabled = true;

    try {
      const stampLabel = isDq36En() ? `Quest: ${q.enTitle}` : `เควส: ${q.thTitle}`;
      let photoUrl = '';
      if (typeof window.captureLivePhotoWithStamp === 'function') {
        photoUrl = await window.captureLivePhotoWithStamp(stampLabel);
      } else {
        throw new Error(dq36Txt('ไม่พบระบบถ่ายรูปสด', 'Live camera module unavailable'));
      }

      // ด่านที่ 2: ตรวจภาพด้วย AI Vision (หากผู้ใช้ใส่ Gemini หรือ OpenRouter API Key ในตั้งค่า)
      if (btn) {
        btn.textContent = dq36Txt('🤖 AI กำลังตรวจสอบหลักฐานภาพถ่าย...', '🤖 AI Auditing Photo Proof...');
      }

      const aiCheck = await verifyQuestPhotoWithAiVision(
        photoUrl,
        q.thTitle || '',
        q.enTitle || '',
        summaryText
      );

      if (!aiCheck.verified) {
        alert(dq36Txt(
          `❌ AI ตรวจพบว่ารูปถ่ายไม่ผ่านเกณฑ์หลักฐาน!\nเหตุผล: ${aiCheck.reasonTh}\n\nกรุณาถ่ายรูปหลักฐานจริงที่สอดคล้องกับภารกิจใหม่อีกครั้ง`,
          `❌ AI Photo Audit Rejected!\nReason: ${aiCheck.reasonEn}\n\nPlease capture a genuine photo matching the quest.`
        ));
        return;
      }

      const tierKey = String(q.tier || 'easy').toLowerCase();
      const isCatastrophe = tierKey === 'catastrophe';
      const defaultPtsMap = { easy: 15, normal: 30, hard: 60, catastrophe: 150 };
      const defaultHpMap = { easy: 10, normal: 15, hard: 25, catastrophe: 100 };

      const rewardPts = Number(q.rewardPts) || defaultPtsMap[tierKey] || 15;
      const rewardHp = Number(q.rewardHp) || defaultHpMap[tierKey] || 10;
      const rewardSkip = isCatastrophe ? 1 : (Number(q.rewardSkip) || 0);

      q.completed = true;
      q.status = 'completed';
      q.completedAt = new Date().toISOString();
      q.proofNote = summaryText;

      // มอบรางวัลตามระดับความยาก
      currentUser.points = (Number(currentUser.points) || 0) + rewardPts;
      if (isCatastrophe) {
        currentUser.hp = 100;
        if (!currentUser.inv) currentUser.inv = { skip: 0, freeze: 0 };
        currentUser.inv.skip = (Number(currentUser.inv.skip) || 0) + rewardSkip;
      } else if (typeof window.changeHp === 'function') {
        window.changeHp(rewardHp);
      } else {
        currentUser.hp = Math.min(100, (Number(currentUser.hp) || 0) + rewardHp);
      }

      const clearedShame = !!currentUser.shameBanner;
      if (clearedShame) {
        currentUser.shameBanner = '';
      }

      // ฝังข้อมูลรางวัลลง proofLogs เพื่อใช้ตรวจสอบและริบรางวัลคืนย้อนหลัง
      if (!Array.isArray(currentUser.proofLogs)) currentUser.proofLogs = [];
      currentUser.proofLogs.unshift({
        id: 'pf_dq_' + Date.now(),
        type: dq36Txt('เควสประจำวัน', 'Daily Quest'),
        isDailyQuestProof: true,
        questId: q.id,
        questDate: q.date,
        questTier: tierKey,
        rewardPts,
        rewardHp,
        rewardSkip,
        title: isDq36En() ? q.enTitle : q.thTitle,
        note: summaryText,
        photo: photoUrl,
        gpsStatus: aiCheck.skipped
          ? dq36Txt('ยืนยันภาพถ่ายสด (Daily Quest)', 'Live Photo Verified (Daily Quest)')
          : dq36Txt('ผ่านการตรวจภาพ AI Vision (Daily Quest)', 'AI Vision Verified (Daily Quest)'),
        pts: rewardPts,
        reports: [],
        penalized: false,
        timeStr: new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
      });
      if (currentUser.proofLogs.length > 9) {
        currentUser.proofLogs = currentUser.proofLogs.slice(0, 9);
      }

      if (typeof window.fireConfetti === 'function') window.fireConfetti();
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();

      if (typeof window.updateTopRightQuestBadge === 'function') window.updateTopRightQuestBadge();
      updateTopRightQuestCountdownBadge();
      if (typeof window.renderDailyQuestModalBody === 'function') window.renderDailyQuestModalBody();

      const bonusMsg = isCatastrophe
        ? dq36Txt(' + ฟื้นฟู HP 100% + บัตร Skip Pass 1 ใบ!', ' + Full 100% HP + 1 Skip Pass!')
        : dq36Txt(` +${rewardHp}% HP!`, ` +${rewardHp}% HP!`);
      const shameClearedMsg = clearedShame
        ? dq36Txt('\n🔓 ปลดล็อกป้ายประจานออกจากโปรไฟล์เรียบร้อยแล้ว!', '\n🔓 Public Shame Banner removed from your profile!')
        : '';

      alert(dq36Txt(
        `🎉 สำเร็จเควสประจำวัน! รับ +${rewardPts} แต้ม${bonusMsg}${shameClearedMsg}`,
        `🎉 Daily Quest Completed! Earned +${rewardPts} pts${bonusMsg}${shameClearedMsg}`
      ));
    } catch (err) {
      alert(dq36Txt(
        `ยกเลิกการส่งหลักฐาน: ${err} (ต้องถ่ายรูปสดยืนยันเท่านั้นจึงจะสำเร็จเควส)`,
        `Submission cancelled: ${err} (Live photo proof is required to complete the quest)`
      ));
    } finally {
      _dq36IsCompleting = false;
      if (btn) {
        btn.disabled = false;
        if (origBtnText) btn.textContent = origBtnText;
      }
    }
  };

  /* --- 3. ระบบเพื่อนแจ้งโกงเควสในหน้า IG Grid (#singleProofViewer) ด้วย PATCH เฉพาะ proofLogs --- */
  function isDailyQuestLogEntry(lg) {
    if (!lg) return false;
    if (lg.isDailyQuestProof === true) return true;
    const idStr = String(lg.id || '');
    const typeStr = String(lg.type || '');
    return (
      idStr.startsWith('pf_dq_') ||
      typeStr.includes('เควสประจำวัน') ||
      typeStr.toLowerCase().includes('daily quest')
    );
  }

  window.reportFriendQuestFraud = async function(friendId, logIdx) {
    const reason = prompt(dq36Txt(
      '🚨 ระบุเหตุผลที่แจ้งโกงเควส (เช่น ส่งรูปเซลฟี่เปล่า / รูปไม่ตรงกับภารกิจ / เอารูปมั่วมาลง):',
      '🚨 Enter reason for reporting quest fraud (e.g., plain selfie / unrelated photo / fake proof):'
    ));
    if (!reason || !reason.trim()) return;

    const btn = document.getElementById('dq36ReportQuestFraudBtn');
    const origText = btn ? btn.textContent : '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = dq36Txt('กำลังส่งแจ้งโกง & สั่งริบรางวัลคืน...', 'Submitting Fraud Report & Clawback...');
    }

    try {
      const targetKey = dq36SafeKey(friendId);
      const res = await fetch(`${DQ36_DB_URL}/users/${targetKey}/proofLogs.json`);
      const cloudLogs = await res.json();

      if (!Array.isArray(cloudLogs) || !cloudLogs[logIdx]) {
        alert(dq36Txt('ไม่พบข้อมูลโพสต์หลักฐานเควสนี้บนเซิร์ฟเวอร์', 'Quest proof log not found on server.'));
        return;
      }

      const targetLog = cloudLogs[logIdx];
      if (targetLog.factCheckStatus === 'quest_fraud_confirmed' || targetLog.pendingQuestClawback) {
        alert(dq36Txt('โพสต์เควสนี้ถูกแจ้งโกงและตั้งคิวริบรางวัลคืนไปแล้วครับ', 'This quest proof has already been flagged for clawback.'));
        return;
      }

      const reporterId = (typeof currentUser !== 'undefined' && currentUser?.id) ? currentUser.id : 'friend';
      if (!Array.isArray(targetLog.reports)) targetLog.reports = [];
      targetLog.reports.push(`${reporterId} [QUEST FRAUD]: ${reason.trim()}`);

      const tierKey = String(targetLog.questTier || 'easy').toLowerCase();
      const clawbackPts = Math.abs(Number(targetLog.rewardPts ?? targetLog.pts)) || 15;
      const clawbackHp = Math.abs(Number(targetLog.rewardHp)) || 10;
      const clawbackSkip = tierKey === 'catastrophe' ? Math.max(1, Number(targetLog.rewardSkip) || 1) : (Number(targetLog.rewardSkip) || 0);
      const clawbackExp = TIER_EXP_VALUES[tierKey] || 50;

      targetLog.factCheckStatus = 'quest_fraud_confirmed';
      targetLog.penalized = true;
      targetLog.pendingQuestClawback = {
        applied: false,
        reportedBy: reporterId,
        reason: reason.trim(),
        questId: targetLog.questId || '',
        questDate: targetLog.questDate || '',
        questTier: tierKey,
        rewardPts: clawbackPts,
        penaltyExtraPts: 30,
        rewardHp: clawbackHp,
        rewardSkip: clawbackSkip,
        rewardExp: clawbackExp,
        createdAt: new Date().toISOString()
      };

      // ยิง PATCH เฉพาะฟิลด์ proofLogs ไปที่ ${FIREBASE_DB_URL}/users/${targetKey}.json (ห้าม PUT ทับก้อนผู้ใช้ทั้งก้อน)
      await fetch(`${DQ36_DB_URL}/users/${targetKey}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proofLogs: cloudLogs })
      });

      if (window.activeIgUserData && Array.isArray(window.activeIgUserData.proofLogs)) {
        window.activeIgUserData.proofLogs = cloudLogs;
      }

      alert(dq36Txt(
        `🚨 แจ้งโกงเควสสำเร็จ!\nระบบตั้งคิวริบรางวัลคืนทั้งหมด (-${clawbackPts} แต้ม + ค่าปรับ -30 แต้ม, ริบ HP/Skip/EXP, ล็อกสิทธิ์ PvP และแขวนป้ายประจาน) ทันทีที่เจ้าของบัญชีซิงก์ข้อมูล!`,
        `🚨 Quest Fraud Reported!\nFull reward clawback (-${clawbackPts} pts + -30 penalty, HP/Skip/EXP revoked, PvP locked, and Shame Banner pinned) queued for owner sync!`
      ));

      const viewer = document.getElementById('singleProofViewer');
      if (viewer) viewer.style.display = 'none';
      if (typeof window.renderIgCatalogBody === 'function') window.renderIgCatalogBody();
    } catch (err) {
      alert(dq36Txt(
        'เกิดข้อผิดพลาดในการเชื่อมต่อ Cloud กรุณาลองใหม่อีกครั้ง',
        'Cloud connection error. Please try again.'
      ));
    } finally {
      if (btn) {
        btn.disabled = false;
        if (origText) btn.textContent = origText;
      }
    }
  };

  /* --- Extend openSingleProofDetail เพิ่มปุ่มแจ้งโกงเควสสำหรับเพื่อน --- */
  const _prevOpenSingleProofDetail36 = window.openSingleProofDetail;
  window.openSingleProofDetail = function(idx) {
    if (typeof _prevOpenSingleProofDetail36 === 'function') {
      _prevOpenSingleProofDetail36.apply(this, arguments);
    }

    const detailModal = document.getElementById('singleProofViewer');
    const u = window.activeIgUserData;
    const lg = u?.proofLogs?.[idx];
    if (!detailModal || !u || !lg) return;
    if (!isDailyQuestLogEntry(lg)) return;

    const isMe = typeof currentUser !== 'undefined' && currentUser && u.id === currentUser.id;
    const cardBox = detailModal.firstElementChild;
    const bodySection = cardBox?.children?.[2];
    if (!bodySection) return;

    bodySection.querySelectorAll('.dq36-quest-fraud-box').forEach((el) => el.remove());

    const isFraudConfirmed = lg.factCheckStatus === 'quest_fraud_confirmed' || !!lg.pendingQuestClawback;
    const box = document.createElement('div');
    box.className = 'dq36-quest-fraud-box';
    box.style.cssText = 'margin-top:8px;';

    if (isFraudConfirmed) {
      const reasonTxt = lg.pendingQuestClawback?.reason ? ` (${dq36Esc(lg.pendingQuestClawback.reason)})` : '';
      box.innerHTML = `
        <div style="background:rgba(225,29,72,0.22);border:1.5px solid #f43f5e;color:#fecdd3;font-size:11.5px;font-weight:800;padding:9px 10px;border-radius:10px;line-height:1.4;">
          ${dq36Txt(
            `🚨 ถูกจับได้ว่าโกงเควสประจำวัน! ริบรางวัลคืนทั้งหมด + ค่าปรับ -30 แต้มแล้ว${reasonTxt}`,
            `🚨 Quest Fraud Confirmed! All rewards + -30 pts penalty clawed back${reasonTxt}`
          )}
        </div>
      `;
      const genericRepBtn = document.getElementById('reportCheatPhotoBtn');
      if (genericRepBtn) genericRepBtn.style.display = 'none';
      bodySection.appendChild(box);
      return;
    }

    if (!isMe) {
      // ซ่อนปุ่มรายงานทั่วไป (-15 แต้ม) เพื่อให้เพื่อนใช้ปุ่มแจ้งโกงเควสริบรางวัลคืนทั้งหมด
      const genericRepBtn = document.getElementById('reportCheatPhotoBtn');
      if (genericRepBtn) genericRepBtn.style.display = 'none';

      box.innerHTML = `
        <button
          id="dq36ReportQuestFraudBtn"
          type="button"
          onclick="reportFriendQuestFraud('${dq36Esc(u.id)}', ${idx})"
          style="width:100%;background:linear-gradient(135deg,#dc2626,#9f1239);color:#ffffff;border:1px solid #fda4af;font-weight:900;font-size:12px;padding:11px 10px;border-radius:10px;cursor:pointer;box-shadow:0 4px 14px rgba(225,29,72,0.45);line-height:1.35;"
        >
          ${dq36Txt(
            '🚨 แจ้งโกงเควส: รูปไม่ตรงกับภารกิจ (ริบรางวัลคืน + ประจาน)',
            '🚨 Report Quest Fraud: Photo Mismatch (Clawback + Shame)'
          )}
        </button>
      `;
      bodySection.appendChild(box);
    }
  };

  /* --- Extend renderIgCatalogBody แสดงป้ายแจ้งเตือนโกงเควสบน Thumbnail --- */
  const _prevRenderIgCatalogBody36 = window.renderIgCatalogBody;
  window.renderIgCatalogBody = function() {
    if (typeof _prevRenderIgCatalogBody36 === 'function') {
      _prevRenderIgCatalogBody36.apply(this, arguments);
    }

    const modal = document.getElementById('igCatalogModal');
    const u = window.activeIgUserData;
    if (!modal || !u || !Array.isArray(u.proofLogs)) return;

    const tiles = Array.from(modal.querySelectorAll('div[onclick*="openSingleProofDetail"]'));
    tiles.forEach((tile) => {
      const m = (tile.getAttribute('onclick') || '').match(/openSingleProofDetail\((\d+)\)/);
      if (!m) return;
      const lg = u.proofLogs[Number(m[1])];
      if (!lg || !isDailyQuestLogEntry(lg)) return;

      if (lg.factCheckStatus === 'quest_fraud_confirmed' || lg.pendingQuestClawback) {
        const imgEl = tile.querySelector('img');
        if (imgEl) imgEl.style.filter = 'grayscale(85%) brightness(0.5)';
        tile.querySelectorAll('.addon-ig-fc-corner').forEach((el) => el.remove());

        const tag = document.createElement('div');
        tag.className = 'addon-ig-fc-corner';
        tag.style.cssText = 'position:absolute;top:5px;left:5px;background:#e11d48;color:#fff;font-size:9px;font-weight:900;padding:2px 5px;border-radius:4px;z-index:3;';
        tag.textContent = dq36Txt('🚨 โกงเควส!', '🚨 QUEST FRAUD');
        tile.appendChild(tag);
      }
    });
  };

  /* --- 3. ประมวลผลคิว pendingQuestClawback บนเครื่องเจ้าของบัญชีอัตโนมัติ --- */
  function processPendingQuestClawbackOnOwner() {
    if (_dq36IsProcessingClawback) return;
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.proofLogs)) return;

    _dq36IsProcessingClawback = true;
    try {
      let triggeredCount = 0;
      let totalClawbackPts = 0;
      let totalClawbackHp = 0;
      let totalClawbackSkip = 0;
      let totalClawbackExp = 0;
      let hadCatastropheFraud = false;
      let markTodayQuestFailed = false;

      const today = dq36Today();

      currentUser.proofLogs.forEach((lg) => {
        if (!lg || lg.factCheckStatus !== 'quest_fraud_confirmed') return;
        const cb = lg.pendingQuestClawback;
        if (!cb || cb.applied === true) return;

        cb.applied = true;
        cb.appliedAt = new Date().toISOString();
        lg.penalized = true;

        const tierKey = String(cb.questTier || lg.questTier || 'easy').toLowerCase();
        const revPts = Math.abs(Number(cb.rewardPts ?? lg.rewardPts ?? lg.pts)) || 15;
        const extraPen = Math.abs(Number(cb.penaltyExtraPts ?? 30)) || 30;
        const revHp = Math.abs(Number(cb.rewardHp ?? lg.rewardHp)) || 10;
        const revSkip = tierKey === 'catastrophe' ? Math.max(1, Number(cb.rewardSkip ?? lg.rewardSkip) || 1) : (Number(cb.rewardSkip ?? lg.rewardSkip) || 0);
        const revExp = Math.abs(Number(cb.rewardExp)) || TIER_EXP_VALUES[tierKey] || 50;

        totalClawbackPts += (revPts + extraPen);
        totalClawbackHp += revHp;
        totalClawbackSkip += revSkip;
        totalClawbackExp += revExp;
        if (tierKey === 'catastrophe') hadCatastropheFraud = true;

        if (
          currentUser.dailyQuest &&
          ((cb.questId && currentUser.dailyQuest.id === cb.questId) ||
            (cb.questDate && currentUser.dailyQuest.date === cb.questDate) ||
            currentUser.dailyQuest.date === today)
        ) {
          markTodayQuestFailed = true;
        }

        triggeredCount += 1;
      });

      if (triggeredCount > 0) {
        // 1. ริบแต้มคืนทั้งหมด + ค่าปรับโกงเพิ่มอีก -30 แต้ม
        currentUser.points = (Number(currentUser.points) || 0) - totalClawbackPts;

        // 2. ริบ HP คืน & ริบบัตร Skip Pass คืน
        if (hadCatastropheFraud) {
          currentUser.hp = 1;
        } else if (typeof window.changeHp === 'function') {
          window.changeHp(-totalClawbackHp);
        } else {
          currentUser.hp = Math.max(0, Math.min(100, (Number(currentUser.hp ?? 100)) - totalClawbackHp));
        }

        if (totalClawbackSkip > 0) {
          if (!currentUser.inv) currentUser.inv = { skip: 0, freeze: 0 };
          currentUser.inv.skip = Math.max(0, (Number(currentUser.inv.skip) || 0) - totalClawbackSkip);
        }

        // 3. ริบ EXP คืนตามระดับเควส
        if (typeof currentUser.exp === 'number') {
          currentUser.exp = Math.max(0, currentUser.exp - totalClawbackExp);
        } else if (typeof currentUser.rpgExp === 'number') {
          currentUser.rpgExp = Math.max(0, currentUser.rpgExp - totalClawbackExp);
        }
        currentUser.questExpPenalty = (Number(currentUser.questExpPenalty) || 0) + totalClawbackExp;

        // 4. ปรับสถานะเควสวันนี้เป็น failed (completed = false) -> ล็อกสิทธิ์ร้านค้า PvP กลับทันที
        if (markTodayQuestFailed && currentUser.dailyQuest) {
          currentUser.dailyQuest.status = 'failed';
          currentUser.dailyQuest.completed = false;
          currentUser.dailyQuest.failedAt = new Date().toISOString();
        }

        // 5. แขวนป้ายประจานสีแดงเพลิงบนโปรไฟล์ทันที
        currentUser.shameBanner = dq36Txt(
          '🚨 ถูกจับได้ว่าโกงเควสประจำวัน! ส่งรูปไม่ตรงกับภารกิจ โดนริบรางวัลคืนทั้งหมด + ปรับแต้ม!',
          '🚨 CAUGHT CHEATING ON DAILY QUEST! Submitted fake proof — all rewards revoked + penalty applied!'
        );

        const bannerTitle = dq36Txt(
          `🚨 ริบรางวัลเควสคืนทั้งหมด (-${totalClawbackPts} แต้ม / -${totalClawbackExp} EXP)`,
          `🚨 Quest Rewards Clawed Back (-${totalClawbackPts} pts / -${totalClawbackExp} EXP)`
        );
        const bannerBody = dq36Txt(
          'เพื่อนตรวจพบว่าส่งรูปไม่ตรงกับภารกิจ ระบบริบแต้ม HP Skip Pass EXP คืนทั้งหมด ล็อกสิทธิ์ PvP และแขวนป้ายประจานแล้ว!',
          'Friend reported invalid quest proof. Points, HP, Skip Pass & EXP revoked, PvP locked, and Shame Banner pinned!'
        );

        if (typeof window.showIosInAppBanner === 'function') {
          window.showIosInAppBanner(bannerTitle, bannerBody);
        }

        if (typeof window.updateTopRightQuestBadge === 'function') window.updateTopRightQuestBadge();
        updateTopRightQuestCountdownBadge();

        if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
        if (typeof window.renderAll === 'function') window.renderAll();
      }
    } finally {
      _dq36IsProcessingClawback = false;
    }
  }

  /* --- Extend saveCurrentUser & syncCloudSocialState แบบ Non-destructive --- */
  const _prevSaveCurrentUser36 = window.saveCurrentUser;
  window.saveCurrentUser = function() {
    processPendingQuestClawbackOnOwner();
    if (typeof _prevSaveCurrentUser36 === 'function') {
      return _prevSaveCurrentUser36.apply(this, arguments);
    }
  };

  const _prevSyncCloudSocialState36 = window.syncCloudSocialState;
  window.syncCloudSocialState = async function() {
    if (_dq36IsSyncing) return;
    _dq36IsSyncing = true;
    try {
      const res = typeof _prevSyncCloudSocialState36 === 'function'
        ? await _prevSyncCloudSocialState36.apply(this, arguments)
        : undefined;

      if (typeof currentUser !== 'undefined' && currentUser?.id) {
        try {
          const r = await fetch(`${DQ36_DB_URL}/users/${dq36SafeKey(currentUser.id)}/proofLogs.json`);
          const cloudLogs = await r.json();
          if (Array.isArray(cloudLogs)) {
            const localLogs = Array.isArray(currentUser.proofLogs) ? currentUser.proofLogs : [];
            currentUser.proofLogs = cloudLogs.map((cLog) => {
              const localMatch = localLogs.find((l) => l && cLog && l.id === cLog.id);
              if (localMatch?.pendingQuestClawback?.applied && cLog?.pendingQuestClawback) {
                return {
                  ...cLog,
                  factCheckStatus: 'quest_fraud_confirmed',
                  penalized: true,
                  pendingQuestClawback: {
                    ...cLog.pendingQuestClawback,
                    applied: true
                  }
                };
              }
              return cLog;
            });
          }
        } catch (fetchErr) {}
      }

      processPendingQuestClawbackOnOwner();
      updateTopRightQuestCountdownBadge();
      return res;
    } finally {
      _dq36IsSyncing = false;
    }
  };

  /* --- เริ่มต้นระบบส่วนที่ 36 --- */
  function startSection36() {
    injectDq36Styles();
    ensureGlobalTopBadgeTicker();
    if (typeof currentUser !== 'undefined' && currentUser) {
      if (currentUser.dailyQuest && !currentUser.dailyQuest.requiredDurationSec) {
        currentUser.dailyQuest.requiredDurationSec = computeRequiredDurationSec(currentUser.dailyQuest);
      }
      processPendingQuestClawbackOnOwner();
      updateTopRightQuestCountdownBadge();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startSection36);
  } else {
    startSection36();
  }
})();
/* === 37. KEYLESS HYBRID AI VISION AUDIT, CHAT & HIDE API KEY INPUT === */
(function initKeylessHybridAiVisionAndChat37() {
  const DB_URL_37 = typeof FIREBASE_DB_URL !== 'undefined'
    ? FIREBASE_DB_URL
    : 'https://lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app';

  const TFJS_CDN_URL = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.17.0/dist/tf.min.js';
  const COCO_SSD_CDN_URL = 'https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js';

  const ALLOWED_QUEST_OBJECTS = new Set([
    'book',
    'laptop',
    'keyboard',
    'mouse',
    'cell phone',
    'bottle',
    'cup',
    'bowl',
    'chair',
    'dining table',
    'backpack',
    'sports ball'
  ]);

  let _sharedKeyCache = {
    fetchedAt: 0,
    geminiKey: '',
    openrouterKey: ''
  };
  let _sharedKeyInflight = null;
  let _cocoModelPromise = null;
  let _isAuditingQuest37 = false;

  function isEn37() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function t37(th, en) {
    return isEn37() ? en : th;
  }

  /* --- 1. ซ่อนช่องกรอก API Key ออกจากหน้าตั้งค่า (#sec-settings) --- */
  function hideApiKeyInputsInSettings37() {
    const secSettings = document.getElementById('sec-settings');
    if (!secSettings) return;

    const inputs = Array.from(secSettings.querySelectorAll('input, textarea'));
    inputs.forEach((inp) => {
      const idNamePh = `${inp.id || ''} ${inp.name || ''} ${inp.placeholder || ''}`.toLowerCase();
      const parentTxt = (inp.parentElement?.textContent || '').toLowerCase();
      const isApiField =
        idNamePh.includes('apikey') ||
        idNamePh.includes('api_key') ||
        idNamePh.includes('api-key') ||
        idNamePh.includes('gemini') ||
        idNamePh.includes('openrouter') ||
        idNamePh.includes('sk-or-') ||
        idNamePh.includes('aiza') ||
        parentTxt.includes('api key') ||
        parentTxt.includes('gemini api');

      if (!isApiField) return;

      inp.style.display = 'none';
      if (inp.id) {
        secSettings.querySelectorAll(`label[for="${inp.id}"]`).forEach((lbl) => {
          lbl.style.display = 'none';
        });
      }

      const wrapper = inp.closest('.form-group, .field, .row, div');
      if (wrapper && wrapper !== secSettings) {
        const innerInputs = wrapper.querySelectorAll('input, select, textarea');
        if (innerInputs.length === 1) {
          wrapper.style.display = 'none';
        }
      }
    });

    const labels = Array.from(secSettings.querySelectorAll('label, span, p, div, small'));
    labels.forEach((el) => {
      if (el.children.length > 0) return;
      const txt = (el.textContent || '').trim().toLowerCase();
      if (!txt || txt.length > 90) return;
      if (
        txt.includes('api key') ||
        txt.includes('gemini api') ||
        txt.includes('openrouter api') ||
        txt.includes('aistudio.google.com')
      ) {
        el.style.display = 'none';
      }
    });
  }

  function startSettingsObserver37() {
    hideApiKeyInputsInSettings37();
    let timer = null;
    const obs = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(hideApiKeyInputsInSettings37, 40);
    });
    if (document.body) {
      obs.observe(document.body, { childList: true, subtree: true });
    } else {
      document.addEventListener('DOMContentLoaded', () => {
        hideApiKeyInputsInSettings37();
        obs.observe(document.body, { childList: true, subtree: true });
      });
    }
  }

  /* --- 2. ระบบดึงคีย์กลางจาก Firebase พร้อม Memory Cache --- */
  async function fetchCentralAiKeys37(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && _sharedKeyCache.fetchedAt > 0 && now - _sharedKeyCache.fetchedAt < 5 * 60 * 1000) {
      return _sharedKeyCache;
    }
    if (_sharedKeyInflight) return _sharedKeyInflight;

    _sharedKeyInflight = (async () => {
      try {
        const [gemRes, orRes] = await Promise.all([
          fetch(`${DB_URL_37}/systemConfig/geminiApiKey.json`).catch(() => null),
          fetch(`${DB_URL_37}/systemConfig/openrouterApiKey.json`).catch(() => null)
        ]);

        let gemKey = '';
        let orKey = '';

        if (gemRes && gemRes.ok) {
          const val = await gemRes.json();
          if (typeof val === 'string') gemKey = val.trim();
          else if (val && typeof val.key === 'string') gemKey = val.key.trim();
        }
        if (orRes && orRes.ok) {
          const val = await orRes.json();
          if (typeof val === 'string') orKey = val.trim();
          else if (val && typeof val.key === 'string') orKey = val.key.trim();
        }

        _sharedKeyCache = {
          fetchedAt: Date.now(),
          geminiKey: gemKey,
          openrouterKey: orKey
        };
      } catch (e) {
        if (!_sharedKeyCache.fetchedAt) {
          _sharedKeyCache.fetchedAt = Date.now();
        }
      } finally {
        _sharedKeyInflight = null;
      }
      return _sharedKeyCache;
    })();

    return _sharedKeyInflight;
  }

  async function resolveBestAvailableApiKey37() {
    const userKey = (typeof currentUser !== 'undefined' && currentUser?.settings?.apiKey)
      ? String(currentUser.settings.apiKey).trim()
      : '';
    if (userKey) return userKey;

    const central = await fetchCentralAiKeys37(false);
    return central.geminiKey || central.openrouterKey || '';
  }

  function buildOfflineScheduleAdvice37(questionText) {
    const today = typeof window.todayStr === 'function' ? window.todayStr() : '';
    const minsToTimeFn = typeof window.minsToTime === 'function'
      ? window.minsToTime
      : (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

    const slots = typeof window.getFreeSlotsForDate === 'function'
      ? (window.getFreeSlotsForDate(today) || [])
      : [];

    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();

    const usableSlots = slots
      .map(([s, e]) => [Math.max(s, nowMins + 10), e])
      .filter(([s, e]) => e - s >= 30);

    const freeStr = slots.length
      ? slots.map(([s, e]) => `${minsToTimeFn(s)}-${minsToTimeFn(e)}`).join(', ')
      : t37('ไม่มีช่วงว่างเหลือแล้ว', 'No free slots left');

    const items = (typeof currentUser !== 'undefined' && Array.isArray(currentUser?.items))
      ? currentUser.items
      : [];
    const pendingList = items.filter((i) => !i.done && i.type !== 'class');
    const pendingStr = pendingList.length
      ? pendingList.map((i) => `• ${i.name} (${i.date || t37('วันนี้', 'Today')} ${i.start || ''}-${i.end || ''})`).join('\n')
      : t37('• ไม่มีงานค้างในรายการ', '• No pending tasks');

    let recommendedRange = '';
    if (usableSlots.length > 0) {
      const [bestStart, bestEnd] = usableSlots[0];
      const recStart = Math.ceil(bestStart / 5) * 5;
      const recEnd = Math.min(bestEnd, recStart + 60);
      if (recEnd - recStart >= 30) {
        recommendedRange = `${minsToTimeFn(recStart)}-${minsToTimeFn(recEnd)}`;
      }
    }

    const header = t37(
      `📊 สรุปตารางและคำแนะนำอัจฉริยะจากข้อมูลในเครื่องของคุณ:`,
      `📊 Smart Schedule Summary from Your Local Data:`
    );
    const freeLine = t37(`• เวลาว่างวันนี้: ${freeStr}`, `• Free slots today: ${freeStr}`);
    const taskHeader = t37(`• งานค้างที่ต้องเคลียร์ (${pendingList.length} รายการ):`, `• Pending tasks (${pendingList.length}):`);
    const recLine = recommendedRange
      ? t37(
          `💡 ช่วงเวลาแนะนำสำหรับอ่านหนังสือ/เคลียร์งาน: ${recommendedRange}`,
          `💡 Recommended study/focus block: ${recommendedRange}`
        )
      : t37(
          `💡 วันนี้ตารางค่อนข้างแน่น แนะนำทบทวนสั้นๆ 15-20 นาทีก่อนนอนครับ`,
          `💡 Today's schedule is packed—try a quick 15–20 min review before bed.`
        );

    void questionText;
    return {
      text: `${header}\n${freeLine}\n${taskHeader}\n${pendingStr}\n\n${recLine}`,
      recommendedRange
    };
  }

  /* --- ห่อหุ้ม window.sendChat ให้ใช้คีย์กลางอัตโนมัติ + โหมดวิเคราะห์ในเครื่องเมื่อไม่มีคีย์ --- */
  const _origSendChat37 = window.sendChat;
  window.sendChat = async function(e) {
    if (typeof currentUser === 'undefined' || !currentUser) {
      if (typeof _origSendChat37 === 'function') return _origSendChat37.apply(this, arguments);
      return;
    }
    if (!currentUser.settings) currentUser.settings = {};

    const input = document.getElementById('chatInput');
    const previewQ = (input?.value || '').trim();
    if (!previewQ) return;

    const existingUserKey = String(currentUser.settings.apiKey || '').trim();
    const resolvedKey = await resolveBestAvailableApiKey37();

    if (resolvedKey && typeof _origSendChat37 === 'function') {
      const injectedTemp = !existingUserKey;
      if (injectedTemp) {
        currentUser.settings.apiKey = resolvedKey;
      }
      try {
        return await _origSendChat37.apply(this, arguments);
      } finally {
        if (injectedTemp) {
          currentUser.settings.apiKey = '';
        }
      }
    }

    // กรณี Firebase ยังไม่ได้ตั้งคีย์กลาง และผู้ใช้ไม่มีคีย์: วิเคราะห์จากข้อมูลในเครื่องทันทีโดยไม่ไล่ให้ไปใส่ API Key
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    input.value = '';

    const box = document.getElementById('chatMsgs');
    if (!box) return;

    const userBubble = document.createElement('div');
    userBubble.className = 'msg-user';
    userBubble.textContent = previewQ;
    box.appendChild(userBubble);

    const advice = buildOfflineScheduleAdvice37(previewQ);
    const aiBubble = document.createElement('div');
    aiBubble.className = 'msg-ai';
    aiBubble.style.whiteSpace = 'pre-line';
    aiBubble.textContent = advice.text;

    if (advice.recommendedRange) {
      const [st, en] = advice.recommendedRange.split('-');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary btn-sm';
      btn.style.cssText = 'display:block; margin-top:8px;';
      btn.textContent = t37(
        `+ ลงตารางอ่านหนังสือวันนี้ (${st}-${en})`,
        `+ Schedule Study Today (${st}-${en})`
      );
      btn.onclick = () => {
        const minsFn = typeof window.timeToMins === 'function' ? window.timeToMins : () => 0;
        const hrs = Math.max(0.5, Number(((minsFn(en) - minsFn(st)) / 60).toFixed(1)));
        currentUser.items.push({
          id: 'ai_' + Date.now(),
          type: 'reading',
          name: t37('อ่านหนังสือ (AI จัดให้)', 'Reading (AI Scheduled)'),
          date: typeof window.todayStr === 'function' ? window.todayStr() : '',
          start: st,
          end: en,
          hours: hrs,
          done: false
        });
        if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
        if (typeof window.renderAll === 'function') window.renderAll();
        btn.textContent = t37('✓ ลงตารางเรียบร้อย', '✓ Added to Schedule');
        btn.disabled = true;
      };
      aiBubble.appendChild(btn);
    }

    box.appendChild(aiBubble);
    box.scrollTop = box.scrollHeight;
  };

  /* --- 3. ระบบตรวจรูปหลักฐานเควสประจำวันแบบไร้ Key 2 ชั้น (Keyless 2-Layer Photo Audit) --- */
  function loadExternalScript37(src) {
    return new Promise((resolve, reject) => {
      const existing = Array.from(document.scripts).find((s) => s.src === src);
      if (existing) {
        if (existing.dataset.loaded === '1') return resolve();
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error('Script load failed: ' + src)), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.onload = () => {
        script.dataset.loaded = '1';
        resolve();
      };
      script.onerror = () => reject(new Error('Script load failed: ' + src));
      document.head.appendChild(script);
    });
  }

  async function ensureCocoSsdModel37() {
    if (_cocoModelPromise) return _cocoModelPromise;
    _cocoModelPromise = (async () => {
      if (!window.tf) {
        await loadExternalScript37(TFJS_CDN_URL);
      }
      if (!window.cocoSsd) {
        await loadExternalScript37(COCO_SSD_CDN_URL);
      }
      if (!window.cocoSsd || typeof window.cocoSsd.load !== 'function') {
        throw new Error('COCO-SSD unavailable');
      }
      return await window.cocoSsd.load();
    })().catch((err) => {
      _cocoModelPromise = null;
      throw err;
    });
    return _cocoModelPromise;
  }

  function decodeDataUrlToImage37(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Invalid image data'));
      img.src = dataUrl;
    });
  }

  /* ชั้นที่ 1: Canvas Pixel & Brightness Check */
  function runLayer1PixelBrightnessCheck37(img) {
    const canvas = document.createElement('canvas');
    const w = 160;
    const h = 160;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);

    // ตัดแถบ Stamp ด้านล่างสุด 15% ออก เพื่อไม่ให้ตัวหนังสือสีเขียวหลอกค่าความสว่าง/ความแปรปรวน
    const analyzeH = Math.max(1, Math.floor(h * 0.85));
    const { data } = ctx.getImageData(0, 0, w, analyzeH);
    const totalPixels = w * analyzeH;

    let sumLum = 0;
    let sumLumSq = 0;
    let sumR = 0, sumG = 0, sumB = 0;
    let sumRSq = 0, sumGSq = 0, sumBSq = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      sumLum += lum;
      sumLumSq += lum * lum;
      sumR += r; sumG += g; sumB += b;
      sumRSq += r * r; sumGSq += g * g; sumBSq += b * b;
    }

    canvas.width = 0;
    canvas.height = 0;

    const meanLum = sumLum / totalPixels;
    const varLum = Math.max(0, sumLumSq / totalPixels - meanLum * meanLum);
    const stdLum = Math.sqrt(varLum);

    const stdR = Math.sqrt(Math.max(0, sumRSq / totalPixels - (sumR / totalPixels) ** 2));
    const stdG = Math.sqrt(Math.max(0, sumGSq / totalPixels - (sumG / totalPixels) ** 2));
    const stdB = Math.sqrt(Math.max(0, sumBSq / totalPixels - (sumB / totalPixels) ** 2));
    const avgColorStd = (stdR + stdG + stdB) / 3;

    // ภาพมืดสนิท (เช่น เอามือปิดกล้องถ่าย)
    if (meanLum < 22) {
      return {
        passed: false,
        reason: t37(
          'ภาพมืดสนิทเกินไป (เหมือนเอามือปิดกล้องหรือถ่ายในที่มืด) กรุณาถ่ายรูปหลักฐานให้เห็นวัตถุชัดเจนครับ',
          'Image is too dark (camera covered or pitch black). Please take a clear photo of your proof.'
        )
      };
    }

    // ภาพสีพื้นเรียบๆ ไม่มีรายละเอียด (เช่น ถ่ายผนังเรียบ เพดาน หรือกระดาษเปล่า)
    if (stdLum < 10 && avgColorStd < 10) {
      return {
        passed: false,
        reason: t37(
          'ตรวจพบภาพสีพื้นเรียบๆ ไม่มีรายละเอียดของงานหรือวัตถุ กรุณาถ่ายรูปหลักฐานจริงครับ',
          'Flat/blank image detected with no object details. Please capture real task proof.'
        )
      };
    }

    return { passed: true };
  }

  /* ชั้นที่ 2: Browser AI Object Detection ด้วย TensorFlow.js COCO-SSD */
  async function runLayer2CocoSsdCheck37(img) {
    try {
      const model = await ensureCocoSsdModel37();
      const predictions = await model.detect(img);
      const confident = (predictions || []).filter((p) => (p.score || 0) >= 0.42);
      const classes = confident.map((p) => String(p.class || '').toLowerCase());

      const hasPerson = classes.includes('person');
      const hasTaskObject = classes.some((cls) => ALLOWED_QUEST_OBJECTS.has(cls));

      // หาก AI ตรวจพบเฉพาะ person (ถ่ายเซลฟี่หน้าคนเปล่าๆ) โดยไม่พบวัตถุที่เกี่ยวข้องกับภารกิจ -> บล็อกทันที
      if (hasPerson && !hasTaskObject) {
        return {
          passed: false,
          reason: t37(
            'ตรวจพบภาพเซลฟี่หรือภาพไม่ตรงกับภารกิจ กรุณาถ่ายรูปหลักฐานจริง (เช่น สมุดจด หนังสือ โต๊ะอ่านหนังสือ หรือขวดน้ำ)',
            'Selfie or unrelated photo detected. Please capture real task proof (e.g. notebook, book, study desk, or water bottle).'
          )
        };
      }

      return { passed: true, detected: classes };
    } catch (err) {
      // หากเครือข่ายบล็อก CDN หรือโหลดโมเดลไม่ทัน ไม่ให้แอปค้าง (ผ่านด่านชั้นที่ 1 แล้วให้ไปต่อได้)
      return { passed: true, skipped: true };
    }
  }

  async function runKeylessTwoLayerPhotoAudit37(photoDataUrl) {
    const img = await decodeDataUrlToImage37(photoDataUrl);
    try {
      const layer1 = runLayer1PixelBrightnessCheck37(img);
      if (!layer1.passed) {
        return layer1;
      }
      const layer2 = await runLayer2CocoSsdCheck37(img);
      if (!layer2.passed) {
        return layer2;
      }
      return { passed: true };
    } finally {
      img.src = '';
    }
  }

  /* --- ห่อหุ้ม completeTodayDailyQuest ร่วมกับส่วนที่ 22 & ส่วนที่ 36 --- */
  const _prevCompleteTodayDailyQuest37 = window.completeTodayDailyQuest;
  window.completeTodayDailyQuest = async function() {
    if (_isAuditingQuest37) return;
    if (typeof currentUser === 'undefined' || !currentUser || !currentUser.dailyQuest) {
      if (typeof _prevCompleteTodayDailyQuest37 === 'function') {
        return _prevCompleteTodayDailyQuest37.apply(this, arguments);
      }
      return;
    }

    const q = currentUser.dailyQuest;
    if (q.status !== 'accepted' || q.completed) return;

    const summaryEl = document.getElementById('dqProofSummaryInput');
    const summaryText = (summaryEl?.value || '').trim();
    if (summaryText.length < 15) {
      if (typeof _prevCompleteTodayDailyQuest37 === 'function') {
        return _prevCompleteTodayDailyQuest37.apply(this, arguments);
      }
      return;
    }

    const origCaptureFn = window.captureLivePhotoWithStamp;
    if (typeof origCaptureFn !== 'function') {
      if (typeof _prevCompleteTodayDailyQuest37 === 'function') {
        return _prevCompleteTodayDailyQuest37.apply(this, arguments);
      }
      return;
    }

    if (!currentUser.settings) currentUser.settings = {};
    const hadOwnKey = Boolean(String(currentUser.settings.apiKey || '').trim());
    const centralKey = hadOwnKey ? '' : await resolveBestAvailableApiKey37();

    _isAuditingQuest37 = true;
    const btn = document.getElementById('dqSubmitProofBtn');
    const origBtnText = btn ? btn.textContent : '';

    // ใส่คีย์กลางให้ชั่วคราวก่อนเรียกส่วนที่ 36 เพื่อให้ด่าน Gemini Vision ในส่วนที่ 36 ทำงานได้ทันทีสำหรับทุกคน
    if (!hadOwnKey && centralKey) {
      currentUser.settings.apiKey = centralKey;
    }

    // ห่อหุ้ม captureLivePhotoWithStamp ชั่วคราวระหว่างกดส่งรูปเควส เพื่อรันด่านตรวจ 2 ชั้นในเบราว์เซอร์ทันทีหลังถ่ายรูป
    window.captureLivePhotoWithStamp = async function(labelText) {
      const photoUrl = await origCaptureFn.apply(this, arguments);
      if (btn) {
        btn.disabled = true;
        btn.textContent = t37(
          '🔍 AI กำลังตรวจสอบภาพหลักฐาน 2 ชั้น...',
          '🔍 Running 2-Layer AI Photo Audit...'
        );
      }
      const auditResult = await runKeylessTwoLayerPhotoAudit37(photoUrl);
      if (!auditResult.passed) {
        throw new Error(auditResult.reason);
      }
      return photoUrl;
    };

    try {
      if (typeof _prevCompleteTodayDailyQuest37 === 'function') {
        return await _prevCompleteTodayDailyQuest37.apply(this, arguments);
      }
    } finally {
      window.captureLivePhotoWithStamp = origCaptureFn;
      if (!hadOwnKey && centralKey) {
        currentUser.settings.apiKey = '';
      }
      if (btn && !q.completed) {
        btn.disabled = false;
        if (origBtnText) btn.textContent = origBtnText;
      }
      _isAuditingQuest37 = false;
    }
  };

  /* --- เตรียมดึงคีย์กลางล่วงหน้าแบบเงียบๆ และซ่อนช่อง API Key ทันที --- */
  startSettingsObserver37();
  setTimeout(() => {
    fetchCentralAiKeys37(false).catch(() => {});
  }, 800);
})();
/* === 38. COMPATIBILITY BRIDGE FOR SEC 36 TIMER & SEC 37 KEYLESS AI === */
(function bridgeSec36AndSec37QuestSubmit() {
  const _prevComplete37 = window.completeTodayDailyQuest;
  if (typeof _prevComplete37 !== 'function') return;

  window.completeTodayDailyQuest = async function() {
    if (typeof currentUser === 'undefined' || !currentUser || !currentUser.dailyQuest) {
      return _prevComplete37.apply(this, arguments);
    }

    const q = currentUser.dailyQuest;
    if (q.status === 'in_progress' && !q.completed) {
      let realStatus = q.status;
      let readCount = 0;

      Object.defineProperty(q, 'status', {
        configurable: true,
        enumerable: true,
        get() {
          readCount += 1;
          // ครั้งที่ 1 ให้ผ่านด่านเช็กของส่วนที่ 37, ครั้งที่ 2 เป็นต้นไปคืนค่า 'in_progress' จริงให้ส่วนที่ 36
          if (readCount === 1) return 'accepted';
          return realStatus;
        },
        set(val) {
          realStatus = val;
        }
      });

      try {
        return await _prevComplete37.apply(this, arguments);
      } finally {
        delete q.status;
        q.status = realStatus;
      }
    }

    return _prevComplete37.apply(this, arguments);
  };
})();
/* === 39. AI ASSISTANT CHAT SAFE HANDLER & GEMINI AQ-KEY SUPPORT === */
(function fixAiAssistantChat39() {
  const DB_URL_39 = typeof FIREBASE_DB_URL !== 'undefined'
    ? FIREBASE_DB_URL
    : 'https://firebasedatabase.app';

  function safeToday39() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function safeMinsToTime39(m) {
    if (typeof window.minsToTime === 'function') return window.minsToTime(m);
    const total = Math.max(0, Math.floor(Number(m) || 0));
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  }

  function safeTimeToMins39(t) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(t);
    const p = String(t || '0:0').split(':').map(Number);
    return (p[0] || 0) * 60 + (p[1] || 0);
  }

  async function getAiKey39() {
    const localKey = (typeof currentUser !== 'undefined' && currentUser?.settings?.apiKey)
      ? String(currentUser.settings.apiKey).trim()
      : '';
    if (localKey) return localKey;

    try {
      const [gRes, oRes] = await Promise.all([
        fetch(`${DB_URL_39}/systemConfig/geminiApiKey.json`).catch(() => null),
        fetch(`${DB_URL_39}/systemConfig/openrouterApiKey.json`).catch(() => null)
      ]);
      if (gRes && gRes.ok) {
        const gVal = await gRes.json();
        if (typeof gVal === 'string' && gVal.trim()) return gVal.trim();
        if (gVal && typeof gVal.key === 'string' && gVal.key.trim()) return gVal.key.trim();
      }
      if (oRes && oRes.ok) {
        const oVal = await oRes.json();
        if (typeof oVal === 'string' && oVal.trim()) return oVal.trim();
        if (oVal && typeof oVal.key === 'string' && oVal.key.trim()) return oVal.key.trim();
      }
    } catch (e) {}
    return '';
  }

  window.sendChat = async function(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();

    const input = document.getElementById('chatInput');
    const box = document.getElementById('chatMsgs');
    if (!input || !box) return;

    const q = input.value.trim();
    if (!q) return;
    input.value = '';

    const userDiv = document.createElement('div');
    userDiv.className = 'msg-user';
    userDiv.textContent = q;
    box.appendChild(userDiv);

    const aiDiv = document.createElement('div');
    aiDiv.className = 'msg-ai';
    aiDiv.textContent = 'กำลังวิเคราะห์ตาราง...';
    box.appendChild(aiDiv);
    box.scrollTop = box.scrollHeight;

    try {
      const today = safeToday39();
      const items = (typeof currentUser !== 'undefined' && Array.isArray(currentUser?.items))
        ? currentUser.items
        : [];

      let freeToday = 'ไม่ระบุ';
      try {
        if (typeof window.getFreeSlotsForDate === 'function') {
          const slots = window.getFreeSlotsForDate(today) || [];
          freeToday = slots.length
            ? slots.map(([s, endM]) => `${safeMinsToTime39(s)}-${safeMinsToTime39(endM)}`).join(', ')
            : 'เต็มทั้งวัน';
        }
      } catch (slotErr) {}

      const pending = items
        .filter((i) => i && !i.done)
        .map((i) => `${i.name} (${i.date || 'ทุกสัปดาห์'} ${i.start || ''}-${i.end || ''})`)
        .join('; ');

      const uName = (typeof currentUser !== 'undefined' && currentUser?.name) ? currentUser.name : 'ผู้ใช้งาน';
      const uPts = (typeof currentUser !== 'undefined' && currentUser?.points != null) ? currentUser.points : 0;
      const uHp = (typeof currentUser !== 'undefined' && currentUser?.hp != null) ? currentUser.hp : 100;

      const apiKey = await getAiKey39();
      if (!apiKey) {
        aiDiv.style.whiteSpace = 'pre-line';
        aiDiv.textContent = `ข้อมูลปัจจุบันของคุณ:\n• เวลาว่างวันนี้: ${freeToday}\n• งานค้าง: ${pending || 'ไม่มี'}`;
        box.scrollTop = box.scrollHeight;
        return;
      }

      const contextStr = `ผู้ใช้: ${uName}, แต้ม: ${uPts}, HP: ${uHp}%, เวลาว่างวันนี้: ${freeToday}, งานค้าง: ${pending || 'ไม่มี'}`;
      const sysPrompt = `คุณคือโค้ชวินัยส่วนตัว ตอบกระชับ ตรงประเด็น อ้างอิงข้อมูล: [${contextStr}] หากแนะนำเวลาอ่านหนังสือหรือทำงาน ให้ระบุช่วงเวลาเป็นรูปแบบ HH:MM-HH:MM เสมอ`;

      let ans = '';
      if (apiKey.startsWith('sk-or-')) {
        const res = await fetch('https://openrouter.ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
          body: JSON.stringify({
            model: 'openrouter/free',
            messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: q }]
          })
        });
        const data = await res.json();
        ans = data?.choices?.[0]?.message?.content || `OpenRouter Error: ${data?.error?.message || 'เชื่อมต่อไม่ได้'}`;
      } else if (apiKey.startsWith('gsk_')) {
        const res = await fetch('https://groq.com', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: q }]
          })
        });
        const data = await res.json();
        ans = data?.choices?.[0]?.message?.content || `Groq Error: ${data?.error?.message || 'เชื่อมต่อไม่ได้'}`;
      } else {
        const models = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
        let lastErrMsg = 'เชื่อมต่อ Gemini ไม่ได้';
        for (const modelName of models) {
          const res = await fetch(
            `https://googleapis.com{modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey
              },
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: `${sysPrompt}\nคำถาม: ${q}` }] }]
              })
            }
          );
          const data = await res.json();
          const candidateText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (candidateText) {
            ans = candidateText;
            break;
          }
          if (data?.error?.message) {
            lastErrMsg = `Gemini Error (${modelName}): ${data.error.message}`;
          }
        }
        if (!ans) ans = lastErrMsg;
      }

      aiDiv.style.whiteSpace = 'pre-line';
      aiDiv.textContent = ans;

      const timeMatch = ans.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
      if (timeMatch && typeof currentUser !== 'undefined' && currentUser) {
        const [, rawSt, rawEn] = timeMatch;
        const st = rawSt.padStart(5, '0');
        const en = rawEn.padStart(5, '0');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-primary btn-sm';
        btn.style.cssText = 'display:block; margin-top:8px;';
        btn.textContent = `+ ลงตารางอ่านหนังสือวันนี้ (${st}-${en})`;
        btn.onclick = () => {
          const hrs = Math.max(0.5, Number(((safeTimeToMins39(en) - safeTimeToMins39(st)) / 60).toFixed(1)));
          if (!Array.isArray(currentUser.items)) currentUser.items = [];
          currentUser.items.push({
            id: 'ai_' + Date.now(),
            type: 'reading',
            name: 'อ่านหนังสือ (AI จัดให้)',
            date: safeToday39(),
            start: st,
            end: en,
            hours: hrs,
            done: false
          });
          if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
          if (typeof window.renderAll === 'function') window.renderAll();
          btn.textContent = '✓ ลงตารางเรียบร้อย';
          btn.disabled = true;
        };
        aiDiv.appendChild(btn);
      }
    } catch (err) {
      aiDiv.textContent = `เกิดข้อผิดพลาด: ${err?.message || err}`;
    }

    box.scrollTop = box.scrollHeight;
  };
})();
/* === 40. FIX URL TEMPLATE DOLLAR-SIGN STRIPPING IN AI CHAT === */
(function fixAiChatUrlConcat40() {
  const DB_HOST_40 = 'https://' + 'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app';

  function safeToday40() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function safeMinsToTime40(m) {
    if (typeof window.minsToTime === 'function') return window.minsToTime(m);
    const total = Math.max(0, Math.floor(Number(m) || 0));
    return String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
  }

  function safeTimeToMins40(t) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(t);
    const p = String(t || '0:0').split(':').map(Number);
    return (p[0] || 0) * 60 + (p[1] || 0);
  }

  async function getAiKey40() {
    const localKey = (typeof currentUser !== 'undefined' && currentUser && currentUser.settings && currentUser.settings.apiKey)
      ? String(currentUser.settings.apiKey).trim()
      : '';
    if (localKey) return localKey;

    try {
      const gRes = await fetch(DB_HOST_40 + '/systemConfig/geminiApiKey.json').catch(() => null);
      if (gRes && gRes.ok) {
        const gVal = await gRes.json();
        if (typeof gVal === 'string' && gVal.trim()) return gVal.trim();
        if (gVal && typeof gVal.key === 'string' && gVal.key.trim()) return gVal.key.trim();
      }
      const oRes = await fetch(DB_HOST_40 + '/systemConfig/openrouterApiKey.json').catch(() => null);
      if (oRes && oRes.ok) {
        const oVal = await oRes.json();
        if (typeof oVal === 'string' && oVal.trim()) return oVal.trim();
        if (oVal && typeof oVal.key === 'string' && oVal.key.trim()) return oVal.key.trim();
      }
    } catch (e) {}
    return '';
  }

  window.sendChat = async function(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();

    const input = document.getElementById('chatInput');
    const box = document.getElementById('chatMsgs');
    if (!input || !box) return;

    const q = input.value.trim();
    if (!q) return;
    input.value = '';

    const userDiv = document.createElement('div');
    userDiv.className = 'msg-user';
    userDiv.textContent = q;
    box.appendChild(userDiv);

    const aiDiv = document.createElement('div');
    aiDiv.className = 'msg-ai';
    aiDiv.textContent = 'กำลังวิเคราะห์ตาราง...';
    box.appendChild(aiDiv);
    box.scrollTop = box.scrollHeight;

    try {
      const today = safeToday40();
      const items = (typeof currentUser !== 'undefined' && currentUser && Array.isArray(currentUser.items))
        ? currentUser.items
        : [];

      let freeToday = 'ไม่ระบุ';
      try {
        if (typeof window.getFreeSlotsForDate === 'function') {
          const slots = window.getFreeSlotsForDate(today) || [];
          freeToday = slots.length
            ? slots.map(function(pair) { return safeMinsToTime40(pair[0]) + '-' + safeMinsToTime40(pair[1]); }).join(', ')
            : 'เต็มทั้งวัน';
        }
      } catch (slotErr) {}

      const pending = items
        .filter(function(i) { return i && !i.done; })
        .map(function(i) { return i.name + ' (' + (i.date || 'ทุกสัปดาห์') + ' ' + (i.start || '') + '-' + (i.end || '') + ')'; })
        .join('; ');

      const uName = (typeof currentUser !== 'undefined' && currentUser && currentUser.name) ? currentUser.name : 'ผู้ใช้งาน';
      const uPts = (typeof currentUser !== 'undefined' && currentUser && currentUser.points != null) ? currentUser.points : 0;
      const uHp = (typeof currentUser !== 'undefined' && currentUser && currentUser.hp != null) ? currentUser.hp : 100;

      const apiKey = await getAiKey40();
      if (!apiKey) {
        aiDiv.style.whiteSpace = 'pre-line';
        aiDiv.textContent = 'ข้อมูลปัจจุบันของคุณ:\n• เวลาว่างวันนี้: ' + freeToday + '\n• งานค้าง: ' + (pending || 'ไม่มี');
        box.scrollTop = box.scrollHeight;
        return;
      }

      const contextStr = 'ผู้ใช้: ' + uName + ', แต้ม: ' + uPts + ', HP: ' + uHp + '%, เวลาว่างวันนี้: ' + freeToday + ', งานค้าง: ' + (pending || 'ไม่มี');
      const sysPrompt = 'คุณคือโค้ชวินัยส่วนตัว ตอบกระชับ ตรงประเด็น อ้างอิงข้อมูล: [' + contextStr + '] หากแนะนำเวลาอ่านหนังสือหรือทำงาน ให้ระบุช่วงเวลาเป็นรูปแบบ HH:MM-HH:MM เสมอ';

      let ans = '';
      if (apiKey.indexOf('sk-or-') === 0) {
        const res = await fetch('https://openrouter.ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
          body: JSON.stringify({
            model: 'openrouter/free',
            messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: q }]
          })
        });
        const data = await res.json();
        ans = (data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content)
          || ('OpenRouter Error: ' + ((data && data.error && data.error.message) || 'เชื่อมต่อไม่ได้'));
      } else if (apiKey.indexOf('gsk_') === 0) {
        const res = await fetch('https://groq.com', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: q }]
          })
        });
        const data = await res.json();
        ans = (data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content)
          || ('Groq Error: ' + ((data && data.error && data.error.message) || 'เชื่อมต่อไม่ได้'));
      } else {
        const models = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest'];
        let lastErrMsg = 'เชื่อมต่อ Gemini ไม่ได้';
        for (let idx = 0; idx < models.length; idx++) {
          const modelName = models[idx];
          const endpoint = 'https://googleapis.com' + modelName + ':generateContent?key=' + encodeURIComponent(apiKey);
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey
            },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: sysPrompt + '\nคำถาม: ' + q }] }]
            })
          });
          const data = await res.json();
          const candidateText = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0] && data.candidates[0].content.parts[0].text;
          if (candidateText) {
            ans = candidateText;
            break;
          }
          if (data && data.error && data.error.message) {
            lastErrMsg = 'Gemini Error (' + modelName + '): ' + data.error.message;
          }
        }
        if (!ans) ans = lastErrMsg;
      }

      aiDiv.style.whiteSpace = 'pre-line';
      aiDiv.textContent = ans;

      const timeMatch = ans.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
      if (timeMatch && typeof currentUser !== 'undefined' && currentUser) {
        const st = timeMatch[1].padStart(5, '0');
        const en = timeMatch[2].padStart(5, '0');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-primary btn-sm';
        btn.style.cssText = 'display:block; margin-top:8px;';
        btn.textContent = '+ ลงตารางอ่านหนังสือวันนี้ (' + st + '-' + en + ')';
        btn.onclick = function() {
          const hrs = Math.max(0.5, Number(((safeTimeToMins40(en) - safeTimeToMins40(st)) / 60).toFixed(1)));
          if (!Array.isArray(currentUser.items)) currentUser.items = [];
          currentUser.items.push({
            id: 'ai_' + Date.now(),
            type: 'reading',
            name: 'อ่านหนังสือ (AI จัดให้)',
            date: safeToday40(),
            start: st,
            end: en,
            hours: hrs,
            done: false
          });
          if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
          if (typeof window.renderAll === 'function') window.renderAll();
          btn.textContent = '✓ ลงตารางเรียบร้อย';
          btn.disabled = true;
        };
        aiDiv.appendChild(btn);
      }
    } catch (err) {
      aiDiv.textContent = 'เกิดข้อผิดพลาด: ' + ((err && err.message) || err);
    }

    box.scrollTop = box.scrollHeight;
  };
})();
/* === 41. IMMUNE URL BUILDER FOR AI ENDPOINTS (PATH-STRIPPING FIX) === */
(function fixAiEndpointPathStripping41() {
  const DB_HOST_41 = ['https:/', 'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app'].join('/');

  function safeToday41() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function safeMinsToTime41(m) {
    if (typeof window.minsToTime === 'function') return window.minsToTime(m);
    const total = Math.max(0, Math.floor(Number(m) || 0));
    return String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
  }

  function safeTimeToMins41(t) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(t);
    const p = String(t || '0:0').split(':').map(Number);
    return (p[0] || 0) * 60 + (p[1] || 0);
  }

  async function getAiKey41() {
    const localKey = (typeof currentUser !== 'undefined' && currentUser && currentUser.settings && currentUser.settings.apiKey)
      ? String(currentUser.settings.apiKey).trim()
      : '';
    if (localKey) return localKey;

    try {
      const gUrl = [DB_HOST_41, 'systemConfig', 'geminiApiKey.json'].join('/');
      const gRes = await fetch(gUrl).catch(function() { return null; });
      if (gRes && gRes.ok) {
        const gVal = await gRes.json();
        if (typeof gVal === 'string' && gVal.trim()) return gVal.trim();
        if (gVal && typeof gVal.key === 'string' && gVal.key.trim()) return gVal.key.trim();
      }
      const oUrl = [DB_HOST_41, 'systemConfig', 'openrouterApiKey.json'].join('/');
      const oRes = await fetch(oUrl).catch(function() { return null; });
      if (oRes && oRes.ok) {
        const oVal = await oRes.json();
        if (typeof oVal === 'string' && oVal.trim()) return oVal.trim();
        if (oVal && typeof oVal.key === 'string' && oVal.key.trim()) return oVal.key.trim();
      }
    } catch (e) {}
    return '';
  }

  window.sendChat = async function(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();

    const input = document.getElementById('chatInput');
    const box = document.getElementById('chatMsgs');
    if (!input || !box) return;

    const q = input.value.trim();
    if (!q) return;
    input.value = '';

    const userDiv = document.createElement('div');
    userDiv.className = 'msg-user';
    userDiv.textContent = q;
    box.appendChild(userDiv);

    const aiDiv = document.createElement('div');
    aiDiv.className = 'msg-ai';
    aiDiv.textContent = 'กำลังวิเคราะห์ตาราง...';
    box.appendChild(aiDiv);
    box.scrollTop = box.scrollHeight;

    try {
      const today = safeToday41();
      const items = (typeof currentUser !== 'undefined' && currentUser && Array.isArray(currentUser.items))
        ? currentUser.items
        : [];

      let freeToday = 'ไม่ระบุ';
      try {
        if (typeof window.getFreeSlotsForDate === 'function') {
          const slots = window.getFreeSlotsForDate(today) || [];
          freeToday = slots.length
            ? slots.map(function(pair) { return safeMinsToTime41(pair[0]) + '-' + safeMinsToTime41(pair[1]); }).join(', ')
            : 'เต็มทั้งวัน';
        }
      } catch (slotErr) {}

      const pending = items
        .filter(function(i) { return i && !i.done; })
        .map(function(i) { return i.name + ' (' + (i.date || 'ทุกสัปดาห์') + ' ' + (i.start || '') + '-' + (i.end || '') + ')'; })
        .join('; ');

      const uName = (typeof currentUser !== 'undefined' && currentUser && currentUser.name) ? currentUser.name : 'ผู้ใช้งาน';
      const uPts = (typeof currentUser !== 'undefined' && currentUser && currentUser.points != null) ? currentUser.points : 0;
      const uHp = (typeof currentUser !== 'undefined' && currentUser && currentUser.hp != null) ? currentUser.hp : 100;

      const apiKey = await getAiKey41();
      if (!apiKey) {
        aiDiv.style.whiteSpace = 'pre-line';
        aiDiv.textContent = 'ข้อมูลปัจจุบันของคุณ:\n• เวลาว่างวันนี้: ' + freeToday + '\n• งานค้าง: ' + (pending || 'ไม่มี');
        box.scrollTop = box.scrollHeight;
        return;
      }

      const contextStr = 'ผู้ใช้: ' + uName + ', แต้ม: ' + uPts + ', HP: ' + uHp + '%, เวลาว่างวันนี้: ' + freeToday + ', งานค้าง: ' + (pending || 'ไม่มี');
      const sysPrompt = 'คุณคือโค้ชวินัยส่วนตัว ตอบกระชับ ตรงประเด็น อ้างอิงข้อมูล: [' + contextStr + '] หากแนะนำเวลาอ่านหนังสือหรือทำงาน ให้ระบุช่วงเวลาเป็นรูปแบบ HH:MM-HH:MM เสมอ';

      let ans = '';
      if (apiKey.indexOf('sk-or-') === 0) {
        const orEndpoint = ['https:/', 'openrouter.ai', 'api', 'v1', 'chat', 'completions'].join('/');
        const res = await fetch(orEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
          body: JSON.stringify({
            model: 'openrouter/free',
            messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: q }]
          })
        });
        const data = await res.json();
        ans = (data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content)
          || ('OpenRouter Error: ' + ((data && data.error && data.error.message) || 'เชื่อมต่อไม่ได้'));
      } else if (apiKey.indexOf('gsk_') === 0) {
        const groqEndpoint = ['https:/', '://groq.com', 'openai', 'v1', 'chat', 'completions'].join('/');
        const res = await fetch(groqEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: q }]
          })
        });
        const data = await res.json();
        ans = (data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content)
          || ('Groq Error: ' + ((data && data.error && data.error.message) || 'เชื่อมต่อไม่ได้'));
      } else {
        const gemHost = ['generativelanguage', 'googleapis', 'com'].join('.');
        const models = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest'];
        let lastErrMsg = 'เชื่อมต่อ Gemini ไม่ได้';
        for (let idx = 0; idx < models.length; idx++) {
          const modelName = models[idx];
          const basePath = ['https:/', gemHost, 'v1beta', 'models', modelName + ':generateContent'].join('/');
          const endpoint = basePath + '?key=' + encodeURIComponent(apiKey);
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey
            },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: sysPrompt + '\nคำถาม: ' + q }] }]
            })
          });
          const data = await res.json();
          const candidateText = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0] && data.candidates[0].content.parts[0].text;
          if (candidateText) {
            ans = candidateText;
            break;
          }
          if (data && data.error && data.error.message) {
            lastErrMsg = 'Gemini Error (' + modelName + '): ' + data.error.message;
          }
        }
        if (!ans) ans = lastErrMsg;
      }

      aiDiv.style.whiteSpace = 'pre-line';
      aiDiv.textContent = ans;

      const timeMatch = ans.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
      if (timeMatch && typeof currentUser !== 'undefined' && currentUser) {
        const st = timeMatch[1].padStart(5, '0');
        const en = timeMatch[2].padStart(5, '0');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-primary btn-sm';
        btn.style.cssText = 'display:block; margin-top:8px;';
        btn.textContent = '+ ลงตารางอ่านหนังสือวันนี้ (' + st + '-' + en + ')';
        btn.onclick = function() {
          const hrs = Math.max(0.5, Number(((safeTimeToMins41(en) - safeTimeToMins41(st)) / 60).toFixed(1)));
          if (!Array.isArray(currentUser.items)) currentUser.items = [];
          currentUser.items.push({
            id: 'ai_' + Date.now(),
            type: 'reading',
            name: 'อ่านหนังสือ (AI จัดให้)',
            date: safeToday41(),
            start: st,
            end: en,
            hours: hrs,
            done: false
          });
          if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
          if (typeof window.renderAll === 'function') window.renderAll();
          btn.textContent = '✓ ลงตารางเรียบร้อย';
          btn.disabled = true;
        };
        aiDiv.appendChild(btn);
      }
    } catch (err) {
      aiDiv.textContent = 'เกิดข้อผิดพลาด: ' + ((err && err.message) || err);
    }

    box.scrollTop = box.scrollHeight;
  };
})();
/* === 42. BULLETPROOF AI CHAT (SINGLE-AUTH, 8S TIMEOUT & SMART LOCAL FALLBACK) === */
(function initBulletproofAiChat42() {
  // 4. ล้าง Cache เก่าของเบราว์เซอร์แบบเงียบๆ ตอนโหลดสคริปต์ (iOS Safari / Windows / Android)
  (function clearOldCachesSilently42() {
    try {
      if (typeof window !== 'undefined' && 'caches' in window && window.caches && typeof window.caches.keys === 'function') {
        window.caches.keys().then(function(keys) {
          if (Array.isArray(keys)) {
            keys.forEach(function(k) {
              window.caches.delete(k).catch(function() {});
            });
          }
        }).catch(function() {});
      }
    } catch (e) {}
  })();

  // 1. ประกอบ URL ด้วยการต่อสตริง + และ .join('/') เท่านั้น (ห้ามใช้ ${...} เด็ดขาด)
  var FB_KEY_URL_42 = [
    'https:/',
    'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app',
    'systemConfig',
    'geminiApiKey.json'
  ].join('/');

  var GEMINI_BASE_URL_42 = [
    'https:/',
    'generativelanguage.googleapis.com',
    'v1beta',
    'models'
  ].join('/');

  var GEMINI_MODELS_42 = [
    'gemini-2.5-flash',
    'gemini-2.0-flash',
    'gemini-flash-latest'
  ];

  var _cachedCentralGeminiKey42 = '';

  function getTodayStr42() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    var now = new Date();
    var yyyy = String(now.getFullYear());
    var mm = String(now.getMonth() + 1).padStart(2, '0');
    var dd = String(now.getDate()).padStart(2, '0');
    return yyyy + '-' + mm + '-' + dd;
  }

  function timeToMins42(t) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(t);
    var p = String(t || '0:0').split(':');
    return (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0);
  }

  function minsToTime42(m) {
    if (typeof window.minsToTime === 'function') return window.minsToTime(m);
    var total = Math.max(0, Math.min(23 * 60 + 59, Math.round(Number(m) || 0)));
    var hh = String(Math.floor(total / 60)).padStart(2, '0');
    var mm = String(total % 60).padStart(2, '0');
    return hh + ':' + mm;
  }

  function isEn42() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser && currentUser.settings && currentUser.settings.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  // 2. fetch พร้อม AbortController Timeout (รองรับ Safari รุ่นเก่าและมือถือ)
  function fetchWithTimeout42(url, options, timeoutMs) {
    var opts = options ? Object.assign({}, options) : {};
    if (typeof AbortController === 'undefined') {
      return new Promise(function(resolve, reject) {
        var timer = setTimeout(function() {
          reject(new Error('Request timeout'));
        }, timeoutMs);
        fetch(url, opts).then(function(res) {
          clearTimeout(timer);
          resolve(res);
        }).catch(function(err) {
          clearTimeout(timer);
          reject(err);
        });
      });
    }

    var controller = new AbortController();
    opts.signal = controller.signal;
    var timerId = setTimeout(function() {
      try { controller.abort(); } catch (e) {}
    }, timeoutMs);

    return fetch(url, opts).then(function(res) {
      clearTimeout(timerId);
      return res;
    }).catch(function(err) {
      clearTimeout(timerId);
      throw err;
    });
  }

  // ดึงคีย์จากในเครื่องก่อน หากไม่มีให้ดึงคีย์กลางจาก Firebase (Timeout 5 วินาที)
  async function resolveApiKey42() {
    var localKey = (typeof currentUser !== 'undefined' && currentUser && currentUser.settings && currentUser.settings.apiKey)
      ? String(currentUser.settings.apiKey).trim()
      : '';
    if (localKey) return localKey;
    if (_cachedCentralGeminiKey42) return _cachedCentralGeminiKey42;

    try {
      var res = await fetchWithTimeout42(FB_KEY_URL_42, { method: 'GET' }, 5000);
      if (!res || !res.ok) return '';
      var data = await res.json();
      var keyStr = '';
      if (typeof data === 'string') {
        keyStr = data.trim();
      } else if (data && typeof data === 'object') {
        keyStr = String(data.key || data.apiKey || data.value || '').trim();
      }
      if (keyStr) {
        _cachedCentralGeminiKey42 = keyStr;
      }
      return keyStr;
    } catch (e) {
      return '';
    }
  }

  // คำนวณช่วงเวลาว่างวันนี้และหาช่วงอ่านหนังสือแนะนำ 1 ชั่วโมง (HH:MM-HH:MM)
  function analyzeScheduleData42() {
    var today = getTodayStr42();
    var dow = new Date().getDay();
    var items = (typeof currentUser !== 'undefined' && currentUser && Array.isArray(currentUser.items))
      ? currentUser.items
      : [];

    var todayClasses = items.filter(function(i) {
      return i && i.type === 'class' && Number(i.day) === dow;
    }).sort(function(a, b) {
      return timeToMins42(a.start) - timeToMins42(b.start);
    });

    var todayMakeups = items.filter(function(i) {
      return i && i.type === 'makeup' && i.date === today;
    }).sort(function(a, b) {
      return timeToMins42(a.start) - timeToMins42(b.start);
    });

    var pendingTasks = items.filter(function(i) {
      if (!i || i.type === 'class' || i.type === 'makeup') return false;
      return !i.done;
    });

    // หาช่วงเวลาว่าง (08:00 - 22:00)
    var freeSlots = [];
    if (typeof window.getFreeSlotsForDate === 'function') {
      try {
        var rawSlots = window.getFreeSlotsForDate(today);
        if (Array.isArray(rawSlots)) {
          freeSlots = rawSlots.map(function(pair) {
            return [Number(pair[0]), Number(pair[1])];
          });
        }
      } catch (e) {}
    }

    if (!freeSlots.length) {
      var busy = [];
      todayClasses.forEach(function(c) {
        busy.push([timeToMins42(c.start), timeToMins42(c.end)]);
      });
      todayMakeups.forEach(function(m) {
        busy.push([timeToMins42(m.start), timeToMins42(m.end)]);
      });
      items.forEach(function(it) {
        if (it && it.type !== 'class' && it.type !== 'makeup' && it.date === today && it.start && it.end) {
          busy.push([timeToMins42(it.start), timeToMins42(it.end)]);
        }
      });

      busy.sort(function(a, b) { return a[0] - b[0]; });
      var merged = [];
      busy.forEach(function(b) {
        if (b[1] <= b[0]) return;
        if (!merged.length || b[0] > merged[merged.length - 1][1]) {
          merged.push([b[0], b[1]]);
        } else {
          merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], b[1]);
        }
      });

      var cursor = 8 * 60;
      var dayEnd = 22 * 60;
      merged.forEach(function(b) {
        if (b[0] > cursor) {
          freeSlots.push([cursor, Math.min(dayEnd, b[0])]);
        }
        cursor = Math.max(cursor, b[1]);
      });
      if (cursor < dayEnd) {
        freeSlots.push([cursor, dayEnd]);
      }
    }

    // แนะนำช่วงเวลาอ่านหนังสือ 1 ชั่วโมง (เลือกช่วงว่างที่ยังไม่ผ่านไปก่อน ถ้าไม่มีให้เลือกช่วงว่างแรกที่ยาว >= 60 นาที)
    var now = new Date();
    var nowMins = now.getHours() * 60 + now.getMinutes();
    var recommendedSlot = '';

    for (var i = 0; i < freeSlots.length; i++) {
      var s = freeSlots[i][0];
      var e = freeSlots[i][1];
      var effectiveStart = Math.max(s, Math.ceil(nowMins / 15) * 15);
      if (e - effectiveStart >= 60) {
        recommendedSlot = minsToTime42(effectiveStart) + '-' + minsToTime42(effectiveStart + 60);
        break;
      }
    }

    if (!recommendedSlot) {
      for (var j = 0; j < freeSlots.length; j++) {
        if (freeSlots[j][1] - freeSlots[j][0] >= 60) {
          recommendedSlot = minsToTime42(freeSlots[j][0]) + '-' + minsToTime42(freeSlots[j][0] + 60);
          break;
        }
      }
    }

    if (!recommendedSlot) {
      recommendedSlot = '20:00-21:00';
    }

    return {
      today: today,
      todayClasses: todayClasses,
      todayMakeups: todayMakeups,
      pendingTasks: pendingTasks,
      freeSlots: freeSlots,
      recommendedSlot: recommendedSlot
    };
  }

  // 3. ระบบวิเคราะห์ตารางในเครื่องอัตโนมัติ (Smart Local Fallback - ไม่แสดง Error)
  function buildSmartLocalFallbackText42(summary) {
    var en = isEn42();
    var classLines = summary.todayClasses.length
      ? summary.todayClasses.map(function(c) {
          var roomTxt = c.room ? (' [' + c.room + ']') : '';
          return '- ' + c.name + roomTxt + ' (' + c.start + '-' + c.end + ')';
        }).join('\n')
      : (en ? '- None' : '- ไม่มีวิชาเรียนวันนี้');

    var makeupLines = summary.todayMakeups.length
      ? summary.todayMakeups.map(function(m) {
          return '- ' + m.name + ' (' + m.start + '-' + m.end + ')';
        }).join('\n')
      : (en ? '- None' : '- ไม่มีคาบเรียนชดเชยวันนี้');

    var pendingLines = summary.pendingTasks.length
      ? summary.pendingTasks.slice(0, 6).map(function(t) {
          var when = t.date ? (t.date + (t.start ? ' ' + t.start + '-' + t.end : '')) : (en ? 'Pending' : 'ค้างทำ');
          return '- ' + t.name + ' (' + when + ')';
        }).join('\n')
      : (en ? '- None' : '- ไม่มีงานค้าง/ภารกิจ');

    var freeText = summary.freeSlots.length
      ? summary.freeSlots.map(function(sl) {
          return minsToTime42(sl[0]) + '-' + minsToTime42(sl[1]);
        }).join(', ')
      : (en ? 'Full schedule today' : 'ไม่มีช่วงเวลาว่าง');

    if (en) {
      return [
        '📋 Today\'s Schedule Summary (' + summary.today + ')',
        '',
        '1. Today\'s Classes:',
        classLines,
        '',
        '2. Today\'s Make-up Classes:',
        makeupLines,
        '',
        '3. Pending Tasks / Quests:',
        pendingLines,
        '',
        '4. Free Slots Today: ' + freeText,
        '💡 Recommended 1-hr Study Slot: ' + summary.recommendedSlot
      ].join('\n');
    }

    return [
      '📋 สรุปตารางและภารกิจวันนี้ (' + summary.today + ')',
      '',
      '1. วิชาเรียนวันนี้:',
      classLines,
      '',
      '2. คาบเรียนชดเชยวันนี้:',
      makeupLines,
      '',
      '3. งานค้าง/ภารกิจ:',
      pendingLines,
      '',
      '4. ช่วงเวลาว่างวันนี้: ' + freeText,
      '💡 แนะนำช่วงเวลาอ่านหนังสือ 1 ชั่วโมง: ' + summary.recommendedSlot
    ].join('\n');
  }

  // สร้างปุ่ม "+ ลงตารางอ่านหนังสือวันนี้ (HH:MM-HH:MM)" ใต้ข้อความตอบกลับ
  function attachAddStudyButton42(containerEl, answerText, fallbackSlot) {
    if (!containerEl) return;
    var match = String(answerText || '').match(/(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})/);
    var slotStr = match ? (match[1] + '-' + match[2]) : fallbackSlot;
    if (!slotStr) return;

    var parts = slotStr.split('-');
    var st = parts[0];
    var en = parts[1];
    if (!st || !en) return;

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary btn-sm';
    btn.style.cssText = 'display:block;margin-top:8px;';
    btn.textContent = isEn42()
      ? ('+ Add Today\'s Study (' + st + '-' + en + ')')
      : ('+ ลงตารางอ่านหนังสือวันนี้ (' + st + '-' + en + ')');

    btn.onclick = function() {
      if (typeof currentUser === 'undefined' || !currentUser) return;
      if (!Array.isArray(currentUser.items)) currentUser.items = [];
      var diffMins = timeToMins42(en) - timeToMins42(st);
      var hrs = Math.max(0.5, Number(((diffMins > 0 ? diffMins : 60) / 60).toFixed(1)));
      currentUser.items.push({
        id: 'ai_' + Date.now(),
        type: 'reading',
        name: isEn42() ? 'Study Session (AI Suggested)' : 'อ่านหนังสือ (AI จัดให้)',
        date: getTodayStr42(),
        start: st,
        end: en,
        hours: hrs,
        done: false
      });
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();
      btn.textContent = isEn42() ? '✓ Added to Schedule' : '✓ ลงตารางเรียบร้อย';
      btn.disabled = true;
    };

    containerEl.appendChild(btn);
  }

  // ยิง POST ไปที่ Gemini REST API (ส่งคีย์ผ่าน ?key= เพียงทางเดียว ห้ามใส่ Header x-goog-api-key ซ้ำซ้อน)
  async function callGeminiSingleAuth42(apiKey, fullPrompt) {
    var encodedKey = encodeURIComponent(apiKey);
    var bodyPayload = JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [{ text: fullPrompt }]
        }
      ]
    });

    for (var i = 0; i < GEMINI_MODELS_42.length; i++) {
      var model = GEMINI_MODELS_42[i];
      var endpointUrl = GEMINI_BASE_URL_42 + '/' + model + ':generateContent?key=' + encodedKey;
      try {
        var res = await fetchWithTimeout42(
          endpointUrl,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: bodyPayload
          },
          8000
        );
        if (!res || !res.ok) continue;
        var data = await res.json();
        var text = data &&
          data.candidates &&
          data.candidates[0] &&
          data.candidates[0].content &&
          data.candidates[0].content.parts &&
          data.candidates[0].content.parts[0] &&
          data.candidates[0].content.parts[0].text;
        if (text && String(text).trim()) {
          return String(text).trim();
        }
      } catch (e) {
        // ลองโมเดลถัดไป หรือสลับไป Smart Local Fallback
      }
    }
    return '';
  }

  // Override เฉพาะ window.sendChat
  window.sendChat = async function(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();

    var input = document.getElementById('chatInput');
    var box = document.getElementById('chatMsgs');
    if (!input || !box) return;

    var q = String(input.value || '').trim();
    if (!q) return;
    input.value = '';

    var userDiv = document.createElement('div');
    userDiv.className = 'msg-user';
    userDiv.textContent = q;
    box.appendChild(userDiv);

    var msgId = 'ai42_' + Date.now();
    var aiDiv = document.createElement('div');
    aiDiv.className = 'msg-ai';
    aiDiv.id = msgId;
    aiDiv.textContent = isEn42() ? 'Analyzing schedule...' : 'กำลังวิเคราะห์ตาราง...';
    box.appendChild(aiDiv);
    box.scrollTop = box.scrollHeight;

    var summary = analyzeScheduleData42();
    var finalAnswer = '';

    try {
      var apiKey = await resolveApiKey42();
      if (apiKey) {
        var uName = (typeof currentUser !== 'undefined' && currentUser && currentUser.name) ? currentUser.name : 'Student';
        var uPts = (typeof currentUser !== 'undefined' && currentUser) ? (currentUser.points || 0) : 0;
        var uHp = (typeof currentUser !== 'undefined' && currentUser && currentUser.hp !== undefined) ? currentUser.hp : 100;
        var freeStr = summary.freeSlots.map(function(sl) {
          return minsToTime42(sl[0]) + '-' + minsToTime42(sl[1]);
        }).join(', ') || 'ไม่มี';
        var classStr = summary.todayClasses.map(function(c) {
          return c.name + ' (' + c.start + '-' + c.end + ')';
        }).join('; ') || 'ไม่มี';
        var makeupStr = summary.todayMakeups.map(function(m) {
          return m.name + ' (' + m.start + '-' + m.end + ')';
        }).join('; ') || 'ไม่มี';
        var pendingStr = summary.pendingTasks.map(function(t) {
          return t.name + ' (' + (t.date || 'ค้างทำ') + ')';
        }).join('; ') || 'ไม่มี';

        var sysPrompt = [
          'คุณคือโค้ชวินัยส่วนตัว ตอบกระชับ ตรงประเด็น อ้างอิงข้อมูล:',
          'ผู้ใช้: ' + uName + ', แต้ม: ' + uPts + ', HP: ' + uHp + '%,',
          'วิชาเรียนวันนี้: ' + classStr + ',',
          'เรียนชดเชยวันนี้: ' + makeupStr + ',',
          'งานค้าง: ' + pendingStr + ',',
          'เวลาว่างวันนี้: ' + freeStr + '.',
          'หากแนะนำเวลาอ่านหนังสือหรือทำงาน ให้ระบุช่วงเวลาเป็นรูปแบบ HH:MM-HH:MM เสมอ (แนะนำช่วง ' + summary.recommendedSlot + ')',
          'คำถาม: ' + q
        ].join(' ');

        if (apiKey.indexOf('sk-or-') === 0) {
          var orUrl = ['https:/', 'openrouter.ai', 'api', 'v1', 'chat', 'completions'].join('/');
          var orRes = await fetchWithTimeout42(
            orUrl,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + apiKey
              },
              body: JSON.stringify({
                model: 'openrouter/free',
                messages: [{ role: 'user', content: sysPrompt }]
              })
            },
            8000
          );
          if (orRes && orRes.ok) {
            var orData = await orRes.json();
            finalAnswer = (orData && orData.choices && orData.choices[0] && orData.choices[0].message && orData.choices[0].message.content) || '';
          }
        } else if (apiKey.indexOf('gsk_') === 0) {
          var grqUrl = ['https:/', 'api.groq.com', 'openai', 'v1', 'chat', 'completions'].join('/');
          var grqRes = await fetchWithTimeout42(
            grqUrl,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + apiKey
              },
              body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: [{ role: 'user', content: sysPrompt }]
              })
            },
            8000
          );
          if (grqRes && grqRes.ok) {
            var grqData = await grqRes.json();
            finalAnswer = (grqData && grqData.choices && grqData.choices[0] && grqData.choices[0].message && grqData.choices[0].message.content) || '';
          }
        } else {
          finalAnswer = await callGeminiSingleAuth42(apiKey, sysPrompt);
        }
      }
    } catch (err) {
      finalAnswer = '';
    }

    // หากเรียก API ไม่สำเร็จ หมดเวลา หรือยังไม่มีคีย์ ให้สลับใช้ Smart Local Fallback ทันทีโดยไม่แสดง Error
    if (!finalAnswer || !String(finalAnswer).trim()) {
      finalAnswer = buildSmartLocalFallbackText42(summary);
    }

    var targetEl = document.getElementById(msgId) || aiDiv;
    targetEl.style.whiteSpace = 'pre-line';
    targetEl.textContent = finalAnswer;
    attachAddStudyButton42(targetEl, finalAnswer, summary.recommendedSlot);
    box.scrollTop = box.scrollHeight;
  };
})();
/* === 43. CONVERSATIONAL AI COMPANION, STUDY MENTOR & MULTI-TURN MEMORY === */
(function initConversationalAiCompanion43() {
  // ประกอบ URL ด้วยการต่อสตริง + และ .join('/') เท่านั้น (ห้ามใช้ ${...} เด็ดขาด)
  var FB_KEY_URL_43 = [
    'https:/',
    'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app',
    'systemConfig',
    'geminiApiKey.json'
  ].join('/');

  var GEMINI_BASE_URL_43 = [
    'https:/',
    'generativelanguage.googleapis.com',
    'v1beta',
    'models'
  ].join('/');

  var GEMINI_MODELS_43 = [
    'gemini-2.5-flash',
    'gemini-2.0-flash',
    'gemini-flash-latest'
  ];

  var _cachedCentralGeminiKey43 = '';
  // เก็บประวัติการสนทนาล่าสุด 10 ข้อความ (Multi-Turn Conversation Memory)
  var _chatHistory43 = [];
  var _lastHistoryOwner43 = '';

  function getTodayStr43() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    var now = new Date();
    var yyyy = String(now.getFullYear());
    var mm = String(now.getMonth() + 1).padStart(2, '0');
    var dd = String(now.getDate()).padStart(2, '0');
    return yyyy + '-' + mm + '-' + dd;
  }

  function timeToMins43(t) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(t);
    var p = String(t || '0:0').split(':');
    return (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0);
  }

  function minsToTime43(m) {
    if (typeof window.minsToTime === 'function') return window.minsToTime(m);
    var total = Math.max(0, Math.min(23 * 60 + 59, Math.round(Number(m) || 0)));
    var hh = String(Math.floor(total / 60)).padStart(2, '0');
    var mm = String(total % 60).padStart(2, '0');
    return hh + ':' + mm;
  }

  function isEn43() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser && currentUser.settings && currentUser.settings.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function syncHistoryOwner43() {
    var uid = (typeof currentUser !== 'undefined' && currentUser && (currentUser.id || currentUser.name))
      ? String(currentUser.id || currentUser.name)
      : 'guest';
    if (_lastHistoryOwner43 !== uid) {
      _chatHistory43 = [];
      _lastHistoryOwner43 = uid;
    }
  }

  function pushHistory43(role, text) {
    syncHistoryOwner43();
    var clean = String(text || '').trim();
    if (!clean) return;
    _chatHistory43.push({ role: role, text: clean });
    if (_chatHistory43.length > 10) {
      _chatHistory43 = _chatHistory43.slice(_chatHistory43.length - 10);
    }
  }

  // fetch พร้อม AbortController Timeout 9 วินาที (รองรับ Safari รุ่นเก่าและมือถือ)
  function fetchWithTimeout43(url, options, timeoutMs) {
    var opts = options ? Object.assign({}, options) : {};
    if (typeof AbortController === 'undefined') {
      return new Promise(function(resolve, reject) {
        var timer = setTimeout(function() {
          reject(new Error('Timeout'));
        }, timeoutMs);
        fetch(url, opts).then(function(res) {
          clearTimeout(timer);
          resolve(res);
        }).catch(function(err) {
          clearTimeout(timer);
          reject(err);
        });
      });
    }

    var controller = new AbortController();
    opts.signal = controller.signal;
    var timerId = setTimeout(function() {
      try { controller.abort(); } catch (e) {}
    }, timeoutMs);

    return fetch(url, opts).then(function(res) {
      clearTimeout(timerId);
      return res;
    }).catch(function(err) {
      clearTimeout(timerId);
      throw err;
    });
  }

  // ดึงคีย์จากในเครื่องก่อน หากไม่มีให้ดึงคีย์กลางจาก Firebase (Timeout 9 วินาที)
  async function resolveApiKey43() {
    var localKey = (typeof currentUser !== 'undefined' && currentUser && currentUser.settings && currentUser.settings.apiKey)
      ? String(currentUser.settings.apiKey).trim()
      : '';
    if (localKey) return localKey;
    if (_cachedCentralGeminiKey43) return _cachedCentralGeminiKey43;

    try {
      var res = await fetchWithTimeout43(FB_KEY_URL_43, { method: 'GET' }, 9000);
      if (!res || !res.ok) return '';
      var data = await res.json();
      var keyStr = '';
      if (typeof data === 'string') {
        keyStr = data.trim();
      } else if (data && typeof data === 'object') {
        keyStr = String(data.key || data.apiKey || data.value || '').trim();
      }
      if (keyStr) {
        _cachedCentralGeminiKey43 = keyStr;
      }
      return keyStr;
    } catch (e) {
      return '';
    }
  }

  // ตรวจจับเจตนา (Intent) ของข้อความผู้ใช้
  function detectIntent43(q) {
    var text = String(q || '').toLowerCase();

    var scheduleKeywords = [
      'ตาราง', 'เวลาว่าง', 'ว่างกี่โมง', 'ว่างตอนไหน', 'จัดเวลา', 'อ่านหนังสือตอนไหน',
      'อ่านตอนไหน', 'ลงตาราง', 'คาบเรียน', 'เรียนกี่โมง', 'เรียนอะไร', 'งานค้าง', 'การบ้าน',
      'ภารกิจ', 'ชดเชย', 'วันนี้มีเรียน', 'พรุ่งนี้มีเรียน', 'สรุปตาราง', 'วางแผนอ่าน',
      'schedule', 'timetable', 'free time', 'free slot', 'when should i study',
      'plan my study', 'today class', 'pending', 'assignment', 'homework', 'agenda'
    ];

    var stressKeywords = [
      'เครียด', 'ท้อ', 'เหนื่อย', 'หมดไฟ', 'เบิร์นเอาท์', 'burnout', 'ขี้เกียจ', 'ไม่ไหว',
      'ท้อแท้', 'กดดัน', 'สอบตก', 'อ่านไม่ทัน', 'ร้องไห้', 'เศร้า', 'ง่วง', 'เบื่อ',
      'stressed', 'tired', 'exhausted', 'burnout', 'burnt out', 'sad', 'anxious',
      'overwhelmed', 'give up', 'unmotivated', 'lazy', 'hard time'
    ];

    var studyTipKeywords = [
      'เทคนิค', 'อ่านหนังสือยังไง', 'จำไม่ได้', 'จำแม่น', 'สรุปเนื้อหา', 'ติว', 'สอนหน่อย',
      'อธิบาย', 'วิธีอ่าน', 'pomodoro', 'active recall', 'spaced repetition', 'เตรียมสอบ',
      'study tip', 'how to study', 'memorize', 'focus', 'concentrate', 'tutor', 'explain', 'exam prep'
    ];

    var greetKeywords = [
      'สวัสดี', 'หวัดดี', 'ดีจ้า', 'ดีครับ', 'ดีค่ะ', 'ทำไรอยู่', 'ว่างไหม', 'คุยเล่น',
      'เบื่อจัง', 'เหงา', 'เล่าเรื่อง', 'มุกตลก', 'hi', 'hello', 'hey', 'what\'s up', 'sup', 'chat'
    ];

    function hasAny(list) {
      for (var i = 0; i < list.length; i++) {
        if (text.indexOf(list[i]) !== -1) return true;
      }
      return false;
    }

    if (hasAny(scheduleKeywords)) return 'schedule';
    if (hasAny(stressKeywords)) return 'stress';
    if (hasAny(studyTipKeywords)) return 'studytip';
    if (hasAny(greetKeywords)) return 'casual';
    return 'general';
  }

  // วิเคราะห์ตารางเรียน เวลาว่าง และแนะนำช่วงอ่านหนังสือ 1 ชั่วโมง
  function analyzeScheduleData43() {
    var today = getTodayStr43();
    var dow = new Date().getDay();
    var items = (typeof currentUser !== 'undefined' && currentUser && Array.isArray(currentUser.items))
      ? currentUser.items
      : [];

    var todayClasses = items.filter(function(i) {
      return i && i.type === 'class' && Number(i.day) === dow;
    }).sort(function(a, b) {
      return timeToMins43(a.start) - timeToMins43(b.start);
    });

    var todayMakeups = items.filter(function(i) {
      return i && i.type === 'makeup' && i.date === today;
    }).sort(function(a, b) {
      return timeToMins43(a.start) - timeToMins43(b.start);
    });

    var pendingTasks = items.filter(function(i) {
      if (!i || i.type === 'class' || i.type === 'makeup') return false;
      return !i.done;
    });

    var freeSlots = [];
    if (typeof window.getFreeSlotsForDate === 'function') {
      try {
        var rawSlots = window.getFreeSlotsForDate(today);
        if (Array.isArray(rawSlots)) {
          freeSlots = rawSlots.map(function(pair) {
            return [Number(pair[0]), Number(pair[1])];
          });
        }
      } catch (e) {}
    }

    if (!freeSlots.length) {
      var busy = [];
      todayClasses.forEach(function(c) {
        busy.push([timeToMins43(c.start), timeToMins43(c.end)]);
      });
      todayMakeups.forEach(function(m) {
        busy.push([timeToMins43(m.start), timeToMins43(m.end)]);
      });
      items.forEach(function(it) {
        if (it && it.type !== 'class' && it.type !== 'makeup' && it.date === today && it.start && it.end) {
          busy.push([timeToMins43(it.start), timeToMins43(it.end)]);
        }
      });

      busy.sort(function(a, b) { return a[0] - b[0]; });
      var merged = [];
      busy.forEach(function(b) {
        if (b[1] <= b[0]) return;
        if (!merged.length || b[0] > merged[merged.length - 1][1]) {
          merged.push([b[0], b[1]]);
        } else {
          merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], b[1]);
        }
      });

      var cursor = 8 * 60;
      var dayEnd = 22 * 60;
      merged.forEach(function(b) {
        if (b[0] > cursor) {
          freeSlots.push([cursor, Math.min(dayEnd, b[0])]);
        }
        cursor = Math.max(cursor, b[1]);
      });
      if (cursor < dayEnd) {
        freeSlots.push([cursor, dayEnd]);
      }
    }

    var now = new Date();
    var nowMins = now.getHours() * 60 + now.getMinutes();
    var recommendedSlot = '';

    for (var i = 0; i < freeSlots.length; i++) {
      var s = freeSlots[i][0];
      var e = freeSlots[i][1];
      var effectiveStart = Math.max(s, Math.ceil(nowMins / 15) * 15);
      if (e - effectiveStart >= 60) {
        recommendedSlot = minsToTime43(effectiveStart) + '-' + minsToTime43(effectiveStart + 60);
        break;
      }
    }

    if (!recommendedSlot) {
      for (var j = 0; j < freeSlots.length; j++) {
        if (freeSlots[j][1] - freeSlots[j][0] >= 60) {
          recommendedSlot = minsToTime43(freeSlots[j][0]) + '-' + minsToTime43(freeSlots[j][0] + 60);
          break;
        }
      }
    }

    if (!recommendedSlot) {
      recommendedSlot = '20:00-21:00';
    }

    return {
      today: today,
      todayClasses: todayClasses,
      todayMakeups: todayMakeups,
      pendingTasks: pendingTasks,
      freeSlots: freeSlots,
      recommendedSlot: recommendedSlot
    };
  }

  // ระบบตอบกลับอัจฉริยะในเครื่อง (Conversational Local Fallback - ไม่แสดง Error)
  function buildConversationalLocalFallback43(q, intent, summary) {
    var en = isEn43();
    var uName = (typeof currentUser !== 'undefined' && currentUser && currentUser.name) ? currentUser.name : (en ? 'friend' : 'เพื่อน');

    if (intent === 'schedule') {
      var classLines = summary.todayClasses.length
        ? summary.todayClasses.map(function(c) {
            var roomTxt = c.room ? (' [' + c.room + ']') : '';
            return '- ' + c.name + roomTxt + ' (' + c.start + '-' + c.end + ')';
          }).join('\n')
        : (en ? '- No regular classes today' : '- ไม่มีวิชาเรียนประจำวันนี้');

      var makeupLines = summary.todayMakeups.length
        ? summary.todayMakeups.map(function(m) {
            return '- ' + m.name + ' (' + m.start + '-' + m.end + ')';
          }).join('\n')
        : (en ? '- None' : '- ไม่มีคาบเรียนชดเชย');

      var pendingLines = summary.pendingTasks.length
        ? summary.pendingTasks.slice(0, 6).map(function(t) {
            var when = t.date ? (t.date + (t.start ? ' ' + t.start + '-' + t.end : '')) : (en ? 'Pending' : 'ค้างทำ');
            return '- ' + t.name + ' (' + when + ')';
          }).join('\n')
        : (en ? '- All caught up!' : '- ไม่มีงานค้างเลย เยี่ยมมาก!');

      var freeText = summary.freeSlots.length
        ? summary.freeSlots.map(function(sl) {
            return minsToTime43(sl[0]) + '-' + minsToTime43(sl[1]);
          }).join(', ')
        : (en ? 'Full schedule today' : 'วันนี้ตารางค่อนข้างแน่น');

      if (en) {
        return [
          'Here is your schedule breakdown for today (' + summary.today + '), ' + uName + ':',
          '',
          '1. Today\'s Classes:',
          classLines,
          '',
          '2. Make-up Classes:',
          makeupLines,
          '',
          '3. Pending Tasks:',
          pendingLines,
          '',
          '4. Free Slots Today: ' + freeText,
          '💡 Best 1-hr study window: ' + summary.recommendedSlot + ' — want me to lock it into your schedule?'
        ].join('\n');
      }

      return [
        'จัดให้เลย ' + uName + '! นี่คือสรุปตารางและช่วงเวลาว่างวันนี้ (' + summary.today + '):',
        '',
        '1. วิชาเรียนวันนี้:',
        classLines,
        '',
        '2. คาบเรียนชดเชย:',
        makeupLines,
        '',
        '3. งานค้าง/ภารกิจ:',
        pendingLines,
        '',
        '4. ช่วงเวลาว่างวันนี้: ' + freeText,
        '💡 ช่วงอ่านหนังสือ 1 ชั่วโมงที่เหมาะสุดตอนนี้คือ ' + summary.recommendedSlot + ' กดปุ่มด้านล่างเพื่อลงตารางได้เลยนะ!'
      ].join('\n');
    }

    if (intent === 'stress') {
      if (en) {
        return [
          'Hey ' + uName + ', take a deep breath first — it is completely okay to feel tired or overwhelmed.',
          'You do not have to finish everything in one giant leap today. Try this small reset:',
          '1. Step away from your desk for 10 minutes, drink some water, and stretch.',
          '2. Pick just ONE tiny task that takes 15 minutes so you get a quick win.',
          '3. Talk to me anytime about what is stressing you out — I am right here in your corner!'
        ].join('\n');
      }
      return [
        'กอดๆ นะ ' + uName + ' พักหายใจลึกๆ ก่อนเลย ไม่แปลกเลยที่จะรู้สึกเหนื่อย ท้อ หรือหมดไฟในวันที่อะไรๆ มันประดังเข้ามา',
        'วันนี้ไม่ต้องฝืนทำให้เสร็จทั้งหมดก็ได้ ลองรีเซ็ตตัวเองแบบเบาๆ ดูนะ:',
        '1. ลุกออกจากโต๊ะไปดื่มน้ำเย็นๆ หรือยืดเส้นยืดสายสัก 10 นาทีก่อน',
        '2. เลือกทำอะไรที่เล็กที่สุดเพียงอย่างเดียวที่ใช้เวลาแค่ 15 นาที เพื่อเรียกความมั่นใจกลับมา',
        '3. มีเรื่องอะไรที่กดดันอยู่ระบายให้เราฟังได้เต็มที่เลยนะ เราอยู่ข้างๆ เสมอ!'
      ].join('\n');
    }

    if (intent === 'studytip') {
      if (en) {
        return [
          'Great question, ' + uName + '! If you want your brain to retain material without burning out, try these proven techniques:',
          '1. Pomodoro 25/5: Focus deeply for 25 minutes, then rest 5 minutes (no guilt during breaks!).',
          '2. Active Recall: Close your notes and try explaining the concept out loud as if teaching a friend.',
          '3. Feynman Technique: Break complex topics into simple everyday examples.',
          'Drop the topic or subject name you are studying, and we can break it down together!'
        ].join('\n');
      }
      return [
        'ได้เลย ' + uName + '! ถ้าอยากอ่านหนังสือให้จำแม่นแบบไม่ล้าสมอง ลองใช้สูตรนี้ดูนะ:',
        '1. Pomodoro 25/5: โฟกัสเต็มที่ 25 นาที แล้วพักเบรก 5 นาที (ตอนพักคือพักจริง ห้ามรู้สึกผิด!)',
        '2. Active Recall: ปิดชีทแล้วลองสรุปหรือพูดอธิบายออกมาเป็นภาษาของตัวเอง เหมือนกำลังติวให้เพื่อนฟัง',
        '3. Feynman Technique: แตกเรื่องยากๆ ให้กลายเป็นตัวอย่างง่ายๆ ในชีวิตประจำวัน',
        'ตอนนี้กำลังอ่านวิชาอะไรหรือติดหัวข้อไหนอยู่ พิมพ์มาได้เลย เดี๋ยวเราช่วยสรุปและติวให้!'
      ].join('\n');
    }

    if (intent === 'casual') {
      if (en) {
        return 'Hey ' + uName + '! Good to see you 😊 I am right here — whether you want to chat, vent about your day, get help understanding a tough lecture topic, or check your free time, just tell me what is on your mind!';
      }
      return 'ว่าไง ' + uName + '! อยู่ตรงนี้เสมอเลย 😊 วันนี้เป็นไงบ้าง เหนื่อยไหม หรืออยากเม้าท์เรื่องอะไร ปรึกษาปัญหาการเรียน หรือให้ช่วยติววิชาไหน ทักมาคุยได้ทุกเรื่องเลยนะ!';
    }

    if (en) {
      return 'I hear you, ' + uName + '! Tell me a bit more about what you are working on or thinking about — we can chat it through, break down a study topic together, or plan a realistic study block whenever you are ready.';
    }
    return 'รับทราบเลย ' + uName + '! เล่าให้ฟังเพิ่มเติมได้เลยนะ ไม่ว่าจะอยากปรึกษาเรื่องเรียน ให้ช่วยอธิบายเนื้อหาที่งงๆ คุยเล่นแก้เครียด หรือให้ช่วยดูเวลาว่างจัดตารางอ่านหนังสือ บอกมาได้เต็มที่เลย!';
  }

  // สร้างปุ่ม "+ ลงตารางอ่านหนังสือวันนี้ (HH:MM-HH:MM)" เฉพาะเมื่อคำตอบมีการแนะนำช่วงเวลา หรือผู้ใช้ถามเรื่องจัดตารางเรียน/อ่านหนังสือ
  function attachAddStudyButtonIfRelevant43(containerEl, answerText, intent, fallbackSlot) {
    if (!containerEl) return;
    var timeMatch = String(answerText || '').match(/(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})/);
    var shouldShow = Boolean(timeMatch) || intent === 'schedule';
    if (!shouldShow) return;

    var slotStr = timeMatch ? (timeMatch[1] + '-' + timeMatch[2]) : fallbackSlot;
    if (!slotStr) return;

    var parts = slotStr.split('-');
    var st = parts[0];
    var en = parts[1];
    if (!st || !en) return;

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary btn-sm';
    btn.style.cssText = 'display:block;margin-top:8px;';
    btn.textContent = isEn43()
      ? ('+ Add Today\'s Study (' + st + '-' + en + ')')
      : ('+ ลงตารางอ่านหนังสือวันนี้ (' + st + '-' + en + ')');

    btn.onclick = function() {
      if (typeof currentUser === 'undefined' || !currentUser) return;
      if (!Array.isArray(currentUser.items)) currentUser.items = [];
      var diffMins = timeToMins43(en) - timeToMins43(st);
      var hrs = Math.max(0.5, Number(((diffMins > 0 ? diffMins : 60) / 60).toFixed(1)));
      currentUser.items.push({
        id: 'ai_' + Date.now(),
        type: 'reading',
        name: isEn43() ? 'Study Session (AI Suggested)' : 'อ่านหนังสือ (AI จัดให้)',
        date: getTodayStr43(),
        start: st,
        end: en,
        hours: hrs,
        done: false
      });
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();
      btn.textContent = isEn43() ? '✓ Added to Schedule' : '✓ ลงตารางเรียบร้อย';
      btn.disabled = true;
    };

    containerEl.appendChild(btn);
  }

  // สร้าง System Instruction ที่เป็นกันเอง มีอารมณ์ขัน และอ้างอิงตารางเฉพาะเมื่อถูกถาม
  function buildSystemInstruction43(intent, summary) {
    var en = isEn43();
    var uName = (typeof currentUser !== 'undefined' && currentUser && currentUser.name) ? currentUser.name : (en ? 'Student' : 'เพื่อน');
    var baseRole = en
      ? [
          'You are LifeFlow AI — a close friend, empathetic study counselor, knowledgeable tutor, and personal discipline coach for ' + uName + '.',
          'Tone & Personality: Warm, conversational, supportive, with a light touch of humor. Listen carefully and encourage the user whenever they feel stressed, tired, or burned out. Explain academic concepts clearly and share practical study techniques when asked.',
          'Important Rule: Do NOT force or dump schedule/timetable data into casual chats, emotional support, or general tutoring answers.',
          'Only reference schedule details if the user specifically asks about their classes, free time, pending tasks, or study scheduling.',
          'If and only if you recommend a study time slot, format the time range strictly as HH:MM-HH:MM (for example ' + summary.recommendedSlot + ').'
        ].join(' ')
      : [
          'คุณคือ LifeFlow AI — เพื่อนสนิท ที่ปรึกษาปัญหาการเรียน ติวเตอร์ที่เก่งและใจดี และโค้ชวินัยส่วนตัวของ ' + uName,
          'บุคลิกและน้ำเสียง: พูดคุยเป็นกันเอง อบอุ่น มีอารมณ์ขันเล็กๆ ไม่แข็งทื่อเหมือนหุ่นยนต์ รับฟังและให้กำลังใจอย่างจริงใจเวลาผู้ใช้เครียด ท้อ เหนื่อย หรือหมดไฟในการเรียน รวมถึงช่วยอธิบายบทเรียน ติวเนื้อหา และแนะนำเทคนิคการอ่านหนังสือได้ทุกเรื่อง',
          'กฎสำคัญ: ห้ามยัดเยียดข้อมูลตารางเรียน งานค้าง หรือเวลาว่างลงในทุกคำตอบ ถ้าผู้ใช้แค่คุยเล่น ปรึกษาปัญหาชีวิต/การเรียน หรือให้ช่วยติวเนื้อหา ให้ตอบโต้ตามบริบทนั้นอย่างเป็นธรรมชาติโดยไม่ต้องพูดถึงตารางเรียน',
          'ให้นำข้อมูลตารางเรียนและเวลาว่างมาอ้างอิง เฉพาะตอนที่ผู้ใช้ถามเรื่องตารางเรียน เวลาว่าง งานค้าง หรือขอให้ช่วยจัดเวลาอ่านหนังสือเท่านั้น',
          'และเฉพาะกรณีที่แนะนำช่วงเวลาอ่านหนังสือ/ทำงาน ให้ระบุช่วงเวลาเป็นรูปแบบ HH:MM-HH:MM เสมอ (เช่น ' + summary.recommendedSlot + ')'
        ].join(' ');

    if (intent === 'schedule') {
      var freeStr = summary.freeSlots.map(function(sl) {
        return minsToTime43(sl[0]) + '-' + minsToTime43(sl[1]);
      }).join(', ') || (en ? 'None' : 'ไม่มี');
      var classStr = summary.todayClasses.map(function(c) {
        return c.name + (c.room ? ' [' + c.room + ']' : '') + ' (' + c.start + '-' + c.end + ')';
      }).join('; ') || (en ? 'None' : 'ไม่มี');
      var makeupStr = summary.todayMakeups.map(function(m) {
        return m.name + ' (' + m.start + '-' + m.end + ')';
      }).join('; ') || (en ? 'None' : 'ไม่มี');
      var pendingStr = summary.pendingTasks.map(function(t) {
        return t.name + ' (' + (t.date || (en ? 'Pending' : 'ค้างทำ')) + ')';
      }).join('; ') || (en ? 'None' : 'ไม่มี');

      var scheduleContext = en
        ? (' [User Schedule Context for Today ' + summary.today + ': Classes = ' + classStr + '; Make-up = ' + makeupStr + '; Pending Tasks = ' + pendingStr + '; Free Slots = ' + freeStr + '; Suggested 1-hr Slot = ' + summary.recommendedSlot + ']')
        : (' [ข้อมูลตารางของผู้ใช้วันนี้ ' + summary.today + ': วิชาเรียน = ' + classStr + '; เรียนชดเชย = ' + makeupStr + '; งานค้าง = ' + pendingStr + '; เวลาว่างวันนี้ = ' + freeStr + '; ช่วงอ่านหนังสือ 1 ชม. ที่แนะนำ = ' + summary.recommendedSlot + ']');

      return baseRole + scheduleContext;
    }

    return baseRole;
  }

  // ยิง POST ไปที่ Gemini REST API พร้อม Multi-Turn Contents และส่งคีย์ผ่าน ?key= ใน URL เพียงทางเดียว
  async function callGeminiMultiTurn43(apiKey, systemInstruction, historyTurns) {
    var encodedKey = encodeURIComponent(apiKey);
    var contentsPayload = historyTurns.map(function(turn) {
      return {
        role: turn.role === 'model' ? 'model' : 'user',
        parts: [{ text: turn.text }]
      };
    });

    var bodyPayload = JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }]
      },
      contents: contentsPayload
    });

    for (var i = 0; i < GEMINI_MODELS_43.length; i++) {
      var model = GEMINI_MODELS_43[i];
      var endpointUrl = GEMINI_BASE_URL_43 + '/' + model + ':generateContent?key=' + encodedKey;
      try {
        var res = await fetchWithTimeout43(
          endpointUrl,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: bodyPayload
          },
          9000
        );
        if (!res || !res.ok) continue;
        var data = await res.json();
        var text = data &&
          data.candidates &&
          data.candidates[0] &&
          data.candidates[0].content &&
          data.candidates[0].content.parts &&
          data.candidates[0].content.parts[0] &&
          data.candidates[0].content.parts[0].text;
        if (text && String(text).trim()) {
          return String(text).trim();
        }
      } catch (e) {
        // ลองโมเดลถัดไป หรือสลับไป Conversational Local Fallback
      }
    }
    return '';
  }

  // Override เฉพาะ window.sendChat
  window.sendChat = async function(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();

    var input = document.getElementById('chatInput');
    var box = document.getElementById('chatMsgs');
    if (!input || !box) return;

    var q = String(input.value || '').trim();
    if (!q) return;
    input.value = '';

    var userDiv = document.createElement('div');
    userDiv.className = 'msg-user';
    userDiv.textContent = q;
    box.appendChild(userDiv);

    var msgId = 'ai43_' + Date.now();
    var aiDiv = document.createElement('div');
    aiDiv.className = 'msg-ai';
    aiDiv.id = msgId;
    aiDiv.textContent = isEn43() ? 'Thinking...' : 'กำลังคิดคำตอบ...';
    box.appendChild(aiDiv);
    box.scrollTop = box.scrollHeight;

    // บันทึกข้อความผู้ใช้ลงใน Multi-Turn Memory (สูงสุด 10 ข้อความล่าสุด)
    pushHistory43('user', q);

    var intent = detectIntent43(q);
    var summary = analyzeScheduleData43();
    var systemInstruction = buildSystemInstruction43(intent, summary);
    var finalAnswer = '';

    try {
      var apiKey = await resolveApiKey43();
      if (apiKey) {
        if (apiKey.indexOf('sk-or-') === 0) {
          var orUrl = ['https:/', 'openrouter.ai', 'api', 'v1', 'chat', 'completions'].join('/');
          var orMessages = [{ role: 'system', content: systemInstruction }].concat(
            _chatHistory43.map(function(t) {
              return { role: t.role === 'model' ? 'assistant' : 'user', content: t.text };
            })
          );
          var orRes = await fetchWithTimeout43(
            orUrl,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + apiKey
              },
              body: JSON.stringify({
                model: 'openrouter/free',
                messages: orMessages
              })
            },
            9000
          );
          if (orRes && orRes.ok) {
            var orData = await orRes.json();
            finalAnswer = (orData && orData.choices && orData.choices[0] && orData.choices[0].message && orData.choices[0].message.content) || '';
          }
        } else if (apiKey.indexOf('gsk_') === 0) {
          var grqUrl = ['https:/', 'api.groq.com', 'openai', 'v1', 'chat', 'completions'].join('/');
          var grqMessages = [{ role: 'system', content: systemInstruction }].concat(
            _chatHistory43.map(function(t) {
              return { role: t.role === 'model' ? 'assistant' : 'user', content: t.text };
            })
          );
          var grqRes = await fetchWithTimeout43(
            grqUrl,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + apiKey
              },
              body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: grqMessages
              })
            },
            9000
          );
          if (grqRes && grqRes.ok) {
            var grqData = await grqRes.json();
            finalAnswer = (grqData && grqData.choices && grqData.choices[0] && grqData.choices[0].message && grqData.choices[0].message.content) || '';
          }
        } else {
          finalAnswer = await callGeminiMultiTurn43(apiKey, systemInstruction, _chatHistory43);
        }
      }
    } catch (err) {
      finalAnswer = '';
    }

    // หากเชื่อมต่อ API ไม่สำเร็จหรือหมดเวลา ให้สลับไปใช้ Conversational Local Fallback ทันทีโดยไม่แสดง Error
    if (!finalAnswer || !String(finalAnswer).trim()) {
      finalAnswer = buildConversationalLocalFallback43(q, intent, summary);
    }

    finalAnswer = String(finalAnswer).trim();
    // บันทึกคำตอบของ AI ลงใน Multi-Turn Memory เพื่อใช้ต่อยอดในรอบถัดไป
    pushHistory43('model', finalAnswer);

    var targetEl = document.getElementById(msgId) || aiDiv;
    targetEl.style.whiteSpace = 'pre-line';
    targetEl.textContent = finalAnswer;
    attachAddStudyButtonIfRelevant43(targetEl, finalAnswer, intent, summary.recommendedSlot);
    box.scrollTop = box.scrollHeight;
  };
})();
/* === 44. REAL AI CONVERSATION FIX (AQ-KEY HEADER & VERTEX EXPRESS SUPPORT) === */
(function initRealAiConversationFix44() {
  const MAX_HISTORY_44 = 12;
  const FETCH_TIMEOUT_MS_44 = 10000;
  const chatHistory44 = [];

  function getLang44() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en' ? 'en' : 'th';
    }
    if (typeof currentUser !== 'undefined' && currentUser && currentUser.settings && currentUser.settings.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en' ? 'en' : 'th';
    }
    return 'th';
  }

  function t44(thText, enText) {
    return getLang44() === 'en' ? enText : thText;
  }

  function buildUrl44(parts, queryStr) {
    const cleanParts = parts.map(function(p, idx) {
      const s = String(p || '');
      return idx === 0 ? s.replace(/\/+$/, '') : s.replace(/^\/+|\/+$/g, '');
    });
    const base = ['https:/'].concat(cleanParts).join('/');
    return queryStr ? (base + '?' + queryStr) : base;
  }

  async function fetchWithTimeout44(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(function() {
      controller.abort();
    }, timeoutMs || FETCH_TIMEOUT_MS_44);

    try {
      const opts = Object.assign({}, options || {}, { signal: controller.signal });
      return await fetch(url, opts);
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new Error(t44('หมดเวลาการเชื่อมต่อ (Timeout 10 วินาที)', 'Connection timed out (10s)'));
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function resolveGeminiApiKey44() {
    const localKey = (
      typeof currentUser !== 'undefined' &&
      currentUser &&
      currentUser.settings &&
      typeof currentUser.settings.apiKey === 'string'
    ) ? currentUser.settings.apiKey.trim() : '';

    if (localKey) {
      return { key: localKey, source: 'local', error: null };
    }

    const fbUrl = buildUrl44([
      'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app',
      'systemConfig',
      'geminiApiKey.json'
    ]);

    try {
      const res = await fetchWithTimeout44(fbUrl, { method: 'GET' }, FETCH_TIMEOUT_MS_44);
      if (!res.ok) {
        let fbErrDetail = '';
        try {
          const errJson = await res.json();
          fbErrDetail = (errJson && errJson.error) ? (' - ' + errJson.error) : '';
        } catch (e) {}
        return {
          key: '',
          source: 'firebase',
          error: 'Firebase HTTP ' + res.status + fbErrDetail
        };
      }
      const data = await res.json();
      const cloudKey = typeof data === 'string'
        ? data.trim()
        : (data && typeof data.apiKey === 'string' ? data.apiKey.trim() : '');

      if (!cloudKey) {
        return {
          key: '',
          source: 'firebase',
          error: t44(
            'ไม่พบค่า API Key ใน /systemConfig/geminiApiKey และยังไม่ได้กรอกคีย์ในหน้าตั้งค่า',
            'No API Key found in /systemConfig/geminiApiKey and no local key configured'
          )
        };
      }
      return { key: cloudKey, source: 'firebase', error: null };
    } catch (err) {
      return {
        key: '',
        source: 'firebase',
        error: 'Firebase Fetch Error: ' + (err && err.message ? err.message : String(err))
      };
    }
  }

  function isScheduleOrStudyTimeQuery44(questionText) {
    const q = String(questionText || '').toLowerCase();
    const keywords = [
      'ตาราง', 'คาบ', 'วิชาเรียน', 'เข้าเรียน', 'ขาดเรียน', 'เวลาว่าง',
      'จัดเวลา', 'อ่านหนังสือ', 'ติว', 'อ่านสอบ', 'สอบ', 'การบ้าน', 'งานค้าง',
      'วันนี้เรียน', 'พรุ่งนี้เรียน', 'เลิกเรียน', 'กี่โมง', 'จัดตาราง',
      'schedule', 'timetable', 'class', 'free time', 'study plan', 'exam', 'homework', 'assignment', 'slot'
    ];
    return keywords.some(function(kw) {
      return q.indexOf(kw) !== -1;
    });
  }

  function buildScheduleContext44() {
    if (typeof currentUser === 'undefined' || !currentUser) return '';
    const today = typeof window.todayStr === 'function' ? window.todayStr() : '';
    const dow = new Date().getDay();
    const items = Array.isArray(currentUser.items) ? currentUser.items : [];

    let freeToday = '';
    if (typeof window.getFreeSlotsForDate === 'function' && typeof window.minsToTime === 'function' && today) {
      try {
        freeToday = window.getFreeSlotsForDate(today).map(function(slot) {
          return window.minsToTime(slot[0]) + '-' + window.minsToTime(slot[1]);
        }).join(', ');
      } catch (e) {}
    }

    const dayLabelsTh = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
    const dayLabelsEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const isEn = getLang44() === 'en';

    const classesList = items.filter(function(i) {
      return i && i.type === 'class';
    }).map(function(c) {
      const dIdx = Number(c.day);
      const dName = isEn ? (dayLabelsEn[dIdx] || '') : (dayLabelsTh[dIdx] || '');
      const todayMark = dIdx === dow ? (isEn ? ' [TODAY]' : ' [วันนี้]') : '';
      const roomSec = [c.room ? ('ห้อง ' + c.room) : '', c.sec ? ('Sec ' + c.sec) : ''].filter(Boolean).join(' ');
      return (c.code ? ('[' + c.code + '] ') : '') + c.name + ' (' + dName + todayMark + ' ' + c.start + '-' + c.end + (roomSec ? (', ' + roomSec) : '') + ')';
    }).join('; ');

    const pendingTasks = items.filter(function(i) {
      return i && i.type !== 'class' && !i.done;
    }).map(function(t) {
      return t.name + ' (' + (t.date || today) + ' ' + (t.start || '') + '-' + (t.end || '') + ')';
    }).join('; ');

    return [
      'ข้อมูลตารางเรียนและงานของผู้ใช้ (อ้างอิงเฉพาะตามที่ถาม):',
      '- ชื่อผู้ใช้: ' + (currentUser.name || 'User'),
      '- เวลาว่างวันนี้ (' + today + '): ' + (freeToday || 'ไม่มีข้อมูลเวลาว่าง'),
      '- รายวิชาเรียนทั้งหมด: ' + (classesList || 'ยังไม่มีรายวิชาในตาราง'),
      '- งาน/กิจกรรมที่ยังไม่เสร็จ: ' + (pendingTasks || 'ไม่มีงานค้าง')
    ].join('\n');
  }

  function buildSystemInstruction44(includeSchedule) {
    const lang = getLang44();
    const userName = (typeof currentUser !== 'undefined' && currentUser && currentUser.name) ? currentUser.name : '';
    const basePersona = lang === 'en'
      ? (
        'You are a smart, witty, warm, and supportive best friend as well as a top-tier personal tutor' +
        (userName ? (' for ' + userName) : '') + '. ' +
        'Talk naturally like a real human friend—never sound like a rigid robot or generic template. ' +
        'You can chat casually, recommend food/cafes, give thoughtful life/relationship/stress advice, comfort the user when overwhelmed, and explain academic concepts clearly with practical examples. ' +
        'IMPORTANT RULE: Do NOT bring up class schedules, study timers, or homework unless the user explicitly asks about their schedule, free time, or study planning. ' +
        'Only when the user asks to plan study/reading time, suggest concrete time slots formatted strictly as HH:MM-HH:MM (24-hour format).'
      )
      : (
        'คุณคือ "เพื่อนสนิทที่คุยสนุก ฉลาด เป็นกันเอง อบอุ่น และเป็นติวเตอร์ที่เก่งมาก"' +
        (userName ? (' ของ ' + userName) : '') + ' ' +
        'คุยโต้ตอบให้เป็นธรรมชาติเหมือนคนคุยกันจริงๆ ใช้ภาษาที่เป็นกันเอง ลื่นไหล มีอารมณ์ขันเล็กน้อย ไม่พูดแบบหุ่นยนต์หรือข้อความสำเร็จรูป ' +
        'คุณสามารถคุยเล่น แนะนำของกิน ปรึกษาปัญหาชีวิต ปลอบใจเวลาเครียดหรือเหนื่อยล้า และอธิบายเนื้อหาวิชาเรียนหรือโจทย์ยากๆ ให้เข้าใจง่ายได้ทุกเรื่อง ' +
        'กฎสำคัญ: ห้ามยัดเยียดพูดเรื่องตารางเรียน การอ่านหนังสือ หรือการบ้านเด็ดขาด หากผู้ใช้ไม่ได้ถามเรื่องเหล่านี้ ' +
        'และเฉพาะตอนที่ผู้ใช้ขอให้จัดเวลาอ่านหนังสือหรือจัดตารางเท่านั้น ให้ระบุช่วงเวลาแนะนำเป็นรูปแบบ HH:MM-HH:MM (เช่น 19:30-21:00) เพื่อให้ระบบสร้างปุ่มลงตารางได้'
      );

    if (!includeSchedule) {
      return basePersona;
    }

    const scheduleData = buildScheduleContext44();
    return basePersona + '\n\n' + scheduleData;
  }

  function buildGeminiContents44() {
    return chatHistory44.slice(-MAX_HISTORY_44).map(function(turn) {
      return {
        role: turn.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(turn.text || '') }]
      };
    });
  }

  function extractGeminiError44(status, rawText) {
    let parsedMsg = '';
    try {
      const obj = JSON.parse(rawText);
      if (obj && obj.error && obj.error.message) {
        parsedMsg = obj.error.message;
      } else if (Array.isArray(obj) && obj[0] && obj[0].error && obj[0].error.message) {
        parsedMsg = obj[0].error.message;
      }
    } catch (e) {}
    const detail = parsedMsg || String(rawText || '').slice(0, 220).trim();
    return 'HTTP ' + status + (detail ? (' — ' + detail) : '');
  }

  async function callGeminiEndpoint44(url, headers, payload) {
    const res = await fetchWithTimeout44(url, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(payload)
    }, FETCH_TIMEOUT_MS_44);

    const rawText = await res.text();
    if (!res.ok) {
      return {
        ok: false,
        error: extractGeminiError44(res.status, rawText)
      };
    }

    let data = null;
    try {
      data = JSON.parse(rawText);
    } catch (e) {
      return {
        ok: false,
        error: t44('รูปแบบข้อมูลตอบกลับไม่ใช่ JSON ที่ถูกต้อง', 'Invalid JSON response from Gemini')
      };
    }

    const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
    const replyText = Array.isArray(parts)
      ? parts.map(function(p) { return p && p.text ? p.text : ''; }).join('').trim()
      : '';

    if (!replyText) {
      const finishReason = data && data.candidates && data.candidates[0] && data.candidates[0].finishReason;
      return {
        ok: false,
        error: t44(
          'Gemini ไม่ส่งข้อความตอบกลับ' + (finishReason ? (' (สาเหตุ: ' + finishReason + ')') : ''),
          'Empty response from Gemini' + (finishReason ? (' (reason: ' + finishReason + ')') : '')
        )
      };
    }

    return { ok: true, text: replyText };
  }

  async function requestGeminiReply44(apiKey, sysInstruction, contents) {
    const payload = {
      systemInstruction: {
        parts: [{ text: sysInstruction }]
      },
      contents: contents,
      generationConfig: {
        temperature: 0.85,
        topP: 0.95,
        maxOutputTokens: 1024
      }
    };

    const models = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest'];
    const attemptErrors = [];

    if (apiKey.indexOf('AQ.') === 0) {
      // 1) ยิงผ่าน Header 'x-goog-api-key' ไปยัง generativelanguage.googleapis.com (ห้ามใส่ ?key= ใน URL)
      for (let i = 0; i < models.length; i++) {
        const model = models[i];
        const glUrl = buildUrl44([
          'generativelanguage.googleapis.com',
          'v1beta',
          'models',
          model + ':generateContent'
        ]);
        try {
          const r1 = await callGeminiEndpoint44(glUrl, {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          }, payload);
          if (r1.ok) return r1;
          attemptErrors.push('[GL Header ' + model + '] ' + r1.error);
        } catch (err) {
          attemptErrors.push('[GL Header ' + model + '] ' + (err && err.message ? err.message : String(err)));
        }
      }

      // 2) สำรอง: ยิงไปยัง Vertex AI Express (aiplatform.googleapis.com) พร้อม ?key=
      for (let j = 0; j < models.length; j++) {
        const vModel = models[j];
        const vxUrl = buildUrl44([
          'aiplatform.googleapis.com',
          'v1',
          'publishers',
          'google',
          'models',
          vModel + ':generateContent'
        ], 'key=' + encodeURIComponent(apiKey));
        try {
          const r2 = await callGeminiEndpoint44(vxUrl, {
            'Content-Type': 'application/json'
          }, payload);
          if (r2.ok) return r2;
          attemptErrors.push('[Vertex Express ' + vModel + '] ' + r2.error);
        } catch (err) {
          attemptErrors.push('[Vertex Express ' + vModel + '] ' + (err && err.message ? err.message : String(err)));
        }
      }

      return {
        ok: false,
        error: attemptErrors.join(' | ')
      };
    }

    // กรณีคีย์ปกติ (AIzaSy... หรือคีย์ Gemini ทั่วไป)
    for (let k = 0; k < models.length; k++) {
      const stdModel = models[k];
      const stdUrl = buildUrl44([
        'generativelanguage.googleapis.com',
        'v1beta',
        'models',
        stdModel + ':generateContent'
      ], 'key=' + encodeURIComponent(apiKey));

      try {
        const rStd = await callGeminiEndpoint44(stdUrl, {
          'Content-Type': 'application/json'
        }, payload);
        if (rStd.ok) return rStd;
        attemptErrors.push('[' + stdModel + '] ' + rStd.error);
      } catch (err) {
        attemptErrors.push('[' + stdModel + '] ' + (err && err.message ? err.message : String(err)));
      }
    }

    return {
      ok: false,
      error: attemptErrors.join(' | ')
    };
  }

  function appendScheduleActionButton44(containerEl, answerText) {
    const match = String(answerText || '').match(/\b([01]?\d|2[0-3]):([0-5]\d)\s*-\s*([01]?\d|2[0-3]):([0-5]\d)\b/);
    if (!match || !containerEl) return;

    const st = String(match[1]).padStart(2, '0') + ':' + match[2];
    const en = String(match[3]).padStart(2, '0') + ':' + match[4];

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary btn-sm';
    btn.style.cssText = 'display:block;margin-top:8px;';
    btn.textContent = t44(
      '+ ลงตารางอ่านหนังสือวันนี้ (' + st + '-' + en + ')',
      '+ Add to Today\'s Study Schedule (' + st + '-' + en + ')'
    );

    btn.onclick = function() {
      if (typeof currentUser === 'undefined' || !currentUser) return;
      if (!Array.isArray(currentUser.items)) currentUser.items = [];
      const sMins = typeof window.timeToMins === 'function' ? window.timeToMins(st) : 0;
      const eMins = typeof window.timeToMins === 'function' ? window.timeToMins(en) : 0;
      const hrs = Math.max(0.5, Number(((eMins - sMins) / 60).toFixed(1)));
      const today = typeof window.todayStr === 'function' ? window.todayStr() : '';

      currentUser.items.push({
        id: 'ai_' + Date.now(),
        type: 'reading',
        name: t44('อ่านหนังสือ (AI จัดให้)', 'Study Session (AI Suggested)'),
        date: today,
        start: st,
        end: en,
        hours: hrs,
        done: false
      });

      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();
      btn.textContent = t44('✓ ลงตารางเรียบร้อย', '✓ Added to Schedule');
      btn.disabled = true;
    };

    containerEl.appendChild(btn);
  }

  function renderRealErrorBox44(containerEl, titleText, detailText) {
    if (!containerEl) return;
    containerEl.textContent = '';

    const mainLine = document.createElement('div');
    mainLine.style.cssText = 'font-weight:700;color:#fca5a5;margin-bottom:4px;';
    mainLine.textContent = titleText;

    const reasonLine = document.createElement('div');
    reasonLine.style.cssText = 'font-size:11.5px;color:#fecaca;background:rgba(239,68,68,0.14);border:1px solid rgba(239,68,68,0.45);border-radius:8px;padding:7px 9px;word-break:break-word;line-height:1.45;';
    reasonLine.textContent = t44('สาเหตุจริง: ', 'Actual Error: ') + detailText;

    containerEl.appendChild(mainLine);
    containerEl.appendChild(reasonLine);
  }

  window.sendChat = async function(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();

    const input = document.getElementById('chatInput');
    const box = document.getElementById('chatMsgs');
    if (!input || !box) return;

    const q = input.value.trim();
    if (!q) return;
    input.value = '';

    const userBubble = document.createElement('div');
    userBubble.className = 'msg-user';
    userBubble.textContent = q;
    box.appendChild(userBubble);

    const msgId = 'ai_' + Date.now();
    const aiBubble = document.createElement('div');
    aiBubble.className = 'msg-ai';
    aiBubble.id = msgId;
    aiBubble.textContent = t44('กำลังคิดคำตอบ...', 'Thinking...');
    box.appendChild(aiBubble);
    box.scrollTop = box.scrollHeight;

    // เก็บประวัติฝั่งผู้ใช้ (จำสูงสุด 12 ข้อความล่าสุด)
    chatHistory44.push({ role: 'user', text: q });
    while (chatHistory44.length > MAX_HISTORY_44) {
      chatHistory44.shift();
    }

    const keyResult = await resolveGeminiApiKey44();
    if (!keyResult.key) {
      chatHistory44.pop();
      renderRealErrorBox44(
        aiBubble,
        t44('ไม่สามารถเชื่อมต่อ AI ได้ (ไม่พบหรือดึง API Key ไม่สำเร็จ)', 'Unable to connect to AI (API Key retrieval failed)'),
        keyResult.error || 'Unknown API Key Error'
      );
      box.scrollTop = box.scrollHeight;
      return;
    }

    const needSchedule = isScheduleOrStudyTimeQuery44(q);
    const sysInstruction = buildSystemInstruction44(needSchedule);
    const contents = buildGeminiContents44();

    try {
      const replyResult = await requestGeminiReply44(keyResult.key, sysInstruction, contents);
      if (!replyResult.ok) {
        chatHistory44.pop();
        renderRealErrorBox44(
          aiBubble,
          t44('เชื่อมต่อ Gemini API ไม่สำเร็จ', 'Gemini API Request Failed'),
          replyResult.error || 'Unknown Gemini API Error'
        );
        box.scrollTop = box.scrollHeight;
        return;
      }

      const ans = replyResult.text;
      chatHistory44.push({ role: 'model', text: ans });
      while (chatHistory44.length > MAX_HISTORY_44) {
        chatHistory44.shift();
      }

      aiBubble.textContent = ans;
      appendScheduleActionButton44(aiBubble, ans);
    } catch (err) {
      chatHistory44.pop();
      renderRealErrorBox44(
        aiBubble,
        t44('เกิดข้อผิดพลาดในการเชื่อมต่อเครือข่าย', 'Network Connection Error'),
        err && err.message ? err.message : String(err)
      );
    }

    box.scrollTop = box.scrollHeight;
  };
})();
/* === 45. GEMINI 3.5 / 3.8 FLASH MODEL UPDATE & 503 RETRY === */
(function initGeminiModelUpdate45() {
  const MAX_HISTORY_45 = 12;
  const FETCH_TIMEOUT_MS_45 = 12000;
  const chatHistory45 = [];

  function getLang45() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en' ? 'en' : 'th';
    }
    if (typeof currentUser !== 'undefined' && currentUser && currentUser.settings && currentUser.settings.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en' ? 'en' : 'th';
    }
    return 'th';
  }

  function t45(thText, enText) {
    return getLang45() === 'en' ? enText : thText;
  }

  function buildUrl45(parts, queryStr) {
    const cleanParts = parts.map(function(p, idx) {
      const s = String(p || '');
      return idx === 0 ? s.replace(/\/+$/, '') : s.replace(/^\/+|\/+$/g, '');
    });
    const base = ['https:/'].concat(cleanParts).join('/');
    return queryStr ? (base + '?' + queryStr) : base;
  }

  function sleep45(ms) {
    return new Promise(function(resolve) {
      setTimeout(resolve, ms);
    });
  }

  async function fetchWithTimeout45(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(function() {
      controller.abort();
    }, timeoutMs || FETCH_TIMEOUT_MS_45);

    try {
      const opts = Object.assign({}, options || {}, { signal: controller.signal });
      return await fetch(url, opts);
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new Error(t45('หมดเวลาการเชื่อมต่อ (Timeout 12 วินาที)', 'Connection timed out (12s)'));
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function resolveGeminiApiKey45() {
    const localKey = (
      typeof currentUser !== 'undefined' &&
      currentUser &&
      currentUser.settings &&
      typeof currentUser.settings.apiKey === 'string'
    ) ? currentUser.settings.apiKey.trim() : '';

    if (localKey) {
      return { key: localKey, error: null };
    }

    const fbUrl = buildUrl45([
      'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app',
      'systemConfig',
      'geminiApiKey.json'
    ]);

    try {
      const res = await fetchWithTimeout45(fbUrl, { method: 'GET' }, FETCH_TIMEOUT_MS_45);
      if (!res.ok) {
        let fbErrDetail = '';
        try {
          const errJson = await res.json();
          fbErrDetail = (errJson && errJson.error) ? (' - ' + errJson.error) : '';
        } catch (e) {}
        return { key: '', error: 'Firebase HTTP ' + res.status + fbErrDetail };
      }
      const data = await res.json();
      const cloudKey = typeof data === 'string'
        ? data.trim()
        : (data && typeof data.apiKey === 'string' ? data.apiKey.trim() : '');

      if (!cloudKey) {
        return {
          key: '',
          error: t45(
            'ไม่พบค่า API Key ใน /systemConfig/geminiApiKey และยังไม่ได้กรอกคีย์ในหน้าตั้งค่า',
            'No API Key found in /systemConfig/geminiApiKey and no local key configured'
          )
        };
      }
      return { key: cloudKey, error: null };
    } catch (err) {
      return {
        key: '',
        error: 'Firebase Fetch Error: ' + (err && err.message ? err.message : String(err))
      };
    }
  }

  function isScheduleOrStudyTimeQuery45(questionText) {
    const q = String(questionText || '').toLowerCase();
    const keywords = [
      'ตาราง', 'คาบ', 'วิชาเรียน', 'เข้าเรียน', 'ขาดเรียน', 'เวลาว่าง',
      'จัดเวลา', 'อ่านหนังสือ', 'ติว', 'อ่านสอบ', 'สอบ', 'การบ้าน', 'งานค้าง',
      'วันนี้เรียน', 'พรุ่งนี้เรียน', 'เลิกเรียน', 'กี่โมง', 'จัดตาราง',
      'schedule', 'timetable', 'class', 'free time', 'study plan', 'exam', 'homework', 'assignment', 'slot'
    ];
    return keywords.some(function(kw) {
      return q.indexOf(kw) !== -1;
    });
  }

  function buildScheduleContext45() {
    if (typeof currentUser === 'undefined' || !currentUser) return '';
    const today = typeof window.todayStr === 'function' ? window.todayStr() : '';
    const dow = new Date().getDay();
    const items = Array.isArray(currentUser.items) ? currentUser.items : [];

    let freeToday = '';
    if (typeof window.getFreeSlotsForDate === 'function' && typeof window.minsToTime === 'function' && today) {
      try {
        freeToday = window.getFreeSlotsForDate(today).map(function(slot) {
          return window.minsToTime(slot[0]) + '-' + window.minsToTime(slot[1]);
        }).join(', ');
      } catch (e) {}
    }

    const dayLabelsTh = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
    const dayLabelsEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const isEn = getLang45() === 'en';

    const classesList = items.filter(function(i) {
      return i && i.type === 'class';
    }).map(function(c) {
      const dIdx = Number(c.day);
      const dName = isEn ? (dayLabelsEn[dIdx] || '') : (dayLabelsTh[dIdx] || '');
      const todayMark = dIdx === dow ? (isEn ? ' [TODAY]' : ' [วันนี้]') : '';
      const roomSec = [c.room ? ('ห้อง ' + c.room) : '', c.sec ? ('Sec ' + c.sec) : ''].filter(Boolean).join(' ');
      return (c.code ? ('[' + c.code + '] ') : '') + c.name + ' (' + dName + todayMark + ' ' + c.start + '-' + c.end + (roomSec ? (', ' + roomSec) : '') + ')';
    }).join('; ');

    const pendingTasks = items.filter(function(i) {
      return i && i.type !== 'class' && !i.done;
    }).map(function(t) {
      return t.name + ' (' + (t.date || today) + ' ' + (t.start || '') + '-' + (t.end || '') + ')';
    }).join('; ');

    return [
      'ข้อมูลตารางเรียนและงานของผู้ใช้ (อ้างอิงเฉพาะตามที่ถาม):',
      '- ชื่อผู้ใช้: ' + (currentUser.name || 'User'),
      '- เวลาว่างวันนี้ (' + today + '): ' + (freeToday || 'ไม่มีข้อมูลเวลาว่าง'),
      '- รายวิชาเรียนทั้งหมด: ' + (classesList || 'ยังไม่มีรายวิชาในตาราง'),
      '- งาน/กิจกรรมที่ยังไม่เสร็จ: ' + (pendingTasks || 'ไม่มีงานค้าง')
    ].join('\n');
  }

  function buildSystemInstruction45(includeSchedule) {
    const lang = getLang45();
    const userName = (typeof currentUser !== 'undefined' && currentUser && currentUser.name) ? currentUser.name : '';
    const basePersona = lang === 'en'
      ? (
        'You are a smart, witty, warm, and supportive best friend as well as a top-tier personal tutor' +
        (userName ? (' for ' + userName) : '') + '. ' +
        'Talk naturally like a real human friend—never sound like a rigid robot or generic template. ' +
        'You can chat casually, recommend food/cafes, give thoughtful life/relationship/stress advice, comfort the user when overwhelmed, and explain academic concepts clearly with practical examples. ' +
        'IMPORTANT RULE: Do NOT bring up class schedules, study timers, or homework unless the user explicitly asks about their schedule, free time, or study planning. ' +
        'Only when the user asks to plan study/reading time, suggest concrete time slots formatted strictly as HH:MM-HH:MM (24-hour format).'
      )
      : (
        'คุณคือ "เพื่อนสนิทที่คุยสนุก ฉลาด เป็นกันเอง อบอุ่น และเป็นติวเตอร์ที่เก่งมาก"' +
        (userName ? (' ของ ' + userName) : '') + ' ' +
        'คุยโต้ตอบให้เป็นธรรมชาติเหมือนคนคุยกันจริงๆ ใช้ภาษาที่เป็นกันเอง ลื่นไหล มีอารมณ์ขันเล็กน้อย ไม่พูดแบบหุ่นยนต์หรือข้อความสำเร็จรูป ' +
        'คุณสามารถคุยเล่น แนะนำของกิน ปรึกษาปัญหาชีวิต ปลอบใจเวลาเครียดหรือเหนื่อยล้า และอธิบายเนื้อหาวิชาเรียนหรือโจทย์ยากๆ ให้เข้าใจง่ายได้ทุกเรื่อง ' +
        'กฎสำคัญ: ห้ามยัดเยียดพูดเรื่องตารางเรียน การอ่านหนังสือ หรือการบ้านเด็ดขาด หากผู้ใช้ไม่ได้ถามเรื่องเหล่านี้ ' +
        'และเฉพาะตอนที่ผู้ใช้ขอให้จัดเวลาอ่านหนังสือหรือจัดตารางเท่านั้น ให้ระบุช่วงเวลาแนะนำเป็นรูปแบบ HH:MM-HH:MM (เช่น 19:30-21:00) เพื่อให้ระบบสร้างปุ่มลงตารางได้'
      );

    return includeSchedule ? (basePersona + '\n\n' + buildScheduleContext45()) : basePersona;
  }

  function buildGeminiContents45() {
    return chatHistory45.slice(-MAX_HISTORY_45).map(function(turn) {
      return {
        role: turn.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(turn.text || '') }]
      };
    });
  }

  function extractGeminiError45(status, rawText) {
    let parsedMsg = '';
    try {
      const obj = JSON.parse(rawText);
      if (obj && obj.error && obj.error.message) {
        parsedMsg = obj.error.message;
      } else if (Array.isArray(obj) && obj[0] && obj[0].error && obj[0].error.message) {
        parsedMsg = obj[0].error.message;
      }
    } catch (e) {}
    const detail = parsedMsg || String(rawText || '').slice(0, 220).trim();
    return 'HTTP ' + status + (detail ? (' — ' + detail) : '');
  }

  async function callGeminiEndpoint45(url, headers, payload) {
    const res = await fetchWithTimeout45(url, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(payload)
    }, FETCH_TIMEOUT_MS_45);

    const rawText = await res.text();
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: extractGeminiError45(res.status, rawText)
      };
    }

    let data = null;
    try {
      data = JSON.parse(rawText);
    } catch (e) {
      return {
        ok: false,
        status: 0,
        error: t45('รูปแบบข้อมูลตอบกลับไม่ใช่ JSON ที่ถูกต้อง', 'Invalid JSON response from Gemini')
      };
    }

    const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
    const replyText = Array.isArray(parts)
      ? parts.map(function(p) { return p && p.text ? p.text : ''; }).join('').trim()
      : '';

    if (!replyText) {
      const finishReason = data && data.candidates && data.candidates[0] && data.candidates[0].finishReason;
      return {
        ok: false,
        status: 200,
        error: t45(
          'Gemini ไม่ส่งข้อความตอบกลับ' + (finishReason ? (' (สาเหตุ: ' + finishReason + ')') : ''),
          'Empty response from Gemini' + (finishReason ? (' (reason: ' + finishReason + ')') : '')
        )
      };
    }

    return { ok: true, text: replyText };
  }

  async function requestGeminiReply45(apiKey, sysInstruction, contents) {
    const payload = {
      systemInstruction: {
        parts: [{ text: sysInstruction }]
      },
      contents: contents,
      generationConfig: {
        temperature: 0.85,
        topP: 0.95,
        maxOutputTokens: 1024
      }
    };

    // รายชื่อโมเดลใหม่ล่าสุดตามที่ Google AI Studio แนะนำ (พร้อมตัวสำรอง)
    const models = [
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
      'gemini-3.5-flash',
      'gemini-flash-latest'
    ];
    const attemptErrors = [];
    const isAqKey = apiKey.indexOf('AQ.') === 0;

    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      const url = isAqKey
        ? buildUrl45(['generativelanguage.googleapis.com', 'v1beta', 'models', model + ':generateContent'])
        : buildUrl45(['generativelanguage.googleapis.com', 'v1beta', 'models', model + ':generateContent'], 'key=' + encodeURIComponent(apiKey));

      const headers = isAqKey
        ? { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }
        : { 'Content-Type': 'application/json' };

      // ลองยิงสูงสุด 2 รอบต่อโมเดล เผื่อเจอ HTTP 503 ชั่วคราว
      for (let retry = 0; retry < 2; retry++) {
        try {
          const result = await callGeminiEndpoint45(url, headers, payload);
          if (result.ok) return result;

          attemptErrors.push('[' + model + '] ' + result.error);
          if (result.status === 503 && retry === 0) {
            await sleep45(900);
            continue;
          }
          break;
        } catch (err) {
          attemptErrors.push('[' + model + '] ' + (err && err.message ? err.message : String(err)));
          break;
        }
      }
    }

    return {
      ok: false,
      error: attemptErrors.join(' | ')
    };
  }

  function appendScheduleActionButton45(containerEl, answerText) {
    const match = String(answerText || '').match(/\b([01]?\d|2[0-3]):([0-5]\d)\s*-\s*([01]?\d|2[0-3]):([0-5]\d)\b/);
    if (!match || !containerEl) return;

    const st = String(match[1]).padStart(2, '0') + ':' + match[2];
    const en = String(match[3]).padStart(2, '0') + ':' + match[4];

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary btn-sm';
    btn.style.cssText = 'display:block;margin-top:8px;';
    btn.textContent = t45(
      '+ ลงตารางอ่านหนังสือวันนี้ (' + st + '-' + en + ')',
      '+ Add to Today\'s Study Schedule (' + st + '-' + en + ')'
    );

    btn.onclick = function() {
      if (typeof currentUser === 'undefined' || !currentUser) return;
      if (!Array.isArray(currentUser.items)) currentUser.items = [];
      const sMins = typeof window.timeToMins === 'function' ? window.timeToMins(st) : 0;
      const eMins = typeof window.timeToMins === 'function' ? window.timeToMins(en) : 0;
      const hrs = Math.max(0.5, Number(((eMins - sMins) / 60).toFixed(1)));
      const today = typeof window.todayStr === 'function' ? window.todayStr() : '';

      currentUser.items.push({
        id: 'ai_' + Date.now(),
        type: 'reading',
        name: t45('อ่านหนังสือ (AI จัดให้)', 'Study Session (AI Suggested)'),
        date: today,
        start: st,
        end: en,
        hours: hrs,
        done: false
      });

      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();
      btn.textContent = t45('✓ ลงตารางเรียบร้อย', '✓ Added to Schedule');
      btn.disabled = true;
    };

    containerEl.appendChild(btn);
  }

  function renderRealErrorBox45(containerEl, titleText, detailText) {
    if (!containerEl) return;
    containerEl.textContent = '';

    const mainLine = document.createElement('div');
    mainLine.style.cssText = 'font-weight:700;color:#fca5a5;margin-bottom:4px;';
    mainLine.textContent = titleText;

    const reasonLine = document.createElement('div');
    reasonLine.style.cssText = 'font-size:11.5px;color:#fecaca;background:rgba(239,68,68,0.14);border:1px solid rgba(239,68,68,0.45);border-radius:8px;padding:7px 9px;word-break:break-word;line-height:1.45;';
    reasonLine.textContent = t45('สาเหตุจริง: ', 'Actual Error: ') + detailText;

    containerEl.appendChild(mainLine);
    containerEl.appendChild(reasonLine);
  }

  window.sendChat = async function(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();

    const input = document.getElementById('chatInput');
    const box = document.getElementById('chatMsgs');
    if (!input || !box) return;

    const q = input.value.trim();
    if (!q) return;
    input.value = '';

    const userBubble = document.createElement('div');
    userBubble.className = 'msg-user';
    userBubble.textContent = q;
    box.appendChild(userBubble);

    const msgId = 'ai_' + Date.now();
    const aiBubble = document.createElement('div');
    aiBubble.className = 'msg-ai';
    aiBubble.id = msgId;
    aiBubble.textContent = t45('กำลังคิดคำตอบ...', 'Thinking...');
    box.appendChild(aiBubble);
    box.scrollTop = box.scrollHeight;

    chatHistory45.push({ role: 'user', text: q });
    while (chatHistory45.length > MAX_HISTORY_45) {
      chatHistory45.shift();
    }

    const keyResult = await resolveGeminiApiKey45();
    if (!keyResult.key) {
      chatHistory45.pop();
      renderRealErrorBox45(
        aiBubble,
        t45('ไม่สามารถเชื่อมต่อ AI ได้ (ไม่พบหรือดึง API Key ไม่สำเร็จ)', 'Unable to connect to AI (API Key retrieval failed)'),
        keyResult.error || 'Unknown API Key Error'
      );
      box.scrollTop = box.scrollHeight;
      return;
    }

    const needSchedule = isScheduleOrStudyTimeQuery45(q);
    const sysInstruction = buildSystemInstruction45(needSchedule);
    const contents = buildGeminiContents45();

    try {
      const replyResult = await requestGeminiReply45(keyResult.key, sysInstruction, contents);
      if (!replyResult.ok) {
        chatHistory45.pop();
        renderRealErrorBox45(
          aiBubble,
          t45('เชื่อมต่อ Gemini API ไม่สำเร็จ', 'Gemini API Request Failed'),
          replyResult.error || 'Unknown Gemini API Error'
        );
        box.scrollTop = box.scrollHeight;
        return;
      }

      const ans = replyResult.text;
      chatHistory45.push({ role: 'model', text: ans });
      while (chatHistory45.length > MAX_HISTORY_45) {
        chatHistory45.shift();
      }

      aiBubble.textContent = ans;
      appendScheduleActionButton45(aiBubble, ans);
    } catch (err) {
      chatHistory45.pop();
      renderRealErrorBox45(
        aiBubble,
        t45('เกิดข้อผิดพลาดในการเชื่อมต่อเครือข่าย', 'Network Connection Error'),
        err && err.message ? err.message : String(err)
      );
    }

    box.scrollTop = box.scrollHeight;
  };
})();
/* === 46. AUTO-DISCOVER GEMINI MODELS & LIVE CHAT (v46) === */
(function initAutoDiscoverGemini46() {
  const MAX_HISTORY_46 = 12;
  const FETCH_TIMEOUT_MS_46 = 15000;
  const chatHistory46 = [];
  let cachedWorkingModels46 = null;

  function getLang46() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en' ? 'en' : 'th';
    }
    if (typeof currentUser !== 'undefined' && currentUser && currentUser.settings && currentUser.settings.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en' ? 'en' : 'th';
    }
    return 'th';
  }

  function t46(thText, enText) {
    return getLang46() === 'en' ? enText : thText;
  }

  function buildUrl46(parts, queryStr) {
    const cleanParts = parts.map(function(p, idx) {
      const s = String(p || '');
      return idx === 0 ? s.replace(/\/+$/, '') : s.replace(/^\/+|\/+$/g, '');
    });
    const base = ['https:/'].concat(cleanParts).join('/');
    return queryStr ? (base + '?' + queryStr) : base;
  }

  function sleep46(ms) {
    return new Promise(function(resolve) {
      setTimeout(resolve, ms);
    });
  }

  async function fetchWithTimeout46(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(function() {
      controller.abort();
    }, timeoutMs || FETCH_TIMEOUT_MS_46);

    try {
      const opts = Object.assign({}, options || {}, { signal: controller.signal });
      return await fetch(url, opts);
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new Error(t46('หมดเวลาการเชื่อมต่อ (Timeout 15 วินาที)', 'Connection timed out (15s)'));
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function resolveGeminiApiKey46() {
    const localKey = (
      typeof currentUser !== 'undefined' &&
      currentUser &&
      currentUser.settings &&
      typeof currentUser.settings.apiKey === 'string'
    ) ? currentUser.settings.apiKey.trim() : '';

    if (localKey) {
      return { key: localKey, error: null };
    }

    const fbUrl = buildUrl46([
      'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app',
      'systemConfig',
      'geminiApiKey.json'
    ]);

    try {
      const res = await fetchWithTimeout46(fbUrl, { method: 'GET' }, FETCH_TIMEOUT_MS_46);
      if (!res.ok) {
        let fbErrDetail = '';
        try {
          const errJson = await res.json();
          fbErrDetail = (errJson && errJson.error) ? (' - ' + errJson.error) : '';
        } catch (e) {}
        return { key: '', error: 'Firebase HTTP ' + res.status + fbErrDetail };
      }
      const data = await res.json();
      const cloudKey = typeof data === 'string'
        ? data.trim()
        : (data && typeof data.apiKey === 'string' ? data.apiKey.trim() : '');

      if (!cloudKey) {
        return {
          key: '',
          error: t46(
            'ไม่พบค่า API Key ใน /systemConfig/geminiApiKey และยังไม่ได้กรอกคีย์ในหน้าตั้งค่า',
            'No API Key found in /systemConfig/geminiApiKey and no local key configured'
          )
        };
      }
      return { key: cloudKey, error: null };
    } catch (err) {
      return {
        key: '',
        error: 'Firebase Fetch Error: ' + (err && err.message ? err.message : String(err))
      };
    }
  }

  async function discoverAvailableModels46(apiKey) {
    if (Array.isArray(cachedWorkingModels46) && cachedWorkingModels46.length > 0) {
      return cachedWorkingModels46;
    }

    const fallbackList = [
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
      'gemini-3.5-flash',
      'gemini-flash-latest'
    ];

    const isAqKey = apiKey.indexOf('AQ.') === 0;
    const listUrl = isAqKey
      ? buildUrl46(['generativelanguage.googleapis.com', 'v1beta', 'models'])
      : buildUrl46(['generativelanguage.googleapis.com', 'v1beta', 'models'], 'key=' + encodeURIComponent(apiKey));

    const headers = isAqKey
      ? { 'x-goog-api-key': apiKey }
      : {};

    try {
      const res = await fetchWithTimeout46(listUrl, { method: 'GET', headers: headers }, 8000);
      if (!res.ok) return fallbackList;

      const data = await res.json();
      const rawModels = Array.isArray(data && data.models) ? data.models : [];
      const usable = rawModels.filter(function(m) {
        const methods = Array.isArray(m.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
        const name = String(m.name || '');
        return methods.indexOf('generateContent') !== -1 &&
          name.indexOf('gemini') !== -1 &&
          name.indexOf('embedding') === -1 &&
          name.indexOf('imagen') === -1 &&
          name.indexOf('veo') === -1;
      }).map(function(m) {
        return String(m.name || '').replace(/^models\//, '');
      });

      if (usable.length === 0) return fallbackList;

      // เรียงลำดับเอาตระกูล flash-lite / flash ขึ้นก่อนเพื่อความเร็ว
      usable.sort(function(a, b) {
        const score = function(n) {
          if (n.indexOf('flash-lite') !== -1) return 1;
          if (n.indexOf('flash') !== -1 && n.indexOf('latest') === -1) return 2;
          if (n.indexOf('flash-latest') !== -1) return 3;
          return 4;
        };
        return score(a) - score(b);
      });

      cachedWorkingModels46 = usable.slice(0, 5);
      return cachedWorkingModels46;
    } catch (e) {
      return fallbackList;
    }
  }

  function isScheduleOrStudyTimeQuery46(questionText) {
    const q = String(questionText || '').toLowerCase();
    const keywords = [
      'ตาราง', 'คาบ', 'วิชาเรียน', 'เข้าเรียน', 'ขาดเรียน', 'เวลาว่าง',
      'จัดเวลา', 'อ่านหนังสือ', 'ติว', 'อ่านสอบ', 'สอบ', 'การบ้าน', 'งานค้าง',
      'วันนี้เรียน', 'พรุ่งนี้เรียน', 'เลิกเรียน', 'กี่โมง', 'จัดตาราง',
      'schedule', 'timetable', 'class', 'free time', 'study plan', 'exam', 'homework', 'assignment', 'slot'
    ];
    return keywords.some(function(kw) {
      return q.indexOf(kw) !== -1;
    });
  }

  function buildScheduleContext46() {
    if (typeof currentUser === 'undefined' || !currentUser) return '';
    const today = typeof window.todayStr === 'function' ? window.todayStr() : '';
    const dow = new Date().getDay();
    const items = Array.isArray(currentUser.items) ? currentUser.items : [];

    let freeToday = '';
    if (typeof window.getFreeSlotsForDate === 'function' && typeof window.minsToTime === 'function' && today) {
      try {
        freeToday = window.getFreeSlotsForDate(today).map(function(slot) {
          return window.minsToTime(slot[0]) + '-' + window.minsToTime(slot[1]);
        }).join(', ');
      } catch (e) {}
    }

    const dayLabelsTh = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
    const dayLabelsEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const isEn = getLang46() === 'en';

    const classesList = items.filter(function(i) {
      return i && i.type === 'class';
    }).map(function(c) {
      const dIdx = Number(c.day);
      const dName = isEn ? (dayLabelsEn[dIdx] || '') : (dayLabelsTh[dIdx] || '');
      const todayMark = dIdx === dow ? (isEn ? ' [TODAY]' : ' [วันนี้]') : '';
      const roomSec = [c.room ? ('ห้อง ' + c.room) : '', c.sec ? ('Sec ' + c.sec) : ''].filter(Boolean).join(' ');
      return (c.code ? ('[' + c.code + '] ') : '') + c.name + ' (' + dName + todayMark + ' ' + c.start + '-' + c.end + (roomSec ? (', ' + roomSec) : '') + ')';
    }).join('; ');

    const pendingTasks = items.filter(function(i) {
      return i && i.type !== 'class' && !i.done;
    }).map(function(t) {
      return t.name + ' (' + (t.date || today) + ' ' + (t.start || '') + '-' + (t.end || '') + ')';
    }).join('; ');

    return [
      'ข้อมูลตารางเรียนและงานของผู้ใช้ (อ้างอิงเฉพาะตามที่ถาม):',
      '- ชื่อผู้ใช้: ' + (currentUser.name || 'User'),
      '- เวลาว่างวันนี้ (' + today + '): ' + (freeToday || 'ไม่มีข้อมูลเวลาว่าง'),
      '- รายวิชาเรียนทั้งหมด: ' + (classesList || 'ยังไม่มีรายวิชาในตาราง'),
      '- งาน/กิจกรรมที่ยังไม่เสร็จ: ' + (pendingTasks || 'ไม่มีงานค้าง')
    ].join('\n');
  }

  function buildSystemInstruction46(includeSchedule) {
    const lang = getLang46();
    const userName = (typeof currentUser !== 'undefined' && currentUser && currentUser.name) ? currentUser.name : '';
    const basePersona = lang === 'en'
      ? (
        'You are a smart, witty, warm, and supportive best friend as well as a top-tier personal tutor' +
        (userName ? (' for ' + userName) : '') + '. ' +
        'Talk naturally like a real human friend—never sound like a rigid robot or generic template. ' +
        'You can chat casually, recommend food/cafes, give thoughtful life/relationship/stress advice, comfort the user when overwhelmed, and explain academic concepts clearly with practical examples. ' +
        'IMPORTANT RULE: Do NOT bring up class schedules, study timers, or homework unless the user explicitly asks about their schedule, free time, or study planning. ' +
        'Only when the user asks to plan study/reading time, suggest concrete time slots formatted strictly as HH:MM-HH:MM (24-hour format).'
      )
      : (
        'คุณคือ "เพื่อนสนิทที่คุยสนุก ฉลาด เป็นกันเอง อบอุ่น และเป็นติวเตอร์ที่เก่งมาก"' +
        (userName ? (' ของ ' + userName) : '') + ' ' +
        'คุยโต้ตอบให้เป็นธรรมชาติเหมือนคนคุยกันจริงๆ ใช้ภาษาที่เป็นกันเอง ลื่นไหล มีอารมณ์ขันเล็กน้อย ไม่พูดแบบหุ่นยนต์หรือข้อความสำเร็จรูป ' +
        'คุณสามารถคุยเล่น แนะนำของกิน ปรึกษาปัญหาชีวิต ปลอบใจเวลาเครียดหรือเหนื่อยล้า และอธิบายเนื้อหาวิชาเรียนหรือโจทย์ยากๆ ให้เข้าใจง่ายได้ทุกเรื่อง ' +
        'กฎสำคัญ: ห้ามยัดเยียดพูดเรื่องตารางเรียน การอ่านหนังสือ หรือการบ้านเด็ดขาด หากผู้ใช้ไม่ได้ถามเรื่องเหล่านี้ ' +
        'และเฉพาะตอนที่ผู้ใช้ขอให้จัดเวลาอ่านหนังสือหรือจัดตารางเท่านั้น ให้ระบุช่วงเวลาแนะนำเป็นรูปแบบ HH:MM-HH:MM (เช่น 19:30-21:00) เพื่อให้ระบบสร้างปุ่มลงตารางได้'
      );

    return includeSchedule ? (basePersona + '\n\n' + buildScheduleContext46()) : basePersona;
  }

  function buildGeminiContents46() {
    return chatHistory46.slice(-MAX_HISTORY_46).map(function(turn) {
      return {
        role: turn.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(turn.text || '') }]
      };
    });
  }

  function extractGeminiError46(status, rawText) {
    let parsedMsg = '';
    try {
      const obj = JSON.parse(rawText);
      if (obj && obj.error && obj.error.message) {
        parsedMsg = obj.error.message;
      } else if (Array.isArray(obj) && obj[0] && obj[0].error && obj[0].error.message) {
        parsedMsg = obj[0].error.message;
      }
    } catch (e) {}
    const detail = parsedMsg || String(rawText || '').slice(0, 220).trim();
    return 'HTTP ' + status + (detail ? (' — ' + detail) : '');
  }

  async function callGeminiEndpoint46(url, headers, payload) {
    const res = await fetchWithTimeout46(url, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(payload)
    }, FETCH_TIMEOUT_MS_46);

    const rawText = await res.text();
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: extractGeminiError46(res.status, rawText)
      };
    }

    let data = null;
    try {
      data = JSON.parse(rawText);
    } catch (e) {
      return {
        ok: false,
        status: 0,
        error: t46('รูปแบบข้อมูลตอบกลับไม่ใช่ JSON ที่ถูกต้อง', 'Invalid JSON response from Gemini')
      };
    }

    const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
    const replyText = Array.isArray(parts)
      ? parts.map(function(p) { return p && p.text ? p.text : ''; }).join('').trim()
      : '';

    if (!replyText) {
      const finishReason = data && data.candidates && data.candidates[0] && data.candidates[0].finishReason;
      return {
        ok: false,
        status: 200,
        error: t46(
          'Gemini ไม่ส่งข้อความตอบกลับ' + (finishReason ? (' (สาเหตุ: ' + finishReason + ')') : ''),
          'Empty response from Gemini' + (finishReason ? (' (reason: ' + finishReason + ')') : '')
        )
      };
    }

    return { ok: true, text: replyText };
  }

  async function requestGeminiReply46(apiKey, sysInstruction, contents) {
    const payload = {
      systemInstruction: {
        parts: [{ text: sysInstruction }]
      },
      contents: contents,
      generationConfig: {
        temperature: 0.85,
        topP: 0.95,
        maxOutputTokens: 1024
      }
    };

    const models = await discoverAvailableModels46(apiKey);
    const attemptErrors = [];
    const isAqKey = apiKey.indexOf('AQ.') === 0;

    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      const url = isAqKey
        ? buildUrl46(['generativelanguage.googleapis.com', 'v1beta', 'models', model + ':generateContent'])
        : buildUrl46(['generativelanguage.googleapis.com', 'v1beta', 'models', model + ':generateContent'], 'key=' + encodeURIComponent(apiKey));

      const headers = isAqKey
        ? { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }
        : { 'Content-Type': 'application/json' };

      for (let retry = 0; retry < 2; retry++) {
        try {
          const result = await callGeminiEndpoint46(url, headers, payload);
          if (result.ok) {
            cachedWorkingModels46 = [model].concat(models.filter(function(m) { return m !== model; }));
            return result;
          }

          attemptErrors.push('[' + model + '] ' + result.error);
          if (result.status === 503 && retry === 0) {
            await sleep46(900);
            continue;
          }
          break;
        } catch (err) {
          attemptErrors.push('[' + model + '] ' + (err && err.message ? err.message : String(err)));
          break;
        }
      }
    }

    cachedWorkingModels46 = null;
    return {
      ok: false,
      error: attemptErrors.join(' | ')
    };
  }

  function appendScheduleActionButton46(containerEl, answerText) {
    const match = String(answerText || '').match(/\b([01]?\d|2[0-3]):([0-5]\d)\s*-\s*([01]?\d|2[0-3]):([0-5]\d)\b/);
    if (!match || !containerEl) return;

    const st = String(match[1]).padStart(2, '0') + ':' + match[2];
    const en = String(match[3]).padStart(2, '0') + ':' + match[4];

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary btn-sm';
    btn.style.cssText = 'display:block;margin-top:8px;';
    btn.textContent = t46(
      '+ ลงตารางอ่านหนังสือวันนี้ (' + st + '-' + en + ')',
      '+ Add to Today\'s Study Schedule (' + st + '-' + en + ')'
    );

    btn.onclick = function() {
      if (typeof currentUser === 'undefined' || !currentUser) return;
      if (!Array.isArray(currentUser.items)) currentUser.items = [];
      const sMins = typeof window.timeToMins === 'function' ? window.timeToMins(st) : 0;
      const eMins = typeof window.timeToMins === 'function' ? window.timeToMins(en) : 0;
      const hrs = Math.max(0.5, Number(((eMins - sMins) / 60).toFixed(1)));
      const today = typeof window.todayStr === 'function' ? window.todayStr() : '';

      currentUser.items.push({
        id: 'ai_' + Date.now(),
        type: 'reading',
        name: t46('อ่านหนังสือ (AI จัดให้)', 'Study Session (AI Suggested)'),
        date: today,
        start: st,
        end: en,
        hours: hrs,
        done: false
      });

      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();
      btn.textContent = t46('✓ ลงตารางเรียบร้อย', '✓ Added to Schedule');
      btn.disabled = true;
    };

    containerEl.appendChild(btn);
  }

  function renderRealErrorBox46(containerEl, titleText, detailText) {
    if (!containerEl) return;
    containerEl.textContent = '';

    const mainLine = document.createElement('div');
    mainLine.style.cssText = 'font-weight:700;color:#fca5a5;margin-bottom:4px;';
    mainLine.textContent = titleText + ' [v46]';

    const reasonLine = document.createElement('div');
    reasonLine.style.cssText = 'font-size:11.5px;color:#fecaca;background:rgba(239,68,68,0.14);border:1px solid rgba(239,68,68,0.45);border-radius:8px;padding:7px 9px;word-break:break-word;line-height:1.45;';
    reasonLine.textContent = t46('สาเหตุจริง: ', 'Actual Error: ') + detailText;

    containerEl.appendChild(mainLine);
    containerEl.appendChild(reasonLine);
  }

  window.sendChat = async function(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();

    const input = document.getElementById('chatInput');
    const box = document.getElementById('chatMsgs');
    if (!input || !box) return;

    const q = input.value.trim();
    if (!q) return;
    input.value = '';

    const userBubble = document.createElement('div');
    userBubble.className = 'msg-user';
    userBubble.textContent = q;
    box.appendChild(userBubble);

    const msgId = 'ai_' + Date.now();
    const aiBubble = document.createElement('div');
    aiBubble.className = 'msg-ai';
    aiBubble.id = msgId;
    aiBubble.textContent = t46('กำลังคิดคำตอบ...', 'Thinking...');
    box.appendChild(aiBubble);
    box.scrollTop = box.scrollHeight;

    chatHistory46.push({ role: 'user', text: q });
    while (chatHistory46.length > MAX_HISTORY_46) {
      chatHistory46.shift();
    }

    const keyResult = await resolveGeminiApiKey46();
    if (!keyResult.key) {
      chatHistory46.pop();
      renderRealErrorBox46(
        aiBubble,
        t46('ไม่สามารถเชื่อมต่อ AI ได้ (ไม่พบหรือดึง API Key ไม่สำเร็จ)', 'Unable to connect to AI (API Key retrieval failed)'),
        keyResult.error || 'Unknown API Key Error'
      );
      box.scrollTop = box.scrollHeight;
      return;
    }

    const needSchedule = isScheduleOrStudyTimeQuery46(q);
    const sysInstruction = buildSystemInstruction46(needSchedule);
    const contents = buildGeminiContents46();

    try {
      const replyResult = await requestGeminiReply46(keyResult.key, sysInstruction, contents);
      if (!replyResult.ok) {
        chatHistory46.pop();
        renderRealErrorBox46(
          aiBubble,
          t46('เชื่อมต่อ Gemini API ไม่สำเร็จ', 'Gemini API Request Failed'),
          replyResult.error || 'Unknown Gemini API Error'
        );
        box.scrollTop = box.scrollHeight;
        return;
      }

      const ans = replyResult.text;
      chatHistory46.push({ role: 'model', text: ans });
      while (chatHistory46.length > MAX_HISTORY_46) {
        chatHistory46.shift();
      }

      aiBubble.textContent = ans;
      appendScheduleActionButton46(aiBubble, ans);
    } catch (err) {
      chatHistory46.pop();
      renderRealErrorBox46(
        aiBubble,
        t46('เกิดข้อผิดพลาดในการเชื่อมต่อเครือข่าย', 'Network Connection Error'),
        err && err.message ? err.message : String(err)
      );
    }

    box.scrollTop = box.scrollHeight;
  };
})();
/* === 47. GEMINI INTERACTIONS API & FULL-APP OMNI-AI ASSISTANT === */
(function initGeminiOmniInteractionsAssistant() {
  const INTERACTIONS_MODEL = 'gemini-4-hydrogen';
  const FALLBACK_MODEL = 'gemini-2.5-flash';
  const API_REVISION_HEADER = '2026-05-20';
  const REQUEST_TIMEOUT_MS = 28000;
  const MAX_LOCAL_HISTORY = 12;

  const DAY_NAMES_TH = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  const PVP_NAME_MAP = {
    point_bomb: 'ระเบิดตัดแต้ม',
    hp_shock: 'สายฟ้ากระชากเลือด',
    point_leech: 'มือขโมยแต้ม',
    meteor_strike: 'อุกกาบาตทำลายล้าง',
    mirror_shield: 'โล่สะท้อนการโจมตี'
  };

  let _cachedCentralGeminiKey = '';
  let _cachedCentralKeyTs = 0;
  let _lastInteractionId = null;
  let _lastInteractionUserId = null;
  let _localChatHistory = [];
  let _isSendingOmniChat = false;

  function safeTodayStr() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return [yyyy, mm, dd].join('-');
  }

  function safeMinsToTime(mins) {
    if (typeof window.minsToTime === 'function') return window.minsToTime(mins);
    const total = Math.max(0, Math.round(Number(mins) || 0));
    const h = String(Math.floor(total / 60)).padStart(2, '0');
    const m = String(total % 60).padStart(2, '0');
    return [h, m].join(':');
  }

  function safeTimeToMins(t) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(t);
    const parts = String(t || '0:0').split(':').map(Number);
    return (parts[0] || 0) * 60 + (parts[1] || 0);
  }

  function getFirebaseBaseUrl() {
    if (typeof FIREBASE_DB_URL !== 'undefined' && FIREBASE_DB_URL) {
      return String(FIREBASE_DB_URL).replace(/\/+$/, '');
    }
    return ['https:/', 'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app'].join('/');
  }

  function getInteractionsEndpointUrl() {
    return ['https:/', 'generativelanguage.googleapis.com', 'v1beta', 'interactions'].join('/');
  }

  function getGenerateContentFallbackUrl(modelName) {
    const model = String(modelName || FALLBACK_MODEL).trim();
    return ['https:/', 'generativelanguage.googleapis.com', 'v1beta', 'models', model + ':generateContent'].join('/');
  }

  function buildFirebaseKeyUrl() {
    return [getFirebaseBaseUrl(), 'systemConfig', 'geminiApiKey.json'].join('/');
  }

  function fetchWithTimeout(url, options, timeoutMs) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs || REQUEST_TIMEOUT_MS) : null;
    const mergedOpts = Object.assign({}, options || {});
    if (controller) mergedOpts.signal = controller.signal;

    return fetch(url, mergedOpts).finally(() => {
      if (timer) clearTimeout(timer);
    });
  }

  async function resolveOmniGeminiApiKey(forceRefresh) {
    const now = Date.now();
    if (!forceRefresh && _cachedCentralGeminiKey && (now - _cachedCentralKeyTs) < 60000) {
      return _cachedCentralGeminiKey;
    }

    try {
      const res = await fetchWithTimeout(buildFirebaseKeyUrl(), { method: 'GET', cache: 'no-store' }, 9000);
      if (res && res.ok) {
        const raw = await res.json();
        let extracted = '';
        if (typeof raw === 'string') {
          extracted = raw.trim();
        } else if (raw && typeof raw === 'object') {
          extracted = String(raw.apiKey || raw.key || raw.value || raw.geminiApiKey || '').trim();
        }
        if (extracted) {
          _cachedCentralGeminiKey = extracted;
          _cachedCentralKeyTs = now;
          return extracted;
        }
      }
    } catch (err) {}

    if (typeof currentUser !== 'undefined' && currentUser && currentUser.settings && currentUser.settings.apiKey) {
      const localKey = String(currentUser.settings.apiKey).trim();
      if (localKey.startsWith('AIza')) return localKey;
    }

    return '';
  }

  function computeTodayFreeSlotsText(todayDateStr) {
    if (typeof window.getFreeSlotsForDate === 'function') {
      try {
        const slots = window.getFreeSlotsForDate(todayDateStr) || [];
        if (slots.length) {
          return slots.map(pair => [safeMinsToTime(pair[0]), safeMinsToTime(pair[1])].join('-')).join(', ');
        }
        return 'ไม่มีเวลาว่าง (ตารางเต็ม)';
      } catch (e) {}
    }

    const dow = new Date().getDay();
    const items = (typeof currentUser !== 'undefined' && Array.isArray(currentUser?.items)) ? currentUser.items : [];
    const busy = items
      .filter(it => {
        if (!it || it.done) return false;
        if (it.type === 'class') return Number(it.day) === dow;
        return it.date === todayDateStr;
      })
      .map(it => [safeTimeToMins(it.start), safeTimeToMins(it.end)])
      .filter(pair => pair[1] > pair[0])
      .sort((a, b) => a[0] - b[0]);

    let cursor = 6 * 60;
    const endOfDay = 23 * 60;
    const freeList = [];
    for (let i = 0; i < busy.length; i++) {
      const [s, e] = busy[i];
      if (s > cursor) freeList.push([safeMinsToTime(cursor), safeMinsToTime(s)].join('-'));
      cursor = Math.max(cursor, e);
    }
    if (cursor < endOfDay) freeList.push([safeMinsToTime(cursor), safeMinsToTime(endOfDay)].join('-'));
    return freeList.length ? freeList.join(', ') : 'ไม่มีเวลาว่าง';
  }

  function buildFullOmniUserContext() {
    const u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : {};
    const today = safeTodayStr();
    const dow = new Date().getDay();
    const nowTime = new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });

    const points = Number(u.points) || 0;
    const hp = Number(u.hp ?? 100);
    const rpgExp = Number(u.rpgExp ?? u.exp ?? points);
    const rpgLv = Number(u.rpgLevel ?? u.level ?? Math.max(1, Math.floor(points / 20) + 1));
    const streak = Number(u.streak ?? u.loginStreak ?? u.dailyStreak ?? 0);
    const partnerName = String(
      u.rpgPartnerName ||
      u.partnerName ||
      (u.rpgPartner && u.rpgPartner.name) ||
      (u.bioData && u.bioData.partnerName) ||
      'คู่หูนักสู้วินัย (ยังไม่ได้ตั้งชื่อเฉพาะ)'
    ).trim();

    const items = Array.isArray(u.items) ? u.items : [];

    // 1. วิชาเรียนประจำสัปดาห์ พร้อมห้อง/Sec และโควตาขาดเรียนที่เหลือ
    const classes = items.filter(it => it && it.type === 'class');
    const classesSummary = classes.length
      ? classes.map(c => {
          const dayLabel = DAY_NAMES_TH[Number(c.day)] || ('วันที่ ' + c.day);
          const roomTxt = String(c.room || '').trim() ? ('ห้อง ' + String(c.room).trim()) : 'ไม่ระบุห้อง';
          const secTxt = String(c.sec || '').trim() ? ('Sec ' + String(c.sec).trim()) : 'ไม่ระบุ Sec';
          const maxAbs = Number(c.maxAbs ?? 3);
          const absUsed = Number(c.absentCount || 0);
          const absLeft = Math.max(0, maxAbs - absUsed);
          const checkedToday = c.lastCheckedDate === today ? 'เช็กชื่อวันนี้แล้ว' : 'ยังไม่เช็กชื่อวันนี้';
          return (c.code ? '[' + c.code + '] ' : '') + c.name +
            ' (วัน' + dayLabel + ' ' + c.start + '-' + c.end + ', ' + roomTxt + ', ' + secTxt +
            ', ขาดแล้ว ' + absUsed + '/' + maxAbs + ' ครั้ง เหลือโควตาขาด ' + absLeft + ' ครั้ง, ' + checkedToday + ')';
        }).join(' | ')
      : 'ยังไม่มีรายวิชาในตาราง';

    // 2. คาบเรียนชดเชย (Make-up classes)
    const makeups = items.filter(it => it && it.type === 'makeup');
    const makeupSummary = makeups.length
      ? makeups.map(m => {
          const roomTxt = String(m.room || '').trim() ? ('ห้อง ' + String(m.room).trim()) : '';
          const secTxt = String(m.sec || '').trim() ? ('Sec ' + String(m.sec).trim()) : '';
          const extra = [roomTxt, secTxt].filter(Boolean).join(' ');
          const statusTxt = m.done ? 'เข้าเรียนแล้ว' : 'ยังไม่เข้าเรียน';
          return (m.code ? '[' + m.code + '] ' : '') + m.name +
            ' (วันที่ ' + (m.date || '-') + ' ' + m.start + '-' + m.end + (extra ? ', ' + extra : '') + ', ' + statusTxt + ')';
        }).join(' | ')
      : 'ไม่มีคาบเรียนชดเชย';

    // 3. งานค้าง / รายการที่ยังไม่เสร็จ (reading, workout, task, assignment ฯลฯ)
    const pendingTasks = items.filter(it => it && it.type !== 'class' && it.type !== 'makeup' && !it.done);
    const pendingSummary = pendingTasks.length
      ? pendingTasks.map(t => {
          const detail = t.detail ? (' - รายละเอียด: ' + t.detail) : '';
          return '[' + (t.type || 'task') + '] ' + t.name + ' (วันที่ ' + (t.date || today) + ' ' + t.start + '-' + t.end + detail + ')';
        }).join(' | ')
      : 'ไม่มีงานค้าง';

    // 4. เวลาว่างวันนี้
    const freeSlotsToday = computeTodayFreeSlotsText(today);

    // 5. เควสประจำวัน (Daily Quest)
    let dailyQuestSummary = 'ยังไม่ได้รับ/สุ่มเควสวันนี้';
    const dq = u.dailyQuest;
    if (dq && dq.date === today) {
      const qTitle = dq.thTitle || dq.enTitle || dq.title || 'เควสประจำวัน';
      const qTier = String(dq.tier || 'easy').toUpperCase();
      const qStatusMap = {
        pending: 'รอการตัดสินใจรับคำท้า',
        accepted: 'กำลังทำเควส (ยังไม่ส่งหลักฐาน)',
        completed: 'ทำสำเร็จแล้ว',
        declined: 'ปฏิเสธเควสแล้ว',
        failed: 'ล้มเหลว'
      };
      const stTxt = qStatusMap[dq.status] || (dq.completed ? 'ทำสำเร็จแล้ว' : dq.status);
      dailyQuestSummary = '[' + qTier + '] ' + qTitle + ' -> สถานะ: ' + stTxt + ' (รางวัล +' + (dq.rewardPts || 0) + ' แต้ม, +' + (dq.rewardHp || 0) + '% HP)';
    }

    // 6. คลังไอเทม PvP และไอเทมทั่วไป
    const arsenal = (u.pvpArsenal && typeof u.pvpArsenal === 'object') ? u.pvpArsenal : {};
    const pvpOwned = Object.entries(arsenal)
      .filter(([, qty]) => Number(qty) > 0)
      .map(([id, qty]) => (PVP_NAME_MAP[id] || id) + ' x' + qty);
    const inv = u.inv || {};
    const utilityOwned = [];
    if (Number(inv.skip) > 0) utilityOwned.push('Skip Pass x' + inv.skip);
    if (Number(inv.freeze) > 0) utilityOwned.push('HP Freeze x' + inv.freeze);
    const pvpSummary = pvpOwned.length ? pvpOwned.join(', ') : 'ไม่มีไอเทม PvP ในคลัง';
    const utilSummary = utilityOwned.length ? utilityOwned.join(', ') : 'ไม่มี';

    // 7. ข้อมูลเสริม (วันสอบ, สาขา, ป้ายประจาน)
    const examInfo = (u.exam && u.exam.name) ? (u.exam.name + ' วันที่ ' + u.exam.date) : 'ยังไม่ตั้งวันสอบ';
    const majorInfo = (u.bioData && u.bioData.major) ? u.bioData.major : 'นักศึกษา';
    const shameInfo = u.shameBanner ? ('กำลังติดป้ายประจาน: "' + u.shameBanner + '"') : 'ไม่มี';

    return [
      '=== ข้อมูลสถานะผู้ใช้ในแอป LifeFlow ณ ปัจจุบัน ===',
      '• วันเวลาปัจจุบัน: วัน' + (DAY_NAMES_TH[dow] || '') + 'ที่ ' + today + ' เวลา ' + nowTime + ' น.',
      '• ชื่อผู้ใช้: ' + (u.name || u.id || 'ผู้ใช้งาน') + ' (ID: ' + (u.id || '-') + ', สาขา: ' + majorInfo + ')',
      '• สถานะ RPG: เลเวล Lv.' + rpgLv + ' | EXP: ' + rpgExp + ' | แต้มสะสม (Points): ' + points + ' pts | พลังชีวิต (HP): ' + hp + '% | สตรีค (Streak): ' + streak + ' วัน',
      '• ชื่อพาร์ทเนอร์คู่ใจ: ' + partnerName,
      '• วันสอบสำคัญ: ' + examInfo,
      '• วิชาเรียนประจำสัปดาห์ & โควตาขาดเรียน: ' + classesSummary,
      '• คาบเรียนชดเชย (Make-up): ' + makeupSummary,
      '• งานค้าง / ภารกิจที่ยังไม่เสร็จ: ' + pendingSummary,
      '• ช่วงเวลาว่างวันนี้: ' + freeSlotsToday,
      '• เควสประจำวัน (Daily Quest): ' + dailyQuestSummary,
      '• คลังไอเทม PvP: ' + pvpSummary + ' | ไอเทมตัวช่วย: ' + utilSummary,
      '• สถานะพิเศษ: ' + shameInfo
    ].join('\n');
  }

  function buildOmniSystemInstruction() {
    const contextBlock = buildFullOmniUserContext();
    return [
      'คุณคือ "LifeFlow Omni-AI" ผู้ช่วยอัจฉริยะและเพื่อนคู่คิดประจำแอป LifeFlow ที่รอบรู้ข้อมูลทั้งหมดของผู้ใช้แบบเรียลไทม์',
      'บทบาทและสไตล์การตอบ:',
      '1. คุยเล่นเป็นกันเอง เฮฮา ให้กำลังใจ หรือรับฟังระบายความเครียดได้เหมือนเพื่อนสนิท/รุ่นพี่ที่รู้ใจ ใช้น้ำเสียงเป็นธรรมชาติ กระชับ ไม่แข็งทื่อ',
      '2. ปรึกษาปัญหาการเรียน การวางแผนอ่านหนังสือ การบริหารโควตาขาดเรียน และกลยุทธ์เล่นเกม RPG / Daily Quest / PvP ในแอปได้ทุกเรื่อง โดยอ้างอิงตัวเลขและรายชื่อจริงจากข้อมูลผู้ใช้ด้านล่างอย่างแม่นยำ',
      '3. กฎสำคัญเรื่องการจัดตารางเวลา: ห้ามยัดเยียดตารางอ่านหนังสือหรือช่วงเวลาหากผู้ใช้แค่ทักทาย คุยเล่น บ่นระบาย หรือถามคำถามทั่วไปที่ไม่ได้ขอให้จัดเวลา/วางแผนอ่านหนังสือ แต่ถ้าผู้ใช้ขอคำแนะนำเรื่องเวลาอ่านหนังสือ เคลียร์งาน หรือขอให้ช่วยจัดตาราง ให้เลือกช่วงเวลาที่ตรงกับ "ช่วงเวลาว่างวันนี้" และระบุช่วงเวลาเป็นรูปแบบ HH:MM-HH:MM (เช่น 19:00-20:30) อย่างชัดเจน',
      '4. ตอบเป็นภาษาไทยเป็นหลัก (เว้นแต่ผู้ใช้พิมพ์ภาษาอังกฤษมาให้ตอบภาษาอังกฤษ)',
      '',
      contextBlock
    ].join('\n');
  }

  function extractTextFromInteractionsResponse(data) {
    if (!data || typeof data !== 'object') return '';

    if (Array.isArray(data.steps)) {
      const modelTexts = [];
      for (let i = 0; i < data.steps.length; i++) {
        const st = data.steps[i];
        if (!st || st.type !== 'model_output') continue;
        if (typeof st.text === 'string' && st.text.trim()) {
          modelTexts.push(st.text.trim());
        } else if (st.content && Array.isArray(st.content.parts)) {
          const joined = st.content.parts.map(p => p && p.text ? p.text : '').join('').trim();
          if (joined) modelTexts.push(joined);
        } else if (Array.isArray(st.parts)) {
          const joined = st.parts.map(p => p && p.text ? p.text : '').join('').trim();
          if (joined) modelTexts.push(joined);
        } else if (typeof st.output === 'string' && st.output.trim()) {
          modelTexts.push(st.output.trim());
        }
      }
      if (modelTexts.length) return modelTexts.join('\n\n');
    }

    if (Array.isArray(data.outputs)) {
      const outTexts = data.outputs
        .map(o => (o && typeof o.text === 'string') ? o.text.trim() : '')
        .filter(Boolean);
      if (outTexts.length) return outTexts.join('\n\n');
    }

    if (typeof data.output === 'string' && data.output.trim()) return data.output.trim();
    if (typeof data.text === 'string' && data.text.trim()) return data.text.trim();

    return '';
  }

  async function callGeminiInteractionsApi(apiKey, userMessage, sysInstruction) {
    const endpoint = getInteractionsEndpointUrl();
    const payload = {
      model: INTERACTIONS_MODEL,
      input: userMessage,
      system_instruction: sysInstruction
    };

    if (_lastInteractionId) {
      payload.previous_interaction_id = _lastInteractionId;
    }

    const res = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
          'Api-Revision': API_REVISION_HEADER
        },
        body: JSON.stringify(payload)
      },
      REQUEST_TIMEOUT_MS
    );

    const rawText = await res.text();
    let data = null;
    try {
      data = rawText ? JSON.parse(rawText) : null;
    } catch (e) {}

    if (!res.ok) {
      const errMsg = (data && data.error && data.error.message) ? data.error.message : ('HTTP ' + res.status);
      const shouldFallback =
        res.status === 404 ||
        res.status === 400 ||
        res.status === 405 ||
        res.status === 501 ||
        /not found|unsupported|unknown model|interactions|invalid argument|previous_interaction_id/i.test(errMsg);

      const err = new Error(errMsg);
      err.shouldFallback = shouldFallback;
      err.status = res.status;
      throw err;
    }

    if (data && (data.id || data.interaction_id)) {
      _lastInteractionId = String(data.id || data.interaction_id);
    }

    const extracted = extractTextFromInteractionsResponse(data);
    if (!extracted) {
      const emptyErr = new Error('ไม่พบข้อความตอบกลับจาก model_output');
      emptyErr.shouldFallback = true;
      throw emptyErr;
    }

    return extracted;
  }

  async function callGeminiGenerateContentFallback(apiKey, userMessage, sysInstruction) {
    const modelsToTry = [INTERACTIONS_MODEL, FALLBACK_MODEL];
    let lastError = null;

    const contents = _localChatHistory.slice(-10).map(turn => ({
      role: turn.role === 'model' ? 'model' : 'user',
      parts: [{ text: turn.text }]
    }));
    contents.push({
      role: 'user',
      parts: [{ text: userMessage }]
    });

    for (let i = 0; i < modelsToTry.length; i++) {
      const modelName = modelsToTry[i];
      try {
        const url = getGenerateContentFallbackUrl(modelName);
        const res = await fetchWithTimeout(
          url,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
              'Api-Revision': API_REVISION_HEADER
            },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: sysInstruction }]
              },
              contents: contents
            })
          },
          REQUEST_TIMEOUT_MS
        );

        const data = await res.json();
        if (!res.ok) {
          lastError = new Error((data && data.error && data.error.message) || ('HTTP ' + res.status));
          continue;
        }

        const reply = data?.candidates?.[0]?.content?.parts
          ?.map(p => (p && p.text) ? p.text : '')
          .join('')
          .trim();

        if (reply) return reply;
      } catch (err) {
        lastError = err;
      }
    }

    throw lastError || new Error('ไม่สามารถเชื่อมต่อ Gemini API ได้');
  }

  function buildSmartOfflineReply(q) {
    const u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : {};
    const today = safeTodayStr();
    const freeSlots = computeTodayFreeSlotsText(today);
    const items = Array.isArray(u.items) ? u.items : [];
    const classes = items.filter(i => i && i.type === 'class');
    const pending = items.filter(i => i && i.type !== 'class' && !i.done);

    if (/ขาด|โควตา|ติด\s*f|วิชา/i.test(q)) {
      if (!classes.length) return 'ตอนนี้ในตารางยังไม่มีรายวิชาเลยครับ ลองเพิ่มวิชาเรียนก่อนนะ!';
      const lines = classes.map(c => {
        const left = Math.max(0, Number(c.maxAbs ?? 3) - Number(c.absentCount || 0));
        return '• ' + c.name + ': เหลือโควตาขาด ' + left + ' ครั้ง';
      });
      return 'สรุปโควตาขาดเรียนของคุณตอนนี้:\n' + lines.join('\n');
    }

    if (/ว่าง|อ่านหนังสือ|จัดตาราง|เวลา/i.test(q)) {
      const firstSlotMatch = freeSlots.match(/(\d{2}:\d{2})-(\d{2}:\d{2})/);
      const suggestLine = firstSlotMatch
        ? '\nแนะนำช่วงเวลาอ่านหนังสือวันนี้: ' + firstSlotMatch[1] + '-' + firstSlotMatch[2]
        : '';
      return 'เวลาว่างของคุณวันนี้คือ: ' + freeSlots + suggestLine;
    }

    return [
      'ตอนนี้เชื่อมต่อเซิร์ฟเวอร์ AI ไม่สำเร็จ (ใช้โหมดข้อมูลออฟไลน์ชั่วคราว):',
      '• แต้มสะสม: ' + (u.points || 0) + ' pts | HP: ' + (u.hp ?? 100) + '%',
      '• งานค้าง: ' + (pending.length ? pending.length + ' รายการ' : 'ไม่มี'),
      '• เวลาว่างวันนี้: ' + freeSlots
    ].join('\n');
  }

  function appendScheduleActionButtonIfSuggested(containerEl, replyText) {
    if (!containerEl || !replyText) return;
    const match = replyText.match(/\b([01]\d|2[0-3]):([0-5]\d)\s*-\s*([01]\d|2[0-3]):([0-5]\d)\b/);
    if (!match) return;

    const st = [match[1], match[2]].join(':');
    const en = [match[3], match[4]].join(':');
    const startMins = safeTimeToMins(st);
    const endMins = safeTimeToMins(en);
    if (endMins <= startMins) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary btn-sm';
    btn.style.cssText = 'display:block;margin-top:8px;';
    btn.textContent = '+ ลงตารางอ่านหนังสือวันนี้ (' + st + '-' + en + ')';
    btn.onclick = function() {
      if (typeof currentUser === 'undefined' || !currentUser) return;
      if (!Array.isArray(currentUser.items)) currentUser.items = [];
      const hrs = Math.max(0.5, Number(((endMins - startMins) / 60).toFixed(1)));
      currentUser.items.push({
        id: 'ai_' + Date.now(),
        type: 'reading',
        name: 'อ่านหนังสือ (AI แนะนำ)',
        date: safeTodayStr(),
        start: st,
        end: en,
        hours: hrs,
        done: false
      });
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();
      btn.textContent = '✓ ลงตารางเรียบร้อย';
      btn.disabled = true;
    };
    containerEl.appendChild(btn);
  }

  /* --- Override เฉพาะ window.sendChat --- */
  window.sendChat = async function(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (_isSendingOmniChat) return;

    const input = document.getElementById('chatInput');
    const box = document.getElementById('chatMsgs');
    if (!input || !box) return;

    const q = input.value.trim();
    if (!q) return;
    input.value = '';

    const activeUid = (typeof currentUser !== 'undefined' && currentUser && currentUser.id) ? String(currentUser.id) : 'guest';
    if (_lastInteractionUserId !== activeUid) {
      _lastInteractionUserId = activeUid;
      _lastInteractionId = null;
      _localChatHistory = [];
    }

    const userBubble = document.createElement('div');
    userBubble.className = 'msg-user';
    userBubble.textContent = q;
    box.appendChild(userBubble);

    const msgId = 'ai_omni_' + Date.now();
    const aiBubble = document.createElement('div');
    aiBubble.className = 'msg-ai';
    aiBubble.id = msgId;
    aiBubble.textContent = 'กำลังคิดคำตอบ...';
    box.appendChild(aiBubble);
    box.scrollTop = box.scrollHeight;

    _isSendingOmniChat = true;
    try {
      const apiKey = await resolveOmniGeminiApiKey(false);
      if (!apiKey) {
        const offlineMsg = buildSmartOfflineReply(q);
        aiBubble.textContent = offlineMsg;
        appendScheduleActionButtonIfSuggested(aiBubble, offlineMsg);
        box.scrollTop = box.scrollHeight;
        return;
      }

      const sysInstruction = buildOmniSystemInstruction();
      let replyText = '';

      try {
        replyText = await callGeminiInteractionsApi(apiKey, q, sysInstruction);
      } catch (interErr) {
        if (interErr && interErr.shouldFallback) {
          _lastInteractionId = null;
          replyText = await callGeminiGenerateContentFallback(apiKey, q, sysInstruction);
        } else {
          throw interErr;
        }
      }

      _localChatHistory.push({ role: 'user', text: q });
      _localChatHistory.push({ role: 'model', text: replyText });
      if (_localChatHistory.length > MAX_LOCAL_HISTORY) {
        _localChatHistory = _localChatHistory.slice(-MAX_LOCAL_HISTORY);
      }

      aiBubble.textContent = replyText;
      appendScheduleActionButtonIfSuggested(aiBubble, replyText);
    } catch (err) {
      const fallbackAns = buildSmartOfflineReply(q);
      aiBubble.textContent = fallbackAns + '\n\n(หมายเหตุ: ' + (err && err.message ? err.message : 'การเชื่อมต่อขัดข้อง') + ')';
      appendScheduleActionButtonIfSuggested(aiBubble, fallbackAns);
    } finally {
      _isSendingOmniChat = false;
      box.scrollTop = box.scrollHeight;
    }
  };
})();
/* === 48. HOTFIX CORS & FETCH FOR OMNI-AI ASSISTANT (NO CUSTOM HEADERS) === */
(function patchOmniAiFetchCorsSafe() {
  const PRIMARY_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
  const REQUEST_TIMEOUT_MS = 28000;
  const MAX_LOCAL_HISTORY = 12;
  const DAY_NAMES_TH = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];

  let _cachedKey = '';
  let _cachedKeyTs = 0;
  let _history = [];
  let _lastUid = null;
  let _busy = false;

  function safeTodayStr() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    const d = new Date();
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0')
    ].join('-');
  }

  function safeMinsToTime(mins) {
    if (typeof window.minsToTime === 'function') return window.minsToTime(mins);
    const total = Math.max(0, Math.round(Number(mins) || 0));
    return [
      String(Math.floor(total / 60)).padStart(2, '0'),
      String(total % 60).padStart(2, '0')
    ].join(':');
  }

  function safeTimeToMins(t) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(t);
    const p = String(t || '0:0').split(':').map(Number);
    return (p[0] || 0) * 60 + (p[1] || 0);
  }

  function getFirebaseBaseUrl() {
    if (typeof FIREBASE_DB_URL !== 'undefined' && FIREBASE_DB_URL) {
      return String(FIREBASE_DB_URL).replace(/\/+$/, '');
    }
    return ['https:/', 'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app'].join('/');
  }

  function buildGenerateUrl(modelName, apiKey) {
    const base = ['https:/', 'generativelanguage.googleapis.com', 'v1beta', 'models', modelName + ':generateContent'].join('/');
    return base + '?key=' + encodeURIComponent(apiKey);
  }

  async function fetchWithTimeout(url, options, ms) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), ms || REQUEST_TIMEOUT_MS) : null;
    const opts = Object.assign({}, options || {});
    if (controller) opts.signal = controller.signal;
    return fetch(url, opts).finally(() => { if (timer) clearTimeout(timer); });
  }

  async function resolveApiKey() {
    const now = Date.now();
    if (_cachedKey && (now - _cachedKeyTs) < 60000) return _cachedKey;

    try {
      const fbUrl = [getFirebaseBaseUrl(), 'systemConfig', 'geminiApiKey.json'].join('/');
      const res = await fetchWithTimeout(fbUrl, { method: 'GET', cache: 'no-store' }, 9000);
      if (res && res.ok) {
        const raw = await res.json();
        const key = typeof raw === 'string'
          ? raw.trim()
          : String((raw && (raw.apiKey || raw.key || raw.value || raw.geminiApiKey)) || '').trim();
        if (key) {
          _cachedKey = key;
          _cachedKeyTs = now;
          return key;
        }
      }
    } catch (e) {}

    if (typeof currentUser !== 'undefined' && currentUser && currentUser.settings && currentUser.settings.apiKey) {
      const k = String(currentUser.settings.apiKey).trim();
      if (k) return k;
    }
    return '';
  }

  function computeFreeSlotsText(todayDateStr) {
    if (typeof window.getFreeSlotsForDate === 'function') {
      try {
        const slots = window.getFreeSlotsForDate(todayDateStr) || [];
        return slots.length
          ? slots.map(p => [safeMinsToTime(p[0]), safeMinsToTime(p[1])].join('-')).join(', ')
          : 'ไม่มีเวลาว่าง';
      } catch (e) {}
    }
    const dow = new Date().getDay();
    const items = (typeof currentUser !== 'undefined' && Array.isArray(currentUser?.items)) ? currentUser.items : [];
    const busy = items
      .filter(it => it && !it.done && (it.type === 'class' ? Number(it.day) === dow : it.date === todayDateStr))
      .map(it => [safeTimeToMins(it.start), safeTimeToMins(it.end)])
      .filter(p => p[1] > p[0])
      .sort((a, b) => a[0] - b[0]);

    let cur = 360;
    const out = [];
    for (let i = 0; i < busy.length; i++) {
      if (busy[i][0] > cur) out.push([safeMinsToTime(cur), safeMinsToTime(busy[i][0])].join('-'));
      cur = Math.max(cur, busy[i][1]);
    }
    if (cur < 1380) out.push([safeMinsToTime(cur), safeMinsToTime(1380)].join('-'));
    return out.length ? out.join(', ') : 'ไม่มีเวลาว่าง';
  }

  function buildSystemPrompt() {
    const u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : {};
    const today = safeTodayStr();
    const dow = new Date().getDay();
    const items = Array.isArray(u.items) ? u.items : [];

    const classes = items.filter(it => it && it.type === 'class').map(c => {
      const left = Math.max(0, Number(c.maxAbs ?? 3) - Number(c.absentCount || 0));
      return (c.code ? '[' + c.code + '] ' : '') + c.name +
        ' (วัน' + (DAY_NAMES_TH[Number(c.day)] || c.day) + ' ' + c.start + '-' + c.end +
        (c.room ? ', ห้อง ' + c.room : '') + (c.sec ? ', Sec ' + c.sec : '') +
        ', เหลือโควตาขาด ' + left + ' ครั้ง)';
    }).join(' | ') || 'ไม่มี';

    const makeups = items.filter(it => it && it.type === 'makeup').map(m =>
      (m.code ? '[' + m.code + '] ' : '') + m.name + ' (' + (m.date || '-') + ' ' + m.start + '-' + m.end + (m.done ? ', เข้าเรียนแล้ว' : ', ยังไม่เข้าเรียน') + ')'
    ).join(' | ') || 'ไม่มี';

    const pending = items.filter(it => it && it.type !== 'class' && it.type !== 'makeup' && !it.done).map(t =>
      '[' + (t.type || 'task') + '] ' + t.name + ' (' + (t.date || today) + ' ' + t.start + '-' + t.end + (t.detail ? ' - ' + t.detail : '') + ')'
    ).join(' | ') || 'ไม่มี';

    const dq = (u.dailyQuest && u.dailyQuest.date === today)
      ? ('[' + String(u.dailyQuest.tier || 'easy').toUpperCase() + '] ' + (u.dailyQuest.thTitle || u.dailyQuest.title || '') + ' (' + u.dailyQuest.status + ')')
      : 'ยังไม่ได้รับเควสวันนี้';

    return [
      'คุณคือ LifeFlow Omni-AI เพื่อนคู่คิดและผู้ช่วยส่วนตัวในแอป LifeFlow ตอบเป็นกันเอง สนุก เข้าใจง่าย กระชับ',
      'กฎสำคัญ: ห้ามยัดเยียดเวลาอ่านหนังสือหรือตารางเวลาหากผู้ใช้แค่ทักทายหรือคุยเล่น แต่ถ้าผู้ใช้ขอให้ช่วยจัดเวลาอ่านหนังสือ ให้เลือกจากช่วงเวลาว่างวันนี้และระบุรูปแบบ HH:MM-HH:MM เสมอ',
      '=== ข้อมูลผู้ใช้ปัจจุบัน ===',
      '• วันเวลา: วัน' + (DAY_NAMES_TH[dow] || '') + 'ที่ ' + today,
      '• ผู้ใช้: ' + (u.name || u.id || 'ผู้ใช้งาน') + ' | Points: ' + (u.points || 0) + ' | HP: ' + (u.hp ?? 100) + '% | Lv.' + (u.rpgLevel || Math.max(1, Math.floor((u.points || 0) / 20) + 1)),
      '• วิชาเรียน & โควตาขาด: ' + classes,
      '• คาบชดเชย: ' + makeups,
      '• งานค้าง: ' + pending,
      '• เวลาว่างวันนี้: ' + computeFreeSlotsText(today),
      '• Daily Quest: ' + dq
    ].join('\n');
  }

  async function requestGeminiCorsSafe(apiKey, userMsg, sysPrompt) {
    const contents = _history.slice(-10).map(m => ({
      role: m.role === 'model' ? 'model' : 'user',
      parts: [{ text: m.text }]
    }));
    contents.push({ role: 'user', parts: [{ text: userMsg }] });

    let lastErr = null;
    for (let i = 0; i < PRIMARY_MODELS.length; i++) {
      const model = PRIMARY_MODELS[i];
      try {
        // ใช้ ?key= และไม่ใส่ custom headers เพื่อเลี่ยง CORS Preflight 100%
        const res = await fetchWithTimeout(
          buildGenerateUrl(model, apiKey),
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: sysPrompt }] },
              contents: contents
            })
          },
          REQUEST_TIMEOUT_MS
        );

        const data = await res.json();
        if (!res.ok) {
          lastErr = new Error((data && data.error && data.error.message) || ('HTTP ' + res.status));
          continue;
        }

        const text = data?.candidates?.[0]?.content?.parts
          ?.map(p => (p && p.text) ? p.text : '')
          .join('')
          .trim();

        if (text) return text;
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error('เชื่อมต่อ API ไม่สำเร็จ');
  }

  function appendScheduleBtnIfAny(el, text) {
    const m = String(text || '').match(/\b([01]\d|2[0-3]):([0-5]\d)\s*-\s*([01]\d|2[0-3]):([0-5]\d)\b/);
    if (!m) return;
    const st = [m[1], m[2]].join(':');
    const en = [m[3], m[4]].join(':');
    const sMin = safeTimeToMins(st);
    const eMin = safeTimeToMins(en);
    if (eMin <= sMin) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary btn-sm';
    btn.style.cssText = 'display:block;margin-top:8px;';
    btn.textContent = '+ ลงตารางอ่านหนังสือวันนี้ (' + st + '-' + en + ')';
    btn.onclick = function() {
      if (typeof currentUser === 'undefined' || !currentUser) return;
      if (!Array.isArray(currentUser.items)) currentUser.items = [];
      currentUser.items.push({
        id: 'ai_' + Date.now(),
        type: 'reading',
        name: 'อ่านหนังสือ (AI แนะนำ)',
        date: safeTodayStr(),
        start: st,
        end: en,
        hours: Math.max(0.5, Number(((eMin - sMin) / 60).toFixed(1))),
        done: false
      });
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();
      btn.textContent = '✓ ลงตารางเรียบร้อย';
      btn.disabled = true;
    };
    el.appendChild(btn);
  }

  window.sendChat = async function(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (_busy) return;

    const input = document.getElementById('chatInput');
    const box = document.getElementById('chatMsgs');
    if (!input || !box) return;

    const q = input.value.trim();
    if (!q) return;
    input.value = '';

    const uid = (typeof currentUser !== 'undefined' && currentUser && currentUser.id) ? String(currentUser.id) : 'guest';
    if (_lastUid !== uid) {
      _lastUid = uid;
      _history = [];
    }

    const uDiv = document.createElement('div');
    uDiv.className = 'msg-user';
    uDiv.textContent = q;
    box.appendChild(uDiv);

    const aiDiv = document.createElement('div');
    aiDiv.className = 'msg-ai';
    aiDiv.textContent = 'กำลังคิดคำตอบ...';
    box.appendChild(aiDiv);
    box.scrollTop = box.scrollHeight;

    _busy = true;
    try {
      const apiKey = await resolveApiKey();
      if (!apiKey) {
        aiDiv.textContent = 'ยังไม่ได้ตั้งค่า Gemini API Key ในระบบ (systemConfig/geminiApiKey หรือหน้าตั้งค่า)';
        return;
      }

      const reply = await requestGeminiCorsSafe(apiKey, q, buildSystemPrompt());
      _history.push({ role: 'user', text: q });
      _history.push({ role: 'model', text: reply });
      if (_history.length > MAX_LOCAL_HISTORY) _history = _history.slice(-MAX_LOCAL_HISTORY);

      aiDiv.textContent = reply;
      appendScheduleBtnIfAny(aiDiv, reply);
    } catch (err) {
      const u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : {};
      const free = computeFreeSlotsText(safeTodayStr());
      aiDiv.textContent =
        'เชื่อมต่อ AI ไม่สำเร็จชั่วคราว:\n' +
        '• แต้มสะสม: ' + (u.points || 0) + ' pts | HP: ' + (u.hp ?? 100) + '%\n' +
        '• เวลาว่างวันนี้: ' + free + '\n\n' +
        '(สาเหตุ: ' + (err && err.message ? err.message : 'Network/CORS error') + ')';
    } finally {
      _busy = false;
      box.scrollTop = box.scrollHeight;
    }
  };
})();
/* === 49. DYNAMIC LISTMODELS AUTO-DISCOVERY & OMNI-AI CHAT === */
(function initPart49DynamicListModelsOmniChat() {
  var FB_CONFIG_URL = [
    'https:/',
    'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app',
    'systemConfig',
    'geminiApiKey.json'
  ].join('/');

  var GEMINI_API_BASE = [
    'https:/',
    'generativelanguage.googleapis.com',
    'v1beta'
  ].join('/');

  var FALLBACK_MODELS = [
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-flash-lite-latest',
    'gemini-flash-latest'
  ];

  var _cachedApiKey = '';
  var _cachedModels = null;
  var _chatHistory = [];

  function isEnMode() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser && currentUser.settings && currentUser.settings.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function safeToday() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    var d = new Date();
    var yyyy = d.getFullYear();
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    return yyyy + '-' + mm + '-' + dd;
  }

  function safeMinsToTime(m) {
    if (typeof window.minsToTime === 'function') return window.minsToTime(m);
    var hh = String(Math.floor(m / 60)).padStart(2, '0');
    var mm = String(m % 60).padStart(2, '0');
    return hh + ':' + mm;
  }

  function safeTimeToMins(t) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(t);
    var parts = String(t || '0:0').split(':').map(Number);
    return (parts[0] || 0) * 60 + (parts[1] || 0);
  }

  async function resolveGeminiApiKey() {
    var localKey = (typeof currentUser !== 'undefined' && currentUser && currentUser.settings && currentUser.settings.apiKey)
      ? String(currentUser.settings.apiKey).trim()
      : '';
    if (localKey) {
      if (_cachedApiKey !== localKey) {
        _cachedApiKey = localKey;
        _cachedModels = null;
      }
      return localKey;
    }

    try {
      var res = await fetch(FB_CONFIG_URL);
      if (res.ok) {
        var raw = await res.json();
        var fbKey = '';
        if (typeof raw === 'string') fbKey = raw.trim();
        else if (raw && typeof raw === 'object') {
          fbKey = String(raw.key || raw.apiKey || raw.value || '').trim();
        }
        if (fbKey) {
          if (_cachedApiKey !== fbKey) {
            _cachedApiKey = fbKey;
            _cachedModels = null;
          }
          return fbKey;
        }
      }
    } catch (e) {}

    return _cachedApiKey || '';
  }

  function scoreModelPriority(name) {
    var lower = String(name || '').toLowerCase();
    var verMatch = lower.match(/gemini-(\d+(?:\.\d+)?)/);
    var ver = verMatch ? parseFloat(verMatch[1]) : 0;
    var score = ver * 100;

    if (lower.indexOf('flash-lite') !== -1) score += 30;
    else if (lower.indexOf('flash') !== -1) score += 20;
    else if (lower.indexOf('pro') !== -1) score += 10;

    if (lower.indexOf('latest') !== -1) score += 15;
    if (lower.indexOf('exp') !== -1 || lower.indexOf('preview') !== -1) score -= 5;
    return score;
  }

  async function discoverAvailableGeminiModels(apiKey) {
    if (Array.isArray(_cachedModels) && _cachedModels.length > 0) {
      return _cachedModels;
    }

    var discovered = [];
    try {
      var listUrl = [GEMINI_API_BASE, 'models'].join('/') + '?key=' + encodeURIComponent(apiKey);
      // ยิง GET แบบไม่ใส่ Custom Header เพื่อป้องกัน CORS Preflight บน iOS Safari / Android
      var res = await fetch(listUrl);
      if (res.ok) {
        var data = await res.json();
        var modelsList = Array.isArray(data && data.models) ? data.models : [];
        for (var i = 0; i < modelsList.length; i++) {
          var m = modelsList[i];
          if (!m || !m.name) continue;
          var methods = Array.isArray(m.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
          if (methods.indexOf('generateContent') === -1) continue;

          var cleanName = String(m.name).replace(/^models\//, '').trim();
          var lower = cleanName.toLowerCase();
          if (lower.indexOf('gemini') === -1) continue;
          if (
            lower.indexOf('embedding') !== -1 ||
            lower.indexOf('imagen') !== -1 ||
            lower.indexOf('veo') !== -1 ||
            lower.indexOf('tts') !== -1 ||
            lower.indexOf('aqa') !== -1
          ) {
            continue;
          }
          discovered.push(cleanName);
        }
      }
    } catch (e) {}

    discovered.sort(function(a, b) {
      return scoreModelPriority(b) - scoreModelPriority(a);
    });

    var combined = [];
    var seen = {};
    var pool = discovered.concat(FALLBACK_MODELS);
    for (var j = 0; j < pool.length; j++) {
      var id = pool[j];
      if (id && !seen[id]) {
        seen[id] = true;
        combined.push(id);
      }
    }

    _cachedModels = combined;
    return combined;
  }

  function buildOmniUserContext() {
    if (typeof currentUser === 'undefined' || !currentUser) {
      return 'ผู้ใช้: Guest (ยังไม่ได้เข้าสู่ระบบ)';
    }

    var u = currentUser;
    var today = safeToday();
    var dayNames = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
    var items = Array.isArray(u.items) ? u.items : [];

    var pts = Number(u.points) || 0;
    var hp = u.hp !== undefined ? u.hp : 100;
    var lv = u.rpgLevel || (Math.max(1, Math.floor(pts / 20) + 1));
    var exp = u.rpgExp !== undefined ? u.rpgExp : pts;
    var streak = u.streak || u.loginStreak || 0;
    var partnerName = (u.bioData && u.bioData.partnerName) || u.partnerName || 'คู่ใจสายวินัย';

    var examText = 'ยังไม่ตั้งวันสอบ';
    if (u.exam && u.exam.name && u.exam.date) {
      examText = u.exam.name + ' (วันที่ ' + u.exam.date + ')';
    }

    var classLines = [];
    var makeupLines = [];
    var pendingLines = [];

    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it) continue;
      if (it.type === 'class') {
        var dName = dayNames[Number(it.day)] || '';
        var roomStr = it.room ? ' ห้อง ' + it.room : '';
        var secStr = it.sec ? ' Sec ' + it.sec : '';
        var maxA = Number(it.maxAbs) || 0;
        var usedA = Number(it.absentCount) || 0;
        var remA = Math.max(0, maxA - usedA);
        classLines.push(
          (it.code ? '[' + it.code + '] ' : '') +
          it.name + ' (วัน' + dName + ' ' + it.start + '-' + it.end + roomStr + secStr +
          ' | เหลือโควตาขาด ' + remA + '/' + maxA + ' ครั้ง)'
        );
      } else if (it.type === 'makeup') {
        if (!it.done) {
          makeupLines.push(
            it.name + ' (' + (it.date || '') + ' ' + it.start + '-' + it.end +
            (it.room ? ' ห้อง ' + it.room : '') + ')'
          );
        }
      } else if (!it.done) {
        pendingLines.push(
          '[' + (it.type || 'task') + '] ' + it.name +
          ' (' + (it.date || 'วันนี้') + ' ' + (it.start || '') + '-' + (it.end || '') + ')'
        );
      }
    }

    var freeTodayText = 'ไม่ทราบ';
    if (typeof window.getFreeSlotsForDate === 'function') {
      try {
        var slots = window.getFreeSlotsForDate(today) || [];
        freeTodayText = slots.length
          ? slots.map(function(s) { return safeMinsToTime(s[0]) + '-' + safeMinsToTime(s[1]); }).join(', ')
          : 'ไม่มีเวลาว่างเหลือแล้ว';
      } catch (e) {}
    }

    var questText = 'ไม่มีข้อมูลเควส';
    if (u.dailyQuest) {
      var dq = u.dailyQuest;
      questText = (dq.thTitle || dq.enTitle || 'เควสประจำวัน') +
        ' [' + (dq.tier || 'normal') + ' | สถานะ: ' + (dq.status || 'pending') + ']';
    }

    var invText = 'Skip Pass: ' + ((u.inv && u.inv.skip) || 0) + ', Freeze: ' + ((u.inv && u.inv.freeze) || 0);
    if (u.pvpArsenal && typeof u.pvpArsenal === 'object') {
      var pvpKeys = Object.keys(u.pvpArsenal).filter(function(k) { return Number(u.pvpArsenal[k]) > 0; });
      if (pvpKeys.length > 0) {
        invText += ' | คลัง PvP: ' + pvpKeys.map(function(k) { return k + ' x' + u.pvpArsenal[k]; }).join(', ');
      }
    }

    return [
      'วันที่ปัจจุบัน: ' + today,
      'ชื่อผู้ใช้: ' + (u.name || u.id || 'นักศึกษา'),
      'สถานะ RPG: Lv.' + lv + ' | EXP: ' + exp + ' | แต้มสะสม: ' + pts + ' pts | HP: ' + hp + '% | สตรีค: ' + streak + ' วัน',
      'พาร์ทเนอร์: ' + partnerName,
      'วันสอบถัดไป: ' + examText,
      'ตารางวิชาเรียน: ' + (classLines.length ? classLines.join(' ; ') : 'ไม่มี'),
      'คาบเรียนชดเชยค้าง: ' + (makeupLines.length ? makeupLines.join(' ; ') : 'ไม่มี'),
      'งานค้าง/อ่านหนังสือ/ออกกำลังกาย: ' + (pendingLines.length ? pendingLines.join(' ; ') : 'ไม่มี'),
      'เวลาว่างวันนี้: ' + freeTodayText,
      'เควสประจำวัน: ' + questText,
      'คลังไอเทม & PvP: ' + invText
    ].join('\n');
  }

  function buildSystemInstructionText(enMode) {
    var ctx = buildOmniUserContext();
    if (enMode) {
      return [
        'You are LifeFlow Omni-AI: a witty, warm, supportive best friend and smart personal study tutor.',
        'You have complete real-time access to the user’s app status below so you can answer any question about their schedule, attendance quota, grades, quests, PvP arsenal, or casual life topics:',
        '--- USER APP DATA ---',
        ctx,
        '---------------------',
        'RULES:',
        '1. Chat naturally like a close friend! Do NOT force or push study schedules if the user is just saying hi, venting, joking, or chatting casually.',
        '2. Only suggest a specific study/work time block in exact HH:MM-HH:MM format (e.g., 19:30-21:00) when the user asks to plan time, study, or clear tasks, using their actual free slots.',
        '3. Keep replies concise, helpful, and natural.'
      ].join('\n');
    }

    return [
      'คุณคือ LifeFlow Omni-AI เพื่อนสนิทสายลุยและติวเตอร์ส่วนตัวที่ฉลาด คุยสนุก เป็นกันเอง และรู้ข้อมูลในแอป LifeFlow ของผู้ใช้ครบทุกอย่าง',
      'ข้อมูลสถานะปัจจุบันของผู้ใช้:',
      '--- ข้อมูลในแอป ---',
      ctx,
      '------------------',
      'กติกาการตอบ:',
      '1. คุยเล่น ปรึกษาปัญหาชีวิต การเรียน บัญชี/ภาษี หรือถามสถานะในแอปได้ทุกเรื่อง ตอบเป็นธรรมชาติเหมือนเพื่อนสนิทหรือติวเตอร์ใจดี',
      '2. ห้ามยัดเยียดตารางเวลาหรือสั่งให้อ่านหนังสือ หากผู้ใช้แค่ทักทาย ชวนคุยเล่น หรือระบายความเครียด',
      '3. เฉพาะเมื่อผู้ใช้ขอให้ช่วยจัดเวลา อ่านหนังสือ หรือวางแผนเคลียร์งานเท่านั้น ให้แนะนำช่วงเวลาว่างจริงเป็นรูปแบบ HH:MM-HH:MM (เช่น 19:30-21:00) เพื่อให้ระบบสร้างปุ่มลงตารางให้อัตโนมัติ',
      '4. ตอบกระชับ ชัดเจน อ่านง่าย'
    ].join('\n');
  }

  function appendChatBubble(box, className, text, id) {
    var div = document.createElement('div');
    div.className = className;
    if (id) div.id = id;
    div.textContent = text;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
    return div;
  }

  window.sendChat = async function(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();

    var input = document.getElementById('chatInput');
    var box = document.getElementById('chatMsgs');
    if (!input || !box) return;

    var q = String(input.value || '').trim();
    if (!q) return;
    input.value = '';

    var enMode = isEnMode();
    appendChatBubble(box, 'msg-user', q);

    var apiKey = await resolveGeminiApiKey();
    if (!apiKey) {
      appendChatBubble(
        box,
        'msg-ai',
        enMode
          ? 'API Key not found in Settings or Firebase (/systemConfig/geminiApiKey). Please add your Gemini API Key first.'
          : 'ไม่พบ API Key ทั้งในหน้าตั้งค่าและระบบกลาง Firebase กรุณาใส่ Gemini API Key ก่อนใช้งานครับ'
      );
      return;
    }

    var msgId = 'ai_p49_' + Date.now();
    var aiBubble = appendChatBubble(
      box,
      'msg-ai',
      enMode ? 'Thinking...' : 'กำลังคิด...',
      msgId
    );

    _chatHistory.push({
      role: 'user',
      parts: [{ text: q }]
    });
    if (_chatHistory.length > 12) {
      _chatHistory = _chatHistory.slice(_chatHistory.length - 12);
    }

    try {
      var candidateModels = await discoverAvailableGeminiModels(apiKey);
      var sysText = buildSystemInstructionText(enMode);
      var ans = '';
      var lastErrorMsg = '';

      for (var i = 0; i < candidateModels.length; i++) {
        var modelId = candidateModels[i];
        var postUrl = [GEMINI_API_BASE, 'models', encodeURIComponent(modelId) + ':generateContent'].join('/') +
          '?key=' + encodeURIComponent(apiKey);

        try {
          var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
          var timer = controller ? setTimeout(function() { controller.abort(); }, 15000) : null;

          var res = await fetch(postUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: sysText }]
              },
              contents: _chatHistory,
              generationConfig: {
                temperature: 0.75,
                maxOutputTokens: 900
              }
            }),
            signal: controller ? controller.signal : undefined
          });

          if (timer) clearTimeout(timer);

          var data = await res.json().catch(function() { return {}; });
          if (res.ok && data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) {
            var parts = data.candidates[0].content.parts;
            var collected = '';
            for (var p = 0; p < parts.length; p++) {
              if (parts[p] && parts[p].text) collected += parts[p].text;
            }
            if (collected.trim()) {
              ans = collected.trim();
              break;
            }
          }

          var errDetail = (data && data.error && data.error.message) ? data.error.message : ('HTTP ' + res.status);
          lastErrorMsg = '[' + modelId + '] ' + errDetail;

          // หากติด Error เรื่องโมเดลหมดอายุ / ไม่รองรับ / โควตาเต็ม ให้วนลองโมเดลถัดไปทันที
          if (res.status === 404 || res.status === 400 || res.status === 429 || res.status === 503) {
            continue;
          }
        } catch (fetchErr) {
          lastErrorMsg = '[' + modelId + '] ' + (fetchErr && fetchErr.message ? fetchErr.message : 'Network error');
          continue;
        }
      }

      if (!ans) {
        _cachedModels = null;
        _chatHistory.pop();
        aiBubble.textContent = (enMode ? 'AI Error: ' : 'ไม่สามารถเชื่อมต่อ AI ได้: ') + (lastErrorMsg || 'Unknown error');
        box.scrollTop = box.scrollHeight;
        return;
      }

      _chatHistory.push({
        role: 'model',
        parts: [{ text: ans }]
      });
      if (_chatHistory.length > 12) {
        _chatHistory = _chatHistory.slice(_chatHistory.length - 12);
      }

      aiBubble.textContent = ans;

      // แสดงปุ่ม "+ ลงตารางอ่านหนังสือวันนี้ (HH:MM-HH:MM)" เฉพาะเมื่อ AI แนะนำช่วงเวลาจริง
      var timeMatch = ans.match(/\b([01]?\d|2[0-3]):([0-5]\d)\s*-\s*([01]?\d|2[0-3]):([0-5]\d)\b/);
      if (timeMatch) {
        var st = String(timeMatch[1]).padStart(2, '0') + ':' + timeMatch[2];
        var en = String(timeMatch[3]).padStart(2, '0') + ':' + timeMatch[4];
        var diffMins = safeTimeToMins(en) - safeTimeToMins(st);

        if (diffMins > 0) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn-primary btn-sm';
          btn.style.cssText = 'display:block; margin-top:8px;';
          btn.textContent = enMode
            ? '+ Add Study Slot Today (' + st + '-' + en + ')'
            : '+ ลงตารางอ่านหนังสือวันนี้ (' + st + '-' + en + ')';

          btn.onclick = function() {
            if (typeof currentUser === 'undefined' || !currentUser) return;
            if (!Array.isArray(currentUser.items)) currentUser.items = [];
            var hrs = Math.max(0.5, Number((diffMins / 60).toFixed(1)));
            currentUser.items.push({
              id: 'ai_' + Date.now(),
              type: 'reading',
              name: enMode ? 'Study Session (AI Suggested)' : 'อ่านหนังสือ (AI จัดให้)',
              date: safeToday(),
              start: st,
              end: en,
              hours: hrs,
              done: false
            });
            if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
            if (typeof window.renderAll === 'function') window.renderAll();
            btn.textContent = enMode ? '✓ Added to Schedule' : '✓ ลงตารางเรียบร้อย';
            btn.disabled = true;
          };
          aiBubble.appendChild(btn);
        }
      }
    } catch (err) {
      _chatHistory.pop();
      aiBubble.textContent = (enMode ? 'Network Error: ' : 'เครือข่ายขัดข้อง: ') + (err && err.message ? err.message : '');
    }

    box.scrollTop = box.scrollHeight;
  };
})();
/* === 50. AQ-KEY HEADER AUTH & MULTI-PROVIDER OMNI-AI CHAT === */
(function initPart50MultiProviderOmniChat() {
  var FB_CONFIG_URL = [
    'https:/',
    'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app',
    'systemConfig',
    'geminiApiKey.json'
  ].join('/');

  var GEMINI_V1BETA_BASE = [
    'https:/',
    'generativelanguage.googleapis.com',
    'v1beta'
  ].join('/');

  var GROQ_CHAT_URL = [
    'https:/',
    'api.groq.com',
    'openai',
    'v1',
    'chat',
    'completions'
  ].join('/');

  var OPENROUTER_CHAT_URL = [
    'https:/',
    'openrouter.ai',
    'api',
    'v1',
    'chat',
    'completions'
  ].join('/');

  var GEMINI_MODELS = [
    'gemini-3.5-flash',
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash',
    'gemini-flash-latest'
  ];

  var _chatHistory = [];

  function isEnMode() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser && currentUser.settings && currentUser.settings.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function safeToday() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    var d = new Date();
    var yyyy = d.getFullYear();
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    return yyyy + '-' + mm + '-' + dd;
  }

  function safeMinsToTime(m) {
    if (typeof window.minsToTime === 'function') return window.minsToTime(m);
    var hh = String(Math.floor(m / 60)).padStart(2, '0');
    var mm = String(m % 60).padStart(2, '0');
    return hh + ':' + mm;
  }

  function safeTimeToMins(t) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(t);
    var parts = String(t || '0:0').split(':').map(Number);
    return (parts[0] || 0) * 60 + (parts[1] || 0);
  }

  function cleanKeyString(raw) {
    return String(raw || '').replace(/^["']|["']$/g, '').trim();
  }

  async function resolveOmniApiKey() {
    var localKey = (typeof currentUser !== 'undefined' && currentUser && currentUser.settings && currentUser.settings.apiKey)
      ? cleanKeyString(currentUser.settings.apiKey)
      : '';
    if (localKey) return localKey;

    try {
      var res = await fetch(FB_CONFIG_URL);
      if (res.ok) {
        var data = await res.json();
        var fbKey = '';
        if (typeof data === 'string') {
          fbKey = cleanKeyString(data);
        } else if (data && typeof data === 'object') {
          fbKey = cleanKeyString(data.key || data.apiKey || data.value || '');
        }
        if (fbKey) return fbKey;
      }
    } catch (e) {}

    return '';
  }

  function buildOmniUserContext() {
    if (typeof currentUser === 'undefined' || !currentUser) {
      return 'ผู้ใช้: Guest (ยังไม่ได้เข้าสู่ระบบ)';
    }

    var u = currentUser;
    var today = safeToday();
    var dayNames = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
    var items = Array.isArray(u.items) ? u.items : [];

    var pts = Number(u.points) || 0;
    var hp = u.hp !== undefined ? u.hp : 100;
    var lv = u.rpgLevel || (Math.max(1, Math.floor(pts / 20) + 1));

    var classLines = [];
    var makeupLines = [];
    var pendingLines = [];

    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it) continue;
      if (it.type === 'class') {
        var dName = dayNames[Number(it.day)] || '';
        var roomStr = it.room ? ' ห้อง ' + it.room : '';
        var secStr = it.sec ? ' Sec ' + it.sec : '';
        var maxA = Number(it.maxAbs) || 0;
        var usedA = Number(it.absentCount) || 0;
        var remA = Math.max(0, maxA - usedA);
        classLines.push(
          (it.code ? '[' + it.code + '] ' : '') +
          it.name + ' (วัน' + dName + ' ' + it.start + '-' + it.end + roomStr + secStr +
          ' | เหลือโควตาขาด ' + remA + '/' + maxA + ' ครั้ง)'
        );
      } else if (it.type === 'makeup') {
        if (!it.done) {
          makeupLines.push(
            it.name + ' (' + (it.date || '') + ' ' + it.start + '-' + it.end +
            (it.room ? ' ห้อง ' + it.room : '') + ')'
          );
        }
      } else if (!it.done) {
        pendingLines.push(
          '[' + (it.type || 'task') + '] ' + it.name +
          ' (' + (it.date || 'วันนี้') + ' ' + (it.start || '') + '-' + (it.end || '') + ')'
        );
      }
    }

    var freeTodayText = 'ไม่ทราบ';
    if (typeof window.getFreeSlotsForDate === 'function') {
      try {
        var slots = window.getFreeSlotsForDate(today) || [];
        freeTodayText = slots.length
          ? slots.map(function(s) { return safeMinsToTime(s[0]) + '-' + safeMinsToTime(s[1]); }).join(', ')
          : 'ไม่มีเวลาว่างเหลือแล้ว';
      } catch (e) {}
    }

    var questText = 'ไม่มีข้อมูลเควส';
    if (u.dailyQuest) {
      var dq = u.dailyQuest;
      questText = (dq.thTitle || dq.enTitle || 'เควสประจำวัน') +
        ' [' + (dq.tier || 'normal') + ' | สถานะ: ' + (dq.status || 'pending') + ']';
    }

    return [
      'วันที่ปัจจุบัน: ' + today,
      'ชื่อผู้ใช้: ' + (u.name || u.id || 'นักศึกษา'),
      'สถานะ RPG: Lv.' + lv + ' | แต้มสะสม (points): ' + pts + ' | เลือด (HP): ' + hp + '%',
      'รายวิชาเรียน: ' + (classLines.length ? classLines.join(' ; ') : 'ไม่มี'),
      'คาบชดเชยค้าง: ' + (makeupLines.length ? makeupLines.join(' ; ') : 'ไม่มี'),
      'งานค้าง/กิจกรรม: ' + (pendingLines.length ? pendingLines.join(' ; ') : 'ไม่มี'),
      'เวลาว่างวันนี้: ' + freeTodayText,
      'สถานะ dailyQuest: ' + questText
    ].join('\n');
  }

  function buildSystemInstructionText(enMode) {
    var ctx = buildOmniUserContext();
    if (enMode) {
      return [
        'You are LifeFlow Omni-AI: a friendly, witty study buddy and personal tutor who knows everything in the user’s LifeFlow app.',
        'Current user status:',
        '--- APP DATA ---',
        ctx,
        '----------------',
        'Rules:',
        '1. Chat naturally like a close friend! You can banter, discuss study problems, or answer any question about their app status.',
        '2. Do NOT force or push study schedules if the user is merely greeting you or chatting casually.',
        '3. Only suggest a specific study time block in exact HH:MM-HH:MM format (e.g., 19:30-21:00) when the user asks you to arrange study time or clear tasks, based on their real free slots.',
        '4. Keep answers concise, warm, and easy to read.'
      ].join('\n');
    }

    return [
      'คุณคือ LifeFlow Omni-AI เพื่อนคู่คิดและติวเตอร์ส่วนตัวที่คุยสนุก เป็นกันเอง และรอบรู้ข้อมูลทั้งหมดในแอป LifeFlow ของผู้ใช้',
      'ข้อมูลสถานะปัจจุบันของผู้ใช้:',
      '--- ข้อมูลในแอป ---',
      ctx,
      '------------------',
      'กติกา:',
      '1. คุยเล่น ปรึกษาปัญหาการเรียน หรือตอบคำถามเกี่ยวกับสถานะในแอปได้ทุกเรื่อง ตอบอย่างเป็นธรรมชาติเหมือนเพื่อนสนิทและติวเตอร์ใจดี',
      '2. ห้ามยัดเยียดตารางเวลาหรือสั่งให้อ่านหนังสือ หากผู้ใช้แค่ทักทายหรือชวนคุยเล่น',
      '3. แนะนำช่วงเวลาอ่านหนังสือเป็นรูปแบบ HH:MM-HH:MM (เช่น 19:30-21:00) เฉพาะเมื่อผู้ใช้ขอให้ช่วยจัดเวลาอ่านหนังสือหรือวางแผนเคลียร์งาน โดยอ้างอิงจากเวลาว่างจริงวันนี้',
      '4. ตอบกระชับ ชัดเจน อ่านง่าย'
    ].join('\n');
  }

  function appendChatBubble(box, className, text, id) {
    var div = document.createElement('div');
    div.className = className;
    if (id) div.id = id;
    div.textContent = text;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
    return div;
  }

  async function callOpenAICompatibleProvider(endpointUrl, apiKey, modelName, sysText, historyList, extraHeaders) {
    var messages = [{ role: 'system', content: sysText }];
    for (var i = 0; i < historyList.length; i++) {
      var h = historyList[i];
      var roleName = h.role === 'model' ? 'assistant' : 'user';
      var txt = (h.parts && h.parts[0] && h.parts[0].text) ? h.parts[0].text : '';
      if (txt) messages.push({ role: roleName, content: txt });
    }

    var headers = {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + apiKey
    };
    if (extraHeaders && typeof extraHeaders === 'object') {
      var keys = Object.keys(extraHeaders);
      for (var k = 0; k < keys.length; k++) {
        headers[keys[k]] = extraHeaders[keys[k]];
      }
    }

    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = controller ? setTimeout(function() { controller.abort(); }, 18000) : null;

    var res = await fetch(endpointUrl, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({
        model: modelName,
        messages: messages,
        temperature: 0.75,
        max_tokens: 900
      }),
      signal: controller ? controller.signal : undefined
    });

    if (timer) clearTimeout(timer);

    var data = await res.json().catch(function() { return {}; });
    if (res.ok && data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) {
      return { ok: true, text: String(data.choices[0].message.content).trim() };
    }

    var errMsg = (data && data.error && data.error.message) ? data.error.message : ('HTTP ' + res.status);
    return { ok: false, status: res.status, error: '[' + modelName + '] ' + errMsg };
  }

  async function callGeminiProvider(apiKey, sysText, historyList) {
    var isAqKey = apiKey.indexOf('AQ.') === 0;
    var lastErr = '';
    var lastStatus = 0;

    for (var i = 0; i < GEMINI_MODELS.length; i++) {
      var modelId = GEMINI_MODELS[i];
      var baseModelUrl = [
        GEMINI_V1BETA_BASE,
        'models',
        encodeURIComponent(modelId) + ':generateContent'
      ].join('/');

      var postUrl = isAqKey
        ? baseModelUrl
        : (baseModelUrl + '?key=' + encodeURIComponent(apiKey));

      var headers = { 'Content-Type': 'application/json' };
      if (isAqKey) {
        headers['x-goog-api-key'] = apiKey;
      }

      try {
        var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var timer = controller ? setTimeout(function() { controller.abort(); }, 15000) : null;

        var res = await fetch(postUrl, {
          method: 'POST',
          headers: headers,
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: sysText }]
            },
            contents: historyList,
            generationConfig: {
              temperature: 0.75,
              maxOutputTokens: 900
            }
          }),
          signal: controller ? controller.signal : undefined
        });

        if (timer) clearTimeout(timer);

        var data = await res.json().catch(function() { return {}; });
        if (
          res.ok &&
          data &&
          data.candidates &&
          data.candidates[0] &&
          data.candidates[0].content &&
          Array.isArray(data.candidates[0].content.parts)
        ) {
          var parts = data.candidates[0].content.parts;
          var collected = '';
          for (var p = 0; p < parts.length; p++) {
            if (parts[p] && parts[p].text) collected += parts[p].text;
          }
          if (collected.trim()) {
            return { ok: true, text: collected.trim() };
          }
        }

        lastStatus = res.status;
        var errDetail = (data && data.error && data.error.message) ? data.error.message : ('HTTP ' + res.status);
        lastErr = '[' + modelId + '] ' + errDetail;

        if (
          isAqKey &&
          (res.status === 401 || String(errDetail).indexOf('ACCESS_TOKEN_TYPE_UNSUPPORTED') !== -1)
        ) {
          return {
            ok: false,
            status: res.status,
            isAqUnsupported: true,
            error: lastErr
          };
        }

        if (res.status === 404 || res.status === 400 || res.status === 429 || res.status === 503) {
          continue;
        }
      } catch (e) {
        lastErr = '[' + modelId + '] ' + (e && e.message ? e.message : 'Network error');
        continue;
      }
    }

    return { ok: false, status: lastStatus, error: lastErr || 'Gemini request failed' };
  }

  window.sendChat = async function(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();

    var input = document.getElementById('chatInput');
    var box = document.getElementById('chatMsgs');
    if (!input || !box) return;

    var q = String(input.value || '').trim();
    if (!q) return;
    input.value = '';

    var enMode = isEnMode();
    appendChatBubble(box, 'msg-user', q);

    var apiKey = await resolveOmniApiKey();
    if (!apiKey) {
      appendChatBubble(
        box,
        'msg-ai',
        enMode
          ? 'No API Key found in Settings or Firebase (/systemConfig/geminiApiKey). Please configure a key first.'
          : 'ไม่พบ API Key ทั้งในหน้าตั้งค่าและระบบกลาง Firebase (systemConfig/geminiApiKey) กรุณาใส่คีย์ก่อนใช้งานครับ'
      );
      return;
    }

    var aiBubble = appendChatBubble(
      box,
      'msg-ai',
      enMode ? 'Thinking...' : 'กำลังคิด...',
      'ai_p50_' + Date.now()
    );

    _chatHistory.push({
      role: 'user',
      parts: [{ text: q }]
    });
    if (_chatHistory.length > 12) {
      _chatHistory = _chatHistory.slice(_chatHistory.length - 12);
    }

    try {
      var sysText = buildSystemInstructionText(enMode);
      var result = null;

      if (apiKey.indexOf('gsk_') === 0) {
        result = await callOpenAICompatibleProvider(
          GROQ_CHAT_URL,
          apiKey,
          'llama-3.3-70b-versatile',
          sysText,
          _chatHistory,
          null
        );
      } else if (apiKey.indexOf('sk-or-') === 0) {
        result = await callOpenAICompatibleProvider(
          OPENROUTER_CHAT_URL,
          apiKey,
          'google/gemini-2.0-flash-001',
          sysText,
          _chatHistory,
          {
            'HTTP-Referer': window.location.origin || ['https:/', 'lovegukaofa-lab.github.io'].join('/'),
            'X-Title': 'LifeFlow Omni-AI'
          }
        );
      } else {
        result = await callGeminiProvider(apiKey, sysText, _chatHistory);
      }

      if (!result || !result.ok || !result.text) {
        _chatHistory.pop();

        if (result && result.isAqUnsupported) {
          var groqUrlDisplay = ['https:/', 'console.groq.com'].join('/');
          aiBubble.textContent =
            'คีย์ AQ. รุ่นใหม่ของ Google ยังติดสิทธิ์ ACCESS_TOKEN_TYPE_UNSUPPORTED (401) บนเบราว์เซอร์ ' +
            'แนะนำให้ไปกดรับคีย์ฟรี (ขึ้นต้นด้วย gsk_...) จาก ' + groqUrlDisplay +
            ' มาวางแทนใน Firebase path systemConfig/geminiApiKey ได้ทันทีครับ ระบบรองรับอัตโนมัติเลย!';
        } else {
          aiBubble.textContent = (enMode ? 'AI Error: ' : 'ไม่สามารถเชื่อมต่อ AI ได้: ') +
            ((result && result.error) ? result.error : 'Unknown error');
        }
        box.scrollTop = box.scrollHeight;
        return;
      }

      var ans = result.text;
      _chatHistory.push({
        role: 'model',
        parts: [{ text: ans }]
      });
      if (_chatHistory.length > 12) {
        _chatHistory = _chatHistory.slice(_chatHistory.length - 12);
      }

      aiBubble.textContent = ans;

      // สร้างปุ่ม + ลงตารางอ่านหนังสือวันนี้ (HH:MM-HH:MM) เฉพาะเมื่อ AI แนะนำช่วงเวลา
      var timeMatch = ans.match(/\b([01]?\d|2[0-3]):([0-5]\d)\s*-\s*([01]?\d|2[0-3]):([0-5]\d)\b/);
      if (timeMatch) {
        var st = String(timeMatch[1]).padStart(2, '0') + ':' + timeMatch[2];
        var en = String(timeMatch[3]).padStart(2, '0') + ':' + timeMatch[4];
        var diffMins = safeTimeToMins(en) - safeTimeToMins(st);

        if (diffMins > 0) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn-primary btn-sm';
          btn.style.cssText = 'display:block; margin-top:8px;';
          btn.textContent = enMode
            ? '+ Add Study Slot Today (' + st + '-' + en + ')'
            : '+ ลงตารางอ่านหนังสือวันนี้ (' + st + '-' + en + ')';

          btn.onclick = function() {
            if (typeof currentUser === 'undefined' || !currentUser) return;
            if (!Array.isArray(currentUser.items)) currentUser.items = [];
            var hrs = Math.max(0.5, Number((diffMins / 60).toFixed(1)));
            currentUser.items.push({
              id: 'ai_' + Date.now(),
              type: 'reading',
              name: enMode ? 'Study Session (AI Suggested)' : 'อ่านหนังสือ (AI จัดให้)',
              date: safeToday(),
              start: st,
              end: en,
              hours: hrs,
              done: false
            });
            if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
            if (typeof window.renderAll === 'function') window.renderAll();
            btn.textContent = enMode ? '✓ Added to Schedule' : '✓ ลงตารางเรียบร้อย';
            btn.disabled = true;
          };
          aiBubble.appendChild(btn);
        }
      }
    } catch (err) {
      _chatHistory.pop();
      aiBubble.textContent = (enMode ? 'Network Error: ' : 'เครือข่ายขัดข้อง: ') + (err && err.message ? err.message : '');
    }

    box.scrollTop = box.scrollHeight;
  };
})();
/* === 51. OPENROUTER FREE ROUTER & ACTIVE FREE MODELS FIX === */
(function initOpenRouterFreeRouter51() {
  const FB_KEY_URL_51 = [
    'https:/',
    'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app',
    'systemConfig',
    'geminiApiKey.json'
  ].join('/');

  const DAY_NAMES_51 = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  let _cachedKey51 = '';
  let _cachedKeyTs51 = 0;
  let _history51 = [];
  let _lastUid51 = null;
  let _busy51 = false;

  function safeToday51() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  }

  function safeMinsToTime51(m) {
    if (typeof window.minsToTime === 'function') return window.minsToTime(m);
    const t = Math.max(0, Math.round(Number(m) || 0));
    return [String(Math.floor(t / 60)).padStart(2, '0'), String(t % 60).padStart(2, '0')].join(':');
  }

  function safeTimeToMins51(str) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(str);
    const p = String(str || '0:0').split(':').map(Number);
    return (p[0] || 0) * 60 + (p[1] || 0);
  }

  async function resolveKey51() {
    const now = Date.now();
    if (_cachedKey51 && (now - _cachedKeyTs51) < 60000) return _cachedKey51;

    try {
      const res = await fetch(FB_KEY_URL_51, { method: 'GET', cache: 'no-store' });
      if (res.ok) {
        const raw = await res.json();
        const k = typeof raw === 'string'
          ? raw.trim()
          : String((raw && (raw.apiKey || raw.key || raw.value || raw.geminiApiKey)) || '').trim();
        if (k) {
          _cachedKey51 = k;
          _cachedKeyTs51 = now;
          return k;
        }
      }
    } catch (e) {}

    if (typeof currentUser !== 'undefined' && currentUser?.settings?.apiKey) {
      return String(currentUser.settings.apiKey).trim();
    }
    return '';
  }

  function getFreeSlots51(today) {
    if (typeof window.getFreeSlotsForDate === 'function') {
      try {
        const s = window.getFreeSlotsForDate(today) || [];
        return s.length ? s.map(p => [safeMinsToTime51(p[0]), safeMinsToTime51(p[1])].join('-')).join(', ') : 'ไม่มีเวลาว่าง';
      } catch (e) {}
    }
    return '06:00-23:00';
  }

  function buildSystemPrompt51() {
    const u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : {};
    const today = safeToday51();
    const dow = new Date().getDay();
    const items = Array.isArray(u.items) ? u.items : [];

    const classes = items.filter(i => i && i.type === 'class').map(c => {
      const left = Math.max(0, Number(c.maxAbs ?? 3) - Number(c.absentCount || 0));
      return (c.code ? '[' + c.code + '] ' : '') + c.name +
        ' (วัน' + (DAY_NAMES_51[Number(c.day)] || c.day) + ' ' + c.start + '-' + c.end +
        (c.room ? ', ห้อง ' + c.room : '') + (c.sec ? ', Sec ' + c.sec : '') +
        ', เหลือโควตาขาด ' + left + ' ครั้ง)';
    }).join(' | ') || 'ไม่มี';

    const makeups = items.filter(i => i && i.type === 'makeup').map(m =>
      (m.code ? '[' + m.code + '] ' : '') + m.name + ' (' + (m.date || '-') + ' ' + m.start + '-' + m.end + ')'
    ).join(' | ') || 'ไม่มี';

    const pending = items.filter(i => i && i.type !== 'class' && i.type !== 'makeup' && !i.done).map(t =>
      '[' + (t.type || 'task') + '] ' + t.name + ' (' + (t.date || today) + ' ' + t.start + '-' + t.end + ')'
    ).join(' | ') || 'ไม่มี';

    const dq = (u.dailyQuest && u.dailyQuest.date === today)
      ? ('[' + String(u.dailyQuest.tier || 'easy').toUpperCase() + '] ' + (u.dailyQuest.thTitle || u.dailyQuest.title || '') + ' (' + u.dailyQuest.status + ')')
      : 'ยังไม่ได้รับเควสวันนี้';

    return [
      'คุณคือ LifeFlow AI เพื่อนคู่คิดและผู้ช่วยส่วนตัวในแอป LifeFlow ตอบเป็นกันเอง สนุก เข้าใจง่าย กระชับ',
      'กฎสำคัญ: ห้ามยัดเยียดเวลาอ่านหนังสือหรือตารางเวลาหากผู้ใช้แค่ทักทายหรือคุยเล่น แต่ถ้าผู้ใช้ขอให้ช่วยจัดเวลาอ่านหนังสือ ให้เลือกจากช่วงเวลาว่างวันนี้และระบุรูปแบบ HH:MM-HH:MM เสมอ',
      '=== ข้อมูลผู้ใช้ปัจจุบัน ===',
      '• วันเวลา: วัน' + (DAY_NAMES_51[dow] || '') + 'ที่ ' + today,
      '• ผู้ใช้: ' + (u.name || u.id || 'ผู้ใช้งาน') + ' | Points: ' + (u.points || 0) + ' | HP: ' + (u.hp ?? 100) + '%',
      '• วิชาเรียน & โควตาขาด: ' + classes,
      '• คาบชดเชย: ' + makeups,
      '• งานค้าง: ' + pending,
      '• เวลาว่างวันนี้: ' + getFreeSlots51(today),
      '• Daily Quest: ' + dq
    ].join('\n');
  }

  async function callOpenRouterWithFallback51(apiKey, userMsg, sysPrompt) {
    const orUrl = ['https:/', 'openrouter.ai', 'api', 'v1', 'chat', 'completions'].join('/');
    const freeModels = [
      'openrouter/free',
      'google/gemma-4-26b-a4b-it:free',
      'google/gemma-4-31b-it:free',
      'nvidia/nemotron-3.5-lightning:free',
      'baidu/ernie-5.5-flash-preview:free'
    ];

    const msgs = [{ role: 'system', content: sysPrompt }]
      .concat(_history51.slice(-10).map(m => ({ role: m.role === 'model' ? 'assistant' : 'user', content: m.text })))
      .concat([{ role: 'user', content: userMsg }]);

    let lastErr = null;
    for (let i = 0; i < freeModels.length; i++) {
      const modelId = freeModels[i];
      try {
        const res = await fetch(orUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + apiKey
          },
          body: JSON.stringify({ model: modelId, messages: msgs })
        });
        const data = await res.json();
        if (!res.ok) {
          lastErr = new Error(data?.error?.message || ('OpenRouter HTTP ' + res.status));
          continue;
        }
        const reply = data?.choices?.[0]?.message?.content?.trim();
        if (reply) return reply;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('เชื่อมต่อ OpenRouter ไม่สำเร็จ');
  }

  function appendScheduleBtn51(el, text) {
    const m = String(text || '').match(/\b([01]\d|2[0-3]):([0-5]\d)\s*-\s*([01]\d|2[0-3]):([0-5]\d)\b/);
    if (!m) return;
    const st = [m[1], m[2]].join(':');
    const en = [m[3], m[4]].join(':');
    const sMin = safeTimeToMins51(st);
    const eMin = safeTimeToMins51(en);
    if (eMin <= sMin) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary btn-sm';
    btn.style.cssText = 'display:block;margin-top:8px;';
    btn.textContent = '+ ลงตารางอ่านหนังสือวันนี้ (' + st + '-' + en + ')';
    btn.onclick = function() {
      if (typeof currentUser === 'undefined' || !currentUser) return;
      if (!Array.isArray(currentUser.items)) currentUser.items = [];
      currentUser.items.push({
        id: 'ai_' + Date.now(),
        type: 'reading',
        name: 'อ่านหนังสือ (AI แนะนำ)',
        date: safeToday51(),
        start: st,
        end: en,
        hours: Math.max(0.5, Number(((eMin - sMin) / 60).toFixed(1))),
        done: false
      });
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();
      btn.textContent = '✓ ลงตารางเรียบร้อย';
      btn.disabled = true;
    };
    el.appendChild(btn);
  }

  window.sendChat = async function(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (_busy51) return;

    const input = document.getElementById('chatInput');
    const box = document.getElementById('chatMsgs');
    if (!input || !box) return;

    const q = input.value.trim();
    if (!q) return;
    input.value = '';

    const uid = (typeof currentUser !== 'undefined' && currentUser?.id) ? String(currentUser.id) : 'guest';
    if (_lastUid51 !== uid) {
      _lastUid51 = uid;
      _history51 = [];
    }

    const uDiv = document.createElement('div');
    uDiv.className = 'msg-user';
    uDiv.textContent = q;
    box.appendChild(uDiv);

    const aiDiv = document.createElement('div');
    aiDiv.className = 'msg-ai';
    aiDiv.textContent = 'กำลังคิดคำตอบ...';
    box.appendChild(aiDiv);
    box.scrollTop = box.scrollHeight;

    _busy51 = true;
    try {
      const apiKey = await resolveKey51();
      if (!apiKey) {
        aiDiv.textContent = 'ไม่พบ API Key ใน Firebase (systemConfig/geminiApiKey)';
        return;
      }

      const reply = await callOpenRouterWithFallback51(apiKey, q, buildSystemPrompt51());
      _history51.push({ role: 'user', text: q });
      _history51.push({ role: 'model', text: reply });
      if (_history51.length > 12) _history51 = _history51.slice(-12);

      aiDiv.textContent = reply;
      appendScheduleBtn51(aiDiv, reply);
    } catch (err) {
      aiDiv.textContent = 'ไม่สามารถเชื่อมต่อ AI ได้: ' + (err?.message || 'เชื่อมต่อไม่สำเร็จ');
    } finally {
      _busy51 = false;
      box.scrollTop = box.scrollHeight;
    }
  };
})();
/* === 52. OPENROUTER AUTH HEADER & KEY SANITIZER FIX === */
(function initOpenRouterAuthFix52() {
  const FB_KEY_URL_52 = [
    'https:/',
    'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app',
    'systemConfig',
    'geminiApiKey.json'
  ].join('/');

  const DAY_NAMES_52 = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  let _history52 = [];
  let _lastUid52 = null;
  let _busy52 = false;

  function cleanApiKey52(rawVal) {
    if (!rawVal) return '';
    let str = '';
    if (typeof rawVal === 'string') {
      str = rawVal;
    } else if (typeof rawVal === 'object') {
      str = String(rawVal.apiKey || rawVal.key || rawVal.value || rawVal.geminiApiKey || '');
    }
    // ตัดช่องว่าง บรรทัดใหม่ และเครื่องหมายฟันหนู "..." หรือ '...' ออกทั้งหมด
    return str.replace(/[\r\n\t"']/g, '').trim();
  }

  function safeToday52() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  }

  function safeMinsToTime52(m) {
    if (typeof window.minsToTime === 'function') return window.minsToTime(m);
    const t = Math.max(0, Math.round(Number(m) || 0));
    return [String(Math.floor(t / 60)).padStart(2, '0'), String(t % 60).padStart(2, '0')].join(':');
  }

  function safeTimeToMins52(str) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(str);
    const p = String(str || '0:0').split(':').map(Number);
    return (p[0] || 0) * 60 + (p[1] || 0);
  }

  async function resolveKey52() {
    try {
      const res = await fetch(FB_KEY_URL_52, { method: 'GET', cache: 'no-store' });
      if (res.ok) {
        const raw = await res.json();
        const k = cleanApiKey52(raw);
        if (k) return k;
      }
    } catch (e) {}

    if (typeof currentUser !== 'undefined' && currentUser?.settings?.apiKey) {
      return cleanApiKey52(currentUser.settings.apiKey);
    }
    return '';
  }

  function getFreeSlots52(today) {
    if (typeof window.getFreeSlotsForDate === 'function') {
      try {
        const s = window.getFreeSlotsForDate(today) || [];
        return s.length ? s.map(p => [safeMinsToTime52(p[0]), safeMinsToTime52(p[1])].join('-')).join(', ') : 'ไม่มีเวลาว่าง';
      } catch (e) {}
    }
    return '06:00-23:00';
  }

  function buildSystemPrompt52() {
    const u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : {};
    const today = safeToday52();
    const dow = new Date().getDay();
    const items = Array.isArray(u.items) ? u.items : [];

    const classes = items.filter(i => i && i.type === 'class').map(c => {
      const left = Math.max(0, Number(c.maxAbs ?? 3) - Number(c.absentCount || 0));
      return (c.code ? '[' + c.code + '] ' : '') + c.name +
        ' (วัน' + (DAY_NAMES_52[Number(c.day)] || c.day) + ' ' + c.start + '-' + c.end +
        (c.room ? ', ห้อง ' + c.room : '') + (c.sec ? ', Sec ' + c.sec : '') +
        ', เหลือโควตาขาด ' + left + ' ครั้ง)';
    }).join(' | ') || 'ไม่มี';

    const makeups = items.filter(i => i && i.type === 'makeup').map(m =>
      (m.code ? '[' + m.code + '] ' : '') + m.name + ' (' + (m.date || '-') + ' ' + m.start + '-' + m.end + ')'
    ).join(' | ') || 'ไม่มี';

    const pending = items.filter(i => i && i.type !== 'class' && i.type !== 'makeup' && !i.done).map(t =>
      '[' + (t.type || 'task') + '] ' + t.name + ' (' + (t.date || today) + ' ' + t.start + '-' + t.end + ')'
    ).join(' | ') || 'ไม่มี';

    const dq = (u.dailyQuest && u.dailyQuest.date === today)
      ? ('[' + String(u.dailyQuest.tier || 'easy').toUpperCase() + '] ' + (u.dailyQuest.thTitle || u.dailyQuest.title || '') + ' (' + u.dailyQuest.status + ')')
      : 'ยังไม่ได้รับเควสวันนี้';

    return [
      'คุณคือ LifeFlow AI เพื่อนคู่คิดและผู้ช่วยส่วนตัวในแอป LifeFlow ตอบเป็นกันเอง สนุก เข้าใจง่าย กระชับ',
      'กฎสำคัญ: ห้ามยัดเยียดเวลาอ่านหนังสือหรือตารางเวลาหากผู้ใช้แค่ทักทายหรือคุยเล่น แต่ถ้าผู้ใช้ขอให้ช่วยจัดเวลาอ่านหนังสือ ให้เลือกจากช่วงเวลาว่างวันนี้และระบุรูปแบบ HH:MM-HH:MM เสมอ',
      '=== ข้อมูลผู้ใช้ปัจจุบัน ===',
      '• วันเวลา: วัน' + (DAY_NAMES_52[dow] || '') + 'ที่ ' + today,
      '• ผู้ใช้: ' + (u.name || u.id || 'ผู้ใช้งาน') + ' | Points: ' + (u.points || 0) + ' | HP: ' + (u.hp ?? 100) + '%',
      '• วิชาเรียน & โควตาขาด: ' + classes,
      '• คาบชดเชย: ' + makeups,
      '• งานค้าง: ' + pending,
      '• เวลาว่างวันนี้: ' + getFreeSlots52(today),
      '• Daily Quest: ' + dq
    ].join('\n');
  }

  async function callOpenRouter52(apiKey, userMsg, sysPrompt) {
    const orUrl = ['https:/', 'openrouter.ai', 'api', 'v1', 'chat', 'completions'].join('/');
    const freeModels = [
      'openrouter/free',
      'google/gemma-4-26b-a4b-it:free',
      'google/gemma-4-31b-it:free',
      'nvidia/nemotron-3.5-lightning:free'
    ];

    const msgs = [{ role: 'system', content: sysPrompt }]
      .concat(_history52.slice(-10).map(m => ({ role: m.role === 'model' ? 'assistant' : 'user', content: m.text })))
      .concat([{ role: 'user', content: userMsg }]);

    const authValue = 'Bearer ' + apiKey;
    const reqHeaders = new Headers();
    reqHeaders.append('Content-Type', 'application/json');
    reqHeaders.append('Authorization', authValue);
    reqHeaders.append('HTTP-Referer', window.location.origin || 'https://lifeflow.app');
    reqHeaders.append('X-Title', 'LifeFlow AI Assistant');

    let lastErr = null;
    for (let i = 0; i < freeModels.length; i++) {
      const modelId = freeModels[i];
      try {
        const res = await fetch(orUrl, {
          method: 'POST',
          headers: reqHeaders,
          body: JSON.stringify({ model: modelId, messages: msgs })
        });
        const data = await res.json();
        if (!res.ok) {
          lastErr = new Error((data?.error?.message || ('OpenRouter HTTP ' + res.status)) + ' [keyLen:' + apiKey.length + ']');
          continue;
        }
        const reply = data?.choices?.[0]?.message?.content?.trim();
        if (reply) return reply;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('เชื่อมต่อ OpenRouter ไม่สำเร็จ');
  }

  function appendScheduleBtn52(el, text) {
    const m = String(text || '').match(/\b([01]\d|2[0-3]):([0-5]\d)\s*-\s*([01]\d|2[0-3]):([0-5]\d)\b/);
    if (!m) return;
    const st = [m[1], m[2]].join(':');
    const en = [m[3], m[4]].join(':');
    const sMin = safeTimeToMins52(st);
    const eMin = safeTimeToMins52(en);
    if (eMin <= sMin) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary btn-sm';
    btn.style.cssText = 'display:block;margin-top:8px;';
    btn.textContent = '+ ลงตารางอ่านหนังสือวันนี้ (' + st + '-' + en + ')';
    btn.onclick = function() {
      if (typeof currentUser === 'undefined' || !currentUser) return;
      if (!Array.isArray(currentUser.items)) currentUser.items = [];
      currentUser.items.push({
        id: 'ai_' + Date.now(),
        type: 'reading',
        name: 'อ่านหนังสือ (AI แนะนำ)',
        date: safeToday52(),
        start: st,
        end: en,
        hours: Math.max(0.5, Number(((eMin - sMin) / 60).toFixed(1))),
        done: false
      });
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();
      btn.textContent = '✓ ลงตารางเรียบร้อย';
      btn.disabled = true;
    };
    el.appendChild(btn);
  }

  window.sendChat = async function(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (_busy52) return;

    const input = document.getElementById('chatInput');
    const box = document.getElementById('chatMsgs');
    if (!input || !box) return;

    const q = input.value.trim();
    if (!q) return;
    input.value = '';

    const uid = (typeof currentUser !== 'undefined' && currentUser?.id) ? String(currentUser.id) : 'guest';
    if (_lastUid52 !== uid) {
      _lastUid52 = uid;
      _history52 = [];
    }

    const uDiv = document.createElement('div');
    uDiv.className = 'msg-user';
    uDiv.textContent = q;
    box.appendChild(uDiv);

    const aiDiv = document.createElement('div');
    aiDiv.className = 'msg-ai';
    aiDiv.textContent = 'กำลังคิดคำตอบ...';
    box.appendChild(aiDiv);
    box.scrollTop = box.scrollHeight;

    _busy52 = true;
    try {
      const apiKey = await resolveKey52();
      if (!apiKey) {
        aiDiv.textContent = 'ไม่พบ API Key ใน Firebase (systemConfig/geminiApiKey) กรุณาตรวจสอบว่าใส่ค่าคีย์ไว้ใน Firebase แล้ว';
        return;
      }

      const reply = await callOpenRouter52(apiKey, q, buildSystemPrompt52());
      _history52.push({ role: 'user', text: q });
      _history52.push({ role: 'model', text: reply });
      if (_history52.length > 12) _history52 = _history52.slice(-12);

      aiDiv.textContent = reply;
      appendScheduleBtn52(aiDiv, reply);
    } catch (err) {
      aiDiv.textContent = 'ไม่สามารถเชื่อมต่อ AI ได้: ' + (err?.message || 'เชื่อมต่อไม่สำเร็จ');
    } finally {
      _busy52 = false;
      box.scrollTop = box.scrollHeight;
    }
  };
})();
/* === 53. UNIVERSAL OMNI-AI ROUTER (GROQ, OPENROUTER & GEMINI) === */
(function initUniversalOmniAiRouter53() {
  const FB_KEY_URL_53 = [
    'https:/',
    'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app',
    'systemConfig',
    'geminiApiKey.json'
  ].join('/');

  const DAY_NAMES_53 = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  let _history53 = [];
  let _lastUid53 = null;
  let _busy53 = false;

  function cleanKey53(raw) {
    if (!raw) return '';
    let s = typeof raw === 'string'
      ? raw
      : String((raw && (raw.apiKey || raw.key || raw.value || raw.geminiApiKey)) || '');
    return s.replace(/[\r\n\t"']/g, '').trim();
  }

  function safeToday53() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  }

  function safeMinsToTime53(m) {
    if (typeof window.minsToTime === 'function') return window.minsToTime(m);
    const t = Math.max(0, Math.round(Number(m) || 0));
    return [String(Math.floor(t / 60)).padStart(2, '0'), String(t % 60).padStart(2, '0')].join(':');
  }

  function safeTimeToMins53(str) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(str);
    const p = String(str || '0:0').split(':').map(Number);
    return (p[0] || 0) * 60 + (p[1] || 0);
  }

  async function resolveKey53() {
    try {
      const res = await fetch(FB_KEY_URL_53, { method: 'GET', cache: 'no-store' });
      if (res.ok) {
        const raw = await res.json();
        const k = cleanKey53(raw);
        if (k) return k;
      }
    } catch (e) {}

    if (typeof currentUser !== 'undefined' && currentUser?.settings?.apiKey) {
      return cleanKey53(currentUser.settings.apiKey);
    }
    return '';
  }

  function getFreeSlots53(today) {
    if (typeof window.getFreeSlotsForDate === 'function') {
      try {
        const s = window.getFreeSlotsForDate(today) || [];
        return s.length ? s.map(p => [safeMinsToTime53(p[0]), safeMinsToTime53(p[1])].join('-')).join(', ') : 'ไม่มีเวลาว่าง';
      } catch (e) {}
    }
    return '06:00-23:00';
  }

  function buildSystemPrompt53() {
    const u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : {};
    const today = safeToday53();
    const dow = new Date().getDay();
    const items = Array.isArray(u.items) ? u.items : [];

    const classes = items.filter(i => i && i.type === 'class').map(c => {
      const left = Math.max(0, Number(c.maxAbs ?? 3) - Number(c.absentCount || 0));
      return (c.code ? '[' + c.code + '] ' : '') + c.name +
        ' (วัน' + (DAY_NAMES_53[Number(c.day)] || c.day) + ' ' + c.start + '-' + c.end +
        (c.room ? ', ห้อง ' + c.room : '') + (c.sec ? ', Sec ' + c.sec : '') +
        ', เหลือโควตาขาด ' + left + ' ครั้ง)';
    }).join(' | ') || 'ไม่มี';

    const makeups = items.filter(i => i && i.type === 'makeup').map(m =>
      (m.code ? '[' + m.code + '] ' : '') + m.name + ' (' + (m.date || '-') + ' ' + m.start + '-' + m.end + ')'
    ).join(' | ') || 'ไม่มี';

    const pending = items.filter(i => i && i.type !== 'class' && i.type !== 'makeup' && !i.done).map(t =>
      '[' + (t.type || 'task') + '] ' + t.name + ' (' + (t.date || today) + ' ' + t.start + '-' + t.end + ')'
    ).join(' | ') || 'ไม่มี';

    const dq = (u.dailyQuest && u.dailyQuest.date === today)
      ? ('[' + String(u.dailyQuest.tier || 'easy').toUpperCase() + '] ' + (u.dailyQuest.thTitle || u.dailyQuest.title || '') + ' (' + u.dailyQuest.status + ')')
      : 'ยังไม่ได้รับเควสวันนี้';

    return [
      'คุณคือ LifeFlow AI เพื่อนคู่คิดและผู้ช่วยส่วนตัวในแอป LifeFlow ตอบเป็นกันเอง สนุก เข้าใจง่าย กระชับ',
      'กฎสำคัญ: ห้ามยัดเยียดเวลาอ่านหนังสือหรือตารางเวลาหากผู้ใช้แค่ทักทายหรือคุยเล่น แต่ถ้าผู้ใช้ขอให้ช่วยจัดเวลาอ่านหนังสือ ให้เลือกจากช่วงเวลาว่างวันนี้และระบุรูปแบบ HH:MM-HH:MM เสมอ',
      '=== ข้อมูลผู้ใช้ปัจจุบัน ===',
      '• วันเวลา: วัน' + (DAY_NAMES_53[dow] || '') + 'ที่ ' + today,
      '• ผู้ใช้: ' + (u.name || u.id || 'ผู้ใช้งาน') + ' | Points: ' + (u.points || 0) + ' | HP: ' + (u.hp ?? 100) + '%',
      '• วิชาเรียน & โควตาขาด: ' + classes,
      '• คาบชดเชย: ' + makeups,
      '• งานค้าง: ' + pending,
      '• เวลาว่างวันนี้: ' + getFreeSlots53(today),
      '• Daily Quest: ' + dq
    ].join('\n');
  }

  async function callUniversalAi53(apiKey, userMsg, sysPrompt) {
    // 1. คีย์ Groq (ขึ้นต้นด้วย gsk_)
    if (apiKey.startsWith('gsk_')) {
      const url = ['https:/', '://groq.com', 'openai', 'v1', 'chat', 'completions'].join('/');
      const msgs = [{ role: 'system', content: sysPrompt }]
        .concat(_history53.slice(-10).map(m => ({ role: m.role === 'model' ? 'assistant' : 'user', content: m.text })))
        .concat([{ role: 'user', content: userMsg }]);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
        body: JSON.stringify({ model: 'llama-3.3-70b-versatile', messages: msgs })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || ('Groq HTTP ' + res.status));
      return data?.choices?.[0]?.message?.content?.trim() || '';
    }

    // 2. คีย์ OpenRouter (ขึ้นต้นด้วย sk-or-)
    if (apiKey.startsWith('sk-or-')) {
      const url = ['https:/', 'openrouter.ai', 'api', 'v1', 'chat', 'completions'].join('/');
      const msgs = [{ role: 'system', content: sysPrompt }]
        .concat(_history53.slice(-10).map(m => ({ role: m.role === 'model' ? 'assistant' : 'user', content: m.text })))
        .concat([{ role: 'user', content: userMsg }]);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + apiKey,
          'HTTP-Referer': window.location.origin || 'https://lifeflow.app',
          'X-Title': 'LifeFlow AI'
        },
        body: JSON.stringify({ model: 'openrouter/free', messages: msgs })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || ('OpenRouter HTTP ' + res.status));
      return data?.choices?.[0]?.message?.content?.trim() || '';
    }

    // 3. คีย์ AQ. ของ Google
    if (apiKey.startsWith('AQ.')) {
      throw new Error('คีย์ AQ. ของ Google ถูกบล็อกการเรียกตรงจากเบราว์เซอร์ กรุณาใช้คีย์ gsk_... จาก ://groq.com แทนครับ');
    }

    // 4. คีย์ Gemini แบบมาตรฐาน (AIza...)
    const url = ['https:/', '://googleapis.com', 'v1beta', 'models', 'gemini-flash-latest:generateContent'].join('/') + '?key=' + encodeURIComponent(apiKey);
    const contents = _history53.slice(-10).map(m => ({ role: m.role === 'model' ? 'model' : 'user', parts: [{ text: m.text }] }));
    contents.push({ role: 'user', parts: [{ text: userMsg }] });
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: sysPrompt }] }, contents: contents })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || ('Gemini HTTP ' + res.status));
    return data?.candidates?.[0]?.content?.parts?.map(p => p?.text || '').join('').trim() || '';
  }

  function appendScheduleBtn53(el, text) {
    const m = String(text || '').match(/\b([01]\d|2[0-3]):([0-5]\d)\s*-\s*([01]\d|2[0-3]):([0-5]\d)\b/);
    if (!m) return;
    const st = [m[1], m[2]].join(':');
    const en = [m[3], m[4]].join(':');
    const sMin = safeTimeToMins53(st);
    const eMin = safeTimeToMins53(en);
    if (eMin <= sMin) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary btn-sm';
    btn.style.cssText = 'display:block;margin-top:8px;';
    btn.textContent = '+ ลงตารางอ่านหนังสือวันนี้ (' + st + '-' + en + ')';
    btn.onclick = function() {
      if (typeof currentUser === 'undefined' || !currentUser) return;
      if (!Array.isArray(currentUser.items)) currentUser.items = [];
      currentUser.items.push({
        id: 'ai_' + Date.now(),
        type: 'reading',
        name: 'อ่านหนังสือ (AI แนะนำ)',
        date: safeToday53(),
        start: st,
        end: en,
        hours: Math.max(0.5, Number(((eMin - sMin) / 60).toFixed(1))),
        done: false
      });
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      if (typeof window.renderAll === 'function') window.renderAll();
      btn.textContent = '✓ ลงตารางเรียบร้อย';
      btn.disabled = true;
    };
    el.appendChild(btn);
  }

  window.sendChat = async function(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (_busy53) return;

    const input = document.getElementById('chatInput');
    const box = document.getElementById('chatMsgs');
    if (!input || !box) return;

    const q = input.value.trim();
    if (!q) return;
    input.value = '';

    const uid = (typeof currentUser !== 'undefined' && currentUser?.id) ? String(currentUser.id) : 'guest';
    if (_lastUid53 !== uid) {
      _lastUid53 = uid;
      _history53 = [];
    }

    const uDiv = document.createElement('div');
    uDiv.className = 'msg-user';
    uDiv.textContent = q;
    box.appendChild(uDiv);

    const aiDiv = document.createElement('div');
    aiDiv.className = 'msg-ai';
    aiDiv.textContent = 'กำลังคิดคำตอบ...';
    box.appendChild(aiDiv);
    box.scrollTop = box.scrollHeight;

    _busy53 = true;
    try {
      const apiKey = await resolveKey53();
      if (!apiKey) {
        aiDiv.textContent = 'ไม่พบ API Key ใน Firebase (systemConfig/geminiApiKey)';
        return;
      }

      const reply = await callUniversalAi53(apiKey, q, buildSystemPrompt53());
      _history53.push({ role: 'user', text: q });
_history53.push({ role: 'model', text: reply });
if (_history53.length > 12) _history53 = _history53.slice(-12);
aiDiv.textContent = reply;
appendScheduleBtn53(aiDiv, reply);
} catch (err) {
aiDiv.textContent = 'ไม่สามารถเชื่อมต่อ AI ได้: ' + (err?.message || 'เชื่อมต่อไม่สำเร็จ');
} finally {
_busy53 = false;
box.scrollTop = box.scrollHeight;
}
};
})();
