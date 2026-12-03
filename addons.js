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
/* === 22. DAILY RPG QUEST SYSTEM, LOOT BOX, OVERNIGHT PENALTY & SHAME TITLE TAG === */
(function initDailyRpgQuestSystem() {
  const QUEST_STYLE_ID = 'lifeflowRpgQuestSystemStyles';
  const SHAME_TITLES_BY_LEVEL = {
    light: [
      {
        th: 'ไอ้ขี้เกียจสันหลังยาว (หนีเควส)',
        en: 'Lazy Backbone (Quest Dodger)'
      },
      {
        th: 'ตัวตึงสายอู้ประจำวัน (เควสเบาไม่ทำ)',
        en: 'Daily Slacker Star (Skipped Easy Quest)'
      }
    ],
    medium: [
      {
        th: 'ตัวถ่วงประจำคณะ (เควสไม่ทำ รอวัน F)',
        en: 'Faculty Deadweight (No Quests, F Incoming)'
      },
      {
        th: 'เศษซากวินัย (ขี้แพ้ประจำวัน)',
        en: 'Discipline Scrap (Daily Loser)'
      }
    ],
    heavy: [
      {
        th: 'ไอ้กระจอกติดเตียง (ล้มเหลวซ้ำซาก)',
        en: 'Bedridden Scrub (Repeated Failure)'
      },
      {
        th: 'จอมพ่ายแพ้สายเปื่อย (เควสยากแตกพ่าย)',
        en: 'Soggy Defeat Lord (Hard Quest Ruined)'
      }
    ]
  };

  const QUEST_TEMPLATES = {
    easy: [
      {
        tplId: 'easy_class_or_memo',
        titleTh: 'เข้าเรียนตรงเวลาอย่างน้อย 1 วิชา หรือบันทึกโน้ตกันลืม',
        titleEn: 'Attend at least 1 class on time or save a quick memo',
        target: 1,
        reward: { points: 10, hp: 5, lootTier: null },
        penalty: { points: 10, hp: 10, level: 'light' }
      },
      {
        tplId: 'easy_memo_focus',
        titleTh: 'จดโน้ตกันลืมหรือเช็กชื่อเข้าเรียนให้สำเร็จ 1 ครั้งวันนี้',
        titleEn: 'Save a quick memo or complete 1 class check-in today',
        target: 1,
        reward: { points: 10, hp: 5, lootTier: null },
        penalty: { points: 10, hp: 10, level: 'light' }
      }
    ],
    medium: [
      {
        tplId: 'medium_study_or_all_class',
        titleTh: 'ทำภารกิจอ่านหนังสือ/ทำงานสำเร็จ 1 รายการ หรือเข้าเรียนครบทุกวิชาของวันนี้',
        titleEn: 'Complete 1 study/task item or attend all classes today',
        target: 1,
        reward: { points: 25, hp: 10, lootTier: 'medium' },
        penalty: { points: 20, hp: 15, level: 'medium' }
      }
    ],
    hard: [
      {
        tplId: 'hard_clear_all_or_hours',
        titleTh: 'เคลียร์รายการของวันนี้สำเร็จครบ 100% หรือสะสมเวลาโฟกัส/อ่านหนังสือครบตามเป้า',
        titleEn: 'Clear 100% of today\'s items or hit focus/study hours target',
        target: 100,
        reward: { points: 50, hp: 20, lootTier: 'rare' },
        penalty: { points: 35, hp: 25, level: 'heavy' }
      }
    ]
  };

  let _isMutating22 = false;
  let _isClaimingQuest22 = false;
  let _isProcessingOvernight22 = false;
  let _lastObservedDay22 = null;
  let _midnightTimer22 = null;

  function isEn22() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function t22(thStr, enStr) {
    return isEn22() ? enStr : thStr;
  }

  function getTodayKey22() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getDaySeedNumber(dateStr) {
    const clean = String(dateStr || getTodayKey22());
    let hash = 0;
    for (let i = 0; i < clean.length; i++) {
      hash = ((hash << 5) - hash + clean.charCodeAt(i)) | 0;
    }
    return Math.abs(hash);
  }

  function isTodayProofLog(lg, todayKey) {
    if (!lg) return false;
    if (lg.dateStr === todayKey) return true;
    if (typeof window.parseLocalDateSafe === 'function') {
      const d = window.parseLocalDateSafe(todayKey);
      const shortTh = d.toLocaleDateString('th-TH', { day: '2-digit', month: 'short' });
      if (lg.timeStr && String(lg.timeStr).includes(shortTh)) return true;
    }
    return false;
  }

  function isItemDoneToday(it, todayKey) {
    if (!it) return false;
    if (it.type === 'class') return it.lastCheckedDate === todayKey;
    return !!it.done && (!it.date || it.date === todayKey);
  }

  /* --- 1. สไตล์ CSS สำหรับหน้าต่างเควส RPG, กล่องสุ่ม และป้ายฉายาประจาน --- */
  function injectRpgQuestStyles() {
    if (document.getElementById(QUEST_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = QUEST_STYLE_ID;
    style.textContent = `
      @keyframes rpgFlamePulse {
        0%, 100% { box-shadow: 0 0 10px rgba(239, 68, 68, 0.65), inset 0 0 8px rgba(127, 29, 29, 0.75); transform: translateY(0); }
        50% { box-shadow: 0 0 18px rgba(249, 115, 22, 0.9), inset 0 0 12px rgba(220, 38, 38, 0.9); transform: translateY(-1px); }
      }
      @keyframes lootBoxShake {
        0%, 100% { transform: scale(1) rotate(0deg); }
        25% { transform: scale(1.08) rotate(-6deg); }
        50% { transform: scale(1.12) rotate(6deg); }
        75% { transform: scale(1.06) rotate(-4deg); }
      }
      .addon-shame-title-tag {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        background: linear-gradient(90deg, #450a0a 0%, #7f1d1d 50%, #450a0a 100%);
        border: 1.5px solid #ef4444;
        color: #fecaca;
        font-size: 10px;
        font-weight: 900;
        padding: 2px 8px;
        border-radius: 999px;
        letter-spacing: 0.2px;
        max-width: 100%;
        animation: rpgFlamePulse 2.1s infinite ease-in-out;
      }
      .addon-shame-title-tag.compact {
        font-size: 9px;
        padding: 1px 6px;
        margin-bottom: 3px;
      }
      .rpg-quest-card {
        background: var(--card-2, #1a1a20);
        border: 1px solid var(--border, #272730);
        border-radius: 14px;
        padding: 13px;
        margin-bottom: 12px;
      }
      .rpg-quest-card.tier-easy { border-left: 4px solid #10b981; }
      .rpg-quest-card.tier-medium { border-left: 4px solid #f59e0b; }
      .rpg-quest-card.tier-hard { border-left: 4px solid #a855f7; }
      .rpg-progress-track {
        width: 100%;
        height: 8px;
        background: #09090b;
        border-radius: 999px;
        overflow: hidden;
        border: 1px solid #272730;
        margin: 6px 0 10px;
      }
      .rpg-progress-fill {
        height: 100%;
        transition: width 0.35s ease;
        border-radius: 999px;
      }
      .loot-anim-active {
        animation: lootBoxShake 0.45s ease-in-out 3;
      }
    `;
    document.head.appendChild(style);
  }

  /* --- 2. จัดการโครงสร้างเควสประจำวัน 3 ระดับ & ตรวจสอบสถานะความคืบหน้าจริง --- */
  function buildDailyQuestsForDate(dateStr) {
    const seed = getDaySeedNumber(dateStr);
    const easyList = QUEST_TEMPLATES.easy;
    const pickedEasy = easyList[seed % easyList.length];
    const pickedMed = QUEST_TEMPLATES.medium[0];
    const pickedHard = QUEST_TEMPLATES.hard[0];

    return {
      date: dateStr,
      quests: [
        {
          id: `${dateStr}_easy`,
          tier: 'easy',
          titleTh: pickedEasy.titleTh,
          titleEn: pickedEasy.titleEn,
          target: pickedEasy.target,
          reward: { ...pickedEasy.reward },
          penalty: { ...pickedEasy.penalty },
          claimed: false,
          claimedAt: null
        },
        {
          id: `${dateStr}_medium`,
          tier: 'medium',
          titleTh: pickedMed.titleTh,
          titleEn: pickedMed.titleEn,
          target: pickedMed.target,
          reward: { ...pickedMed.reward },
          penalty: { ...pickedMed.penalty },
          claimed: false,
          claimedAt: null
        },
        {
          id: `${dateStr}_hard`,
          tier: 'hard',
          titleTh: pickedHard.titleTh,
          titleEn: pickedHard.titleEn,
          target: pickedHard.target,
          reward: { ...pickedHard.reward },
          penalty: { ...pickedHard.penalty },
          claimed: false,
          claimedAt: null
        }
      ]
    };
  }

  function ensureDailyQuestsSynced(dateStr = getTodayKey22()) {
    if (typeof currentUser === 'undefined' || !currentUser) return null;
    if (!currentUser.dailyQuests || currentUser.dailyQuests.date !== dateStr || !Array.isArray(currentUser.dailyQuests.quests) || currentUser.dailyQuests.quests.length < 3) {
      currentUser.dailyQuests = buildDailyQuestsForDate(dateStr);
    }
    return currentUser.dailyQuests;
  }

  function evaluateQuestProgress(quest, dateStr = getTodayKey22()) {
    if (!quest || typeof currentUser === 'undefined' || !currentUser) {
      return { current: 0, target: 1, pct: 0, completed: false };
    }

    const items = Array.isArray(currentUser.items) ? currentUser.items : [];
    const proofLogs = Array.isArray(currentUser.proofLogs) ? currentUser.proofLogs : [];
    const todayProofs = proofLogs.filter((lg) => isTodayProofLog(lg, dateStr));
    const dow = new Date().getDay();
    const todayItems = items.filter((it) => (it.type === 'class' ? Number(it.day) === dow : it.date === dateStr));

    if (quest.tier === 'easy') {
      const classProofCount = todayProofs.filter((lg) => String(lg.type || '').includes('เข้าเรียน') || String(lg.type || '').toLowerCase().includes('class')).length;
      const checkedClassCount = items.filter((it) => it.type === 'class' && it.lastCheckedDate === dateStr).length;
      const hasMemo = typeof currentUser.memo === 'string' && currentUser.memo.trim().length > 0;
      const count = Math.max(classProofCount, checkedClassCount) + (hasMemo ? 1 : 0);
      const target = quest.target || 1;
      const clamped = Math.min(target, count);
      return {
        current: clamped,
        target,
        pct: Math.round((clamped / target) * 100),
        completed: count >= target
      };
    }

    if (quest.tier === 'medium') {
      const taskProofCount = todayProofs.filter((lg) => !(String(lg.type || '').includes('เข้าเรียน') || String(lg.type || '').toLowerCase().includes('class'))).length;
      const doneNonClassToday = items.filter((it) => it.type !== 'class' && isItemDoneToday(it, dateStr)).length;
      const todayClasses = items.filter((it) => it.type === 'class' && Number(it.day) === dow);
      const attendedAllTodayClasses = todayClasses.length > 0 && todayClasses.every((c) => c.lastCheckedDate === dateStr);
      const count = Math.max(taskProofCount, doneNonClassToday) + (attendedAllTodayClasses ? 1 : 0);
      const target = quest.target || 1;
      const clamped = Math.min(target, count);
      return {
        current: clamped,
        target,
        pct: Math.round((clamped / target) * 100),
        completed: count >= target
      };
    }

    // Hard tier: 100% of today's items cleared OR accumulated focus/study hours target (>= 2 hrs today or proofLogs)
    const totalTodayCount = todayItems.length;
    const doneTodayCount = todayItems.filter((it) => isItemDoneToday(it, dateStr)).length;
    const allTodayCleared = totalTodayCount > 0 && doneTodayCount >= totalTodayCount;

    const loggedHoursToday = todayItems
      .filter((it) => isItemDoneToday(it, dateStr))
      .reduce((sum, it) => sum + (Number(it.hours) || 0), 0);
    const studyTargetHours = 2;
    const hoursPct = Math.min(100, Math.round((loggedHoursToday / studyTargetHours) * 100));
    const itemsPct = totalTodayCount > 0 ? Math.round((doneTodayCount / totalTodayCount) * 100) : 0;
    const pct = allTodayCleared ? 100 : Math.max(itemsPct, hoursPct);

    return {
      current: pct,
      target: 100,
      pct,
      completed: allTodayCleared || loggedHoursToday >= studyTargetHours
    };
  }

  function getUnfinishedDailyQuestCount(dateStr = getTodayKey22()) {
    const dq = ensureDailyQuestsSynced(dateStr);
    if (!dq || !Array.isArray(dq.quests)) return 0;
    return dq.quests.filter((q) => !q.claimed).length;
  }

  /* --- 3. ระบบลงโทษข้ามวัน & ป้ายฉายาประจานบนหัวโปรไฟล์ (Shame Title Tag) --- */
  function pickShameTitle(level) {
    const pool = SHAME_TITLES_BY_LEVEL[level] || SHAME_TITLES_BY_LEVEL.medium;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function getActiveShameTitle() {
    if (typeof currentUser === 'undefined' || !currentUser || !currentUser.shameTitle) return null;
    const st = currentUser.shameTitle;
    if (!st.titleTh && !st.titleEn) return null;
    if (st.expiresAt && Date.now() > Number(st.expiresAt)) {
      currentUser.shameTitle = null;
      return null;
    }
    return st;
  }

  function clearShameTitleForRedemption() {
    if (typeof currentUser === 'undefined' || !currentUser || !currentUser.shameTitle) return false;
    currentUser.shameTitle = null;
    return true;
  }

  function applyHpLoss22(amount) {
    const loss = -Math.abs(Number(amount) || 0);
    if (typeof window.changeHp === 'function') {
      window.changeHp(loss);
    } else {
      currentUser.hp = Math.max(0, Math.min(100, (Number(currentUser.hp ?? 100)) + loss));
    }
  }

  function processOvernightQuestPenalties(currentDate = getTodayKey22()) {
    if (_isProcessingOvernight22) return false;
    if (typeof currentUser === 'undefined' || !currentUser) return false;

    _isProcessingOvernight22 = true;
    try {
      let changed = false;
      const dq = currentUser.dailyQuests;

      if (dq && dq.date && dq.date !== currentDate && Array.isArray(dq.quests)) {
        const isPaused = !!(currentUser.settings && currentUser.settings.pause);
        const unclaimedQuests = dq.quests.filter((q) => !q.claimed && !q.overnightProcessed);

        if (unclaimedQuests.length > 0) {
          unclaimedQuests.forEach((q) => {
            q.overnightProcessed = true;
          });
          changed = true;

          if (!isPaused) {
            let totalPtsLost = 0;
            let totalHpLost = 0;
            let highestLevel = 'light';

            unclaimedQuests.forEach((q) => {
              const p = q.penalty || { points: 10, hp: 10, level: 'light' };
              totalPtsLost += Math.abs(Number(p.points) || 0);
              totalHpLost += Math.abs(Number(p.hp) || 0);
              if (p.level === 'heavy') highestLevel = 'heavy';
              else if (p.level === 'medium' && highestLevel !== 'heavy') highestLevel = 'medium';
            });

            currentUser.points = (Number(currentUser.points) || 0) - totalPtsLost;
            applyHpLoss22(totalHpLost);

            const chosenTitle = pickShameTitle(highestLevel);
            currentUser.shameTitle = {
              titleTh: chosenTitle.th,
              titleEn: chosenTitle.en,
              level: highestLevel,
              fromDate: dq.date,
              expiresAt: Date.now() + 24 * 60 * 60 * 1000
            };

            const titleDisplay = isEn22() ? chosenTitle.en : chosenTitle.th;
            alert(t22(
              `ข้ามวันแล้ว! เควสประจำวัน (${dq.date}) ยังทำไม่เสร็จ ${unclaimedQuests.length} ระดับ\nโดนหัก -${totalPtsLost} แต้ม, -${totalHpLost}% HP และติดฉายาประจาน: "${chosenTitle.th}"`,
              `Day changed! ${unclaimedQuests.length} daily quest(s) from ${dq.date} were unclaimed.\nDeducted -${totalPtsLost} pts, -${totalHpLost}% HP & equipped Shame Title: "${chosenTitle.en}"`
            ));

            if (typeof window.showIosInAppBanner === 'function') {
              window.showIosInAppBanner(
                t22(`ติดฉายาประจาน (-${totalPtsLost} แต้ม)`, `Shame Title Equipped (-${totalPtsLost} pts)`),
                titleDisplay
              );
            }
          }
        }
      }

      if (!currentUser.dailyQuests || currentUser.dailyQuests.date !== currentDate) {
        currentUser.dailyQuests = buildDailyQuestsForDate(currentDate);
        changed = true;
      }

      if (changed && typeof window.saveCurrentUser === 'function') {
        window.saveCurrentUser();
      }
      return changed;
    } finally {
      _isProcessingOvernight22 = false;
    }
  }

  function createShameBadgeElement(shameObj, compact = false) {
    if (!shameObj) return null;
    const text = isEn22() ? (shameObj.titleEn || shameObj.titleTh) : (shameObj.titleTh || shameObj.titleEn);
    if (!text) return null;

    const el = document.createElement('div');
    el.className = `addon-shame-title-tag${compact ? ' compact' : ''}`;
    el.setAttribute('data-addon-shame-badge', '1');
    el.innerHTML = `<span>☠</span><span>${text}</span><span>🔥</span>`;
    return el;
  }

  function renderShameTitleTagsAcrossViews() {
    if (_isMutating22 || !document.body) return;
    _isMutating22 = true;
    try {
      document.querySelectorAll('#addonShameTitleTag, [data-addon-shame-badge="1"]').forEach((n) => n.remove());

      const myShame = getActiveShameTitle();

      // 1) หน้าหลัก (#bioMiniHeader) เหนือชื่อโปรไฟล์/ไบโอ
      const bioMini = document.getElementById('bioMiniHeader');
      if (bioMini && myShame) {
        const infoCol = bioMini.querySelector('div[style*="min-width:0"]');
        if (infoCol) {
          const tag = createShameBadgeElement(myShame, true);
          if (tag) {
            tag.id = 'addonShameTitleTag';
            infoCol.insertBefore(tag, infoCol.firstChild);
          }
        }
      }

      // 2) หน้าโปรไฟล์ไบโอ (#bioProfileModal) เหนือชื่อโปรไฟล์
      const bioModal = document.getElementById('bioProfileModal');
      if (bioModal && myShame) {
        const nameHeading = bioModal.querySelector('h3');
        if (nameHeading && nameHeading.parentElement) {
          const tag = createShameBadgeElement(myShame, false);
          if (tag) {
            tag.style.marginBottom = '4px';
            nameHeading.parentElement.insertBefore(tag, nameHeading);
          }
        }
      }

      // 3) หน้าคลังรูป IG (#igCatalogModal) เหนือชื่อโปรไฟล์
      const igModal = document.getElementById('igCatalogModal');
      const igUser = window.activeIgUserData || (typeof currentUser !== 'undefined' ? currentUser : null);
      if (igModal && igUser) {
        const targetShame = (typeof currentUser !== 'undefined' && igUser.id === currentUser.id)
          ? myShame
          : (igUser.shameTitle && (!igUser.shameTitle.expiresAt || Date.now() <= Number(igUser.shameTitle.expiresAt)) ? igUser.shameTitle : null);

        if (targetShame) {
          const bioBlock = igModal.querySelector('div[style*="font-size:13px;line-height:1.4"]');
          if (bioBlock) {
            const tag = createShameBadgeElement(targetShame, true);
            if (tag) {
              tag.style.marginBottom = '4px';
              bioBlock.insertBefore(tag, bioBlock.firstChild);
            }
          }
        }
      }

      // 4) หน้าตารางอันดับเพื่อน (#friendsSystemModal) เหนือชื่อผู้เล่นแต่ละคน
      const lbContainer = document.getElementById('cloudLeaderboardContainer');
      if (lbContainer) {
        const cards = Array.from(lbContainer.children);
        cards.forEach((card) => {
          const isMeCard = (card.textContent || '').includes('คุณ') || (typeof currentUser !== 'undefined' && currentUser && (card.textContent || '').includes(`ID: ${currentUser.id}`));
          const rowShame = isMeCard ? myShame : null;
          if (!rowShame) return;

          const nameRow = card.querySelector('div[style*="font-size:13px;font-weight:700"]');
          if (nameRow && nameRow.parentElement) {
            const tag = createShameBadgeElement(rowShame, true);
            if (tag) nameRow.parentElement.insertBefore(tag, nameRow);
          }
        });
      }
    } finally {
      _isMutating22 = false;
    }
  }

  /* --- 4. ปุ่มไอคอนม้วนคัมภีร์ข้างไอคอนเพื่อน (#topRightQuestBtn) + Badge --- */
  function updateQuestBadge22() {
    const badge = document.getElementById('topRightQuestBadge');
    if (!badge) return;
    if (typeof currentUser === 'undefined' || !currentUser) {
      badge.classList.add('hidden');
      return;
    }
    const rem = getUnfinishedDailyQuestCount(getTodayKey22());
    if (rem > 0) {
      badge.textContent = String(rem);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }

  function injectTopRightQuestScrollButton() {
    if (_isMutating22) return;
    const friendsBtn = document.getElementById('topRightFriendsBtn');
    if (!friendsBtn || !friendsBtn.parentElement) return;
    if (document.getElementById('topRightQuestBtn')) {
      updateQuestBadge22();
      return;
    }

    _isMutating22 = true;
    try {
      const questBtn = document.createElement('button');
      questBtn.id = 'topRightQuestBtn';
      questBtn.type = 'button';
      questBtn.className = 'btn';
      questBtn.title = t22('กระดานภารกิจประจำวัน (Daily Quests)', 'Daily Quests Board');
      questBtn.style.cssText = 'position:relative;padding:8px 10px;display:inline-flex;align-items:center;justify-content:center;border-color:#f59e0b;color:#fcd34d;';
      questBtn.innerHTML = `
        <svg viewBox="0 0 24 24" style="width:18px;height:18px;">
          <path d="M8 2h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a4 4 0 0 1 4-4z"/>
          <path d="M8 2v4H4"/>
          <line x1="8" y1="10" x2="16" y2="10"/>
          <line x1="8" y1="14" x2="14" y2="14"/>
        </svg>
        <span id="topRightQuestBadge" class="hidden" style="position:absolute;top:-5px;right:-5px;background:linear-gradient(135deg,#ef4444,#f59e0b);color:#fff;font-size:10px;font-weight:900;min-width:18px;height:18px;padding:0 4px;border-radius:999px;display:flex;align-items:center;justify-content:center;border:2px solid #09090b;box-shadow:0 2px 6px rgba(239,68,68,0.65);">0</span>
      `;
      questBtn.onclick = () => window.openRpgQuestBoardModal();
      friendsBtn.parentElement.insertBefore(questBtn, friendsBtn);
      updateQuestBadge22();
    } finally {
      _isMutating22 = false;
    }
  }

  /* --- 5. กล่องสุ่มไอเทม (Loot Box) & การรับรางวัลเควส --- */
  function rollLootBoxItems(tier) {
    if (typeof currentUser === 'undefined' || !currentUser) return [];
    if (!currentUser.inv) currentUser.inv = { skip: 0, freeze: 0 };
    if (typeof currentUser.inv.potion !== 'number') currentUser.inv.potion = 0;

    const granted = [];
    if (tier === 'medium') {
      const pool = ['skip', 'freeze', 'potion'];
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (pick === 'skip') {
        currentUser.inv.skip = (Number(currentUser.inv.skip) || 0) + 1;
        granted.push(t22('บัตร Skip Pass +1', 'Skip Pass +1'));
      } else if (pick === 'freeze') {
        currentUser.inv.freeze = (Number(currentUser.inv.freeze) || 0) + 1;
        granted.push(t22('บัตร Streak Freeze +1', 'Streak Freeze +1'));
      } else {
        currentUser.inv.potion = (Number(currentUser.inv.potion) || 0) + 1;
        applyHpLoss22(-20);
        granted.push(t22('ยาฟื้นฟู +20% HP', 'Recovery Potion +20% HP'));
      }
    } else if (tier === 'rare') {
      const count = Math.random() < 0.5 ? 1 : 2;
      const rarePool = ['skip', 'freeze', 'bonus_pts'];
      for (let i = 0; i < count; i++) {
        const pick = rarePool[Math.floor(Math.random() * rarePool.length)];
        if (pick === 'skip') {
          currentUser.inv.skip = (Number(currentUser.inv.skip) || 0) + 1;
          granted.push(t22('บัตร Skip Pass +1', 'Skip Pass +1'));
        } else if (pick === 'freeze') {
          currentUser.inv.freeze = (Number(currentUser.inv.freeze) || 0) + 1;
          granted.push(t22('บัตร Streak Freeze +1', 'Streak Freeze +1'));
        } else {
          currentUser.points = (Number(currentUser.points) || 0) + 15;
          granted.push(t22('โบนัสแต้มพิเศษ +15 แต้ม', 'Bonus Points +15 pts'));
        }
      }
    }
    return granted;
  }

  window.claimDailyQuestReward = function(questId) {
    if (_isClaimingQuest22) return;
    if (typeof currentUser === 'undefined' || !currentUser) return;

    const todayKey = getTodayKey22();
    const dq = ensureDailyQuestsSynced(todayKey);
    const quest = dq?.quests?.find((q) => q.id === questId);
    if (!quest) return;

    // Claimed Lock: ป้องกันการกดรับรางวัลซ้ำ
    if (quest.claimed) {
      alert(t22('เควสนี้รับรางวัลไปแล้วครับ', 'This quest reward has already been claimed.'));
      return;
    }

    const prog = evaluateQuestProgress(quest, todayKey);
    if (!prog.completed) {
      alert(t22(
        `ยังไม่ผ่านเงื่อนไขเควส (${prog.pct}%) กรุณาทำภารกิจให้ครบก่อนกดรับรางวัลครับ`,
        `Quest condition not met yet (${prog.pct}%). Complete the requirement before claiming.`
      ));
      return;
    }

    _isClaimingQuest22 = true;
    try {
      quest.claimed = true;
      quest.claimedAt = new Date().toISOString();

      const ptsGain = Number(quest.reward?.points) || 0;
      const hpGain = Number(quest.reward?.hp) || 0;
      currentUser.points = (Number(currentUser.points) || 0) + ptsGain;
      if (hpGain > 0) applyHpLoss22(-hpGain);

      // ล้างฉายาประจานเมื่อทำเควสระดับกลางหรือยากสำเร็จ
      let cleansedShame = false;
      if (quest.tier === 'medium' || quest.tier === 'hard') {
        cleansedShame = clearShameTitleForRedemption();
      }

      const lootTier = quest.reward?.lootTier;
      const lootItems = lootTier ? rollLootBoxItems(lootTier) : [];

      if (lootTier) {
        const boxIcon = document.getElementById(`lootBoxIcon_${quest.id}`);
        if (boxIcon) {
          boxIcon.classList.add('loot-anim-active');
          setTimeout(() => boxIcon.classList.remove('loot-anim-active'), 1400);
        }
      }

      if (typeof window.fireConfetti === 'function') {
        window.fireConfetti();
      }
      if (typeof window.saveCurrentUser === 'function') {
        window.saveCurrentUser();
      }
      if (typeof window.renderAll === 'function') {
        window.renderAll();
      }
      window.openRpgQuestBoardModal();

      const lootMsg = lootItems.length
        ? `\n${t22('เปิดกล่องสุ่มไอเทมได้รับ:', 'Loot Box Rewards:')} ${lootItems.join(', ')}`
        : '';
      const cleanseMsg = cleansedShame
        ? `\n${t22('✓ ล้างมลทินฉายาประจานสำเร็จ!', '✓ Shame title cleansed!')}`
        : '';

      alert(t22(
        `รับรางวัลเควสสำเร็จ! +${ptsGain} แต้ม, +${hpGain}% HP${lootMsg}${cleanseMsg}`,
        `Quest Claimed! +${ptsGain} pts, +${hpGain}% HP${lootMsg}${cleanseMsg}`
      ));
    } finally {
      _isClaimingQuest22 = false;
    }
  };

  /* --- 6. หน้าต่างกระดานภารกิจประจำวันสไตล์เกม RPG (#rpgDailyQuestModal) --- */
  function formatMidnightCountdown() {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
    const diffSec = Math.max(0, Math.floor((midnight.getTime() - now.getTime()) / 1000));
    const hrs = String(Math.floor(diffSec / 3600)).padStart(2, '0');
    const mins = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
    const secs = String(diffSec % 60).padStart(2, '0');
    return `${hrs}:${mins}:${secs}`;
  }

  window.openRpgQuestBoardModal = function() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    injectRpgQuestStyles();

    const todayKey = getTodayKey22();
    processOvernightQuestPenalties(todayKey);
    const dq = ensureDailyQuestsSynced(todayKey);

    let modal = document.getElementById('rpgDailyQuestModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'rpgDailyQuestModal';
      modal.className = 'ios-full-modal';
      modal.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,23,0.92);backdrop-filter:blur(6px);z-index:10006;display:flex;align-items:center;justify-content:center;padding:14px;';
      document.body.appendChild(modal);
    }

    const tierMeta = {
      easy: {
        label: t22('ระดับง่าย (Easy)', 'Easy'),
        color: '#10b981',
        bg: 'rgba(16,185,129,0.15)',
        lootIcon: ''
      },
      medium: {
        label: t22('ระดับปานกลาง (Medium)', 'Medium'),
        color: '#f59e0b',
        bg: 'rgba(245,158,11,0.16)',
        lootIcon: '📦'
      },
      hard: {
        label: t22('ระดับยาก (Hard)', 'Hard'),
        color: '#c084fc',
        bg: 'rgba(168,85,247,0.18)',
        lootIcon: '🎁'
      }
    };

    const cardsHtml = (dq?.quests || []).map((q) => {
      const meta = tierMeta[q.tier] || tierMeta.easy;
      const prog = evaluateQuestProgress(q, todayKey);
      const qTitle = isEn22() ? (q.titleEn || q.titleTh) : (q.titleTh || q.titleEn);
      const sampleShame = (SHAME_TITLES_BY_LEVEL[q.penalty?.level] || SHAME_TITLES_BY_LEVEL.light)[0];
      const sampleShameText = isEn22() ? sampleShame.en : sampleShame.th;

      const rewardDesc = q.tier === 'easy'
        ? t22(`+${q.reward.points} แต้ม, +${q.reward.hp}% HP`, `+${q.reward.points} pts, +${q.reward.hp}% HP`)
        : (q.tier === 'medium'
          ? t22(`+${q.reward.points} แต้ม, +${q.reward.hp}% HP + กล่องสุ่มกลาง (Skip/Freeze/ยา +20% HP)`, `+${q.reward.points} pts, +${q.reward.hp}% HP + Medium Loot Box`)
          : t22(`+${q.reward.points} แต้ม, +${q.reward.hp}% HP + กล่องสุ่มแรร์ 1–2 ชิ้น`, `+${q.reward.points} pts, +${q.reward.hp}% HP + Rare Loot Box (1–2 items)`));

      const penaltyDesc = t22(
        `หัก -${q.penalty.points} แต้ม, -${q.penalty.hp}% HP + ฉายา "${sampleShameText}"`,
        `-${q.penalty.points} pts, -${q.penalty.hp}% HP + Title "${sampleShameText}"`
      );

      let btnHtml = '';
      if (q.claimed) {
        btnHtml = `<button type="button" disabled class="btn btn-ok btn-sm" style="opacity:0.75;cursor:not-allowed;">✓ ${t22('รับรางวัลแล้ว', 'Claimed')}</button>`;
      } else if (prog.completed) {
        btnHtml = `<button type="button" onclick="claimDailyQuestReward('${q.id}')" class="btn btn-primary btn-sm" style="background:#10b981;border-color:#10b981;color:#020617;font-weight:900;">${t22('ตรวจสอบ & รับรางวัล (Claim Reward)', 'Claim Reward')}</button>`;
      } else {
        btnHtml = `<button type="button" disabled class="btn btn-sm" style="opacity:0.5;cursor:not-allowed;">${t22('ยังไม่ครบเงื่อนไข', 'In Progress')}</button>`;
      }

      return `
        <div class="rpg-quest-card tier-${q.tier}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
            <span style="background:${meta.bg};color:${meta.color};border:1px solid ${meta.color};font-size:11px;font-weight:800;padding:2px 9px;border-radius:999px;">${meta.label}</span>
            <span style="font-size:11px;font-weight:700;color:#cbd5e1;">${prog.pct}%</span>
          </div>

          <div style="font-size:13px;font-weight:700;color:#fff;line-height:1.4;">${qTitle}</div>

          <div class="rpg-progress-track">
            <div class="rpg-progress-fill" style="width:${prog.pct}%;background:${meta.color};"></div>
          </div>

          <div style="background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.28);border-radius:9px;padding:7px 9px;margin-bottom:6px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="font-size:11px;color:#6ee7b7;line-height:1.35;">
              <strong>${t22('รางวัล (Rewards):', 'Rewards:')}</strong> ${rewardDesc}
            </div>
            ${meta.lootIcon ? `<span id="lootBoxIcon_${q.id}" style="font-size:20px;flex-shrink:0;">${meta.lootIcon}</span>` : ''}
          </div>

          <div style="background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.32);border-radius:9px;padding:7px 9px;margin-bottom:10px;font-size:11px;color:#fca5a5;line-height:1.35;">
            <strong>${t22('บทลงโทษหากล้มเหลว (Failure Penalty):', 'Failure Penalty:')}</strong> ${penaltyDesc}
          </div>

          <div style="display:flex;justify-content:flex-end;">
            ${btnHtml}
          </div>
        </div>
      `;
    }).join('');

    modal.innerHTML = `
      <div style="background:var(--card, #121216);border:1.5px solid #f59e0b;border-radius:16px;width:100%;max-width:450px;padding:16px;color:var(--text, #f4f4f6);max-height:88dvh;display:flex;flex-direction:column;box-shadow:0 20px 45px rgba(0,0,0,0.85);">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:10px;">
          <div>
            <strong style="font-size:16px;color:#fcd34d;display:block;">${t22('กระดานภารกิจประจำวัน (Daily Quests)', 'Daily Quests Board')}</strong>
            <div style="font-size:11px;color:#cbd5e1;margin-top:3px;">
              ${t22('รีเซ็ตในอีก', 'Resets in')}: <strong id="rpgMidnightCountdown" style="color:#34d399;font-variant-numeric:tabular-nums;">${formatMidnightCountdown()}</strong>
            </div>
          </div>
          <button type="button" onclick="document.getElementById('rpgDailyQuestModal').style.display='none'" class="btn btn-danger btn-sm">${t22('ปิด', 'Close')}</button>
        </div>

        <div style="overflow-y:auto;-webkit-overflow-scrolling:touch;flex:1;padding-right:2px;">
          ${cardsHtml}
        </div>
      </div>
    `;
    modal.style.display = 'flex';

    clearInterval(_midnightTimer22);
    _midnightTimer22 = setInterval(() => {
      const mEl = document.getElementById('rpgDailyQuestModal');
      const cdEl = document.getElementById('rpgMidnightCountdown');
      if (!mEl || mEl.style.display === 'none') {
        clearInterval(_midnightTimer22);
        return;
      }
      if (cdEl) cdEl.textContent = formatMidnightCountdown();
    }, 1000);
  };

  /* --- 7. ห่อหุ้มฟังก์ชันหลักอย่างปลอดภัยโดยไม่เขียนทับแบบทำลายของเดิม --- */
  const _prevSaveCurrentUser22 = window.saveCurrentUser;
  window.saveCurrentUser = function() {
    if (typeof currentUser !== 'undefined' && currentUser) {
      ensureDailyQuestsSynced(getTodayKey22());
      const activeShame = getActiveShameTitle();
      currentUser.shameTitle = activeShame;
    }
    const res = typeof _prevSaveCurrentUser22 === 'function'
      ? _prevSaveCurrentUser22.apply(this, arguments)
      : undefined;
    updateQuestBadge22();
    renderShameTitleTagsAcrossViews();
    return res;
  };

  const _prevRenderAll22 = window.renderAll;
  window.renderAll = function() {
    if (typeof currentUser !== 'undefined' && currentUser) {
      const todayKey = getTodayKey22();
      if (_lastObservedDay22 !== todayKey) {
        _lastObservedDay22 = todayKey;
        processOvernightQuestPenalties(todayKey);
      } else {
        ensureDailyQuestsSynced(todayKey);
      }
    }
    const res = typeof _prevRenderAll22 === 'function'
      ? _prevRenderAll22.apply(this, arguments)
      : undefined;
    injectTopRightQuestScrollButton();
    updateQuestBadge22();
    renderShameTitleTagsAcrossViews();
    return res;
  };

  const _prevRenderDashboard22 = window.renderDashboard;
  window.renderDashboard = function() {
    const res = typeof _prevRenderDashboard22 === 'function'
      ? _prevRenderDashboard22.apply(this, arguments)
      : undefined;
    renderShameTitleTagsAcrossViews();
    return res;
  };

  const _prevOpenBioModal22 = window.openBioModal;
  window.openBioModal = function() {
    const res = typeof _prevOpenBioModal22 === 'function'
      ? _prevOpenBioModal22.apply(this, arguments)
      : undefined;
    renderShameTitleTagsAcrossViews();
    return res;
  };

  const _prevRenderIgCatalogBody22 = window.renderIgCatalogBody;
  window.renderIgCatalogBody = function() {
    const res = typeof _prevRenderIgCatalogBody22 === 'function'
      ? _prevRenderIgCatalogBody22.apply(this, arguments)
      : undefined;
    renderShameTitleTagsAcrossViews();
    return res;
  };

  const _prevRenderFriendsModalContent22 = window.renderFriendsModalContent;
  window.renderFriendsModalContent = async function() {
    const res = typeof _prevRenderFriendsModalContent22 === 'function'
      ? await _prevRenderFriendsModalContent22.apply(this, arguments)
      : undefined;
    renderShameTitleTagsAcrossViews();
    return res;
  };

  /* --- 8. ตรวจสอบการเปลี่ยนวันอัตโนมัติ & Observer แบบกัน Infinite Loop --- */
  function runDailyTick22() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    const todayKey = getTodayKey22();
    if (_lastObservedDay22 !== todayKey) {
      _lastObservedDay22 = todayKey;
      const changed = processOvernightQuestPenalties(todayKey);
      if (changed && typeof window.renderAll === 'function') {
        window.renderAll();
      }
    }
    injectTopRightQuestScrollButton();
    updateQuestBadge22();
    renderShameTitleTagsAcrossViews();
  }

  let _obs22Timer = null;
  const obs22 = new MutationObserver(() => {
    if (_isMutating22) return;
    clearTimeout(_obs22Timer);
    _obs22Timer = setTimeout(() => {
      injectTopRightQuestScrollButton();
      updateQuestBadge22();
      renderShameTitleTagsAcrossViews();
    }, 90);
  });

  function bootSection22() {
    injectRpgQuestStyles();
    runDailyTick22();
    if (document.body) {
      obs22.observe(document.body, { childList: true, subtree: true });
    }
    setInterval(runDailyTick22, 15000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) runDailyTick22();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootSection22);
  } else {
    bootSection22();
  }
})();
/* === 22.1 STRICT DAILY QUEST PROGRESS VERIFICATION FIX === */
(function initStrictDailyQuestVerification() {
  let _isRefreshingQuestUi221 = false;

  function getToday221() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function isEn221() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function t221(thStr, enStr) {
    return isEn221() ? enStr : thStr;
  }

  function isProofFromToday221(lg, todayKey) {
    if (!lg) return false;
    if (lg.dateStr) return String(lg.dateStr).slice(0, 10) === todayKey;
    if (lg.id && /^pf_(\d+)/.test(String(lg.id))) {
      const ts = Number(String(lg.id).match(/^pf_(\d+)/)[1]);
      if (!Number.isNaN(ts)) {
        const d = new Date(ts);
        const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (k === todayKey) return true;
      }
    }
    if (typeof window.parseLocalDateSafe === 'function' && lg.timeStr) {
      const shortTh = window.parseLocalDateSafe(todayKey).toLocaleDateString('th-TH', { day: '2-digit', month: 'short' });
      return String(lg.timeStr).includes(shortTh);
    }
    return false;
  }

  function computeStrictProgress221(quest, dateStr = getToday221()) {
    if (!quest || typeof currentUser === 'undefined' || !currentUser) {
      return { current: 0, target: 1, pct: 0, completed: false };
    }

    const items = Array.isArray(currentUser.items) ? currentUser.items : [];
    const proofLogs = Array.isArray(currentUser.proofLogs) ? currentUser.proofLogs : [];
    const todayProofs = proofLogs.filter((lg) => isProofFromToday221(lg, dateStr));
    const dow = new Date().getDay();

    const checkedClassesToday = items.filter((it) => it.type === 'class' && it.lastCheckedDate === dateStr);
    const todayScheduledClasses = items.filter((it) => it.type === 'class' && Number(it.day) === dow);
    const todayNonClassItems = items.filter((it) => it.type !== 'class' && it.date === dateStr);
    const doneNonClassToday = todayNonClassItems.filter((it) => !!it.done);

    if (quest.tier === 'easy') {
      // ระดับง่าย: ต้องมีเช็กชื่อเข้าเรียน/หลักฐานเข้าเรียนวันนี้ หรือบันทึกโน้ตกันลืมของวันนี้จริง
      const classProofToday = todayProofs.filter((lg) =>
        String(lg.type || '').includes('เข้าเรียน') || String(lg.type || '').toLowerCase().includes('class')
      ).length;
      const hasClassCheck = Math.max(checkedClassesToday.length, classProofToday) >= 1;
      const hasTodayMemo = typeof currentUser.memo === 'string' && currentUser.memo.trim().length > 0 && currentUser.lastMemoDate === dateStr;
      const done = hasClassCheck || hasTodayMemo ? 1 : 0;
      const target = 1;
      return {
        current: done,
        target,
        pct: done >= target ? 100 : 0,
        completed: done >= target
      };
    }

    if (quest.tier === 'medium') {
      // ระดับปานกลาง: ต้องทำภารกิจอ่านหนังสือ/ทำงานสำเร็จวันนี้ >= 1 รายการ หรือเข้าเรียนครบทุกวิชาของวันนี้ (ต้องมีวิชาเรียนวันนี้ด้วย)
      const taskProofToday = todayProofs.filter((lg) =>
        !(String(lg.type || '').includes('เข้าเรียน') || String(lg.type || '').toLowerCase().includes('class'))
      ).length;
      const completedTasksToday = Math.max(doneNonClassToday.length, taskProofToday);
      const attendedAllToday = todayScheduledClasses.length > 0 &&
        todayScheduledClasses.every((c) => c.lastCheckedDate === dateStr);

      const completed = completedTasksToday >= 1 || attendedAllToday;
      const pct = completed ? 100 : Math.min(50, completedTasksToday * 50);
      return {
        current: completed ? 1 : completedTasksToday,
        target: 1,
        pct,
        completed
      };
    }

    // ระดับยาก: ต้องมีรายการของวันนี้และเคลียร์สำเร็จ 100% หรือสะสมชั่วโมงเรียน/โฟกัสวันนี้ครบ >= 2 ชม.
    const totalToday = todayScheduledClasses.length + todayNonClassItems.length;
    const doneToday = checkedClassesToday.length + doneNonClassToday.length;
    const allCleared = totalToday > 0 && doneToday >= totalToday;

    const focusHoursToday = [
      ...checkedClassesToday,
      ...doneNonClassToday
    ].reduce((acc, it) => acc + (Number(it.hours) || 0), 0);
    const targetHours = 2;
    const hoursMet = focusHoursToday >= targetHours;

    const completed = allCleared || hoursMet;
    const itemRatioPct = totalToday > 0 ? Math.round((doneToday / totalToday) * 100) : 0;
    const hourRatioPct = Math.min(100, Math.round((focusHoursToday / targetHours) * 100));
    const pct = completed ? 100 : Math.min(99, Math.max(itemRatioPct, hourRatioPct));

    return {
      current: pct,
      target: 100,
      pct,
      completed
    };
  }

  // บันทึกวันที่อัปเดตโน้ตกันลืม เพื่อไม่ให้ใช้โน้ตค้างจากวันก่อนมาผ่านเควส Easy อัตโนมัติ
  const _prevSaveMemo221 = window.saveMemo;
  if (typeof _prevSaveMemo221 === 'function' && !_prevSaveMemo221._q221Wrapped) {
    const wrappedMemo = function() {
      const res = _prevSaveMemo221.apply(this, arguments);
      if (typeof currentUser !== 'undefined' && currentUser && typeof currentUser.memo === 'string' && currentUser.memo.trim().length > 0) {
        currentUser.lastMemoDate = getToday221();
        if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      }
      return res;
    };
    wrappedMemo._q221Wrapped = true;
    window.saveMemo = wrappedMemo;
  }

  function refreshQuestModalCardsStrict() {
    if (_isRefreshingQuestUi221) return;
    const modal = document.getElementById('rpgDailyQuestModal');
    if (!modal || modal.style.display === 'none') return;
    if (typeof currentUser === 'undefined' || !currentUser?.dailyQuests?.quests) return;

    _isRefreshingQuestUi221 = true;
    try {
      const todayKey = getToday221();
      const quests = currentUser.dailyQuests.quests;
      const cards = Array.from(modal.querySelectorAll('.rpg-quest-card'));

      cards.forEach((card, idx) => {
        const q = quests[idx];
        if (!q) return;
        const prog = computeStrictProgress221(q, todayKey);

        // อัปเดตเปอร์เซ็นต์และหลอดความคืบหน้า
        const pctSpan = Array.from(card.querySelectorAll('span')).find((sp) => /^\d+%$/.test((sp.textContent || '').trim()));
        if (pctSpan) pctSpan.textContent = `${prog.pct}%`;

        const fillEl = card.querySelector('.rpg-progress-fill');
        if (fillEl) fillEl.style.width = `${prog.pct}%`;

        // อัปเดตปุ่ม Claim Reward ให้ตรงกับความจริง (ยังไม่ครบเงื่อนไข -> ล็อกปุ่ม)
        const actionRow = card.lastElementChild;
        const btn = actionRow ? actionRow.querySelector('button') : null;
        if (btn && !q.claimed) {
          if (prog.completed) {
            btn.disabled = false;
            btn.style.opacity = '1';
            btn.style.cursor = 'pointer';
            btn.style.background = '#10b981';
            btn.style.borderColor = '#10b981';
            btn.style.color = '#020617';
            btn.style.fontWeight = '900';
            btn.textContent = t221('ตรวจสอบ & รับรางวัล (Claim Reward)', 'Claim Reward');
            btn.onclick = () => window.claimDailyQuestReward(q.id);
          } else {
            btn.disabled = true;
            btn.style.opacity = '0.5';
            btn.style.cursor = 'not-allowed';
            btn.style.background = '';
            btn.style.borderColor = '';
            btn.style.color = '';
            btn.textContent = t221('ยังไม่ครบเงื่อนไข', 'In Progress');
            btn.onclick = null;
          }
        }
      });
    } finally {
      _isRefreshingQuestUi221 = false;
    }
  }

  // ดัก claimDailyQuestReward ให้ตรวจความคืบหน้าแบบเข้มงวดก่อนให้แต้ม/เปิดกล่องเสมอ
  const _prevClaim221 = window.claimDailyQuestReward;
  if (typeof _prevClaim221 === 'function' && !_prevClaim221._q221Wrapped) {
    const wrappedClaim = function(questId) {
      if (typeof currentUser !== 'undefined' && currentUser?.dailyQuests?.quests) {
        const q = currentUser.dailyQuests.quests.find((item) => item.id === questId);
        if (q && !q.claimed) {
          const prog = computeStrictProgress221(q, getToday221());
          if (!prog.completed) {
            refreshQuestModalCardsStrict();
            alert(t221(
              `ยังไม่ผ่านเงื่อนไขเควส (${prog.pct}%) กรุณาทำภารกิจของวันนี้ให้ครบก่อนกดรับรางวัลครับ`,
              `Quest condition not met (${prog.pct}%). Complete today's requirement before claiming.`
            ));
            return;
          }
        }
      }
      return _prevClaim221.apply(this, arguments);
    };
    wrappedClaim._q221Wrapped = true;
    window.claimDailyQuestReward = wrappedClaim;
  }

  const _prevOpenBoard221 = window.openRpgQuestBoardModal;
  if (typeof _prevOpenBoard221 === 'function' && !_prevOpenBoard221._q221Wrapped) {
    const wrappedOpen = function() {
      const res = _prevOpenBoard221.apply(this, arguments);
      setTimeout(refreshQuestModalCardsStrict, 20);
      return res;
    };
    wrappedOpen._q221Wrapped = true;
    window.openRpgQuestBoardModal = wrappedOpen;
  }

  let _obs221Timer = null;
  const obs221 = new MutationObserver(() => {
    if (_isRefreshingQuestUi221) return;
    clearTimeout(_obs221Timer);
    _obs221Timer = setTimeout(refreshQuestModalCardsStrict, 80);
  });

  if (document.body) {
    obs221.observe(document.body, { childList: true, subtree: true });
    refreshQuestModalCardsStrict();
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      obs221.observe(document.body, { childList: true, subtree: true });
      refreshQuestModalCardsStrict();
    });
  }
})();
/* === 23. 6 AM DAILY QUEST CYCLE, AUTO-POPUP, 7-DAY POOL & FRIEND SHAME TITLES === */
(function initQuestCycle6AmAndSocialShameAddon() {
  const CYCLE_STYLE_ID = 'lifeflowQuestCycle6AmAndMobileFixStyle';
  const POPUP_STORAGE_PREFIX = 'lf_quest6am_shown_';

  const QUEST_POOL_23 = {
    easy: [
      { id: 'e1', kind: 'class_or_memo', target: 1, pts: 10, hp: 5, level: 'light', th: 'เข้าเรียนตรงเวลา 1 วิชา หรือบันทึกโน้ตกันลืม', en: 'Attend 1 class on time or save a quick memo' },
      { id: 'e2', kind: 'memo_only', target: 1, pts: 10, hp: 5, level: 'light', th: 'บันทึกโน้ตกันลืม (Memo) ของรอบวันนี้ 1 รายการ', en: 'Save 1 quick memo in today\'s cycle' },
      { id: 'e3', kind: 'morning_class', target: 1, pts: 10, hp: 5, level: 'light', th: 'เช็กชื่อเข้าเรียนช่วงเช้าก่อน 10:00 น. สำเร็จ 1 วิชา', en: 'Check in to a morning class before 10:00 AM' },
      { id: 'e4', kind: 'focus_round', target: 1, pts: 10, hp: 5, level: 'light', th: 'ทำภารกิจอ่านหนังสือ/โฟกัสสำเร็จอย่างน้อย 1 รอบ', en: 'Complete at least 1 reading/focus session' },
      { id: 'e5', kind: 'workout_one', target: 1, pts: 10, hp: 5, level: 'light', th: 'ทำรายการออกกำลังกายสำเร็จ 1 รายการ', en: 'Complete 1 workout item' },
      { id: 'e6', kind: 'task_one', target: 1, pts: 10, hp: 5, level: 'light', th: 'เคลียร์งาน Assignment / งานค้างสำเร็จ 1 ชิ้น', en: 'Complete 1 assignment/task item' },
      { id: 'e7', kind: 'any_proof', target: 1, pts: 10, hp: 5, level: 'light', th: 'ส่งรูปหลักฐานยืนยันความคืบหน้าอย่างน้อย 1 โพสต์', en: 'Submit at least 1 verified proof post' },
      { id: 'e8', kind: 'class_one', target: 1, pts: 10, hp: 5, level: 'light', th: 'เช็กชื่อเข้าเรียนให้สำเร็จอย่างน้อย 1 วิชาในรอบนี้', en: 'Complete at least 1 class check-in in this cycle' }
    ],
    medium: [
      { id: 'm1', kind: 'all_classes', target: 1, pts: 25, hp: 10, lootTier: 'medium', level: 'medium', th: 'เข้าเรียนครบทุกวิชาที่กำหนดของรอบนี้', en: 'Attend all scheduled classes in this cycle' },
      { id: 'm2', kind: 'study_hours_1_5', target: 1.5, pts: 25, hp: 10, lootTier: 'medium', level: 'medium', th: 'สะสมเวลาอ่านหนังสือ/โฟกัสสำเร็จรวม 1.5 ชม.', en: 'Accumulate 1.5 hrs of reading/focus' },
      { id: 'm3', kind: 'done_two_items', target: 2, pts: 25, hp: 10, lootTier: 'medium', level: 'medium', th: 'ทำภารกิจ/รายการสำเร็จรวม 2 รายการ', en: 'Complete 2 items/tasks in total' },
      { id: 'm4', kind: 'workout_and_read', target: 2, pts: 25, hp: 10, lootTier: 'medium', level: 'medium', th: 'ออกกำลังกายสำเร็จ + อ่านหนังสือ/โฟกัสในรอบเดียวกัน', en: 'Complete both workout and reading/focus in this cycle' },
      { id: 'm5', kind: 'two_proofs', target: 2, pts: 25, hp: 10, lootTier: 'medium', level: 'medium', th: 'เช็กชื่อและส่งหลักฐานรูปถ่ายรวม 2 โพสต์', en: 'Submit 2 verified photo proofs (class/task)' },
      { id: 'm6', kind: 'two_tasks_or_class', target: 2, pts: 25, hp: 10, lootTier: 'medium', level: 'medium', th: 'เคลียร์งาน/รายการเรียนให้เสร็จครบ 2 รายการ', en: 'Complete 2 study/task/class items' },
      { id: 'm7', kind: 'study_hours_1_plus_task', target: 1, pts: 25, hp: 10, lootTier: 'medium', level: 'medium', th: 'อ่านหนังสือ/โฟกัสอย่างน้อย 1 ชม. พร้อมเคลียร์งาน 1 รายการ', en: 'Complete 1+ hr reading/focus and 1 task' },
      { id: 'm8', kind: 'class_plus_workout', target: 2, pts: 25, hp: 10, lootTier: 'medium', level: 'medium', th: 'เข้าเรียนอย่างน้อย 1 วิชา และออกกำลังกาย 1 รายการ', en: 'Attend 1+ class and complete 1 workout' }
    ],
    hard: [
      { id: 'h1', kind: 'clear_all_100', target: 100, pts: 50, hp: 20, lootTier: 'rare', level: 'heavy', th: 'เคลียร์รายการของรอบนี้สำเร็จครบ 100%', en: 'Clear 100% of items in this cycle' },
      { id: 'h2', kind: 'study_hours_3', target: 3, pts: 50, hp: 20, lootTier: 'rare', level: 'heavy', th: 'สะสมเวลาอ่านหนังสือ/โฟกัสสำเร็จรวม 3 ชม.', en: 'Accumulate 3 hrs of reading/focus' },
      { id: 'h3', kind: 'all_class_plus_read_1h', target: 2, pts: 50, hp: 20, lootTier: 'rare', level: 'heavy', th: 'เข้าเรียนครบทุกคาบ + อ่านหนังสือ/โฟกัสสะสม 1 ชม.', en: 'Attend all classes + 1 hr reading/focus' },
      { id: 'h4', kind: 'done_three_plus', target: 3, pts: 50, hp: 20, lootTier: 'rare', level: 'heavy', th: 'ทำภารกิจสำเร็จรวม 3 รายการขึ้นไปในรอบเดียว', en: 'Complete 3 or more items in this cycle' },
      { id: 'h5', kind: 'study_hours_2_5', target: 2.5, pts: 50, hp: 20, lootTier: 'rare', level: 'heavy', th: 'ทำเวลาอ่านหนังสือ/โฟกัสให้ถึง 2.5 ชม.', en: 'Reach 2.5 hrs of reading/focus time' },
      { id: 'h6', kind: 'three_proofs', target: 3, pts: 50, hp: 20, lootTier: 'rare', level: 'heavy', th: 'ส่งรูปหลักฐานยืนยันภารกิจ/เข้าเรียนครบ 3 โพสต์', en: 'Submit 3 verified photo proofs' },
      { id: 'h7', kind: 'all_non_class_100', target: 100, pts: 50, hp: 20, lootTier: 'rare', level: 'heavy', th: 'เคลียร์งานอ่านหนังสือ/ออกกำลังกาย/งานค้างครบ 100%', en: 'Clear 100% of reading, workout, and assignment items' },
      { id: 'h8', kind: 'focus_and_two_items', target: 2, pts: 50, hp: 20, lootTier: 'rare', level: 'heavy', th: 'สะสมเวลาโฟกัส/เรียน 2 ชม. และเคลียร์รายการได้ 2 ชิ้น', en: 'Log 2 hrs focus/class and complete 2 items' }
    ]
  };

  const SHAME_TITLES_23 = {
    light: [
      { th: 'ไอ้ขี้เกียจสันหลังยาว (หนีเควส)', en: 'Lazy Backbone (Quest Dodger)' },
      { th: 'ตัวตึงสายอู้ประจำวัน (เควสเบาไม่ทำ)', en: 'Daily Slacker Star (Skipped Easy Quest)' }
    ],
    medium: [
      { th: 'ตัวถ่วงประจำคณะ (เควสไม่ทำ รอวัน F)', en: 'Faculty Deadweight (No Quests, F Incoming)' },
      { th: 'เศษซากวินัย (ขี้แพ้ประจำวัน)', en: 'Discipline Scrap (Daily Loser)' }
    ],
    heavy: [
      { th: 'ไอ้กระจอกติดเตียง (ล้มเหลวซ้ำซาก)', en: 'Bedridden Scrub (Repeated Failure)' },
      { th: 'จอมพ่ายแพ้สายเปื่อย (เควสยากแตกพ่าย)', en: 'Soggy Defeat Lord (Hard Quest Ruined)' }
    ]
  };

  let _isMutating23 = false;
  let _lastCycleKey23 = null;
  let _countdownInterval23 = null;
  let _popupDebounceTimer23 = null;

  function isEn23() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function t23(thStr, enStr) {
    return isEn23() ? enStr : thStr;
  }

  function formatLocalYmd(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /* --- 1. คำนวณรอบวันเควส 06:00 น. (6 AM Daily Cycle) แบบปลอดภัยต่อ iOS Timezone --- */
  function getCycleAnchorDate6Am(nowDate = new Date()) {
    const yr = nowDate.getFullYear();
    const mo = nowDate.getMonth();
    const dy = nowDate.getDate();
    const today6Am = new Date(yr, mo, dy, 6, 0, 0, 0);
    if (nowDate.getTime() < today6Am.getTime()) {
      return new Date(yr, mo, dy - 1, 6, 0, 0, 0);
    }
    return today6Am;
  }

  window.getQuestCycleKey = function(nowDate = new Date()) {
    const anchor = getCycleAnchorDate6Am(nowDate);
    return formatLocalYmd(anchor);
  };

  function getNext6AmDeadline(nowDate = new Date()) {
    const anchor = getCycleAnchorDate6Am(nowDate);
    return new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + 1, 6, 0, 0, 0);
  }

  function formatCountdownToNext6Am(nowDate = new Date()) {
    const next6 = getNext6AmDeadline(nowDate);
    const diffSec = Math.max(0, Math.floor((next6.getTime() - nowDate.getTime()) / 1000));
    const hrs = String(Math.floor(diffSec / 3600)).padStart(2, '0');
    const mins = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
    const secs = String(diffSec % 60).padStart(2, '0');
    return `${hrs}:${mins}:${secs}`;
  }

  function start6AmCountdownLoop() {
    clearInterval(_countdownInterval23);
    const updateNow = () => {
      const cdEl = document.getElementById('rpgMidnightCountdown');
      if (cdEl) cdEl.textContent = formatCountdownToNext6Am(new Date());
    };
    updateNow();
    _countdownInterval23 = setInterval(() => {
      const modal = document.getElementById('rpgDailyQuestModal');
      if (!modal || modal.style.display === 'none') {
        clearInterval(_countdownInterval23);
        return;
      }
      updateNow();
    }, 1000);
  }

  /* --- 4. ปรับ CSS Modal บน iOS Safari / Android ให้ Scroll ลื่นและไม่ถูกแถบลอยบัง --- */
  function injectMobileSafeQuestStyles() {
    if (document.getElementById(CYCLE_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = CYCLE_STYLE_ID;
    style.textContent = `
      #rpgDailyQuestModal.ios-full-modal {
        min-height: 100dvh !important;
        height: 100dvh !important;
        padding-top: max(16px, env(safe-area-inset-top)) !important;
        padding-bottom: max(28px, env(safe-area-inset-bottom)) !important;
        box-sizing: border-box !important;
      }
      #rpgDailyQuestModal .rpg-quest-scroll-body {
        overflow-y: auto !important;
        -webkit-overflow-scrolling: touch !important;
        overscroll-behavior: contain;
        padding-bottom: 52px !important;
      }
      .addon-shame-title-tag {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        background: linear-gradient(90deg, #450a0a 0%, #991b1b 50%, #450a0a 100%);
        border: 1.5px solid #ef4444;
        color: #fecaca;
        font-size: 10px;
        font-weight: 900;
        padding: 2px 8px;
        border-radius: 999px;
        max-width: 100%;
        box-shadow: 0 0 12px rgba(239, 68, 68, 0.75);
      }
      .addon-shame-title-tag.compact {
        font-size: 9px;
        padding: 1px 6px;
        margin-bottom: 3px;
      }
    `;
    document.head.appendChild(style);
  }

  /* --- 2. สุ่มโจทย์ 7-Day Non-Repeating Pool แบบ Deterministic ตาม questCycleKey --- */
  function hashSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function pickNonRepeatingTemplate(tier, cycleKey, historyList) {
    const pool = QUEST_POOL_23[tier] || QUEST_POOL_23.easy;
    const recentIds = new Set(Array.isArray(historyList) ? historyList.slice(-6) : []);
    const baseSeed = hashSeed(`${cycleKey}_${tier}`);

    // จัดลำดับตัวเลือกตาม seed และกรองไม่ให้ซ้ำกับ 6 รอบก่อนหน้า
    const candidates = pool.map((tpl, idx) => ({
      tpl,
      score: hashSeed(`${baseSeed}_${idx}_${tpl.id}`)
    })).sort((a, b) => a.score - b.score);

    const fresh = candidates.find((c) => !recentIds.has(c.tpl.id));
    return fresh ? fresh.tpl : candidates[0].tpl;
  }

  function buildCycleQuestSet(cycleKey) {
    if (!Array.isArray(currentUser.questHistory7d)) {
      currentUser.questHistory7d = [];
    }

    const easyTpl = pickNonRepeatingTemplate('easy', cycleKey, currentUser.questHistory7d);
    const medTpl = pickNonRepeatingTemplate('medium', cycleKey, currentUser.questHistory7d);
    const hardTpl = pickNonRepeatingTemplate('hard', cycleKey, currentUser.questHistory7d);

    currentUser.questHistory7d.push(easyTpl.id, medTpl.id, hardTpl.id);
    if (currentUser.questHistory7d.length > 24) {
      currentUser.questHistory7d = currentUser.questHistory7d.slice(-24);
    }

    return {
      date: cycleKey,
      cycleKey,
      quests: [
        {
          id: `${cycleKey}_easy_${easyTpl.id}`,
          kind: easyTpl.kind,
          tier: 'easy',
          titleTh: easyTpl.th,
          titleEn: easyTpl.en,
          target: easyTpl.target,
          reward: { points: easyTpl.pts, hp: easyTpl.hp, lootTier: null },
          penalty: { points: 10, hp: 10, level: easyTpl.level || 'light' },
          claimed: false,
          claimedAt: null
        },
        {
          id: `${cycleKey}_medium_${medTpl.id}`,
          kind: medTpl.kind,
          tier: 'medium',
          titleTh: medTpl.th,
          titleEn: medTpl.en,
          target: medTpl.target,
          reward: { points: medTpl.pts, hp: medTpl.hp, lootTier: 'medium' },
          penalty: { points: 20, hp: 15, level: medTpl.level || 'medium' },
          claimed: false,
          claimedAt: null
        },
        {
          id: `${cycleKey}_hard_${hardTpl.id}`,
          kind: hardTpl.kind,
          tier: 'hard',
          titleTh: hardTpl.th,
          titleEn: hardTpl.en,
          target: hardTpl.target,
          reward: { points: hardTpl.pts, hp: hardTpl.hp, lootTier: 'rare' },
          penalty: { points: 35, hp: 25, level: hardTpl.level || 'heavy' },
          claimed: false,
          claimedAt: null
        }
      ]
    };
  }

  function isLogInCycle(lg, cycleKey) {
    if (!lg) return false;
    const anchor = new Date(
      Number(cycleKey.slice(0, 4)),
      Number(cycleKey.slice(5, 7)) - 1,
      Number(cycleKey.slice(8, 10)),
      6, 0, 0, 0
    );
    const startTs = anchor.getTime();
    const endTs = startTs + 24 * 60 * 60 * 1000;

    if (lg.id && /^pf_(\d+)/.test(String(lg.id))) {
      const ts = Number(String(lg.id).match(/^pf_(\d+)/)[1]);
      if (!Number.isNaN(ts)) return ts >= startTs && ts < endTs;
    }
    return lg.dateStr === cycleKey;
  }

  function evaluateCycleQuest(quest, cycleKey) {
    if (!quest || typeof currentUser === 'undefined' || !currentUser) {
      return { pct: 0, completed: false };
    }

    const items = Array.isArray(currentUser.items) ? currentUser.items : [];
    const proofs = (Array.isArray(currentUser.proofLogs) ? currentUser.proofLogs : []).filter((lg) => isLogInCycle(lg, cycleKey));
    const now = new Date();
    const dow = now.getDay();

    const checkedClasses = items.filter((i) => i.type === 'class' && i.lastCheckedDate === cycleKey);
    const scheduledClasses = items.filter((i) => i.type === 'class' && Number(i.day) === dow);
    const doneTasks = items.filter((i) => i.type !== 'class' && !!i.done && (!i.date || i.date === cycleKey));
    const todayAllItems = [...scheduledClasses, ...items.filter((i) => i.type !== 'class' && i.date === cycleKey)];
    const todayDoneItems = [...checkedClasses, ...doneTasks];

    const classProofs = proofs.filter((p) => String(p.type || '').includes('เข้าเรียน') || String(p.type || '').toLowerCase().includes('class'));
    const taskProofs = proofs.filter((p) => !(String(p.type || '').includes('เข้าเรียน') || String(p.type || '').toLowerCase().includes('class')));

    const studyItems = items.filter((i) => i.type === 'reading' && !!i.done && (!i.date || i.date === cycleKey));
    const workoutItems = items.filter((i) => i.type === 'workout' && !!i.done && (!i.date || i.date === cycleKey));
    const assignmentItems = items.filter((i) => i.type === 'task' && !!i.done && (!i.date || i.date === cycleKey));

    const focusHours = [...checkedClasses, ...studyItems, ...doneTasks]
      .reduce((sum, it) => sum + (Number(it.hours) || 0), 0);

    const hasMemoInCycle = typeof currentUser.memo === 'string' &&
      currentUser.memo.trim().length > 0 &&
      currentUser.lastMemoCycle === cycleKey;

    const hasMorningClassCheck = checkedClasses.some((c) => {
      if (!c.lastCheckedTime) return false;
      const [h, m] = String(c.lastCheckedTime).split(':').map(Number);
      return ((h || 0) * 60 + (m || 0)) < 600;
    }) || classProofs.some((p) => {
      if (!p.id || !/^pf_(\d+)/.test(String(p.id))) return false;
      const d = new Date(Number(String(p.id).match(/^pf_(\d+)/)[1]));
      return (d.getHours() * 60 + d.getMinutes()) < 600;
    });

    let completed = false;
    let pct = 0;

    switch (quest.kind) {
      case 'memo_only':
        completed = hasMemoInCycle;
        pct = completed ? 100 : 0;
        break;
      case 'morning_class':
        completed = hasMorningClassCheck;
        pct = completed ? 100 : 0;
        break;
      case 'focus_round':
        completed = studyItems.length >= 1 || taskProofs.length >= 1;
        pct = completed ? 100 : 0;
        break;
      case 'workout_one':
        completed = workoutItems.length >= 1;
        pct = completed ? 100 : 0;
        break;
      case 'task_one':
        completed = assignmentItems.length >= 1 || doneTasks.length >= 1;
        pct = completed ? 100 : 0;
        break;
      case 'any_proof':
        completed = proofs.length >= 1;
        pct = completed ? 100 : 0;
        break;
      case 'class_one':
        completed = checkedClasses.length >= 1 || classProofs.length >= 1;
        pct = completed ? 100 : 0;
        break;
      case 'all_classes':
        completed = scheduledClasses.length > 0 && scheduledClasses.every((c) => c.lastCheckedDate === cycleKey);
        pct = scheduledClasses.length > 0 ? Math.min(100, Math.round((checkedClasses.length / scheduledClasses.length) * 100)) : 0;
        break;
      case 'study_hours_1_5':
        completed = focusHours >= 1.5;
        pct = Math.min(100, Math.round((focusHours / 1.5) * 100));
        break;
      case 'done_two_items': {
        const c = Math.max(todayDoneItems.length, proofs.length);
        completed = c >= 2;
        pct = Math.min(100, Math.round((c / 2) * 100));
        break;
      }
      case 'workout_and_read': {
        const okW = workoutItems.length >= 1 ? 1 : 0;
        const okR = (studyItems.length >= 1 || focusHours >= 0.5) ? 1 : 0;
        completed = (okW + okR) >= 2;
        pct = (okW + okR) * 50;
        break;
      }
      case 'two_proofs':
        completed = proofs.length >= 2;
        pct = Math.min(100, Math.round((proofs.length / 2) * 100));
        break;
      case 'two_tasks_or_class': {
        const c = checkedClasses.length + doneTasks.length;
        completed = c >= 2;
        pct = Math.min(100, Math.round((c / 2) * 100));
        break;
      }
      case 'study_hours_1_plus_task': {
        const hOk = focusHours >= 1 ? 1 : 0;
        const tOk = (doneTasks.length >= 1 || assignmentItems.length >= 1) ? 1 : 0;
        completed = (hOk + tOk) >= 2;
        pct = (hOk + tOk) * 50;
        break;
      }
      case 'class_plus_workout': {
        const cOk = checkedClasses.length >= 1 ? 1 : 0;
        const wOk = workoutItems.length >= 1 ? 1 : 0;
        completed = (cOk + wOk) >= 2;
        pct = (cOk + wOk) * 50;
        break;
      }
      case 'clear_all_100':
        completed = todayAllItems.length > 0 && todayDoneItems.length >= todayAllItems.length;
        pct = todayAllItems.length > 0 ? Math.min(100, Math.round((todayDoneItems.length / todayAllItems.length) * 100)) : 0;
        break;
      case 'study_hours_3':
        completed = focusHours >= 3;
        pct = Math.min(100, Math.round((focusHours / 3) * 100));
        break;
      case 'all_class_plus_read_1h': {
        const allC = scheduledClasses.length > 0 && scheduledClasses.every((c) => c.lastCheckedDate === cycleKey);
        completed = allC && focusHours >= 1;
        pct = Math.min(100, ((allC ? 50 : 0) + Math.min(50, Math.round((focusHours / 1) * 50))));
        break;
      }
      case 'done_three_plus':
        completed = todayDoneItems.length >= 3;
        pct = Math.min(100, Math.round((todayDoneItems.length / 3) * 100));
        break;
      case 'study_hours_2_5':
        completed = focusHours >= 2.5;
        pct = Math.min(100, Math.round((focusHours / 2.5) * 100));
        break;
      case 'three_proofs':
        completed = proofs.length >= 3;
        pct = Math.min(100, Math.round((proofs.length / 3) * 100));
        break;
      case 'all_non_class_100': {
        const nonClsAll = items.filter((i) => i.type !== 'class' && i.date === cycleKey);
        const nonClsDone = nonClsAll.filter((i) => !!i.done);
        completed = nonClsAll.length > 0 && nonClsDone.length >= nonClsAll.length;
        pct = nonClsAll.length > 0 ? Math.min(100, Math.round((nonClsDone.length / nonClsAll.length) * 100)) : 0;
        break;
      }
      case 'focus_and_two_items': {
        const fPct = Math.min(50, Math.round((focusHours / 2) * 50));
        const dPct = Math.min(50, Math.round((todayDoneItems.length / 2) * 50));
        completed = focusHours >= 2 && todayDoneItems.length >= 2;
        pct = fPct + dPct;
        break;
      }
      default: {
        const hasAny = checkedClasses.length >= 1 || hasMemoInCycle || proofs.length >= 1;
        completed = hasAny;
        pct = hasAny ? 100 : 0;
      }
    }

    return { pct: completed ? 100 : Math.min(99, pct), completed };
  }

  /* --- บันทึกเวลาเช็กชื่อ & รอบบันทึกโน้ต --- */
  const _prevAttend23 = window.attendClass;
  if (typeof _prevAttend23 === 'function' && !_prevAttend23._q23Wrapped) {
    const wrappedAttend = async function(id, attended) {
      const res = await _prevAttend23.apply(this, arguments);
      const ck = window.getQuestCycleKey(new Date());
      const it = typeof currentUser !== 'undefined' && currentUser?.items?.find((x) => String(x.id) === String(id));
      if (it && it.lastCheckedDate === ck && !it.lastCheckedTime) {
        const n = new Date();
        it.lastCheckedTime = `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
        if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      }
      return res;
    };
    wrappedAttend._q23Wrapped = true;
    window.attendClass = wrappedAttend;
  }

  const _prevMemo23 = window.saveMemo;
  if (typeof _prevMemo23 === 'function' && !_prevMemo23._q23Wrapped) {
    const wrappedMemo = function() {
      const res = _prevMemo23.apply(this, arguments);
      if (typeof currentUser !== 'undefined' && currentUser && typeof currentUser.memo === 'string' && currentUser.memo.trim().length > 0) {
        currentUser.lastMemoCycle = window.getQuestCycleKey(new Date());
        if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      }
      return res;
    };
    wrappedMemo._q23Wrapped = true;
    window.saveMemo = wrappedMemo;
  }

  /* --- ตรวจสอบเปลี่ยนรอบ 06:00 น., ลงโทษรอบก่อนหน้า และเด้งหน้าต่างอัตโนมัติ --- */
  function hasBlockingModalOpen() {
    const proofModal = document.getElementById('proofModal');
    if (proofModal && !proofModal.classList.contains('hidden') && proofModal.style.display !== 'none') return true;
    const authView = document.getElementById('authView');
    if (authView && !authView.classList.contains('hidden')) return true;
    const alarmModal = document.getElementById('alarmModal');
    if (alarmModal && !alarmModal.classList.contains('hidden') && alarmModal.style.display !== 'none') return true;
    return false;
  }

  function hasShownPopupForCycle(userId, cycleKey) {
    try {
      return localStorage.getItem(`${POPUP_STORAGE_PREFIX}${userId}_${cycleKey}`) === '1';
    } catch (e) {
      return false;
    }
  }

  function markPopupShownForCycle(userId, cycleKey) {
    try {
      localStorage.setItem(`${POPUP_STORAGE_PREFIX}${userId}_${cycleKey}`, '1');
    } catch (e) {}
  }

  function syncCycleAndMaybePopup(forceCheck = false) {
    if (typeof currentUser === 'undefined' || !currentUser || !currentUser.id) return false;
    injectMobileSafeQuestStyles();

    const now = new Date();
    const cycleKey = window.getQuestCycleKey(now);
    const prevCycle = currentUser.dailyQuests?.cycleKey || currentUser.dailyQuests?.date || null;
    let stateChanged = false;

    if (prevCycle && prevCycle !== cycleKey && Array.isArray(currentUser.dailyQuests?.quests)) {
      const isPaused = !!(currentUser.settings && currentUser.settings.pause);
      const unclaimed = currentUser.dailyQuests.quests.filter((q) => !q.claimed && !q.cyclePenalized);

      if (unclaimed.length > 0) {
        unclaimed.forEach((q) => { q.cyclePenalized = true; });
        stateChanged = true;

        if (!isPaused) {
          let lostPts = 0;
          let lostHp = 0;
          let maxLvl = 'light';

          unclaimed.forEach((q) => {
            lostPts += Math.abs(Number(q.penalty?.points) || 0);
            lostHp += Math.abs(Number(q.penalty?.hp) || 0);
            if (q.penalty?.level === 'heavy') maxLvl = 'heavy';
            else if (q.penalty?.level === 'medium' && maxLvl !== 'heavy') maxLvl = 'medium';
          });

          currentUser.points = (Number(currentUser.points) || 0) - lostPts;
          if (typeof window.changeHp === 'function') window.changeHp(-lostHp);
          else currentUser.hp = Math.max(0, (Number(currentUser.hp ?? 100)) - lostHp);

          const pool = SHAME_TITLES_23[maxLvl] || SHAME_TITLES_23.medium;
          const picked = pool[Math.floor(Math.random() * pool.length)];
          currentUser.shameTitle = {
            titleTh: picked.th,
            titleEn: picked.en,
            level: maxLvl,
            fromCycle: prevCycle,
            expiresAt: Date.now() + 24 * 60 * 60 * 1000
          };
        }
      }
    }

    if (!currentUser.dailyQuests || (currentUser.dailyQuests.cycleKey || currentUser.dailyQuests.date) !== cycleKey) {
      currentUser.dailyQuests = buildCycleQuestSet(cycleKey);
      stateChanged = true;
    }

    if (stateChanged && typeof window.saveCurrentUser === 'function') {
      window.saveCurrentUser();
    }

    const shouldAutoPopup =
      (forceCheck || _lastCycleKey23 !== cycleKey) &&
      !hasShownPopupForCycle(currentUser.id, cycleKey);

    _lastCycleKey23 = cycleKey;

    if (shouldAutoPopup) {
      if (hasBlockingModalOpen()) {
        clearTimeout(_popupDebounceTimer23);
        _popupDebounceTimer23 = setTimeout(() => syncCycleAndMaybePopup(true), 2000);
      } else {
        markPopupShownForCycle(currentUser.id, cycleKey);
        if (typeof window.showIosInAppBanner === 'function') {
          window.showIosInAppBanner(
            t23('ภารกิจประจำวันชุดใหม่ (รอบ 06:00 น.) มาถึงแล้ว!', 'New 6:00 AM Daily Quest Cycle Arrived!'),
            t23('กระดานภารกิจรอบใหม่เปิดแล้ว รีบพิชิตเพื่อรับแต้มและกล่องสุ่ม', 'Your new daily quest board is ready. Claim points and loot boxes!')
          );
        }
        if (typeof window.openRpgQuestBoardModal === 'function') {
          setTimeout(() => {
            if (!hasBlockingModalOpen()) window.openRpgQuestBoardModal();
          }, 120);
        }
      }
    }

    return stateChanged;
  }

  /* --- ห่อหุ้ม openRpgQuestBoardModal เพื่อใช้รอบ 06:00 น., โจทย์ 7 วัน และ Safe Area มือถือ --- */
  const _prevOpenQuestBoard23 = window.openRpgQuestBoardModal;
  window.openRpgQuestBoardModal = function() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    injectMobileSafeQuestStyles();

    const cycleKey = window.getQuestCycleKey(new Date());
    if (!currentUser.dailyQuests || (currentUser.dailyQuests.cycleKey || currentUser.dailyQuests.date) !== cycleKey) {
      currentUser.dailyQuests = buildCycleQuestSet(cycleKey);
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
    }

    if (typeof _prevOpenQuestBoard23 === 'function') {
      _prevOpenQuestBoard23.apply(this, arguments);
    }

    const modal = document.getElementById('rpgDailyQuestModal');
    if (!modal) return;
    modal.classList.add('ios-full-modal');

    const quests = currentUser.dailyQuests?.quests || [];
    const cards = Array.from(modal.querySelectorAll('.rpg-quest-card'));
    cards.forEach((card, idx) => {
      const q = quests[idx];
      if (!q) return;
      const prog = evaluateCycleQuest(q, cycleKey);
      const titleDiv = card.querySelector('div[style*="font-size:13px;font-weight:700"]');
      if (titleDiv) titleDiv.textContent = t23(q.titleTh, q.titleEn);

      const pctSpan = Array.from(card.querySelectorAll('span')).find((sp) => /^\d+%$/.test((sp.textContent || '').trim()));
      if (pctSpan) pctSpan.textContent = `${prog.pct}%`;

      const fillEl = card.querySelector('.rpg-progress-fill');
      if (fillEl) fillEl.style.width = `${prog.pct}%`;

      const actionRow = card.lastElementChild;
      const btn = actionRow ? actionRow.querySelector('button') : null;
      if (btn && !q.claimed) {
        if (prog.completed) {
          btn.disabled = false;
          btn.style.opacity = '1';
          btn.style.cursor = 'pointer';
          btn.style.background = '#10b981';
          btn.style.borderColor = '#10b981';
          btn.style.color = '#020617';
          btn.style.fontWeight = '900';
          btn.textContent = t23('ตรวจสอบ & รับรางวัล (Claim Reward)', 'Claim Reward');
          btn.onclick = () => window.claimDailyQuestReward && window.claimDailyQuestReward(q.id);
        } else {
          btn.disabled = true;
          btn.style.opacity = '0.5';
          btn.style.cursor = 'not-allowed';
          btn.style.background = '';
          btn.style.borderColor = '';
          btn.style.color = '';
          btn.textContent = t23('ยังไม่ครบเงื่อนไข', 'In Progress');
          btn.onclick = null;
        }
      }
    });

    const scrollArea = modal.querySelector('div[style*="overflow-y:auto"]');
    if (scrollArea) scrollArea.classList.add('rpg-quest-scroll-body');

    start6AmCountdownLoop();
  };

  /* --- 3. แสดงฉายาประจานของเพื่อนทุกคนใน Leaderboard, Friend Manager & IG Catalog --- */
  function getValidFriendShame(friendObj) {
    if (!friendObj || !friendObj.shameTitle) return null;
    const st = friendObj.shameTitle;
    if (!st.titleTh && !st.titleEn) return null;
    if (st.expiresAt && Date.now() > Number(st.expiresAt)) return null;
    return st;
  }

  function makeFriendShameTag(shameObj) {
    const label = t23(shameObj.titleTh || shameObj.titleEn, shameObj.titleEn || shameObj.titleTh);
    const el = document.createElement('div');
    el.className = 'addon-shame-title-tag compact';
    el.setAttribute('data-friend-shame-tag', '1');
    el.innerHTML = `<span>☠</span><span>${label}</span><span>🔥</span>`;
    return el;
  }

  async function fetchCloudUsersMap23() {
    const dbUrl = typeof FIREBASE_DB_URL !== 'undefined'
      ? FIREBASE_DB_URL
      : 'https://lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app';
    try {
      const res = await fetch(`${dbUrl}/users.json`);
      return (await res.json()) || {};
    } catch (e) {
      return {};
    }
  }

  async function decorateFriendsAndLeaderboardShame() {
    if (_isMutating23) return;
    _isMutating23 = true;
    try {
      const cloudMap = await fetchCloudUsersMap23();
      const allCloudUsers = Object.values(cloudMap || {});

      const findUserRecord = (uid, uname) => {
        if (typeof currentUser !== 'undefined' && currentUser && String(uid) === String(currentUser.id)) {
          return currentUser;
        }
        return allCloudUsers.find((u) =>
          (uid && String(u.id || '').toLowerCase() === String(uid).toLowerCase()) ||
          (uname && String(u.name || '').trim() === String(uname).trim())
        ) || null;
      };

      // 1) หน้า Leaderboard (#cloudLeaderboardContainer)
      const lbContainer = document.getElementById('cloudLeaderboardContainer');
      if (lbContainer) {
        Array.from(lbContainer.children).forEach((card) => {
          card.querySelectorAll('[data-friend-shame-tag="1"]').forEach((n) => n.remove());
          const txt = card.textContent || '';
          const idMatch = txt.match(/ID:\s*([^\s•]+)/);
          const uid = idMatch ? idMatch[1] : null;
          const nameEl = card.querySelector('div[style*="font-size:13px;font-weight:700"]');
          const uname = nameEl ? nameEl.textContent.replace(/คุณ/g, '').trim() : '';
          const rec = findUserRecord(uid, uname);
          const shame = getValidFriendShame(rec);
          if (shame && nameEl && nameEl.parentElement) {
            nameEl.parentElement.insertBefore(makeFriendShameTag(shame), nameEl);
          }
        });
      }

      // 2) หน้าจัดการเพื่อน & ค้นหาผู้เล่น (#gameFriendTabBody)
      const friendBody = document.getElementById('gameFriendTabBody');
      if (friendBody) {
        Array.from(friendBody.children).forEach((row) => {
          row.querySelectorAll('[data-friend-shame-tag="1"]').forEach((n) => n.remove());
          const txt = row.textContent || '';
          const idMatch = txt.match(/ID:\s*([^\s•]+)/);
          const uid = idMatch ? idMatch[1] : null;
          const titleDiv = row.querySelector('div[style*="font-size:13px;font-weight:700"]');
          const uname = titleDiv ? titleDiv.textContent.trim() : '';
          const rec = findUserRecord(uid, uname);
          const shame = getValidFriendShame(rec);
          if (shame && titleDiv && titleDiv.parentElement) {
            titleDiv.parentElement.insertBefore(makeFriendShameTag(shame), titleDiv);
          }
        });
      }

      // 3) หน้าคลังรูป IG ของเพื่อน (#igCatalogModal)
      const igModal = document.getElementById('igCatalogModal');
      const igUser = window.activeIgUserData;
      if (igModal && igUser) {
        igModal.querySelectorAll('[data-friend-shame-tag="1"]').forEach((n) => n.remove());
        const freshIg = findUserRecord(igUser.id, igUser.name) || igUser;
        const shame = getValidFriendShame(freshIg);
        const bioBlock = igModal.querySelector('div[style*="font-size:13px;line-height:1.4"]');
        if (shame && bioBlock) {
          bioBlock.insertBefore(makeFriendShameTag(shame), bioBlock.firstChild);
        }
      }
    } finally {
      _isMutating23 = false;
    }
  }

  const _prevRenderFriends23 = window.renderFriendsModalContent;
  window.renderFriendsModalContent = async function() {
    const res = typeof _prevRenderFriends23 === 'function'
      ? await _prevRenderFriends23.apply(this, arguments)
      : undefined;
    await decorateFriendsAndLeaderboardShame();
    return res;
  };

  const _prevRenderFriendMgr23 = window.renderGameFriendManagerModal;
  window.renderGameFriendManagerModal = async function() {
    const res = typeof _prevRenderFriendMgr23 === 'function'
      ? await _prevRenderFriendMgr23.apply(this, arguments)
      : undefined;
    await decorateFriendsAndLeaderboardShame();
    return res;
  };

  const _prevRenderIg23 = window.renderIgCatalogBody;
  window.renderIgCatalogBody = function() {
    const res = typeof _prevRenderIg23 === 'function'
      ? _prevRenderIg23.apply(this, arguments)
      : undefined;
    decorateFriendsAndLeaderboardShame();
    return res;
  };

  const _prevRenderAll23 = window.renderAll;
  window.renderAll = function() {
    if (typeof currentUser !== 'undefined' && currentUser) {
      syncCycleAndMaybePopup(false);
    }
    const res = typeof _prevRenderAll23 === 'function'
      ? _prevRenderAll23.apply(this, arguments)
      : undefined;
    return res;
  };

  let _obs23Timer = null;
  const obs23 = new MutationObserver(() => {
    if (_isMutating23) return;
    clearTimeout(_obs23Timer);
    _obs23Timer = setTimeout(() => {
      if (typeof currentUser !== 'undefined' && currentUser) {
        syncCycleAndMaybePopup(false);
      }
    }, 120);
  });

  function bootSection23() {
    injectMobileSafeQuestStyles();
    if (typeof currentUser !== 'undefined' && currentUser) {
      syncCycleAndMaybePopup(true);
    }
    if (document.body) {
      obs23.observe(document.body, { childList: true, subtree: true });
    }
    setInterval(() => {
      if (typeof currentUser !== 'undefined' && currentUser) {
        syncCycleAndMaybePopup(false);
      }
    }, 15000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && typeof currentUser !== 'undefined' && currentUser) {
        syncCycleAndMaybePopup(true);
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootSection23);
  } else {
    bootSection23();
  }
})();
/* === 23.1 OPT-IN QUEST ACCEPTANCE & NO UNACCEPTED PENALTY FIX === */
(function initOptInQuestAcceptanceFix() {
  const ACCEPT_STYLE_ID = 'lifeflowOptInQuestStyle231';
  let _isRendering231 = false;
  let _isMutatingAction231 = false;

  function isEn231() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function t231(thStr, enStr) {
    return isEn231() ? enStr : thStr;
  }

  function getCurrentCycleKey231() {
    if (typeof window.getQuestCycleKey === 'function') {
      return window.getQuestCycleKey(new Date());
    }
    const now = new Date();
    const anchor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 6, 0, 0, 0);
    const target = now.getTime() < anchor.getTime()
      ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 6, 0, 0, 0)
      : anchor;
    return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
  }

  function injectAcceptQuestStyles231() {
    if (document.getElementById(ACCEPT_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = ACCEPT_STYLE_ID;
    style.textContent = `
      .q231-action-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-top: 8px;
      }
      .q231-state-pill {
        font-size: 11px;
        font-weight: 700;
        color: #cbd5e1;
      }
      .q231-btn {
        border-radius: 9px;
        padding: 7px 12px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        border: 1px solid transparent;
        transition: transform 0.12s ease, opacity 0.15s ease;
      }
      .q231-btn:active { transform: scale(0.97); }
      .q231-btn-accept {
        background: linear-gradient(135deg, #f59e0b, #d97706);
        color: #09090b;
        border-color: #fbbf24;
      }
      .q231-btn-claim {
        background: #10b981;
        color: #020617;
        border-color: #34d399;
      }
      .q231-btn-locked {
        background: rgba(255,255,255,0.06);
        color: #94a3b8;
        border-color: rgba(255,255,255,0.12);
        cursor: not-allowed;
        opacity: 0.72;
      }
      .q231-btn-claimed {
        background: rgba(16,185,129,0.16);
        color: #6ee7b7;
        border-color: rgba(16,185,129,0.4);
        cursor: not-allowed;
      }
    `;
    document.head.appendChild(style);
  }

  /* คืนแต้ม/HP และล้างฉายาประจานที่เคยถูกหักไปจากเควสที่ "ยังไม่ได้กดรับ" ในรอบก่อนหน้า */
  function refundUnacceptedPenaltiesIfAny() {
    if (typeof currentUser === 'undefined' || !currentUser) return false;
    let refunded = false;

    const dq = currentUser.dailyQuests;
    if (dq && Array.isArray(dq.quests)) {
      let refundPts = 0;
      let refundHp = 0;
      dq.quests.forEach((q) => {
        if (q && !q.accepted && q.cyclePenalized && !q.unacceptedRefunded) {
          q.unacceptedRefunded = true;
          q.cyclePenalized = false;
          refundPts += Math.abs(Number(q.penalty?.points) || 0);
          refundHp += Math.abs(Number(q.penalty?.hp) || 0);
          refunded = true;
        }
      });

      if (refunded) {
        currentUser.points = (Number(currentUser.points) || 0) + refundPts;
        if (refundHp > 0) {
          if (typeof window.changeHp === 'function') window.changeHp(refundHp);
          else currentUser.hp = Math.min(100, (Number(currentUser.hp ?? 100)) + refundHp);
        }
        if (currentUser.shameTitle) {
          currentUser.shameTitle = null;
        }
      }
    }

    return refunded;
  }

  /* กดรับเควสก่อนเริ่มทำ */
  window.acceptDailyQuest231 = function(questId) {
    if (_isMutatingAction231) return;
    if (typeof currentUser === 'undefined' || !currentUser?.dailyQuests?.quests) return;

    const quest = currentUser.dailyQuests.quests.find((q) => q.id === questId);
    if (!quest || quest.accepted || quest.claimed) return;

    _isMutatingAction231 = true;
    try {
      quest.accepted = true;
      quest.acceptedAt = new Date().toISOString();

      if (typeof window.saveCurrentUser === 'function') {
        window.saveCurrentUser();
      }
      renderQuestCardsWithAcceptance231();
      if (typeof window.showIosInAppBanner === 'function') {
        window.showIosInAppBanner(
          t231('รับเควสเรียบร้อยแล้ว!', 'Quest Accepted!'),
          t231('เริ่มทำภารกิจให้สำเร็จภายในรอบนี้ หากรับแล้วไม่ทำจะถูกลงโทษ', 'Complete the quest within this cycle or face the penalty.')
        );
      }
    } finally {
      _isMutatingAction231 = false;
    }
  };

  function evaluateQuestSafe231(quest, cycleKey) {
    if (!quest.accepted) {
      return { pct: 0, completed: false, unaccepted: true };
    }
    if (typeof window.evaluateCycleQuest === 'function') {
      const res = window.evaluateCycleQuest(quest, cycleKey);
      return {
        pct: Number(res?.pct) || 0,
        completed: !!res?.completed,
        unaccepted: false
      };
    }
    return { pct: 0, completed: false, unaccepted: false };
  }

  function renderQuestCardsWithAcceptance231() {
    if (_isRendering231) return;
    const modal = document.getElementById('rpgDailyQuestModal');
    if (!modal || modal.style.display === 'none') return;
    if (typeof currentUser === 'undefined' || !currentUser?.dailyQuests?.quests) return;

    _isRendering231 = true;
    try {
      injectAcceptQuestStyles231();
      const cycleKey = getCurrentCycleKey231();
      const quests = currentUser.dailyQuests.quests;
      const cards = Array.from(modal.querySelectorAll('.rpg-quest-card'));

      cards.forEach((card, idx) => {
        const q = quests[idx];
        if (!q) return;

        const prog = evaluateQuestSafe231(q, cycleKey);

        // อัปเดตตัวเลขเปอร์เซ็นต์และแถบความคืบหน้า (ถ้ายังไม่กดรับให้คงไว้ที่ 0%)
        const pctSpan = Array.from(card.querySelectorAll('span')).find((sp) => /^\d+%$/.test((sp.textContent || '').trim()));
        if (pctSpan) pctSpan.textContent = `${prog.pct}%`;

        const fillEl = card.querySelector('.rpg-progress-fill');
        if (fillEl) fillEl.style.width = `${prog.pct}%`;

        // สร้าง/อัปเดตแถบปุ่มด้านล่างของการ์ด
        let bar = card.querySelector('.q231-action-bar');
        if (!bar) {
          const oldLast = card.lastElementChild;
          if (oldLast && oldLast !== fillEl && !oldLast.className.includes('rpg-progress-track')) {
            const hasPenaltyTxt = (oldLast.textContent || '').includes('บทลงโทษ') || (oldLast.textContent || '').includes('Failure Penalty');
            if (!hasPenaltyTxt) oldLast.remove();
          }
          bar = document.createElement('div');
          bar.className = 'q231-action-bar';
          card.appendChild(bar);
        }

        let statusText = '';
        let buttonHtml = '';

        if (q.claimed) {
          statusText = t231('สถานะ: รับรางวัลแล้ว', 'Status: Claimed');
          buttonHtml = `<button type="button" disabled class="q231-btn q231-btn-claimed">✓ ${t231('รับรางวัลแล้ว', 'Claimed')}</button>`;
        } else if (!q.accepted) {
          statusText = t231('สถานะ: ยังไม่ได้กดรับ (ยังไม่นับโทษ)', 'Status: Not Accepted (No Penalty)');
          buttonHtml = `<button type="button" onclick="window.acceptDailyQuest231('${q.id}')" class="q231-btn q231-btn-accept">${t231('รับเควส (Accept)', 'Accept Quest')}</button>`;
        } else if (prog.completed) {
          statusText = t231('สถานะ: ผ่านเงื่อนไขแล้ว!', 'Status: Completed!');
          buttonHtml = `<button type="button" onclick="window.claimDailyQuestReward('${q.id}')" class="q231-btn q231-btn-claim">${t231('ตรวจสอบ & รับรางวัล', 'Claim Reward')}</button>`;
        } else {
          statusText = t231('สถานะ: รับเควสแล้ว · ยังไม่ครบเงื่อนไข', 'Status: Accepted · In Progress');
          buttonHtml = `<button type="button" disabled class="q231-btn q231-btn-locked">${t231('ยังไม่ครบเงื่อนไข', 'In Progress')}</button>`;
        }

        bar.innerHTML = `<span class="q231-state-pill">${statusText}</span>${buttonHtml}`;
      });
    } finally {
      _isRendering231 = false;
    }
  }

  /* ห่อหุ้ม claimDailyQuestReward: ต้องกดรับเควสก่อนจึงจะรับรางวัลได้ */
  const _prevClaim231 = window.claimDailyQuestReward;
  if (typeof _prevClaim231 === 'function' && !_prevClaim231._q231Wrapped) {
    const wrappedClaim231 = function(questId) {
      if (typeof currentUser !== 'undefined' && currentUser?.dailyQuests?.quests) {
        const q = currentUser.dailyQuests.quests.find((item) => item.id === questId);
        if (q && !q.claimed && !q.accepted) {
          alert(t231(
            'กรุณากดปุ่ม "รับเควส (Accept)" ก่อนทำภารกิจและรับรางวัลครับ',
            'Please tap "Accept Quest" first before completing and claiming.'
          ));
          renderQuestCardsWithAcceptance231();
          return;
        }
      }
      const res = _prevClaim231.apply(this, arguments);
      setTimeout(renderQuestCardsWithAcceptance231, 40);
      return res;
    };
    wrappedClaim231._q231Wrapped = true;
    window.claimDailyQuestReward = wrappedClaim231;
  }

  /* ห่อหุ้ม openRpgQuestBoardModal ให้เรนเดอร์ปุ่มรับเควส/รับรางวัลตามสถานะจริง */
  const _prevOpenBoard231 = window.openRpgQuestBoardModal;
  if (typeof _prevOpenBoard231 === 'function' && !_prevOpenBoard231._q231Wrapped) {
    const wrappedOpen231 = function() {
      const refunded = refundUnacceptedPenaltiesIfAny();
      if (refunded && typeof window.saveCurrentUser === 'function') {
        window.saveCurrentUser();
      }
      const res = _prevOpenBoard231.apply(this, arguments);
      setTimeout(renderQuestCardsWithAcceptance231, 25);
      return res;
    };
    wrappedOpen231._q231Wrapped = true;
    window.openRpgQuestBoardModal = wrappedOpen231;
  }

  /* ป้องกันการลงโทษเควสที่ "ยังไม่ได้กดรับ" เมื่อบันทึก/เรนเดอร์ */
  const _prevSave231 = window.saveCurrentUser;
  if (typeof _prevSave231 === 'function' && !_prevSave231._q231Wrapped) {
    const wrappedSave231 = function() {
      refundUnacceptedPenaltiesIfAny();
      return _prevSave231.apply(this, arguments);
    };
    wrappedSave231._q231Wrapped = true;
    window.saveCurrentUser = wrappedSave231;
  }

  let _obs231Timer = null;
  const obs231 = new MutationObserver(() => {
    if (_isRendering231 || _isMutatingAction231) return;
    clearTimeout(_obs231Timer);
    _obs231Timer = setTimeout(() => {
      if (typeof currentUser !== 'undefined' && currentUser) {
        if (refundUnacceptedPenaltiesIfAny() && typeof window.saveCurrentUser === 'function') {
          window.saveCurrentUser();
        }
        renderQuestCardsWithAcceptance231();
      }
    }, 90);
  });

  function bootSection231() {
    injectAcceptQuestStyles231();
    if (typeof currentUser !== 'undefined' && currentUser) {
      if (refundUnacceptedPenaltiesIfAny() && typeof window.saveCurrentUser === 'function') {
        window.saveCurrentUser();
      }
      renderQuestCardsWithAcceptance231();
    }
    if (document.body) {
      obs231.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootSection231);
  } else {
    bootSection231();
  }
})();
/* === 23.2 STOP ALERT LOOP & DEBOUNCE HP/QUEST SYNC === */
(function initStopAlertLoopAndDebounce232() {
  let _lastHpZeroAlertTs = 0;
  let _refundedCycles232 = new Set();
  let _syncTimer232 = null;

  /* 1. ดักจับ alert ซ้ำกรณี HP เหลือ 0% ให้เด้งได้ไม่ถี่กว่า 4 วินาที */
  const _origAlert232 = window.alert;
  if (typeof _origAlert232 === 'function' && !_origAlert232._a232Wrapped) {
    const wrappedAlert = function(msg) {
      const txt = String(msg || '');
      const isHpZeroMsg = txt.includes('HP เหลือ 0%') || txt.toLowerCase().includes('hp at 0%');
      if (isHpZeroMsg) {
        const now = Date.now();
        if (now - _lastHpZeroAlertTs < 4000) {
          return;
        }
        _lastHpZeroAlertTs = now;
      }
      return _origAlert232.apply(this, arguments);
    };
    wrappedAlert._a232Wrapped = true;
    window.alert = wrappedAlert;
  }

  /* 2. ป้องกันการคืน/หักซ้ำในรอบเดียวกัน และไม่ให้ MutationObserver ทำงานถี่เกินไป */
  function safeOnceRefundCheck() {
    if (typeof currentUser === 'undefined' || !currentUser) return false;
    const ck = (typeof window.getQuestCycleKey === 'function')
      ? window.getQuestCycleKey(new Date())
      : 'default_cycle';
    const key = `${currentUser.id || 'user'}_${ck}`;
    if (_refundedCycles232.has(key)) return false;
    _refundedCycles232.add(key);

    if (currentUser.dailyQuests && Array.isArray(currentUser.dailyQuests.quests)) {
      let refundPts = 0;
      let refundHp = 0;
      let changed = false;

      currentUser.dailyQuests.quests.forEach((q) => {
        if (q && !q.accepted && q.cyclePenalized && !q.unacceptedRefunded) {
          q.unacceptedRefunded = true;
          q.cyclePenalized = false;
          refundPts += Math.abs(Number(q.penalty?.points) || 0);
          refundHp += Math.abs(Number(q.penalty?.hp) || 0);
          changed = true;
        }
      });

      if (changed) {
        currentUser.points = (Number(currentUser.points) || 0) + refundPts;
        if (refundHp > 0) {
          currentUser.hp = Math.max(50, Math.min(100, (Number(currentUser.hp ?? 50)) + refundHp));
        }
        if (currentUser.shameTitle) {
          currentUser.shameTitle = null;
        }
        if (typeof window.saveCurrentUser === 'function') {
          window.saveCurrentUser();
        }
      }
      return changed;
    }
    return false;
  }

  /* 3. ชะลอการซิงก์หลัง DOM เปลี่ยน เพื่อไม่ให้เด้งซ้อนตอนเปิด Modal */
  const _prevRenderAll232 = window.renderAll;
  if (typeof _prevRenderAll232 === 'function' && !_prevRenderAll232._a232Wrapped) {
    const wrappedRenderAll = function() {
      safeOnceRefundCheck();
      return _prevRenderAll232.apply(this, arguments);
    };
    wrappedRenderAll._a232Wrapped = true;
    window.renderAll = wrappedRenderAll;
  }

  clearTimeout(_syncTimer232);
  _syncTimer232 = setTimeout(() => {
    safeOnceRefundCheck();
  }, 150);
})();
