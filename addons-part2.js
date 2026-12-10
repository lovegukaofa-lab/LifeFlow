/* ==========================================================================
   ADDONS PART 2 (ไฟล์ส่วนเสริมชุดที่ 2 - เริ่มตั้งแต่ส่วนที่ 44 เป็นต้นไป)
   โหลดต่อจาก app.js และ addons.js
   ========================================================================== */

/* === 44. WORK SCHEDULE, SPECIAL EVENTS, PRE-WORK REMINDER & BIO WORK MODAL === */
(function initWorkScheduleAndSpecialEvents() {
  const REMINDER_STORAGE_KEY = 'lifeflow_work_reminders_v1';
  const CHECK_INTERVAL_MS = 30000; // ตรวจสอบทุกๆ 30 วินาที
  let _workBgTimer = null;

  const DAY_DEFS = [
    { key: 'Mon', th: 'จ.', thFull: 'จันทร์', en: 'Mon', enFull: 'Monday', jsDay: 1 },
    { key: 'Tue', th: 'อ.', thFull: 'อังคาร', en: 'Tue', enFull: 'Tuesday', jsDay: 2 },
    { key: 'Wed', th: 'พ.', thFull: 'พุธ', en: 'Wed', enFull: 'Wednesday', jsDay: 3 },
    { key: 'Thu', th: 'พฤ.', thFull: 'พฤหัสบดี', en: 'Thu', enFull: 'Thursday', jsDay: 4 },
    { key: 'Fri', th: 'ศ.', thFull: 'ศุกร์', en: 'Fri', enFull: 'Friday', jsDay: 5 },
    { key: 'Sat', th: 'ส.', thFull: 'เสาร์', en: 'Sat', enFull: 'Saturday', jsDay: 6 },
    { key: 'Sun', th: 'อา.', thFull: 'อาทิตย์', en: 'Sun', enFull: 'Sunday', jsDay: 0 }
  ];

  function isEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getTodayIsoDate() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getTodayDayKey() {
    const jsDay = new Date().getDay();
    const found = DAY_DEFS.find((d) => d.jsDay === jsDay);
    return found ? found.key : 'Mon';
  }

  function parseTimeToMinutes(hhmm) {
    const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) return null;
    return h * 60 + min;
  }

  function formatDateDisplay(isoDate) {
    const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return isoDate || '';
    return `${m[3]}/${m[2]}/${m[1]}`;
  }

  function formatDaysLabel(daysArr) {
    if (!Array.isArray(daysArr) || daysArr.length === 0) return '-';
    const en = isEn();
    if (daysArr.length === 7) return en ? 'Every day' : 'ทุกวัน (จ.-อา.)';
    return DAY_DEFS
      .filter((d) => daysArr.includes(d.key))
      .map((d) => (en ? d.en : d.th))
      .join(', ');
  }

  function formatSpecificDatesLabel(datesArr) {
    if (!Array.isArray(datesArr) || datesArr.length === 0) return '';
    return datesArr.slice().sort().map(formatDateDisplay).join(', ');
  }

  /* --- Helper ส่งแจ้งเตือน + Banner + เสียงพูดตามระดับผู้ใช้ --- */
  function triggerWorkAlert(title, body, speakText, tone = 'info') {
    if (typeof window.pushSystemRoastNotification === 'function') {
      try {
        window.pushSystemRoastNotification(title, body);
      } catch (e) {}
    } else if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, { body });
      } catch (e) {}
    }

    if (typeof window.showIosInAppBanner === 'function') {
      try {
        window.showIosInAppBanner(`${title}: ${body}`, tone);
      } catch (e) {}
    }

    if (speakText && typeof window.speak === 'function') {
      try {
        window.speak(speakText);
      } catch (e) {}
    }
  }

  function getSentRemindersMap() {
    try {
      const raw = localStorage.getItem(REMINDER_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function markReminderSent(key) {
    const map = getSentRemindersMap();
    const today = getTodayIsoDate();
    // ล้างคีย์เก่าที่ไม่ใช่วันนี้เพื่อไม่ให้ localStorage บวม
    Object.keys(map).forEach((k) => {
      if (!k.startsWith(today + '|')) delete map[k];
    });
    map[key] = Date.now();
    try {
      localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(map));
    } catch (e) {}
  }

  function hasReminderSent(key) {
    const map = getSentRemindersMap();
    return Boolean(map[key]);
  }

  /* --- 1. ปรับปรุงหน้า "4. ทำงาน (Assignments)" (#sec-work) --- */
  function injectWorkSectionStyles() {
    if (document.getElementById('addon44-work-styles')) return;
    const style = document.createElement('style');
    style.id = 'addon44-work-styles';
    style.textContent = `
      /* ซ่อนช่อง Room / Sec ที่อาจถูกฉีดจากส่วนอื่นในหน้าทำงานอย่างเด็ดขาด */
      #sec-work .addon-room-sec-row,
      #sec-work [data-addon-room-sec],
      #sec-work #workRoomInput,
      #sec-work #workSecInput {
        display: none !important;
      }
      .addon44-card {
        background: var(--card, #1e293b);
        border: 1px solid var(--border, rgba(148,163,184,0.22));
        border-radius: 16px;
        padding: 14px;
        margin-bottom: 12px;
      }
      .addon44-label {
        display: block;
        font-size: 12px;
        font-weight: 700;
        color: var(--text, #f8fafc);
        margin-bottom: 6px;
      }
      .addon44-input {
        width: 100%;
        box-sizing: border-box;
        min-height: 42px;
        padding: 9px 12px;
        border-radius: 11px;
        border: 1px solid var(--border, rgba(148,163,184,0.3));
        background: var(--bg, #0f172a);
        color: var(--text, #f8fafc);
        font-size: 14px;
        -webkit-appearance: none;
        appearance: none;
      }
      .addon44-day-grid {
        display: grid;
        grid-template-columns: repeat(7, 1fr);
        gap: 6px;
      }
      .addon44-day-chip {
        padding: 8px 2px;
        border-radius: 10px;
        border: 1px solid var(--border, rgba(148,163,184,0.28));
        background: var(--bg, #0f172a);
        color: var(--muted, #94a3b8);
        font-size: 12px;
        font-weight: 700;
        text-align: center;
        cursor: pointer;
        user-select: none;
        transition: all 0.15s ease;
      }
      .addon44-day-chip.active {
        background: linear-gradient(135deg, #0ea5e9, #2563eb);
        color: #ffffff;
        border-color: #38bdf8;
        box-shadow: 0 2px 8px rgba(14,165,233,0.35);
      }
      .addon44-date-tag {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 10px;
        border-radius: 999px;
        background: rgba(14,165,233,0.16);
        border: 1px solid rgba(56,189,248,0.4);
        color: #38bdf8;
        font-size: 11px;
        font-weight: 700;
      }
      .addon44-event-box {
        margin-top: 12px;
        padding: 12px;
        border-radius: 13px;
        border: 1px dashed rgba(245,158,11,0.5);
        background: rgba(245,158,11,0.07);
      }
      .addon44-btn-primary {
        width: 100%;
        min-height: 44px;
        margin-top: 14px;
        border: none;
        border-radius: 12px;
        background: linear-gradient(135deg, #0284c7, #2563eb);
        color: #fff;
        font-size: 14px;
        font-weight: 800;
        cursor: pointer;
      }
      .addon44-btn-secondary {
        padding: 7px 11px;
        border-radius: 10px;
        border: 1px solid var(--border, rgba(148,163,184,0.3));
        background: var(--bg, #0f172a);
        color: var(--text, #f8fafc);
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }
      .addon44-time-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
      }
    `;
    document.head.appendChild(style);
  }

  let _selectedWorkDays = new Set(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  let _selectedSpecificDates = [];
  let _workDateMode = 'weekly'; // 'weekly' | 'specific'

  function renderCleanWorkForm() {
    const secWork = document.getElementById('sec-work');
    if (!secWork) return;

    injectWorkSectionStyles();
    const en = isEn();

    // ซ่อนองค์ประกอบเดิมทั้งหมดใน #sec-work ยกเว้นส่วนหัวข้อหลัก (ถ้ามี)
    Array.from(secWork.children).forEach((child) => {
      if (child.id === 'addon44WorkWrapper') return;
      if (child.matches('h1, h2, h3, .sec-header, .section-title')) {
        child.textContent = en ? '💼 4. Work & Special Events' : '💼 4. ทำงาน & อีเว้นท์พิเศษ';
        return;
      }
      child.style.display = 'none';
    });

    let wrapper = document.getElementById('addon44WorkWrapper');
    if (!wrapper) {
      wrapper = document.createElement('div');
      wrapper.id = 'addon44WorkWrapper';
      secWork.appendChild(wrapper);
    }

    const dayChipsHtml = DAY_DEFS.map((d) => {
      const active = _selectedWorkDays.has(d.key) ? 'active' : '';
      return `<button type="button" class="addon44-day-chip ${active}" data-day="${d.key}">${en ? d.en : d.th}</button>`;
    }).join('');

    const specificTagsHtml = _selectedSpecificDates.length
      ? _selectedSpecificDates
          .slice()
          .sort()
          .map(
            (dt) => `<span class="addon44-date-tag">${formatDateDisplay(dt)} <b style="cursor:pointer" data-del-date="${dt}">×</b></span>`
          )
          .join(' ')
      : `<span style="font-size:11px;color:var(--muted,#94a3b8);">${en ? 'No specific dates added yet' : 'ยังไม่ได้เลือกวันที่เฉพาะเจาะจง'}</span>`;

    wrapper.innerHTML = `
      <div class="addon44-card">
        <div style="font-size:15px;font-weight:800;margin-bottom:12px;color:var(--text,#f8fafc);">
          ${en ? '💼 Add Work Schedule & Special Event' : '💼 เพิ่มตารางทำงาน & อีเว้นท์พิเศษ'}
        </div>

        <!-- 1. ชื่องาน / ตำแหน่งงาน -->
        <div style="margin-bottom:12px;">
          <label class="addon44-label" for="addon44WorkTitle">
            ${en ? '1. Work Title / Position *' : '1. ชื่องาน / ตำแหน่งงาน *'}
          </label>
          <input id="addon44WorkTitle" class="addon44-input" type="text"
            placeholder="${en ? 'e.g. Barista Part-time, Office Shift' : 'เช่น พนักงานพาร์ทไทม์, เข้าเวรออฟฟิศ'}" />
        </div>

        <!-- 2. วันทำงานประจำสัปดาห์ หรือ วันที่เฉพาะเจาะจง -->
        <div style="margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;flex-wrap:wrap;">
            <label class="addon44-label" style="margin:0;">
              ${en ? '2. Work Days' : '2. วันทำงาน'}
            </label>
            <div style="display:flex;gap:6px;">
              <button type="button" id="addon44ModeWeekly" class="addon44-btn-secondary"
                style="${_workDateMode === 'weekly' ? 'border-color:#38bdf8;color:#38bdf8;' : ''}">
                ${en ? 'Weekly (Mon-Sun)' : 'ประจำสัปดาห์ (จ.-อา.)'}
              </button>
              <button type="button" id="addon44ModeSpecific" class="addon44-btn-secondary"
                style="${_workDateMode === 'specific' ? 'border-color:#38bdf8;color:#38bdf8;' : ''}">
                ${en ? 'Specific Dates' : 'วันที่เฉพาะเจาะจง'}
              </button>
            </div>
          </div>

          <div id="addon44WeeklyBox" style="display:${_workDateMode === 'weekly' ? 'block' : 'none'};">
            <div class="addon44-day-grid" id="addon44DayGrid">${dayChipsHtml}</div>
          </div>

          <div id="addon44SpecificBox" style="display:${_workDateMode === 'specific' ? 'block' : 'none'};">
            <div style="display:flex;gap:8px;margin-bottom:8px;">
              <input id="addon44SpecificDateInput" class="addon44-input" type="date" style="flex:1;" />
              <button type="button" id="addon44AddSpecificDateBtn" class="addon44-btn-secondary" style="white-space:nowrap;">
                ${en ? '+ Add Date' : '+ เพิ่มวัน'}
              </button>
            </div>
            <div id="addon44SpecificDateTags" style="display:flex;flex-wrap:wrap;gap:6px;">${specificTagsHtml}</div>
          </div>
        </div>

        <!-- 3. เวลาเข้าทำงาน และ เวลาเลิกงาน -->
        <div class="addon44-time-row" style="margin-bottom:10px;">
          <div>
            <label class="addon44-label" for="addon44WorkStart">
              ${en ? '3. Start Time *' : '3. เวลาเข้าทำงาน *'}
            </label>
            <input id="addon44WorkStart" class="addon44-input" type="time" value="09:00" />
          </div>
          <div>
            <label class="addon44-label" for="addon44WorkEnd">
              ${en ? 'End Time *' : 'เวลาเลิกงาน *'}
            </label>
            <input id="addon44WorkEnd" class="addon44-input" type="time" value="18:00" />
          </div>
        </div>

        <!-- 4. อีเว้นท์พิเศษ (Special Event - ไม่บังคับ) -->
        <div class="addon44-event-box">
          <div style="font-size:13px;font-weight:800;color:#f59e0b;margin-bottom:8px;">
            ${en ? '✨ 4. Special Event (Optional)' : '✨ 4. อีเว้นท์พิเศษ (ไม่บังคับกรอก)'}
          </div>

          <div style="margin-bottom:8px;">
            <label class="addon44-label" for="addon44EventName">
              ${en ? 'Event Name / Note' : 'ชื่ออีเว้นท์ / รายละเอียดอีเว้นท์'}
            </label>
            <input id="addon44EventName" class="addon44-input" type="text"
              placeholder="${en ? 'e.g. Company Townhall, Client Meeting' : 'เช่น ประชุมใหญ่บริษัท, ออกบูธพิเศษ'}" />
          </div>

          <div style="margin-bottom:8px;">
            <label class="addon44-label" for="addon44EventDate">
              ${en ? 'Event Date' : 'วันที่จัดอีเว้นท์'}
            </label>
            <input id="addon44EventDate" class="addon44-input" type="date" />
          </div>

          <div class="addon44-time-row">
            <div>
              <label class="addon44-label" for="addon44EventStart">
                ${en ? 'Event Start Time' : 'เวลาเริ่มอีเว้นท์'}
              </label>
              <input id="addon44EventStart" class="addon44-input" type="time" />
            </div>
            <div>
              <label class="addon44-label" for="addon44EventEnd">
                ${en ? 'Event End Time' : 'เวลาจบอีเว้นท์'}
              </label>
              <input id="addon44EventEnd" class="addon44-input" type="time" />
            </div>
          </div>
        </div>

        <button type="button" id="addon44SaveWorkBtn" class="addon44-btn-primary">
          ${en ? '💾 Save Work & Event' : '💾 บันทึกตารางทำงาน / อีเว้นท์'}
        </button>
      </div>

      <!-- รายการตารางงานและอีเว้นท์ที่บันทึกไว้ -->
      <div id="addon44SavedWorkList"></div>
    `;

    // ผูก Events ของฟอร์ม
    document.getElementById('addon44ModeWeekly')?.addEventListener('click', () => {
      _workDateMode = 'weekly';
      renderCleanWorkForm();
    });

    document.getElementById('addon44ModeSpecific')?.addEventListener('click', () => {
      _workDateMode = 'specific';
      renderCleanWorkForm();
    });

    document.getElementById('addon44DayGrid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.addon44-day-chip');
      if (!btn) return;
      const dayKey = btn.getAttribute('data-day');
      if (!dayKey) return;
      if (_selectedWorkDays.has(dayKey)) {
        _selectedWorkDays.delete(dayKey);
        btn.classList.remove('active');
      } else {
        _selectedWorkDays.add(dayKey);
        btn.classList.add('active');
      }
    });

    document.getElementById('addon44AddSpecificDateBtn')?.addEventListener('click', () => {
      const inp = document.getElementById('addon44SpecificDateInput');
      const val = String(inp?.value || '').trim();
      if (!val) return;
      if (!_selectedSpecificDates.includes(val)) {
        _selectedSpecificDates.push(val);
      }
      renderCleanWorkForm();
    });

    document.getElementById('addon44SpecificDateTags')?.addEventListener('click', (e) => {
      const del = e.target.getAttribute('data-del-date');
      if (!del) return;
      _selectedSpecificDates = _selectedSpecificDates.filter((d) => d !== del);
      renderCleanWorkForm();
    });

    document.getElementById('addon44SaveWorkBtn')?.addEventListener('click', handleSaveWorkAndEvent);

    renderSavedWorkListInSection();
  }

  function handleSaveWorkAndEvent() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    if (!Array.isArray(currentUser.items)) currentUser.items = [];

    const en = isEn();
    const title = String(document.getElementById('addon44WorkTitle')?.value || '').trim();
    const startTime = String(document.getElementById('addon44WorkStart')?.value || '').trim();
    const endTime = String(document.getElementById('addon44WorkEnd')?.value || '').trim();

    const eventName = String(document.getElementById('addon44EventName')?.value || '').trim();
    const eventDate = String(document.getElementById('addon44EventDate')?.value || '').trim();
    const eventStart = String(document.getElementById('addon44EventStart')?.value || '').trim();
    const eventEnd = String(document.getElementById('addon44EventEnd')?.value || '').trim();

    const hasEventInput = Boolean(eventName || eventDate || eventStart || eventEnd);

    // ตรวจสอบความถูกต้องของข้อมูล
    if (!title && !hasEventInput) {
      alert(en ? 'Please enter a Work Title.' : 'กรุณากรอกชื่องาน / ตำแหน่งงาน');
      return;
    }

    if (title) {
      if (_workDateMode === 'weekly' && _selectedWorkDays.size === 0) {
        alert(en ? 'Please select at least 1 work day.' : 'กรุณาเลือกวันทำงานอย่างน้อย 1 วัน');
        return;
      }
      if (_workDateMode === 'specific' && _selectedSpecificDates.length === 0) {
        alert(en ? 'Please add at least 1 specific date.' : 'กรุณาเพิ่มวันที่ทำงานอย่างน้อย 1 วัน');
        return;
      }
      if (!startTime || !endTime) {
        alert(en ? 'Please select both Start Time and End Time.' : 'กรุณาระบุเวลาเข้าทำงานและเวลาเลิกงาน');
        return;
      }

      const workItem = {
        id: 'work_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        type: 'work',
        title,
        workMode: _workDateMode,
        days: _workDateMode === 'weekly' ? Array.from(_selectedWorkDays) : [],
        specificDates: _workDateMode === 'specific' ? _selectedSpecificDates.slice().sort() : [],
        startTime,
        endTime,
        time: `${startTime} - ${endTime}`,
        done: false,
        createdAt: Date.now()
      };
      currentUser.items.push(workItem);
    }

    if (hasEventInput) {
      if (!eventName || !eventDate || !eventStart || !eventEnd) {
        alert(
          en
            ? 'Please fill all Special Event fields (Event Name, Date, Start Time, End Time).'
            : 'หากกรอกอีเว้นท์พิเศษ กรุณากรอกให้ครบทั้ง ชื่ออีเว้นท์, วันที่, เวลาเริ่ม และเวลาจบ'
        );
        return;
      }

      const eventItem = {
        id: 'wevent_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        type: 'work_event',
        title: eventName,
        parentWorkTitle: title || '',
        date: eventDate,
        startTime: eventStart,
        endTime: eventEnd,
        time: `${eventStart} - ${eventEnd}`,
        done: false,
        createdAt: Date.now()
      };
      currentUser.items.push(eventItem);
    }

    if (typeof saveCurrentUser === 'function') saveCurrentUser();
    if (typeof renderAll === 'function') renderAll();

    // รีเซ็ตเฉพาะช่องอีเว้นท์และชื่องาน
    const titleEl = document.getElementById('addon44WorkTitle');
    const evNameEl = document.getElementById('addon44EventName');
    const evDateEl = document.getElementById('addon44EventDate');
    const evStartEl = document.getElementById('addon44EventStart');
    const evEndEl = document.getElementById('addon44EventEnd');
    if (titleEl) titleEl.value = '';
    if (evNameEl) evNameEl.value = '';
    if (evDateEl) evDateEl.value = '';
    if (evStartEl) evStartEl.value = '';
    if (evEndEl) evEndEl.value = '';

    renderSavedWorkListInSection();
    runWorkAndEventBackgroundChecks();

    if (typeof window.showIosInAppBanner === 'function') {
      window.showIosInAppBanner(
        en ? 'Saved work schedule successfully!' : 'บันทึกตารางทำงานเรียบร้อยแล้ว!',
        'success'
      );
    }
  }

  function renderSavedWorkListInSection() {
    const container = document.getElementById('addon44SavedWorkList');
    if (!container || typeof currentUser === 'undefined' || !currentUser) return;
    const en = isEn();
    const items = Array.isArray(currentUser.items) ? currentUser.items : [];
    const works = items.filter((it) => it && it.type === 'work');
    const events = items.filter((it) => it && it.type === 'work_event');

    if (!works.length && !events.length) {
      container.innerHTML = `
        <div class="addon44-card" style="text-align:center;color:var(--muted,#94a3b8);font-size:13px;">
          ${en ? 'No work schedules or special events yet.' : 'ยังไม่มีรายการตารางทำงานหรืออีเว้นท์พิเศษ'}
        </div>
      `;
      return;
    }

    let html = `<div class="addon44-card">
      <div style="font-size:14px;font-weight:800;margin-bottom:10px;color:var(--text,#f8fafc);">
        ${en ? '📋 Active Work Schedules & Events' : '📋 ตารางทำงานและอีเว้นท์ที่บันทึกไว้'}
      </div>`;

    works.forEach((w) => {
      const dayText =
        w.workMode === 'specific'
          ? formatSpecificDatesLabel(w.specificDates)
          : formatDaysLabel(w.days);
      html += `
        <div style="padding:10px;border-radius:12px;border:1px solid var(--border,rgba(148,163,184,0.22));margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div style="min-width:0;">
            <div style="font-size:13px;font-weight:800;color:#38bdf8;">💼 ${esc(w.title)}</div>
            <div style="font-size:11px;color:var(--muted,#94a3b8);margin-top:2px;">
              🗓️ ${esc(dayText)} • ⏰ ${esc(w.startTime)} - ${esc(w.endTime)}
            </div>
          </div>
          <button type="button" class="addon44-btn-secondary" style="color:#f87171;border-color:rgba(248,113,113,0.4);"
            onclick="window.deleteWorkOrEventItem('${esc(w.id)}')">
            ${en ? 'Delete' : 'ลบ'}
          </button>
        </div>
      `;
    });

    events.forEach((ev) => {
      html += `
        <div style="padding:10px;border-radius:12px;border:1px solid rgba(245,158,11,0.45);background:rgba(245,158,11,0.08);margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div style="min-width:0;">
            <div style="font-size:13px;font-weight:800;color:#fbbf24;">✨ ${esc(ev.title)}</div>
            <div style="font-size:11px;color:var(--muted,#94a3b8);margin-top:2px;">
              📅 ${esc(formatDateDisplay(ev.date))} • ⏰ ${esc(ev.startTime)} - ${esc(ev.endTime)}
            </div>
          </div>
          <button type="button" class="addon44-btn-secondary" style="color:#f87171;border-color:rgba(248,113,113,0.4);"
            onclick="window.deleteWorkOrEventItem('${esc(ev.id)}')">
            ${en ? 'Delete' : 'ลบ'}
          </button>
        </div>
      `;
    });

    html += `</div>`;
    container.innerHTML = html;
  }

  window.deleteWorkOrEventItem = function(itemId) {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;
    currentUser.items = currentUser.items.filter((it) => String(it.id) !== String(itemId));
    if (typeof saveCurrentUser === 'function') saveCurrentUser();
    if (typeof renderAll === 'function') renderAll();
    renderSavedWorkListInSection();
    if (document.getElementById('addon44BioWorkModal')?.style.display === 'flex') {
      window.openBioWorkScheduleModal();
    }
  };

  /* --- 2. ระบบจัดการอีเว้นท์พิเศษอัตโนมัติ (Dashboard Banner + Alert + Auto-Cleanup) --- */
  function injectTodayEventsIntoDashboard() {
    const todayList = document.getElementById('todayList');
    if (!todayList || typeof currentUser === 'undefined' || !currentUser) return;

    const existing = document.getElementById('addon44DashboardEventBox');
    if (existing) existing.remove();

    const todayIso = getTodayIsoDate();
    const en = isEn();
    const items = Array.isArray(currentUser.items) ? currentUser.items : [];
    const todayEvents = items.filter((it) => it && it.type === 'work_event' && it.date === todayIso);

    if (!todayEvents.length) return;

    const banner = document.createElement('div');
    banner.id = 'addon44DashboardEventBox';
    banner.style.cssText =
      'margin-bottom:10px;padding:12px;border-radius:14px;border:1px solid rgba(245,158,11,0.65);' +
      'background:linear-gradient(135deg,rgba(245,158,11,0.22),rgba(234,88,12,0.16));';

    const rowsHtml = todayEvents
      .map(
        (ev) => `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:6px;padding-top:6px;border-top:1px dashed rgba(245,158,11,0.35);">
          <div>
            <div style="font-size:13px;font-weight:800;color:#fbbf24;">✨ ${esc(ev.title)}</div>
            <div style="font-size:11px;color:var(--text,#f8fafc);">⏰ ${esc(ev.startTime)} - ${esc(ev.endTime)}</div>
          </div>
          <span style="font-size:10px;font-weight:800;padding:3px 8px;border-radius:999px;background:#f59e0b;color:#0f172a;">
            ${en ? 'TODAY EVENT' : 'อีเว้นท์วันนี้'}
          </span>
        </div>
      `
      )
      .join('');

    banner.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:#fcd34d;">
        ${en ? '🚨 Special Event Today!' : '🚨 แจ้งเตือนอีเว้นท์พิเศษวันนี้!'}
      </div>
      ${rowsHtml}
    `;

    todayList.prepend(banner);
  }

  /* --- 3. ตรวจสอบเบื้องหลัง: Auto-Cleanup อีเว้นท์ที่จบแล้ว + Pre-Work & Pre-Event Reminder --- */
  function runWorkAndEventBackgroundChecks() {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;

    const now = new Date();
    const todayIso = getTodayIsoDate();
    const todayKey = getTodayDayKey();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const en = isEn();

    let itemsChanged = false;
    const remainingItems = [];

    for (const item of currentUser.items) {
      if (!item || typeof item !== 'object') continue;

      // (A) ตรวจสอบอีเว้นท์พิเศษ (type: 'work_event')
      if (item.type === 'work_event') {
        const endMin = parseTimeToMinutes(item.endTime);
        const startMin = parseTimeToMinutes(item.startTime);

        // ลบอัตโนมัติเมื่อเลยวันที่จัด หรือเลยเวลาเลิกอีเว้นท์ของวันนั้นไปแล้ว
        const isPastDate = item.date && item.date < todayIso;
        const isPastTimeToday = item.date === todayIso && endMin !== null && nowMinutes > endMin;

        if (isPastDate || isPastTimeToday) {
          itemsChanged = true;
          continue; // ไม่เก็บเข้า remainingItems = ลบออกทันที
        }

        // แจ้งเตือนล่วงหน้าก่อนถึงเวลาเริ่มอีเว้นท์ (30 นาที และ 15 นาที)
        if (item.date === todayIso && startMin !== null) {
          const diff = startMin - nowMinutes;
          [30, 15].forEach((lead) => {
            if (diff > 0 && diff <= lead) {
              const remKey = `${todayIso}|event|${item.id}|${lead}`;
              if (!hasReminderSent(remKey)) {
                markReminderSent(remKey);
                const title = en ? '✨ Upcoming Special Event' : '✨ ใกล้ถึงเวลาอีเว้นท์พิเศษ';
                const body = en
                  ? `"${item.title}" starts in ${diff} min (${item.startTime})`
                  : `"${item.title}" จะเริ่มในอีก ${diff} นาที (${item.startTime} น.)`;
                triggerWorkAlert(title, body, body, 'warning');
              }
            }
          });
        }

        remainingItems.push(item);
        continue;
      }

      // (B) ตรวจสอบตารางทำงาน (type: 'work') เพื่อเตือนเตรียมตัวไปทำงานล่วงหน้า 30 และ 15 นาที
      if (item.type === 'work') {
        const isWorkingToday =
          item.workMode === 'specific'
            ? Array.isArray(item.specificDates) && item.specificDates.includes(todayIso)
            : Array.isArray(item.days) && item.days.includes(todayKey);

        if (isWorkingToday) {
          const startMin = parseTimeToMinutes(item.startTime);
          if (startMin !== null) {
            const diff = startMin - nowMinutes;
            [30, 15].forEach((lead) => {
              if (diff > 0 && diff <= lead) {
                const remKey = `${todayIso}|work|${item.id}|${lead}`;
                if (!hasReminderSent(remKey)) {
                  markReminderSent(remKey);
                  const title = en ? '💼 Pre-Work Reminder' : '💼 เตรียมตัวไปทำงาน';
                  const body = en
                    ? `Shift "${item.title}" starts in ${diff} min (${item.startTime})`
                    : `อีก ${diff} นาที จะถึงเวลาเข้างาน "${item.title}" (${item.startTime} น.)`;
                  triggerWorkAlert(title, body, body, 'info');
                }
              }
            });
          }
        }

        remainingItems.push(item);
        continue;
      }

      remainingItems.push(item);
    }

    if (itemsChanged) {
      currentUser.items = remainingItems;
      if (typeof saveCurrentUser === 'function') saveCurrentUser();
      if (typeof renderAll === 'function') renderAll();
      renderSavedWorkListInSection();
      if (document.getElementById('addon44BioWorkModal')?.style.display === 'flex') {
        window.openBioWorkScheduleModal();
      }
    }

    injectTodayEventsIntoDashboard();
  }

  function startWorkBackgroundLoop() {
    if (_workBgTimer) clearInterval(_workBgTimer);
    runWorkAndEventBackgroundChecks();
    _workBgTimer = setInterval(runWorkAndEventBackgroundChecks, CHECK_INTERVAL_MS);
  }

  /* --- 4. ปุ่ม "ตารางทำงาน (Work Schedule)" ในหน้าไบโอ (openBioModal) + Modal จัดการ --- */
  function injectWorkScheduleButtonIntoBioModal() {
    const bioModal = document.getElementById('bioProfileModal');
    if (!bioModal) return;

    const en = isEn();
    let btn = document.getElementById('addon44BioWorkBtn');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'addon44BioWorkBtn';
      btn.type = 'button';
      btn.style.cssText =
        'width:100%;min-height:42px;margin-top:10px;border-radius:12px;border:1px solid rgba(56,189,248,0.45);' +
        'background:linear-gradient(135deg,rgba(14,165,233,0.18),rgba(37,99,235,0.22));' +
        'color:#38bdf8;font-size:13px;font-weight:800;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;';
      btn.addEventListener('click', () => window.openBioWorkScheduleModal());

      // แทรกในกล่องเนื้อหาหลักของ #bioProfileModal
      const cardContainer =
        bioModal.querySelector('.modal-content, .modal-box, .bio-card, > div') || bioModal;
      cardContainer.appendChild(btn);
    }

    btn.innerHTML = en ? '💼 Work Schedule & Events' : '💼 ตารางทำงาน (Work Schedule)';
  }

  window.openBioWorkScheduleModal = function() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    const en = isEn();

    let modal = document.getElementById('addon44BioWorkModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'addon44BioWorkModal';
      modal.style.cssText =
        'position:fixed;inset:0;z-index:10060;background:rgba(2,6,23,0.78);backdrop-filter:blur(4px);' +
        'display:flex;align-items:center;justify-content:center;padding:16px;';
      modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.style.display = 'none';
      });
      document.body.appendChild(modal);
    }

    const items = Array.isArray(currentUser.items) ? currentUser.items : [];
    const works = items.filter((it) => it && it.type === 'work');
    const events = items
      .filter((it) => it && it.type === 'work_event')
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));

    const worksHtml = works.length
      ? works
          .map((w) => {
            const dayText =
              w.workMode === 'specific'
                ? formatSpecificDatesLabel(w.specificDates)
                : formatDaysLabel(w.days);
            return `
              <div style="padding:10px;border-radius:12px;border:1px solid var(--border,rgba(148,163,184,0.25));background:var(--bg,#0f172a);margin-bottom:8px;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <div style="min-width:0;">
                    <div style="font-size:13px;font-weight:800;color:#38bdf8;">💼 ${esc(w.title)}</div>
                    <div style="font-size:11px;color:var(--muted,#94a3b8);margin-top:3px;">🗓️ ${esc(dayText)}</div>
                    <div style="font-size:11px;color:var(--text,#f8fafc);margin-top:2px;">⏰ ${esc(w.startTime)} - ${esc(w.endTime)}</div>
                  </div>
                  <div style="display:flex;gap:5px;flex-shrink:0;">
                    <button type="button" class="addon44-btn-secondary" onclick="window.editWorkItemInBioModal('${esc(w.id)}')">
                      ${en ? 'Edit' : 'แก้ไข'}
                    </button>
                    <button type="button" class="addon44-btn-secondary" style="color:#f87171;" onclick="window.deleteWorkOrEventItem('${esc(w.id)}')">
                      ${en ? 'Del' : 'ลบ'}
                    </button>
                  </div>
                </div>
              </div>
            `;
          })
          .join('')
      : `<div style="font-size:12px;color:var(--muted,#94a3b8);padding:8px 0;">${
          en ? 'No regular work schedule yet.' : 'ยังไม่มีตารางทำงานประจำ'
        }</div>`;

    const eventsHtml = events.length
      ? events
          .map(
            (ev) => `
              <div style="padding:10px;border-radius:12px;border:1px solid rgba(245,158,11,0.45);background:rgba(245,158,11,0.08);margin-bottom:8px;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <div style="min-width:0;">
                    <div style="font-size:13px;font-weight:800;color:#fbbf24;">✨ ${esc(ev.title)}</div>
                    <div style="font-size:11px;color:var(--muted,#94a3b8);margin-top:3px;">
                      📅 ${esc(formatDateDisplay(ev.date))} • ⏰ ${esc(ev.startTime)} - ${esc(ev.endTime)}
                    </div>
                  </div>
                  <div style="display:flex;gap:5px;flex-shrink:0;">
                    <button type="button" class="addon44-btn-secondary" onclick="window.editEventItemInBioModal('${esc(ev.id)}')">
                      ${en ? 'Edit' : 'แก้ไข'}
                    </button>
                    <button type="button" class="addon44-btn-secondary" style="color:#f87171;" onclick="window.deleteWorkOrEventItem('${esc(ev.id)}')">
                      ${en ? 'Del' : 'ลบ'}
                    </button>
                  </div>
                </div>
              </div>
            `
          )
          .join('')
      : `<div style="font-size:12px;color:var(--muted,#94a3b8);padding:8px 0;">${
          en ? 'No upcoming special events.' : 'ไม่มีอีเว้นท์พิเศษที่กำลังจะมาถึง'
        }</div>`;

    modal.innerHTML = `
      <div style="width:100%;max-width:440px;max-height:85vh;overflow-y:auto;border-radius:18px;padding:16px;
        background:var(--card,#1e293b);border:1px solid var(--border,rgba(148,163,184,0.3));color:var(--text,#f8fafc);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <div style="font-size:16px;font-weight:800;">
            ${en ? '💼 Work Schedule & Events' : '💼 สรุปตารางทำงาน & อีเว้นท์'}
          </div>
          <button type="button" id="addon44CloseBioWorkModal" class="addon44-btn-secondary">✕</button>
        </div>

        <div id="addon44BioEditArea"></div>

        <div style="font-size:12px;font-weight:800;color:#38bdf8;margin-bottom:6px;">
          ${en ? 'REGULAR WORK SCHEDULE' : 'ตารางเข้างาน - เลิกงานประจำ'}
        </div>
        ${worksHtml}

        <div style="font-size:12px;font-weight:800;color:#fbbf24;margin:12px 0 6px;">
          ${en ? 'UPCOMING SPECIAL EVENTS' : 'อีเว้นท์พิเศษที่กำลังจะมาถึง'}
        </div>
        ${eventsHtml}
      </div>
    `;

    modal.style.display = 'flex';
    document.getElementById('addon44CloseBioWorkModal')?.addEventListener('click', () => {
      modal.style.display = 'none';
    });
  };

  window.editWorkItemInBioModal = function(workId) {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    const item = (currentUser.items || []).find((it) => String(it.id) === String(workId));
    const area = document.getElementById('addon44BioEditArea');
    if (!item || !area) return;

    const en = isEn();
    const editDays = new Set(Array.isArray(item.days) ? item.days : []);

    area.innerHTML = `
      <div style="padding:12px;border-radius:12px;border:1px solid #38bdf8;background:rgba(14,165,233,0.08);margin-bottom:12px;">
        <div style="font-size:12px;font-weight:800;color:#38bdf8;margin-bottom:8px;">
          ${en ? '✏️ Edit Work Schedule' : '✏️ แก้ไขตารางทำงาน'}
        </div>
        <input id="addon44EditWorkTitle" class="addon44-input" type="text" value="${esc(item.title)}" style="margin-bottom:8px;" />
        ${
          item.workMode !== 'specific'
            ? `<div class="addon44-day-grid" id="addon44EditWorkDays" style="margin-bottom:8px;">
                ${DAY_DEFS.map(
                  (d) =>
                    `<button type="button" class="addon44-day-chip ${editDays.has(d.key) ? 'active' : ''}" data-day="${d.key}">${
                      en ? d.en : d.th
                    }</button>`
                ).join('')}
              </div>`
            : ''
        }
        <div class="addon44-time-row" style="margin-bottom:8px;">
          <input id="addon44EditWorkStart" class="addon44-input" type="time" value="${esc(item.startTime)}" />
          <input id="addon44EditWorkEnd" class="addon44-input" type="time" value="${esc(item.endTime)}" />
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button type="button" class="addon44-btn-secondary" id="addon44CancelEditWork">${en ? 'Cancel' : 'ยกเลิก'}</button>
          <button type="button" class="addon44-btn-secondary" style="background:#0284c7;color:#fff;border-color:#38bdf8;" id="addon44SaveEditWork">
            ${en ? 'Save Changes' : 'บันทึกการแก้ไข'}
          </button>
        </div>
      </div>
    `;

    document.getElementById('addon44EditWorkDays')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.addon44-day-chip');
      if (!btn) return;
      const k = btn.getAttribute('data-day');
      if (editDays.has(k)) {
        editDays.delete(k);
        btn.classList.remove('active');
      } else {
        editDays.add(k);
        btn.classList.add('active');
      }
    });

    document.getElementById('addon44CancelEditWork')?.addEventListener('click', () => {
      area.innerHTML = '';
    });

    document.getElementById('addon44SaveEditWork')?.addEventListener('click', () => {
      const newTitle = String(document.getElementById('addon44EditWorkTitle')?.value || '').trim();
      const newStart = String(document.getElementById('addon44EditWorkStart')?.value || '').trim();
      const newEnd = String(document.getElementById('addon44EditWorkEnd')?.value || '').trim();
      if (!newTitle || !newStart || !newEnd) return;

      item.title = newTitle;
      item.startTime = newStart;
      item.endTime = newEnd;
      item.time = `${newStart} - ${newEnd}`;
      if (item.workMode !== 'specific' && editDays.size > 0) {
        item.days = Array.from(editDays);
      }

      if (typeof saveCurrentUser === 'function') saveCurrentUser();
      if (typeof renderAll === 'function') renderAll();
      renderSavedWorkListInSection();
      window.openBioWorkScheduleModal();
    });
  };

  window.editEventItemInBioModal = function(eventId) {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    const item = (currentUser.items || []).find((it) => String(it.id) === String(eventId));
    const area = document.getElementById('addon44BioEditArea');
    if (!item || !area) return;

    const en = isEn();
    area.innerHTML = `
      <div style="padding:12px;border-radius:12px;border:1px solid #f59e0b;background:rgba(245,158,11,0.1);margin-bottom:12px;">
        <div style="font-size:12px;font-weight:800;color:#fbbf24;margin-bottom:8px;">
          ${en ? '✏️ Edit Special Event' : '✏️ แก้ไขอีเว้นท์พิเศษ'}
        </div>
        <input id="addon44EditEvTitle" class="addon44-input" type="text" value="${esc(item.title)}" style="margin-bottom:8px;" />
        <input id="addon44EditEvDate" class="addon44-input" type="date" value="${esc(item.date)}" style="margin-bottom:8px;" />
        <div class="addon44-time-row" style="margin-bottom:8px;">
          <input id="addon44EditEvStart" class="addon44-input" type="time" value="${esc(item.startTime)}" />
          <input id="addon44EditEvEnd" class="addon44-input" type="time" value="${esc(item.endTime)}" />
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button type="button" class="addon44-btn-secondary" id="addon44CancelEditEv">${en ? 'Cancel' : 'ยกเลิก'}</button>
          <button type="button" class="addon44-btn-secondary" style="background:#d97706;color:#fff;border-color:#fbbf24;" id="addon44SaveEditEv">
            ${en ? 'Save Changes' : 'บันทึกการแก้ไข'}
          </button>
        </div>
      </div>
    `;

    document.getElementById('addon44CancelEditEv')?.addEventListener('click', () => {
      area.innerHTML = '';
    });

    document.getElementById('addon44SaveEditEv')?.addEventListener('click', () => {
      const newTitle = String(document.getElementById('addon44EditEvTitle')?.value || '').trim();
      const newDate = String(document.getElementById('addon44EditEvDate')?.value || '').trim();
      const newStart = String(document.getElementById('addon44EditEvStart')?.value || '').trim();
      const newEnd = String(document.getElementById('addon44EditEvEnd')?.value || '').trim();
      if (!newTitle || !newDate || !newStart || !newEnd) return;

      item.title = newTitle;
      item.date = newDate;
      item.startTime = newStart;
      item.endTime = newEnd;
      item.time = `${newStart} - ${newEnd}`;

      if (typeof saveCurrentUser === 'function') saveCurrentUser();
      if (typeof renderAll === 'function') renderAll();
      renderSavedWorkListInSection();
      runWorkAndEventBackgroundChecks();
      window.openBioWorkScheduleModal();
    });
  };

  /* --- Non-destructive Hooks ครอบฟังก์ชันเดิม --- */
  function initAllHooksAndUi() {
    renderCleanWorkForm();
    startWorkBackgroundLoop();
  }

  const _prevBootApp44 = window.bootApp;
  window.bootApp = function(user) {
    const res = typeof _prevBootApp44 === 'function' ? _prevBootApp44.apply(this, arguments) : undefined;
    setTimeout(initAllHooksAndUi, 250);
    return res;
  };

  const _prevRenderAll44 = window.renderAll;
  window.renderAll = function() {
    const res = typeof _prevRenderAll44 === 'function' ? _prevRenderAll44.apply(this, arguments) : undefined;
    renderSavedWorkListInSection();
    injectTodayEventsIntoDashboard();
    return res;
  };

  const _prevOpenBioModal44 = window.openBioModal;
  window.openBioModal = function() {
    const res = typeof _prevOpenBioModal44 === 'function' ? _prevOpenBioModal44.apply(this, arguments) : undefined;
    setTimeout(injectWorkScheduleButtonIntoBioModal, 40);
    return res;
  };

  const _prevToggleAddonForceLang44 = window.toggleAddonForceLang;
  window.toggleAddonForceLang = function() {
    const res = typeof _prevToggleAddonForceLang44 === 'function'
      ? _prevToggleAddonForceLang44.apply(this, arguments)
      : undefined;
    setTimeout(() => {
      renderCleanWorkForm();
      injectTodayEventsIntoDashboard();
      injectWorkScheduleButtonIntoBioModal();
      if (document.getElementById('addon44BioWorkModal')?.style.display === 'flex') {
        window.openBioWorkScheduleModal();
      }
    }, 60);
    return res;
  };

  // เริ่มทำงานทันทีหากผู้ใช้ล็อกอินอยู่แล้วตอนโหลดสคริปต์
  if (typeof currentUser !== 'undefined' && currentUser && currentUser.id) {
    setTimeout(initAllHooksAndUi, 250);
  }
})();
/* === 45. WORK & SPECIAL EVENT LIVE PHOTO CHECK-IN & PROOF LOGS (IG GRID) === */
(function initWorkLivePhotoCheckIn() {
  const WORK_CHECKIN_POINTS = 15;
  const EVENT_CHECKIN_POINTS = 25;

  function isEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getTodayIsoDate() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatTimeNow24() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function formatDateTimeDisplay() {
    const d = new Date();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
  }

  function isWorkOrEventItem(item) {
    return item && (item.type === 'work' || item.type === 'work_event');
  }

  function hasCheckedInToday(item) {
    if (!item) return false;
    const today = getTodayIsoDate();
    if (item.type === 'work_event') {
      return Boolean(item.done || item.lastCheckedInDate === today);
    }
    return item.lastCheckedInDate === today;
  }

  /* --- Fallback เปิดกล้องสดกรณีเรียก captureLivePhotoWithStamp --- */
  async function captureWorkProofPhoto(labelTitle) {
    if (typeof window.captureLivePhotoWithStamp === 'function') {
      return await window.captureLivePhotoWithStamp(labelTitle);
    }

    // Fallback กรณียังไม่โหลดฟังก์ชันจาก Part 1 (ถ่ายสดจากกล้องเท่านั้น ไม่อนุญาตอัปโหลดไฟล์)
    return new Promise((resolve) => {
      const en = isEn();
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.setAttribute('capture', 'environment');
      input.style.display = 'none';
      document.body.appendChild(input);

      input.onchange = () => {
        const file = input.files?.[0];
        input.remove();
        if (!file) return resolve(null);

        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement('canvas');
            const maxW = 960;
            const scale = img.width > maxW ? maxW / img.width : 1;
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

            // ประทับเวลาและชื่อสถานที่ทำงานลงบนภาพ
            ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
            ctx.fillRect(0, canvas.height - 54, canvas.width, 54);
            ctx.fillStyle = '#38bdf8';
            ctx.font = 'bold 16px sans-serif';
            ctx.fillText(`💼 ${labelTitle}`, 14, canvas.height - 30);
            ctx.fillStyle = '#f8fafc';
            ctx.font = '13px sans-serif';
            ctx.fillText(`📍 Verified Work Check-in • ${formatDateTimeDisplay()}`, 14, canvas.height - 10);

            resolve(canvas.toDataURL('image/jpeg', 0.82));
          };
          img.onerror = () => resolve(null);
          img.src = reader.result;
        };
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      };

      input.click();
    });
  }

  /* --- ฟังก์ชันหลัก: บังคับถ่ายรูปสดยืนยันสถานที่ทำงานก่อนให้แต้ม + บันทึกลง proofLogs --- */
  window.verifyWorkCheckInWithPhoto = async function(itemId) {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return false;

    const item = currentUser.items.find((it) => String(it.id) === String(itemId));
    if (!item || !isWorkOrEventItem(item)) return false;

    const en = isEn();
    const today = getTodayIsoDate();

    if (hasCheckedInToday(item)) {
      if (typeof window.showIosInAppBanner === 'function') {
        window.showIosInAppBanner(
          en ? 'You already checked in for this shift today!' : 'คุณเช็กอินเข้างานรายการนี้ของวันนี้ไปแล้ว!',
          'info'
        );
      }
      return true;
    }

    const isEvent = item.type === 'work_event';
    const stampLabel = isEvent
      ? `${en ? 'Event' : 'อีเว้นท์'}: ${item.title}`
      : `${en ? 'Work' : 'เข้างาน'}: ${item.title}`;

    if (typeof window.showIosInAppBanner === 'function') {
      window.showIosInAppBanner(
        en
          ? '📸 Live camera required to verify workplace before earning points.'
          : '📸 กรุณาถ่ายรูปสดยืนยันสถานที่ทำงานก่อนรับแต้ม',
        'warning'
      );
    }

    // 1. เรียกใช้ฟังก์ชันถ่ายรูปสดพร้อมประทับเวลาจาก Part 1
    let photoDataUrl = null;
    try {
      photoDataUrl = await captureWorkProofPhoto(stampLabel);
    } catch (e) {
      photoDataUrl = null;
    }

    // หากยกเลิกหรือไม่ถ่ายรูป -> ไม่อนุญาตให้เช็กอินและไม่ได้รับแต้ม
    if (!photoDataUrl || typeof photoDataUrl !== 'string' || !photoDataUrl.startsWith('data:image')) {
      if (typeof window.showIosInAppBanner === 'function') {
        window.showIosInAppBanner(
          en
            ? '❌ Check-in cancelled: Live workplace photo is required.'
            : '❌ ยกเลิกการเช็กอิน: ต้องถ่ายรูปสดยืนยันสถานที่ทำงานเท่านั้น',
          'error'
        );
      }
      return false;
    }

    // 2. บันทึกรูปภาพลงใน currentUser.proofLogs เพื่อให้แสดงในคลังรูปหลักฐาน (IG Grid)
    if (!Array.isArray(currentUser.proofLogs)) currentUser.proofLogs = [];

    const earnedPoints = isEvent ? EVENT_CHECKIN_POINTS : WORK_CHECKIN_POINTS;
    const nowTime = formatTimeNow24();
    const proofEntry = {
      id: 'proof_work_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      itemId: item.id,
      type: item.type,
      category: isEvent ? 'work_event' : 'work',
      title: isEvent ? `✨ ${item.title}` : `💼 ${item.title}`,
      subject: item.title,
      date: today,
      time: nowTime,
      timestamp: Date.now(),
      dateTimeText: formatDateTimeDisplay(),
      image: photoDataUrl,
      photo: photoDataUrl,
      points: earnedPoints,
      verified: true
    };
    currentUser.proofLogs.unshift(proofEntry);

    // 3. อัปเดตสถานะงานและเพิ่มแต้มวินัยให้ผู้ใช้
    item.lastCheckedInDate = today;
    item.lastCheckedInTime = nowTime;
    item.verifiedPhotoId = proofEntry.id;
    if (isEvent) {
      item.done = true;
    }

    if (typeof currentUser.points === 'number') {
      currentUser.points += earnedPoints;
    } else if (typeof currentUser.score === 'number') {
      currentUser.score += earnedPoints;
    } else {
      currentUser.points = earnedPoints;
    }

    if (typeof saveCurrentUser === 'function') saveCurrentUser();
    if (typeof renderAll === 'function') renderAll();
    injectWorkCheckInButtons();

    const successMsg = en
      ? `✅ Workplace verified! +${earnedPoints} pts saved to Proof Gallery.`
      : `✅ ยืนยันสถานที่ทำงานสำเร็จ! รับ +${earnedPoints} แต้ม และบันทึกลงคลังรูปหลักฐานแล้ว`;

    if (typeof window.showIosInAppBanner === 'function') {
      window.showIosInAppBanner(successMsg, 'success');
    }
    if (typeof window.speak === 'function') {
      try {
        window.speak(
          en
            ? `Work check-in verified. You earned ${earnedPoints} points.`
            : `ยืนยันสถานที่ทำงานเรียบร้อย รับเพิ่ม ${earnedPoints} แต้ม`
        );
      } catch (e) {}
    }

    return true;
  };

  /* --- Hook ครอบ toggleDone เดิม เพื่อกันการติ๊กงาน/อีเว้นท์ข้ามขั้นตอนถ่ายรูปสด --- */
  const _prevToggleDone45 = window.toggleDone;
  window.toggleDone = function(idxOrId) {
    if (typeof currentUser !== 'undefined' && currentUser && Array.isArray(currentUser.items)) {
      let targetItem = null;
      if (typeof idxOrId === 'number') {
        targetItem = currentUser.items[idxOrId];
      } else {
        targetItem =
          currentUser.items.find((it) => String(it.id) === String(idxOrId)) ||
          currentUser.items[Number(idxOrId)];
      }

      if (targetItem && isWorkOrEventItem(targetItem)) {
        if (!hasCheckedInToday(targetItem)) {
          // บังคับเข้าสู่ขั้นตอนถ่ายรูปสดแทนการติ๊กถูกธรรมดา
          window.verifyWorkCheckInWithPhoto(targetItem.id);
        } else {
          const en = isEn();
          if (typeof window.showIosInAppBanner === 'function') {
            window.showIosInAppBanner(
              en ? '✅ Already verified with live photo today.' : '✅ ยืนยันรูปถ่ายเข้างานวันนี้เรียบร้อยแล้ว',
              'info'
            );
          }
        }
        return;
      }
    }

    if (typeof _prevToggleDone45 === 'function') {
      return _prevToggleDone45.apply(this, arguments);
    }
  };

  /* --- ฉีดปุ่ม "📸 ถ่ายรูปเข้างาน (+แต้ม)" ลงในการ์ดงาน/อีเว้นท์ใน Dashboard & หน้าทำงาน --- */
  function injectWorkCheckInButtons() {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;
    const en = isEn();
    const today = getTodayIsoDate();

    // 1) ปุ่มเช็กอินในแบนเนอร์อีเว้นท์วันนี้ (#addon44DashboardEventBox)
    const eventBanner = document.getElementById('addon44DashboardEventBox');
    if (eventBanner) {
      const todayEvents = currentUser.items.filter((it) => it && it.type === 'work_event' && it.date === today);
      const rows = Array.from(eventBanner.children).slice(1);
      rows.forEach((row, idx) => {
        const ev = todayEvents[idx];
        if (!ev || row.querySelector('.addon45-checkin-btn')) return;

        const checked = hasCheckedInToday(ev);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'addon45-checkin-btn';
        btn.style.cssText = checked
          ? 'padding:5px 10px;border-radius:999px;border:1px solid #10b981;background:rgba(16,185,129,0.2);color:#34d399;font-size:11px;font-weight:800;cursor:default;'
          : 'padding:5px 10px;border-radius:999px;border:none;background:linear-gradient(135deg,#f59e0b,#ea580c);color:#fff;font-size:11px;font-weight:800;cursor:pointer;box-shadow:0 2px 8px rgba(245,158,11,0.35);';
        btn.textContent = checked
          ? en ? '✅ Verified' : '✅ ยืนยันแล้ว'
          : en ? `📸 Photo Check-in (+${EVENT_CHECKIN_POINTS})` : `📸 ถ่ายรูปเช็กอิน (+${EVENT_CHECKIN_POINTS})`;
        if (!checked) {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            window.verifyWorkCheckInWithPhoto(ev.id);
          });
        }
        row.appendChild(btn);
      });
    }

    // 2) ปุ่มเช็กอินในรายการงานที่บันทึกไว้ (#addon44SavedWorkList)
    const savedList = document.getElementById('addon44SavedWorkList');
    if (savedList) {
      const actionContainers = savedList.querySelectorAll('button[onclick*="deleteWorkOrEventItem"]');
      actionContainers.forEach((delBtn) => {
        const parent = delBtn.parentElement;
        if (!parent || parent.querySelector('.addon45-checkin-btn')) return;

        const match = String(delBtn.getAttribute('onclick') || '').match(/deleteWorkOrEventItem\('([^']+)'\)/);
        const itemId = match ? match[1] : '';
        const item = currentUser.items.find((it) => String(it.id) === itemId);
        if (!item) return;

        const checked = hasCheckedInToday(item);
        const pts = item.type === 'work_event' ? EVENT_CHECKIN_POINTS : WORK_CHECKIN_POINTS;

        const checkBtn = document.createElement('button');
        checkBtn.type = 'button';
        checkBtn.className = 'addon44-btn-secondary addon45-checkin-btn';
        checkBtn.style.cssText = checked
          ? 'color:#34d399;border-color:rgba(16,185,129,0.45);background:rgba(16,185,129,0.12);margin-right:4px;'
          : 'color:#38bdf8;border-color:rgba(56,189,248,0.5);background:rgba(14,165,233,0.16);margin-right:4px;';
        checkBtn.textContent = checked
          ? en ? '✅ Checked In' : '✅ เข้างานแล้ว'
          : en ? `📸 Check-in (+${pts})` : `📸 ถ่ายรูปเข้างาน (+${pts})`;

        if (!checked) {
          checkBtn.addEventListener('click', () => window.verifyWorkCheckInWithPhoto(item.id));
        }
        parent.insertBefore(checkBtn, delBtn);
      });
    }

    // 3) เปลี่ยนปุ่มติ๊กงานใน #todayList ของรายการงาน/อีเว้นท์ให้เป็นปุ่มบังคับถ่ายรูปสด
    const todayList = document.getElementById('todayList');
    if (todayList) {
      const workAndEvents = currentUser.items.filter(isWorkOrEventItem);
      const cards = Array.from(todayList.children).filter((el) => el.id !== 'addon44DashboardEventBox');
      cards.forEach((card) => {
        const cardText = card.textContent || '';
        const matchedItem = workAndEvents.find(
          (it) => it.title && cardText.includes(it.title) && it.time && cardText.includes(it.time)
        );
        if (!matchedItem) return;

        const checked = hasCheckedInToday(matchedItem);
        const pts = matchedItem.type === 'work_event' ? EVENT_CHECKIN_POINTS : WORK_CHECKIN_POINTS;
        const toggleBtn = card.querySelector('button, input[type="checkbox"]');
        if (toggleBtn && !toggleBtn.dataset.addon45Bound) {
          toggleBtn.dataset.addon45Bound = '1';
          if (toggleBtn.tagName === 'BUTTON') {
            toggleBtn.textContent = checked
              ? en ? '✅ Verified' : '✅ ยืนยันแล้ว'
              : en ? `📸 Photo (+${pts})` : `📸 ถ่ายรูปเข้างาน (+${pts})`;
            toggleBtn.style.background = checked ? 'rgba(16,185,129,0.2)' : 'linear-gradient(135deg,#0284c7,#2563eb)';
            toggleBtn.style.color = checked ? '#34d399' : '#fff';
          }
          toggleBtn.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            window.verifyWorkCheckInWithPhoto(matchedItem.id);
          };
        }
      });
    }
  }

  /* --- Hook ครอบ renderAll & toggleAddonForceLang --- */
  const _prevRenderAll45 = window.renderAll;
  window.renderAll = function() {
    const res = typeof _prevRenderAll45 === 'function' ? _prevRenderAll45.apply(this, arguments) : undefined;
    setTimeout(injectWorkCheckInButtons, 30);
    return res;
  };

  const _prevBootApp45 = window.bootApp;
  window.bootApp = function(user) {
    const res = typeof _prevBootApp45 === 'function' ? _prevBootApp45.apply(this, arguments) : undefined;
    setTimeout(injectWorkCheckInButtons, 300);
    return res;
  };

  const _prevToggleAddonForceLang45 = window.toggleAddonForceLang;
  window.toggleAddonForceLang = function() {
    const res = typeof _prevToggleAddonForceLang45 === 'function'
      ? _prevToggleAddonForceLang45.apply(this, arguments)
      : undefined;
    setTimeout(injectWorkCheckInButtons, 80);
    return res;
  };

  if (typeof currentUser !== 'undefined' && currentUser && currentUser.id) {
    setTimeout(injectWorkCheckInButtons, 300);
  }
})();
/* === 46. FORCE OVERRIDE WORK FORM (DOM OBSERVER & EXACT CONTAINER MATCH) === */
(function forceOverrideWorkFormContainer() {
  function findWorkContainer() {
    // 1. ลองหาจาก ID มาตรฐานก่อน
    const byId = document.getElementById('sec-work') || document.getElementById('workSection');
    if (byId) return byId;

    // 2. ค้นหาจากหัวข้อ "เพิ่มงานที่ต้องทำ" ในหน้าปัจจุบัน
    const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, div'));
    const targetHeading = headings.find((el) => {
      if (el.children.length > 0) return false;
      const txt = (el.textContent || '').trim();
      return txt.includes('เพิ่มงานที่ต้องทำ') || txt.includes('Assignments/Tasks');
    });

    if (targetHeading) {
      // ไล่ขึ้นไปหากล่อง Card หรือ Section ที่ครอบฟอร์มนี้ทั้งหมด
      return targetHeading.closest('.card, section, [id*="sec"], [id*="work"]') || targetHeading.parentElement;
    }
    return null;
  }

  function applyForceWorkUi() {
    const container = findWorkContainer();
    if (!container) return;

    // ซ่อนทุก element ลูกของกล่องนี้ ยกเว้นฟอร์มใหม่ของเรา (#addon44WorkWrapper)
    Array.from(container.children).forEach((child) => {
      if (child.id === 'addon44WorkWrapper') {
        child.style.display = 'block';
        return;
      }
      child.style.setProperty('display', 'none', 'important');
    });

    // หากยังไม่มีฟอร์มใหม่ ให้บังคับสร้างทันที
    if (!document.getElementById('addon44WorkWrapper')) {
      // จำลอง id="sec-work" ให้กล่องนี้เพื่อให้ฟังก์ชันส่วนที่ 44 ทำงานร่วมกันได้ 100%
      if (!container.id) container.id = 'sec-work';
      if (typeof window.renderCleanWorkForm === 'function') {
        window.renderCleanWorkForm();
      }
    }
  }

  // รันทันทีและเฝ้าดูการเปลี่ยนแปลงของหน้าจอ (เช่น ตอนกดสลับเมนูจาก 1 -> 4. ทำงาน)
  const observer = new MutationObserver(() => {
    const container = findWorkContainer();
    if (container && !document.getElementById('addon44WorkWrapper')) {
      applyForceWorkUi();
    }
  });

  function startObserver() {
    applyForceWorkUi();
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver);
  } else {
    startObserver();
  }

  setInterval(applyForceWorkUi, 1000);
})();
/* === 47. FIX WORK FORM OVERRIDE & INJECT WORK SCHEDULE BUTTON (BIO + DASHBOARD) === */
(function fixWorkFormAndScheduleButtons() {
  const DAY_DEFS = [
    { key: 'Mon', th: 'จ.', en: 'Mon' },
    { key: 'Tue', th: 'อ.', en: 'Tue' },
    { key: 'Wed', th: 'พ.', en: 'Wed' },
    { key: 'Thu', th: 'พฤ.', en: 'Thu' },
    { key: 'Fri', th: 'ศ.', en: 'Fri' },
    { key: 'Sat', th: 'ส.', en: 'Sat' },
    { key: 'Sun', th: 'อา.', en: 'Sun' }
  ];

  let _selectedDays = new Set(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  let _specificDates = [];
  let _dateMode = 'weekly';

  function isEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDateDisplay(isoDate) {
    const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : (isoDate || '');
  }

  function formatDaysLabel(daysArr) {
    if (!Array.isArray(daysArr) || !daysArr.length) return '-';
    const en = isEn();
    if (daysArr.length === 7) return en ? 'Every day' : 'ทุกวัน (จ.-อา.)';
    return DAY_DEFS.filter((d) => daysArr.includes(d.key)).map((d) => (en ? d.en : d.th)).join(', ');
  }

  /* --- 1. ค้นหากล่องหน้า "4. ทำงาน" จากหัวข้อจริงใน DOM --- */
  function findActualWorkContainer() {
    const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, div'));
    const target = headings.find((el) => {
      if (el.children.length > 0) return false;
      const t = (el.textContent || '').trim();
      return t.includes('เพิ่มงานที่ต้องทำ') || t.includes('Assignments/Tasks');
    });
    if (!target) return null;
    return target.closest('.card, section, [id*="sec"], [id*="work"]') || target.parentElement;
  }

  function renderWorkForm47() {
    const container = findActualWorkContainer();
    if (!container) return;

    const en = isEn();

    // ซ่อนฟอร์มเก่าและช่อง Room/Sec ทั้งหมดในกล่องนี้
    Array.from(container.children).forEach((child) => {
      if (child.id === 'addon47WorkWrapper') {
        child.style.display = 'block';
        return;
      }
      child.style.setProperty('display', 'none', 'important');
    });

    let wrapper = document.getElementById('addon47WorkWrapper');
    if (!wrapper) {
      wrapper = document.createElement('div');
      wrapper.id = 'addon47WorkWrapper';
      container.appendChild(wrapper);
    }

    const dayChips = DAY_DEFS.map((d) => {
      const act = _selectedDays.has(d.key) ? 'active' : '';
      return `<button type="button" class="addon44-day-chip ${act}" data-day="${d.key}">${en ? d.en : d.th}</button>`;
    }).join('');

    const specTags = _specificDates.length
      ? _specificDates.slice().sort().map((dt) =>
          `<span class="addon44-date-tag">${formatDateDisplay(dt)} <b style="cursor:pointer" data-del-date="${dt}">×</b></span>`
        ).join(' ')
      : `<span style="font-size:11px;color:var(--muted,#94a3b8);">${en ? 'No specific dates added' : 'ยังไม่ได้เลือกวันที่เฉพาะเจาะจง'}</span>`;

    wrapper.innerHTML = `
      <div class="addon44-card">
        <div style="font-size:15px;font-weight:800;margin-bottom:12px;color:var(--text,#f8fafc);">
          ${en ? '💼 Add Work Schedule & Special Event' : '💼 เพิ่มตารางทำงาน & อีเว้นท์พิเศษ'}
        </div>

        <div style="margin-bottom:12px;">
          <label class="addon44-label">${en ? '1. Work Title / Position *' : '1. ชื่องาน / ตำแหน่งงาน *'}</label>
          <input id="addon47WorkTitle" class="addon44-input" type="text"
            placeholder="${en ? 'e.g. Part-time Barista, Office Shift' : 'เช่น พนักงานพาร์ทไทม์, เข้าเวรออฟฟิศ'}" />
        </div>

        <div style="margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px;flex-wrap:wrap;">
            <label class="addon44-label" style="margin:0;">${en ? '2. Work Days' : '2. วันทำงาน'}</label>
            <div style="display:flex;gap:6px;">
              <button type="button" id="addon47ModeWeekly" class="addon44-btn-secondary"
                style="${_dateMode === 'weekly' ? 'border-color:#38bdf8;color:#38bdf8;' : ''}">
                ${en ? 'Weekly (Mon-Sun)' : 'ประจำสัปดาห์ (จ.-อา.)'}
              </button>
              <button type="button" id="addon47ModeSpecific" class="addon44-btn-secondary"
                style="${_dateMode === 'specific' ? 'border-color:#38bdf8;color:#38bdf8;' : ''}">
                ${en ? 'Specific Dates' : 'วันที่เฉพาะเจาะจง'}
              </button>
            </div>
          </div>

          <div style="display:${_dateMode === 'weekly' ? 'block' : 'none'};">
            <div class="addon44-day-grid" id="addon47DayGrid">${dayChips}</div>
          </div>

          <div style="display:${_dateMode === 'specific' ? 'block' : 'none'};">
            <div style="display:flex;gap:8px;margin-bottom:8px;">
              <input id="addon47SpecDateInput" class="addon44-input" type="date" style="flex:1;" />
              <button type="button" id="addon47AddSpecBtn" class="addon44-btn-secondary" style="white-space:nowrap;">
                ${en ? '+ Add Date' : '+ เพิ่มวัน'}
              </button>
            </div>
            <div id="addon47SpecTags" style="display:flex;flex-wrap:wrap;gap:6px;">${specTags}</div>
          </div>
        </div>

        <div class="addon44-time-row" style="margin-bottom:10px;">
          <div>
            <label class="addon44-label">${en ? '3. Start Time *' : '3. เวลาเข้าทำงาน *'}</label>
            <input id="addon47WorkStart" class="addon44-input" type="time" value="09:00" />
          </div>
          <div>
            <label class="addon44-label">${en ? 'End Time *' : 'เวลาเลิกงาน *'}</label>
            <input id="addon47WorkEnd" class="addon44-input" type="time" value="18:00" />
          </div>
        </div>

        <div class="addon44-event-box">
          <div style="font-size:13px;font-weight:800;color:#f59e0b;margin-bottom:8px;">
            ${en ? '✨ 4. Special Event (Optional)' : '✨ 4. อีเว้นท์พิเศษ (ไม่บังคับกรอก)'}
          </div>
          <div style="margin-bottom:8px;">
            <label class="addon44-label">${en ? 'Event Name / Note' : 'ชื่ออีเว้นท์ / รายละเอียดอีเว้นท์'}</label>
            <input id="addon47EvName" class="addon44-input" type="text"
              placeholder="${en ? 'e.g. Company Meeting, Booth Event' : 'เช่น ประชุมใหญ่บริษัท, ออกบูธพิเศษ'}" />
          </div>
          <div style="margin-bottom:8px;">
            <label class="addon44-label">${en ? 'Event Date' : 'วันที่จัดอีเว้นท์'}</label>
            <input id="addon47EvDate" class="addon44-input" type="date" />
          </div>
          <div class="addon44-time-row">
            <div>
              <label class="addon44-label">${en ? 'Event Start' : 'เวลาเริ่มอีเว้นท์'}</label>
              <input id="addon47EvStart" class="addon44-input" type="time" />
            </div>
            <div>
              <label class="addon44-label">${en ? 'Event End' : 'เวลาจบอีเว้นท์'}</label>
              <input id="addon47EvEnd" class="addon44-input" type="time" />
            </div>
          </div>
        </div>

        <button type="button" id="addon47SaveBtn" class="addon44-btn-primary">
          ${en ? '💾 Save Work & Event' : '💾 บันทึกตารางทำงาน / อีเว้นท์'}
        </button>
      </div>
      <div id="addon47SavedList"></div>
    `;

    document.getElementById('addon47ModeWeekly')?.addEventListener('click', () => {
      _dateMode = 'weekly';
      renderWorkForm47();
    });
    document.getElementById('addon47ModeSpecific')?.addEventListener('click', () => {
      _dateMode = 'specific';
      renderWorkForm47();
    });
    document.getElementById('addon47DayGrid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.addon44-day-chip');
      if (!btn) return;
      const k = btn.getAttribute('data-day');
      if (_selectedDays.has(k)) {
        _selectedDays.delete(k);
        btn.classList.remove('active');
      } else {
        _selectedDays.add(k);
        btn.classList.add('active');
      }
    });
    document.getElementById('addon47AddSpecBtn')?.addEventListener('click', () => {
      const val = String(document.getElementById('addon47SpecDateInput')?.value || '').trim();
      if (val && !_specificDates.includes(val)) _specificDates.push(val);
      renderWorkForm47();
    });
    document.getElementById('addon47SpecTags')?.addEventListener('click', (e) => {
      const del = e.target.getAttribute('data-del-date');
      if (del) {
        _specificDates = _specificDates.filter((d) => d !== del);
        renderWorkForm47();
      }
    });
    document.getElementById('addon47SaveBtn')?.addEventListener('click', saveWork47);

    renderSavedList47();
  }

  function saveWork47() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    if (!Array.isArray(currentUser.items)) currentUser.items = [];
    const en = isEn();

    const title = String(document.getElementById('addon47WorkTitle')?.value || '').trim();
    const startTime = String(document.getElementById('addon47WorkStart')?.value || '').trim();
    const endTime = String(document.getElementById('addon47WorkEnd')?.value || '').trim();
    const evName = String(document.getElementById('addon47EvName')?.value || '').trim();
    const evDate = String(document.getElementById('addon47EvDate')?.value || '').trim();
    const evStart = String(document.getElementById('addon47EvStart')?.value || '').trim();
    const evEnd = String(document.getElementById('addon47EvEnd')?.value || '').trim();

    const hasEv = Boolean(evName || evDate || evStart || evEnd);
    if (!title && !hasEv) {
      alert(en ? 'Please enter Work Title.' : 'กรุณากรอกชื่องาน / ตำแหน่งงาน');
      return;
    }

    if (title) {
      if (_dateMode === 'weekly' && _selectedDays.size === 0) {
        alert(en ? 'Select at least 1 work day.' : 'กรุณาเลือกวันทำงานอย่างน้อย 1 วัน');
        return;
      }
      if (_dateMode === 'specific' && _specificDates.length === 0) {
        alert(en ? 'Add at least 1 date.' : 'กรุณาเพิ่มวันที่ทำงานอย่างน้อย 1 วัน');
        return;
      }
      currentUser.items.push({
        id: 'work_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        type: 'work',
        title,
        workMode: _dateMode,
        days: _dateMode === 'weekly' ? Array.from(_selectedDays) : [],
        specificDates: _dateMode === 'specific' ? _specificDates.slice().sort() : [],
        startTime,
        endTime,
        time: `${startTime} - ${endTime}`,
        done: false,
        createdAt: Date.now()
      });
    }

    if (hasEv) {
      if (!evName || !evDate || !evStart || !evEnd) {
        alert(en ? 'Please complete all Special Event fields.' : 'กรุณากรอกข้อมูลอีเว้นท์พิเศษให้ครบทุกช่อง');
        return;
      }
      currentUser.items.push({
        id: 'wevent_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        type: 'work_event',
        title: evName,
        date: evDate,
        startTime: evStart,
        endTime: evEnd,
        time: `${evStart} - ${evEnd}`,
        done: false,
        createdAt: Date.now()
      });
    }

    if (typeof saveCurrentUser === 'function') saveCurrentUser();
    if (typeof renderAll === 'function') renderAll();

    ['addon47WorkTitle', 'addon47EvName', 'addon47EvDate', 'addon47EvStart', 'addon47EvEnd'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });

    renderSavedList47();
    if (typeof window.showIosInAppBanner === 'function') {
      window.showIosInAppBanner(en ? 'Saved work schedule!' : 'บันทึกตารางทำงานเรียบร้อย!', 'success');
    }
  }

  function renderSavedList47() {
    const box = document.getElementById('addon47SavedList');
    if (!box || typeof currentUser === 'undefined' || !currentUser) return;
    const en = isEn();
    const items = Array.isArray(currentUser.items) ? currentUser.items : [];
    const works = items.filter((it) => it && it.type === 'work');
    const events = items.filter((it) => it && it.type === 'work_event');

    if (!works.length && !events.length) {
      box.innerHTML = `<div class="addon44-card" style="text-align:center;color:var(--muted,#94a3b8);font-size:13px;">
        ${en ? 'No work schedules yet.' : 'ยังไม่มีตารางทำงานหรืออีเว้นท์พิเศษ'}
      </div>`;
      return;
    }

    let html = `<div class="addon44-card"><div style="font-size:14px;font-weight:800;margin-bottom:10px;">
      ${en ? '📋 Saved Work & Events' : '📋 ตารางทำงานและอีเว้นท์ที่บันทึกไว้'}</div>`;

    works.forEach((w) => {
      const dTxt = w.workMode === 'specific'
        ? (w.specificDates || []).map(formatDateDisplay).join(', ')
        : formatDaysLabel(w.days);
      html += `<div style="padding:10px;border-radius:12px;border:1px solid var(--border,rgba(148,163,184,0.22));margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div>
          <div style="font-size:13px;font-weight:800;color:#38bdf8;">💼 ${esc(w.title)}</div>
          <div style="font-size:11px;color:var(--muted,#94a3b8);">🗓️ ${esc(dTxt)} • ⏰ ${esc(w.startTime)} - ${esc(w.endTime)}</div>
        </div>
        <button type="button" class="addon44-btn-secondary" style="color:#f87171;" onclick="window.deleteWork47('${esc(w.id)}')">${en ? 'Del' : 'ลบ'}</button>
      </div>`;
    });

    events.forEach((ev) => {
      html += `<div style="padding:10px;border-radius:12px;border:1px solid rgba(245,158,11,0.45);background:rgba(245,158,11,0.08);margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div>
          <div style="font-size:13px;font-weight:800;color:#fbbf24;">✨ ${esc(ev.title)}</div>
          <div style="font-size:11px;color:var(--muted,#94a3b8);">📅 ${esc(formatDateDisplay(ev.date))} • ⏰ ${esc(ev.startTime)} - ${esc(ev.endTime)}</div>
        </div>
        <button type="button" class="addon44-btn-secondary" style="color:#f87171;" onclick="window.deleteWork47('${esc(ev.id)}')">${en ? 'Del' : 'ลบ'}</button>
      </div>`;
    });

    html += `</div>`;
    box.innerHTML = html;
  }

  window.deleteWork47 = function(id) {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;
    currentUser.items = currentUser.items.filter((it) => String(it.id) !== String(id));
    if (typeof saveCurrentUser === 'function') saveCurrentUser();
    if (typeof renderAll === 'function') renderAll();
    renderSavedList47();
    if (typeof window.openBioWorkScheduleModal === 'function' && document.getElementById('addon44BioWorkModal')?.style.display === 'flex') {
      window.openBioWorkScheduleModal();
    }
  };

  /* --- 2. ฉีดปุ่ม "💼 ตารางทำงาน (Work Schedule)" ทั้งในหน้าไบโอ และหน้าหลัก --- */
  function injectWorkScheduleButtonsEverywhere() {
    const en = isEn();

    // จุด A: ในหน้าต่างไบโอ (หาจากปุ่ม "บันทึกข้อมูลไบโอ" ที่เห็นในหน้าจอ)
    const saveBioBtn = Array.from(document.querySelectorAll('button')).find((b) => {
      const t = (b.textContent || '').trim();
      return t.includes('บันทึกข้อมูลไบโอ') || t.includes('Save Bio');
    });

    if (saveBioBtn && saveBioBtn.parentElement && !document.getElementById('addon47BioWorkBtn')) {
      const bioBtn = document.createElement('button');
      bioBtn.id = 'addon47BioWorkBtn';
      bioBtn.type = 'button';
      bioBtn.style.cssText =
        'width:100%;min-height:44px;margin-top:10px;border-radius:12px;border:1px solid rgba(56,189,248,0.5);' +
        'background:linear-gradient(135deg,rgba(14,165,233,0.2),rgba(37,99,235,0.25));' +
        'color:#38bdf8;font-size:14px;font-weight:800;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;';
      bioBtn.textContent = en ? '💼 Work Schedule & Events' : '💼 ตารางทำงาน (Work Schedule)';
      bioBtn.addEventListener('click', () => {
        if (typeof window.openBioWorkScheduleModal === 'function') {
          window.openBioWorkScheduleModal();
        }
      });
      saveBioBtn.insertAdjacentElement('afterend', bioBtn);
    }

    // จุด B: บนหน้าหลัก (วางต่อท้ายปุ่ม "ตารางเรียน (Grid)" เพื่อกดเข้าดูได้ทันที)
    const gridBtn = Array.from(document.querySelectorAll('button')).find((b) => {
      const t = (b.textContent || '').trim();
      return t.includes('ตารางเรียน (Grid)') || t.includes('Timetable (Grid)');
    });

    if (gridBtn && gridBtn.parentElement && !document.getElementById('addon47DashWorkBtn')) {
      const dashBtn = document.createElement('button');
      dashBtn.id = 'addon47DashWorkBtn';
      dashBtn.type = 'button';
      dashBtn.className = gridBtn.className;
      dashBtn.style.cssText =
        'width:100%;margin-top:8px;padding:11px;border-radius:12px;border:1px solid rgba(56,189,248,0.45);' +
        'background:linear-gradient(135deg,rgba(14,165,233,0.18),rgba(37,99,235,0.22));' +
        'color:#38bdf8;font-size:13px;font-weight:800;cursor:pointer;';
      dashBtn.textContent = en ? '💼 Work Schedule' : '💼 ตารางทำงาน (Work Schedule)';
      dashBtn.addEventListener('click', () => {
        if (typeof window.openBioWorkScheduleModal === 'function') {
          window.openBioWorkScheduleModal();
        }
      });
      gridBtn.parentElement.insertAdjacentElement('afterend', dashBtn);
    }
  }

  const obs47 = new MutationObserver(() => {
    if (findActualWorkContainer() && !document.getElementById('addon47WorkWrapper')) {
      renderWorkForm47();
    }
    injectWorkScheduleButtonsEverywhere();
  });

  function init47() {
    renderWorkForm47();
    injectWorkScheduleButtonsEverywhere();
    if (document.body) {
      obs47.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init47);
  } else {
    init47();
  }
  setInterval(init47, 1000);
})();
/* === 48. REMOVE WORK BUTTON FROM BIO MODAL (KEEP ONLY ON DASHBOARD) === */
(function removeWorkBtnFromBioModal() {
  function cleanBioBtn() {
    ['addon44BioWorkBtn', 'addon47BioWorkBtn'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.remove();
    });
  }

  const obs = new MutationObserver(cleanBioBtn);
  if (document.body) {
    obs.observe(document.body, { childList: true, subtree: true });
  }
  setInterval(cleanBioBtn, 800);
})();
/* === 49. WEEKLY TIMETABLE GRID VIEW FOR WORK & SPECIAL EVENTS === */
(function initWorkTimetableGrid() {
  const DAYS = [
    { key: 'Mon', th: 'จ.', en: 'Mon', jsDay: 1 },
    { key: 'Tue', th: 'อ.', en: 'Tue', jsDay: 2 },
    { key: 'Wed', th: 'พ.', en: 'Wed', jsDay: 3 },
    { key: 'Thu', th: 'พฤ.', en: 'Thu', jsDay: 4 },
    { key: 'Fri', th: 'ศ.', en: 'Fri', jsDay: 5 },
    { key: 'Sat', th: 'ส.', en: 'Sat', jsDay: 6 },
    { key: 'Sun', th: 'อา.', en: 'Sun', jsDay: 0 }
  ];

  function isEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function parseHour(hhmm, fallback) {
    const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return fallback;
    const h = Number(m[1]);
    const min = Number(m[2]);
    return h + min / 60;
  }

  /* --- แปลงวันที่ YYYY-MM-DD เป็น Day Key (Mon..Sun) และเช็กว่าอยู่ในสัปดาห์นี้ไหม --- */
  function getCurrentWeekDatesMap() {
    const now = new Date();
    const jsDay = now.getDay(); // 0=Sun..6=Sat
    const diffToMon = jsDay === 0 ? -6 : 1 - jsDay;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon);

    const map = {};
    DAYS.forEach((d, idx) => {
      const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      map[d.key] = {
        iso,
        shortDate: `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`,
        isToday:
          dt.getFullYear() === now.getFullYear() &&
          dt.getMonth() === now.getMonth() &&
          dt.getDate() === now.getDate()
      };
    });
    return map;
  }

  /* --- ตรวจสอบว่างาน/อีเว้นท์นี้ลงในวัน dayKey ของสัปดาห์ปัจจุบันหรือไม่ --- */
  function getItemsForDay(dayKey, weekDatesMap) {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return [];
    const dateIso = weekDatesMap[dayKey]?.iso || '';
    const result = [];

    currentUser.items.forEach((item) => {
      if (!item) return;
      if (item.type === 'work') {
        const matchWeekly = item.workMode !== 'specific' && Array.isArray(item.days) && item.days.includes(dayKey);
        const matchSpecific = item.workMode === 'specific' && Array.isArray(item.specificDates) && item.specificDates.includes(dateIso);
        if (matchWeekly || matchSpecific) {
          result.push(item);
        }
      } else if (item.type === 'work_event' && item.date === dateIso) {
        result.push(item);
      }
    });

    return result;
  }

  /* --- คำนวณช่วงชั่วโมง (Start Hour -> End Hour) แบบไดนามิก --- */
  function computeHourRange(weekDatesMap) {
    let minH = 8;
    let maxH = 21;

    DAYS.forEach((d) => {
      getItemsForDay(d.key, weekDatesMap).forEach((it) => {
        const s = Math.floor(parseHour(it.startTime, 9));
        const e = Math.ceil(parseHour(it.endTime, 18));
        if (s < minH) minH = Math.max(0, s);
        if (e > maxH) maxH = Math.min(24, e);
      });
    });

    const hours = [];
    for (let h = minH; h < maxH; h++) hours.push(h);
    return hours;
  }

  /* --- Modal ตรวจสอบ/แก้ไข/ลบ/ถ่ายรูป เมื่อจิ้มที่ช่องในตาราง Grid --- */
  window.inspectWorkGridItem = function(itemId) {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return;
    const item = currentUser.items.find((it) => String(it.id) === String(itemId));
    if (!item) return;

    const en = isEn();
    const isEvent = item.type === 'work_event';
    const panel = document.getElementById('addon49GridInspector');
    if (!panel) return;

    panel.innerHTML = `
      <div style="padding:12px;border-radius:14px;border:1px solid ${isEvent ? '#f59e0b' : '#38bdf8'};
        background:${isEvent ? 'rgba(245,158,11,0.12)' : 'rgba(14,165,233,0.12)'};margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
          <div>
            <div style="font-size:14px;font-weight:800;color:${isEvent ? '#fbbf24' : '#38bdf8'};">
              ${isEvent ? '✨' : '💼'} ${esc(item.title)}
            </div>
            <div style="font-size:11px;color:var(--text,#f8fafc);margin-top:3px;">
              ⏰ ${esc(item.startTime)} - ${esc(item.endTime)}
              ${isEvent && item.date ? ` • 📅 ${esc(item.date)}` : ''}
            </div>
          </div>
          <button type="button" onclick="document.getElementById('addon49GridInspector').innerHTML=''"
            style="padding:4px 8px;border-radius:8px;border:1px solid rgba(148,163,184,0.3);background:transparent;color:#94a3b8;font-size:11px;cursor:pointer;">✕</button>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;">
          ${
            typeof window.verifyWorkCheckInWithPhoto === 'function'
              ? `<button type="button" onclick="window.verifyWorkCheckInWithPhoto('${esc(item.id)}')"
                  style="padding:6px 10px;border-radius:9px;border:none;background:linear-gradient(135deg,#0284c7,#2563eb);color:#fff;font-size:11px;font-weight:800;cursor:pointer;">
                  ${en ? '📸 Photo Check-in' : '📸 ถ่ายรูปเข้างาน'}
                </button>`
              : ''
          }
          <button type="button" onclick="window.${isEvent ? 'editEventItemInBioModal' : 'editWorkItemInBioModal'}('${esc(item.id)}')"
            style="padding:6px 10px;border-radius:9px;border:1px solid rgba(148,163,184,0.35);background:var(--bg,#0f172a);color:var(--text,#f8fafc);font-size:11px;font-weight:700;cursor:pointer;">
            ${en ? '✏️ Edit' : '✏️ แก้ไข'}
          </button>
          <button type="button" onclick="window.deleteWork47('${esc(item.id)}')"
            style="padding:6px 10px;border-radius:9px;border:1px solid rgba(248,113,113,0.4);background:rgba(248,113,113,0.12);color:#f87171;font-size:11px;font-weight:700;cursor:pointer;">
            ${en ? '🗑️ Delete' : '🗑️ ลบ'}
          </button>
        </div>
      </div>
    `;
  };

  /* --- Override openBioWorkScheduleModal ให้แสดงเป็นตาราง Grid สัปดาห์เต็มรูปแบบ --- */
  window.openBioWorkScheduleModal = function() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    const en = isEn();

    // ปรับชื่อปุ่มบนหน้าหลักให้สื่อว่าเป็นตาราง Grid
    const dashBtn = document.getElementById('addon47DashWorkBtn');
    if (dashBtn) {
      dashBtn.textContent = en ? '💼 Work Schedule (Grid)' : '💼 ตารางทำงาน (Grid)';
    }

    let modal = document.getElementById('addon44BioWorkModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'addon44BioWorkModal';
      modal.style.cssText =
        'position:fixed;inset:0;z-index:10060;background:rgba(2,6,23,0.82);backdrop-filter:blur(5px);' +
        'display:flex;align-items:center;justify-content:center;padding:10px;';
      modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.style.display = 'none';
      });
      document.body.appendChild(modal);
    }

    const weekDatesMap = getCurrentWeekDatesMap();
    const hours = computeHourRange(weekDatesMap);
    const items = Array.isArray(currentUser.items) ? currentUser.items : [];
    const upcomingEvents = items
      .filter((it) => it && it.type === 'work_event')
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));

    // สร้างหัวตาราง 7 วัน (จ. - อา.) พร้อมวันที่ของสัปดาห์นี้
    const headerCellsHtml = DAYS.map((d) => {
      const info = weekDatesMap[d.key];
      const todayStyle = info.isToday
        ? 'background:rgba(14,165,233,0.28);color:#38bdf8;border-bottom:2px solid #38bdf8;'
        : 'background:rgba(15,23,42,0.9);color:#cbd5e1;';
      return `
        <th style="min-width:68px;padding:6px 4px;text-align:center;border:1px solid rgba(148,163,184,0.2);font-size:11px;${todayStyle}">
          <div style="font-weight:800;">${en ? d.en : d.th}</div>
          <div style="font-size:9px;opacity:0.8;">${info.shortDate}</div>
        </th>
      `;
    }).join('');

    // ติดตามเซลล์ที่ถูก rowSpan คลุมไปแล้วในแต่ละวัน
    const skipMatrix = {};
    DAYS.forEach((d) => (skipMatrix[d.key] = new Set()));

    // สร้างแถวชั่วโมงในตาราง Grid
    const bodyRowsHtml = hours
      .map((hour) => {
        const timeLabel = `${String(hour).padStart(2, '0')}:00`;
        const dayCells = DAYS.map((d) => {
          if (skipMatrix[d.key].has(hour)) return '';

          const dayItems = getItemsForDay(d.key, weekDatesMap);
          // หางาน/อีเว้นท์ที่เริ่มในชั่วโมงนี้
          const startingItem = dayItems.find((it) => Math.floor(parseHour(it.startTime, 9)) === hour);

          if (startingItem) {
            const startH = Math.floor(parseHour(startingItem.startTime, hour));
            const endH = Math.max(startH + 1, Math.ceil(parseHour(startingItem.endTime, hour + 1)));
            const span = Math.min(endH - startH, hours[hours.length - 1] - hour + 1);

            for (let k = 1; k < span; k++) {
              skipMatrix[d.key].add(hour + k);
            }

            const isEvent = startingItem.type === 'work_event';
            const cardBg = isEvent
              ? 'linear-gradient(135deg,rgba(245,158,11,0.32),rgba(217,119,6,0.24))'
              : 'linear-gradient(135deg,rgba(14,165,233,0.30),rgba(37,99,235,0.24))';
            const cardBorder = isEvent ? '#f59e0b' : '#38bdf8';
            const titleColor = isEvent ? '#fcd34d' : '#7dd3fc';

            return `
              <td rowspan="${span}" onclick="window.inspectWorkGridItem('${esc(startingItem.id)}')"
                style="padding:4px;border:1px solid rgba(148,163,184,0.2);vertical-align:top;cursor:pointer;background:rgba(15,23,42,0.45);">
                <div style="height:100%;min-height:${span * 34}px;padding:5px;border-radius:8px;border-left:3px solid ${cardBorder};
                  background:${cardBg};display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box;">
                  <div style="font-size:10px;font-weight:800;color:${titleColor};line-height:1.2;word-break:break-word;">
                    ${isEvent ? '✨' : '💼'} ${esc(startingItem.title)}
                  </div>
                  <div style="font-size:9px;color:#e2e8f0;margin-top:4px;opacity:0.9;">
                    ${esc(startingItem.startTime)}-${esc(startingItem.endTime)}
                  </div>
                </div>
              </td>
            `;
          }

          return `<td style="height:36px;border:1px solid rgba(148,163,184,0.14);background:rgba(15,23,42,0.25);"></td>`;
        }).join('');

        return `
          <tr>
            <td style="position:sticky;left:0;z-index:2;background:#0f172a;padding:4px 6px;text-align:center;
              border:1px solid rgba(148,163,184,0.22);font-size:10px;font-weight:700;color:#94a3b8;white-space:nowrap;">
              ${timeLabel}
            </td>
            ${dayCells}
          </tr>
        `;
      })
      .join('');

    const upcomingEventsChips = upcomingEvents.length
      ? upcomingEvents
          .map(
            (ev) => `
            <span onclick="window.inspectWorkGridItem('${esc(ev.id)}')"
              style="display:inline-flex;align-items:center;gap:5px;padding:5px 9px;border-radius:999px;cursor:pointer;
              background:rgba(245,158,11,0.16);border:1px solid rgba(245,158,11,0.45);color:#fbbf24;font-size:11px;font-weight:700;">
              ✨ ${esc(ev.title)} (${esc(ev.date)} ${esc(ev.startTime)})
            </span>
          `
          )
          .join(' ')
      : '';

    modal.innerHTML = `
      <div style="width:100%;max-width:680px;max-height:90vh;display:flex;flex-direction:column;border-radius:18px;padding:14px;
        background:var(--card,#1e293b);border:1px solid var(--border,rgba(148,163,184,0.3));color:var(--text,#f8fafc);">
        
        <!-- Header -->
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;">
          <div>
            <div style="font-size:15px;font-weight:800;color:#38bdf8;">
              ${en ? '💼 Weekly Work Timetable (Grid)' : '💼 ตารางทำงานรายสัปดาห์ (Grid)'}
            </div>
            <div style="font-size:10px;color:var(--muted,#94a3b8);">
              ${en ? 'Tap any shift block to Check-in, Edit, or Delete' : 'แตะที่ช่องงานในตารางเพื่อ ถ่ายรูปเช็กอิน / แก้ไข / ลบ'}
            </div>
          </div>
          <button type="button" id="addon49CloseGridBtn"
            style="padding:6px 11px;border-radius:10px;border:1px solid rgba(148,163,184,0.3);background:#0f172a;color:#f8fafc;font-size:12px;font-weight:800;cursor:pointer;">
            ✕
          </button>
        </div>

        <!-- พื้นที่แสดงกล่องแก้ไข (จากส่วนที่ 44) & กล่องรายละเอียดเมื่อกดจิ้มช่อง -->
        <div id="addon44BioEditArea"></div>
        <div id="addon49GridInspector"></div>

        <!-- แถบอีเว้นท์พิเศษ (ถ้ามี) -->
        ${
          upcomingEventsChips
            ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">${upcomingEventsChips}</div>`
            : ''
        }

        <!-- ตาราง Grid เลื่อนซ้าย-ขวา / บน-ล่างได้ลื่นบนมือถือ -->
        <div style="overflow:auto;border-radius:12px;border:1px solid rgba(148,163,184,0.25);-webkit-overflow-scrolling:touch;">
          <table style="width:100%;border-collapse:collapse;table-layout:fixed;min-width:540px;">
            <thead>
              <tr>
                <th style="position:sticky;left:0;z-index:3;width:48px;background:#0f172a;padding:6px 4px;
                  border:1px solid rgba(148,163,184,0.22);font-size:10px;color:#94a3b8;">
                  ${en ? 'Time' : 'เวลา'}
                </th>
                ${headerCellsHtml}
              </tr>
            </thead>
            <tbody>
              ${bodyRowsHtml}
            </tbody>
          </table>
        </div>
      </div>
    `;

    modal.style.display = 'flex';
    document.getElementById('addon49CloseGridBtn')?.addEventListener('click', () => {
      modal.style.display = 'none';
    });
  };

  // อัปเดตชื่อปุ่มบนหน้าหลักให้เป็น "ตารางทำงาน (Grid)" ทันที
  setInterval(() => {
    const dashBtn = document.getElementById('addon47DashWorkBtn');
    if (dashBtn) {
      const en = isEn();
      const targetText = en ? '💼 Work Schedule (Grid)' : '💼 ตารางทำงาน (Grid)';
      if (dashBtn.textContent !== targetText) dashBtn.textContent = targetText;
    }
  }, 1000);
})();
/* === 50. HORIZONTAL TIMETABLE GRID (DAYS ON LEFT, TIME ON TOP, CAP AT 19:00 + AUTO EXPAND) === */
(function initHorizontalWorkGridLikeTimetable() {
  const DAYS = [
    { key: 'Mon', th: 'จ.', en: 'Mon' },
    { key: 'Tue', th: 'อ.', en: 'Tue' },
    { key: 'Wed', th: 'พ.', en: 'Wed' },
    { key: 'Thu', th: 'พฤ.', en: 'Thu' },
    { key: 'Fri', th: 'ศ.', en: 'Fri' },
    { key: 'Sat', th: 'ส.', en: 'Sat' },
    { key: 'Sun', th: 'อา.', en: 'Sun' }
  ];

  function isEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function parseHourFloat(hhmm, fallback) {
    const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return fallback;
    return Number(m[1]) + Number(m[2]) / 60;
  }

  function getCurrentWeekDatesMap() {
    const now = new Date();
    const jsDay = now.getDay();
    const diffToMon = jsDay === 0 ? -6 : 1 - jsDay;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon);

    const map = {};
    DAYS.forEach((d, idx) => {
      const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      map[d.key] = {
        iso,
        shortDate: `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`,
        isToday:
          dt.getFullYear() === now.getFullYear() &&
          dt.getMonth() === now.getMonth() &&
          dt.getDate() === now.getDate()
      };
    });
    return map;
  }

  function getItemsForDay(dayKey, weekDatesMap) {
    if (typeof currentUser === 'undefined' || !currentUser || !Array.isArray(currentUser.items)) return [];
    const dateIso = weekDatesMap[dayKey]?.iso || '';
    const result = [];

    currentUser.items.forEach((item) => {
      if (!item) return;
      if (item.type === 'work') {
        const matchWeekly = item.workMode !== 'specific' && Array.isArray(item.days) && item.days.includes(dayKey);
        const matchSpecific = item.workMode === 'specific' && Array.isArray(item.specificDates) && item.specificDates.includes(dateIso);
        if (matchWeekly || matchSpecific) result.push(item);
      } else if (item.type === 'work_event' && item.date === dateIso) {
        result.push(item);
      }
    });

    return result;
  }

  /* --- คำนวณแกนเวลาแนวนอน: เริ่ม 08:00 ตันที่ 19:00 และขยายเพิ่มอัตโนมัติเมื่อเวลาเกิน --- */
  function computeHorizontalHours(weekDatesMap) {
    let minH = 8;
    let maxSlotStart = 19; // ตันที่ช่อง 19:00 เป็นค่าเริ่มต้นเหมือนตารางเรียน

    DAYS.forEach((d) => {
      getItemsForDay(d.key, weekDatesMap).forEach((it) => {
        const s = Math.floor(parseHourFloat(it.startTime, 8));
        const eFloat = parseHourFloat(it.endTime, 18);
        const eCeil = Math.ceil(eFloat);

        if (s < minH) minH = Math.max(0, s);
        // ถ้าเลิก 22:00 (eCeil = 22) ช่องสุดท้ายที่ต้องแสดงคือช่อง 21:00 (21:00-22:00)
        // แต่ถ้าเลิก 19:00 (eCeil = 19) จะหยุดที่ช่อง 18:00 หรือ 19:00 ตามมาตรฐานตารางเรียน
        if (eCeil > 19) {
          maxSlotStart = Math.min(23, Math.max(maxSlotStart, eCeil - 1));
        }
      });
    });

    const hours = [];
    for (let h = minH; h <= maxSlotStart; h++) {
      hours.push(h);
    }
    return hours;
  }

  /* --- Override openBioWorkScheduleModal ให้แกนวันอยู่ซ้าย แกนเวลาอยู่บนเหมือนตารางเรียน --- */
  window.openBioWorkScheduleModal = function() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    const en = isEn();

    let modal = document.getElementById('addon44BioWorkModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'addon44BioWorkModal';
      modal.style.cssText =
        'position:fixed;inset:0;z-index:10060;background:rgba(2,6,23,0.82);backdrop-filter:blur(5px);' +
        'display:flex;align-items:center;justify-content:center;padding:10px;';
      modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.style.display = 'none';
      });
      document.body.appendChild(modal);
    }

    const weekDatesMap = getCurrentWeekDatesMap();
    const hours = computeHorizontalHours(weekDatesMap);
    const items = Array.isArray(currentUser.items) ? currentUser.items : [];
    const upcomingEvents = items
      .filter((it) => it && it.type === 'work_event')
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));

    // หัวตารางด้านบน = เวลา (08:00 ... 19:00 และขยายเพิ่มอัตโนมัติถ้าเกิน)
    const timeHeadersHtml = hours
      .map(
        (h) => `
        <th style="min-width:62px;padding:7px 4px;text-align:center;border:1px solid rgba(148,163,184,0.22);
          background:#0f172a;color:#94a3b8;font-size:11px;font-weight:800;white-space:nowrap;">
          ${String(h).padStart(2, '0')}:00
        </th>
      `
      )
      .join('');

    // แถวแนวนอน = วัน (จ. - อา.)
    const dayRowsHtml = DAYS.map((d) => {
      const info = weekDatesMap[d.key];
      const dayItems = getItemsForDay(d.key, weekDatesMap);
      const dayBadgeStyle = info.isToday
        ? 'background:rgba(14,165,233,0.28);color:#38bdf8;border-right:2px solid #38bdf8;'
        : 'background:#0f172a;color:#e2e8f0;';

      let cellsHtml = '';
      let idx = 0;

      while (idx < hours.length) {
        const currentHour = hours[idx];
        const startingItem = dayItems.find((it) => Math.floor(parseHourFloat(it.startTime, 8)) === currentHour);

        if (startingItem) {
          const startH = Math.floor(parseHourFloat(startingItem.startTime, currentHour));
          const endH = Math.max(startH + 1, Math.ceil(parseHourFloat(startingItem.endTime, currentHour + 1)));
          const maxVisibleEnd = hours[hours.length - 1] + 1;
          const clampedEnd = Math.min(endH, maxVisibleEnd);
          const span = Math.max(1, clampedEnd - startH);

          const isEvent = startingItem.type === 'work_event';
          const bg = isEvent
            ? 'linear-gradient(135deg,rgba(245,158,11,0.34),rgba(217,119,6,0.24))'
            : 'linear-gradient(135deg,rgba(14,165,233,0.32),rgba(37,99,235,0.24))';
          const borderCol = isEvent ? '#f59e0b' : '#38bdf8';
          const titleCol = isEvent ? '#fcd34d' : '#7dd3fc';

          cellsHtml += `
            <td colspan="${span}" onclick="window.inspectWorkGridItem('${esc(startingItem.id)}')"
              style="padding:4px;border:1px solid rgba(148,163,184,0.2);background:rgba(15,23,42,0.45);cursor:pointer;vertical-align:middle;">
              <div style="padding:6px 8px;border-radius:8px;border-left:3px solid ${borderCol};background:${bg};
                display:flex;flex-direction:column;justify-content:center;min-height:40px;">
                <div style="font-size:11px;font-weight:800;color:${titleCol};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  ${isEvent ? '✨' : '💼'} ${esc(startingItem.title)}
                </div>
                <div style="font-size:10px;color:#e2e8f0;opacity:0.9;margin-top:2px;white-space:nowrap;">
                  ${esc(startingItem.startTime)} - ${esc(startingItem.endTime)}
                </div>
              </div>
            </td>
          `;
          idx += span;
        } else {
          cellsHtml += `<td style="height:50px;border:1px solid rgba(148,163,184,0.14);background:rgba(15,23,42,0.22);"></td>`;
          idx += 1;
        }
      }

      return `
        <tr>
          <td style="position:sticky;left:0;z-index:2;padding:6px 8px;text-align:center;
            border:1px solid rgba(148,163,184,0.22);white-space:nowrap;${dayBadgeStyle}">
            <div style="font-size:12px;font-weight:800;">${en ? d.en : d.th}</div>
            <div style="font-size:9px;opacity:0.75;">${info.shortDate}</div>
          </td>
          ${cellsHtml}
        </tr>
      `;
    }).join('');

    const upcomingChips = upcomingEvents.length
      ? upcomingEvents
          .map(
            (ev) => `
            <span onclick="window.inspectWorkGridItem('${esc(ev.id)}')"
              style="display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:999px;cursor:pointer;
              background:rgba(245,158,11,0.16);border:1px solid rgba(245,158,11,0.45);color:#fbbf24;font-size:11px;font-weight:700;">
              ✨ ${esc(ev.title)} (${esc(ev.date)} ${esc(ev.startTime)})
            </span>
          `
          )
          .join(' ')
      : '';

    modal.innerHTML = `
      <div style="width:100%;max-width:760px;max-height:90vh;display:flex;flex-direction:column;border-radius:18px;padding:14px;
        background:var(--card,#1e293b);border:1px solid var(--border,rgba(148,163,184,0.3));color:var(--text,#f8fafc);">
        
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;">
          <div>
            <div style="font-size:15px;font-weight:800;color:#38bdf8;">
              ${en ? '💼 Work Schedule (Grid)' : '💼 ตารางทำงาน (Grid)'}
            </div>
            <div style="font-size:10px;color:var(--muted,#94a3b8);">
              ${en ? 'Tap any block to Check-in, Edit, or Delete' : 'แตะที่ช่องงานเพื่อ ถ่ายรูปเข้างาน / แก้ไข / ลบ'}
            </div>
          </div>
          <button type="button" id="addon50CloseGridBtn"
            style="padding:6px 11px;border-radius:10px;border:1px solid rgba(148,163,184,0.3);background:#0f172a;color:#f8fafc;font-size:12px;font-weight:800;cursor:pointer;">
            ✕
          </button>
        </div>

        <div id="addon44BioEditArea"></div>
        <div id="addon49GridInspector"></div>

        ${
          upcomingChips
            ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">${upcomingChips}</div>`
            : ''
        }

        <div style="overflow:auto;border-radius:12px;border:1px solid rgba(148,163,184,0.25);-webkit-overflow-scrolling:touch;">
          <table style="width:100%;border-collapse:collapse;table-layout:fixed;">
            <thead>
              <tr>
                <th style="position:sticky;left:0;z-index:3;width:58px;background:#0f172a;padding:7px 4px;
                  border:1px solid rgba(148,163,184,0.22);font-size:11px;color:#94a3b8;">
                  ${en ? 'Day/Time' : 'วัน/เวลา'}
                </th>
                ${timeHeadersHtml}
              </tr>
            </thead>
            <tbody>
              ${dayRowsHtml}
            </tbody>
          </table>
        </div>
      </div>
    `;

    modal.style.display = 'flex';
    document.getElementById('addon50CloseGridBtn')?.addEventListener('click', () => {
      modal.style.display = 'none';
    });
  };
})();
/* === 51. INSTAGRAM-STYLE BOTTOM NAV BAR & MUTUAL-FRIENDS REALTIME CHAT === */
(function initIgBottomNavAndFriendChat() {
  const DB_URL = typeof FIREBASE_DB_URL !== 'undefined'
    ? FIREBASE_DB_URL
    : ['https:/', 'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app'].join('/');

  const CHAT_POLL_MS = 3500;
  const LAST_READ_KEY_PREFIX = 'lifeflow_friend_chat_last_read_';

  let _chatPollTimer = null;
  let _cachedFriendIds = new Set();
  let _cachedUserProfiles = {};
  let _lastProfileSyncAt = 0;
  let _latestVisibleMessages = [];

  function isEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function safeKey(id) {
    if (typeof safeCloudKey === 'function') return safeCloudKey(id);
    return encodeURIComponent(String(id || '').trim().toLowerCase()).replace(/\./g, '%2E');
  }

  function normId(id) {
    return String(id || '').trim().toLowerCase();
  }

  function formatChatTime(ts) {
    const d = new Date(Number(ts) || Date.now());
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const now = new Date();
    const isToday =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    if (isToday) return hh + ':' + mm;
    const dd = String(d.getDate()).padStart(2, '0');
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    return dd + '/' + mo + ' ' + hh + ':' + mm;
  }

  function getLastReadTs() {
    if (typeof currentUser === 'undefined' || !currentUser?.id) return 0;
    return Number(localStorage.getItem(LAST_READ_KEY_PREFIX + normId(currentUser.id)) || 0);
  }

  function setLastReadTs(ts) {
    if (typeof currentUser === 'undefined' || !currentUser?.id) return;
    localStorage.setItem(LAST_READ_KEY_PREFIX + normId(currentUser.id), String(ts || Date.now()));
    updateChatUnreadDot();
  }

  /* --- 1. ดึงรายชื่อเพื่อนแท้จริง (Mutual Friends) จาก Firebase & Local --- */
  function extractFriendIdsFromUserObj(uObj) {
    const ids = new Set();
    if (!uObj || typeof uObj !== 'object') return ids;

    const rawSources = [uObj.friends, uObj.friendList, uObj.social?.friends];
    rawSources.forEach((src) => {
      if (Array.isArray(src)) {
        src.forEach((item) => {
          if (typeof item === 'string' && item.trim()) ids.add(normId(item));
          else if (item && typeof item === 'object' && (item.id || item.friendId || item.userId)) {
            ids.add(normId(item.id || item.friendId || item.userId));
          }
        });
      } else if (src && typeof src === 'object') {
        Object.entries(src).forEach(([k, val]) => {
          if (val === true || (val && typeof val === 'object' && val.status !== 'pending' && val.status !== 'blocked')) {
            const candidate = (val && typeof val === 'object' && (val.id || val.userId)) ? (val.id || val.userId) : k;
            if (candidate) ids.add(normId(candidate));
          }
        });
      }
    });
    return ids;
  }

  async function syncFriendNetwork(force = false) {
    if (typeof currentUser === 'undefined' || !currentUser?.id) return;
    const myId = normId(currentUser.id);
    const now = Date.now();

    // อัปเดตจากข้อมูล local ก่อนเสมอ
    const localFriends = extractFriendIdsFromUserObj(currentUser);
    localFriends.forEach((fid) => {
      if (fid && fid !== myId) _cachedFriendIds.add(fid);
    });

    if (!force && now - _lastProfileSyncAt < 15000 && Object.keys(_cachedUserProfiles).length > 0) {
      return;
    }

    try {
      const usersEndpoint = [DB_URL, 'users.json'].join('/');
      const res = await fetch(usersEndpoint);
      const allUsers = await res.json();
      if (allUsers && typeof allUsers === 'object') {
        _lastProfileSyncAt = now;
        const profilesMap = {};
        let cloudMe = null;

        Object.values(allUsers).forEach((u) => {
          if (!u || !u.id) return;
          const uid = normId(u.id);
          profilesMap[uid] = u;
          if (uid === myId) cloudMe = u;
        });

        _cachedUserProfiles = profilesMap;

        // รวมรายชื่อเพื่อนของฉันทั้งจาก Local และ Cloud
        const myFriendPool = new Set([...localFriends, ...extractFriendIdsFromUserObj(cloudMe)]);
        const verifiedMutual = new Set();

        myFriendPool.forEach((fid) => {
          if (!fid || fid === myId) return;
          const friendProfile = profilesMap[fid];
          if (!friendProfile) {
            verifiedMutual.add(fid);
            return;
          }
          // ตรวจสอบว่าเป็นเพื่อนกันทั้งสองฝั่ง (หรืออยู่ในลิสต์เพื่อนที่ยืนยันแล้ว)
          const theirFriends = extractFriendIdsFromUserObj(friendProfile);
          if (theirFriends.size === 0 || theirFriends.has(myId)) {
            verifiedMutual.add(fid);
          }
        });

        _cachedFriendIds = verifiedMutual;
      }
    } catch (e) {}
  }

  /* --- 2. กรองสิทธิ์การมองเห็นแชท (เห็นเฉพาะเพื่อนตัวเอง ไม่เห็นเพื่อนของเพื่อน) --- */
  function canISeeMessage(msg) {
    if (!msg || typeof msg !== 'object') return false;
    if (typeof currentUser === 'undefined' || !currentUser?.id) return false;

    const myId = normId(currentUser.id);
    const senderId = normId(msg.senderId);
    if (!senderId) return false;

    // 1) ข้อความของฉันเอง -> เห็นได้เสมอ
    if (senderId === myId) return true;

    // 2) ผู้ส่งต้องอยู่ในรายชื่อเพื่อนของฉัน (_cachedFriendIds) เท่านั้น
    if (!_cachedFriendIds.has(senderId)) return false;

    // 3) ตรวจสอบผู้รับอนุญาต (visibleTo): ผู้ส่งต้องอนุญาตให้ฉันเห็นข้อความนี้ด้วย
    if (Array.isArray(msg.visibleTo) && msg.visibleTo.length > 0) {
      const allowedSet = new Set(msg.visibleTo.map(normId));
      if (!allowedSet.has(myId)) return false;
    }

    return true;
  }

  /* --- 3. CSS และแถบนำทางด้านล่างสไตล์ Instagram (Dark Capsule + SVG) --- */
  function injectIgBottomNavStyles() {
    if (document.getElementById('addon51-ig-nav-styles')) return;
    const style = document.createElement('style');
    style.id = 'addon51-ig-nav-styles';
    style.textContent = `
      body {
        padding-bottom: calc(78px + env(safe-area-inset-bottom, 0px)) !important;
      }
      #addon51IgBottomBar {
        position: fixed;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 9990;
        background: rgba(11, 15, 25, 0.96);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        border-top: 1px solid rgba(148, 163, 184, 0.14);
        padding: 8px 14px calc(10px + env(safe-area-inset-bottom, 0px)) 14px;
        display: flex;
        align-items: center;
        justify-content: space-around;
        box-shadow: 0 -6px 24px rgba(0, 0, 0, 0.45);
      }
      .addon51-nav-btn {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        min-width: 56px;
        height: 40px;
        padding: 0 16px;
        border-radius: 999px;
        border: none;
        background: transparent;
        color: #f8fafc;
        cursor: pointer;
        transition: background 0.18s ease, transform 0.12s ease;
        -webkit-tap-highlight-color: transparent;
      }
      .addon51-nav-btn:active {
        transform: scale(0.93);
      }
      .addon51-nav-btn.active {
        background: #262930;
      }
      .addon51-red-dot {
        position: absolute;
        top: 6px;
        right: 12px;
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #ff3040;
        border: 1.5px solid #0b0f19;
        display: none;
      }
      .addon51-red-dot.show {
        display: block;
      }
      .addon51-avatar-ring {
        width: 26px;
        height: 26px;
        border-radius: 50%;
        overflow: hidden;
        border: 1.5px solid rgba(248, 250, 252, 0.65);
        display: flex;
        align-items: center;
        justify-content: center;
        background: #1e293b;
      }
      .addon51-avatar-ring img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      /* ขยับปุ่มลอยเดิมให้ไม่โดนแถบด้านล่างบัง */
      #addonLangToggleBtn,
      button[onclick*="toggleAddonForceLang"] {
        bottom: calc(82px + env(safe-area-inset-bottom, 0px)) !important;
      }
      #aiChatFab,
      #openAiChatBtn,
      .ai-fab {
        bottom: calc(82px + env(safe-area-inset-bottom, 0px)) !important;
      }
    `;
    document.head.appendChild(style);
  }

  function renderIgBottomNavBar() {
    if (typeof currentUser === 'undefined' || !currentUser?.id) return;
    injectIgBottomNavStyles();

    let bar = document.getElementById('addon51IgBottomBar');
    if (!bar) {
      bar = document.createElement('nav');
      bar.id = 'addon51IgBottomBar';
      bar.setAttribute('aria-label', 'Bottom Navigation');
      document.body.appendChild(bar);
    }

    const avatarUrl = currentUser.avatar || currentUser.photo || '';
    const avatarInner = avatarUrl
      ? '<img src="' + esc(avatarUrl) + '" alt="Me" />'
      : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f8fafc" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.8-4 14.2-4 16 0"/></svg>';

    bar.innerHTML = `
      <!-- 1. Home (ปุ่มแคปซูลสีเทาเข้มแบบในภาพ) -->
      <button type="button" class="addon51-nav-btn active" data-nav="home" title="Home">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="#f8fafc">
          <path d="M12.71 2.29a1 1 0 0 0-1.42 0l-9 9a1 1 0 0 0 1.42 1.42L4 12.41V20a2 2 0 0 0 2 2h4a1 1 0 0 0 1-1v-5h2v5a1 1 0 0 0 1 1h4a2 2 0 0 0 2-2v-7.59l.29.3a1 1 0 0 0 1.42-1.42l-9-9z"/>
        </svg>
      </button>

      <!-- 2. Play / Timetable & Quests -->
      <button type="button" class="addon51-nav-btn" data-nav="schedule" title="Schedule">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#f8fafc" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="5" ry="5"></rect>
          <polygon points="10 8 16 12 10 16 10 8" fill="#f8fafc" stroke="none"></polygon>
        </svg>
      </button>

      <!-- 3. Paper Plane: Friend-Only Realtime Chat (ฟังก์ชันหลักที่ขอ) -->
      <button type="button" class="addon51-nav-btn" data-nav="friend_chat" id="addon51NavChatBtn" title="Friends Chat">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#f8fafc" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="22" y1="2" x2="11" y2="13"></line>
          <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
        </svg>
        <span class="addon51-red-dot" id="addon51ChatUnreadDot"></span>
      </button>

      <!-- 4. Search / Find Friends -->
      <button type="button" class="addon51-nav-btn" data-nav="search" title="Find Friends">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#f8fafc" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="11" cy="11" r="7"></circle>
          <line x1="20" y1="20" x2="16.2" y2="16.2"></line>
        </svg>
      </button>

      <!-- 5. Profile / Bio -->
      <button type="button" class="addon51-nav-btn" data-nav="profile" title="Profile">
        <div class="addon51-avatar-ring">${avatarInner}</div>
        <span class="addon51-red-dot show" style="right:11px;top:5px;"></span>
      </button>
    `;

    bar.querySelectorAll('.addon51-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-nav');
        setActiveBottomNav(target);

        if (target === 'home') {
          closeFriendChatModal();
          if (typeof window.showSection === 'function') window.showSection('today');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else if (target === 'schedule') {
          closeFriendChatModal();
          if (typeof window.openTimetableGrid === 'function') {
            window.openTimetableGrid();
          } else if (typeof window.openBioWorkScheduleModal === 'function') {
            window.openBioWorkScheduleModal();
          }
        } else if (target === 'friend_chat') {
          window.openFriendsRealtimeChatModal();
        } else if (target === 'search') {
          closeFriendChatModal();
          if (typeof window.openGameFriendManagerModal === 'function') {
            window.openGameFriendManagerModal();
          } else if (typeof window.openFriendsModal === 'function') {
            window.openFriendsModal();
          }
        } else if (target === 'profile') {
          closeFriendChatModal();
          if (typeof window.openBioModal === 'function') {
            window.openBioModal();
          }
        }
      });
    });

    updateChatUnreadDot();
  }

  function setActiveBottomNav(navName) {
    const bar = document.getElementById('addon51IgBottomBar');
    if (!bar) return;
    bar.querySelectorAll('.addon51-nav-btn').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-nav') === navName);
    });
  }

  function updateChatUnreadDot() {
    const dot = document.getElementById('addon51ChatUnreadDot');
    if (!dot || typeof currentUser === 'undefined' || !currentUser?.id) return;

    const myId = normId(currentUser.id);
    const lastRead = getLastReadTs();
    const modalOpen = document.getElementById('addon51FriendChatModal')?.style.display === 'flex';

    if (modalOpen) {
      dot.classList.remove('show');
      return;
    }

    const hasUnread = _latestVisibleMessages.some(
      (m) => normId(m.senderId) !== myId && Number(m.timestamp || 0) > lastRead
    );
    dot.classList.toggle('show', hasUnread);
  }

  /* --- 4. ระบบดึง & ส่งข้อความแชทเรียลไทม์เฉพาะกลุ่มเพื่อน --- */
  async function fetchVisibleFriendMessages() {
    if (typeof currentUser === 'undefined' || !currentUser?.id) return [];
    await syncFriendNetwork(false);

    try {
      const chatEndpoint = [DB_URL, 'friendRoomChat.json'].join('/');
      const res = await fetch(chatEndpoint);
      const raw = await res.json();
      if (!raw || typeof raw !== 'object') {
        _latestVisibleMessages = [];
        updateChatUnreadDot();
        return [];
      }

      const list = Object.entries(raw)
        .map(([key, val]) => ({ _key: key, ...(val || {}) }))
        .filter((msg) => canISeeMessage(msg))
        .sort((a, b) => Number(a.timestamp || 0) - Number(b.timestamp || 0))
        .slice(-80);

      _latestVisibleMessages = list;
      updateChatUnreadDot();
      return list;
    } catch (e) {
      return _latestVisibleMessages;
    }
  }

  async function sendFriendChatMessage(text) {
    const cleanText = String(text || '').trim();
    if (!cleanText || typeof currentUser === 'undefined' || !currentUser?.id) return false;

    await syncFriendNetwork(true);

    const myId = normId(currentUser.id);
    const myName = currentUser.name || currentUser.displayName || currentUser.id;
    const myAvatar = currentUser.avatar || currentUser.photo || '';

    // ระบุรายชื่อผู้มีสิทธิ์เห็นข้อความนี้: ตัวฉัน + เพื่อนแท้จริงของฉันเท่านั้น
    const allowedReceivers = Array.from(new Set([myId, ...Array.from(_cachedFriendIds)]));

    const payload = {
      id: 'fmsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      senderId: myId,
      senderDisplayId: currentUser.id,
      senderName: myName,
      senderAvatar: myAvatar,
      text: cleanText,
      timestamp: Date.now(),
      visibleTo: allowedReceivers
    };

    try {
      const chatEndpoint = [DB_URL, 'friendRoomChat.json'].join('/');
      const res = await fetch(chatEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) return false;

      setLastReadTs(payload.timestamp);
      await refreshChatModalMessages(true);
      return true;
    } catch (e) {
      return false;
    }
  }

  /* --- 5. หน้าต่างแชทเรียลไทม์ (Modal สไตล์ DM / Friends Room) --- */
  function closeFriendChatModal() {
    const modal = document.getElementById('addon51FriendChatModal');
    if (modal) modal.style.display = 'none';
    setActiveBottomNav('home');
  }

  async function refreshChatModalMessages(forceScrollBottom = false) {
    const listBox = document.getElementById('addon51ChatMessagesBox');
    const countLabel = document.getElementById('addon51FriendCountLabel');
    if (!listBox || typeof currentUser === 'undefined' || !currentUser?.id) return;

    const en = isEn();
    const myId = normId(currentUser.id);
    const prevScrollBottom = listBox.scrollHeight - listBox.scrollTop - listBox.clientHeight < 60;

    const msgs = await fetchVisibleFriendMessages();

    if (countLabel) {
      const fCount = _cachedFriendIds.size;
      countLabel.textContent = en
        ? 'Mutual Friends Only (' + fCount + ' friends)'
        : 'เห็นเฉพาะเพื่อนของคุณเท่านั้น (' + fCount + ' คน)';
    }

    if (!msgs.length) {
      listBox.innerHTML = `
        <div style="text-align:center;padding:36px 16px;color:#94a3b8;font-size:12px;line-height:1.6;">
          <div style="font-size:28px;margin-bottom:8px;">💬</div>
          <div style="font-weight:800;color:#e2e8f0;margin-bottom:4px;">
            ${en ? 'Private Mutual-Friends Chat' : 'ห้องแชทส่วนตัวเฉพาะเพื่อนของคุณ'}
          </div>
          <div>
            ${en
              ? 'Only you and your confirmed friends can see messages here. Friends-of-friends cannot see your chat.'
              : 'ข้อความในนี้จะมองเห็นเฉพาะคุณและเพื่อนที่เป็นเพื่อนกันจริงเท่านั้น (เพื่อนของเพื่อนจะมองไม่เห็น)'}
          </div>
        </div>
      `;
      return;
    }

    listBox.innerHTML = msgs
      .map((m) => {
        const isMe = normId(m.senderId) === myId;
        const senderProf = _cachedUserProfiles[normId(m.senderId)] || {};
        const displayName = m.senderName || senderProf.name || m.senderDisplayId || m.senderId;
        const avatar = m.senderAvatar || senderProf.avatar || '';
        const initial = esc(String(displayName).charAt(0).toUpperCase() || '?');

        const avatarHtml = avatar
          ? '<img src="' + esc(avatar) + '" style="width:28px;height:28px;border-radius:50%;object-fit:cover;flex-shrink:0;" />'
          : '<div style="width:28px;height:28px;border-radius:50%;background:#1e293b;border:1px solid rgba(56,189,248,0.4);color:#38bdf8;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0;">' + initial + '</div>';

        if (isMe) {
          return `
            <div style="display:flex;flex-direction:column;align-items:flex-end;margin-bottom:10px;">
              <div style="max-width:78%;padding:9px 13px;border-radius:18px 18px 4px 18px;
                background:linear-gradient(135deg,#0284c7,#2563eb);color:#ffffff;font-size:13px;line-height:1.4;word-break:break-word;">
                ${esc(m.text)}
              </div>
              <div style="font-size:9px;color:#64748b;margin-top:3px;padding-right:4px;">
                ${esc(formatChatTime(m.timestamp))}
              </div>
            </div>
          `;
        }

        return `
          <div style="display:flex;align-items:flex-end;gap:8px;margin-bottom:10px;">
            ${avatarHtml}
            <div style="max-width:76%;">
              <div style="font-size:10px;font-weight:700;color:#94a3b8;margin-bottom:2px;padding-left:4px;">
                ${esc(displayName)}
              </div>
              <div style="padding:9px 13px;border-radius:18px 18px 18px 4px;
                background:#1e293b;border:1px solid rgba(148,163,184,0.2);color:#f8fafc;font-size:13px;line-height:1.4;word-break:break-word;">
                ${esc(m.text)}
              </div>
              <div style="font-size:9px;color:#64748b;margin-top:3px;padding-left:4px;">
                ${esc(formatChatTime(m.timestamp))}
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    const newestTs = Number(msgs[msgs.length - 1]?.timestamp || 0);
    if (newestTs > getLastReadTs()) {
      setLastReadTs(newestTs);
    }

    if (forceScrollBottom || prevScrollBottom) {
      listBox.scrollTop = listBox.scrollHeight;
    }
  }

  window.openFriendsRealtimeChatModal = async function() {
    if (typeof currentUser === 'undefined' || !currentUser?.id) return;
    const en = isEn();
    setActiveBottomNav('friend_chat');

    let modal = document.getElementById('addon51FriendChatModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'addon51FriendChatModal';
      modal.style.cssText =
        'position:fixed;inset:0;bottom:calc(58px + env(safe-area-inset-bottom,0px));z-index:9985;' +
        'background:#0b0f19;display:flex;flex-direction:column;';
      document.body.appendChild(modal);
    }

    modal.innerHTML = `
      <!-- Header -->
      <div style="padding:12px 14px;background:#111625;border-bottom:1px solid rgba(148,163,184,0.16);
        display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
          <div style="width:36px;height:36px;border-radius:50%;background:linear-gradient(135deg,#0ea5e9,#6366f1);
            display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="22" y1="2" x2="11" y2="13"></line>
              <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
            </svg>
          </div>
          <div style="min-width:0;">
            <div style="font-size:14px;font-weight:800;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${en ? 'Friends Realtime Chat' : 'แชทเรียลไทม์กับเพื่อน'}
            </div>
            <div id="addon51FriendCountLabel" style="font-size:10px;color:#38bdf8;font-weight:700;">
              ${en ? 'Syncing friends...' : 'กำลังตรวจสอบรายชื่อเพื่อน...'}
            </div>
          </div>
        </div>

        <button type="button" id="addon51CloseChatBtn"
          style="padding:6px 11px;border-radius:10px;border:1px solid rgba(148,163,184,0.28);background:#1e293b;color:#f8fafc;font-size:12px;font-weight:800;cursor:pointer;">
          ✕
        </button>
      </div>

      <!-- Messages List -->
      <div id="addon51ChatMessagesBox"
        style="flex:1;overflow-y:auto;padding:14px;-webkit-overflow-scrolling:touch;">
      </div>

      <!-- Input Bar -->
      <form id="addon51ChatForm"
        style="padding:10px 12px;background:#111625;border-top:1px solid rgba(148,163,184,0.16);display:flex;gap:8px;align-items:center;">
        <input id="addon51ChatInput" type="text" autocomplete="off"
          placeholder="${en ? 'Message your friends...' : 'ส่งข้อความถึงเพื่อนของคุณ...'}"
          style="flex:1;min-height:40px;padding:8px 14px;border-radius:999px;border:1px solid rgba(148,163,184,0.28);
          background:#1e293b;color:#f8fafc;font-size:14px;outline:none;" />
        <button type="submit" id="addon51ChatSendBtn"
          style="min-width:44px;height:40px;border-radius:999px;border:none;background:linear-gradient(135deg,#0284c7,#2563eb);
          color:#fff;font-weight:800;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0 14px;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="22" y1="2" x2="11" y2="13"></line>
            <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
          </svg>
        </button>
      </form>
    `;

    modal.style.display = 'flex';

    document.getElementById('addon51CloseChatBtn')?.addEventListener('click', closeFriendChatModal);

    document.getElementById('addon51ChatForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = document.getElementById('addon51ChatInput');
      const sendBtn = document.getElementById('addon51ChatSendBtn');
      const txt = String(inp?.value || '').trim();
      if (!txt) return;

      if (inp) inp.value = '';
      if (sendBtn) sendBtn.disabled = true;
      await sendFriendChatMessage(txt);
      if (sendBtn) sendBtn.disabled = false;
      inp?.focus();
    });

    await syncFriendNetwork(true);
    await refreshChatModalMessages(true);
  };

  /* --- 6. ลูปซิงค์แชทเรียลไทม์เบื้องหลัง & Hook --- */
  function startChatRealtimeLoop() {
    if (_chatPollTimer) clearInterval(_chatPollTimer);
    fetchVisibleFriendMessages();
    _chatPollTimer = setInterval(() => {
      if (typeof currentUser === 'undefined' || !currentUser?.id) return;
      if (document.hidden) return;
      const modalOpen = document.getElementById('addon51FriendChatModal')?.style.display === 'flex';
      if (modalOpen) {
        refreshChatModalMessages(false);
      } else {
        fetchVisibleFriendMessages();
      }
    }, CHAT_POLL_MS);
  }

  function init51() {
    renderIgBottomNavBar();
    startChatRealtimeLoop();
  }

  const _prevBootApp51 = window.bootApp;
  window.bootApp = function(user) {
    const res = typeof _prevBootApp51 === 'function' ? _prevBootApp51.apply(this, arguments) : undefined;
    setTimeout(init51, 300);
    return res;
  };

  const _prevToggleLang51 = window.toggleAddonForceLang;
  window.toggleAddonForceLang = function() {
    const res = typeof _prevToggleLang51 === 'function' ? _prevToggleLang51.apply(this, arguments) : undefined;
    setTimeout(() => {
      renderIgBottomNavBar();
      if (document.getElementById('addon51FriendChatModal')?.style.display === 'flex') {
        window.openFriendsRealtimeChatModal();
      }
    }, 80);
    return res;
  };

  if (typeof currentUser !== 'undefined' && currentUser?.id) {
    setTimeout(init51, 300);
  }
})();
/* === 52. MINIMAL BOTTOM BAR (SEND ONLY) + PUBLIC 2-HOUR EPHEMERAL CHAT + ANTI-SCREENSHOT === */
(function initPublicEphemeralChatAndAntiCapture() {
  const DB_URL = typeof FIREBASE_DB_URL !== 'undefined'
    ? FIREBASE_DB_URL
    : ['https:/', 'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app'].join('/');

  const TWO_HOURS_MS = 2 * 60 * 60 * 1000; // 2 ชั่วโมง (7,200,000 ms)
  const POLL_MS = 3000;
  const LAST_READ_KEY = 'lifeflow_public_ephemeral_chat_read_';

  let _pollTimer = null;
  let _cachedProfiles = {};
  let _lastProfFetch = 0;
  let _visibleMessages = [];

  function isEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normId(id) {
    return String(id || '').trim().toLowerCase();
  }

  function formatTime24(ts) {
    const d = new Date(Number(ts) || Date.now());
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function formatRemainingTime(ts) {
    const en = isEn();
    const expireAt = Number(ts) + TWO_HOURS_MS;
    const leftMs = Math.max(0, expireAt - Date.now());
    const leftMins = Math.ceil(leftMs / 60000);
    if (leftMins >= 60) {
      const h = Math.floor(leftMins / 60);
      const m = leftMins % 60;
      return en ? `${h}h ${m}m left` : `เหลือ ${h} ชม. ${m} น.`;
    }
    return en ? `${leftMins}m left` : `เหลือ ${leftMins} น.`;
  }

  /* --- 1. ปรับแถบด้านล่างให้เหลือปุ่มเดียว (ปุ่มส่งข้อความ) และคืนปุ่ม EN->TH กลับที่เดิม --- */
  function injectStyles52() {
    if (document.getElementById('addon52-styles')) return;
    const style = document.createElement('style');
    style.id = 'addon52-styles';
    style.textContent = `
      /* เหลือปุ่มส่งข้อความปุ่มเดียวในแถบด้านล่าง */
      #addon51IgBottomBar .addon51-nav-btn:not([data-nav="friend_chat"]) {
        display: none !important;
      }
      #addon51IgBottomBar {
        justify-content: center !important;
        padding: 8px 16px calc(10px + env(safe-area-inset-bottom, 0px)) 16px !important;
      }
      #addon51IgBottomBar .addon51-nav-btn[data-nav="friend_chat"] {
        min-width: 72px;
        height: 42px;
        background: #262930;
      }

      /* ระบบป้องกันการแคปหน้าจอ / คัดลอก / ดึงภาพบนหน้าแชท */
      #addon51FriendChatModal.anti-capture-active {
        -webkit-user-select: none !important;
        user-select: none !important;
        -webkit-touch-callout: none !important;
      }
      #addon51FriendChatModal.privacy-shield-on #addon51ChatMessagesBox {
        filter: blur(26px) brightness(0.15) !important;
        opacity: 0.05 !important;
        transition: none !important;
      }
      @media print {
        #addon51FriendChatModal {
          display: none !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function keepOnlyChatButtonInBottomBar() {
    injectStyles52();
    const bar = document.getElementById('addon51IgBottomBar');
    if (!bar) return;

    Array.from(bar.querySelectorAll('.addon51-nav-btn')).forEach((btn) => {
      if (btn.getAttribute('data-nav') !== 'friend_chat') {
        btn.remove();
      } else {
        btn.classList.add('active');
      }
    });
  }

  /* --- 2. ระบบป้องกันการแคปหน้าจอ (Anti-Screenshot & Privacy Shield) --- */
  function bindAntiScreenshotGuards() {
    if (window._addon52AntiCapBound) return;
    window._addon52AntiCapBound = true;

    const triggerShield = (reasonText) => {
      const modal = document.getElementById('addon51FriendChatModal');
      if (!modal || modal.style.display !== 'flex') return;

      modal.classList.add('privacy-shield-on');
      const en = isEn();
      let warn = document.getElementById('addon52ShieldOverlay');
      if (!warn) {
        warn = document.createElement('div');
        warn.id = 'addon52ShieldOverlay';
        warn.style.cssText =
          'position:absolute;inset:0;z-index:9999;background:#050811;color:#f8fafc;' +
          'display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;';
        modal.appendChild(warn);
      }
      warn.style.display = 'flex';
      warn.innerHTML = `
        <div style="font-size:36px;margin-bottom:10px;">🛡️</div>
        <div style="font-size:15px;font-weight:800;color:#f87171;margin-bottom:6px;">
          ${en ? 'Screenshot & Screen Capture Blocked' : 'ไม่อนุญาตให้แคปหน้าจอในห้องแชทนี้'}
        </div>
        <div style="font-size:12px;color:#94a3b8;max-width:260px;">
          ${esc(reasonText || (en ? 'Content hidden for privacy.' : 'ซ่อนข้อความชั่วคราวเพื่อความปลอดภัยของบทสนทนา'))}
        </div>
      `;

      clearTimeout(window._addon52ShieldTimer);
      window._addon52ShieldTimer = setTimeout(() => {
        if (!document.hidden && document.hasFocus()) {
          modal.classList.remove('privacy-shield-on');
          if (warn) warn.style.display = 'none';
        }
      }, 1800);
    };

    // 1) ตรวจจับการกดปุ่ม PrintScreen / Snipping Tool / ปุ่มลัดแคปจอ (Cmd+Shift+3/4, Win+Shift+S)
    window.addEventListener('keydown', (e) => {
      const modal = document.getElementById('addon51FriendChatModal');
      if (!modal || modal.style.display !== 'flex') return;

      const isPrintScreen = e.key === 'PrintScreen' || e.keyCode === 44;
      const isMacShot = (e.metaKey || e.ctrlKey) && e.shiftKey && ['3', '4', '5', 's', 'S'].includes(e.key);
      if (isPrintScreen || isMacShot) {
        e.preventDefault();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText('').catch(() => {});
        }
        triggerShield();
      }
    }, true);

    window.addEventListener('keyup', (e) => {
      if (e.key === 'PrintScreen' || e.keyCode === 44) {
        triggerShield();
      }
    }, true);

    // 2) เมื่อสลับหน้าจอ / ดึงแถบแจ้งเตือน / กดปุ่ม Power+Volume (หน้าจอเสียโฟกัสหรือถูกซ่อน)
    document.addEventListener('visibilitychange', () => {
      const modal = document.getElementById('addon51FriendChatModal');
      if (!modal || modal.style.display !== 'flex') return;
      if (document.hidden) {
        triggerShield();
      } else {
        setTimeout(() => {
          modal.classList.remove('privacy-shield-on');
          const warn = document.getElementById('addon52ShieldOverlay');
          if (warn) warn.style.display = 'none';
        }, 400);
      }
    });

    window.addEventListener('blur', () => {
      const modal = document.getElementById('addon51FriendChatModal');
      if (modal && modal.style.display === 'flex') {
        triggerShield();
      }
    });

    window.addEventListener('focus', () => {
      const modal = document.getElementById('addon51FriendChatModal');
      if (modal && modal.style.display === 'flex') {
        modal.classList.remove('privacy-shield-on');
        const warn = document.getElementById('addon52ShieldOverlay');
        if (warn) warn.style.display = 'none';
      }
    });
  }

  /* --- 3. ดึงโปรไฟล์ผู้ใช้เพื่อแสดงชื่อและรูปของทุกคนในห้องแชท --- */
  async function syncAllUserProfiles() {
    const now = Date.now();
    if (now - _lastProfFetch < 15000 && Object.keys(_cachedProfiles).length > 0) return;
    try {
      const res = await fetch([DB_URL, 'users.json'].join('/'));
      const data = await res.json();
      if (data && typeof data === 'object') {
        _lastProfFetch = now;
        const map = {};
        Object.values(data).forEach((u) => {
          if (u && u.id) map[normId(u.id)] = u;
        });
        _cachedProfiles = map;
      }
    } catch (e) {}
  }

  /* --- 4. ดึงข้อความสาธารณะ (ทุกคนเห็นได้) + ลบอัตโนมัติเมื่อเกิน 2 ชั่วโมง --- */
  async function fetchAndCleanPublicMessages() {
    if (typeof currentUser === 'undefined' || !currentUser?.id) return [];
    await syncAllUserProfiles();

    try {
      const endpoint = [DB_URL, 'friendRoomChat.json'].join('/');
      const res = await fetch(endpoint);
      const raw = await res.json();
      if (!raw || typeof raw !== 'object') {
        _visibleMessages = [];
        updateUnreadBadge();
        return [];
      }

      const now = Date.now();
      const validList = [];

      Object.entries(raw).forEach(([fbKey, msg]) => {
        if (!msg || typeof msg !== 'object') return;
        const ts = Number(msg.timestamp || 0);

        // หากข้อความอายุเกิน 2 ชั่วโมง -> ลบออกจาก Firebase ทันทีและไม่แสดงผล
        if (!ts || now - ts >= TWO_HOURS_MS) {
          fetch([DB_URL, 'friendRoomChat', fbKey + '.json'].join('/'), {
            method: 'DELETE'
          }).catch(() => {});
          return;
        }

        validList.push({ _fbKey: fbKey, ...msg });
      });

      validList.sort((a, b) => Number(a.timestamp || 0) - Number(b.timestamp || 0));
      _visibleMessages = validList.slice(-100);
      updateUnreadBadge();
      return _visibleMessages;
    } catch (e) {
      return _visibleMessages;
    }
  }

  function updateUnreadBadge() {
    const dot = document.getElementById('addon51ChatUnreadDot');
    if (!dot || typeof currentUser === 'undefined' || !currentUser?.id) return;
    const modalOpen = document.getElementById('addon51FriendChatModal')?.style.display === 'flex';
    if (modalOpen) {
      dot.classList.remove('show');
      return;
    }
    const myId = normId(currentUser.id);
    const lastRead = Number(localStorage.getItem(LAST_READ_KEY + myId) || 0);
    const hasNew = _visibleMessages.some(
      (m) => normId(m.senderId) !== myId && Number(m.timestamp || 0) > lastRead
    );
    dot.classList.toggle('show', hasNew);
  }

  async function renderPublicChatMessages(forceBottom = false) {
    const box = document.getElementById('addon51ChatMessagesBox');
    if (!box || typeof currentUser === 'undefined' || !currentUser?.id) return;

    const en = isEn();
    const myId = normId(currentUser.id);
    const wasAtBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 65;

    const msgs = await fetchAndCleanPublicMessages();

    if (!msgs.length) {
      box.innerHTML = `
        <div style="text-align:center;padding:40px 18px;color:#94a3b8;font-size:12px;line-height:1.6;">
          <div style="font-size:30px;margin-bottom:8px;">⏳</div>
          <div style="font-weight:800;color:#f8fafc;margin-bottom:4px;">
            ${en ? 'Global 2-Hour Ephemeral Chat' : 'ห้องแชทสาธารณะ (ข้อความหายใน 2 ชม.)'}
          </div>
          <div>
            ${en
              ? 'Everyone can see messages here. Every message auto-deletes after 2 hours & screenshots are blocked.'
              : 'ทุกคนสามารถเห็นและคุยกันในหน้านี้ได้ ข้อความจะถูกลบอัตโนมัติหลังผ่านไป 2 ชั่วโมง และป้องกันการแคปหน้าจอ'}
          </div>
        </div>
      `;
      return;
    }

    box.innerHTML = msgs
      .map((m) => {
        const isMe = normId(m.senderId) === myId;
        const prof = _cachedProfiles[normId(m.senderId)] || {};
        const name = m.senderName || prof.name || m.senderDisplayId || m.senderId || 'User';
        const avatar = m.senderAvatar || prof.avatar || '';
        const initial = esc(String(name).charAt(0).toUpperCase() || '?');
        const remainTxt = formatRemainingTime(m.timestamp);

        const avatarEl = avatar
          ? `<img src="${esc(avatar)}" style="width:30px;height:30px;border-radius:50%;object-fit:cover;flex-shrink:0;" />`
          : `<div style="width:30px;height:30px;border-radius:50%;background:#1e293b;border:1px solid rgba(56,189,248,0.45);color:#38bdf8;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${initial}</div>`;

        if (isMe) {
          return `
            <div style="display:flex;flex-direction:column;align-items:flex-end;margin-bottom:10px;">
              <div style="max-width:78%;padding:9px 13px;border-radius:18px 18px 4px 18px;
                background:linear-gradient(135deg,#0284c7,#2563eb);color:#ffffff;font-size:13px;line-height:1.4;word-break:break-word;">
                ${esc(m.text)}
              </div>
              <div style="font-size:9px;color:#64748b;margin-top:3px;padding-right:4px;">
                ${esc(formatTime24(m.timestamp))} • ⏳ ${esc(remainTxt)}
              </div>
            </div>
          `;
        }

        return `
          <div style="display:flex;align-items:flex-end;gap:8px;margin-bottom:10px;">
            ${avatarEl}
            <div style="max-width:76%;">
              <div style="font-size:10px;font-weight:800;color:#38bdf8;margin-bottom:2px;padding-left:4px;">
                ${esc(name)}
              </div>
              <div style="padding:9px 13px;border-radius:18px 18px 18px 4px;
                background:#1e293b;border:1px solid rgba(148,163,184,0.22);color:#f8fafc;font-size:13px;line-height:1.4;word-break:break-word;">
                ${esc(m.text)}
              </div>
              <div style="font-size:9px;color:#64748b;margin-top:3px;padding-left:4px;">
                ${esc(formatTime24(m.timestamp))} • ⏳ ${esc(remainTxt)}
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    const lastTs = Number(msgs[msgs.length - 1]?.timestamp || Date.now());
    localStorage.setItem(LAST_READ_KEY + myId, String(lastTs));
    updateUnreadBadge();

    if (forceBottom || wasAtBottom) {
      box.scrollTop = box.scrollHeight;
    }
  }

  async function sendPublicMessage(text) {
    const clean = String(text || '').trim();
    if (!clean || typeof currentUser === 'undefined' || !currentUser?.id) return;

    const myId = normId(currentUser.id);
    const payload = {
      id: 'pmsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      senderId: myId,
      senderDisplayId: currentUser.id,
      senderName: currentUser.name || currentUser.displayName || currentUser.id,
      senderAvatar: currentUser.avatar || currentUser.photo || '',
      text: clean,
      timestamp: Date.now(),
      isPublic: true
    };

    try {
      await fetch([DB_URL, 'friendRoomChat.json'].join('/'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      localStorage.setItem(LAST_READ_KEY + myId, String(payload.timestamp));
      await renderPublicChatMessages(true);
    } catch (e) {}
  }

  /* --- 5. Override openFriendsRealtimeChatModal ให้เป็นห้องแชทสาธารณะ 2 ชม. + กันแคปจอ --- */
  window.openFriendsRealtimeChatModal = async function() {
    if (typeof currentUser === 'undefined' || !currentUser?.id) return;
    const en = isEn();
    keepOnlyChatButtonInBottomBar();
    bindAntiScreenshotGuards();

    let modal = document.getElementById('addon51FriendChatModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'addon51FriendChatModal';
      modal.style.cssText =
        'position:fixed;inset:0;bottom:calc(58px + env(safe-area-inset-bottom,0px));z-index:9985;' +
        'background:#0b0f19;display:flex;flex-direction:column;';
      document.body.appendChild(modal);
    }

    modal.classList.add('anti-capture-active');
    modal.oncontextmenu = (e) => e.preventDefault();
    modal.oncopy = (e) => e.preventDefault();

    modal.innerHTML = `
      <!-- Header -->
      <div style="padding:12px 14px;background:#111625;border-bottom:1px solid rgba(148,163,184,0.16);
        display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
          <div style="width:36px;height:36px;border-radius:50%;background:linear-gradient(135deg,#0ea5e9,#6366f1);
            display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="22" y1="2" x2="11" y2="13"></line>
              <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
            </svg>
          </div>
          <div style="min-width:0;">
            <div style="font-size:14px;font-weight:800;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${en ? 'Global Realtime Chat' : 'แชทเรียลไทม์ (เห็นทุกคน)'}
            </div>
            <div style="font-size:10px;color:#fbbf24;font-weight:700;">
              ${en ? '⏳ Auto-deletes in 2h • 🛡️ Anti-Screenshot' : '⏳ ลบอัตโนมัติใน 2 ชม. • 🛡️ ป้องกันแคปหน้าจอ'}
            </div>
          </div>
        </div>

        <button type="button" id="addon52CloseChatBtn"
          style="padding:6px 11px;border-radius:10px;border:1px solid rgba(148,163,184,0.28);background:#1e293b;color:#f8fafc;font-size:12px;font-weight:800;cursor:pointer;">
          ✕
        </button>
      </div>

      <!-- Messages Box -->
      <div id="addon51ChatMessagesBox"
        style="flex:1;overflow-y:auto;padding:14px;-webkit-overflow-scrolling:touch;">
      </div>

      <!-- Input Form -->
      <form id="addon51ChatForm"
        style="padding:10px 12px;background:#111625;border-top:1px solid rgba(148,163,184,0.16);display:flex;gap:8px;align-items:center;">
        <input id="addon51ChatInput" type="text" autocomplete="off"
          placeholder="${en ? 'Message everyone (disappears in 2h)...' : 'พิมพ์ข้อความถึงทุกคน (หายใน 2 ชม.)...'}"
          style="flex:1;min-height:40px;padding:8px 14px;border-radius:999px;border:1px solid rgba(148,163,184,0.28);
          background:#1e293b;color:#f8fafc;font-size:14px;outline:none;" />
        <button type="submit" id="addon51ChatSendBtn"
          style="min-width:44px;height:40px;border-radius:999px;border:none;background:linear-gradient(135deg,#0284c7,#2563eb);
          color:#fff;font-weight:800;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0 14px;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="22" y1="2" x2="11" y2="13"></line>
            <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
          </svg>
        </button>
      </form>
    `;

    modal.style.display = 'flex';

    document.getElementById('addon52CloseChatBtn')?.addEventListener('click', () => {
      modal.style.display = 'none';
    });

    document.getElementById('addon51ChatForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = document.getElementById('addon51ChatInput');
      const btn = document.getElementById('addon51ChatSendBtn');
      const txt = String(inp?.value || '').trim();
      if (!txt) return;
      if (inp) inp.value = '';
      if (btn) btn.disabled = true;
      await sendPublicMessage(txt);
      if (btn) btn.disabled = false;
      inp?.focus();
    });

    await renderPublicChatMessages(true);
  };

  function start52() {
    keepOnlyChatButtonInBottomBar();
    bindAntiScreenshotGuards();
    if (_pollTimer) clearInterval(_pollTimer);
    fetchAndCleanPublicMessages();
    _pollTimer = setInterval(() => {
      keepOnlyChatButtonInBottomBar();
      if (typeof currentUser === 'undefined' || !currentUser?.id) return;
      if (document.hidden) return;
      const modalOpen = document.getElementById('addon51FriendChatModal')?.style.display === 'flex';
      if (modalOpen) {
        renderPublicChatMessages(false);
      } else {
        fetchAndCleanPublicMessages();
      }
    }, POLL_MS);
  }

  setTimeout(start52, 400);
})();
/* === 53. REPLACE PAPER PLANE ICON WITH PEN SVG ICON (NO EMOJI) === */
(function replacePaperPlaneWithPenSvg() {
  function createPenSvg(size, strokeWidth) {
    return (
      '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" ' +
      'stroke="#ffffff" stroke-width="' + strokeWidth + '" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M12 20h9"></path>' +
      '<path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>' +
      '</svg>'
    );
  }

  function applyPenIcons() {
    // 1. ปุ่มหลักบนแถบด้านล่าง (#addon51NavChatBtn)
    const navBtn = document.getElementById('addon51NavChatBtn');
    if (navBtn) {
      const oldSvg = navBtn.querySelector('svg');
      if (oldSvg && !navBtn.dataset.penReplaced) {
        oldSvg.outerHTML = createPenSvg(22, 2);
        navBtn.dataset.penReplaced = '1';
      }
    }

    // 2. ไอคอนวงกลมตรงส่วนหัวของหน้าต่างแชท (#addon51FriendChatModal)
    const modal = document.getElementById('addon51FriendChatModal');
    if (modal) {
      const headerSvg = modal.querySelector('div:first-child svg');
      if (headerSvg && !headerSvg.dataset.penReplaced) {
        headerSvg.outerHTML = createPenSvg(18, 2.2);
        const newHeaderSvg = modal.querySelector('div:first-child svg');
        if (newHeaderSvg) newHeaderSvg.dataset.penReplaced = '1';
      }

      // 3. ปุ่มส่งข้อความข้างช่องพิมพ์ (#addon51ChatSendBtn)
      const sendBtn = document.getElementById('addon51ChatSendBtn');
      if (sendBtn && !sendBtn.dataset.penReplaced) {
        sendBtn.innerHTML = createPenSvg(18, 2.2);
        sendBtn.dataset.penReplaced = '1';
      }
    }
  }

  const obs = new MutationObserver(applyPenIcons);

  function start53() {
    applyPenIcons();
    if (document.body) {
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start53);
  } else {
    start53();
  }
  setInterval(applyPenIcons, 800);
})();
/* === 54. FIX DUAL POLLING CONFLICT (STOP CHAT FLICKERING / DISAPPEARING) === */
(function fixChatPollingConflict54() {
  const DB_URL = typeof FIREBASE_DB_URL !== 'undefined'
    ? FIREBASE_DB_URL
    : ['https:/', 'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app'].join('/');

  const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
  const POLL_MS = 3000;
  const LAST_READ_KEY = 'lifeflow_public_ephemeral_chat_read_';

  let _singletonTimer = null;
  let _profilesMap = {};
  let _lastProfSync = 0;
  let _lastRenderedHash = '';
  let _cachedMsgs = [];

  function isEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normId(id) {
    return String(id || '').trim().toLowerCase();
  }

  function formatTime24(ts) {
    const d = new Date(Number(ts) || Date.now());
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function formatRemain(ts) {
    const en = isEn();
    const leftMs = Math.max(0, Number(ts) + TWO_HOURS_MS - Date.now());
    const mins = Math.ceil(leftMs / 60000);
    if (mins >= 60) {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return en ? `${h}h ${m}m left` : `เหลือ ${h} ชม. ${m} น.`;
    }
    return en ? `${mins}m left` : `เหลือ ${mins} น.`;
  }

  /* --- 1. เคลียร์ Interval เก่าที่ซ้อนกันอยู่ทั้งหมด (เฉพาะที่สร้างก่อนส่วนที่ 54) --- */
  function killOldChatTimers() {
    const maxId = window._addon54SafeTimerBoundary || 0;
    for (let id = 1; id <= maxId; id++) {
      clearInterval(id);
    }
  }

  /* --- 2. ซิงค์โปรไฟล์ทั้งหมด --- */
  async function syncProfiles54() {
    const now = Date.now();
    if (now - _lastProfSync < 15000 && Object.keys(_profilesMap).length > 0) return;
    try {
      const res = await fetch([DB_URL, 'users.json'].join('/'));
      const data = await res.json();
      if (data && typeof data === 'object') {
        _lastProfSync = now;
        const map = {};
        Object.values(data).forEach((u) => {
          if (u && u.id) map[normId(u.id)] = u;
        });
        _profilesMap = map;
      }
    } catch (e) {}
  }

  /* --- 3. ดึงข้อความสาธารณะ + ลบข้อความที่เกิน 2 ชั่วโมง --- */
  async function fetchMessages54() {
    if (typeof currentUser === 'undefined' || !currentUser?.id) return _cachedMsgs;
    await syncProfiles54();

    try {
      const res = await fetch([DB_URL, 'friendRoomChat.json'].join('/'));
      const raw = await res.json();
      if (!raw || typeof raw !== 'object') {
        _cachedMsgs = [];
        updateUnreadDot54();
        return [];
      }

      const now = Date.now();
      const valid = [];

      Object.entries(raw).forEach(([fbKey, msg]) => {
        if (!msg || typeof msg !== 'object') return;
        const ts = Number(msg.timestamp || 0);
        if (!ts || now - ts >= TWO_HOURS_MS) {
          fetch([DB_URL, 'friendRoomChat', fbKey + '.json'].join('/'), { method: 'DELETE' }).catch(() => {});
          return;
        }
        valid.push({ _fbKey: fbKey, ...msg });
      });

      valid.sort((a, b) => Number(a.timestamp || 0) - Number(b.timestamp || 0));
      _cachedMsgs = valid.slice(-100);
      updateUnreadDot54();
      return _cachedMsgs;
    } catch (e) {
      return _cachedMsgs;
    }
  }

  function updateUnreadDot54() {
    const dot = document.getElementById('addon51ChatUnreadDot');
    if (!dot || typeof currentUser === 'undefined' || !currentUser?.id) return;
    const modalOpen = document.getElementById('addon51FriendChatModal')?.style.display === 'flex';
    if (modalOpen) {
      dot.classList.remove('show');
      return;
    }
    const myId = normId(currentUser.id);
    const lastRead = Number(localStorage.getItem(LAST_READ_KEY + myId) || 0);
    const hasNew = _cachedMsgs.some((m) => normId(m.senderId) !== myId && Number(m.timestamp || 0) > lastRead);
    dot.classList.toggle('show', hasNew);
  }

  /* --- 4. เรนเดอร์ข้อความแบบนิ่งสนิท (ไม่เขียนทับซ้ำหากข้อมูลไม่เปลี่ยน) --- */
  async function renderChat54(forceBottom = false) {
    const box = document.getElementById('addon51ChatMessagesBox');
    if (!box || typeof currentUser === 'undefined' || !currentUser?.id) return;

    const en = isEn();
    const myId = normId(currentUser.id);
    const wasAtBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 70;

    const msgs = await fetchMessages54();

    // สร้างแฮชเพื่อตรวจสอบว่ามีข้อความใหม่หรือเวลาเปลี่ยนหรือไม่ (ลดการกระพริบ)
    const currentHash = msgs.map((m) => `${m.id || m._fbKey}:${Math.floor((Number(m.timestamp) + TWO_HOURS_MS - Date.now()) / 60000)}`).join('|') + '|' + (en ? 'en' : 'th');
    if (!forceBottom && currentHash === _lastRenderedHash && box.children.length > 0) {
      return;
    }
    _lastRenderedHash = currentHash;

    if (!msgs.length) {
      box.innerHTML = `
        <div style="text-align:center;padding:40px 18px;color:#94a3b8;font-size:12px;line-height:1.6;">
          <div style="font-weight:800;color:#f8fafc;margin-bottom:4px;">
            ${en ? 'Global 2-Hour Ephemeral Chat' : 'ห้องแชทสาธารณะ (ข้อความหายใน 2 ชม.)'}
          </div>
          <div>
            ${en
              ? 'Everyone can see messages here. Auto-deletes after 2 hours & screenshots are blocked.'
              : 'ทุกคนสามารถเห็นและคุยกันในหน้านี้ได้ ข้อความจะถูกลบอัตโนมัติใน 2 ชั่วโมง และป้องกันการแคปหน้าจอ'}
          </div>
        </div>
      `;
      return;
    }

    box.innerHTML = msgs
      .map((m) => {
        const isMe = normId(m.senderId) === myId;
        const prof = _profilesMap[normId(m.senderId)] || {};
        const name = m.senderName || prof.name || m.senderDisplayId || m.senderId || 'User';
        const avatar = m.senderAvatar || prof.avatar || '';
        const initial = esc(String(name).charAt(0).toUpperCase() || '?');
        const remain = formatRemain(m.timestamp);

        const avatarEl = avatar
          ? `<img src="${esc(avatar)}" style="width:30px;height:30px;border-radius:50%;object-fit:cover;flex-shrink:0;" />`
          : `<div style="width:30px;height:30px;border-radius:50%;background:#1e293b;border:1px solid rgba(56,189,248,0.45);color:#38bdf8;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${initial}</div>`;

        if (isMe) {
          return `
            <div style="display:flex;flex-direction:column;align-items:flex-end;margin-bottom:10px;">
              <div style="max-width:78%;padding:9px 13px;border-radius:18px 18px 4px 18px;
                background:linear-gradient(135deg,#0284c7,#2563eb);color:#ffffff;font-size:13px;line-height:1.4;word-break:break-word;">
                ${esc(m.text)}
              </div>
              <div style="font-size:9px;color:#64748b;margin-top:3px;padding-right:4px;">
                ${esc(formatTime24(m.timestamp))} • ${esc(remain)}
              </div>
            </div>
          `;
        }

        return `
          <div style="display:flex;align-items:flex-end;gap:8px;margin-bottom:10px;">
            ${avatarEl}
            <div style="max-width:76%;">
              <div style="font-size:10px;font-weight:800;color:#38bdf8;margin-bottom:2px;padding-left:4px;">
                ${esc(name)}
              </div>
              <div style="padding:9px 13px;border-radius:18px 18px 18px 4px;
                background:#1e293b;border:1px solid rgba(148,163,184,0.22);color:#f8fafc;font-size:13px;line-height:1.4;word-break:break-word;">
                ${esc(m.text)}
              </div>
              <div style="font-size:9px;color:#64748b;margin-top:3px;padding-left:4px;">
                ${esc(formatTime24(m.timestamp))} • ${esc(remain)}
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    const lastTs = Number(msgs[msgs.length - 1]?.timestamp || Date.now());
    localStorage.setItem(LAST_READ_KEY + myId, String(lastTs));
    updateUnreadDot54();

    if (forceBottom || wasAtBottom) {
      box.scrollTop = box.scrollHeight;
    }
  }

  /* --- 5. Override การเปิดหน้าต่างแชทให้เรียกใช้ตัวเรนเดอร์เดียวเท่านั้น --- */
  const _prevOpen52 = window.openFriendsRealtimeChatModal;
  window.openFriendsRealtimeChatModal = async function() {
    _lastRenderedHash = '';
    if (typeof _prevOpen52 === 'function') {
      await _prevOpen52.apply(this, arguments);
    }
    await renderChat54(true);
  };

  function startSingleCleanLoop() {
    // หยุด Timer ของส่วนที่ 51 และ 52 ที่รันซ้ำซ้อน
    const boundary = setInterval(() => {}, 999999);
    clearInterval(boundary);
    for (let i = Math.max(1, boundary - 15); i < boundary; i++) {
      clearInterval(i);
    }

    if (_singletonTimer) clearInterval(_singletonTimer);
    renderChat54(true);

    _singletonTimer = setInterval(() => {
      if (typeof currentUser === 'undefined' || !currentUser?.id) return;
      if (document.hidden) return;
      const modalOpen = document.getElementById('addon51FriendChatModal')?.style.display === 'flex';
      if (modalOpen) {
        renderChat54(false);
      } else {
        fetchMessages54();
      }
    }, POLL_MS);
  }

  setTimeout(startSingleCleanLoop, 900);
})();
/* === 55. LOCK CHAT CONTAINER AGAINST LEGACY POLLING OVERWRITES === */
(function lockChatContainerAgainstLegacyLoops() {
  const DB_URL = typeof FIREBASE_DB_URL !== 'undefined'
    ? FIREBASE_DB_URL
    : ['https:/', 'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app'].join('/');

  const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
  const POLL_MS = 2500;
  const LAST_READ_KEY = 'lifeflow_public_ephemeral_chat_read_';

  let _profiles55 = {};
  let _lastProfAt55 = 0;
  let _cachedMsgs55 = [];
  let _lastHtml55 = '';
  let _timer55 = null;

  function isEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normId(id) {
    return String(id || '').trim().toLowerCase();
  }

  function formatTime24(ts) {
    const d = new Date(Number(ts) || Date.now());
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function formatRemain(ts) {
    const en = isEn();
    const leftMs = Math.max(0, Number(ts) + TWO_HOURS_MS - Date.now());
    const mins = Math.ceil(leftMs / 60000);
    if (mins >= 60) {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return en ? `${h}h ${m}m left` : `เหลือ ${h} ชม. ${m} น.`;
    }
    return en ? `${mins}m left` : `เหลือ ${mins} น.`;
  }

  /* --- 1. ป้องกันลูปเก่า (ส่วนที่ 51/52/54) ไม่ให้แอบเขียนทับกล่องแชท --- */
  function protectChatBox(box) {
    if (!box || box._addon55Protected) return;
    box._addon55Protected = true;

    const nativeDesc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
    if (!nativeDesc || !nativeDesc.set) return;

    Object.defineProperty(box, 'innerHTML', {
      configurable: true,
      get() {
        return nativeDesc.get.call(this);
      },
      set(val) {
        // อนุญาตเฉพาะเมื่อสั่งเขียนผ่านฟังก์ชันของเรา (_allowWrite55) เท่านั้น
        if (window._allowWrite55) {
          nativeDesc.set.call(this, val);
        }
      }
    });
  }

  function writeSafeHtmlToChatBox(box, html) {
    if (!box) return;
    protectChatBox(box);
    if (html === _lastHtml55) return;
    _lastHtml55 = html;
    window._allowWrite55 = true;
    try {
      box.innerHTML = html;
    } finally {
      window._allowWrite55 = false;
    }
  }

  /* --- 2. ซิงค์โปรไฟล์ทั้งหมด --- */
  async function syncProfiles55() {
    const now = Date.now();
    if (now - _lastProfAt55 < 15000 && Object.keys(_profiles55).length > 0) return;
    try {
      const res = await fetch([DB_URL, 'users.json'].join('/'));
      const data = await res.json();
      if (data && typeof data === 'object') {
        _lastProfAt55 = now;
        const map = {};
        Object.values(data).forEach((u) => {
          if (u && u.id) map[normId(u.id)] = u;
        });
        _profiles55 = map;
      }
    } catch (e) {}
  }

  /* --- 3. ดึงข้อความสาธารณะ + ลบอัตโนมัติเมื่อครบ 2 ชั่วโมง --- */
  async function fetchMessages55() {
    if (typeof currentUser === 'undefined' || !currentUser?.id) return _cachedMsgs55;
    await syncProfiles55();

    try {
      const res = await fetch([DB_URL, 'friendRoomChat.json'].join('/'));
      const raw = await res.json();
      if (!raw || typeof raw !== 'object') {
        _cachedMsgs55 = [];
        updateUnreadDot55();
        return [];
      }

      const now = Date.now();
      const valid = [];

      Object.entries(raw).forEach(([fbKey, msg]) => {
        if (!msg || typeof msg !== 'object') return;
        const ts = Number(msg.timestamp || 0);
        if (!ts || now - ts >= TWO_HOURS_MS) {
          fetch([DB_URL, 'friendRoomChat', fbKey + '.json'].join('/'), { method: 'DELETE' }).catch(() => {});
          return;
        }
        valid.push({ _fbKey: fbKey, ...msg });
      });

      valid.sort((a, b) => Number(a.timestamp || 0) - Number(b.timestamp || 0));
      _cachedMsgs55 = valid.slice(-100);
      updateUnreadDot55();
      return _cachedMsgs55;
    } catch (e) {
      return _cachedMsgs55;
    }
  }

  function updateUnreadDot55() {
    const dot = document.getElementById('addon51ChatUnreadDot');
    if (!dot || typeof currentUser === 'undefined' || !currentUser?.id) return;
    const modalOpen = document.getElementById('addon51FriendChatModal')?.style.display === 'flex';
    if (modalOpen) {
      dot.classList.remove('show');
      return;
    }
    const myId = normId(currentUser.id);
    const lastRead = Number(localStorage.getItem(LAST_READ_KEY + myId) || 0);
    const hasNew = _cachedMsgs55.some((m) => normId(m.senderId) !== myId && Number(m.timestamp || 0) > lastRead);
    dot.classList.toggle('show', hasNew);
  }

  /* --- 4. เรนเดอร์ข้อความลงกล่องแชทอย่างเสถียร --- */
  async function renderChat55(forceScrollBottom = false) {
    const box = document.getElementById('addon51ChatMessagesBox');
    if (!box || typeof currentUser === 'undefined' || !currentUser?.id) return;

    protectChatBox(box);

    const en = isEn();
    const myId = normId(currentUser.id);
    const wasAtBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 75;

    const msgs = await fetchMessages55();

    if (!msgs.length) {
      const emptyHtml = `
        <div style="text-align:center;padding:40px 18px;color:#94a3b8;font-size:12px;line-height:1.6;">
          <div style="font-weight:800;color:#f8fafc;margin-bottom:4px;">
            ${en ? 'Global 2-Hour Ephemeral Chat' : 'ห้องแชทสาธารณะ (ข้อความหายใน 2 ชม.)'}
          </div>
          <div>
            ${en
              ? 'Everyone can see messages here. Auto-deletes after 2 hours & screenshots are blocked.'
              : 'ทุกคนสามารถเห็นและคุยกันในหน้านี้ได้ ข้อความจะถูกลบอัตโนมัติใน 2 ชั่วโมง และป้องกันการแคปหน้าจอ'}
          </div>
        </div>
      `;
      writeSafeHtmlToChatBox(box, emptyHtml);
      return;
    }

    const html = msgs
      .map((m) => {
        const isMe = normId(m.senderId) === myId;
        const prof = _profiles55[normId(m.senderId)] || {};
        const name = m.senderName || prof.name || m.senderDisplayId || m.senderId || 'User';
        const avatar = m.senderAvatar || prof.avatar || '';
        const initial = esc(String(name).charAt(0).toUpperCase() || '?');
        const remain = formatRemain(m.timestamp);

        const avatarEl = avatar
          ? `<img src="${esc(avatar)}" style="width:30px;height:30px;border-radius:50%;object-fit:cover;flex-shrink:0;" />`
          : `<div style="width:30px;height:30px;border-radius:50%;background:#1e293b;border:1px solid rgba(56,189,248,0.45);color:#38bdf8;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${initial}</div>`;

        if (isMe) {
          return `
            <div style="display:flex;flex-direction:column;align-items:flex-end;margin-bottom:10px;">
              <div style="max-width:78%;padding:9px 13px;border-radius:18px 18px 4px 18px;
                background:linear-gradient(135deg,#0284c7,#2563eb);color:#ffffff;font-size:13px;line-height:1.4;word-break:break-word;">
                ${esc(m.text)}
              </div>
              <div style="font-size:9px;color:#64748b;margin-top:3px;padding-right:4px;">
                ${esc(formatTime24(m.timestamp))} • ${esc(remain)}
              </div>
            </div>
          `;
        }

        return `
          <div style="display:flex;align-items:flex-end;gap:8px;margin-bottom:10px;">
            ${avatarEl}
            <div style="max-width:76%;">
              <div style="font-size:10px;font-weight:800;color:#38bdf8;margin-bottom:2px;padding-left:4px;">
                ${esc(name)}
              </div>
              <div style="padding:9px 13px;border-radius:18px 18px 18px 4px;
                background:#1e293b;border:1px solid rgba(148,163,184,0.22);color:#f8fafc;font-size:13px;line-height:1.4;word-break:break-word;">
                ${esc(m.text)}
              </div>
              <div style="font-size:9px;color:#64748b;margin-top:3px;padding-left:4px;">
                ${esc(formatTime24(m.timestamp))} • ${esc(remain)}
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    writeSafeHtmlToChatBox(box, html);

    const lastTs = Number(msgs[msgs.length - 1]?.timestamp || Date.now());
    localStorage.setItem(LAST_READ_KEY + myId, String(lastTs));
    updateUnreadDot55();

    if (forceScrollBottom || wasAtBottom) {
      box.scrollTop = box.scrollHeight;
    }
  }

  /* --- 5. Hook ตอนเปิดหน้าต่างแชทและส่งข้อความใหม่ --- */
  const _prevOpen54 = window.openFriendsRealtimeChatModal;
  window.openFriendsRealtimeChatModal = async function() {
    _lastHtml55 = '';
    if (typeof _prevOpen54 === 'function') {
      await _prevOpen54.apply(this, arguments);
    }
    const box = document.getElementById('addon51ChatMessagesBox');
    protectChatBox(box);
    await renderChat55(true);

    // ผูก submit ของฟอร์มส่งข้อความให้รีเฟรชผ่าน renderChat55 ทันที
    const form = document.getElementById('addon51ChatForm');
    if (form && !form._addon55Hooked) {
      form._addon55Hooked = true;
      form.addEventListener('submit', () => {
        setTimeout(() => renderChat55(true), 350);
        setTimeout(() => renderChat55(true), 900);
      });
    }
  };

  function start55() {
    if (_timer55) clearInterval(_timer55);
    fetchMessages55();
    _timer55 = setInterval(() => {
      if (typeof currentUser === 'undefined' || !currentUser?.id) return;
      if (document.hidden) return;
      const modalOpen = document.getElementById('addon51FriendChatModal')?.style.display === 'flex';
      if (modalOpen) {
        renderChat55(false);
      } else {
        fetchMessages55();
      }
    }, POLL_MS);
  }

  setTimeout(start55, 500);
})();
/* === 56. UNLOCK 0% HP, DEATH STATE, 5-MIN POINT DRAIN & REVIVAL EASY QUEST === */
(function initZeroHpDeathAndRevivalSystem() {
  const DRAIN_INTERVAL_MS = 5 * 60 * 1000; // ลด 1 แต้มทุกๆ 5 นาที
  const TICK_CHECK_MS = 5000; // ตรวจสอบสถานะทุก 5 วินาที
  const REVIVE_HP_PERCENT = 15; // ฟื้นฟูเลือด 15% เมื่อทำเควสคืนชีพสำเร็จ

  let _deathLoopTimer = null;
  let _revivalModalDismissedForDeathAt = 0;

  const REVIVAL_QUEST_POOL = [
    {
      id: 'rev_water',
      thTitle: 'ดื่มน้ำเปล่า 1 แก้วเต็มทันที',
      thDesc: 'ลุกไปดื่มน้ำเปล่า 1 แก้วเพื่อฟื้นฟูร่างกายและสติก่อนกลับมาลุยต่อ',
      enTitle: 'Drink 1 Full Glass of Water',
      enDesc: 'Drink a full glass of water right now to rehydrate and recover.'
    },
    {
      id: 'rev_stretch',
      thTitle: 'ยืดเส้นยืดสายและหายใจลึก 1 นาที',
      thDesc: 'ลุกขึ้นยืนยืดแขนขาและหายใจเข้า-ออกลึกๆ อย่างน้อย 1 นาที',
      enTitle: '1-Minute Stretch & Deep Breathing',
      enDesc: 'Stand up, stretch your arms and legs, and take deep breaths for 1 minute.'
    },
    {
      id: 'rev_desk',
      thTitle: 'จัดโต๊ะอ่านหนังสือ/ทำงานให้เรียบร้อย',
      thDesc: 'เก็บของบนโต๊ะให้เป็นระเบียบพร้อมสำหรับการทำงานหรืออ่านหนังสือต่อ',
      enTitle: 'Tidy Up Your Study/Work Desk',
      enDesc: 'Clear clutter on your desk so you are ready to focus again.'
    },
    {
      id: 'rev_walk',
      thTitle: 'เดินขยับร่างกาย 50 ก้าว',
      thDesc: 'ลุกเดินเปลี่ยนอิริยาบถรอบห้องหรือนอกห้องอย่างน้อย 50 ก้าว',
      enTitle: 'Walk 50 Steps to Reset',
      enDesc: 'Stand up and walk at least 50 steps to reset your energy.'
    },
    {
      id: 'rev_eyes',
      thTitle: 'พักสายตาจากหน้าจอ 60 วินาที',
      thDesc: 'ละสายตาจากหน้าจอมือถือ/คอมพิวเตอร์ มองออกไปไกลๆ เป็นเวลา 60 วินาที',
      enTitle: 'Rest Your Eyes for 60 Seconds',
      enDesc: 'Look away from your screen at a distant object for 60 seconds.'
    }
  ];

  function isEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getSkullSvg(size, color) {
    return (
      '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" ' +
      'stroke="' + color + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
      '<circle cx="9" cy="12" r="1"></circle>' +
      '<circle cx="15" cy="12" r="1"></circle>' +
      '<path d="M8 20v2h8v-2"></path>' +
      '<path d="M12.5 17l-.5-1-.5 1h1z"></path>' +
      '<path d="M16 20a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20"></path>' +
      '</svg>'
    );
  }

  /* --- 1. ปลดล็อกค่า HP ให้ลดลงได้ถึง 0% (ยกเลิกเพดานขั้นต่ำ 50%) --- */
  function readRawHp() {
    if (typeof currentUser === 'undefined' || !currentUser) return 100;
    if (typeof currentUser.hp === 'number' && !Number.isNaN(currentUser.hp)) return currentUser.hp;
    if (typeof currentUser.health === 'number' && !Number.isNaN(currentUser.health)) return currentUser.health;
    return 100;
  }

  function writeExactHp(newVal) {
    if (typeof currentUser === 'undefined' || !currentUser) return 0;
    const clamped = Math.max(0, Math.min(100, Math.round(Number(newVal) || 0)));
    currentUser.hp = clamped;
    if ('health' in currentUser) currentUser.health = clamped;
    return clamped;
  }

  // Override ฟังก์ชันคำนวณ HP เดิมที่มักจะล็อกไว้ที่ 50
  window.calculateDisciplineHp = function() {
    return readRawHp();
  };

  window.damageUserHp = function(amount) {
    if (typeof currentUser === 'undefined' || !currentUser) return 0;
    const loss = Math.abs(Number(amount) || 0);
    const nextHp = writeExactHp(readRawHp() - loss);
    if (typeof saveCurrentUser === 'function') saveCurrentUser();
    evaluateDeathAndDrainState(true);
    if (typeof renderAll === 'function') renderAll();
    return nextHp;
  };

  /* --- 2. จัดการสถานะ "เสียชีวิต (0% HP)" และหัก 1 แต้มทุก 5 นาที --- */
  function pickRandomRevivalQuest() {
    const idx = Math.floor(Math.random() * REVIVAL_QUEST_POOL.length);
    return REVIVAL_QUEST_POOL[idx];
  }

  function evaluateDeathAndDrainState(justDiedTrigger = false) {
    if (typeof currentUser === 'undefined' || !currentUser) return;

    const hp = writeExactHp(readRawHp());
    const now = Date.now();
    const en = isEn();

    if (hp <= 0) {
      let stateChanged = false;

      // เพิ่งตายครั้งแรก -> บันทึกเวลาตายและสุ่มเควสคืนชีพ 1 เควส
      if (!currentUser.isDead || !currentUser.deathState) {
        currentUser.isDead = true;
        currentUser.deathState = {
          diedAt: now,
          lastDrainAt: now,
          quest: pickRandomRevivalQuest()
        };
        stateChanged = true;
        justDiedTrigger = true;
      } else if (!currentUser.deathState.quest) {
        currentUser.deathState.quest = pickRandomRevivalQuest();
        stateChanged = true;
      }

      // คำนวณการหัก 1 แต้มทุกๆ 5 นาทีที่ผ่านไป
      const lastDrain = Number(currentUser.deathState.lastDrainAt || currentUser.deathState.diedAt || now);
      const elapsed = now - lastDrain;
      if (elapsed >= DRAIN_INTERVAL_MS) {
        const ticks = Math.floor(elapsed / DRAIN_INTERVAL_MS);
        const curPts = Number(currentUser.points || 0);
        currentUser.points = curPts - ticks;
        currentUser.deathState.lastDrainAt = lastDrain + ticks * DRAIN_INTERVAL_MS;
        stateChanged = true;

        if (typeof window.showIosInAppBanner === 'function') {
          window.showIosInAppBanner(
            en
              ? `Character is DEAD: -${ticks} pts drained (1 pt every 5 mins until revived).`
              : `ตัวละครเสียชีวิต: หัก -${ticks} แต้ม (ลด 1 แต้มทุก 5 นาทีจนกว่าจะคืนชีพ)`,
            'error'
          );
        }
      }

      if (stateChanged && typeof saveCurrentUser === 'function') {
        saveCurrentUser();
      }

      updateCompanionDeathUi();

      // เด้งหน้าต่างเควสสุ่มเพื่อคืนชีพทันทีเมื่อตาย (หรือยังไม่เคยปิดสำหรับรอบการตายนี้)
      if (justDiedTrigger || _revivalModalDismissedForDeathAt !== currentUser.deathState.diedAt) {
        openRevivalQuestModal();
      }
    } else {
      // กรณีเลือด > 0% แล้ว -> ล้างสถานะเสียชีวิต
      if (currentUser.isDead || currentUser.deathState) {
        currentUser.isDead = false;
        delete currentUser.deathState;
        if (typeof saveCurrentUser === 'function') saveCurrentUser();
      }
      const modal = document.getElementById('addon56RevivalModal');
      if (modal) modal.style.display = 'none';
      updateCompanionDeathUi();
    }
  }

  /* --- 3. ปรับหน้าต่างตัวละครคู่ใจ (Companion Box) ให้แสดงสถานะ "ตาย" --- */
  function injectDeathStyles() {
    if (document.getElementById('addon56-death-styles')) return;
    const style = document.createElement('style');
    style.id = 'addon56-death-styles';
    style.textContent = `
      .addon56-dead-sprite {
        filter: grayscale(100%) brightness(0.45) contrast(1.2) !important;
        transform: rotate(-90deg) scale(0.92) !important;
        transition: all 0.35s ease !important;
      }
      .addon56-dead-badge {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 9px;
        border-radius: 999px;
        background: rgba(239, 68, 68, 0.22);
        border: 1px solid #ef4444;
        color: #fca5a5;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
      }
    `;
    document.head.appendChild(style);
  }

  function updateCompanionDeathUi() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    injectDeathStyles();

    const en = isEn();
    const hp = readRawHp();
    const isDead = hp <= 0 || Boolean(currentUser.isDead);

    // ค้นหากล่องตัวละครคู่ใจจากข้อความ "หลอดเลือดวินัย (HP)" หรือ "ตัวละครคู่ใจ"
    const companionBox = Array.from(document.querySelectorAll('div')).find((el) => {
      const txt = el.textContent || '';
      return (txt.includes('ตัวละครคู่ใจ') || txt.includes('Companion')) && txt.includes('HP:');
    });

    if (!companionBox) return;

    // 1) ปรับตัวเลขและหลอด HP ให้แสดง 0% ได้จริง (แก้ที่ส่วนอื่นอาจแสดงค้างที่ 50%)
    const hpTextEl = Array.from(companionBox.querySelectorAll('div, span')).find((el) => {
      if (el.children.length > 0) return false;
      const t = (el.textContent || '').trim();
      return /^HP:\s*\d+\s*\/\s*100/.test(t);
    });
    if (hpTextEl) {
      hpTextEl.textContent = `HP: ${hp} / 100 (${hp}%)`;
      hpTextEl.style.color = isDead ? '#ef4444' : '';
    }

    // 2) อัปเดตแถบสีของหลอด HP ให้เหลือ 0% เมื่อตาย
    const hpFillBar = Array.from(companionBox.querySelectorAll('div')).find((el) => {
      const st = el.getAttribute('style') || '';
      return st.includes('width:') && (st.includes('#10b981') || st.includes('#ef4444') || st.includes('#f59e0b') || st.includes('emerald') || st.includes('green'));
    });
    if (hpFillBar && isDead) {
      hpFillBar.style.width = '0%';
      hpFillBar.style.background = '#ef4444';
    }

    // 3) เปลี่ยนป้ายสถานะด้านขวา (เช่น "พร้อมลุย" / "บาดเจ็บ") เป็น "ตาย (DEAD)" พร้อมปุ่มกดทำเควสคืนชีพ
    const statusLabelEl = Array.from(companionBox.querySelectorAll('div, span')).find((el) => {
      if (el.children.length > 0) return false;
      const t = (el.textContent || '').trim();
      return ['พร้อมลุย', 'บาดเจ็บ', 'สาหัส', 'วิกฤต', 'Ready', 'Injured', 'Critical', 'ตาย', 'DEAD'].includes(t)
        || el.classList.contains('addon56-dead-badge');
    });

    const spriteImg = companionBox.querySelector('img');

    if (isDead) {
      if (spriteImg) spriteImg.classList.add('addon56-dead-sprite');
      if (statusLabelEl) {
        statusLabelEl.className = 'addon56-dead-badge';
        statusLabelEl.innerHTML = getSkullSvg(12, '#fca5a5') + (en ? ' DEAD (Revive)' : ' ตาย (กดคืนชีพ)');
        statusLabelEl.onclick = () => openRevivalQuestModal(true);
      }

      // แสดงแถบแจ้งเตือนในกล่องตัวละครว่ากำลังโดนลด 1 แต้มทุก 5 นาที
      let drainBanner = document.getElementById('addon56CompanionDrainBanner');
      if (!drainBanner) {
        drainBanner = document.createElement('div');
        drainBanner.id = 'addon56CompanionDrainBanner';
        drainBanner.style.cssText =
          'margin-top:8px;padding:8px 10px;border-radius:10px;border:1px solid rgba(239,68,68,0.5);' +
          'background:rgba(239,68,68,0.14);color:#fca5a5;font-size:11px;font-weight:700;' +
          'display:flex;justify-content:space-between;align-items:center;gap:8px;';
        companionBox.appendChild(drainBanner);
      }
      drainBanner.innerHTML = `
        <span>${en ? 'Character Dead: -1 pt every 5 mins' : 'ตัวละครเสียชีวิต: ลด 1 แต้มทุก 5 นาที'}</span>
        <button type="button" onclick="window.openRevivalQuestModal(true)"
          style="padding:4px 9px;border-radius:8px;border:none;background:#ef4444;color:#fff;font-size:11px;font-weight:800;cursor:pointer;white-space:nowrap;">
          ${en ? 'Revive Quest' : 'ทำเควสคืนชีพ'}
        </button>
      `;
    } else {
      if (spriteImg) spriteImg.classList.remove('addon56-dead-sprite');
      const drainBanner = document.getElementById('addon56CompanionDrainBanner');
      if (drainBanner) drainBanner.remove();
    }
  }

  /* --- 4. Modal เควสสุ่มแบบง่าย เพื่อคืนชีพและเพิ่มเลือด 15% --- */
  window.openRevivalQuestModal = function(forceShow = false) {
    if (typeof currentUser === 'undefined' || !currentUser || !currentUser.isDead) return;
    if (!forceShow && document.getElementById('addon56RevivalModal')?.style.display === 'flex') return;

    const en = isEn();
    const dState = currentUser.deathState || { diedAt: Date.now(), lastDrainAt: Date.now(), quest: pickRandomRevivalQuest() };
    const q = dState.quest || pickRandomRevivalQuest();

    const lastDrain = Number(dState.lastDrainAt || dState.diedAt || Date.now());
    const nextDrainSec = Math.max(1, Math.ceil((lastDrain + DRAIN_INTERVAL_MS - Date.now()) / 1000));
    const remMin = Math.floor(nextDrainSec / 60);
    const remSec = String(nextDrainSec % 60).padStart(2, '0');

    let modal = document.getElementById('addon56RevivalModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'addon56RevivalModal';
      modal.style.cssText =
        'position:fixed;inset:0;z-index:10090;background:rgba(2,6,23,0.86);backdrop-filter:blur(6px);' +
        'display:flex;align-items:center;justify-content:center;padding:16px;';
      document.body.appendChild(modal);
    }

    modal.innerHTML = `
      <div style="width:100%;max-width:410px;border-radius:18px;padding:18px;
        background:#111827;border:1px solid rgba(239,68,68,0.55);color:#f8fafc;box-shadow:0 12px 36px rgba(0,0,0,0.6);">
        
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
          <div style="display:flex;align-items:center;gap:8px;">
            <div style="width:34px;height:34px;border-radius:10px;background:rgba(239,68,68,0.2);
              display:flex;align-items:center;justify-content:center;">
              ${getSkullSvg(20, '#f87171')}
            </div>
            <div>
              <div style="font-size:15px;font-weight:800;color:#f87171;">
                ${en ? 'Character Died (0% HP)' : 'ตัวละครเสียชีวิต (HP 0%)'}
              </div>
              <div style="font-size:11px;color:#fca5a5;">
                ${en ? `Draining -1 pt in ${remMin}:${remSec}` : `กำลังจะหัก -1 แต้มในอีก ${remMin}:${remSec} นาที`}
              </div>
            </div>
          </div>
          <button type="button" id="addon56MinimizeReviveBtn"
            style="padding:5px 9px;border-radius:8px;border:1px solid rgba(148,163,184,0.3);background:#1e293b;color:#94a3b8;font-size:11px;cursor:pointer;">
            ${en ? 'Hide' : 'ซ่อน'}
          </button>
        </div>

        <div style="padding:12px;border-radius:13px;background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.38);margin-bottom:12px;">
          <div style="font-size:10px;font-weight:800;color:#34d399;letter-spacing:0.4px;margin-bottom:4px;">
            ${en ? 'EASY REVIVAL QUEST (+15% HP)' : 'เควสสุ่มระดับง่ายเพื่อคืนชีพ (+15% HP)'}
          </div>
          <div style="font-size:14px;font-weight:800;color:#f8fafc;margin-bottom:4px;">
            ${esc(en ? q.enTitle : q.thTitle)}
          </div>
          <div style="font-size:12px;color:#cbd5e1;line-height:1.45;">
            ${esc(en ? q.enDesc : q.thDesc)}
          </div>
        </div>

        <div style="margin-bottom:12px;">
          <label style="display:block;font-size:11px;font-weight:700;color:#94a3b8;margin-bottom:5px;">
            ${en ? 'Short confirmation note (min 5 chars):' : 'พิมพ์ยืนยันการทำเควสสั้นๆ (อย่างน้อย 5 ตัวอักษร):'}
          </label>
          <input id="addon56ReviveProofInput" type="text"
            placeholder="${en ? 'e.g. Done drinking water' : 'เช่น ทำเสร็จเรียบร้อยแล้ว'}"
            style="width:100%;box-sizing:border-box;min-height:40px;padding:8px 12px;border-radius:10px;
            border:1px solid rgba(148,163,184,0.3);background:#0f172a;color:#f8fafc;font-size:13px;" />
        </div>

        <button type="button" id="addon56CompleteReviveBtn"
          style="width:100%;min-height:44px;border:none;border-radius:12px;
          background:linear-gradient(135deg,#059669,#10b981);color:#ffffff;font-size:14px;font-weight:800;cursor:pointer;">
          ${en ? 'Complete Quest & Revive (+15% HP)' : 'ยืนยันทำเควสสำเร็จ & คืนชีพ (+15% HP)'}
        </button>
      </div>
    `;

    modal.style.display = 'flex';

    document.getElementById('addon56MinimizeReviveBtn')?.addEventListener('click', () => {
      _revivalModalDismissedForDeathAt = dState.diedAt;
      modal.style.display = 'none';
    });

    document.getElementById('addon56CompleteReviveBtn')?.addEventListener('click', () => {
      const note = String(document.getElementById('addon56ReviveProofInput')?.value || '').trim();
      if (note.length < 5) {
        alert(en ? 'Please enter at least 5 characters to confirm.' : 'กรุณาพิมพ์ยืนยันอย่างน้อย 5 ตัวอักษร');
        return;
      }

      // ฟื้นฟูเลือดเป็น 15% และหยุดการหักแต้มทันที
      writeExactHp(REVIVE_HP_PERCENT);
      currentUser.isDead = false;
      delete currentUser.deathState;

      if (typeof saveCurrentUser === 'function') saveCurrentUser();
      modal.style.display = 'none';
      if (typeof renderAll === 'function') renderAll();
      updateCompanionDeathUi();

      if (typeof window.showIosInAppBanner === 'function') {
        window.showIosInAppBanner(
          en
            ? 'Character Revived with 15% HP! Point drain stopped.'
            : 'คืนชีพสำเร็จ! ฟื้นฟูเลือด 15% และหยุดการลดแต้มแล้ว',
          'success'
        );
      }
    });
  };

  /* --- 5. Hook ปุ่ม "ทดลองเจ็บ" และฟังก์ชัน renderAll / bootApp --- */
  function bindTestHurtButtonHook() {
    const hurtBtn = Array.from(document.querySelectorAll('button')).find((b) => {
      const t = (b.textContent || '').trim();
      return t.includes('ทดลองเจ็บ') || t.includes('Test Hurt');
    });
    if (hurtBtn && !hurtBtn.dataset.addon56Bound) {
      hurtBtn.dataset.addon56Bound = '1';
      hurtBtn.addEventListener('click', () => {
        setTimeout(() => {
          // ลดทีละ 25% ต่อการกด 1 ครั้ง เพื่อให้กดทดสอบลดลงถึง 0% ได้จริง
          const cur = readRawHp();
          if (cur >= 50 && cur - 25 < 50) {
            writeExactHp(cur - 25);
            if (typeof saveCurrentUser === 'function') saveCurrentUser();
          }
          evaluateDeathAndDrainState(false);
        }, 60);
      });
    }
  }

  const _prevRenderAll56 = window.renderAll;
  window.renderAll = function() {
    if (typeof currentUser !== 'undefined' && currentUser) {
      writeExactHp(readRawHp());
    }
    const res = typeof _prevRenderAll56 === 'function' ? _prevRenderAll56.apply(this, arguments) : undefined;
    bindTestHurtButtonHook();
    updateCompanionDeathUi();
    return res;
  };

  function start56() {
    if (_deathLoopTimer) clearInterval(_deathLoopTimer);
    bindTestHurtButtonHook();
    evaluateDeathAndDrainState(false);

    _deathLoopTimer = setInterval(() => {
      if (typeof currentUser === 'undefined' || !currentUser) return;
      bindTestHurtButtonHook();
      evaluateDeathAndDrainState(false);
    }, TICK_CHECK_MS);
  }

  const _prevBootApp56 = window.bootApp;
  window.bootApp = function(user) {
    const res = typeof _prevBootApp56 === 'function' ? _prevBootApp56.apply(this, arguments) : undefined;
    setTimeout(start56, 350);
    return res;
  };

  if (typeof currentUser !== 'undefined' && currentUser?.id) {
    setTimeout(start56, 350);
  }
})();
/* === 57. ADMIN MODE (admin1 & adminnam) & COMPREHENSIVE BUG FIXES === */
(function initAdminModeAndBugFixes57() {
  const DB_URL = typeof FIREBASE_DB_URL !== 'undefined'
    ? FIREBASE_DB_URL
    : ['https:/', 'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app'].join('/');

  const ADMIN_ACCOUNTS = {
    admin1: { id: 'admin1', pass: 'admin1', name: 'Admin 1 (ผู้ดูแลระบบ)' },
    adminnam: { id: 'adminnam', pass: 'adminnam', name: 'Admin Nam (ผู้ดูแลระบบ)' }
  };

  const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
  const LAST_READ_KEY = 'lifeflow_public_ephemeral_chat_read_';

  let _cleanChatTimer57 = null;
  let _cleanWorkTimer57 = null;
  let _profiles57 = {};
  let _lastProfSync57 = 0;
  let _cachedMsgs57 = [];
  let _lastChatHtml57 = '';

  function isEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normId(id) {
    return String(id || '').trim().toLowerCase();
  }

  function isAdminUser(userObj) {
    const u = userObj || (typeof currentUser !== 'undefined' ? currentUser : null);
    if (!u || !u.id) return false;
    const uid = normId(u.id);
    return uid === 'admin1' || uid === 'adminnam' || Boolean(u.isAdmin);
  }

  function getTodayLocalIso() {
    if (typeof window.todayStr === 'function') return window.todayStr(0);
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getTodayDayKey() {
    const keys = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return keys[new Date().getDay()] || 'Mon';
  }

  /* ==========================================================================
     1. หยุดลูปหักแต้มข้ามวันรัวๆ (อัปเดต lastLoginDate & lastPenaltyDate เสมอ)
     ========================================================================== */
  function normalizeUserDates(u) {
    if (!u || typeof u !== 'object') return;
    const today = getTodayLocalIso();
    u.lastLoginDate = today;
    u.lastPenaltyDate = today;
  }

  // Override processDailyCheckInAndPenalties เพื่อป้องกัน Popup "คุณหายไป X วัน!" เด้งซ้ำวนลูป
  const _prevDailyCheckIn57 = window.processDailyCheckInAndPenalties;
  window.processDailyCheckInAndPenalties = function() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    const today = getTodayLocalIso();
    const guardKey = `lifeflow_daily_checked_${normId(currentUser.id)}_${today}`;

    // หากวันนี้ประมวลผลไปแล้ว หรือเป็นแอดมิน -> อัปเดตวันที่เป็นปัจจุบันและข้ามการเด้งซ้ำ
    if (sessionStorage.getItem(guardKey) === '1' || isAdminUser(currentUser)) {
      normalizeUserDates(currentUser);
      if (typeof saveCurrentUser === 'function') saveCurrentUser();
      return;
    }

    sessionStorage.setItem(guardKey, '1');
    const res = typeof _prevDailyCheckIn57 === 'function'
      ? _prevDailyCheckIn57.apply(this, arguments)
      : undefined;

    normalizeUserDates(currentUser);
    if (typeof saveCurrentUser === 'function') saveCurrentUser();
    return res;
  };

  // Override syncCloudSocialState ไม่ให้ดึงวันที่เก่าจาก Cloud มาทับจนลูปหักแต้มทำงานซ้ำ
  const _prevSyncCloud57 = window.syncCloudSocialState;
  window.syncCloudSocialState = async function() {
    const res = typeof _prevSyncCloud57 === 'function'
      ? await _prevSyncCloud57.apply(this, arguments)
      : undefined;
    if (typeof currentUser !== 'undefined' && currentUser) {
      normalizeUserDates(currentUser);
    }
    return res;
  };

  /* ==========================================================================
     2. ระบบบัญชีแอดมินเฉพาะกิจ (admin1 / adminnam) & ซ่อนปุ่มทดลองจากผู้ใช้ทั่วไป
     ========================================================================== */
  function createDefaultAdminProfile(adminDef) {
    const today = getTodayLocalIso();
    return {
      id: adminDef.id,
      pass: adminDef.pass,
      name: adminDef.name,
      isAdmin: true,
      points: 999,
      hp: 100,
      lastLoginDate: today,
      lastPenaltyDate: today,
      inv: { skip: 99, freeze: 99 },
      customRewards: [],
      exam: null,
      memo: 'Admin Control Account',
      items: [],
      cloudFriends: [],
      friendRequests: [],
      sentRequests: [],
      settings: { lang: 'th', theme: 'red', pause: false, roast: 'sarcastic', sound: true, apiKey: '' }
    };
  }

  // Override handleAuth เพื่อรองรับการล็อกอิน admin1 และ adminnam ทันที
  const _prevHandleAuth57 = window.handleAuth;
  window.handleAuth = async function(e) {
    const idInp = document.getElementById('authId');
    const passInp = document.getElementById('authPass');
    const rawId = normId(idInp?.value);
    const rawPass = String(passInp?.value || '').trim();

    if (ADMIN_ACCOUNTS[rawId] && authMode === 'login') {
      e.preventDefault();
      const adminDef = ADMIN_ACCOUNTS[rawId];
      if (rawPass !== adminDef.pass) {
        alert('รหัสผ่านแอดมินไม่ถูกต้อง');
        return;
      }

      const btn = document.getElementById('authSubmitBtn');
      const origText = btn ? btn.textContent : 'เข้าสู่ระบบ';
      if (btn) {
        btn.textContent = 'กำลังเข้าสู่ระบบแอดมิน...';
        btn.disabled = true;
      }

      try {
        const users = typeof getUsers === 'function' ? getUsers() : {};
        let adminUser = users[adminDef.id];

        try {
          const res = await fetch(`${FIREBASE_DB_URL}/users/${adminDef.id}.json`);
          const cloudAdmin = await res.json();
          if (cloudAdmin && cloudAdmin.id) {
            adminUser = cloudAdmin;
          }
        } catch (err) {}

        if (!adminUser) {
          adminUser = createDefaultAdminProfile(adminDef);
        }

        adminUser.isAdmin = true;
        adminUser.pass = adminDef.pass;
        normalizeUserDates(adminUser);

        users[adminDef.id] = adminUser;
        if (typeof saveUsers === 'function') saveUsers(users);
        localStorage.setItem(SESSION_KEY, adminDef.id);

        if (typeof bootApp === 'function') bootApp(adminUser);
        if (typeof saveCurrentUser === 'function') saveCurrentUser();
      } finally {
        if (btn) {
          btn.textContent = origText;
          btn.disabled = false;
        }
      }
      return;
    }

    const res = typeof _prevHandleAuth57 === 'function'
      ? await _prevHandleAuth57.apply(this, arguments)
      : undefined;

    if (typeof currentUser !== 'undefined' && currentUser) {
      normalizeUserDates(currentUser);
    }
    return res;
  };

  /* --- ซ่อนปุ่มทดลองจากผู้ใช้ทั่วไป 100% + แสดงปุ่ม ADMIN เฉพาะ admin1 / adminnam --- */
  function injectGlobalStyles57() {
    if (document.getElementById('addon57-global-styles')) return;
    const style = document.createElement('style');
    style.id = 'addon57-global-styles';
    style.textContent = `
      /* ยกตำแหน่งปุ่ม TH -> EN ให้พ้นแถบเมนูด้านล่าง */
      #addonLangSwitchPill,
      #addonLangToggleBtn,
      button[onclick*="toggleAddonForceLang"] {
        bottom: calc(74px + env(safe-area-inset-bottom, 0px)) !important;
      }

      /* บังคับกล่องตัวละครคู่ใจให้อยู่ในตำแหน่งปกติใต้โปรไฟล์ เลื่อนตามหน้าจอ ไม่ลอยทับเนื้อหา */
      #addonRpgCompanionBox {
        position: static !important;
        top: auto !important;
        bottom: auto !important;
        left: auto !important;
        right: auto !important;
        transform: none !important;
        z-index: 1 !important;
        margin: 10px 0 12px 0 !important;
        width: 100% !important;
        box-sizing: border-box !important;
      }

      /* ซ่อนปุ่มทดลองและกู้คืนตารางจากผู้ใช้ทั่วไปเมื่อไม่ใช่แอดมิน */
      body:not(.is-admin-mode) .rpg-test-hurt-btn,
      body:not(.is-admin-mode) #lfGuard32RecoveryBtn,
      body:not(.is-admin-mode) #addon57AdminTopBtn,
      body:not(.is-admin-mode) #addon57AdminModal {
        display: none !important;
        visibility: hidden !important;
        pointer-events: none !important;
      }
    `;
    document.head.appendChild(style);
  }

  function enforceAdminVisibilityAndPositioning() {
    injectGlobalStyles57();
    const admin = isAdminUser();
    document.body.classList.toggle('is-admin-mode', admin);

    // 1) จัดการปุ่มทดลองเจ็บ และปุ่มกู้คืนตารางเรียน
    document.querySelectorAll('.rpg-test-hurt-btn, #lfGuard32RecoveryBtn').forEach((el) => {
      if (admin) {
        el.style.removeProperty('display');
      } else {
        el.style.setProperty('display', 'none', 'important');
      }
    });

    // ซ่อนปุ่มที่ข้อความระบุว่า "ทดลองเจ็บ" หรือ "กู้คืนตารางเรียน" สำหรับผู้ใช้ทั่วไป
    document.querySelectorAll('button').forEach((btn) => {
      if (btn.closest('#addon57AdminModal')) return;
      const t = (btn.textContent || '').trim();
      if (t.includes('ทดลองเจ็บ') || t.includes('กู้คืนตารางเรียน')) {
        if (admin) {
          btn.style.removeProperty('display');
        } else {
          btn.style.setProperty('display', 'none', 'important');
        }
      }
    });

    // 2) ปุ่ม 🛠️ ADMIN มุมบนขวา
    const existingAdminBtn = document.getElementById('addon57AdminTopBtn');
    if (!admin) {
      if (existingAdminBtn) existingAdminBtn.remove();
      const adminModal = document.getElementById('addon57AdminModal');
      if (adminModal) adminModal.style.display = 'none';
    } else if (!existingAdminBtn) {
      const userMenu = document.getElementById('userMenu');
      const topRightWrap = userMenu?.parentElement?.parentElement || document.querySelector('.topbar .container');
      if (topRightWrap) {
        const adminBtn = document.createElement('button');
        adminBtn.id = 'addon57AdminTopBtn';
        adminBtn.type = 'button';
        adminBtn.className = 'btn btn-sm';
        adminBtn.style.cssText =
          'background:linear-gradient(135deg,#dc2626,#991b1b);border:1px solid #f87171;' +
          'color:#ffffff;font-weight:800;font-size:11px;padding:7px 10px;border-radius:9px;' +
          'box-shadow:0 2px 10px rgba(220,38,38,0.45);white-space:nowrap;';
        adminBtn.textContent = '🛠️ ADMIN';
        adminBtn.onclick = () => window.openAdminControlModal();

        const friendBtn = document.getElementById('topRightFriendsBtn');
        if (friendBtn && friendBtn.parentNode) {
          friendBtn.parentNode.insertBefore(adminBtn, friendBtn);
        } else {
          topRightWrap.appendChild(adminBtn);
        }
      }
    }

    // 3) จัดตำแหน่ง #addonRpgCompanionBox ให้วางต่อท้าย Profile Status Bar ตามปกติ
    const companionBox = document.getElementById('addonRpgCompanionBox');
    const profHpBar = document.getElementById('profHpFill');
    const profileCard = profHpBar ? profHpBar.closest('.card') : null;
    if (companionBox) {
      companionBox.style.position = 'static';
      if (profileCard && profileCard.parentNode && companionBox.previousElementSibling !== profileCard) {
        profileCard.insertAdjacentElement('afterend', companionBox);
      }
    }

    // 4) ยกตำแหน่งปุ่มสลับภาษา #addonLangSwitchPill ให้พ้นแถบด้านล่าง
    const langPill = document.getElementById('addonLangSwitchPill') || document.getElementById('addonLangToggleBtn');
    if (langPill) {
      const chatModalOpen = document.getElementById('addon51FriendChatModal')?.style.display === 'flex';
      if (!chatModalOpen) {
        langPill.style.bottom = 'calc(74px + env(safe-area-inset-bottom, 0px))';
      }
    }
  }

  /* ==========================================================================
     3. หน้าต่างควบคุมพิเศษสำหรับแอดมิน (Admin Control Panel Modal)
     ========================================================================== */
  window.openAdminControlModal = function() {
    if (!isAdminUser()) return;

    let modal = document.getElementById('addon57AdminModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'addon57AdminModal';
      modal.style.cssText =
        'position:fixed;inset:0;z-index:10100;background:rgba(2,6,23,0.85);backdrop-filter:blur(6px);' +
        'display:flex;align-items:center;justify-content:center;padding:14px;';
      modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.style.display = 'none';
      });
      document.body.appendChild(modal);
    }

    const curHp = Number(currentUser?.hp ?? 100);
    const curPts = Number(currentUser?.points ?? 0);

    modal.innerHTML = `
      <div style="width:100%;max-width:440px;max-height:88dvh;overflow-y:auto;border-radius:18px;padding:16px;
        background:#0f172a;border:1.5px solid #ef4444;color:#f8fafc;box-shadow:0 16px 40px rgba(0,0,0,0.8);">
        
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid #1e293b;">
          <div>
            <div style="font-size:16px;font-weight:800;color:#f87171;">🛠️ ADMIN CONTROL PANEL</div>
            <div style="font-size:11px;color:#94a3b8;">บัญชี: <b>${esc(currentUser.id)}</b> • HP: <b>${curHp}%</b> • แต้ม: <b>${curPts} pts</b></div>
          </div>
          <button type="button" onclick="document.getElementById('addon57AdminModal').style.display='none'"
            style="padding:6px 11px;border-radius:9px;border:1px solid #334155;background:#1e293b;color:#fff;font-weight:800;cursor:pointer;">✕</button>
        </div>

        <!-- 1. ควบคุม HP -->
        <div style="background:#020617;border:1px solid #1e293b;border-radius:12px;padding:11px;margin-bottom:10px;">
          <div style="font-size:12px;font-weight:800;color:#38bdf8;margin-bottom:8px;">❤️ ควบคุมหลอดเลือด (HP Control)</div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">
            <button type="button" onclick="window.adminActionHp(-35)" class="btn btn-sm" style="background:rgba(245,158,11,0.18);border-color:#f59e0b;color:#fcd34d;">ลด HP -35%</button>
            <button type="button" onclick="window.adminActionHp('kill')" class="btn btn-danger btn-sm">ตายทันที (0%)</button>
            <button type="button" onclick="window.adminActionHp('full')" class="btn btn-ok btn-sm">เลือดเต็ม 100%</button>
          </div>
        </div>

        <!-- 2. ควบคุมแต้มสะสม -->
        <div style="background:#020617;border:1px solid #1e293b;border-radius:12px;padding:11px;margin-bottom:10px;">
          <div style="font-size:12px;font-weight:800;color:#34d399;margin-bottom:8px;">💎 ควบคุมแต้มสะสม (Points Control)</div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">
            <button type="button" onclick="window.adminActionPoints('add200')" class="btn btn-ok btn-sm">เพิ่ม +200 แต้ม</button>
            <button type="button" onclick="window.adminActionPoints('zero')" class="btn btn-sm" style="border-color:#64748b;color:#cbd5e1;">รีเซ็ต 0 แต้ม</button>
            <button type="button" onclick="window.adminActionPoints('neg20')" class="btn btn-danger btn-sm">ติดลบ -20 แต้ม</button>
          </div>
        </div>

        <!-- 3. ควบคุม Daily Quest -->
        <div style="background:#020617;border:1px solid #1e293b;border-radius:12px;padding:11px;margin-bottom:10px;">
          <div style="font-size:12px;font-weight:800;color:#c084fc;margin-bottom:8px;">📜 ควบคุม Daily Quest</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <button type="button" onclick="window.adminRerollDailyQuest()" class="btn btn-sm" style="background:rgba(168,85,247,0.18);border-color:#a855f7;color:#e9d5ff;">🎲 สุ่มเควสใหม่ทันที</button>
            <button type="button" onclick="window.adminSkipQuestTimer()" class="btn btn-sm" style="background:rgba(14,165,233,0.18);border-color:#38bdf8;color:#7dd3fc;">⏩ ข้ามเวลาเป็น 00:00:00</button>
          </div>
        </div>

        <!-- 4. เครื่องมือทดสอบระบบ -->
        <div style="background:#020617;border:1px solid #1e293b;border-radius:12px;padding:11px;">
          <div style="font-size:12px;font-weight:800;color:#fbbf24;margin-bottom:8px;">🧰 เครื่องมือทดสอบระบบ (System Tools)</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <button type="button" onclick="window.adminTestAlertSound()" class="btn btn-sm">🔊 ทดสอบเสียงแจ้งเตือน</button>
            <button type="button" onclick="window.adminToggleShameBanner()" class="btn btn-sm">🚨 เปิด/ปิดป้ายประจาน</button>
            <button type="button" onclick="window.adminRecoverSchedule()" class="btn btn-sm">📅 กู้คืนตารางเรียน</button>
            <button type="button" onclick="window.adminClearPublicChat()" class="btn btn-danger btn-sm">🗑️ ล้างห้องแชทสาธารณะ</button>
          </div>
        </div>
      </div>
    `;
    modal.style.display = 'flex';
  };

  window.adminActionHp = function(mode) {
    if (!isAdminUser() || !currentUser) return;
    if (mode === 'kill') {
      if (typeof window.damageUserHp === 'function') {
        window.damageUserHp(100);
      } else {
        currentUser.hp = 0;
        if ('health' in currentUser) currentUser.health = 0;
        if (typeof saveCurrentUser === 'function') saveCurrentUser();
        if (typeof renderAll === 'function') renderAll();
      }
      document.getElementById('addon57AdminModal').style.display = 'none';
      return;
    }

    if (mode === 'full') {
      currentUser.hp = 100;
      if ('health' in currentUser) currentUser.health = 100;
      currentUser.isDead = false;
      delete currentUser.deathState;
    } else {
      const next = Math.max(0, Math.min(100, Number(currentUser.hp || 0) + Number(mode)));
      currentUser.hp = next;
      if ('health' in currentUser) currentUser.health = next;
      if (next === 0 && typeof window.damageUserHp === 'function') {
        window.damageUserHp(0);
      }
    }
    if (typeof saveCurrentUser === 'function') saveCurrentUser();
    if (typeof renderAll === 'function') renderAll();
    window.openAdminControlModal();
  };

  window.adminActionPoints = function(mode) {
    if (!isAdminUser() || !currentUser) return;
    if (mode === 'add200') currentUser.points = Number(currentUser.points || 0) + 200;
    else if (mode === 'zero') currentUser.points = 0;
    else if (mode === 'neg20') currentUser.points = -20;

    if (typeof saveCurrentUser === 'function') saveCurrentUser();
    if (typeof renderAll === 'function') renderAll();
    window.openAdminControlModal();
  };

  window.adminRerollDailyQuest = function() {
    if (!isAdminUser() || !currentUser) return;
    // ล้างสถานะเควสรายวันเดิมเพื่อให้ระบบสุ่มชุดใหม่ทันที
    delete currentUser.dailyQuestState;
    delete currentUser.rpgDailyQuest;
    delete currentUser.dailyQuests;
    Object.keys(localStorage).forEach((k) => {
      if (k.includes('daily_quest') || k.includes('rpgQuest')) localStorage.removeItem(k);
    });
    if (typeof saveCurrentUser === 'function') saveCurrentUser();
    if (typeof renderAll === 'function') renderAll();

    document.getElementById('addon57AdminModal').style.display = 'none';
    const qBtn = document.getElementById('topRightQuestBtn');
    if (qBtn) qBtn.click();
    else alert('รีเซ็ตและสุ่ม Daily Quest ใหม่เรียบร้อย!');
  };

  window.adminSkipQuestTimer = function() {
    if (!isAdminUser() || !currentUser) return;
    const pastTs = Date.now() - 86400000;
    [currentUser.dailyQuestState, currentUser.rpgDailyQuest, currentUser.activeQuest].forEach((qObj) => {
      if (qObj && typeof qObj === 'object') {
        if ('endTs' in qObj) qObj.endTs = pastTs;
        if ('unlockAt' in qObj) qObj.unlockAt = pastTs;
        if ('expiresAt' in qObj) qObj.expiresAt = pastTs;
        if ('startTime' in qObj) qObj.startTime = pastTs;
        if (qObj.active && typeof qObj.active === 'object') {
          qObj.active.endTs = pastTs;
          qObj.active.unlockAt = pastTs;
          qObj.active.startTime = pastTs;
        }
      }
    });
    if (typeof saveCurrentUser === 'function') saveCurrentUser();
    if (typeof renderAll === 'function') renderAll();
    alert('ข้ามเวลานับถอยหลังเควสเป็น 00:00:00 เรียบร้อย! สามารถกดถ่ายรูปส่งหลักฐานได้ทันที');
  };

  window.adminTestAlertSound = function() {
    if (typeof window.speakRoastAlert === 'function') {
      window.speakRoastAlert('ทดสอบระบบเสียงแจ้งเตือนแอดมิน ลุกขึ้นมาทำภารกิจได้แล้ว!');
    } else if (typeof playSirenAndRoast === 'function') {
      playSirenAndRoast();
    }
  };

  window.adminToggleShameBanner = function() {
    if (!isAdminUser() || !currentUser) return;
    if (currentUser.shameTitle || currentUser.shameBanner) {
      delete currentUser.shameTitle;
      delete currentUser.shameBanner;
      alert('ปิดป้ายประจาน (Shame Banner) เรียบร้อย');
    } else {
      currentUser.shameTitle = 'F อยู่ใกล้ (Admin Test Mode)';
      currentUser.shameBanner = {
        title: 'F อยู่ใกล้ (Admin Test)',
        expiresAt: Date.now() + 86400000
      };
      alert('เปิดป้ายประจาน (Shame Banner) เรียบร้อย');
    }
    if (typeof saveCurrentUser === 'function') saveCurrentUser();
    if (typeof renderAll === 'function') renderAll();
    window.openAdminControlModal();
  };

  window.adminRecoverSchedule = function() {
    const recBtn = document.getElementById('lfGuard32RecoveryBtn');
    if (recBtn) {
      recBtn.click();
      return;
    }
    try {
      const backupRaw = localStorage.getItem(`lf_items_backup_${currentUser.id}`);
      if (backupRaw) {
        const parsed = JSON.parse(backupRaw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          currentUser.items = parsed;
          if (typeof saveCurrentUser === 'function') saveCurrentUser();
          if (typeof renderAll === 'function') renderAll();
          alert(`กู้คืนตารางเรียนสำเร็จ (${parsed.length} รายการ)`);
          return;
        }
      }
    } catch (e) {}
    alert('ไม่พบข้อมูลสำรองตารางเรียนในเครื่องนี้');
  };

  window.adminClearPublicChat = async function() {
    if (!isAdminUser()) return;
    if (!confirm('ยืนยันล้างข้อความทั้งหมดในห้องแชทสาธารณะใช่หรือไม่?')) return;
    try {
      await fetch([DB_URL, 'friendRoomChat.json'].join('/'), { method: 'DELETE' });
      _cachedMsgs57 = [];
      _lastChatHtml57 = '';
      const box = document.getElementById('addon51ChatMessagesBox');
      if (box) {
        window._allowWrite55 = true;
        window._allowWrite57 = true;
        box.innerHTML = '';
        window._allowWrite55 = false;
        window._allowWrite57 = false;
      }
      alert('ล้างห้องแชทสาธารณะเรียบร้อยแล้ว!');
    } catch (e) {
      alert('ล้างห้องแชทไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ต');
    }
  };

  /* ==========================================================================
     4. แก้ไขเสียงแจ้งเตือนใน Part 2 ให้เรียก window.speakRoastAlert อย่างถูกต้อง
     ========================================================================== */
  if (typeof window.speakRoastAlert !== 'function') {
    window.speakRoastAlert = function(text) {
      if (typeof currentUser !== 'undefined' && currentUser?.settings?.sound === false) return;
      if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(String(text || ''));
          u.lang = isEn() ? 'en-US' : 'th-TH';
          u.rate = 1.05;
          window.speechSynthesis.speak(u);
        } catch (e) {}
      }
    };
  }
  window.speak = function(text) {
    window.speakRoastAlert(text);
  };

  /* ==========================================================================
     5. เชื่อมตารางทำงาน (work) กับระบบหลัก + แสดงใน #todayList + แก้ Countdown (ส่วนที่ 26)
     ========================================================================== */
  function syncWorkItemsFields() {
    if (typeof currentUser === 'undefined' || !Array.isArray(currentUser?.items)) return;
    let changed = false;
    currentUser.items.forEach((it) => {
      if (!it || (it.type !== 'work' && it.type !== 'work_event')) return;
      if (it.title && !it.name) { it.name = it.title; changed = true; }
      if (it.name && !it.title) { it.title = it.name; changed = true; }
      if (it.startTime && !it.start) { it.start = it.startTime; changed = true; }
      if (it.start && !it.startTime) { it.startTime = it.start; changed = true; }
      if (it.endTime && !it.end) { it.end = it.endTime; changed = true; }
      if (it.end && !it.endTime) { it.endTime = it.end; changed = true; }
      if (!it.hours && it.start && it.end && typeof calcHours === 'function') {
        it.hours = calcHours(it.start, it.end);
        changed = true;
      }
    });
    if (changed && typeof saveCurrentUser === 'function') {
      saveCurrentUser();
    }
  }

  // Override getFreeSlotsForDate เพื่อให้นับรวมตารางทำงาน (work) และอีเว้นท์ (work_event) ในการวิเคราะห์เวลาว่าง & AI
  const _prevGetFreeSlots57 = window.getFreeSlotsForDate;
  window.getFreeSlotsForDate = function(dateStr) {
    if (typeof currentUser === 'undefined' || !Array.isArray(currentUser?.items)) {
      return typeof _prevGetFreeSlots57 === 'function' ? _prevGetFreeSlots57.apply(this, arguments) : [];
    }

    const dObj = typeof parseLocalDateSafe === 'function' ? parseLocalDateSafe(dateStr) : new Date(dateStr);
    const dow = dObj.getDay();
    const dayKeys = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const targetDayKey = dayKeys[dow];

    const busy = currentUser.items
      .filter((i) => {
        if (!i) return false;
        if (i.type === 'class') return Number(i.day) === dow;
        if (i.type === 'work') {
          return i.workMode === 'specific'
            ? Array.isArray(i.specificDates) && i.specificDates.includes(dateStr)
            : Array.isArray(i.days) && i.days.includes(targetDayKey);
        }
        return i.date === dateStr;
      })
      .map((i) => {
        const s = timeToMins(i.start || i.startTime || '00:00');
        const e = timeToMins(i.end || i.endTime || '00:00');
        return [Math.max(360, s), Math.min(1380, e)];
      })
      .filter(([s, e]) => e > s)
      .sort((a, b) => a[0] - b[0]);

    const merged = [];
    for (const b of busy) {
      if (!merged.length || merged[merged.length - 1][1] < b[0]) merged.push([...b]);
      else merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], b[1]);
    }

    const free = [];
    let cursor = 360;
    for (const [s, e] of merged) {
      if (s > cursor) free.push([cursor, s]);
      cursor = Math.max(cursor, e);
    }
    if (cursor < 1380) free.push([cursor, 1380]);
    return free;
  };

  /* --- แสดงรายการทำงานของวันนี้ใน #todayList คู่กับปุ่มถ่ายรูปเข้างาน (+15 แต้ม) --- */
  function injectTodayWorkItemsIntoDashboard() {
    const todayList = document.getElementById('todayList');
    if (!todayList || typeof currentUser === 'undefined' || !Array.isArray(currentUser?.items)) return;

    const todayIso = getTodayLocalIso();
    const todayKey = getTodayDayKey();
    const en = isEn();

    const todayWorks = currentUser.items.filter((it) => {
      if (!it || it.type !== 'work') return false;
      return it.workMode === 'specific'
        ? Array.isArray(it.specificDates) && it.specificDates.includes(todayIso)
        : Array.isArray(it.days) && it.days.includes(todayKey);
    });

    // ลบกล่องเก่าออกก่อนเพื่อไม่ให้ซ้ำซ้อน
    todayList.querySelectorAll('.addon57-today-work-row').forEach((el) => el.remove());
    if (!todayWorks.length) return;

    const placeholder = Array.from(todayList.children).find(
      (el) => (el.textContent || '').includes('วันนี้ยังไม่มีรายการที่ต้องทำ')
    );
    if (placeholder) placeholder.remove();

    todayWorks.forEach((w) => {
      const checkedToday = w.lastCheckedInDate === todayIso;
      const startT = w.startTime || w.start || '09:00';
      const endT = w.endTime || w.end || '18:00';
      const titleTxt = w.title || w.name || 'Work';

      const row = document.createElement('div');
      row.className = 'item-row addon57-today-work-row';
      row.dataset.itemName = titleTxt;
      row.dataset.itemStart = startT;
      row.dataset.itemEnd = endT;

      row.innerHTML = `
        <div>
          <div class="flex-center" style="margin-bottom:4px;">
            <strong>💼 ${esc(titleTxt)}</strong>
            <span style="font-size:12px;color:var(--muted);">(${esc(startT)} - ${esc(endT)})</span>
          </div>
          ${
            checkedToday
              ? `<span class="badge badge-ok">${en ? 'Checked in today' : 'ถ่ายรูปเข้างานวันนี้แล้ว'}</span>`
              : `<span class="badge" style="background:rgba(14,165,233,0.16);border-color:#38bdf8;color:#7dd3fc;">${
                  en ? 'Work Shift Today' : 'ตารางทำงานวันนี้'
                }</span>`
          }
        </div>
        <div class="flex-center">
          ${
            checkedToday
              ? `<button type="button" class="btn btn-ok btn-sm" disabled>${en ? '✅ Verified' : '✅ เข้างานแล้ว'}</button>`
              : `<button type="button" class="btn btn-primary btn-sm" style="background:linear-gradient(135deg,#0284c7,#2563eb);"
                  onclick="window.verifyWorkCheckInWithPhoto('${esc(w.id)}')">
                  ${en ? '📸 Check-in (+15)' : '📸 ถ่ายรูปเข้างาน (+15)'}
                </button>`
          }
        </div>
      `;

      const eventBox = document.getElementById('addon44DashboardEventBox');
      if (eventBox && eventBox.parentNode === todayList) {
        eventBox.insertAdjacentElement('afterend', row);
      } else {
        todayList.prepend(row);
      }
    });
  }

  /* --- แก้ตัวนับถอยหลัง (Countdown Fix ส่วนที่ 26): จับคู่แถวด้วยชื่อและเวลาจริงแทน Index --- */
  function fixCountdownMatchingByRealNameAndTime() {
    const todayList = document.getElementById('todayList');
    if (!todayList || typeof currentUser === 'undefined' || !Array.isArray(currentUser?.items)) return;

    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const todayIso = getTodayLocalIso();
    const dow = now.getDay();
    const todayKey = getTodayDayKey();
    const en = isEn();

    const activeTodayItems = currentUser.items.filter((it) => {
      if (!it) return false;
      if (it.type === 'class') return Number(it.day) === dow;
      if (it.type === 'work') {
        return it.workMode === 'specific'
          ? Array.isArray(it.specificDates) && it.specificDates.includes(todayIso)
          : Array.isArray(it.days) && it.days.includes(todayKey);
      }
      return it.date === todayIso;
    });

    const rows = Array.from(todayList.querySelectorAll('.item-row'));
    rows.forEach((row) => {
      const rowText = row.textContent || '';
      const matched = activeTodayItems.find((it) => {
        const nm = String(it.name || it.title || '').trim();
        const st = String(it.start || it.startTime || '').trim();
        const ed = String(it.end || it.endTime || '').trim();
        return nm && st && rowText.includes(nm) && (rowText.includes(st) || rowText.includes(ed));
      });

      if (!matched) return;

      const isDone = matched.type === 'class'
        ? matched.lastCheckedDate === todayIso
        : (matched.type === 'work' ? matched.lastCheckedInDate === todayIso : Boolean(matched.done));

      const sMins = timeToMins(matched.start || matched.startTime || '00:00');
      const eMins = timeToMins(matched.end || matched.endTime || '00:00');

      let cdBadge = row.querySelector('.addon57-real-countdown');
      if (!cdBadge) {
        // ซ่อนป้ายนับถอยหลังตัวเก่าที่อิง Index ผิดพลาด (ถ้ามี)
        row.querySelectorAll('[class*="countdown"], [data-countdown]').forEach((oldCd) => {
          if (!oldCd.classList.contains('addon57-real-countdown')) {
            oldCd.style.display = 'none';
          }
        });
        cdBadge = document.createElement('span');
        cdBadge.className = 'addon57-real-countdown';
        cdBadge.style.cssText = 'display:inline-block;font-size:11px;font-weight:700;margin-left:6px;color:#38bdf8;';
        const titleRow = row.querySelector('.flex-center') || row.firstElementChild;
        if (titleRow) titleRow.appendChild(cdBadge);
      }

      if (isDone) {
        cdBadge.textContent = '';
        return;
      }

      if (nowMins < sMins) {
        const diff = sMins - nowMins;
        const h = Math.floor(diff / 60);
        const m = diff % 60;
        const timeStr = h > 0 ? `${h} ชม. ${m} น.` : `${m} นาที`;
        cdBadge.style.color = '#38bdf8';
        cdBadge.textContent = en ? `• Starts in ${h > 0 ? `${h}h ${m}m` : `${m}m`}` : `• เริ่มในอีก ${timeStr}`;
      } else if (nowMins >= sMins && nowMins <= eMins) {
        const left = eMins - nowMins;
        cdBadge.style.color = '#34d399';
        cdBadge.textContent = en ? `• Ongoing (${left}m left)` : `• กำลังดำเนินอยู่ (เหลือ ${left} น.)`;
      } else {
        cdBadge.style.color = '#f87171';
        cdBadge.textContent = en ? '• Time passed' : '• เลยเวลาแล้ว';
      }
    });
  }

  /* ==========================================================================
     6. แก้หน้าแชทเรียลไทม์ (Optimistic UI + ซ่อนแถบล่าง & ปุ่มภาษาตอนเปิดแชท)
     ========================================================================== */
  function setBottomWidgetsHiddenForChat(hidden) {
    const bottomBar = document.getElementById('addon51IgBottomBar');
    const langPill = document.getElementById('addonLangSwitchPill') || document.getElementById('addonLangToggleBtn');
    const musicContainer = document.getElementById('floatingMusicContainer');

    if (bottomBar) {
      bottomBar.style.setProperty('display', hidden ? 'none' : 'flex', 'important');
    }
    if (langPill) {
      langPill.style.setProperty('display', hidden ? 'none' : 'flex', 'important');
    }
    if (musicContainer && hidden) {
      musicContainer.style.setProperty('display', 'none', 'important');
    } else if (musicContainer && !hidden) {
      musicContainer.style.removeProperty('display');
    }
  }

  function formatTime24(ts) {
    const d = new Date(Number(ts) || Date.now());
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function formatRemain57(ts) {
    const en = isEn();
    const leftMs = Math.max(0, Number(ts) + TWO_HOURS_MS - Date.now());
    const mins = Math.ceil(leftMs / 60000);
    if (mins >= 60) {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return en ? `${h}h ${m}m left` : `เหลือ ${h} ชม. ${m} น.`;
    }
    return en ? `${mins}m left` : `เหลือ ${mins} น.`;
  }

  function buildChatHtml57(msgs) {
    const en = isEn();
    const myId = normId(currentUser?.id);

    if (!msgs.length) {
      return `
        <div style="text-align:center;padding:40px 18px;color:#94a3b8;font-size:12px;line-height:1.6;">
          <div style="font-weight:800;color:#f8fafc;margin-bottom:4px;">
            ${en ? 'Global 2-Hour Ephemeral Chat' : 'ห้องแชทสาธารณะ (ข้อความหายใน 2 ชม.)'}
          </div>
          <div>
            ${en
              ? 'Everyone can see messages here. Auto-deletes after 2 hours & screenshots are blocked.'
              : 'ทุกคนสามารถเห็นและคุยกันในหน้านี้ได้ ข้อความจะถูกลบอัตโนมัติใน 2 ชั่วโมง และป้องกันการแคปหน้าจอ'}
          </div>
        </div>
      `;
    }

    return msgs
      .map((m) => {
        const isMe = normId(m.senderId) === myId;
        const prof = _profiles57[normId(m.senderId)] || {};
        const name = m.senderName || prof.name || m.senderDisplayId || m.senderId || 'User';
        const avatar = m.senderAvatar || prof.avatar || '';
        const initial = esc(String(name).charAt(0).toUpperCase() || '?');
        const remain = m._optimistic ? (en ? 'Sending...' : 'กำลังส่ง...') : formatRemain57(m.timestamp);

        const avatarEl = avatar
          ? `<img src="${esc(avatar)}" style="width:30px;height:30px;border-radius:50%;object-fit:cover;flex-shrink:0;" />`
          : `<div style="width:30px;height:30px;border-radius:50%;background:#1e293b;border:1px solid rgba(56,189,248,0.45);color:#38bdf8;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${initial}</div>`;

        if (isMe) {
          return `
            <div style="display:flex;flex-direction:column;align-items:flex-end;margin-bottom:10px;opacity:${m._optimistic ? '0.82' : '1'};">
              <div style="max-width:78%;padding:9px 13px;border-radius:18px 18px 4px 18px;
                background:linear-gradient(135deg,#0284c7,#2563eb);color:#ffffff;font-size:13px;line-height:1.4;word-break:break-word;">
                ${esc(m.text)}
              </div>
              <div style="font-size:9px;color:#64748b;margin-top:3px;padding-right:4px;">
                ${esc(formatTime24(m.timestamp))} • ${esc(remain)}
              </div>
            </div>
          `;
        }

        return `
          <div style="display:flex;align-items:flex-end;gap:8px;margin-bottom:10px;">
            ${avatarEl}
            <div style="max-width:76%;">
              <div style="font-size:10px;font-weight:800;color:#38bdf8;margin-bottom:2px;padding-left:4px;">
                ${esc(name)}
              </div>
              <div style="padding:9px 13px;border-radius:18px 18px 18px 4px;
                background:#1e293b;border:1px solid rgba(148,163,184,0.22);color:#f8fafc;font-size:13px;line-height:1.4;word-break:break-word;">
                ${esc(m.text)}
              </div>
              <div style="font-size:9px;color:#64748b;margin-top:3px;padding-left:4px;">
                ${esc(formatTime24(m.timestamp))} • ${esc(remain)}
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function applyChatHtmlUnblocked(box, html, forceScrollBottom = false) {
    if (!box) return;
    const wasAtBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    if (html !== _lastChatHtml57) {
      _lastChatHtml57 = html;
      // ปลดล็อกทั้งตัวแปรเก่า (_allowWrite55) และเขียนผ่าน Native Setter
      window._allowWrite55 = true;
      try {
        const nativeDesc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
        if (nativeDesc && nativeDesc.set) {
          nativeDesc.set.call(box, html);
        } else {
          box.innerHTML = html;
        }
      } finally {
        window._allowWrite55 = false;
      }
    }
    if (forceScrollBottom || wasAtBottom) {
      box.scrollTop = box.scrollHeight;
    }
  }

  async function syncProfiles57() {
    const now = Date.now();
    if (now - _lastProfSync57 < 15000 && Object.keys(_profiles57).length > 0) return;
    try {
      const res = await fetch([DB_URL, 'users.json'].join('/'));
      const data = await res.json();
      if (data && typeof data === 'object') {
        _lastProfSync57 = now;
        const map = {};
        Object.values(data).forEach((u) => {
          if (u && u.id) map[normId(u.id)] = u;
        });
        _profiles57 = map;
      }
    } catch (e) {}
  }

  async function fetchAndRenderChat57(forceBottom = false) {
    if (typeof currentUser === 'undefined' || !currentUser?.id) return;
    await syncProfiles57();

    try {
      const res = await fetch([DB_URL, 'friendRoomChat.json'].join('/'));
      const raw = await res.json();
      const now = Date.now();
      const serverList = [];

      if (raw && typeof raw === 'object') {
        Object.entries(raw).forEach(([fbKey, msg]) => {
          if (!msg || typeof msg !== 'object') return;
          const ts = Number(msg.timestamp || 0);
          if (!ts || now - ts >= TWO_HOURS_MS) {
            fetch([DB_URL, 'friendRoomChat', fbKey + '.json'].join('/'), { method: 'DELETE' }).catch(() => {});
            return;
          }
          serverList.push({ _fbKey: fbKey, ...msg });
        });
      }

      // คงข้อความ Optimistic ที่กำลังส่งไว้จนกว่าเซิร์ฟเวอร์จะตอบกลับครบ
      const serverIds = new Set(serverList.map((m) => m.id));
      const pendingOptimistic = _cachedMsgs57.filter(
        (m) => m._optimistic && !serverIds.has(m.id) && now - Number(m.timestamp || 0) < 15000
      );

      const merged = [...serverList, ...pendingOptimistic]
        .sort((a, b) => Number(a.timestamp || 0) - Number(b.timestamp || 0))
        .slice(-100);

      _cachedMsgs57 = merged;

      const dot = document.getElementById('addon51ChatUnreadDot');
      const modal = document.getElementById('addon51FriendChatModal');
      const modalOpen = modal && modal.style.display === 'flex';
      const myId = normId(currentUser.id);

      if (dot) {
        if (modalOpen) {
          dot.classList.remove('show');
        } else {
          const lastRead = Number(localStorage.getItem(LAST_READ_KEY + myId) || 0);
          const hasNew = merged.some((m) => normId(m.senderId) !== myId && Number(m.timestamp || 0) > lastRead);
          dot.classList.toggle('show', hasNew);
        }
      }

      if (modalOpen) {
        const box = document.getElementById('addon51ChatMessagesBox');
        applyChatHtmlUnblocked(box, buildChatHtml57(merged), forceBottom);
        if (merged.length) {
          const lastTs = Number(merged[merged.length - 1]?.timestamp || Date.now());
          localStorage.setItem(LAST_READ_KEY + myId, String(lastTs));
        }
      }
    } catch (e) {}
  }

  window.openFriendsRealtimeChatModal = async function() {
    if (typeof currentUser === 'undefined' || !currentUser?.id) return;
    const en = isEn();

    // ซ่อนแถบเมนูด้านล่างและปุ่ม TH -> EN ชั่วคราวขณะเปิดห้องแชท
    setBottomWidgetsHiddenForChat(true);

    let modal = document.getElementById('addon51FriendChatModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'addon51FriendChatModal';
      document.body.appendChild(modal);
    }

    // ขยายเต็มความสูงถึงขอบล่างจริงเมื่อแถบล่างถูกซ่อนไว้
    modal.style.cssText =
      'position:fixed;inset:0;bottom:0;z-index:10050;background:#0b0f19;display:flex;flex-direction:column;' +
      'padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);';
    modal.classList.add('anti-capture-active');
    modal.oncontextmenu = (e) => e.preventDefault();
    modal.oncopy = (e) => e.preventDefault();

    const penSvg =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>';

    modal.innerHTML = `
      <div style="padding:12px 14px;background:#111625;border-bottom:1px solid rgba(148,163,184,0.16);
        display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
          <div style="width:36px;height:36px;border-radius:50%;background:linear-gradient(135deg,#0ea5e9,#6366f1);
            display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            ${penSvg}
          </div>
          <div style="min-width:0;">
            <div style="font-size:14px;font-weight:800;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${en ? 'Global Realtime Chat' : 'แชทเรียลไทม์ (เห็นทุกคน)'}
            </div>
            <div style="font-size:10px;color:#fbbf24;font-weight:700;">
              ${en ? 'Auto-deletes in 2h • Anti-Screenshot' : 'ลบอัตโนมัติใน 2 ชม. • ป้องกันแคปหน้าจอ'}
            </div>
          </div>
        </div>

        <button type="button" id="addon57CloseChatBtn"
          style="padding:7px 12px;border-radius:10px;border:1px solid rgba(148,163,184,0.28);background:#1e293b;color:#f8fafc;font-size:12px;font-weight:800;cursor:pointer;">
          ✕
        </button>
      </div>

      <div id="addon51ChatMessagesBox"
        style="flex:1;overflow-y:auto;padding:14px;-webkit-overflow-scrolling:touch;">
      </div>

      <form id="addon51ChatForm"
        style="padding:10px 12px;background:#111625;border-top:1px solid rgba(148,163,184,0.16);display:flex;gap:8px;align-items:center;">
        <input id="addon51ChatInput" type="text" autocomplete="off"
          placeholder="${en ? 'Message everyone (disappears in 2h)...' : 'พิมพ์ข้อความถึงทุกคน (หายใน 2 ชม.)...'}"
          style="flex:1;min-height:42px;padding:8px 14px;border-radius:999px;border:1px solid rgba(148,163,184,0.28);
          background:#1e293b;color:#f8fafc;font-size:16px;outline:none;" />
        <button type="submit" id="addon51ChatSendBtn"
          style="min-width:46px;height:42px;border-radius:999px;border:none;background:linear-gradient(135deg,#0284c7,#2563eb);
          color:#fff;font-weight:800;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0 14px;">
          ${penSvg}
        </button>
      </form>
    `;

    modal.style.display = 'flex';
    _lastChatHtml57 = '';

    // แสดงข้อความที่มีอยู่ในแคชทันทีโดยไม่รอโหลดใหม่
    const box = document.getElementById('addon51ChatMessagesBox');
    applyChatHtmlUnblocked(box, buildChatHtml57(_cachedMsgs57), true);

    document.getElementById('addon57CloseChatBtn')?.addEventListener('click', () => {
      modal.style.display = 'none';
      // คืนค่าแถบเมนูด้านล่างและปุ่ม TH -> EN กลับมาตามปกติ
      setBottomWidgetsHiddenForChat(false);
    });

    document.getElementById('addon51ChatForm')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const inp = document.getElementById('addon51ChatInput');
      const txt = String(inp?.value || '').trim();
      if (!txt) return;
      if (inp) inp.value = '';

      const myId = normId(currentUser.id);
      const optimisticMsg = {
        id: 'pmsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        senderId: myId,
        senderDisplayId: currentUser.id,
        senderName: currentUser.name || currentUser.displayName || currentUser.id,
        senderAvatar: currentUser.avatar || currentUser.photo || '',
        text: txt,
        timestamp: Date.now(),
        isPublic: true,
        _optimistic: true
      };

      // Optimistic UI: แสดงข้อความขึ้นหน้าจอทันทีไม่ต้องรอเซิร์ฟเวอร์
      _cachedMsgs57 = [..._cachedMsgs57, optimisticMsg];
      applyChatHtmlUnblocked(document.getElementById('addon51ChatMessagesBox'), buildChatHtml57(_cachedMsgs57), true);
      inp?.focus();

      try {
        const cleanPayload = { ...optimisticMsg };
        delete cleanPayload._optimistic;
        await fetch([DB_URL, 'friendRoomChat.json'].join('/'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cleanPayload)
        });
        localStorage.setItem(LAST_READ_KEY + myId, String(cleanPayload.timestamp));
        await fetchAndRenderChat57(true);
      } catch (err) {}
    });

    await fetchAndRenderChat57(true);
  };

  /* ==========================================================================
     7. รวมลูปซ้ำซ้อน (Stop Loop Conflicts) จากส่วนที่ 46, 47, 48, 51, 52, 54, 55
     ========================================================================== */
  function consolidateAllRedundantLoops() {
    // ล้าง setInterval ส่วนเกินที่ถูกสร้างสะสมไว้จากส่วนก่อนหน้า
    const probeId = setInterval(() => {}, 999999);
    clearInterval(probeId);
    for (let i = Math.max(1, probeId - 45); i < probeId; i++) {
      clearInterval(i);
    }

    // คืนชีพ Loop หลักของระบบแจ้งเตือนตารางเรียน (ทุก 15 วินาที)
    if (typeof checkScheduleAlarms === 'function') {
      setInterval(checkScheduleAlarms, 15000);
    }

    // Loop เดียวสำหรับดูแล UI งาน + แอดมิน + Countdown (ทุก 2 วินาที)
    if (_cleanWorkTimer57) clearInterval(_cleanWorkTimer57);
    _cleanWorkTimer57 = setInterval(() => {
      if (typeof currentUser === 'undefined' || !currentUser?.id) return;
      enforceAdminVisibilityAndPositioning();
      syncWorkItemsFields();
      injectTodayWorkItemsIntoDashboard();
      fixCountdownMatchingByRealNameAndTime();

      if (typeof window.evaluateDeathAndDrainState === 'function') {
        window.evaluateDeathAndDrainState(false);
      }
    }, 2000);

    // Loop เดียวสำหรับซิงค์แชทสาธารณะเรียลไทม์ (ทุก 3 วินาที)
    if (_cleanChatTimer57) clearInterval(_cleanChatTimer57);
    fetchAndRenderChat57(false);
    _cleanChatTimer57 = setInterval(() => {
      if (typeof currentUser === 'undefined' || !currentUser?.id) return;
      if (document.hidden) return;
      fetchAndRenderChat57(false);
    }, 3000);
  }

  /* --- Hook ครอบ renderAll & bootApp --- */
  const _prevRenderAll57 = window.renderAll;
  window.renderAll = function() {
    syncWorkItemsFields();
    const res = typeof _prevRenderAll57 === 'function' ? _prevRenderAll57.apply(this, arguments) : undefined;
    injectTodayWorkItemsIntoDashboard();
    fixCountdownMatchingByRealNameAndTime();
    enforceAdminVisibilityAndPositioning();
    return res;
  };

  const _prevBootApp57 = window.bootApp;
  window.bootApp = function(user) {
    if (user) normalizeUserDates(user);
    const res = typeof _prevBootApp57 === 'function' ? _prevBootApp57.apply(this, arguments) : undefined;
    setTimeout(() => {
      enforceAdminVisibilityAndPositioning();
      syncWorkItemsFields();
      injectTodayWorkItemsIntoDashboard();
      fixCountdownMatchingByRealNameAndTime();
      consolidateAllRedundantLoops();
    }, 450);
    return res;
  };

  // เริ่มทำงานทันทีหากผู้ใช้ล็อกอินอยู่แล้ว
  setTimeout(() => {
    if (typeof currentUser !== 'undefined' && currentUser?.id) {
      normalizeUserDates(currentUser);
      enforceAdminVisibilityAndPositioning();
      syncWorkItemsFields();
      injectTodayWorkItemsIntoDashboard();
      fixCountdownMatchingByRealNameAndTime();
    }
    consolidateAllRedundantLoops();
  }, 650);
})();
/* === 58. ELEVATE AI ASSISTANT FAB ABOVE BOTTOM BAR & SYNC VISIBILITY === */
(function initAddon58() {
  const ADDON58_STYLE_ID = 'addon58_ai_fab_styles';
  const ADDON58_FAB_SELECTORS = [
    '.chat-fab',
    '#aiChatFab',
    '#openAiChatBtn',
    '.ai-fab',
    'button[onclick*="toggleChat"]'
  ];
  const ADDON58_WIN_SELECTORS = [
    '#chatWindow',
    '.chat-window',
    '#aiChatModal',
    '#chatModal'
  ];

  let addon58_debounceTimer = null;
  let addon58_lastPublicChatOpen = null;

  /* --- 1. ค้นหาปุ่มผู้ช่วย AI และหน้าต่างแชท AI ตัวจริงใน DOM --- */
  function addon58_getAiFabElement() {
    for (let i = 0; i < ADDON58_FAB_SELECTORS.length; i++) {
      const el = document.querySelector(ADDON58_FAB_SELECTORS[i]);
      if (el) return el;
    }
    return null;
  }

  function addon58_getAiChatWindowElement() {
    for (let i = 0; i < ADDON58_WIN_SELECTORS.length; i++) {
      const el = document.querySelector(ADDON58_WIN_SELECTORS[i]);
      if (el) return el;
    }
    return null;
  }

  function addon58_isPublicChatOpen() {
    const pubModal = document.getElementById('addon51FriendChatModal');
    if (!pubModal) return false;
    const styleDisplay = pubModal.style.display;
    const computedDisplay = window.getComputedStyle(pubModal).display;
    return styleDisplay === 'flex' || (styleDisplay !== 'none' && computedDisplay !== 'none');
  }

  /* --- 2. ฉีด CSS ยกตำแหน่งปุ่ม AI FAB และปรับระยะหน้าต่างแชท AI บน iOS / Android --- */
  function addon58_injectStyles() {
    if (document.getElementById(ADDON58_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = ADDON58_STYLE_ID;
    style.textContent = `
      /* ยกปุ่ม LifeFlow AI Assistant FAB ให้อยู่เหนือแถบเมนูด้านล่าง (#addon51IgBottomBar) */
      .chat-fab,
      #aiChatFab,
      #openAiChatBtn,
      .ai-fab,
      button[onclick*="toggleChat"],
      .addon58_ai_fab_elevated {
        position: fixed !important;
        bottom: calc(82px + env(safe-area-inset-bottom, 0px)) !important;
        right: 14px !important;
        z-index: 9996 !important;
        transition: opacity 0.18s ease, transform 0.18s ease !important;
      }

      /* ซ่อนปุ่มผู้ช่วย AI ชั่วคราวเมื่อเปิดแชทสาธารณะ */
      body.addon58_public_chat_active .chat-fab,
      body.addon58_public_chat_active #aiChatFab,
      body.addon58_public_chat_active #openAiChatBtn,
      body.addon58_public_chat_active .ai-fab,
      body.addon58_public_chat_active button[onclick*="toggleChat"],
      .addon58_ai_fab_hidden {
        display: none !important;
        visibility: hidden !important;
        pointer-events: none !important;
      }

      /* ปรับระยะหน้าต่างแชท AI (#chatWindow) ไม่ให้ถูกแถบเมนูด้านล่างหรือคีย์บอร์ด iOS/Android บัง */
      #chatWindow,
      .chat-window,
      .addon58_ai_win_elevated {
        position: fixed !important;
        right: 14px !important;
        bottom: calc(142px + env(safe-area-inset-bottom, 0px)) !important;
        max-height: calc(100dvh - 165px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)) !important;
        z-index: 9997 !important;
        padding-bottom: env(safe-area-inset-bottom, 0px) !important;
      }

      #chatWindow form,
      .chat-window form {
        padding-bottom: max(8px, env(safe-area-inset-bottom, 0px)) !important;
      }

      @media (max-width: 480px) {
        #chatWindow,
        .chat-window,
        .addon58_ai_win_elevated {
          left: 12px !important;
          right: 12px !important;
          width: auto !important;
          max-width: none !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  /* --- 3. อัปเดตตำแหน่งและสถานะการแสดงผลของปุ่ม AI และหน้าต่างแชท AI --- */
  function addon58_syncAiFabAndWindow() {
    addon58_injectStyles();

    const fab = addon58_getAiFabElement();
    const win = addon58_getAiChatWindowElement();
    const pubOpen = addon58_isPublicChatOpen();

    if (addon58_lastPublicChatOpen !== pubOpen) {
      addon58_lastPublicChatOpen = pubOpen;
      document.body.classList.toggle('addon58_public_chat_active', pubOpen);
    }

    if (fab) {
      fab.classList.add('addon58_ai_fab_elevated');
      if (pubOpen) {
        fab.classList.add('addon58_ai_fab_hidden');
        fab.style.setProperty('display', 'none', 'important');
      } else {
        fab.classList.remove('addon58_ai_fab_hidden');
        fab.style.removeProperty('display');
        fab.style.setProperty('bottom', 'calc(82px + env(safe-area-inset-bottom, 0px))', 'important');
        fab.style.setProperty('right', '14px', 'important');
        fab.style.setProperty('z-index', '9996', 'important');
      }
    }

    if (win) {
      win.classList.add('addon58_ai_win_elevated');
      if (pubOpen && !win.classList.contains('hidden')) {
        win.classList.add('hidden');
      }
      addon58_adjustForMobileKeyboard(win, fab);
    }
  }

  /* --- 4. ปรับระยะอัตโนมัติเมื่อคีย์บอร์ดมือถือ (iOS Safari / Android) เด้งขึ้นมา --- */
  function addon58_adjustForMobileKeyboard(winEl, fabEl) {
    if (!window.visualViewport) return;
    const vv = window.visualViewport;
    const keyboardHeight = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);

    if (keyboardHeight > 90) {
      // คีย์บอร์ดกำลังเปิดอยู่ -> ดันหน้าต่างแชท AI ขึ้นเหนือคีย์บอร์ดทันที
      if (winEl && !winEl.classList.contains('hidden')) {
        winEl.style.setProperty('bottom', (keyboardHeight + 12) + 'px', 'important');
        winEl.style.setProperty('max-height', Math.max(220, vv.height - 24) + 'px', 'important');
      }
      if (fabEl && !addon58_isPublicChatOpen()) {
        fabEl.style.setProperty('bottom', (keyboardHeight + 12) + 'px', 'important');
      }
    } else {
      // คีย์บอร์ดปิด -> คืนระยะมาตรฐานเหนือแถบเมนูด้านล่าง
      if (winEl) {
        winEl.style.setProperty('bottom', 'calc(142px + env(safe-area-inset-bottom, 0px))', 'important');
        winEl.style.setProperty(
          'max-height',
          'calc(100dvh - 165px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))',
          'important'
        );
      }
      if (fabEl && !addon58_isPublicChatOpen()) {
        fabEl.style.setProperty('bottom', 'calc(82px + env(safe-area-inset-bottom, 0px))', 'important');
      }
    }
  }

  /* --- 5. Non-Destructive Function Wrapping ครอบฟังก์ชันเดิม --- */
  const addon58_prevToggleChat = window.toggleChat;
  window.toggleChat = function() {
    const res = typeof addon58_prevToggleChat === 'function'
      ? addon58_prevToggleChat.apply(this, arguments)
      : undefined;
    addon58_syncAiFabAndWindow();
    const chatInput = document.getElementById('chatInput');
    const win = addon58_getAiChatWindowElement();
    if (chatInput && win && !win.classList.contains('hidden')) {
      setTimeout(() => chatInput.focus(), 60);
    }
    return res;
  };

  const addon58_prevOpenPublicChat = window.openFriendsRealtimeChatModal;
  window.openFriendsRealtimeChatModal = async function() {
    const res = typeof addon58_prevOpenPublicChat === 'function'
      ? await addon58_prevOpenPublicChat.apply(this, arguments)
      : undefined;
    addon58_syncAiFabAndWindow();
    return res;
  };

  const addon58_prevBootApp = window.bootApp;
  window.bootApp = function() {
    const res = typeof addon58_prevBootApp === 'function'
      ? addon58_prevBootApp.apply(this, arguments)
      : undefined;
    setTimeout(addon58_syncAiFabAndWindow, 200);
    return res;
  };

  /* --- 6. MutationObserver พร้อม Debounce เฝ้าดูการเปิด/ปิดหน้าต่างแชทสาธารณะ --- */
  function addon58_scheduleSync() {
    if (addon58_debounceTimer) clearTimeout(addon58_debounceTimer);
    addon58_debounceTimer = setTimeout(addon58_syncAiFabAndWindow, 80);
  }

  function addon58_initObserverAndViewport() {
    addon58_syncAiFabAndWindow();

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', addon58_scheduleSync);
      window.visualViewport.addEventListener('scroll', addon58_scheduleSync);
    }
    window.addEventListener('resize', addon58_scheduleSync);

    if (document.body) {
      const observer = new MutationObserver((mutations) => {
        for (let i = 0; i < mutations.length; i++) {
          const t = mutations[i].target;
          if (
            t &&
            (t.id === 'addon51FriendChatModal' ||
              t.id === 'addon51IgBottomBar' ||
              t.id === 'chatWindow' ||
              t === document.body)
          ) {
            addon58_scheduleSync();
            break;
          }
        }
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['style', 'class']
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addon58_initObserverAndViewport);
  } else {
    addon58_initObserverAndViewport();
  }
})();
/* === 59. ADMIN CONTROL PANEL: LEVEL & EXP CONTROLLER === */
(function initAddon59() {
  const ADDON59_CARD_ID = 'addon59_exp_control_card';
  const ADDON59_STYLE_ID = 'addon59_exp_control_styles';

  /* --- 1. ตรวจสอบสิทธิ์แอดมิน (admin1 / adminnam / isAdmin) --- */
  function addon59_isAdminUser() {
    const u = window.currentUser;
    if (!u) return false;
    const uname = String(u.username || u.name || '').trim().toLowerCase();
    return Boolean(u.isAdmin || uname === 'admin1' || uname === 'adminnam');
  }

  /* --- 2. สูตรคำนวณ EXP ต่อเลเวล & Max HP ตามระบบส่วนที่ 30 --- */
  function addon59_getRequiredExpForLevel(lv) {
    if (typeof window.lfExp30GetNextLevelExp === 'function') {
      return window.lfExp30GetNextLevelExp(lv);
    }
    return 100 + (Math.max(1, lv) - 1) * 50;
  }

  function addon59_getMaxHpForLevel(lv) {
    return 100 + (Math.max(1, lv) - 1) * 20;
  }

  function addon59_getRankTitle(lv) {
    if (typeof window.lfExp30GetRank === 'function') {
      const r = window.lfExp30GetRank(lv);
      return typeof r === 'string' ? r : (r?.title || r?.name || `Lv.${lv}`);
    }
    if (lv >= 30) return '👑 ปรมาจารย์แห่งกาลเวลา (Grandmaster)';
    if (lv >= 20) return '🔮 จอมเวทผู้พิชิตเป้าหมาย (Archmage)';
    if (lv >= 15) return '⚔️ อัศวินผู้พิทักษ์วินัย (Paladin)';
    if (lv >= 10) return '🛡️ นักรบผู้มุ่งมั่น (Vanguard)';
    if (lv >= 5) return '🌿 นักผจญภัยฝึกหัด (Explorer)';
    return '🌱 ผู้เริ่มต้นการเดินทาง (Novice)';
  }

  /* --- 3. ฉีด CSS เฉพาะส่วนที่ 59 --- */
  function addon59_injectStyles() {
    if (document.getElementById(ADDON59_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = ADDON59_STYLE_ID;
    style.textContent = `
      #${ADDON59_CARD_ID} {
        background: linear-gradient(135deg, rgba(245, 158, 11, 0.12), rgba(139, 92, 246, 0.12));
        border: 1px solid rgba(245, 158, 11, 0.35);
        border-radius: 14px;
        padding: 14px;
        margin-top: 12px;
        margin-bottom: 12px;
      }
      .addon59_header_row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 8px;
      }
      .addon59_title {
        font-weight: 700;
        font-size: 14px;
        color: #fbbf24;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .addon59_status_badge {
        font-size: 12px;
        font-weight: 700;
        padding: 4px 10px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.75);
        color: #fde68a;
        border: 1px solid rgba(251, 191, 36, 0.4);
      }
      .addon59_sub_info {
        font-size: 12px;
        color: #cbd5e1;
        margin-bottom: 10px;
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }
      .addon59_btn_grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .addon59_btn {
        border: none;
        border-radius: 10px;
        padding: 9px 10px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        color: #ffffff;
        transition: transform 0.12s ease, opacity 0.15s ease;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
      }
      .addon59_btn:active {
        transform: scale(0.97);
      }
      .addon59_btn_exp100 {
        background: linear-gradient(135deg, #059669, #10b981);
      }
      .addon59_btn_exp500 {
        background: linear-gradient(135deg, #2563eb, #3b82f6);
      }
      .addon59_btn_lvlup {
        background: linear-gradient(135deg, #d97706, #f59e0b);
      }
      .addon59_btn_reset {
        background: linear-gradient(135deg, #dc2626, #ef4444);
      }
    `;
    document.head.appendChild(style);
  }

  /* --- 4. แสดงแบนเนอร์แจ้งเตือนเมื่อ Level Up --- */
  function addon59_showLevelUpBanner(newLevel, maxHp) {
    if (typeof window.lfExp30ShowLevelUpBanner === 'function') {
      window.lfExp30ShowLevelUpBanner(newLevel);
      return;
    }
    const rankTitle = addon59_getRankTitle(newLevel);
    if (typeof window.showToast === 'function') {
      window.showToast(`🎉 LEVEL UP! สู่ Lv.${newLevel} (Max HP: ${maxHp}) • ${rankTitle}`, 'success');
    }

    const existing = document.getElementById('addon59_lvlup_banner');
    if (existing) existing.remove();

    const banner = document.createElement('div');
    banner.id = 'addon59_lvlup_banner';
    banner.style.cssText = `
      position: fixed;
      top: 18px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 99999;
      background: linear-gradient(135deg, #f59e0b, #7c3aed);
      color: #fff;
      padding: 12px 20px;
      border-radius: 14px;
      font-weight: 700;
      font-size: 13px;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
      text-align: center;
      pointer-events: none;
    `;
    banner.innerHTML = `✨ LEVEL UP! <strong>Lv.${newLevel}</strong> • Max HP: ${maxHp}<br><span style="font-size:12px;opacity:0.95;">${rankTitle}</span>`;
    document.body.appendChild(banner);
    setTimeout(() => {
      if (banner.parentNode) banner.remove();
    }, 2800);
  }

  /* --- 5. บันทึกและรีเฟรช UI ทั้งระบบ --- */
  function addon59_syncAllAndRefreshModal() {
    if (typeof window.saveCurrentUser === 'function') {
      window.saveCurrentUser();
    }
    if (typeof window.renderAll === 'function') {
      window.renderAll();
    }
    if (typeof window.lfExp30RenderCompanionUI === 'function') {
      window.lfExp30RenderCompanionUI();
    }
    if (typeof window.openAdminControlModal === 'function') {
      window.openAdminControlModal();
    }
  }

  /* --- 6. คำสั่งควบคุมทั้ง 4 ปุ่ม --- */
  function addon59_grantExp(amount) {
    if (!addon59_isAdminUser() || !window.currentUser) return;
    const prevLevel = Number(window.currentUser.level) || 1;

    if (typeof window.lfExp30GrantExp === 'function') {
      window.lfExp30GrantExp(amount, 'admin');
    } else {
      let lv = prevLevel;
      let exp = (Number(window.currentUser.exp) || 0) + amount;
      let req = addon59_getRequiredExpForLevel(lv);

      while (exp >= req) {
        exp -= req;
        lv += 1;
        req = addon59_getRequiredExpForLevel(lv);
      }

      const maxHp = addon59_getMaxHpForLevel(lv);
      window.currentUser.level = lv;
      window.currentUser.exp = exp;
      window.currentUser.maxHp = maxHp;

      if (lv > prevLevel) {
        window.currentUser.actualHp = maxHp;
        window.currentUser.hp = 100;
        addon59_showLevelUpBanner(lv, maxHp);
      }
    }

    addon59_syncAllAndRefreshModal();
  }

  function addon59_instantLevelUp() {
    if (!addon59_isAdminUser() || !window.currentUser) return;
    const nextLevel = (Number(window.currentUser.level) || 1) + 1;
    const maxHp = addon59_getMaxHpForLevel(nextLevel);

    window.currentUser.level = nextLevel;
    window.currentUser.maxHp = maxHp;
    window.currentUser.actualHp = maxHp;
    window.currentUser.hp = 100;

    addon59_showLevelUpBanner(nextLevel, maxHp);
    addon59_syncAllAndRefreshModal();
  }

  function addon59_resetLevelAndExp() {
    if (!addon59_isAdminUser() || !window.currentUser) return;
    window.currentUser.level = 1;
    window.currentUser.exp = 0;
    window.currentUser.maxHp = 100;
    window.currentUser.actualHp = 100;
    window.currentUser.hp = 100;

    if (typeof window.showToast === 'function') {
      window.showToast('🔄 รีเซ็ตกลับสู่ Lv.1 / 0 EXP (HP 100/100) เรียบร้อยแล้ว', 'info');
    }
    addon59_syncAllAndRefreshModal();
  }

  /* --- 7. แทรกการ์ดควบคุม EXP & Level เข้าไปใน #addon57AdminModal --- */
  function addon59_renderCardIntoAdminModal() {
    if (!addon59_isAdminUser() || !window.currentUser) return;
    const modal = document.getElementById('addon57AdminModal');
    if (!modal) return;

    addon59_injectStyles();

    const lv = Number(window.currentUser.level) || 1;
    const exp = Number(window.currentUser.exp) || 0;
    const reqExp = addon59_getRequiredExpForLevel(lv);
    const maxHp = addon59_getMaxHpForLevel(lv);
    const actualHp = Number(window.currentUser.actualHp ?? maxHp);
    const rankTitle = addon59_getRankTitle(lv);

    const existingCard = document.getElementById(ADDON59_CARD_ID);
    if (existingCard) existingCard.remove();

    const card = document.createElement('div');
    card.id = ADDON59_CARD_ID;
    card.innerHTML = `
      <div class="addon59_header_row">
        <div class="addon59_title">✨ ควบคุมเลเวล &amp; EXP (Level &amp; EXP Control)</div>
        <div class="addon59_status_badge">Lv.${lv} • EXP: ${exp}/${reqExp}</div>
      </div>
      <div class="addon59_sub_info">
        <span>❤️ HP: <strong>${actualHp}/${maxHp}</strong></span>
        <span>🏅 ฉายา: <strong>${rankTitle}</strong></span>
      </div>
      <div class="addon59_btn_grid">
        <button type="button" id="addon59_btn_add100" class="addon59_btn addon59_btn_exp100">
          ➕ เพิ่ม +100 EXP
        </button>
        <button type="button" id="addon59_btn_add500" class="addon59_btn addon59_btn_exp500">
          ⚡ เพิ่ม +500 EXP
        </button>
        <button type="button" id="addon59_btn_lvlup" class="addon59_btn addon59_btn_lvlup">
          🆙 อัป +1 เลเวลทันที
        </button>
        <button type="button" id="addon59_btn_reset" class="addon59_btn addon59_btn_reset">
          🔄 รีเซ็ต Lv.1 / 0 EXP
        </button>
      </div>
    `;

    // หาคอนเทนเนอร์เนื้อหาภายใน #addon57AdminModal เพื่อแทรกการ์ดอย่างเป็นระเบียบ
    const scrollContainer =
      modal.querySelector('.addon57_modal_body') ||
      modal.querySelector('.modal-body') ||
      modal.firstElementChild ||
      modal;

    const closeBtn = scrollContainer.querySelector('button[onclick*="close"], .addon57_close_footer');
    if (closeBtn && closeBtn.parentNode === scrollContainer) {
      scrollContainer.insertBefore(card, closeBtn);
    } else {
      scrollContainer.appendChild(card);
    }

    document.getElementById('addon59_btn_add100')?.addEventListener('click', () => addon59_grantExp(100));
    document.getElementById('addon59_btn_add500')?.addEventListener('click', () => addon59_grantExp(500));
    document.getElementById('addon59_btn_lvlup')?.addEventListener('click', addon59_instantLevelUp);
    document.getElementById('addon59_btn_reset')?.addEventListener('click', addon59_resetLevelAndExp);
  }

  /* --- 8. Non-Destructive Function Wrapping ครอบ window.openAdminControlModal เดิม --- */
  const addon59_prevOpenAdminControlModal = window.openAdminControlModal;
  window.openAdminControlModal = function() {
    const res =
      typeof addon59_prevOpenAdminControlModal === 'function'
        ? addon59_prevOpenAdminControlModal.apply(this, arguments)
        : undefined;

    if (addon59_isAdminUser()) {
      addon59_renderCardIntoAdminModal();
    }
    return res;
  };
})();
/* === 60. ADMIN CONTROL PANEL: LEVEL & EXP CONTROLLER (APPEND-ONLY PATCH FOR ADDON 59) === */
(function initAddon60() {
  const ADDON60_CARD_ID = 'addon60_exp_control_card';
  const ADDON60_STYLE_ID = 'addon60_exp_control_styles';
  let addon60_isRendering = false;
  let addon60_obsTimer = null;

  /* --- 1. ตรวจสอบสิทธิ์แอดมิน (admin1 / adminnam / isAdmin) --- */
  function addon60_isAdminUser() {
    const u = window.currentUser;
    if (!u) return false;
    const uname = String(u.username || u.name || '').trim().toLowerCase();
    return Boolean(u.isAdmin || uname === 'admin1' || uname === 'adminnam');
  }

  /* --- 2. สูตรคำนวณ EXP ต่อเลเวล & Max HP ตามระบบส่วนที่ 30 --- */
  function addon60_getRequiredExpForLevel(lv) {
    if (typeof window.lfExp30GetNextLevelExp === 'function') {
      return window.lfExp30GetNextLevelExp(lv);
    }
    return 100 + (Math.max(1, lv) - 1) * 50;
  }

  function addon60_getMaxHpForLevel(lv) {
    return 100 + (Math.max(1, lv) - 1) * 20;
  }

  function addon60_getRankTitle(lv) {
    if (typeof window.lfExp30GetRank === 'function') {
      const r = window.lfExp30GetRank(lv);
      return typeof r === 'string' ? r : (r?.title || r?.name || `Lv.${lv}`);
    }
    if (lv >= 30) return '👑 ปรมาจารย์แห่งกาลเวลา (Grandmaster)';
    if (lv >= 20) return '🔮 จอมเวทผู้พิชิตเป้าหมาย (Archmage)';
    if (lv >= 15) return '⚔️ อัศวินผู้พิทักษ์วินัย (Paladin)';
    if (lv >= 10) return '🛡️ นักรบผู้มุ่งมั่น (Vanguard)';
    if (lv >= 5) return '🌿 นักผจญภัยฝึกหัด (Explorer)';
    return '🌱 ผู้เริ่มต้นการเดินทาง (Novice)';
  }

  /* --- 3. ฉีด CSS เฉพาะส่วนที่ 60 --- */
  function addon60_injectStyles() {
    if (document.getElementById(ADDON60_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = ADDON60_STYLE_ID;
    style.textContent = `
      #${ADDON60_CARD_ID} {
        background: rgba(15, 23, 42, 0.65);
        border: 1px solid rgba(148, 163, 184, 0.18);
        border-radius: 14px;
        padding: 12px;
        margin-top: 10px;
      }
      .addon60_header_row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 6px;
        margin-bottom: 8px;
      }
      .addon60_title {
        font-weight: 700;
        font-size: 13px;
        color: #fbbf24;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .addon60_status_badge {
        font-size: 11px;
        font-weight: 700;
        padding: 3px 9px;
        border-radius: 999px;
        background: rgba(245, 158, 11, 0.15);
        color: #fde68a;
        border: 1px solid rgba(251, 191, 36, 0.35);
      }
      .addon60_sub_info {
        font-size: 11.5px;
        color: #94a3b8;
        margin-bottom: 10px;
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }
      .addon60_btn_grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .addon60_btn {
        border-radius: 10px;
        padding: 9px 8px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        transition: transform 0.12s ease, filter 0.15s ease;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
      }
      .addon60_btn:active {
        transform: scale(0.97);
      }
      .addon60_btn_exp100 {
        background: rgba(16, 185, 129, 0.16);
        border: 1px solid rgba(16, 185, 129, 0.45);
        color: #6ee7b7;
      }
      .addon60_btn_exp500 {
        background: rgba(59, 130, 246, 0.16);
        border: 1px solid rgba(59, 130, 246, 0.45);
        color: #93c5fd;
      }
      .addon60_btn_lvlup {
        background: rgba(245, 158, 11, 0.16);
        border: 1px solid rgba(245, 158, 11, 0.45);
        color: #fcd34d;
      }
      .addon60_btn_reset {
        background: rgba(239, 68, 68, 0.16);
        border: 1px solid rgba(239, 68, 68, 0.45);
        color: #fca5a5;
      }
    `;
    document.head.appendChild(style);
  }

  /* --- 4. แสดงแบนเนอร์แจ้งเตือนเมื่อ Level Up --- */
  function addon60_showLevelUpBanner(newLevel, maxHp) {
    if (typeof window.lfExp30ShowLevelUpBanner === 'function') {
      window.lfExp30ShowLevelUpBanner(newLevel);
      return;
    }
    const rankTitle = addon60_getRankTitle(newLevel);
    if (typeof window.showToast === 'function') {
      window.showToast(`🎉 LEVEL UP! สู่ Lv.${newLevel} (Max HP: ${maxHp}) • ${rankTitle}`, 'success');
    }

    const existing = document.getElementById('addon60_lvlup_banner');
    if (existing) existing.remove();

    const banner = document.createElement('div');
    banner.id = 'addon60_lvlup_banner';
    banner.style.cssText = `
      position: fixed;
      top: 18px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 999999;
      background: linear-gradient(135deg, #f59e0b, #7c3aed);
      color: #fff;
      padding: 12px 20px;
      border-radius: 14px;
      font-weight: 700;
      font-size: 13px;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.4);
      text-align: center;
      pointer-events: none;
    `;
    banner.innerHTML = `✨ LEVEL UP! <strong>Lv.${newLevel}</strong> • Max HP: ${maxHp}<br><span style="font-size:12px;opacity:0.95;">${rankTitle}</span>`;
    document.body.appendChild(banner);
    setTimeout(() => {
      if (banner.parentNode) banner.remove();
    }, 2800);
  }

  /* --- 5. บันทึกและรีเฟรช UI ทั้งระบบ + การ์ดใน Modal --- */
  function addon60_syncAllAndRefreshModal() {
    if (typeof window.saveCurrentUser === 'function') {
      window.saveCurrentUser();
    }
    if (typeof window.renderAll === 'function') {
      window.renderAll();
    }
    if (typeof window.lfExp30RenderCompanionUI === 'function') {
      window.lfExp30RenderCompanionUI();
    }
    if (typeof window.openAdminControlModal === 'function') {
      window.openAdminControlModal();
    }
    setTimeout(addon60_injectCardIntoAdminPanel, 30);
  }

  /* --- 6. คำสั่งควบคุมทั้ง 4 ปุ่ม --- */
  function addon60_grantExp(amount) {
    if (!addon60_isAdminUser() || !window.currentUser) return;
    const prevLevel = Number(window.currentUser.level) || 1;

    if (typeof window.lfExp30GrantExp === 'function') {
      window.lfExp30GrantExp(amount, 'admin');
    } else {
      let lv = prevLevel;
      let exp = (Number(window.currentUser.exp) || 0) + amount;
      let req = addon60_getRequiredExpForLevel(lv);

      while (exp >= req) {
        exp -= req;
        lv += 1;
        req = addon60_getRequiredExpForLevel(lv);
      }

      const maxHp = addon60_getMaxHpForLevel(lv);
      window.currentUser.level = lv;
      window.currentUser.exp = exp;
      window.currentUser.maxHp = maxHp;

      if (lv > prevLevel) {
        window.currentUser.actualHp = maxHp;
        window.currentUser.hp = 100;
        addon60_showLevelUpBanner(lv, maxHp);
      }
    }

    addon60_syncAllAndRefreshModal();
  }

  function addon60_instantLevelUp() {
    if (!addon60_isAdminUser() || !window.currentUser) return;
    const nextLevel = (Number(window.currentUser.level) || 1) + 1;
    const maxHp = addon60_getMaxHpForLevel(nextLevel);

    window.currentUser.level = nextLevel;
    window.currentUser.maxHp = maxHp;
    window.currentUser.actualHp = maxHp;
    window.currentUser.hp = 100;

    addon60_showLevelUpBanner(nextLevel, maxHp);
    addon60_syncAllAndRefreshModal();
  }

  function addon60_resetLevelAndExp() {
    if (!addon60_isAdminUser() || !window.currentUser) return;
    window.currentUser.level = 1;
    window.currentUser.exp = 0;
    window.currentUser.maxHp = 100;
    window.currentUser.actualHp = 100;
    window.currentUser.hp = 100;

    if (typeof window.showToast === 'function') {
      window.showToast('🔄 รีเซ็ตกลับสู่ Lv.1 / 0 EXP (HP 100/100) เรียบร้อยแล้ว', 'info');
    }
    addon60_syncAllAndRefreshModal();
  }

  /* --- 7. ค้นหาคอนเทนเนอร์การ์ดของ ADMIN CONTROL PANEL ใน DOM แล้วแทรกการ์ด --- */
  function addon60_findAdminCardsContainer() {
    const modal = document.getElementById('addon57AdminModal');
    if (modal) {
      const innerBox =
        modal.querySelector('[style*="overflow"]') ||
        modal.querySelector('.addon57_modal_body') ||
        modal.firstElementChild;
      if (innerBox) return innerBox;
    }

    const allDivs = document.querySelectorAll('div');
    for (let i = 0; i < allDivs.length; i++) {
      const div = allDivs[i];
      if (
        div.textContent &&
        div.textContent.includes('เครื่องมือทดสอบระบบ') &&
        div.children.length <= 4 &&
        div.parentElement
      ) {
        return div.parentElement;
      }
    }
    return null;
  }

  function addon60_injectCardIntoAdminPanel() {
    if (addon60_isRendering) return;
    if (!addon60_isAdminUser() || !window.currentUser) return;

    const container = addon60_findAdminCardsContainer();
    if (!container) return;

    addon60_isRendering = true;
    try {
      addon60_injectStyles();

      // ลบการ์ดเก่าของส่วน 59 หรือ 60 (ถ้ามี) เพื่ออัปเดตค่าใหม่และป้องกันซ้อนกัน
      const oldCard59 = document.getElementById('addon59_exp_control_card');
      if (oldCard59) oldCard59.remove();
      const existingCard = document.getElementById(ADDON60_CARD_ID);
      if (existingCard) existingCard.remove();

      const lv = Number(window.currentUser.level) || 1;
      const exp = Number(window.currentUser.exp) || 0;
      const reqExp = addon60_getRequiredExpForLevel(lv);
      const maxHp = addon60_getMaxHpForLevel(lv);
      const actualHp = Number(window.currentUser.actualHp ?? maxHp);
      const rankTitle = addon60_getRankTitle(lv);

      const card = document.createElement('div');
      card.id = ADDON60_CARD_ID;
      card.innerHTML = `
        <div class="addon60_header_row">
          <div class="addon60_title">✨ ควบคุมเลเวล &amp; EXP (Level &amp; EXP)</div>
          <div class="addon60_status_badge">Lv.${lv} • EXP: ${exp}/${reqExp}</div>
        </div>
        <div class="addon60_sub_info">
          <span>❤️ HP: <strong>${actualHp}/${maxHp}</strong></span>
          <span>🏅 ฉายา: <strong>${rankTitle}</strong></span>
        </div>
        <div class="addon60_btn_grid">
          <button type="button" id="addon60_btn_add100" class="addon60_btn addon60_btn_exp100">
            ➕ เพิ่ม +100 EXP
          </button>
          <button type="button" id="addon60_btn_add500" class="addon60_btn addon60_btn_exp500">
            ⚡ เพิ่ม +500 EXP
          </button>
          <button type="button" id="addon60_btn_lvlup" class="addon60_btn addon60_btn_lvlup">
            🆙 อัป +1 เลเวลทันที
          </button>
          <button type="button" id="addon60_btn_reset" class="addon60_btn addon60_btn_reset">
            🔄 รีเซ็ต Lv.1 / 0 EXP
          </button>
        </div>
      `;

      container.appendChild(card);

      if (!container.style.maxHeight) {
        container.style.maxHeight = '82vh';
        container.style.overflowY = 'auto';
      }

      document.getElementById('addon60_btn_add100')?.addEventListener('click', () => addon60_grantExp(100));
      document.getElementById('addon60_btn_add500')?.addEventListener('click', () => addon60_grantExp(500));
      document.getElementById('addon60_btn_lvlup')?.addEventListener('click', addon60_instantLevelUp);
      document.getElementById('addon60_btn_reset')?.addEventListener('click', addon60_resetLevelAndExp);
    } finally {
      addon60_isRendering = false;
    }
  }

  /* --- 8. Non-Destructive Function Wrapping + DOM Observer เฝ้าดูการเปิด Modal --- */
  const addon60_prevOpenAdminControlModal = window.openAdminControlModal;
  window.openAdminControlModal = function() {
    const res =
      typeof addon60_prevOpenAdminControlModal === 'function'
        ? addon60_prevOpenAdminControlModal.apply(this, arguments)
        : undefined;

    setTimeout(addon60_injectCardIntoAdminPanel, 25);
    return res;
  };

  function addon60_startObserver() {
    if (!document.body) return;
    const observer = new MutationObserver(() => {
      if (addon60_isRendering) return;
      if (document.getElementById(ADDON60_CARD_ID)) return;
      if (addon60_obsTimer) clearTimeout(addon60_obsTimer);
      addon60_obsTimer = setTimeout(() => {
        if (!document.getElementById(ADDON60_CARD_ID)) {
          addon60_injectCardIntoAdminPanel();
        }
      }, 60);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addon60_startObserver);
  } else {
    addon60_startObserver();
  }
})();
/* === 61. FIX & FORCE INJECT LEVEL/EXP CARD INTO ADMIN CONTROL PANEL === */
(function initAddon61() {
  const ADDON61_CARD_ID = 'addon61_exp_control_card';
  const ADDON61_STYLE_ID = 'addon61_exp_control_styles';
  let addon61_lock = false;

  /* --- 1. ดึงข้อมูล currentUser ทั้งจากตัวแปร Global และ localStorage --- */
  function addon61_getUser() {
    try {
      if (typeof currentUser !== 'undefined' && currentUser) return currentUser;
    } catch (e) {}
    if (window.currentUser) return window.currentUser;

    // สำรอง: อ่านจาก localStorage หากตัวแปรอยู่ใน closure
    try {
      const saved =
        localStorage.getItem('lifeflow_current_user') ||
        localStorage.getItem('currentUser') ||
        localStorage.getItem('lf_currentUser');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return null;
  }

  function addon61_isAdminVisibleOnPanel(panelEl) {
    const u = addon61_getUser();
    if (u) {
      const uname = String(u.username || u.name || '').trim().toLowerCase();
      if (u.isAdmin || uname === 'admin1' || uname === 'adminnam') return true;
    }
    // ตรวจสอบจากข้อความบนหน้าต่าง Admin Panel โดยตรง (เช่น "บัญชี: admin1")
    const txt = (panelEl?.textContent || '').toLowerCase();
    return txt.includes('admin1') || txt.includes('adminnam') || txt.includes('admin control panel');
  }

  /* --- 2. สูตรคำนวณ EXP, Max HP และฉายา --- */
  function addon61_getRequiredExp(lv) {
    if (typeof window.lfExp30GetNextLevelExp === 'function') {
      return window.lfExp30GetNextLevelExp(lv);
    }
    return 100 + (Math.max(1, lv) - 1) * 50;
  }

  function addon61_getMaxHp(lv) {
    return 100 + (Math.max(1, lv) - 1) * 20;
  }

  function addon61_getRankTitle(lv) {
    if (typeof window.lfExp30GetRank === 'function') {
      const r = window.lfExp30GetRank(lv);
      return typeof r === 'string' ? r : (r?.title || r?.name || `Lv.${lv}`);
    }
    if (lv >= 30) return '👑 ปรมาจารย์แห่งกาลเวลา (Grandmaster)';
    if (lv >= 20) return '🔮 จอมเวทผู้พิชิตเป้าหมาย (Archmage)';
    if (lv >= 15) return '⚔️ อัศวินผู้พิทักษ์วินัย (Paladin)';
    if (lv >= 10) return '🛡️ นักรบผู้มุ่งมั่น (Vanguard)';
    if (lv >= 5) return '🌿 นักผจญภัยฝึกหัด (Explorer)';
    return '🌱 ผู้เริ่มต้นการเดินทาง (Novice)';
  }

  /* --- 3. CSS ให้กลมกลืนกับการ์ดของ Admin Control Panel --- */
  function addon61_injectStyles() {
    if (document.getElementById(ADDON61_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = ADDON61_STYLE_ID;
    style.textContent = `
      #${ADDON61_CARD_ID} {
        background: rgba(15, 23, 42, 0.72);
        border: 1px solid rgba(148, 163, 184, 0.22);
        border-radius: 14px;
        padding: 12px;
        margin-top: 10px;
      }
      .addon61_header_row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 6px;
        margin-bottom: 6px;
      }
      .addon61_title {
        font-weight: 700;
        font-size: 13px;
        color: #fbbf24;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .addon61_status_badge {
        font-size: 11px;
        font-weight: 700;
        padding: 3px 9px;
        border-radius: 999px;
        background: rgba(245, 158, 11, 0.16);
        color: #fde68a;
        border: 1px solid rgba(251, 191, 36, 0.35);
      }
      .addon61_sub_info {
        font-size: 11.5px;
        color: #94a3b8;
        margin-bottom: 10px;
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }
      .addon61_btn_grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .addon61_btn {
        border-radius: 10px;
        padding: 9px 8px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        transition: transform 0.12s ease;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
      }
      .addon61_btn:active {
        transform: scale(0.96);
      }
      .addon61_btn_exp100 {
        background: rgba(16, 185, 129, 0.16);
        border: 1px solid rgba(16, 185, 129, 0.45);
        color: #6ee7b7;
      }
      .addon61_btn_exp500 {
        background: rgba(59, 130, 246, 0.16);
        border: 1px solid rgba(59, 130, 246, 0.45);
        color: #93c5fd;
      }
      .addon61_btn_lvlup {
        background: rgba(245, 158, 11, 0.16);
        border: 1px solid rgba(245, 158, 11, 0.45);
        color: #fcd34d;
      }
      .addon61_btn_reset {
        background: rgba(239, 68, 68, 0.16);
        border: 1px solid rgba(239, 68, 68, 0.45);
        color: #fca5a5;
      }
    `;
    document.head.appendChild(style);
  }

  /* --- 4. แสดงแบนเนอร์ Level Up --- */
  function addon61_showLevelUpBanner(newLevel, maxHp) {
    if (typeof window.lfExp30ShowLevelUpBanner === 'function') {
      window.lfExp30ShowLevelUpBanner(newLevel);
      return;
    }
    const rankTitle = addon61_getRankTitle(newLevel);
    if (typeof window.showToast === 'function') {
      window.showToast(`🎉 LEVEL UP! สู่ Lv.${newLevel} (Max HP: ${maxHp}) • ${rankTitle}`, 'success');
    }

    const old = document.getElementById('addon61_lvlup_banner');
    if (old) old.remove();

    const banner = document.createElement('div');
    banner.id = 'addon61_lvlup_banner';
    banner.style.cssText = `
      position: fixed;
      top: 18px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 999999;
      background: linear-gradient(135deg, #f59e0b, #7c3aed);
      color: #fff;
      padding: 12px 20px;
      border-radius: 14px;
      font-weight: 700;
      font-size: 13px;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
      text-align: center;
      pointer-events: none;
    `;
    banner.innerHTML = `✨ LEVEL UP! <strong>Lv.${newLevel}</strong> • Max HP: ${maxHp}<br><span style="font-size:12px;opacity:0.95;">${rankTitle}</span>`;
    document.body.appendChild(banner);
    setTimeout(() => banner.remove(), 2800);
  }

  /* --- 5. บันทึกค่าและรีเฟรช UI --- */
  function addon61_saveAndRefresh() {
    if (typeof saveCurrentUser === 'function') saveCurrentUser();
    else if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();

    if (typeof renderAll === 'function') renderAll();
    else if (typeof window.renderAll === 'function') window.renderAll();

    if (typeof window.lfExp30RenderCompanionUI === 'function') {
      window.lfExp30RenderCompanionUI();
    }
    addon61_injectCard(true);
  }

  /* --- 6. คำสั่งควบคุม 4 ปุ่ม --- */
  function addon61_grantExp(amount) {
    const u = addon61_getUser();
    if (!u) return;
    const prevLevel = Number(u.level) || 1;

    if (typeof window.lfExp30GrantExp === 'function') {
      window.lfExp30GrantExp(amount, 'admin');
    } else {
      let lv = prevLevel;
      let exp = (Number(u.exp) || 0) + amount;
      let req = addon61_getRequiredExp(lv);

      while (exp >= req) {
        exp -= req;
        lv += 1;
        req = addon61_getRequiredExp(lv);
      }

      const maxHp = addon61_getMaxHp(lv);
      u.level = lv;
      u.exp = exp;
      u.maxHp = maxHp;

      if (lv > prevLevel) {
        u.actualHp = maxHp;
        u.hp = 100;
        addon61_showLevelUpBanner(lv, maxHp);
      } else if (typeof window.showToast === 'function') {
        window.showToast(`✨ ได้รับ +${amount} EXP (Lv.${lv} • ${exp}/${req})`, 'success');
      }
    }
    addon61_saveAndRefresh();
  }

  function addon61_instantLevelUp() {
    const u = addon61_getUser();
    if (!u) return;
    const nextLevel = (Number(u.level) || 1) + 1;
    const maxHp = addon61_getMaxHp(nextLevel);

    u.level = nextLevel;
    u.maxHp = maxHp;
    u.actualHp = maxHp;
    u.hp = 100;

    addon61_showLevelUpBanner(nextLevel, maxHp);
    addon61_saveAndRefresh();
  }

  function addon61_resetLevelAndExp() {
    const u = addon61_getUser();
    if (!u) return;
    u.level = 1;
    u.exp = 0;
    u.maxHp = 100;
    u.actualHp = 100;
    u.hp = 100;

    if (typeof window.showToast === 'function') {
      window.showToast('🔄 รีเซ็ตกลับสู่ Lv.1 / 0 EXP (HP 100/100) เรียบร้อยแล้ว', 'info');
    }
    addon61_saveAndRefresh();
  }

  /* --- 7. ค้นหากล่องการ์ด "เครื่องมือทดสอบระบบ" และแทรกการ์ดใหม่ต่อท้ายทันที --- */
  function addon61_findTargetAnchor() {
    // หาปุ่ม "ล้างห้องแชทสาธารณะ" หรือ "กู้คืนตารางเรียน" แล้วไต่ขึ้นไปหาการ์ด "เครื่องมือทดสอบระบบ"
    const buttons = document.querySelectorAll('button');
    for (let i = 0; i < buttons.length; i++) {
      const btnText = buttons[i].textContent || '';
      if (btnText.includes('ล้างห้องแชทสาธารณะ') || btnText.includes('กู้คืนตารางเรียน')) {
        let el = buttons[i].parentElement;
        while (el && el !== document.body) {
          if (
            el.textContent &&
            el.textContent.includes('เครื่องมือทดสอบระบบ') &&
            !el.textContent.includes('ADMIN CONTROL PANEL')
          ) {
            return el; // คืนค่าการ์ด "เครื่องมือทดสอบระบบ" เพื่อแทรกการ์ดใหม่ต่อท้ายการ์ดนี้
          }
          el = el.parentElement;
        }
      }
    }
    return null;
  }

  function addon61_injectCard(forceUpdate) {
    if (addon61_lock) return;
    const systemToolsCard = addon61_findTargetAnchor();
    if (!systemToolsCard || !systemToolsCard.parentElement) return;

    const container = systemToolsCard.parentElement;
    if (!addon61_isAdminVisibleOnPanel(container)) return;

    const existing = document.getElementById(ADDON61_CARD_ID);
    if (existing && !forceUpdate) return;

    addon61_lock = true;
    try {
      addon61_injectStyles();

      // ลบของเก่า (59, 60, 61) เพื่ออัปเดตค่าล่าสุด
      ['addon59_exp_control_card', 'addon60_exp_control_card', ADDON61_CARD_ID].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.remove();
      });

      const u = addon61_getUser() || {};
      const lv = Number(u.level) || 1;
      const exp = Number(u.exp) || 0;
      const reqExp = addon61_getRequiredExp(lv);
      const maxHp = addon61_getMaxHp(lv);
      const actualHp = Number(u.actualHp ?? maxHp);
      const rankTitle = addon61_getRankTitle(lv);

      const card = document.createElement('div');
      card.id = ADDON61_CARD_ID;
      card.innerHTML = `
        <div class="addon61_header_row">
          <div class="addon61_title">✨ ควบคุมเลเวล &amp; EXP (Level &amp; EXP)</div>
          <div class="addon61_status_badge">Lv.${lv} • EXP: ${exp}/${reqExp}</div>
        </div>
        <div class="addon61_sub_info">
          <span>❤️ HP: <strong>${actualHp}/${maxHp}</strong></span>
          <span>🏅 ฉายา: <strong>${rankTitle}</strong></span>
        </div>
        <div class="addon61_btn_grid">
          <button type="button" id="addon61_btn_add100" class="addon61_btn addon61_btn_exp100">
            ➕ เพิ่ม +100 EXP
          </button>
          <button type="button" id="addon61_btn_add500" class="addon61_btn addon61_btn_exp500">
            ⚡ เพิ่ม +500 EXP
          </button>
          <button type="button" id="addon61_btn_lvlup" class="addon61_btn addon61_btn_lvlup">
            🆙 อัป +1 เลเวลทันที
          </button>
          <button type="button" id="addon61_btn_reset" class="addon61_btn addon61_btn_reset">
            🔄 รีเซ็ต Lv.1 / 0 EXP
          </button>
        </div>
      `;

      // แทรกต่อจากกล่อง "เครื่องมือทดสอบระบบ" โดยตรง
      systemToolsCard.insertAdjacentElement('afterend', card);

      // ปรับให้กล่อง Admin เลื่อนลงดูด้านล่างได้บนมือถือ
      container.style.maxHeight = '82vh';
      container.style.overflowY = 'auto';

      document.getElementById('addon61_btn_add100')?.addEventListener('click', () => addon61_grantExp(100));
      document.getElementById('addon61_btn_add500')?.addEventListener('click', () => addon61_grantExp(500));
      document.getElementById('addon61_btn_lvlup')?.addEventListener('click', addon61_instantLevelUp);
      document.getElementById('addon61_btn_reset')?.addEventListener('click', addon61_resetLevelAndExp);
    } finally {
      addon61_lock = false;
    }
  }

  /* --- 8. ตรวจจับทุกครั้งที่เปิดหน้าต่าง Admin Control Panel --- */
  function addon61_initWatcher() {
    addon61_injectCard(false);

    if (document.body) {
      const obs = new MutationObserver(() => {
        if (!addon61_lock && !document.getElementById(ADDON61_CARD_ID)) {
          addon61_injectCard(false);
        }
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }

    document.addEventListener('click', () => {
      setTimeout(() => addon61_injectCard(false), 60);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addon61_initWatcher);
  } else {
    addon61_initWatcher();
  }
})();
/* === 62. ADMIN REAL-TIME USER MANAGEMENT & SAFE FIREBASE PATCHING === */
(function initAddon62() {
  const ADDON62_MODAL_ID = 'addon62_user_manager_modal';
  const ADDON62_STYLE_ID = 'addon62_user_manager_styles';
  const ADDON62_TOP_BTN_ID = 'addon62_top_users_btn';
  const ADDON62_PANEL_BTN_ID = 'addon62_panel_users_btn';

  let addon62_domLock = false;
  let addon62_usersCache = {};
  let addon62_selectedUserKey = null;
  let addon62_searchQuery = '';
  let addon62_isFetching = false;
  let addon62_isPatching = false;

  /* --- 1. ดึงข้อมูลบัญชีปัจจุบัน & ตรวจสอบสิทธิ์แอดมิน --- */
  function addon62_getCurrentUser() {
    try {
      if (typeof currentUser !== 'undefined' && currentUser) return currentUser;
    } catch (e) {}
    if (window.currentUser) return window.currentUser;
    try {
      const saved =
        localStorage.getItem('lifeflow_current_user') ||
        localStorage.getItem('currentUser') ||
        localStorage.getItem('lf_currentUser');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return null;
  }

  function addon62_isAdmin() {
    const u = addon62_getCurrentUser();
    if (!u) return false;
    const uname = String(u.username || u.name || u.id || '').trim().toLowerCase();
    return Boolean(u.isAdmin || uname === 'admin1' || uname === 'adminnam');
  }

  function addon62_getFirebaseUrl() {
    try {
      if (typeof FIREBASE_DB_URL !== 'undefined' && FIREBASE_DB_URL) {
        return String(FIREBASE_DB_URL).replace(/\/+$/, '');
      }
    } catch (e) {}
    if (window.FIREBASE_DB_URL) {
      return String(window.FIREBASE_DB_URL).replace(/\/+$/, '');
    }
    return '';
  }

  function addon62_escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function addon62_getTodayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addon62_getMaxHpForLevel(lv) {
    return 100 + (Math.max(1, Number(lv) || 1) - 1) * 20;
  }

  function addon62_toast(msg, type = 'success') {
    if (typeof window.showToast === 'function') {
      window.showToast(msg, type);
      return;
    }
    const old = document.getElementById('addon62_toast');
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'addon62_toast';
    el.style.cssText = `
      position: fixed;
      top: calc(16px + env(safe-area-inset-top, 0px));
      left: 50%;
      transform: translateX(-50%);
      z-index: 9999999;
      background: ${type === 'error' ? '#dc2626' : '#0f172a'};
      color: #f8fafc;
      border: 1px solid ${type === 'error' ? '#f87171' : 'rgba(56, 189, 248, 0.5)'};
      padding: 10px 16px;
      border-radius: 12px;
      font-size: 13px;
      font-weight: 700;
      box-shadow: 0 10px 25px rgba(0,0,0,0.45);
      max-width: 90vw;
      text-align: center;
    `;
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  /* --- 2. ฉีด CSS สำหรับปุ่มลัดและ Modal เต็มจอ (iOS/Android Safe Area) --- */
  function addon62_injectStyles() {
    if (document.getElementById(ADDON62_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = ADDON62_STYLE_ID;
    style.textContent = `
      #${ADDON62_TOP_BTN_ID} {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        background: linear-gradient(135deg, rgba(14, 165, 233, 0.22), rgba(99, 102, 241, 0.25));
        border: 1px solid rgba(56, 189, 248, 0.55);
        color: #7dd3fc;
        font-size: 11px;
        font-weight: 800;
        padding: 5px 9px;
        border-radius: 999px;
        cursor: pointer;
        margin-right: 6px;
        box-shadow: 0 2px 10px rgba(14, 165, 233, 0.2);
        transition: transform 0.12s ease;
      }
      #${ADDON62_TOP_BTN_ID}:active {
        transform: scale(0.95);
      }

      #${ADDON62_PANEL_BTN_ID} {
        width: 100%;
        margin-top: 10px;
        padding: 11px 12px;
        border-radius: 12px;
        border: 1px solid rgba(56, 189, 248, 0.5);
        background: linear-gradient(135deg, rgba(2, 132, 199, 0.28), rgba(79, 70, 229, 0.28));
        color: #e0f2fe;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        transition: transform 0.12s ease;
      }
      #${ADDON62_PANEL_BTN_ID}:active {
        transform: scale(0.98);
      }

      #${ADDON62_MODAL_ID} {
        position: fixed;
        inset: 0;
        width: 100vw;
        height: 100dvh;
        z-index: 999990;
        background: #070b14;
        color: #f1f5f9;
        display: flex;
        flex-direction: column;
        padding-top: env(safe-area-inset-top, 0px);
        padding-bottom: env(safe-area-inset-bottom, 0px);
        overflow: hidden;
        font-family: inherit;
      }

      .addon62_topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 14px;
        background: rgba(15, 23, 42, 0.95);
        border-bottom: 1px solid rgba(148, 163, 184, 0.18);
        flex-shrink: 0;
        gap: 8px;
      }
      .addon62_topbar_title {
        font-size: 15px;
        font-weight: 800;
        color: #38bdf8;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .addon62_icon_btn {
        background: rgba(30, 41, 59, 0.9);
        border: 1px solid rgba(148, 163, 184, 0.25);
        color: #e2e8f0;
        border-radius: 10px;
        padding: 7px 11px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }
      .addon62_icon_btn:active {
        transform: scale(0.96);
      }

      .addon62_search_bar {
        display: flex;
        gap: 8px;
        padding: 10px 14px;
        background: rgba(15, 23, 42, 0.7);
        border-bottom: 1px solid rgba(148, 163, 184, 0.12);
        flex-shrink: 0;
      }
      .addon62_search_input {
        flex: 1;
        background: #0f172a;
        border: 1px solid rgba(56, 189, 248, 0.35);
        color: #f8fafc;
        border-radius: 10px;
        padding: 9px 12px;
        font-size: 16px !important; /* ป้องกัน iOS Safari ซูมอัตโนมัติ */
        outline: none;
      }
      .addon62_search_input:focus {
        border-color: #38bdf8;
      }

      .addon62_scroll_body {
        flex: 1;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        padding: 12px 14px calc(24px + env(safe-area-inset-bottom, 0px));
      }

      .addon62_user_card {
        background: rgba(15, 23, 42, 0.85);
        border: 1px solid rgba(148, 163, 184, 0.18);
        border-radius: 14px;
        padding: 12px;
        margin-bottom: 10px;
        cursor: pointer;
        transition: border-color 0.15s ease, transform 0.12s ease;
      }
      .addon62_user_card:active {
        transform: scale(0.99);
        border-color: #38bdf8;
      }
      .addon62_user_top {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 8px;
      }
      .addon62_avatar {
        width: 42px;
        height: 42px;
        border-radius: 50%;
        object-fit: cover;
        background: #1e293b;
        border: 1px solid rgba(56, 189, 248, 0.4);
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 800;
        font-size: 16px;
        color: #7dd3fc;
        flex-shrink: 0;
        overflow: hidden;
      }
      .addon62_avatar img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .addon62_user_meta {
        flex: 1;
        min-width: 0;
      }
      .addon62_user_name {
        font-size: 14px;
        font-weight: 800;
        color: #f8fafc;
        display: flex;
        align-items: center;
        gap: 6px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .addon62_user_id {
        font-size: 11px;
        color: #94a3b8;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .addon62_status_dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        display: inline-block;
        flex-shrink: 0;
      }
      .addon62_badges_row {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .addon62_badge {
        font-size: 11px;
        font-weight: 700;
        padding: 3px 8px;
        border-radius: 8px;
        background: rgba(30, 41, 59, 0.9);
        border: 1px solid rgba(148, 163, 184, 0.2);
        color: #cbd5e1;
      }

      /* แผงควบคุมรายบุคคล (User Action Panel) */
      .addon62_section_box {
        background: rgba(15, 23, 42, 0.88);
        border: 1px solid rgba(148, 163, 184, 0.2);
        border-radius: 14px;
        padding: 12px;
        margin-bottom: 12px;
      }
      .addon62_sec_title {
        font-size: 13px;
        font-weight: 800;
        color: #38bdf8;
        margin-bottom: 8px;
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .addon62_grid_2 {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .addon62_grid_3 {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 7px;
      }
      .addon62_act_btn {
        border-radius: 10px;
        padding: 9px 8px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        border: 1px solid rgba(148, 163, 184, 0.28);
        background: rgba(30, 41, 59, 0.9);
        color: #f1f5f9;
        text-align: center;
        transition: transform 0.1s ease, opacity 0.15s ease;
      }
      .addon62_act_btn:active {
        transform: scale(0.96);
      }
      .addon62_act_btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .addon62_btn_green {
        background: rgba(16, 185, 129, 0.18);
        border-color: rgba(16, 185, 129, 0.45);
        color: #6ee7b7;
      }
      .addon62_btn_blue {
        background: rgba(59, 130, 246, 0.18);
        border-color: rgba(59, 130, 246, 0.45);
        color: #93c5fd;
      }
      .addon62_btn_amber {
        background: rgba(245, 158, 11, 0.18);
        border-color: rgba(245, 158, 11, 0.45);
        color: #fcd34d;
      }
      .addon62_btn_red {
        background: rgba(239, 68, 68, 0.18);
        border-color: rgba(239, 68, 68, 0.45);
        color: #fca5a5;
      }
      .addon62_custom_row {
        display: flex;
        gap: 8px;
        margin-top: 8px;
      }
      .addon62_num_input {
        flex: 1;
        background: #090d16;
        border: 1px solid rgba(148, 163, 184, 0.35);
        color: #fff;
        border-radius: 10px;
        padding: 8px 10px;
        font-size: 16px !important;
      }
    `;
    document.head.appendChild(style);
  }

  /* --- 3. Firebase Safe Cloud Read & PATCH (ห้ามใช้ PUT ทับทั้งก้อน) --- */
  async function addon62_fetchAllUsers() {
    if (!addon62_isAdmin()) return;
    const dbUrl = addon62_getFirebaseUrl();
    if (!dbUrl) {
      addon62_toast('❌ ไม่พบ FIREBASE_DB_URL ในระบบ', 'error');
      return;
    }

    addon62_isFetching = true;
    addon62_renderModalContent();

    try {
      const res = await fetch(`${dbUrl}/users.json?t=${Date.now()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      addon62_usersCache = data && typeof data === 'object' ? data : {};
    } catch (err) {
      console.error('[Addon62] Fetch users failed:', err);
      addon62_toast('❌ โหลดรายชื่อผู้ใช้งานไม่สำเร็จ', 'error');
    } finally {
      addon62_isFetching = false;
      addon62_renderModalContent();
    }
  }

  async function addon62_fetchSingleUser(userKey) {
    const dbUrl = addon62_getFirebaseUrl();
    if (!dbUrl || !userKey) return null;
    const res = await fetch(`${dbUrl}/users/${encodeURIComponent(userKey)}.json?t=${Date.now()}`);
    if (!res.ok) throw new Error(`GET user failed: ${res.status}`);
    const latest = await res.json();
    if (latest && typeof latest === 'object') {
      addon62_usersCache[userKey] = latest;
    }
    return latest;
  }

  async function addon62_safePatchUser(userKey, buildPatchFn, successMsg) {
    if (!addon62_isAdmin() || addon62_isPatching) return;
    const dbUrl = addon62_getFirebaseUrl();
    if (!dbUrl) {
      addon62_toast('❌ ไม่พบ FIREBASE_DB_URL', 'error');
      return;
    }

    addon62_isPatching = true;
    addon62_renderModalContent();

    try {
      // 1. GET ข้อมูลล่าสุดของผู้ใช้รายนั้นก่อนเสมอ
      const latestUser = await addon62_fetchSingleUser(userKey);
      if (!latestUser) throw new Error('ไม่พบข้อมูลผู้ใช้ในฐานข้อมูล');

      // 2. สร้างเฉพาะฟิลด์ที่ต้องการ PATCH
      const patchPayload = buildPatchFn(latestUser);
      if (!patchPayload || typeof patchPayload !== 'object') return;

      // 3. ส่ง PATCH เฉพาะฟิลด์ที่แก้ไข (ไม่ทับ items หรือ proofLogs)
      const patchRes = await fetch(`${dbUrl}/users/${encodeURIComponent(userKey)}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patchPayload)
      });
      if (!patchRes.ok) throw new Error(`PATCH failed: ${patchRes.status}`);

      // 4. อัปเดต Cache ในหน้าต่างแอดมิน
      const updatedUser = Object.assign({}, latestUser, patchPayload);
      addon62_usersCache[userKey] = updatedUser;

      // 5. หากเป็นบัญชีที่กำลังล็อกอินอยู่ในเครื่องนี้ ให้อัปเดต State & UI ทันที
      const me = addon62_getCurrentUser();
      const targetId = String(latestUser.id || userKey);
      const myId = me ? String(me.id || me.username || '') : '';
      if (me && (myId === targetId || myId === String(userKey))) {
        Object.assign(me, patchPayload);
        if (typeof saveCurrentUser === 'function') saveCurrentUser();
        else if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();

        if (typeof renderAll === 'function') renderAll();
        else if (typeof window.renderAll === 'function') window.renderAll();

        if (typeof window.lfExp30RenderCompanionUI === 'function') {
          window.lfExp30RenderCompanionUI();
        }
      }

      if (successMsg) addon62_toast(successMsg, 'success');
    } catch (err) {
      console.error('[Addon62] Safe patch error:', err);
      addon62_toast(`❌ บันทึกไม่สำเร็จ: ${err.message}`, 'error');
    } finally {
      addon62_isPatching = false;
      addon62_renderModalContent();
    }
  }

  /* --- 4. คำสั่งจัดการผู้ใช้งานรายบุคคล (Admin Actions) --- */
  function addon62_actionPoints(userKey, delta, exactValue = null) {
    addon62_safePatchUser(
      userKey,
      (u) => {
        const curPts = Number(u.points) || 0;
        const nextPts = exactValue !== null ? Math.max(0, Number(exactValue) || 0) : Math.max(0, curPts + delta);
        return { points: nextPts };
      },
      exactValue !== null
        ? `💎 กำหนดแต้มเป็น ${Math.max(0, Number(exactValue) || 0)} pts เรียบร้อย`
        : `💎 อัปเดตแต้ม (${delta >= 0 ? '+' + delta : delta} pts) เรียบร้อย`
    );
  }

  function addon62_actionLevel(userKey, mode) {
    addon62_safePatchUser(
      userKey,
      (u) => {
        const curLv = Math.max(1, Number(u.level) || 1);
        let nextLv = curLv;
        let nextExp = Number(u.exp) || 0;

        if (mode === '+1') {
          nextLv = curLv + 1;
        } else if (mode === '+5') {
          nextLv = curLv + 5;
        } else if (mode === 'reset') {
          nextLv = 1;
          nextExp = 0;
        }

        const nextMaxHp = addon62_getMaxHpForLevel(nextLv);
        return {
          level: nextLv,
          exp: nextExp,
          maxHp: nextMaxHp,
          actualHp: nextMaxHp,
          hp: 100
        };
      },
      mode === 'reset'
        ? '🔄 รีเซ็ตเป็น Lv.1 และฟื้นฟู HP 100% เรียบร้อย'
        : `🆙 อัปเลเวล (${mode}) พร้อมฟื้นฟู HP เต็ม 100% เรียบร้อย`
    );
  }

  function addon62_actionCompleteDailyQuest(userKey) {
    addon62_safePatchUser(
      userKey,
      (u) => {
        const today = addon62_getTodayKey();
        const dq = u.dailyQuest && typeof u.dailyQuest === 'object' ? Object.assign({}, u.dailyQuest) : {};
        const rewardPts = Number(dq.rewardPoints || dq.reward || 50);
        const rewardExp = Number(dq.rewardExp || 40);
        const rewardHp = Number(dq.rewardHp || 15);

        const curLv = Math.max(1, Number(u.level) || 1);
        const maxHp = Number(u.maxHp) || addon62_getMaxHpForLevel(curLv);
        const curActualHp = Number(u.actualHp ?? maxHp);
        const nextActualHp = Math.min(maxHp, curActualHp + rewardHp);
        const nextHpPct = Math.min(100, Math.round((nextActualHp / maxHp) * 100));

        // คำนวณ EXP และเลเวลอัปหากเกินหลอด
        let nextLv = curLv;
        let nextExp = (Number(u.exp) || 0) + rewardExp;
        let reqExp =
          typeof window.lfExp30GetNextLevelExp === 'function'
            ? window.lfExp30GetNextLevelExp(nextLv)
            : 100 + (nextLv - 1) * 50;

        while (nextExp >= reqExp) {
          nextExp -= reqExp;
          nextLv += 1;
          reqExp =
            typeof window.lfExp30GetNextLevelExp === 'function'
              ? window.lfExp30GetNextLevelExp(nextLv)
              : 100 + (nextLv - 1) * 50;
        }

        const finalMaxHp = addon62_getMaxHpForLevel(nextLv);
        const finalActualHp = nextLv > curLv ? finalMaxHp : nextActualHp;
        const finalHpPct = nextLv > curLv ? 100 : nextHpPct;

        dq.date = dq.date || today;
        dq.completed = true;
        dq.status = 'completed';
        dq.completedAt = Date.now();
        dq.shameBanner = '';

        return {
          points: (Number(u.points) || 0) + rewardPts,
          level: nextLv,
          exp: nextExp,
          maxHp: finalMaxHp,
          actualHp: finalActualHp,
          hp: finalHpPct,
          shameBanner: '',
          dailyQuest: dq
        };
      },
      '✅ สั่งผ่านเควสประจำวัน มอบรางวัล และปลดป้ายประจานเรียบร้อย!'
    );
  }

  function addon62_actionGiveItem(userKey, category, itemKey, qty, label) {
    addon62_safePatchUser(
      userKey,
      (u) => {
        if (category === 'inv') {
          const nextInv = Object.assign({}, u.inv && typeof u.inv === 'object' ? u.inv : {});
          nextInv[itemKey] = Math.max(0, (Number(nextInv[itemKey]) || 0) + qty);
          return { inv: nextInv };
        } else {
          const nextArsenal = Object.assign(
            {},
            u.pvpArsenal && typeof u.pvpArsenal === 'object' ? u.pvpArsenal : {}
          );
          nextArsenal[itemKey] = Math.max(0, (Number(nextArsenal[itemKey]) || 0) + qty);
          return { pvpArsenal: nextArsenal };
        }
      },
      `🎁 มอบ "${label}" (+${qty}) เข้ากระเป๋าเรียบร้อย`
    );
  }

  /* --- 5. เปิด / ปิด / วาดหน้าต่าง Modal เต็มจอ --- */
  function addon62_openUserManagerModal() {
    if (!addon62_isAdmin()) return;
    addon62_injectStyles();

    let modal = document.getElementById(ADDON62_MODAL_ID);
    if (!modal) {
      modal = document.createElement('div');
      modal.id = ADDON62_MODAL_ID;
      document.body.appendChild(modal);
    }

    addon62_selectedUserKey = null;
    addon62_renderModalContent();
    addon62_fetchAllUsers();
  }

  function addon62_closeUserManagerModal() {
    const modal = document.getElementById(ADDON62_MODAL_ID);
    if (modal) modal.remove();
    addon62_selectedUserKey = null;
  }

  function addon62_renderModalContent() {
    const modal = document.getElementById(ADDON62_MODAL_ID);
    if (!modal) return;

    if (addon62_selectedUserKey && addon62_usersCache[addon62_selectedUserKey]) {
      addon62_renderUserDetailView(modal, addon62_selectedUserKey, addon62_usersCache[addon62_selectedUserKey]);
    } else {
      addon62_renderUserListView(modal);
    }
  }

  /* --- 5A. หน้าแสดงรายชื่อผู้ใช้งานทั้งหมด --- */
  function addon62_renderUserListView(modal) {
    const entries = Object.entries(addon62_usersCache || {});
    const q = addon62_searchQuery.trim().toLowerCase();

    const filtered = entries.filter(([key, u]) => {
      if (!u || typeof u !== 'object') return false;
      if (!q) return true;
      const name = String(u.displayName || u.name || u.username || '').toLowerCase();
      const id = String(u.id || key).toLowerCase();
      return name.includes(q) || id.includes(q);
    });

    const now = Date.now();
    const today = addon62_getTodayKey();

    let cardsHtml = '';
    if (addon62_isFetching && entries.length === 0) {
      cardsHtml = `<div style="text-align:center;padding:40px 16px;color:#94a3b8;">⏳ กำลังดึงข้อมูลผู้ใช้งานจากเซิร์ฟเวอร์...</div>`;
    } else if (filtered.length === 0) {
      cardsHtml = `<div style="text-align:center;padding:40px 16px;color:#94a3b8;">ไม่พบผู้ใช้งานที่ตรงกับคำค้นหา</div>`;
    } else {
      cardsHtml = filtered
        .map(([key, u]) => {
          const displayName = addon62_escapeHtml(u.displayName || u.name || u.username || key);
          const uid = addon62_escapeHtml(u.id || key);
          const lv = Number(u.level) || 1;
          const pts = Number(u.points) || 0;
          const hp = Number(u.hp ?? 100);

          const lastSeen = Number(u.lastActive || u.lastSeen || u.updatedAt || 0);
          const isOnline = Boolean(u.isOnline) || (lastSeen > 0 && now - lastSeen < 5 * 60 * 1000);

          const dq = u.dailyQuest && typeof u.dailyQuest === 'object' ? u.dailyQuest : {};
          const isDqDone = Boolean(dq.completed || dq.status === 'completed') && (!dq.date || dq.date === today);

          const invObj = u.inv && typeof u.inv === 'object' ? u.inv : {};
          const pvpObj = u.pvpArsenal && typeof u.pvpArsenal === 'object' ? u.pvpArsenal : {};
          const totalItems =
            Object.values(invObj).reduce((s, v) => s + (Number(v) || 0), 0) +
            Object.values(pvpObj).reduce((s, v) => s + (Number(v) || 0), 0);

          const avatarHtml = u.avatar && String(u.avatar).startsWith('http')
            ? `<img src="${addon62_escapeHtml(u.avatar)}" alt="">`
            : addon62_escapeHtml(String(u.displayName || u.name || u.username || key).charAt(0).toUpperCase());

          return `
            <div class="addon62_user_card" data-user-key="${addon62_escapeHtml(key)}">
              <div class="addon62_user_top">
                <div class="addon62_avatar">${avatarHtml}</div>
                <div class="addon62_user_meta">
                  <div class="addon62_user_name">
                    <span class="addon62_status_dot" style="background:${isOnline ? '#22c55e' : '#64748b'};"></span>
                    <span>${displayName}</span>
                  </div>
                  <div class="addon62_user_id">ID: ${uid} • ${isOnline ? '🟢 Online' : '⚪ Offline'}</div>
                </div>
                <div style="color:#38bdf8;font-size:12px;font-weight:800;">จัดการ ›</div>
              </div>
              <div class="addon62_badges_row">
                <span class="addon62_badge" style="color:#fcd34d;">⭐ Lv.${lv}</span>
                <span class="addon62_badge" style="color:#7dd3fc;">💎 ${pts} PTS</span>
                <span class="addon62_badge" style="color:${hp <= 30 ? '#fca5a5' : '#6ee7b7'};">❤️ HP ${hp}%</span>
                <span class="addon62_badge" style="color:${isDqDone ? '#6ee7b7' : '#fdba74'};">
                  ${isDqDone ? '✅ เควสวันนี้ผ่านแล้ว' : '⏳ เควสยังไม่เสร็จ'}
                </span>
                <span class="addon62_badge">🎒 กระเป๋า: ${totalItems} ชิ้น</span>
              </div>
            </div>
          `;
        })
        .join('');
    }

    modal.innerHTML = `
      <div class="addon62_topbar">
        <div class="addon62_topbar_title">👥 จัดการผู้ใช้งาน (${filtered.length}/${entries.length})</div>
        <div style="display:flex;gap:6px;">
          <button type="button" id="addon62_refresh_btn" class="addon62_icon_btn">
            ${addon62_isFetching ? '⏳...' : '🔄 รีเฟรช'}
          </button>
          <button type="button" id="addon62_close_btn" class="addon62_icon_btn" style="color:#fca5a5;">✕ ปิด</button>
        </div>
      </div>
      <div class="addon62_search_bar">
        <input
          type="text"
          id="addon62_search_input"
          class="addon62_search_input"
          placeholder="🔍 ค้นหาด้วยชื่อ หรือ User ID..."
          value="${addon62_escapeHtml(addon62_searchQuery)}"
        />
      </div>
      <div class="addon62_scroll_body">
        ${cardsHtml}
      </div>
    `;

    document.getElementById('addon62_close_btn')?.addEventListener('click', addon62_closeUserManagerModal);
    document.getElementById('addon62_refresh_btn')?.addEventListener('click', addon62_fetchAllUsers);

    const searchInput = document.getElementById('addon62_search_input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        addon62_searchQuery = e.target.value;
        const pos = e.target.selectionStart;
        addon62_renderModalContent();
        const nextInput = document.getElementById('addon62_search_input');
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange(pos, pos);
        }
      });
    }

    modal.querySelectorAll('.addon62_user_card').forEach((card) => {
      card.addEventListener('click', () => {
        const key = card.getAttribute('data-user-key');
        if (key) {
          addon62_selectedUserKey = key;
          addon62_renderModalContent();
        }
      });
    });
  }

  /* --- 5B. หน้าแผงควบคุมผู้ใช้งานรายบุคคล (User Action Panel) --- */
  function addon62_renderUserDetailView(modal, userKey, u) {
    const displayName = addon62_escapeHtml(u.displayName || u.name || u.username || userKey);
    const uid = addon62_escapeHtml(u.id || userKey);
    const lv = Math.max(1, Number(u.level) || 1);
    const exp = Number(u.exp) || 0;
    const pts = Number(u.points) || 0;
    const maxHp = Number(u.maxHp) || addon62_getMaxHpForLevel(lv);
    const actualHp = Number(u.actualHp ?? maxHp);
    const hpPct = Number(u.hp ?? 100);

    const inv = u.inv && typeof u.inv === 'object' ? u.inv : {};
    const pvp = u.pvpArsenal && typeof u.pvpArsenal === 'object' ? u.pvpArsenal : {};
    const dq = u.dailyQuest && typeof u.dailyQuest === 'object' ? u.dailyQuest : {};
    const isDqDone = Boolean(dq.completed || dq.status === 'completed');
    const disabledAttr = addon62_isPatching ? 'disabled' : '';

    modal.innerHTML = `
      <div class="addon62_topbar">
        <button type="button" id="addon62_back_btn" class="addon62_icon_btn">‹ กลับรายชื่อ</button>
        <div class="addon62_topbar_title" style="font-size:13px;">🛠️ จัดการ: ${displayName}</div>
        <button type="button" id="addon62_close_detail_btn" class="addon62_icon_btn" style="color:#fca5a5;">✕</button>
      </div>

      <div class="addon62_scroll_body">
        <!-- ข้อมูลสรุปสถานะปัจจุบัน -->
        <div class="addon62_section_box" style="border-color:rgba(56,189,248,0.4);">
          <div style="font-size:15px;font-weight:800;color:#f8fafc;margin-bottom:4px;">${displayName}</div>
          <div style="font-size:11.5px;color:#94a3b8;margin-bottom:10px;">User ID: ${uid}</div>
          <div class="addon62_badges_row">
            <span class="addon62_badge" style="color:#fcd34d;">⭐ Lv.${lv} (EXP: ${exp})</span>
            <span class="addon62_badge" style="color:#7dd3fc;">💎 ${pts} PTS</span>
            <span class="addon62_badge" style="color:#6ee7b7;">❤️ HP ${hpPct}% (${actualHp}/${maxHp})</span>
            <span class="addon62_badge" style="color:${isDqDone ? '#6ee7b7' : '#fdba74'};">
              ${isDqDone ? '✅ เควสประจำวันผ่านแล้ว' : '⏳ ยังไม่ผ่านเควส'}
            </span>
          </div>
        </div>

        <!-- 1. จัดการแต้ม (Points) -->
        <div class="addon62_section_box">
          <div class="addon62_sec_title">
            <span>💎 จัดการแต้ม (Points)</span>
            <span style="color:#7dd3fc;">${pts} pts</span>
          </div>
          <div class="addon62_grid_2">
            <button type="button" class="addon62_act_btn addon62_btn_green" data-pts-delta="50" ${disabledAttr}>+50 แต้ม</button>
            <button type="button" class="addon62_act_btn addon62_btn_green" data-pts-delta="200" ${disabledAttr}>+200 แต้ม</button>
            <button type="button" class="addon62_act_btn addon62_btn_blue" data-pts-delta="1000" ${disabledAttr}>+1000 แต้ม</button>
            <button type="button" class="addon62_act_btn addon62_btn_red" data-pts-delta="-50" ${disabledAttr}>-50 แต้ม</button>
          </div>
          <div class="addon62_custom_row">
            <input type="number" id="addon62_custom_pts_input" class="addon62_num_input" placeholder="ระบุจำนวนแต้ม..." value="${pts}" />
            <button type="button" id="addon62_set_pts_btn" class="addon62_act_btn addon62_btn_amber" style="padding:0 14px;" ${disabledAttr}>ตั้งค่าแต้ม</button>
          </div>
        </div>

        <!-- 2. จัดการเลเวล & EXP -->
        <div class="addon62_section_box">
          <div class="addon62_sec_title">
            <span>🆙 จัดการเลเวล &amp; HP</span>
            <span style="color:#fcd34d;">Lv.${lv} • MaxHP ${maxHp}</span>
          </div>
          <div class="addon62_grid_3">
            <button type="button" class="addon62_act_btn addon62_btn_amber" data-lv-mode="+1" ${disabledAttr}>+1 เลเวลทันที</button>
            <button type="button" class="addon62_act_btn addon62_btn_blue" data-lv-mode="+5" ${disabledAttr}>+5 เลเวล</button>
            <button type="button" class="addon62_act_btn addon62_btn_red" data-lv-mode="reset" ${disabledAttr}>รีเซ็ต Lv.1</button>
          </div>
        </div>

        <!-- 3. สั่งผ่านภารกิจประจำวันทันที -->
        <div class="addon62_section_box">
          <div class="addon62_sec_title">
            <span>✅ ภารกิจประจำวัน (Daily Quest)</span>
            <span style="color:${isDqDone ? '#6ee7b7' : '#fdba74'};">${isDqDone ? 'สำเร็จแล้ว' : 'รอดำเนินการ'}</span>
          </div>
          <button type="button" id="addon62_complete_dq_btn" class="addon62_act_btn addon62_btn_green" style="width:100%;padding:11px;" ${disabledAttr}>
            ✅ สั่งผ่านภารกิจประจำวันทันที + มอบรางวัล + ปลดป้ายประจาน
          </button>
        </div>

        <!-- 4. มอบไอเทมเข้ากระเป๋า -->
        <div class="addon62_section_box">
          <div class="addon62_sec_title">
            <span>🎁 มอบไอเทมเข้ากระเป๋า (Give Items)</span>
          </div>
          <div class="addon62_grid_2">
            <button type="button" class="addon62_act_btn addon62_btn_blue" data-give="inv:skip:1:บัตรข้ามภารกิจ" ${disabledAttr}>
              🎫 บัตรข้ามภารกิจ +1 (มี ${Number(inv.skip) || 0})
            </button>
            <button type="button" class="addon62_act_btn addon62_btn_blue" data-give="inv:skip:5:บัตรข้ามภารกิจ" ${disabledAttr}>
              🎫 บัตรข้ามภารกิจ +5
            </button>
            <button type="button" class="addon62_act_btn addon62_btn_blue" data-give="inv:freeze:1:บัตรแช่แข็ง" ${disabledAttr}>
              ❄️ บัตรแช่แข็ง +1 (มี ${Number(inv.freeze) || 0})
            </button>
            <button type="button" class="addon62_act_btn addon62_btn_blue" data-give="inv:freeze:5:บัตรแช่แข็ง" ${disabledAttr}>
              ❄️ บัตรแช่แข็ง +5
            </button>
            <button type="button" class="addon62_act_btn addon62_btn_amber" data-give="pvp:point_bomb:1:ระเบิดตัดแต้ม" ${disabledAttr}>
              💣 ระเบิดตัดแต้ม +1 (มี ${Number(pvp.point_bomb) || 0})
            </button>
            <button type="button" class="addon62_act_btn addon62_btn_amber" data-give="pvp:hp_shock:1:สายฟ้ากระชากเลือด" ${disabledAttr}>
              ⚡ สายฟ้ากระชากเลือด +1 (มี ${Number(pvp.hp_shock) || 0})
            </button>
            <button type="button" class="addon62_act_btn addon62_btn_amber" data-give="pvp:point_leech:1:มือขโมยแต้ม" ${disabledAttr}>
              🧤 มือขโมยแต้ม +1 (มี ${Number(pvp.point_leech) || 0})
            </button>
            <button type="button" class="addon62_act_btn addon62_btn_red" data-give="pvp:meteor_strike:1:อุกกาบาตทำลายล้าง" ${disabledAttr}>
              ☄️ อุกกาบาตทำลายล้าง +1 (มี ${Number(pvp.meteor_strike) || 0})
            </button>
            <button type="button" class="addon62_act_btn addon62_btn_green" style="grid-column:span 2;" data-give="pvp:mirror_shield:1:โล่สะท้อนการโจมตี" ${disabledAttr}>
              🛡️ โล่สะท้อนการโจมตี +1 (มี ${Number(pvp.mirror_shield) || 0})
            </button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('addon62_back_btn')?.addEventListener('click', () => {
      addon62_selectedUserKey = null;
      addon62_renderModalContent();
    });
    document.getElementById('addon62_close_detail_btn')?.addEventListener('click', addon62_closeUserManagerModal);

    // Event ปุ่มแต้ม
    modal.querySelectorAll('[data-pts-delta]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delta = Number(btn.getAttribute('data-pts-delta')) || 0;
        addon62_actionPoints(userKey, delta, null);
      });
    });

    document.getElementById('addon62_set_pts_btn')?.addEventListener('click', () => {
      const inp = document.getElementById('addon62_custom_pts_input');
      if (!inp) return;
      addon62_actionPoints(userKey, 0, Number(inp.value) || 0);
    });

    // Event ปุ่มเลเวล
    modal.querySelectorAll('[data-lv-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-lv-mode');
        addon62_actionLevel(userKey, mode);
      });
    });

    // Event ปุ่มผ่านเควสประจำวัน
    document.getElementById('addon62_complete_dq_btn')?.addEventListener('click', () => {
      addon62_actionCompleteDailyQuest(userKey);
    });

    // Event ปุ่มมอบไอเทม
    modal.querySelectorAll('[data-give]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const raw = btn.getAttribute('data-give') || '';
        const [cat, itemKey, qtyStr, label] = raw.split(':');
        addon62_actionGiveItem(userKey, cat, itemKey, Number(qtyStr) || 1, label);
      });
    });
  }

  /* --- 6. แทรกปุ่มเฉพาะแอดมินทั้งด้านบนขวา (ข้างปุ่ม ADMIN) และใน #addon57AdminModal --- */
  function addon62_injectAdminButtons() {
    if (addon62_domLock) return;

    // ซ่อนและลบปุ่มทันทีหากไม่ใช่แอดมิน
    if (!addon62_isAdmin()) {
      document.getElementById(ADDON62_TOP_BTN_ID)?.remove();
      document.getElementById(ADDON62_PANEL_BTN_ID)?.remove();
      return;
    }

    addon62_domLock = true;
    try {
      addon62_injectStyles();

      // 6.1 ปุ่มลัดข้างปุ่ม 🛠️ ADMIN ด้านบนขวา
      if (!document.getElementById(ADDON62_TOP_BTN_ID)) {
        const allButtons = document.querySelectorAll('button');
        for (let i = 0; i < allButtons.length; i++) {
          const b = allButtons[i];
          const txt = (b.textContent || '').trim();
          if (
            b.id !== ADDON62_TOP_BTN_ID &&
            b.id !== ADDON62_PANEL_BTN_ID &&
            (txt === 'ADMIN' || txt === '🛠️ ADMIN' || txt.includes('🛠️ ADMIN')) &&
            b.parentElement
          ) {
            const topBtn = document.createElement('button');
            topBtn.type = 'button';
            topBtn.id = ADDON62_TOP_BTN_ID;
            topBtn.innerHTML = '👥 USERS';
            topBtn.title = 'จัดการผู้ใช้งานทุกคน';
            topBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              addon62_openUserManagerModal();
            });
            b.parentElement.insertBefore(topBtn, b);
            break;
          }
        }
      }

      // 6.2 ปุ่ม "👥 จัดการผู้ใช้งานทุกคน" ภายในหน้าต่าง ADMIN CONTROL PANEL (#addon57AdminModal)
      if (!document.getElementById(ADDON62_PANEL_BTN_ID)) {
        const adminModal = document.getElementById('addon57AdminModal');
        let targetContainer = null;

        if (adminModal) {
          targetContainer =
            adminModal.querySelector('[style*="overflow"]') ||
            adminModal.querySelector('.addon57_modal_body') ||
            adminModal.firstElementChild;
        }

        if (!targetContainer) {
          const card61 = document.getElementById('addon61_exp_control_card');
          if (card61 && card61.parentElement) {
            targetContainer = card61.parentElement;
          }
        }

        if (targetContainer) {
          const panelBtn = document.createElement('button');
          panelBtn.type = 'button';
          panelBtn.id = ADDON62_PANEL_BTN_ID;
          panelBtn.innerHTML = '👥 จัดการผู้ใช้งานทุกคน (User Management)';
          panelBtn.addEventListener('click', () => {
            addon62_openUserManagerModal();
          });
          targetContainer.appendChild(panelBtn);
        }
      }
    } finally {
      addon62_domLock = false;
    }
  }

  /* --- 7. Non-Destructive Function Wrapping + DOM Observer --- */
  const addon62_prevOpenAdminControlModal = window.openAdminControlModal;
  window.openAdminControlModal = function () {
    const res =
      typeof addon62_prevOpenAdminControlModal === 'function'
        ? addon62_prevOpenAdminControlModal.apply(this, arguments)
        : undefined;
    setTimeout(addon62_injectAdminButtons, 40);
    return res;
  };

  const addon62_prevRenderAll = window.renderAll;
  window.renderAll = function () {
    const res =
      typeof addon62_prevRenderAll === 'function'
        ? addon62_prevRenderAll.apply(this, arguments)
        : undefined;
    setTimeout(addon62_injectAdminButtons, 40);
    return res;
  };

  window.addon62_openUserManagerModal = addon62_openUserManagerModal;

  function addon62_boot() {
    addon62_injectAdminButtons();
    if (document.body) {
      const obs = new MutationObserver(() => {
        if (addon62_domLock) return;
        if (!addon62_isAdmin()) return;
        const needTop = !document.getElementById(ADDON62_TOP_BTN_ID);
        const hasAdminModal = Boolean(
          document.getElementById('addon57AdminModal') || document.getElementById('addon61_exp_control_card')
        );
        const needPanelBtn = hasAdminModal && !document.getElementById(ADDON62_PANEL_BTN_ID);
        if (needTop || needPanelBtn) {
          addon62_injectAdminButtons();
        }
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addon62_boot);
  } else {
    addon62_boot();
  }
})();
/* === 63. TRIPLE-LAYER AUTO-SAVE, EXIT FLUSH & CLOUD SNAPSHOT VAULT === */
(function initAddon63() {
  const ADDON63_IDB_NAME = 'Addon63PersistentVault';
  const ADDON63_IDB_STORE = 'user_snapshots';
  const ADDON63_IDB_VERSION = 1;
  const ADDON63_CARD_ID = 'addon63_backup_settings_card';
  const ADDON63_STYLE_ID = 'addon63_backup_settings_styles';

  let addon63_cloudDebounceTimer = null;
  let addon63_pendingOfflineSync = false;
  let addon63_lastSavedAt = 0;
  let addon63_lastSnapshotSig = '';
  let addon63_lastSnapshotTime = 0;
  let addon63_snapshotsCache = [];
  let addon63_isRestoring = false;
  let addon63_isSyncingNow = false;
  let addon63_domLock = false;

  /* --- 1. ตัวช่วยดึงข้อมูลบัญชีปัจจุบัน & URL ฐานข้อมูล --- */
  function addon63_getUser() {
    try {
      if (typeof currentUser !== 'undefined' && currentUser && typeof currentUser === 'object') {
        return currentUser;
      }
    } catch (e) {}
    if (window.currentUser && typeof window.currentUser === 'object') {
      return window.currentUser;
    }
    return null;
  }

  function addon63_getUserKey(u) {
    const user = u || addon63_getUser();
    if (!user) return '';
    return String(user.id || user.username || '').trim();
  }

  function addon63_getFirebaseUrl() {
    try {
      if (typeof FIREBASE_DB_URL !== 'undefined' && FIREBASE_DB_URL) {
        return String(FIREBASE_DB_URL).replace(/\/+$/, '');
      }
    } catch (e) {}
    if (window.FIREBASE_DB_URL) {
      return String(window.FIREBASE_DB_URL).replace(/\/+$/, '');
    }
    return '';
  }

  function addon63_cloneSafe(obj) {
    try {
      return JSON.parse(JSON.stringify(obj));
    } catch (e) {
      return null;
    }
  }

  function addon63_escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function addon63_formatTime(ts) {
    if (!ts) return 'ยังไม่เคยสำรอง';
    const d = new Date(Number(ts));
    if (Number.isNaN(d.getTime())) return 'ไม่ระบุเวลา';
    return d.toLocaleString('th-TH', {
      day: '2-digit',
      month: 'short',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }

  function addon63_toast(msg, type = 'success') {
    if (typeof window.showToast === 'function') {
      window.showToast(msg, type);
      return;
    }
    const old = document.getElementById('addon63_toast');
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'addon63_toast';
    el.style.cssText = `
      position: fixed;
      top: calc(16px + env(safe-area-inset-top, 0px));
      left: 50%;
      transform: translateX(-50%);
      z-index: 9999999;
      background: ${type === 'error' ? '#991b1b' : '#0f172a'};
      color: #f8fafc;
      border: 1px solid ${type === 'error' ? '#f87171' : 'rgba(56, 189, 248, 0.55)'};
      padding: 10px 16px;
      border-radius: 12px;
      font-size: 13px;
      font-weight: 700;
      box-shadow: 0 10px 26px rgba(0,0,0,0.45);
      max-width: 90vw;
      text-align: center;
    `;
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  /* --- 2. ตรวจสอบความสมบูรณ์ของข้อมูลก่อนบันทึก (ประสานร่วมกับ lfGuard32) --- */
  function addon63_isValidUserPayload(u) {
    if (!u || typeof u !== 'object') return false;
    const uid = addon63_getUserKey(u);
    if (!uid) return false;
    if (typeof window.lfGuard32IsValidProfile === 'function') {
      try {
        if (!window.lfGuard32IsValidProfile(u)) return false;
      } catch (e) {}
    }
    return true;
  }

  function addon63_buildSafeCloudPatch(u) {
    if (!addon63_isValidUserPayload(u)) return null;
    const uid = addon63_getUserKey(u);
    const items = Array.isArray(u.items) ? addon63_cloneSafe(u.items) : [];

    // ป้องกันการเขียนทับ items เป็นอาเรย์ว่าง หากในเครื่องเคยมีข้อมูลมากกว่า 0 รายการ
    let allowWriteItems = true;
    try {
      const mirrorRaw = localStorage.getItem(`addon63_local_mirror_${uid}`);
      if (mirrorRaw) {
        const mirror = JSON.parse(mirrorRaw);
        const prevCount = Array.isArray(mirror?.items) ? mirror.items.length : 0;
        if (prevCount > 0 && items.length === 0 && !u._addon63ExplicitClear) {
          allowWriteItems = false;
        }
      }
    } catch (e) {}

    const patch = {
      id: uid,
      updatedAt: Date.now()
    };

    if (u.username !== undefined) patch.username = u.username;
    if (u.name !== undefined) patch.name = u.name;
    if (u.displayName !== undefined) patch.displayName = u.displayName;
    if (u.avatar !== undefined) patch.avatar = u.avatar;
    if (u.points !== undefined) patch.points = Number(u.points) || 0;
    if (u.level !== undefined) patch.level = Math.max(1, Number(u.level) || 1);
    if (u.exp !== undefined) patch.exp = Number(u.exp) || 0;
    if (u.hp !== undefined) patch.hp = Number(u.hp ?? 100);
    if (u.actualHp !== undefined) patch.actualHp = Number(u.actualHp);
    if (u.maxHp !== undefined) patch.maxHp = Number(u.maxHp);
    if (u.inv && typeof u.inv === 'object') patch.inv = addon63_cloneSafe(u.inv);
    if (u.pvpArsenal && typeof u.pvpArsenal === 'object') {
      patch.pvpArsenal = addon63_cloneSafe(u.pvpArsenal);
    }
    if (u.dailyQuest && typeof u.dailyQuest === 'object') {
      patch.dailyQuest = addon63_cloneSafe(u.dailyQuest);
    }
    if (u.bioData && typeof u.bioData === 'object') {
      patch.bioData = addon63_cloneSafe(u.bioData);
    }
    if (u.bio !== undefined) patch.bio = u.bio;
    if (u.shameBanner !== undefined) patch.shameBanner = u.shameBanner;
    if (allowWriteItems && Array.isArray(u.items)) {
      patch.items = items;
    }

    return patch;
  }

  /* --- 3. ชั้นที่ 1 & 2: LocalStorage Mirror + IndexedDB Vault --- */
  function addon63_openIndexedDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB not supported'));
        return;
      }
      const req = window.indexedDB.open(ADDON63_IDB_NAME, ADDON63_IDB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(ADDON63_IDB_STORE)) {
          db.createObjectStore(ADDON63_IDB_STORE, { keyPath: 'userKey' });
        }
      };
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = (e) => reject(e.target.error || new Error('IDB open error'));
    });
  }

  async function addon63_saveToIndexedDB(userKey, snapshotObj) {
    try {
      const db = await addon63_openIndexedDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(ADDON63_IDB_STORE, 'readwrite');
        const store = tx.objectStore(ADDON63_IDB_STORE);
        store.put({
          userKey,
          data: snapshotObj,
          savedAt: Date.now()
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (e) {}
  }

  async function addon63_loadFromIndexedDB(userKey) {
    try {
      const db = await addon63_openIndexedDB();
      const record = await new Promise((resolve, reject) => {
        const tx = db.transaction(ADDON63_IDB_STORE, 'readonly');
        const store = tx.objectStore(ADDON63_IDB_STORE);
        const req = store.get(userKey);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return record && record.data ? record.data : null;
    } catch (e) {
      return null;
    }
  }

  function addon63_saveLocalLayers(u) {
    if (!addon63_isValidUserPayload(u)) return null;
    const uid = addon63_getUserKey(u);
    const cloned = addon63_cloneSafe(u);
    if (!cloned) return null;

    cloned._addon63SavedAt = Date.now();
    addon63_lastSavedAt = cloned._addon63SavedAt;

    // ชั้นที่ 1: LocalStorage Mirror
    try {
      localStorage.setItem(`addon63_local_mirror_${uid}`, JSON.stringify(cloned));
      localStorage.setItem('addon63_last_active_uid', uid);
    } catch (e) {}

    // ชั้นที่ 2: IndexedDB Vault
    addon63_saveToIndexedDB(uid, cloned);

    addon63_updateSettingsCardStatus();
    return cloned;
  }

  /* --- 4. ชั้นที่ 3: Firebase Cloud Sync (Debounced + Keepalive Exit Flush + Retry) --- */
  async function addon63_flushToFirebaseCloud(options = {}) {
    const { keepalive = false, immediate = false } = options;
    const u = addon63_getUser();
    if (!addon63_isValidUserPayload(u)) return false;

    const dbUrl = addon63_getFirebaseUrl();
    const uid = addon63_getUserKey(u);
    if (!dbUrl || !uid) return false;

    if (navigator.onLine === false && !keepalive) {
      addon63_pendingOfflineSync = true;
      return false;
    }

    const patch = addon63_buildSafeCloudPatch(u);
    if (!patch) return false;

    try {
      const res = await fetch(`${dbUrl}/users/${encodeURIComponent(uid)}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
        keepalive: Boolean(keepalive)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      addon63_pendingOfflineSync = false;
      addon63_lastSavedAt = Date.now();
      if (immediate) addon63_updateSettingsCardStatus();
      return true;
    } catch (err) {
      addon63_pendingOfflineSync = true;
      return false;
    }
  }

  function addon63_scheduleCloudSync() {
    if (addon63_cloudDebounceTimer) clearTimeout(addon63_cloudDebounceTimer);
    addon63_cloudDebounceTimer = setTimeout(() => {
      addon63_flushToFirebaseCloud({ keepalive: false, immediate: true });
    }, 800);
  }

  /* --- 5. ระบบ Cloud Snapshot Vault (เก็บย้อนหลัง 5 จุดล่าสุดที่ /userBackups/${userKey}.json) --- */
  function addon63_buildSnapshotObject(u, reason) {
    const uid = addon63_getUserKey(u);
    const items = Array.isArray(u.items) ? addon63_cloneSafe(u.items) : [];
    return {
      id: `snap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: uid,
      reason: reason || 'auto',
      savedAt: Date.now(),
      itemsCount: items.length,
      items: items,
      points: Number(u.points) || 0,
      level: Math.max(1, Number(u.level) || 1),
      exp: Number(u.exp) || 0,
      hp: Number(u.hp ?? 100),
      actualHp: Number(u.actualHp ?? 100),
      maxHp: Number(u.maxHp ?? 100),
      inv: u.inv && typeof u.inv === 'object' ? addon63_cloneSafe(u.inv) : {},
      pvpArsenal: u.pvpArsenal && typeof u.pvpArsenal === 'object' ? addon63_cloneSafe(u.pvpArsenal) : {},
      bioData: u.bioData && typeof u.bioData === 'object' ? addon63_cloneSafe(u.bioData) : (u.bio || null)
    };
  }

  function addon63_computeSignature(u) {
    const itemsLen = Array.isArray(u?.items) ? u.items.length : 0;
    const itemIds = Array.isArray(u?.items)
      ? u.items.map((it) => `${it.id || it.title || ''}:${it.done ? 1 : 0}`).join('|')
      : '';
    return `${itemsLen}#${itemIds}#${Number(u?.points) || 0}#${Number(u?.level) || 1}#${Number(u?.exp) || 0}`;
  }

  async function addon63_createCloudSnapshot(reason = 'auto', options = {}) {
    const { force = false, keepalive = false } = options;
    const u = addon63_getUser();
    if (!addon63_isValidUserPayload(u)) return false;

    const dbUrl = addon63_getFirebaseUrl();
    const uid = addon63_getUserKey(u);
    if (!dbUrl || !uid) return false;

    const sig = addon63_computeSignature(u);
    const now = Date.now();
    if (!force && sig === addon63_lastSnapshotSig && now - addon63_lastSnapshotTime < 60 * 1000) {
      return false;
    }

    const newSnap = addon63_buildSnapshotObject(u, reason);

    try {
      // ดึงรายการ Snapshot เดิมมาจัดเรียงและตัดให้เหลือสูงสุด 5 รายการล่าสุด
      let list = Array.isArray(addon63_snapshotsCache) ? [...addon63_snapshotsCache] : [];
      if (!keepalive) {
        const res = await fetch(`${dbUrl}/userBackups/${encodeURIComponent(uid)}.json?t=${now}`);
        if (res.ok) {
          const raw = await res.json();
          if (Array.isArray(raw)) list = raw.filter(Boolean);
          else if (raw && typeof raw === 'object') list = Object.values(raw).filter(Boolean);
        }
      }

      list.unshift(newSnap);
      list.sort((a, b) => (Number(b.savedAt) || 0) - (Number(a.savedAt) || 0));
      const trimmed = list.slice(0, 5);

      const saveRes = await fetch(`${dbUrl}/userBackups/${encodeURIComponent(uid)}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(trimmed),
        keepalive: Boolean(keepalive)
      });

      if (saveRes.ok) {
        addon63_snapshotsCache = trimmed;
        addon63_lastSnapshotSig = sig;
        addon63_lastSnapshotTime = now;
        try {
          localStorage.setItem(`addon63_snapshots_cache_${uid}`, JSON.stringify(trimmed));
        } catch (e) {}
        addon63_updateSettingsCardStatus();
        return true;
      }
    } catch (e) {}
    return false;
  }

  async function addon63_fetchCloudSnapshots() {
    const u = addon63_getUser();
    const dbUrl = addon63_getFirebaseUrl();
    const uid = addon63_getUserKey(u);
    if (!dbUrl || !uid) return [];

    try {
      const res = await fetch(`${dbUrl}/userBackups/${encodeURIComponent(uid)}.json?t=${Date.now()}`);
      if (!res.ok) throw new Error('Fetch backups failed');
      const raw = await res.json();
      let list = [];
      if (Array.isArray(raw)) list = raw.filter(Boolean);
      else if (raw && typeof raw === 'object') list = Object.values(raw).filter(Boolean);

      list.sort((a, b) => (Number(b.savedAt) || 0) - (Number(a.savedAt) || 0));
      addon63_snapshotsCache = list.slice(0, 5);
      try {
        localStorage.setItem(`addon63_snapshots_cache_${uid}`, JSON.stringify(addon63_snapshotsCache));
      } catch (e) {}
      return addon63_snapshotsCache;
    } catch (e) {
      try {
        const cached = localStorage.getItem(`addon63_snapshots_cache_${uid}`);
        if (cached) addon63_snapshotsCache = JSON.parse(cached) || [];
      } catch (err) {}
      return addon63_snapshotsCache;
    }
  }

  /* --- 6. กู้คืนข้อมูลจาก Snapshot หรือจากแหล่งที่สมบูรณ์กว่า --- */
  async function addon63_applyRecoveredData(sourceData, sourceLabel = 'Cloud Backup') {
    const u = addon63_getUser();
    if (!u || !sourceData || addon63_isRestoring) return false;

    addon63_isRestoring = true;
    try {
      if (Array.isArray(sourceData.items)) {
        u.items = addon63_cloneSafe(sourceData.items);
      }
      if (sourceData.points !== undefined) u.points = Number(sourceData.points) || 0;
      if (sourceData.level !== undefined) u.level = Math.max(1, Number(sourceData.level) || 1);
      if (sourceData.exp !== undefined) u.exp = Number(sourceData.exp) || 0;
      if (sourceData.hp !== undefined) u.hp = Number(sourceData.hp ?? 100);
      if (sourceData.actualHp !== undefined) u.actualHp = Number(sourceData.actualHp);
      if (sourceData.maxHp !== undefined) u.maxHp = Number(sourceData.maxHp);
      if (sourceData.inv && typeof sourceData.inv === 'object') {
        u.inv = addon63_cloneSafe(sourceData.inv);
      }
      if (sourceData.pvpArsenal && typeof sourceData.pvpArsenal === 'object') {
        u.pvpArsenal = addon63_cloneSafe(sourceData.pvpArsenal);
      }
      if (sourceData.bioData && typeof sourceData.bioData === 'object') {
        u.bioData = addon63_cloneSafe(sourceData.bioData);
      }

      addon63_saveLocalLayers(u);
      await addon63_flushToFirebaseCloud({ immediate: true });

      if (typeof renderAll === 'function') renderAll();
      else if (typeof window.renderAll === 'function') window.renderAll();

      if (typeof window.lfExp30RenderCompanionUI === 'function') {
        window.lfExp30RenderCompanionUI();
      }

      addon63_toast(`✅ กู้คืนข้อมูลจาก ${sourceLabel} เรียบร้อยแล้ว!`, 'success');
      addon63_updateSettingsCardStatus();
      return true;
    } finally {
      addon63_isRestoring = false;
    }
  }

  /* --- 7. Auto-Integrity Check on Boot (ตรวจจับข้อมูลหายอัตโนมัติเมื่อเปิดแอป) --- */
  function addon63_scoreCompleteness(obj) {
    if (!obj || typeof obj !== 'object') return -1;
    const itemsCount = Array.isArray(obj.items) ? obj.items.length : 0;
    const pts = Number(obj.points) || 0;
    const lv = Math.max(1, Number(obj.level) || 1);
    return itemsCount * 1000 + lv * 100 + pts;
  }

  async function addon63_runIntegrityCheckOnBoot() {
    const u = addon63_getUser();
    if (!addon63_isValidUserPayload(u)) return;
    const uid = addon63_getUserKey(u);
    const dbUrl = addon63_getFirebaseUrl();

    // เช็กจาก LocalStorage Mirror & IndexedDB ก่อน
    let localMirror = null;
    try {
      const raw = localStorage.getItem(`addon63_local_mirror_${uid}`);
      if (raw) localMirror = JSON.parse(raw);
    } catch (e) {}

    const idbData = await addon63_loadFromIndexedDB(uid);

    // เช็กจาก Cloud Users และ Cloud Snapshots
    let cloudUser = null;
    if (dbUrl && navigator.onLine !== false) {
      try {
        const res = await fetch(`${dbUrl}/users/${encodeURIComponent(uid)}.json?t=${Date.now()}`);
        if (res.ok) cloudUser = await res.json();
      } catch (e) {}
    }

    const snapshots = await addon63_fetchCloudSnapshots();
    const latestSnap = snapshots.length > 0 ? snapshots[0] : null;

    // หาแหล่งข้อมูลที่สมบูรณ์ที่สุด
    const candidates = [
      { label: 'หน่วยความจำสำรองในเครื่อง', data: localMirror },
      { label: 'IndexedDB Vault', data: idbData },
      { label: 'Firebase Cloud', data: cloudUser },
      { label: 'Cloud Snapshot ล่าสุด', data: latestSnap }
    ].filter((c) => c.data && typeof c.data === 'object');

    const currentItemsLen = Array.isArray(u.items) ? u.items.length : 0;
    const currentLv = Math.max(1, Number(u.level) || 1);
    const currentPts = Number(u.points) || 0;
    const isCurrentSuspiciouslyEmpty = currentItemsLen === 0 && currentLv === 1 && currentPts === 0;

    let bestCandidate = null;
    let bestScore = addon63_scoreCompleteness(u);

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const cItemsLen = Array.isArray(c.data.items) ? c.data.items.length : 0;
      const cScore = addon63_scoreCompleteness(c.data);

      // กู้คืนอัตโนมัติเมื่อข้อมูลในเครื่องว่างเปล่าผิดปกติ หรือรายการวิชา/งานหายไปทั้งหมดเทียบกับสำรอง
      if (
        (isCurrentSuspiciouslyEmpty && cScore > bestScore) ||
        (currentItemsLen === 0 && cItemsLen > 0 && cScore > bestScore)
      ) {
        bestScore = cScore;
        bestCandidate = c;
      }
    }

    if (bestCandidate) {
      await addon63_applyRecoveredData(bestCandidate.data, bestCandidate.label);
    } else {
      // บันทึก Snapshot แรกของวันอัตโนมัติ
      const todayKey = new Date().toISOString().slice(0, 10);
      const dailyFlagKey = `addon63_daily_snap_${uid}_${todayKey}`;
      if (!localStorage.getItem(dailyFlagKey)) {
        const ok = await addon63_createCloudSnapshot('เข้าใช้งานครั้งแรกของวัน', { force: true });
        if (ok) {
          try {
            localStorage.setItem(dailyFlagKey, '1');
          } catch (e) {}
        }
      }
    }

    addon63_injectSettingsBackupCard();
  }

  /* --- 8. การ์ดสำรองข้อมูลและกู้คืนในหน้าตั้งค่า (#sec-settings) --- */
  function addon63_injectStyles() {
    if (document.getElementById(ADDON63_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = ADDON63_STYLE_ID;
    style.textContent = `
      #${ADDON63_CARD_ID} {
        background: rgba(15, 23, 42, 0.85);
        border: 1px solid rgba(56, 189, 248, 0.32);
        border-radius: 16px;
        padding: 14px;
        margin-top: 14px;
        margin-bottom: 14px;
      }
      .addon63_card_header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 6px;
      }
      .addon63_card_title {
        font-size: 14px;
        font-weight: 800;
        color: #38bdf8;
      }
      .addon63_sync_pill {
        font-size: 11px;
        font-weight: 700;
        padding: 3px 9px;
        border-radius: 999px;
        background: rgba(16, 185, 129, 0.16);
        border: 1px solid rgba(16, 185, 129, 0.4);
        color: #6ee7b7;
      }
      .addon63_meta_text {
        font-size: 12px;
        color: #94a3b8;
        margin-bottom: 10px;
        line-height: 1.45;
      }
      .addon63_backup_now_btn {
        width: 100%;
        padding: 11px 12px;
        border-radius: 12px;
        border: 1px solid rgba(56, 189, 248, 0.55);
        background: linear-gradient(135deg, rgba(2, 132, 199, 0.35), rgba(37, 99, 235, 0.35));
        color: #e0f2fe;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
        margin-bottom: 12px;
        transition: transform 0.12s ease;
      }
      .addon63_backup_now_btn:active {
        transform: scale(0.98);
      }
      .addon63_snap_list_title {
        font-size: 12px;
        font-weight: 700;
        color: #cbd5e1;
        margin-bottom: 8px;
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .addon63_snap_item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        background: rgba(30, 41, 59, 0.72);
        border: 1px solid rgba(148, 163, 184, 0.18);
        border-radius: 11px;
        padding: 9px 10px;
        margin-bottom: 7px;
      }
      .addon63_snap_info {
        min-width: 0;
        flex: 1;
      }
      .addon63_snap_time {
        font-size: 12px;
        font-weight: 700;
        color: #f8fafc;
      }
      .addon63_snap_desc {
        font-size: 11px;
        color: #94a3b8;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .addon63_restore_btn {
        background: rgba(245, 158, 11, 0.18);
        border: 1px solid rgba(245, 158, 11, 0.45);
        color: #fcd34d;
        font-size: 11.5px;
        font-weight: 700;
        padding: 6px 10px;
        border-radius: 9px;
        cursor: pointer;
        flex-shrink: 0;
      }
      .addon63_restore_btn:active {
        transform: scale(0.96);
      }
    `;
    document.head.appendChild(style);
  }

  function addon63_updateSettingsCardStatus() {
    const card = document.getElementById(ADDON63_CARD_ID);
    if (!card) return;
    addon63_renderSettingsCardInner(card);
  }

  function addon63_renderSettingsCardInner(card) {
    const u = addon63_getUser();
    const itemsCount = Array.isArray(u?.items) ? u.items.length : 0;
    const pts = Number(u?.points) || 0;
    const lv = Math.max(1, Number(u?.level) || 1);
    const savedTimeText = addon63_formatTime(addon63_lastSavedAt || u?._addon63SavedAt);

    let snapsHtml = '';
    if (!addon63_snapshotsCache || addon63_snapshotsCache.length === 0) {
      snapsHtml = `<div style="font-size:12px;color:#64748b;text-align:center;padding:10px;">ยังไม่มีจุดกู้คืนบน Cloud (กดสำรองข้อมูลด้านบนเพื่อสร้างจุดแรก)</div>`;
    } else {
      snapsHtml = addon63_snapshotsCache
        .map((snap, idx) => {
          const tStr = addon63_escapeHtml(addon63_formatTime(snap.savedAt));
          const reasonStr = addon63_escapeHtml(snap.reason || 'auto');
          const count = Number(snap.itemsCount ?? (Array.isArray(snap.items) ? snap.items.length : 0));
          const sLv = Number(snap.level) || 1;
          const sPts = Number(snap.points) || 0;
          return `
            <div class="addon63_snap_item">
              <div class="addon63_snap_info">
                <div class="addon63_snap_time">#${idx + 1} • ${tStr}</div>
                <div class="addon63_snap_desc">${reasonStr} • 📋 ${count} รายการ • Lv.${sLv} • ${sPts} pts</div>
              </div>
              <button type="button" class="addon63_restore_btn" data-snap-idx="${idx}">
                ⏪ กู้คืน
              </button>
            </div>
          `;
        })
        .join('');
    }

    card.innerHTML = `
      <div class="addon63_card_header">
        <div class="addon63_card_title">☁️ ระบบสำรองข้อมูลอัตโนมัติ (Cloud &amp; Device Backup)</div>
        <div class="addon63_sync_pill">${addon63_pendingOfflineSync ? '⏳ รอซิงก์เน็ต' : '🛡️ ปกป้อง 3 ชั้น'}</div>
      </div>
      <div class="addon63_meta_text">
        🕒 บันทึกล่าสุด: <strong>${addon63_escapeHtml(savedTimeText)}</strong><br>
        📦 ข้อมูลปัจจุบัน: <strong>${itemsCount} รายการ</strong> • <strong>Lv.${lv}</strong> • <strong>${pts} pts</strong>
      </div>
      <button type="button" id="addon63_manual_backup_btn" class="addon63_backup_now_btn" ${addon63_isSyncingNow ? 'disabled' : ''}>
        ${addon63_isSyncingNow ? '⏳ กำลังสำรองข้อมูลขึ้น Cloud...' : '💾 สำรองข้อมูลขึ้น Cloud เดี๋ยวนี้'}
      </button>
      <div class="addon63_snap_list_title">
        <span>🕰️ จุดกู้คืนย้อนหลัง 5 รายการล่าสุด (Cloud Snapshot Vault)</span>
        <button type="button" id="addon63_reload_snaps_btn" style="background:none;border:none;color:#38bdf8;font-size:11px;font-weight:700;cursor:pointer;">🔄 รีเฟรช</button>
      </div>
      <div>${snapsHtml}</div>
    `;

    document.getElementById('addon63_manual_backup_btn')?.addEventListener('click', async () => {
      if (addon63_isSyncingNow) return;
      addon63_isSyncingNow = true;
      addon63_updateSettingsCardStatus();
      try {
        const cur = addon63_getUser();
        if (cur) addon63_saveLocalLayers(cur);
        const cloudOk = await addon63_flushToFirebaseCloud({ immediate: true });
        const snapOk = await addon63_createCloudSnapshot('สำรองข้อมูลด้วยตนเอง', { force: true });
        if (cloudOk || snapOk) {
          addon63_toast('☁️ สำรองข้อมูลและสร้างจุดกู้คืนบน Cloud เรียบร้อย!', 'success');
        } else {
          addon63_toast('⚠️ บันทึกลงเครื่องแล้ว (รอซิงก์ Cloud เมื่อเชื่อมต่อเน็ต)', 'info');
        }
      } finally {
        addon63_isSyncingNow = false;
        addon63_updateSettingsCardStatus();
      }
    });

    document.getElementById('addon63_reload_snaps_btn')?.addEventListener('click', async () => {
      await addon63_fetchCloudSnapshots();
      addon63_updateSettingsCardStatus();
      addon63_toast('🔄 อัปเดตรายการจุดกู้คืนล่าสุดแล้ว', 'info');
    });

    card.querySelectorAll('.addon63_restore_btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.getAttribute('data-snap-idx'));
        const snap = addon63_snapshotsCache[idx];
        if (!snap) return;
        const ok = window.confirm(
          `ยืนยันการกู้คืนข้อมูลจากจุดเซฟ #${idx + 1} (${addon63_formatTime(snap.savedAt)})?\n• รายการตาราง: ${snap.itemsCount || 0} รายการ\n• Lv.${snap.level || 1} • ${snap.points || 0} pts`
        );
        if (!ok) return;
        await addon63_applyRecoveredData(snap, `จุดกู้คืน #${idx + 1}`);
      });
    });
  }

  function addon63_injectSettingsBackupCard() {
    if (addon63_domLock) return;
    const settingsSec = document.getElementById('sec-settings');
    if (!settingsSec) return;

    addon63_domLock = true;
    try {
      addon63_injectStyles();
      let card = document.getElementById(ADDON63_CARD_ID);
      if (!card) {
        card = document.createElement('div');
        card.id = ADDON63_CARD_ID;
        settingsSec.appendChild(card);
        addon63_renderSettingsCardInner(card);
      }
    } finally {
      addon63_domLock = false;
    }
  }

  /* --- 9. Non-Destructive Function Wrapping (saveCurrentUser, bootApp, logout) --- */
  const addon63_prevSaveCurrentUser = window.saveCurrentUser;
  window.saveCurrentUser = function () {
    const prevUser = addon63_getUser();
    const prevItemsCount = Array.isArray(prevUser?.items) ? prevUser.items.length : 0;

    const res =
      typeof addon63_prevSaveCurrentUser === 'function'
        ? addon63_prevSaveCurrentUser.apply(this, arguments)
        : undefined;

    const u = addon63_getUser();
    if (addon63_isValidUserPayload(u)) {
      addon63_saveLocalLayers(u);
      addon63_scheduleCloudSync();

      // สร้าง Snapshot อัตโนมัติเมื่อจำนวนวิชา/งานเปลี่ยนแปลง
      const newItemsCount = Array.isArray(u.items) ? u.items.length : 0;
      if (newItemsCount !== prevItemsCount) {
        addon63_createCloudSnapshot(
          newItemsCount > prevItemsCount ? 'เพิ่มรายการตารางใหม่' : 'แก้ไข/ลบรายการตาราง'
        );
      }
    }
    return res;
  };

  const addon63_prevBootApp = window.bootApp;
  window.bootApp = function () {
    const res =
      typeof addon63_prevBootApp === 'function'
        ? addon63_prevBootApp.apply(this, arguments)
        : undefined;

    setTimeout(() => {
      addon63_runIntegrityCheckOnBoot();
    }, 350);
    return res;
  };

  const addon63_prevLogout = window.logout;
  window.logout = function () {
    const u = addon63_getUser();
    if (addon63_isValidUserPayload(u)) {
      addon63_saveLocalLayers(u);
      addon63_flushToFirebaseCloud({ keepalive: true, immediate: true });
      addon63_createCloudSnapshot('ก่อนออกจากระบบ', { force: true, keepalive: true });
    }
    return typeof addon63_prevLogout === 'function'
      ? addon63_prevLogout.apply(this, arguments)
      : undefined;
  };

  /* --- 10. Exit & Background Flush (visibilitychange, pagehide, beforeunload, online) --- */
  function addon63_handleExitFlush() {
    const u = addon63_getUser();
    if (!addon63_isValidUserPayload(u)) return;
    addon63_saveLocalLayers(u);
    addon63_flushToFirebaseCloud({ keepalive: true, immediate: true });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      addon63_handleExitFlush();
    }
  });
  window.addEventListener('pagehide', addon63_handleExitFlush);
  window.addEventListener('beforeunload', addon63_handleExitFlush);

  window.addEventListener('online', () => {
    if (addon63_pendingOfflineSync) {
      addon63_flushToFirebaseCloud({ immediate: true }).then((ok) => {
        if (ok) addon63_toast('🌐 กลับมาออนไลน์: ซิงก์ข้อมูลล่าสุดขึ้น Cloud สำเร็จ!', 'success');
      });
    }
  });

  /* --- 11. เริ่มต้นทำงานเมื่อโหลดหน้าเว็บเสร็จ --- */
  function addon63_init() {
    addon63_injectSettingsBackupCard();
    if (document.body) {
      const obs = new MutationObserver(() => {
        if (addon63_domLock) return;
        const settingsSec = document.getElementById('sec-settings');
        if (settingsSec && !document.getElementById(ADDON63_CARD_ID)) {
          addon63_injectSettingsBackupCard();
        }
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addon63_init);
  } else {
    addon63_init();
  }
})();
/* === 64. COMPACT ICON-ONLY TOPBAR CATEGORY & USER PROFILE BUTTONS === */
(function initAddon64() {
  const ADDON64_STYLE_ID = 'addon64_compact_topbar_styles';
  const ADDON64_CAT_BTN_CLASS = 'addon64_cat_icon_btn';
  const ADDON64_USER_BTN_CLASS = 'addon64_user_icon_btn';
  const ADDON64_TOPBAR_CLASS = 'addon64_topbar_row';

  let addon64_debounceTimer = null;
  let addon64_domLock = false;

  const ADDON64_HAMBURGER_SVG = `
    <svg class="addon64_svg_icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <line x1="3" y1="6" x2="21" y2="6"></line>
      <line x1="3" y1="12" x2="21" y2="12"></line>
      <line x1="3" y1="18" x2="21" y2="18"></line>
    </svg>
  `;

  const ADDON64_USER_SVG = `
    <svg class="addon64_svg_icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
      <circle cx="12" cy="7" r="4"></circle>
    </svg>
  `;

  /* --- 1. ฉีด CSS ปรับปุ่มซ้าย-ขวาให้เป็นไอคอน 40x40px และจัดแถว Topbar แถวเดียว --- */
  function addon64_injectStyles() {
    if (document.getElementById(ADDON64_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = ADDON64_STYLE_ID;
    style.textContent = `
      /* จัดแถว Topbar ให้เรียงแนวนอนแถวเดียว ความสูงสม่ำเสมอ ไม่ล้นจอ */
      .${ADDON64_TOPBAR_CLASS} {
        display: flex !important;
        flex-direction: row !important;
        flex-wrap: nowrap !important;
        align-items: center !important;
        justify-content: space-between !important;
        gap: 6px !important;
        min-height: 44px !important;
        width: 100% !important;
        box-sizing: border-box !important;
      }

      /* บังคับขนาดปุ่มเมนูซ้าย (#catMenu trigger) และปุ่มโปรไฟล์ขวา (#userMenu trigger) */
      .${ADDON64_CAT_BTN_CLASS},
      .${ADDON64_USER_BTN_CLASS} {
        width: 40px !important;
        min-width: 40px !important;
        max-width: 40px !important;
        height: 40px !important;
        min-height: 40px !important;
        max-height: 40px !important;
        padding: 0 !important;
        margin: 0 !important;
        border-radius: 10px !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        flex: 0 0 40px !important;
        font-size: 0 !important;
        line-height: 0 !important;
        color: #ffffff !important;
        overflow: hidden !important;
        white-space: nowrap !important;
        box-sizing: border-box !important;
      }

      /* ซ่อนลูกศรหรือข้อความย่อยภายในปุ่มทั้งหมด ยกเว้นไอคอน SVG ของ Addon 64 */
      .${ADDON64_CAT_BTN_CLASS} > *:not(.addon64_svg_icon),
      .${ADDON64_USER_BTN_CLASS} > *:not(.addon64_svg_icon) {
        display: none !important;
        width: 0 !important;
        height: 0 !important;
        overflow: hidden !important;
      }

      .${ADDON64_CAT_BTN_CLASS} .addon64_svg_icon,
      .${ADDON64_USER_BTN_CLASS} .addon64_svg_icon {
        display: block !important;
        width: 20px !important;
        height: 20px !important;
        flex-shrink: 0 !important;
        pointer-events: none !important;
      }

      /* ปรับปุ่มไอคอนอื่นๆ บนแถบ Topbar ให้สูง 40px เท่ากันและไม่เบียดกัน */
      .${ADDON64_TOPBAR_CLASS} button,
      .${ADDON64_TOPBAR_CLASS} .btn-icon,
      .${ADDON64_TOPBAR_CLASS} [role="button"] {
        height: 40px !important;
        min-height: 40px !important;
        border-radius: 10px !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        flex-shrink: 0 !important;
        box-sizing: border-box !important;
      }
    `;
    document.head.appendChild(style);
  }

  /* --- 2. ค้นหาปุ่มเปิด #catMenu และปุ่มเปิด #userMenu อย่างแม่นยำ --- */
  function addon64_findTriggerButtonForMenu(menuId, fallbackSelectors) {
    const menuEl = document.getElementById(menuId);
    const allButtons = document.querySelectorAll('button, [role="button"]');

    // วิธีที่ 1: ค้นหาจาก attribute onclick / aria-controls / data-target ที่อ้างถึง menuId
    for (let i = 0; i < allButtons.length; i++) {
      const btn = allButtons[i];
      if (menuEl && menuEl.contains(btn)) continue;
      const onclickAttr = btn.getAttribute('onclick') || '';
      const ariaCtrl = btn.getAttribute('aria-controls') || '';
      const dataTarget = btn.getAttribute('data-target') || '';
      if (
        onclickAttr.includes(menuId) ||
        ariaCtrl === menuId ||
        dataTarget.includes(menuId)
      ) {
        return btn;
      }
    }

    // วิธีที่ 2: ค้นหาปุ่มพี่น้องที่อยู่ใน container เดียวกับ menuEl
    if (menuEl && menuEl.parentElement) {
      const siblingBtn = menuEl.parentElement.querySelector(':scope > button, :scope > [role="button"]');
      if (siblingBtn && !menuEl.contains(siblingBtn)) {
        return siblingBtn;
      }
    }

    // วิธีที่ 3: ค้นหาจาก Selector สำรอง
    for (let j = 0; j < fallbackSelectors.length; j++) {
      const el = document.querySelector(fallbackSelectors[j]);
      if (el && (!menuEl || !menuEl.contains(el))) return el;
    }

    return null;
  }

  /* --- 3. แปลงปุ่มให้เหลือเฉพาะไอคอน SVG และคง Text Node ไว้แบบซ่อน เพื่อไม่ให้ระบบเดิมพัง --- */
  function addon64_convertButtonToIconOnly(btn, roleClass, svgHtml, ariaLabel) {
    if (!btn) return;
    btn.classList.add(roleClass);
    btn.setAttribute('aria-label', ariaLabel);
    btn.setAttribute('title', ariaLabel);

    // ห่อหุ้ม Text Node เดิมด้วย <span hidden> แทนการลบทิ้ง เผื่อสคริปต์อื่นอ่านหรืออัปเดต textContent
    const childNodes = Array.from(btn.childNodes);
    for (let i = 0; i < childNodes.length; i++) {
      const node = childNodes[i];
      if (node.nodeType === Node.TEXT_NODE) {
        const trimmed = node.nodeValue ? node.nodeValue.trim() : '';
        if (trimmed) {
          const span = document.createElement('span');
          span.className = 'addon64_hidden_label';
          span.style.display = 'none';
          span.textContent = node.nodeValue;
          btn.replaceChild(span, node);
        } else {
          node.nodeValue = '';
        }
      } else if (node.nodeType === Node.ELEMENT_NODE && !node.classList.contains('addon64_svg_icon')) {
        node.style.display = 'none';
      }
    }

    // ใส่ SVG ไอคอนเข้าไปหากยังไม่มี
    if (!btn.querySelector('.addon64_svg_icon')) {
      btn.insertAdjacentHTML('beforeend', svgHtml.trim());
    }
  }

  /* --- 4. จัดระเบียบ Topbar ทั้งแถว --- */
  function addon64_applyCompactTopbar() {
    if (addon64_domLock) return;
    addon64_domLock = true;
    try {
      addon64_injectStyles();

      const catBtn = addon64_findTriggerButtonForMenu('catMenu', [
        '#catMenuBtn',
        '#categoryMenuBtn',
        '.cat-menu-btn',
        'button[onclick*="catMenu"]',
        'button[onclick*="toggleCat"]'
      ]);

      const userBtn = addon64_findTriggerButtonForMenu('userMenu', [
        '#userMenuBtn',
        '#profileMenuBtn',
        '.user-menu-btn',
        'button[onclick*="userMenu"]',
        'button[onclick*="toggleUser"]'
      ]);

      if (catBtn) {
        addon64_convertButtonToIconOnly(
          catBtn,
          ADDON64_CAT_BTN_CLASS,
          ADDON64_HAMBURGER_SVG,
          'เมนูหมวดหมู่'
        );
      }

      if (userBtn) {
        addon64_convertButtonToIconOnly(
          userBtn,
          ADDON64_USER_BTN_CLASS,
          ADDON64_USER_SVG,
          'เมนูโปรไฟล์ผู้ใช้'
        );
      }

      // หาแถบ Topbar หลักที่ครอบปุ่มทั้งสองแล้วจัดเรียงให้อยู่แถวเดียวความสูง 40px
      if (catBtn && userBtn) {
        let ancestor = catBtn.parentElement;
        while (ancestor && ancestor !== document.body) {
          if (ancestor.contains(userBtn)) {
            ancestor.classList.add(ADDON64_TOPBAR_CLASS);
            break;
          }
          ancestor = ancestor.parentElement;
        }
      }
    } finally {
      addon64_domLock = false;
    }
  }

  /* --- 5. Non-Destructive Function Wrapping สำหรับฟังก์ชันเปลี่ยนหน้า/เปลี่ยนภาษา/Render --- */
  function addon64_wrapFunction(fnName) {
    const prevFn = window[fnName];
    if (typeof prevFn !== 'function' || prevFn._addon64Wrapped) return;
    const wrapped = function () {
      const res = prevFn.apply(this, arguments);
      addon64_applyCompactTopbar();
      return res;
    };
    wrapped._addon64Wrapped = true;
    window[fnName] = wrapped;
  }

  [
    'renderAll',
    'switchSection',
    'selectCategory',
    'setLanguage',
    'applyLanguage',
    'updateTopbar',
    'bootApp'
  ].forEach(addon64_wrapFunction);

  /* --- 6. MutationObserver พร้อม Debounce เฝ้าดูการเปลี่ยนข้อความบน Topbar --- */
  function addon64_scheduleApply() {
    if (addon64_debounceTimer) clearTimeout(addon64_debounceTimer);
    addon64_debounceTimer = setTimeout(addon64_applyCompactTopbar, 60);
  }

  function addon64_init() {
    addon64_applyCompactTopbar();

    if (document.body) {
      const observer = new MutationObserver((mutations) => {
        if (addon64_domLock) return;
        for (let i = 0; i < mutations.length; i++) {
          const t = mutations[i].target;
          if (
            t &&
            (t.classList?.contains(ADDON64_CAT_BTN_CLASS) ||
              t.classList?.contains(ADDON64_USER_BTN_CLASS) ||
              t.closest?.(`.${ADDON64_CAT_BTN_CLASS}, .${ADDON64_USER_BTN_CLASS}, .${ADDON64_TOPBAR_CLASS}`))
          ) {
            addon64_scheduleApply();
            break;
          }
        }
      });

      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addon64_init);
  } else {
    addon64_init();
  }
})();
/* === 65. LIFEFLOW – COZY FOCUS EDITION (NON-DESTRUCTIVE UI/UX REDESIGN) === */
(function initCozyFocusRedesign() {
  const COZY_STYLE_ID = 'cozy_focus_master_styles';
  const COZY_FONT_ID = 'cozy_focus_google_fonts';
  const COZY_MODE_KEY = 'lifeflow_cozy_theme_mode_v1'; // 'cozy-light' | 'cozy-dark' | 'legacy'
  const COZY_CAT_FALLBACK_SVG =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none">' +
        '<rect width="120" height="120" rx="28" fill="#17233B"/>' +
        '<path d="M28 52L24 24L48 38C55 36 65 36 72 38L96 24L92 52C96 60 96 72 90 80C82 90 38 90 30 80C24 72 24 60 28 52Z" fill="#FAF8F3"/>' +
        '<circle cx="46" cy="60" r="11" stroke="#17233B" stroke-width="3.5" fill="#FFFFFF"/>' +
        '<circle cx="74" cy="60" r="11" stroke="#17233B" stroke-width="3.5" fill="#FFFFFF"/>' +
        '<line x1="57" y1="60" x2="63" y2="60" stroke="#17233B" stroke-width="3.5"/>' +
        '<circle cx="46" cy="60" r="3.5" fill="#17233B"/>' +
        '<circle cx="74" cy="60" r="3.5" fill="#17233B"/>' +
        '<path d="M56 71L60 75L64 71" stroke="#D9828C" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M32 92C44 86 56 88 60 94C64 88 76 86 88 92V104C76 98 64 100 60 105C56 100 44 98 32 104V92Z" fill="#F4C95D"/>' +
      '</svg>'
    );

  const COZY_QUOTES = [
    {
      th: 'ก้าวเล็กๆ ที่สม่ำเสมอในวันนี้ คือก้าวกระโดดที่ยิ่งใหญ่ในวันสอบ',
      en: 'Small consistent steps today build extraordinary results tomorrow.'
    },
    {
      th: 'ไม่ต้องรีบแข่งกับใคร แค่โฟกัสกับภารกิจตรงหน้าในจังหวะของตัวเอง',
      en: 'No need to rush—just focus on the task ahead at your own pace.'
    },
    {
      th: 'พักสายตาสักนิด จิบน้ำสักหน่อย แล้วค่อยกลับมาลุยต่ออย่างสบายใจ',
      en: 'Rest your eyes, sip some water, and return with calm focus.'
    },
    {
      th: 'ความมีวินัยไม่ใช่การกดดันตัวเอง แต่คือการดูแลอนาคตของตัวเองอย่างอ่อนโยน',
      en: 'Discipline is not harshness; it is gentle care for your future self.'
    }
  ];

  let cozy_observerTimer = null;

  /* --- 1. Helpers ตรวจสอบภาษา & สถานะวิกฤต --- */
  function cozy_isEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    try {
      if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
        return String(currentUser.settings.lang).toLowerCase() === 'en';
      }
    } catch (e) {}
    return false;
  }

  function cozy_getUser() {
    try {
      if (typeof currentUser !== 'undefined' && currentUser) return currentUser;
    } catch (e) {}
    return window.currentUser || null;
  }

  function cozy_getThemeMode() {
    const u = cozy_getUser();
    const saved =
      (u && u.settings && u.settings.cozyMode) ||
      localStorage.getItem(COZY_MODE_KEY) ||
      'cozy-light';
    return saved;
  }

  function cozy_isCriticalState() {
    const u = cozy_getUser();
    if (!u) return false;
    const pts = Number(u.points ?? 0);
    const hp = Number(u.hp ?? 100);
    return pts <= 0 || hp <= 0 || Boolean(u.isDead);
  }

  /* --- 2. โหลด Google Fonts (Prompt + Noto Sans Thai) แบบ Non-Blocking --- */
  function cozy_injectFonts() {
    if (document.getElementById(COZY_FONT_ID)) return;
    const link = document.createElement('link');
    link.id = COZY_FONT_ID;
    link.rel = 'stylesheet';
    link.media = 'print';
    link.onload = function () {
      this.media = 'all';
    };
    link.href =
      'https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;500;600;700&family=Prompt:wght@400;500;600;700&display=swap';
    document.head.appendChild(link);
  }

  /* --- 3. ฉีด Master CSS Variables & Cozy Focus Design System --- */
  function cozy_injectMasterStyles() {
    if (document.getElementById(COZY_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = COZY_STYLE_ID;
    style.textContent = `
      /* ================= COZY FOCUS LIGHT MODE (DEFAULT) ================= */
      html[data-cozy-mode="cozy-light"] {
        --cozy-navy: #17233B;
        --cozy-navy-2: #263B55;
        --bg: #F4F0E7;
        --surface: #FAF8F3;
        --card: #FFFFFF;
        --card-2: #FAF8F3;
        --accent: #F4C95D;
        --accent-hover: #E5B846;
        --accent-soft: rgba(244, 201, 93, 0.22);
        --mint: #65BFA5;
        --ok: #65BFA5;
        --pink: #D9828C;
        --danger: #D9828C;
        --warn: #E09F3E;
        --text: #26334A;
        --muted: #788394;
        --border: #E8E3D9;
        --cozy-shadow: 0 4px 16px rgba(23, 35, 59, 0.06);
        --cozy-shadow-lg: 0 10px 28px rgba(23, 35, 59, 0.10);
      }

      /* ================= COZY FOCUS DARK MODE ================= */
      html[data-cozy-mode="cozy-dark"] {
        --cozy-navy: #17233B;
        --cozy-navy-2: #263B55;
        --bg: #111827;
        --surface: #202B42;
        --card: #26344B;
        --card-2: #202B42;
        --accent: #F4C95D;
        --accent-hover: #E5B846;
        --accent-soft: rgba(244, 201, 93, 0.16);
        --mint: #65BFA5;
        --ok: #65BFA5;
        --pink: #D9828C;
        --danger: #D9828C;
        --warn: #F4C95D;
        --text: #F3F0E8;
        --muted: #AAB5C6;
        --border: rgba(243, 240, 232, 0.12);
        --cozy-shadow: 0 6px 20px rgba(17, 24, 39, 0.35);
        --cozy-shadow-lg: 0 12px 32px rgba(17, 24, 39, 0.5);
      }

      /* ================= GLOBAL TYPOGRAPHY & BASE LAYOUT ================= */
      html[data-cozy-mode^="cozy-"] body,
      html[data-cozy-mode^="cozy-"] button,
      html[data-cozy-mode^="cozy-"] input,
      html[data-cozy-mode^="cozy-"] select,
      html[data-cozy-mode^="cozy-"] textarea {
        font-family: 'Prompt', 'Noto Sans Thai', -apple-system, BlinkMacSystemFont, sans-serif !important;
      }

      html[data-cozy-mode^="cozy-"] body {
        background-color: var(--bg) !important;
        color: var(--text) !important;
        overflow-x: hidden !important;
        -webkit-font-smoothing: antialiased;
        transition: background-color 0.25s ease, color 0.25s ease;
      }

      html[data-cozy-mode^="cozy-"] main.container {
        max-width: 720px !important;
        padding: 16px 14px calc(92px + env(safe-area-inset-bottom, 0px)) 14px !important;
      }

      @media (min-width: 900px) {
        html[data-cozy-mode^="cozy-"] #sec-dashboard .grid-2 {
          grid-template-columns: 1fr 1fr !important;
          gap: 14px !important;
        }
      }

      /* ================= TOPBAR (PRIMARY NAVY #17233B) ================= */
      html[data-cozy-mode^="cozy-"] .topbar {
        background: #17233B !important;
        border-bottom: 1px solid rgba(255, 255, 255, 0.08) !important;
        padding: calc(10px + env(safe-area-inset-top, 0px)) 14px 10px 14px !important;
        box-shadow: 0 4px 14px rgba(23, 35, 59, 0.16) !important;
      }

      html[data-cozy-mode^="cozy-"] .topbar .container {
        max-width: 720px !important;
        flex-wrap: nowrap !important;
        gap: 8px !important;
      }

      html[data-cozy-mode^="cozy-"] .topbar .btn {
        background: #263B55 !important;
        border: 1px solid rgba(255, 255, 255, 0.14) !important;
        color: #F3F0E8 !important;
        border-radius: 12px !important;
        min-height: 40px !important;
      }

      html[data-cozy-mode^="cozy-"] .topbar .badge {
        background: #F4C95D !important;
        color: #17233B !important;
        border: none !important;
        font-weight: 700 !important;
      }

      html[data-cozy-mode^="cozy-"] .dropdown-menu {
        background: var(--card) !important;
        border: 1px solid var(--border) !important;
        border-radius: 16px !important;
        box-shadow: var(--cozy-shadow-lg) !important;
        padding: 8px !important;
      }

      html[data-cozy-mode^="cozy-"] .dropdown-item {
        color: var(--text) !important;
        border-radius: 10px !important;
        padding: 10px 12px !important;
        font-weight: 500 !important;
      }

      html[data-cozy-mode^="cozy-"] .dropdown-item:hover,
      html[data-cozy-mode^="cozy-"] .dropdown-item.active {
        background: rgba(101, 191, 165, 0.16) !important;
        color: var(--text) !important;
      }

      /* ================= CARDS & SURFACES ================= */
      html[data-cozy-mode^="cozy-"] .card,
      html[data-cozy-mode^="cozy-"] .addon44-card {
        background: var(--card) !important;
        border: 1px solid var(--border) !important;
        border-radius: 18px !important;
        padding: 16px !important;
        margin-bottom: 14px !important;
        box-shadow: var(--cozy-shadow) !important;
        color: var(--text) !important;
      }

      html[data-cozy-mode^="cozy-"] .item-row {
        background: var(--card-2) !important;
        border: 1px solid var(--border) !important;
        border-radius: 14px !important;
        padding: 12px 14px !important;
        margin-bottom: 10px !important;
      }

      /* ================= BUTTONS & BADGES ================= */
      html[data-cozy-mode^="cozy-"] .btn {
        background: var(--card-2) !important;
        border: 1px solid var(--border) !important;
        color: var(--text) !important;
        border-radius: 12px !important;
        font-weight: 600 !important;
        box-shadow: none !important;
        transition: transform 0.14s ease, background-color 0.18s ease, border-color 0.18s ease !important;
      }

      html[data-cozy-mode^="cozy-"] .btn:active {
        transform: scale(0.97);
      }

      html[data-cozy-mode^="cozy-"] .btn-primary,
      html[data-cozy-mode^="cozy-"] .addon44-btn-primary {
        background: #65BFA5 !important;
        border-color: #65BFA5 !important;
        color: #17233B !important;
        font-weight: 700 !important;
      }

      html[data-cozy-mode^="cozy-"] .btn-ok {
        background: rgba(101, 191, 165, 0.18) !important;
        border-color: #65BFA5 !important;
        color: #2B7A64 !important;
      }
      html[data-cozy-mode="cozy-dark"] .btn-ok {
        color: #8CE0C7 !important;
      }

      html[data-cozy-mode^="cozy-"] .btn-danger {
        background: rgba(217, 130, 140, 0.16) !important;
        border-color: #D9828C !important;
        color: #B44C58 !important;
      }
      html[data-cozy-mode="cozy-dark"] .btn-danger {
        color: #F2A7B0 !important;
      }

      html[data-cozy-mode^="cozy-"] .badge {
        background: rgba(244, 201, 93, 0.24) !important;
        border: 1px solid rgba(244, 201, 93, 0.55) !important;
        color: #7A5808 !important;
        font-weight: 700 !important;
      }
      html[data-cozy-mode="cozy-dark"] .badge {
        color: #F4C95D !important;
      }

      html[data-cozy-mode^="cozy-"] .badge-ok {
        background: rgba(101, 191, 165, 0.2) !important;
        border-color: #65BFA5 !important;
        color: #266E5A !important;
      }
      html[data-cozy-mode="cozy-dark"] .badge-ok {
        color: #8CE0C7 !important;
      }

      html[data-cozy-mode^="cozy-"] .badge-warn {
        background: rgba(217, 130, 140, 0.18) !important;
        border-color: #D9828C !important;
        color: #A84450 !important;
      }
      html[data-cozy-mode="cozy-dark"] .badge-warn {
        color: #F2A7B0 !important;
      }

      /* ================= PROGRESS & HP BARS ================= */
      html[data-cozy-mode^="cozy-"] .hp-bar {
        background: var(--border) !important;
        height: 10px !important;
        border-radius: 999px !important;
      }

      html[data-cozy-mode^="cozy-"] #profHpFill,
      html[data-cozy-mode^="cozy-"] .hp-fill {
        background: #D9828C !important;
        border-radius: 999px !important;
      }

      html[data-cozy-mode^="cozy-"] #weeklyPctBar {
        background: #65BFA5 !important;
      }

      html[data-cozy-mode^="cozy-"] #profPoints {
        color: var(--text) !important;
      }

      /* ================= INPUTS & FORMS (16PX FOR IOS SAFARI) ================= */
      html[data-cozy-mode^="cozy-"] input,
      html[data-cozy-mode^="cozy-"] select,
      html[data-cozy-mode^="cozy-"] textarea,
      html[data-cozy-mode^="cozy-"] .addon44-input {
        font-size: 16px !important;
        border-radius: 12px !important;
        border: 1px solid var(--border) !important;
        background: var(--card-2) !important;
        color: var(--text) !important;
        padding: 10px 12px !important;
        min-height: 44px;
        transition: border-color 0.18s ease, box-shadow 0.18s ease !important;
      }

      html[data-cozy-mode^="cozy-"] input:focus,
      html[data-cozy-mode^="cozy-"] select:focus,
      html[data-cozy-mode^="cozy-"] textarea:focus,
      html[data-cozy-mode^="cozy-"] .addon44-input:focus {
        border-color: #65BFA5 !important;
        box-shadow: 0 0 0 3px rgba(101, 191, 165, 0.2) !important;
      }

      /* ================= RPG COMPANION BOX COZY OVERRIDE ================= */
      html[data-cozy-mode^="cozy-"] #addonRpgCompanionBox {
        background: var(--card) !important;
        border: 1px solid var(--border) !important;
        border-radius: 18px !important;
        padding: 16px !important;
        box-shadow: var(--cozy-shadow) !important;
        color: var(--text) !important;
      }

      html[data-cozy-mode^="cozy-"] #addonRpgCompanionBox .rpg-window-frame {
        background: var(--card-2) !important;
        border: 1px solid var(--border) !important;
        border-radius: 14px !important;
      }

      /* ================= COZY WELCOME & MOTIVATION CARDS ================= */
      .cozy_welcome_card {
        background: #17233B;
        color: #F3F0E8;
        border-radius: 18px;
        padding: 16px;
        margin-bottom: 14px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        box-shadow: 0 6px 20px rgba(23, 35, 59, 0.14);
      }

      .cozy_cat_avatar {
        width: 52px;
        height: 52px;
        border-radius: 16px;
        object-fit: cover;
        background: #263B55;
        border: 2px solid #F4C95D;
        flex-shrink: 0;
      }

      .cozy_motivation_card {
        background: var(--card);
        border: 1px solid var(--border);
        border-radius: 18px;
        padding: 14px 16px;
        margin-bottom: 14px;
        display: flex;
        align-items: center;
        gap: 12px;
        box-shadow: var(--cozy-shadow);
      }

      /* ================= AUTH VIEW COZY REDESIGN ================= */
      html[data-cozy-mode^="cozy-"] #authView .card {
        border-radius: 22px !important;
        padding: 22px 18px !important;
        box-shadow: var(--cozy-shadow-lg) !important;
      }

      /* ================= MODALS & SAFE AREA (100DVH) ================= */
      html[data-cozy-mode^="cozy-"] .modal-backdrop {
        background: rgba(23, 35, 59, 0.65) !important;
        backdrop-filter: blur(6px);
        padding: calc(14px + env(safe-area-inset-top, 0px)) 14px calc(14px + env(safe-area-inset-bottom, 0px)) 14px !important;
      }

      html[data-cozy-mode^="cozy-"] .modal-box {
        background: var(--card) !important;
        border: 1px solid var(--border) !important;
        border-radius: 20px !important;
        max-height: calc(100dvh - 32px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)) !important;
        box-shadow: var(--cozy-shadow-lg) !important;
        color: var(--text) !important;
      }

      /* ================= FLOATING CONTROLS & BOTTOM BAR ================= */
      html[data-cozy-mode^="cozy-"] #addon51IgBottomBar {
        background: rgba(23, 35, 59, 0.96) !important;
        border-top: 1px solid rgba(255, 255, 255, 0.1) !important;
      }

      html[data-cozy-mode^="cozy-"] .chat-fab {
        background: #17233B !important;
        color: #F4C95D !important;
        border: 2px solid #F4C95D !important;
        box-shadow: 0 6px 20px rgba(23, 35, 59, 0.28) !important;
      }

      html[data-cozy-mode^="cozy-"] .chat-window {
        background: var(--card) !important;
        border: 1px solid var(--border) !important;
        border-radius: 18px !important;
        box-shadow: var(--cozy-shadow-lg) !important;
      }

      html[data-cozy-mode^="cozy-"] .msg-user {
        background: #17233B !important;
        color: #F3F0E8 !important;
        border-radius: 14px 14px 4px 14px !important;
      }

      html[data-cozy-mode^="cozy-"] .msg-ai {
        background: var(--card-2) !important;
        border: 1px solid var(--border) !important;
        color: var(--text) !important;
        border-radius: 14px 14px 14px 4px !important;
      }

      /* ================= PRESERVE CRITICAL DANGER OVERRIDE (PTS <= 0 OR HP 0%) ================= */
      html.cozy_critical_override[data-cozy-mode^="cozy-"] body {
        background-color: #2B0B12 !important;
        color: #FEE2E2 !important;
      }
      html.cozy_critical_override[data-cozy-mode^="cozy-"] .card,
      html.cozy_critical_override[data-cozy-mode^="cozy-"] #addonRpgCompanionBox {
        background: #3B0F19 !important;
        border-color: #EF4444 !important;
        color: #FEE2E2 !important;
      }

      /* ================= REDUCED MOTION ACCESSIBILITY ================= */
      @media (prefers-reduced-motion: reduce) {
        html[data-cozy-mode^="cozy-"] *,
        html[data-cozy-mode^="cozy-"] *::before,
        html[data-cozy-mode^="cozy-"] *::after {
          animation-duration: 0.01ms !important;
          animation-iteration-count: 1 !important;
          transition-duration: 0.01ms !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  /* --- 4. อัปเดต Attribute ธีม & สถานะวิกฤต (ไม่ทับระบบสีแดงเมื่อแต้ม <= 0 หรือ HP 0%) --- */
  function cozy_applyThemeState() {
    cozy_injectFonts();
    cozy_injectMasterStyles();

    const mode = cozy_getThemeMode();
    if (mode === 'legacy') {
      document.documentElement.removeAttribute('data-cozy-mode');
      document.documentElement.classList.remove('cozy_critical_override');
      return;
    }

    document.documentElement.setAttribute('data-cozy-mode', mode);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', '#17233B');
    }

    const isCritical = cozy_isCriticalState();
    document.documentElement.classList.toggle('cozy_critical_override', isCritical);
  }

  /* --- 5. สร้างรูปแมวอ่านหนังสือใส่แว่น LifeFlow พร้อม SVG Fallback --- */
  function cozy_createLogoImgHtml(className, altText) {
    return (
      '<img src="./logo.png" alt="' +
      altText +
      '" class="' +
      className +
      '" onerror="this.onerror=null;this.src=\'' +
      COZY_CAT_FALLBACK_SVG +
      '\';" />'
    );
  }

  /* --- 6. ตกแต่งหน้า Login/Register ด้วยแบรนด์แมว LifeFlow – Cozy Focus --- */
  function cozy_enhanceAuthView() {
    const authCard = document.querySelector('#authView .card');
    if (!authCard || document.getElementById('cozy_auth_brand_header')) return;

    const header = document.createElement('div');
    header.id = 'cozy_auth_brand_header';
    header.style.cssText =
      'text-align:center;margin-bottom:16px;padding-bottom:14px;border-bottom:1px solid var(--border);';
    header.innerHTML =
      cozy_createLogoImgHtml('cozy_cat_avatar', 'LifeFlow Cat') +
      '<div style="font-size:19px;font-weight:700;margin-top:8px;color:var(--text);">LifeFlow – Cozy Focus</div>' +
      '<div style="font-size:12px;color:var(--muted);margin-top:2px;">A cozy space to organize your life and grow at your own pace.</div>';

    const oldTitleRow = authCard.firstElementChild;
    if (oldTitleRow) oldTitleRow.style.display = 'none';
    authCard.insertBefore(header, authCard.firstChild);
  }

  /* --- 7. แทรก Welcome Header & Motivation Card ในหน้า Dashboard (#sec-dashboard / #sec-today) --- */
  function cozy_renderDashboardCards() {
    const dashSec = document.getElementById('sec-dashboard') || document.getElementById('sec-today');
    if (!dashSec) return;

    const u = cozy_getUser();
    const en = cozy_isEn();
    const userName = u?.name || 'Friend';

    const now = new Date();
    const dateLabel = now.toLocaleDateString(en ? 'en-US' : 'th-TH', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });

    const hour = now.getHours();
    const greetText = en
      ? hour < 12
        ? `Good morning, ${userName}`
        : hour < 18
        ? `Good afternoon, ${userName}`
        : `Cozy evening, ${userName}`
      : hour < 12
      ? `สวัสดีตอนเช้า, ${userName}`
      : hour < 18
      ? `สวัสดีตอนบ่าย, ${userName}`
      : `สวัสดีตอนเย็น, ${userName}`;

    // 7.1 Welcome Header
    let welcomeEl = document.getElementById('cozy_welcome_header');
    if (!welcomeEl) {
      welcomeEl = document.createElement('div');
      welcomeEl.id = 'cozy_welcome_header';
      welcomeEl.className = 'cozy_welcome_card';
      dashSec.insertBefore(welcomeEl, dashSec.firstChild);
    }

    welcomeEl.innerHTML = `
      <div style="min-width:0;">
        <div style="font-size:11px;font-weight:600;color:#F4C95D;letter-spacing:0.3px;">LifeFlow – Cozy Focus</div>
        <div style="font-size:16px;font-weight:700;color:#F3F0E8;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
          ${greetText}
        </div>
        <div style="font-size:12px;color:#AAB5C6;margin-top:2px;">${dateLabel}</div>
      </div>
      ${cozy_createLogoImgHtml('cozy_cat_avatar', 'LifeFlow Study Cat')}
    `;

    // 7.2 Motivation Card (สุ่มคำคมประจำวันตามวันที่)
    let motEl = document.getElementById('cozy_motivation_card');
    if (!motEl) {
      motEl = document.createElement('div');
      motEl.id = 'cozy_motivation_card';
      motEl.className = 'cozy_motivation_card';
      welcomeEl.insertAdjacentElement('afterend', motEl);
    }

    const dayIndex = now.getDate() % COZY_QUOTES.length;
    const quoteObj = COZY_QUOTES[dayIndex];
    motEl.innerHTML = `
      ${cozy_createLogoImgHtml('cozy_cat_avatar', 'Cozy Cat')}
      <div style="min-width:0;">
        <div style="font-size:11px;font-weight:700;color:#65BFA5;margin-bottom:2px;">
          ${en ? 'Daily Cozy Note' : 'กำลังใจประจำวัน'}
        </div>
        <div style="font-size:13px;line-height:1.45;color:var(--text);">
          “${en ? quoteObj.en : quoteObj.th}”
        </div>
      </div>
    `;
  }

  /* --- 8. เพิ่มตัวเลือกสลับโหมด Cozy Light / Cozy Dark / Legacy ในหน้าตั้งค่า (#sec-settings) --- */
  function cozy_injectSettingsThemeSelector() {
    const settingsCard = document.querySelector('#sec-settings .card');
    if (!settingsCard || document.getElementById('cozy_theme_mode_box')) return;

    const en = cozy_isEn();
    const curMode = cozy_getThemeMode();

    const box = document.createElement('div');
    box.id = 'cozy_theme_mode_box';
    box.style.cssText =
      'margin-bottom:14px;padding:12px 14px;border-radius:14px;border:1px solid var(--border);background:var(--card-2);';

    box.innerHTML = `
      <label for="cozy_mode_select" style="font-size:13px;font-weight:700;color:var(--text);margin-bottom:6px;display:block;">
        ${en ? 'Appearance Mode (Cozy Focus Edition)' : 'โหมดหน้าตาแอป (Cozy Focus Edition)'}
      </label>
      <select id="cozy_mode_select">
        <option value="cozy-light" ${curMode === 'cozy-light' ? 'selected' : ''}>
          ${en ? 'Cozy Focus Light (Warm Cream — Default)' : 'Cozy Focus Light (โทนครีมอบอุ่นสบายตา — ค่าเริ่มต้น)'}
        </option>
        <option value="cozy-dark" ${curMode === 'cozy-dark' ? 'selected' : ''}>
          ${en ? 'Cozy Focus Dark (Midnight Navy)' : 'Cozy Focus Dark (โหมดมืดถนอมสายตา)'}
        </option>
        <option value="legacy" ${curMode === 'legacy' ? 'selected' : ''}>
          ${en ? 'Classic RPG Theme (Original)' : 'ธีมดั้งเดิม (Classic RPG)'}
        </option>
      </select>
    `;

    const grid = settingsCard.querySelector('.grid-2');
    if (grid) {
      settingsCard.insertBefore(box, grid);
    } else {
      settingsCard.appendChild(box);
    }

    document.getElementById('cozy_mode_select')?.addEventListener('change', (e) => {
      const nextMode = e.target.value;
      localStorage.setItem(COZY_MODE_KEY, nextMode);
      const u = cozy_getUser();
      if (u) {
        if (!u.settings) u.settings = {};
        u.settings.cozyMode = nextMode;
        if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      }
      cozy_applyThemeState();
    });
  }

  /* --- 9. Non-Destructive Function Wrapping ครอบฟังก์ชันเดิม --- */
  const cozy_prevBootApp = window.bootApp;
  window.bootApp = function () {
    const res = typeof cozy_prevBootApp === 'function' ? cozy_prevBootApp.apply(this, arguments) : undefined;
    cozy_applyThemeState();
    cozy_renderDashboardCards();
    cozy_injectSettingsThemeSelector();
    return res;
  };

  const cozy_prevRenderAll = window.renderAll;
  window.renderAll = function () {
    const res = typeof cozy_prevRenderAll === 'function' ? cozy_prevRenderAll.apply(this, arguments) : undefined;
    cozy_applyThemeState();
    cozy_renderDashboardCards();
    cozy_injectSettingsThemeSelector();
    return res;
  };

  const cozy_prevRenderDashboard = window.renderDashboard;
  window.renderDashboard = function () {
    const res =
      typeof cozy_prevRenderDashboard === 'function' ? cozy_prevRenderDashboard.apply(this, arguments) : undefined;
    cozy_renderDashboardCards();
    return res;
  };

  const cozy_prevToggleLang = window.toggleAddonForceLang;
  window.toggleAddonForceLang = function () {
    const res = typeof cozy_prevToggleLang === 'function' ? cozy_prevToggleLang.apply(this, arguments) : undefined;
    setTimeout(() => {
      cozy_renderDashboardCards();
      const box = document.getElementById('cozy_theme_mode_box');
      if (box) {
        box.remove();
        cozy_injectSettingsThemeSelector();
      }
    }, 60);
    return res;
  };

  /* --- 10. เริ่มทำงานทันที & เฝ้าดูการเปลี่ยนแปลง DOM แบบ Debounced --- */
  function cozy_bootstrap() {
    cozy_applyThemeState();
    cozy_enhanceAuthView();
    cozy_renderDashboardCards();
    cozy_injectSettingsThemeSelector();

    if (document.body) {
      const obs = new MutationObserver(() => {
        if (cozy_observerTimer) clearTimeout(cozy_observerTimer);
        cozy_observerTimer = setTimeout(() => {
          cozy_applyThemeState();
          if (!document.getElementById('cozy_welcome_header')) {
            cozy_renderDashboardCards();
          }
          if (!document.getElementById('cozy_theme_mode_box')) {
            cozy_injectSettingsThemeSelector();
          }
        }, 120);
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', cozy_bootstrap);
  } else {
    cozy_bootstrap();
  }
})();
/* === 66. 8-HOUR PUBLIC Q&A FORUM & ADMIN MODERATION (APPEND-ONLY) === */
(function initAddon66() {
  const ADDON66_EIGHT_HOURS_MS = 8 * 60 * 60 * 1000; // 28,800,000 ms
  const ADDON66_LAST_SEEN_KEY = 'addon66_forum_last_seen_ts_v1';
  const ADDON66_STYLE_ID = 'addon66_forum_styles';
  const ADDON66_BTN_ID = 'addon66NavForumBtn';
  const ADDON66_MODAL_ID = 'addon66ForumModal';

  let addon66_threadsMap = {};
  let addon66_activeThreadId = null;
  let addon66_isCreating = false;
  let addon66_pollTimer = null;
  let addon66_isSyncing = false;
  let addon66_observerGuard = false;
  let addon66_hiddenElsBackup = [];

  /* --- 1. Helpers: ภาษา, ผู้ใช้ปัจจุบัน, สิทธิ์แอดมิน, Firebase URL --- */
  function addon66_isEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    try {
      if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
        return String(currentUser.settings.lang).toLowerCase() === 'en';
      }
    } catch (e) {}
    return false;
  }

  function addon66_getUser() {
    try {
      if (typeof currentUser !== 'undefined' && currentUser) return currentUser;
    } catch (e) {}
    return window.currentUser || null;
  }

  function addon66_getUserId(u) {
    if (!u) return '';
    return String(u.id || u.username || u.userId || u.email || u.name || '').trim();
  }

  function addon66_isAdmin() {
    const u = addon66_getUser();
    if (!u) return false;
    if (u.isAdmin === true) return true;
    const rawId = String(u.id || u.username || u.userId || '').toLowerCase().trim();
    const rawName = String(u.name || '').toLowerCase().trim();
    return (
      rawId === 'admin1' ||
      rawId === 'adminnam' ||
      rawName === 'admin1' ||
      rawName === 'adminnam'
    );
  }

  function addon66_getDbBaseUrl() {
    let raw = '';
    try {
      if (typeof FIREBASE_DB_URL !== 'undefined' && FIREBASE_DB_URL) raw = FIREBASE_DB_URL;
    } catch (e) {}
    if (!raw && window.FIREBASE_DB_URL) raw = window.FIREBASE_DB_URL;
    if (!raw) raw = 'https://lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app';
    return String(raw).replace(/\/+$/, '');
  }

  function addon66_esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function addon66_formatRemaining(createdAt) {
    const en = addon66_isEn();
    const remMs = Math.max(0, ADDON66_EIGHT_HOURS_MS - (Date.now() - Number(createdAt || 0)));
    const totalMins = Math.ceil(remMs / 60000);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    if (en) {
      return hrs > 0 ? `${hrs}h ${mins}m left` : `${mins}m left`;
    }
    return hrs > 0 ? `เหลือ ${hrs} ชม. ${mins} น.` : `เหลือ ${mins} น.`;
  }

  function addon66_formatTimeAgo(ts) {
    const en = addon66_isEn();
    const diffSec = Math.max(1, Math.floor((Date.now() - Number(ts || 0)) / 1000));
    if (diffSec < 60) return en ? 'Just now' : 'เมื่อสักครู่';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return en ? `${diffMin}m ago` : `${diffMin} นาทีที่แล้ว`;
    const diffHr = Math.floor(diffMin / 60);
    return en ? `${diffHr}h ago` : `${diffHr} ชม.ที่แล้ว`;
  }

  function addon66_avatarHtml(name, avatarUrl, size = 34) {
    const safeName = addon66_esc(name || 'User');
    const initial = addon66_esc((String(name || 'U').trim()[0] || 'U').toUpperCase());
    if (avatarUrl && typeof avatarUrl === 'string' && avatarUrl.trim().length > 4) {
      return `<img src="${addon66_esc(avatarUrl)}" alt="${safeName}" style="width:${size}px;height:${size}px;border-radius:50%;object-fit:cover;border:1.5px solid #F4C95D;flex-shrink:0;" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" /><div style="display:none;width:${size}px;height:${size}px;border-radius:50%;background:#263B55;color:#F4C95D;font-weight:700;font-size:${Math.round(size * 0.42)}px;align-items:center;justify-content:center;flex-shrink:0;">${initial}</div>`;
    }
    return `<div style="display:flex;width:${size}px;height:${size}px;border-radius:50%;background:#263B55;color:#F4C95D;font-weight:700;font-size:${Math.round(size * 0.42)}px;align-items:center;justify-content:center;border:1.5px solid rgba(244,201,93,0.45);flex-shrink:0;">${initial}</div>`;
  }

  /* --- 2. ฉีด CSS สำหรับ Modal & Bottom Bar --- */
  function addon66_injectStyles() {
    if (document.getElementById(ADDON66_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = ADDON66_STYLE_ID;
    style.textContent = `
      #${ADDON66_BTN_ID} {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        background: transparent;
        border: none;
        color: inherit;
        cursor: pointer;
        padding: 6px 12px;
        border-radius: 12px;
        font-weight: 600;
        font-size: 13px;
        transition: transform 0.14s ease, background-color 0.18s ease;
      }
      #${ADDON66_BTN_ID}:active {
        transform: scale(0.95);
      }
      #addon66ForumUnreadDot {
        position: absolute;
        top: 4px;
        right: 6px;
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #EF4444;
        border: 1.5px solid #17233B;
        display: none;
      }
      #${ADDON66_MODAL_ID} {
        position: fixed;
        inset: 0;
        z-index: 10050;
        background: rgba(17, 24, 39, 0.72);
        backdrop-filter: blur(6px);
        display: none;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: calc(10px + env(safe-area-inset-top, 0px)) 10px calc(10px + env(safe-area-inset-bottom, 0px)) 10px;
      }
      .addon66_sheet {
        width: 100%;
        max-width: 680px;
        height: calc(100dvh - 20px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
        max-height: 860px;
        background: var(--card, #FFFFFF);
        color: var(--text, #26334A);
        border: 1px solid var(--border, #E8E3D9);
        border-radius: 20px;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        box-shadow: 0 16px 40px rgba(0, 0, 0, 0.28);
      }
      .addon66_header {
        background: #17233B;
        color: #F3F0E8;
        padding: 13px 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-shrink: 0;
      }
      .addon66_body {
        flex: 1;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        padding: 14px;
        background: var(--bg, #F4F0E7);
      }
      .addon66_thread_card {
        background: var(--card, #FFFFFF);
        border: 1px solid var(--border, #E8E3D9);
        border-radius: 16px;
        padding: 14px;
        margin-bottom: 12px;
        cursor: pointer;
        transition: transform 0.14s ease, border-color 0.18s ease;
        box-shadow: 0 3px 10px rgba(23, 35, 59, 0.05);
      }
      .addon66_thread_card:active {
        transform: scale(0.99);
      }
      .addon66_expiry_pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 11px;
        font-weight: 700;
        padding: 3px 8px;
        border-radius: 999px;
        background: rgba(244, 201, 93, 0.22);
        color: #8A6108;
        border: 1px solid rgba(244, 201, 93, 0.5);
      }
      html[data-cozy-mode="cozy-dark"] .addon66_expiry_pill {
        color: #F4C95D;
      }
      .addon66_del_btn {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 11px;
        font-weight: 700;
        padding: 4px 9px;
        border-radius: 10px;
        border: 1px solid #EF4444;
        background: rgba(239, 68, 68, 0.12);
        color: #DC2626;
        cursor: pointer;
      }
      html[data-cozy-mode="cozy-dark"] .addon66_del_btn {
        color: #FCA5A5;
      }
      .addon66_footer_bar {
        padding: 10px 12px calc(10px + env(safe-area-inset-bottom, 0px)) 12px;
        background: var(--card, #FFFFFF);
        border-top: 1px solid var(--border, #E8E3D9);
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }
      .addon66_input {
        width: 100%;
        font-size: 16px !important;
        padding: 10px 12px;
        border-radius: 12px;
        border: 1px solid var(--border, #E8E3D9);
        background: var(--card-2, #FAF8F3);
        color: var(--text, #26334A);
        outline: none;
      }
      .addon66_input:focus {
        border-color: #65BFA5;
      }
      .addon66_primary_btn {
        background: #65BFA5;
        color: #17233B;
        border: none;
        border-radius: 12px;
        padding: 10px 14px;
        font-weight: 700;
        font-size: 14px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .addon66_comment_item {
        background: var(--card, #FFFFFF);
        border: 1px solid var(--border, #E8E3D9);
        border-radius: 14px;
        padding: 11px 12px;
        margin-bottom: 10px;
      }
    `;
    document.head.appendChild(style);
  }

  /* --- 3. วางปุ่มกระทู้ข้างปุ่มแชทสาธารณะใน #addon51IgBottomBar --- */
  function addon66_mountNavButton() {
    const bar = document.getElementById('addon51IgBottomBar');
    if (!bar) return;

    bar.style.display = 'flex';
    bar.style.justifyContent = 'center';
    bar.style.alignItems = 'center';
    bar.style.gap = '16px';

    let btn = document.getElementById(ADDON66_BTN_ID);
    const en = addon66_isEn();

    if (!btn) {
      btn = document.createElement('button');
      btn.id = ADDON66_BTN_ID;
      btn.type = 'button';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        addon66_openModal();
      });

      const chatBtn = document.getElementById('addon51NavChatBtn');
      if (chatBtn && chatBtn.parentElement === bar) {
        chatBtn.insertAdjacentElement('afterend', btn);
      } else {
        bar.appendChild(btn);
      }
    }

    const dotVisible = document.getElementById('addon66ForumUnreadDot')?.style.display === 'block';
    btn.innerHTML = `
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
        <line x1="12" y1="17" x2="12.01" y2="17"></line>
      </svg>
      <span>${en ? 'Q&A Forum' : 'กระทู้ถาม-ตอบ'}</span>
      <span id="addon66ForumUnreadDot" style="display:${dotVisible ? 'block' : 'none'};"></span>
    `;
  }

  /* --- 4. ซ่อน / คืนค่าปุ่มลอยตอนเปิด-ปิดหน้าต่างกระทู้ --- */
  function addon66_toggleFloatingOverlays(hide) {
    const selectors = [
      '#addon51IgBottomBar',
      '#addonLangSwitchPill',
      '.chat-fab',
      '#addonFloatingMusicPlayer',
      '#floatingMusicDock',
      '[id*="MusicPlayer"]',
      '[id*="musicDock"]'
    ];

    if (hide) {
      addon66_hiddenElsBackup = [];
      selectors.forEach((sel) => {
        document.querySelectorAll(sel).forEach((el) => {
          if (el.id === ADDON66_MODAL_ID) return;
          if (el.style.display !== 'none') {
            addon66_hiddenElsBackup.push({ el, prevDisplay: el.style.display });
            el.style.setProperty('display', 'none', 'important');
          }
        });
      });
    } else {
      addon66_hiddenElsBackup.forEach(({ el, prevDisplay }) => {
        if (el) {
          el.style.removeProperty('display');
          if (prevDisplay) el.style.display = prevDisplay;
        }
      });
      addon66_hiddenElsBackup = [];
      addon66_mountNavButton();
    }
  }

  /* --- 5. Firebase Sync + ลบกระทู้อัตโนมัติเมื่อครบ 8 ชั่วโมง --- */
  async function addon66_syncThreads(silent = true) {
    if (addon66_isSyncing) return;
    addon66_isSyncing = true;
    const baseUrl = addon66_getDbBaseUrl();

    try {
      const res = await fetch(`${baseUrl}/publicThreads.json`, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const now = Date.now();
      const validMap = {};
      const expiredIds = [];
      let newestTs = 0;

      if (data && typeof data === 'object') {
        Object.keys(data).forEach((tid) => {
          const item = data[tid];
          if (!item || typeof item !== 'object') return;
          const createdAt = Number(item.createdAt || 0);
          if (!createdAt || now - createdAt >= ADDON66_EIGHT_HOURS_MS) {
            expiredIds.push(tid);
          } else {
            validMap[tid] = { ...item, id: tid };
            if (createdAt > newestTs) newestTs = createdAt;
          }
        });
      }

      // ยิง DELETE เฉพาะกระทู้ที่ครบ 8 ชั่วโมงออกจาก Firebase ทันที
      if (expiredIds.length > 0) {
        await Promise.allSettled(
          expiredIds.map((tid) =>
            fetch(`${baseUrl}/publicThreads/${encodeURIComponent(tid)}.json`, {
              method: 'DELETE'
            })
          )
        );
      }

      addon66_threadsMap = validMap;
      addon66_updateUnreadDot(newestTs);

      const modal = document.getElementById(ADDON66_MODAL_ID);
      if (modal && modal.style.display === 'flex') {
        addon66_renderModalContent();
      }
    } catch (err) {
      if (!silent) console.warn('[Addon66] Sync error:', err);
    } finally {
      addon66_isSyncing = false;
    }
  }

  function addon66_updateUnreadDot(newestTs) {
    const dot = document.getElementById('addon66ForumUnreadDot');
    if (!dot) return;
    const modal = document.getElementById(ADDON66_MODAL_ID);
    const isModalOpen = modal && modal.style.display === 'flex';
    const lastSeen = Number(localStorage.getItem(ADDON66_LAST_SEEN_KEY) || 0);

    if (isModalOpen && newestTs > 0) {
      localStorage.setItem(ADDON66_LAST_SEEN_KEY, String(Math.max(lastSeen, newestTs)));
      dot.style.display = 'none';
      return;
    }
    dot.style.display = newestTs > lastSeen ? 'block' : 'none';
  }

  /* --- 6. สร้างกระทู้ใหม่ (Optimistic UI + PATCH /publicThreads/${threadId}.json) --- */
  async function addon66_submitNewThread(title, body) {
    const u = addon66_getUser();
    const authorId = addon66_getUserId(u) || 'guest_' + Date.now();
    const authorName = String(u?.name || u?.username || 'Student').trim();
    const authorAvatar = String(u?.avatar || u?.photo || '').trim();
    const now = Date.now();
    const threadId = `th_${now}_${Math.random().toString(36).slice(2, 7)}`;

    const payload = {
      id: threadId,
      title: title.trim(),
      body: body.trim(),
      authorId,
      authorName,
      authorAvatar,
      createdAt: now,
      comments: {}
    };

    // Optimistic UI: แสดงขึ้นหน้าจอทันที
    addon66_threadsMap[threadId] = payload;
    addon66_isCreating = false;
    addon66_activeThreadId = threadId;
    localStorage.setItem(ADDON66_LAST_SEEN_KEY, String(now));
    addon66_renderModalContent();

    const baseUrl = addon66_getDbBaseUrl();
    try {
      await fetch(`${baseUrl}/publicThreads/${encodeURIComponent(threadId)}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch (err) {
      console.warn('[Addon66] Create thread failed:', err);
    }
  }

  /* --- 7. ส่งคอมเมนต์ (Optimistic UI + PATCH /publicThreads/${threadId}/comments/${commentId}.json) --- */
  async function addon66_submitComment(threadId, text) {
    const thread = addon66_threadsMap[threadId];
    if (!thread) return;

    const u = addon66_getUser();
    const authorId = addon66_getUserId(u) || 'guest_' + Date.now();
    const authorName = String(u?.name || u?.username || 'Student').trim();
    const authorAvatar = String(u?.avatar || u?.photo || '').trim();
    const now = Date.now();
    const commentId = `cm_${now}_${Math.random().toString(36).slice(2, 7)}`;

    const commentObj = {
      id: commentId,
      text: text.trim(),
      authorId,
      authorName,
      authorAvatar,
      createdAt: now
    };

    // Optimistic UI
    if (!thread.comments || typeof thread.comments !== 'object') {
      thread.comments = {};
    }
    thread.comments[commentId] = commentObj;
    addon66_renderModalContent();

    const baseUrl = addon66_getDbBaseUrl();
    try {
      await fetch(
        `${baseUrl}/publicThreads/${encodeURIComponent(threadId)}/comments/${encodeURIComponent(commentId)}.json`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(commentObj)
        }
      );
    } catch (err) {
      console.warn('[Addon66] Comment patch failed:', err);
    }
  }

  /* --- 8. ลบกระทู้ / ลบคอมเมนต์ (แอดมินลบได้ทุกอัน, เจ้าของลบของตัวเองได้) --- */
  async function addon66_deleteThread(threadId) {
    const thread = addon66_threadsMap[threadId];
    if (!thread) return;
    const isAdmin = addon66_isAdmin();
    const curUid = addon66_getUserId(addon66_getUser());
    if (!isAdmin && (!curUid || curUid !== String(thread.authorId || ''))) return;

    const en = addon66_isEn();
    if (!window.confirm(en ? 'Delete this thread permanently?' : 'ยืนยันลบกระทู้นี้ถาวรหรือไม่?')) {
      return;
    }

    delete addon66_threadsMap[threadId];
    if (addon66_activeThreadId === threadId) addon66_activeThreadId = null;
    addon66_renderModalContent();

    const baseUrl = addon66_getDbBaseUrl();
    try {
      await fetch(`${baseUrl}/publicThreads/${encodeURIComponent(threadId)}.json`, {
        method: 'DELETE'
      });
    } catch (err) {
      console.warn('[Addon66] Delete thread failed:', err);
    }
  }

  async function addon66_deleteComment(threadId, commentId) {
    const thread = addon66_threadsMap[threadId];
    if (!thread || !thread.comments || !thread.comments[commentId]) return;
    const comment = thread.comments[commentId];
    const isAdmin = addon66_isAdmin();
    const curUid = addon66_getUserId(addon66_getUser());
    if (!isAdmin && (!curUid || curUid !== String(comment.authorId || ''))) return;

    const en = addon66_isEn();
    if (!window.confirm(en ? 'Delete this comment?' : 'ยืนยันลบคอมเมนต์นี้หรือไม่?')) {
      return;
    }

    delete thread.comments[commentId];
    addon66_renderModalContent();

    const baseUrl = addon66_getDbBaseUrl();
    try {
      await fetch(
        `${baseUrl}/publicThreads/${encodeURIComponent(threadId)}/comments/${encodeURIComponent(commentId)}.json`,
        { method: 'DELETE' }
      );
    } catch (err) {
      console.warn('[Addon66] Delete comment failed:', err);
    }
  }

  /* --- 9. เปิด / ปิด Modal และวาดหน้าจอ --- */
  function addon66_ensureModal() {
    let modal = document.getElementById(ADDON66_MODAL_ID);
    if (!modal) {
      modal = document.createElement('div');
      modal.id = ADDON66_MODAL_ID;
      modal.innerHTML = `<div class="addon66_sheet" id="addon66_sheet_box"></div>`;
      modal.addEventListener('click', (e) => {
        if (e.target === modal) addon66_closeModal();
      });
      document.body.appendChild(modal);
    }
    return modal;
  }

  function addon66_openModal() {
    addon66_injectStyles();
    const modal = addon66_ensureModal();
    addon66_activeThreadId = null;
    addon66_isCreating = false;
    modal.style.display = 'flex';
    addon66_toggleFloatingOverlays(true);
    localStorage.setItem(ADDON66_LAST_SEEN_KEY, String(Date.now()));
    addon66_updateUnreadDot(0);
    addon66_renderModalContent();
    addon66_syncThreads(false);
  }

  function addon66_closeModal() {
    const modal = document.getElementById(ADDON66_MODAL_ID);
    if (modal) modal.style.display = 'none';
    addon66_activeThreadId = null;
    addon66_isCreating = false;
    addon66_toggleFloatingOverlays(false);
  }

  function addon66_renderModalContent() {
    const sheet = document.getElementById('addon66_sheet_box');
    if (!sheet) return;

    const en = addon66_isEn();
    const isAdmin = addon66_isAdmin();
    const curUid = addon66_getUserId(addon66_getUser());
    const now = Date.now();

    // กรองเฉพาะกระทู้ที่ยังไม่หมดอายุ 8 ชั่วโมง
    const validThreads = Object.values(addon66_threadsMap)
      .filter((t) => t && now - Number(t.createdAt || 0) < ADDON66_EIGHT_HOURS_MS)
      .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));

    /* ----- VIEW A: หน้าฟอร์มตั้งกระทู้ใหม่ ----- */
    if (addon66_isCreating) {
      sheet.innerHTML = `
        <div class="addon66_header">
          <button type="button" id="addon66_back_btn" style="background:#263B55;color:#F3F0E8;border:none;border-radius:10px;padding:6px 12px;font-weight:600;cursor:pointer;">
            ${en ? '← Back' : '← กลับ'}
          </button>
          <div style="font-weight:700;font-size:15px;">
            ${en ? 'New Public Question (8h)' : 'ตั้งกระทู้คำถามใหม่ (อยู่ได้ 8 ชม.)'}
          </div>
          <button type="button" id="addon66_close_btn" style="background:transparent;color:#F3F0E8;border:none;font-size:20px;line-height:1;cursor:pointer;padding:4px 8px;">✕</button>
        </div>
        <div class="addon66_body">
          <div style="background:var(--card,#FFF);border:1px solid var(--border,#E8E3D9);border-radius:16px;padding:16px;">
            <label style="display:block;font-size:13px;font-weight:700;margin-bottom:6px;">
              ${en ? 'Question Title *' : 'หัวข้อคำถาม *'}
            </label>
            <input id="addon66_title_input" class="addon66_input" type="text" maxlength="140" placeholder="${
              en ? 'e.g., Anyone studying Tax Law tonight?' : 'เช่น คืนนี้มีใครอ่านวิชาภาษีบ้างครับ?'
            }" style="margin-bottom:14px;" />

            <label style="display:block;font-size:13px;font-weight:700;margin-bottom:6px;">
              ${en ? 'Details (Optional)' : 'รายละเอียดเพิ่มเติม (ไม่บังคับ)'}
            </label>
            <textarea id="addon66_body_input" class="addon66_input" rows="5" maxlength="1000" placeholder="${
              en ? 'Write more details or context...' : 'พิมพ์รายละเอียดคำถามหรือเรื่องที่อยากชวนคุย...'
            }" style="resize:vertical;margin-bottom:14px;"></textarea>

            <div style="font-size:12px;color:var(--muted,#788394);margin-bottom:14px;">
              ${
                en
                  ? '⏳ This thread will automatically expire and delete after 8 hours.'
                  : '⏳ กระทู้นี้จะแสดงในพื้นที่สาธารณะและลบอัตโนมัติเมื่อครบ 8 ชั่วโมง'
              }
            </div>

            <button type="button" id="addon66_post_thread_btn" class="addon66_primary_btn" style="width:100%;padding:12px;">
              ${en ? 'Post Question' : 'โพสต์กระทู้คำถาม'}
            </button>
          </div>
        </div>
      `;

      document.getElementById('addon66_back_btn')?.addEventListener('click', () => {
        addon66_isCreating = false;
        addon66_renderModalContent();
      });
      document.getElementById('addon66_close_btn')?.addEventListener('click', addon66_closeModal);
      document.getElementById('addon66_post_thread_btn')?.addEventListener('click', () => {
        const titleEl = document.getElementById('addon66_title_input');
        const bodyEl = document.getElementById('addon66_body_input');
        const titleVal = (titleEl?.value || '').trim();
        const bodyVal = (bodyEl?.value || '').trim();
        if (!titleVal) {
          titleEl?.focus();
          return;
        }
        addon66_submitNewThread(titleVal, bodyVal);
      });
      return;
    }

    /* ----- VIEW B: หน้ารายละเอียดกระทู้ & คอมเมนต์ ----- */
    if (addon66_activeThreadId && addon66_threadsMap[addon66_activeThreadId]) {
      const th = addon66_threadsMap[addon66_activeThreadId];
      const canDeleteThread = isAdmin || (curUid && curUid === String(th.authorId || ''));
      const commentsList = Object.values(th.comments || {})
        .filter((c) => c && typeof c === 'object')
        .sort((a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0));

      const commentsHtml =
        commentsList.length === 0
          ? `<div style="text-align:center;padding:24px 12px;color:var(--muted,#788394);font-size:13px;">
              ${en ? 'No replies yet. Be the first to comment!' : 'ยังไม่มีความคิดเห็น มาเริ่มตอบคนแรกกันเลย!'}
             </div>`
          : commentsList
              .map((cm) => {
                const canDeleteCm = isAdmin || (curUid && curUid === String(cm.authorId || ''));
                return `
                  <div class="addon66_comment_item">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
                      <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                        ${addon66_avatarHtml(cm.authorName, cm.authorAvatar, 28)}
                        <div style="min-width:0;">
                          <div style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                            ${addon66_esc(cm.authorName || 'User')}
                          </div>
                          <div style="font-size:11px;color:var(--muted,#788394);">
                            ${addon66_formatTimeAgo(cm.createdAt)}
                          </div>
                        </div>
                      </div>
                      ${
                        canDeleteCm
                          ? `<button type="button" class="addon66_del_btn" data-del-comment="${addon66_esc(cm.id)}">
                              ${en ? 'Delete' : 'ลบ'}
                             </button>`
                          : ''
                      }
                    </div>
                    <div style="font-size:14px;line-height:1.5;white-space:pre-wrap;word-break:break-word;">
                      ${addon66_esc(cm.text)}
                    </div>
                  </div>
                `;
              })
              .join('');

      sheet.innerHTML = `
        <div class="addon66_header">
          <button type="button" id="addon66_back_list_btn" style="background:#263B55;color:#F3F0E8;border:none;border-radius:10px;padding:6px 12px;font-weight:600;cursor:pointer;">
            ${en ? '← Threads' : '← รวมกระทู้'}
          </button>
          <span class="addon66_expiry_pill" style="background:rgba(244,201,93,0.2);color:#F4C95D;">
            ⏳ ${addon66_formatRemaining(th.createdAt)}
          </span>
          <button type="button" id="addon66_close_btn" style="background:transparent;color:#F3F0E8;border:none;font-size:20px;line-height:1;cursor:pointer;padding:4px 8px;">✕</button>
        </div>

        <div class="addon66_body" id="addon66_detail_scroll">
          <div style="background:var(--card,#FFF);border:1px solid var(--border,#E8E3D9);border-radius:16px;padding:15px;margin-bottom:14px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
              <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                ${addon66_avatarHtml(th.authorName, th.authorAvatar, 36)}
                <div style="min-width:0;">
                  <div style="font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                    ${addon66_esc(th.authorName || 'User')}
                  </div>
                  <div style="font-size:11px;color:var(--muted,#788394);">
                    ${addon66_formatTimeAgo(th.createdAt)}
                  </div>
                </div>
              </div>
              ${
                canDeleteThread
                  ? `<button type="button" id="addon66_detail_del_thread" class="addon66_del_btn">
                      ${en ? 'Delete Thread' : 'ลบกระทู้'}
                     </button>`
                  : ''
              }
            </div>

            <div style="font-size:16px;font-weight:700;line-height:1.4;margin-bottom:6px;word-break:break-word;">
              ${addon66_esc(th.title)}
            </div>
            ${
              th.body
                ? `<div style="font-size:14px;line-height:1.55;color:var(--text,#26334A);white-space:pre-wrap;word-break:break-word;">${addon66_esc(
                    th.body
                  )}</div>`
                : ''
            }
          </div>

          <div style="font-size:13px;font-weight:700;margin-bottom:10px;color:var(--muted,#788394);">
            ${en ? `Replies (${commentsList.length})` : `ความคิดเห็นทั้งหมด (${commentsList.length})`}
          </div>
          ${commentsHtml}
        </div>

        <div class="addon66_footer_bar">
          <input id="addon66_comment_input" class="addon66_input" type="text" maxlength="500" placeholder="${
            en ? 'Write a public reply...' : 'พิมพ์คอมเมนต์ตอบกลับ...'
          }" />
          <button type="button" id="addon66_send_comment_btn" class="addon66_primary_btn">
            ${en ? 'Send' : 'ส่ง'}
          </button>
        </div>
      `;

      document.getElementById('addon66_back_list_btn')?.addEventListener('click', () => {
        addon66_activeThreadId = null;
        addon66_renderModalContent();
      });
      document.getElementById('addon66_close_btn')?.addEventListener('click', addon66_closeModal);
      document.getElementById('addon66_detail_del_thread')?.addEventListener('click', () => {
        addon66_deleteThread(th.id);
      });

      sheet.querySelectorAll('[data-del-comment]').forEach((delBtn) => {
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const cmId = delBtn.getAttribute('data-del-comment');
          if (cmId) addon66_deleteComment(th.id, cmId);
        });
      });

      const sendCommentAction = () => {
        const inp = document.getElementById('addon66_comment_input');
        const val = (inp?.value || '').trim();
        if (!val) return;
        inp.value = '';
        addon66_submitComment(th.id, val);
      };

      document.getElementById('addon66_send_comment_btn')?.addEventListener('click', sendCommentAction);
      document.getElementById('addon66_comment_input')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          sendCommentAction();
        }
      });
      return;
    }

    /* ----- VIEW C: หน้าหลักรวมกระทู้สาธารณะ 8 ชั่วโมง ----- */
    const cardsHtml =
      validThreads.length === 0
        ? `<div style="text-align:center;padding:42px 16px;color:var(--muted,#788394);">
            <div style="font-size:15px;font-weight:700;margin-bottom:4px;color:var(--text,#26334A);">
              ${en ? 'No active questions right now' : 'ยังไม่มีกระทู้คำถามในขณะนี้'}
            </div>
            <div style="font-size:13px;">
              ${
                en
                  ? 'Tap "+ New Question" above to start an 8-hour discussion.'
                  : 'กดปุ่ม "+ ตั้งกระทู้คำถามใหม่" ด้านบนเพื่อเริ่มตั้งคำถามได้เลย'
              }
            </div>
           </div>`
        : validThreads
            .map((th) => {
              const commentCount = th.comments && typeof th.comments === 'object' ? Object.keys(th.comments).length : 0;
              const canDelete = isAdmin || (curUid && curUid === String(th.authorId || ''));
              return `
                <div class="addon66_thread_card" data-open-thread="${addon66_esc(th.id)}">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
                    <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                      ${addon66_avatarHtml(th.authorName, th.authorAvatar, 32)}
                      <div style="min-width:0;">
                        <div style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                          ${addon66_esc(th.authorName || 'User')}
                        </div>
                        <div style="font-size:11px;color:var(--muted,#788394);">
                          ${addon66_formatTimeAgo(th.createdAt)}
                        </div>
                      </div>
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                      <span class="addon66_expiry_pill">⏳ ${addon66_formatRemaining(th.createdAt)}</span>
                      ${
                        canDelete
                          ? `<button type="button" class="addon66_del_btn" data-del-thread="${addon66_esc(th.id)}">
                              ${en ? 'Delete' : 'ลบกระทู้'}
                             </button>`
                          : ''
                      }
                    </div>
                  </div>

                  <div style="font-size:15px;font-weight:700;line-height:1.4;margin-bottom:4px;word-break:break-word;">
                    ${addon66_esc(th.title)}
                  </div>
                  ${
                    th.body
                      ? `<div style="font-size:13px;color:var(--muted,#788394);line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-bottom:8px;">${addon66_esc(
                          th.body
                        )}</div>`
                      : ''
                  }

                  <div style="display:flex;align-items:center;justify-content:space-between;padding-top:8px;border-top:1px solid var(--border,#E8E3D9);font-size:12px;font-weight:600;color:#65BFA5;">
                    <span>${en ? `${commentCount} replies` : `${commentCount} ความคิดเห็น`}</span>
                    <span>${en ? 'Open thread →' : 'เปิดอ่าน & ตอบกลับ →'}</span>
                  </div>
                </div>
              `;
            })
            .join('');

    sheet.innerHTML = `
      <div class="addon66_header">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#F4C95D" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
            <line x1="12" y1="17" x2="12.01" y2="17"></line>
          </svg>
          <div style="min-width:0;">
            <div style="font-weight:700;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${en ? '8-Hour Public Q&A Forum' : 'กระทู้ถาม-ตอบสาธารณะ (8 ชม.)'}
            </div>
            <div style="font-size:11px;color:#AAB5C6;">
              ${en ? 'Auto-deletes after 8 hours' : 'กระทู้จะลบอัตโนมัติเมื่อครบ 8 ชั่วโมง'}
            </div>
          </div>
        </div>
        <button type="button" id="addon66_close_btn" style="background:transparent;color:#F3F0E8;border:none;font-size:20px;line-height:1;cursor:pointer;padding:4px 8px;">✕</button>
      </div>

      <div class="addon66_body">
        <button type="button" id="addon66_new_thread_btn" class="addon66_primary_btn" style="width:100%;padding:12px;margin-bottom:14px;">
          ${en ? '+ New Question' : '+ ตั้งกระทู้คำถามใหม่'}
        </button>
        ${cardsHtml}
      </div>
    `;

    document.getElementById('addon66_close_btn')?.addEventListener('click', addon66_closeModal);
    document.getElementById('addon66_new_thread_btn')?.addEventListener('click', () => {
      addon66_isCreating = true;
      addon66_renderModalContent();
    });

    sheet.querySelectorAll('[data-open-thread]').forEach((card) => {
      card.addEventListener('click', () => {
        const tid = card.getAttribute('data-open-thread');
        if (tid && addon66_threadsMap[tid]) {
          addon66_activeThreadId = tid;
          addon66_renderModalContent();
        }
      });
    });

    sheet.querySelectorAll('[data-del-thread]').forEach((delBtn) => {
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const tid = delBtn.getAttribute('data-del-thread');
        if (tid) addon66_deleteThread(tid);
      });
    });
  }

  /* --- 10. Non-Destructive Wrapping ครอบ bootApp & toggleAddonForceLang --- */
  const addon66_prevBootApp = window.bootApp;
  window.bootApp = function () {
    const res = typeof addon66_prevBootApp === 'function' ? addon66_prevBootApp.apply(this, arguments) : undefined;
    addon66_injectStyles();
    addon66_mountNavButton();
    addon66_syncThreads(true);
    return res;
  };

  const addon66_prevToggleLang = window.toggleAddonForceLang;
  window.toggleAddonForceLang = function () {
    const res =
      typeof addon66_prevToggleLang === 'function' ? addon66_prevToggleLang.apply(this, arguments) : undefined;
    setTimeout(() => {
      addon66_mountNavButton();
      const modal = document.getElementById(ADDON66_MODAL_ID);
      if (modal && modal.style.display === 'flex') {
        addon66_renderModalContent();
      }
    }, 60);
    return res;
  };

  /* --- 11. Bootstrap & Safe Observer --- */
  function addon66_bootstrap() {
    addon66_injectStyles();
    addon66_mountNavButton();
    addon66_syncThreads(true);

    if (!addon66_pollTimer) {
      addon66_pollTimer = setInterval(() => {
        addon66_syncThreads(true);
      }, 25000);
    }

    if (document.body) {
      const obs = new MutationObserver(() => {
        if (addon66_observerGuard) return;
        addon66_observerGuard = true;
        try {
          if (document.getElementById('addon51IgBottomBar') && !document.getElementById(ADDON66_BTN_ID)) {
            addon66_mountNavButton();
          }
        } finally {
          addon66_observerGuard = false;
        }
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addon66_bootstrap);
  } else {
    addon66_bootstrap();
  }
})();
/* === 67. COMPACT ICON-ONLY FORUM BUTTON IN BOTTOM BAR (APPEND-ONLY) === */
(function initAddon67() {
  const ADDON67_STYLE_ID = 'addon67_compact_forum_btn_style';
  let addon67_observerGuard = false;
  let addon67_observerInstance = null;

  /* --- 1. ฉีด CSS บังคับปุ่ม #addon66NavForumBtn เป็นไอคอนเดี่ยวขนาดกะทัดรัด --- */
  function addon67_injectStyles() {
    if (document.getElementById(ADDON67_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = ADDON67_STYLE_ID;
    style.textContent = `
      #addon51IgBottomBar #addon66NavForumBtn,
      #addon66NavForumBtn {
        position: relative !important;
        min-width: 72px !important;
        width: 72px !important;
        height: 42px !important;
        padding: 0 !important;
        gap: 0 !important;
        border-radius: 999px !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        font-size: 0 !important;
        line-height: 0 !important;
        overflow: visible !important;
      }

      /* ซ่อน <span> ข้อความทั้งหมดภายในปุ่ม ยกเว้นจุดแจ้งเตือนสีแดง */
      #addon66NavForumBtn > span:not(#addon66ForumUnreadDot) {
        display: none !important;
        width: 0 !important;
        height: 0 !important;
        overflow: hidden !important;
        position: absolute !important;
        pointer-events: none !important;
      }

      /* คงขนาดและตำแหน่งไอคอน SVG ให้อยู่กึ่งกลางปุ่มอย่างคมชัด */
      #addon66NavForumBtn > svg {
        width: 21px !important;
        height: 21px !important;
        flex-shrink: 0 !important;
        display: block !important;
        margin: 0 !important;
      }

      /* คงจุดแจ้งเตือนสีแดงไว้มุมขวาบนของปุ่ม */
      #addon66NavForumBtn > #addon66ForumUnreadDot {
        position: absolute !important;
        top: 6px !important;
        right: 14px !important;
        width: 9px !important;
        height: 9px !important;
        border-radius: 50% !important;
        background: #EF4444 !important;
        border: 1.5px solid #17233B !important;
        z-index: 2 !important;
        pointer-events: none !important;
      }
    `;
    document.head.appendChild(style);
  }

  /* --- 2. ล้าง Text Node และซ่อน <span> ข้อความในปุ่มโดยคง SVG & Unread Dot ไว้ 100% --- */
  function addon67_compactForumButton() {
    if (addon67_observerGuard) return;
    addon67_observerGuard = true;

    try {
      const btn = document.getElementById('addon66NavForumBtn');
      if (!btn) return;

      // ตั้งค่า Accessibility Label แทนข้อความที่ซ่อน
      btn.setAttribute('aria-label', 'Public Q&A Forum');
      btn.setAttribute('title', 'กระทู้ถาม-ตอบสาธารณะ');

      // ลบเฉพาะ Text Node เปล่าๆ ที่อยู่นอก SVG และ Dot
      Array.from(btn.childNodes).forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE && node.textContent.trim().length > 0) {
          node.textContent = '';
        }
      });

      // ซ่อน <span> ข้อความทั้งหมด (เช่น "กระทู้ถาม-ตอบ", "Q&A Forum") ยกเว้น #addon66ForumUnreadDot
      btn.querySelectorAll('span').forEach((sp) => {
        if (sp.id !== 'addon66ForumUnreadDot') {
          sp.style.setProperty('display', 'none', 'important');
        }
      });
    } finally {
      addon67_observerGuard = false;
    }
  }

  /* --- 3. เฝ้าดู #addon51IgBottomBar และ document.body แบบมี Guard Flag --- */
  function addon67_attachObserver() {
    if (addon67_observerInstance) return;

    const target = document.getElementById('addon51IgBottomBar') || document.body;
    if (!target) return;

    addon67_observerInstance = new MutationObserver(() => {
      if (addon67_observerGuard) return;
      addon67_injectStyles();
      addon67_compactForumButton();
    });

    addon67_observerInstance.observe(target, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  /* --- 4. Non-Destructive Wrapping ครอบ toggleAddonForceLang & bootApp --- */
  const addon67_prevToggleLang = window.toggleAddonForceLang;
  window.toggleAddonForceLang = function () {
    const res =
      typeof addon67_prevToggleLang === 'function' ? addon67_prevToggleLang.apply(this, arguments) : undefined;
    setTimeout(() => {
      addon67_injectStyles();
      addon67_compactForumButton();
    }, 80);
    return res;
  };

  const addon67_prevBootApp = window.bootApp;
  window.bootApp = function () {
    const res = typeof addon67_prevBootApp === 'function' ? addon67_prevBootApp.apply(this, arguments) : undefined;
    addon67_injectStyles();
    addon67_compactForumButton();
    addon67_attachObserver();
    return res;
  };

  /* --- 5. เริ่มทำงานทันที --- */
  function addon67_bootstrap() {
    addon67_injectStyles();
    addon67_compactForumButton();
    addon67_attachObserver();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addon67_bootstrap);
  } else {
    addon67_bootstrap();
  }
})();
/* === 68. TRANSPARENT ICON-ONLY BOTTOM BAR BUTTONS (NO DARK PILL BACKGROUND) === */
(function initAddon68() {
  const ADDON68_STYLE_ID = 'addon68_transparent_bottom_btns_style';
  let addon68_guard = false;

  function addon68_injectStyles() {
    let style = document.getElementById(ADDON68_STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = ADDON68_STYLE_ID;
      document.head.appendChild(style);
    }
    style.textContent = `
      /* ลบพื้นหลังสีเข้มและขอบของทั้งปุ่มแชทและปุ่มกระทู้ในแถบด้านล่าง */
      html body #addon51IgBottomBar #addon51NavChatBtn,
      html body #addon51IgBottomBar #addon66NavForumBtn,
      #addon51NavChatBtn,
      #addon66NavForumBtn {
        position: relative !important;
        width: 56px !important;
        min-width: 56px !important;
        max-width: 56px !important;
        height: 44px !important;
        padding: 0 !important;
        margin: 0 !important;
        gap: 0 !important;
        background: transparent !important;
        background-color: transparent !important;
        border: none !important;
        box-shadow: none !important;
        border-radius: 12px !important;
        color: #F3F0E8 !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        font-size: 0 !important;
        line-height: 0 !important;
        overflow: visible !important;
        flex-shrink: 0 !important;
      }

      html body #addon51IgBottomBar #addon51NavChatBtn:active,
      html body #addon51IgBottomBar #addon66NavForumBtn:active {
        transform: scale(0.92) !important;
        background: transparent !important;
      }

      /* ซ่อนข้อความทั้งหมดในปุ่มกระทู้ ยกเว้นจุดแจ้งเตือนสีแดง */
      html body #addon51IgBottomBar #addon66NavForumBtn > span:not(#addon66ForumUnreadDot),
      #addon66NavForumBtn > span:not(#addon66ForumUnreadDot) {
        display: none !important;
        width: 0 !important;
        height: 0 !important;
        opacity: 0 !important;
        overflow: hidden !important;
        position: absolute !important;
        pointer-events: none !important;
      }

      /* ขนาดไอคอน SVG ทั้งสองปุ่มให้เท่ากันและอยู่กึ่งกลาง */
      html body #addon51IgBottomBar #addon51NavChatBtn > svg,
      html body #addon51IgBottomBar #addon66NavForumBtn > svg,
      #addon51NavChatBtn > svg,
      #addon66NavForumBtn > svg {
        width: 22px !important;
        height: 22px !important;
        display: block !important;
        margin: 0 !important;
        flex-shrink: 0 !important;
      }

      /* คงจุดแจ้งเตือนสีแดงไว้มุมขวาบนของไอคอนกระทู้ */
      html body #addon51IgBottomBar #addon66NavForumBtn > #addon66ForumUnreadDot,
      #addon66NavForumBtn > #addon66ForumUnreadDot {
        position: absolute !important;
        top: 8px !important;
        right: 12px !important;
        width: 9px !important;
        height: 9px !important;
        border-radius: 50% !important;
        background: #EF4444 !important;
        border: 1.5px solid #17233B !important;
        z-index: 3 !important;
        pointer-events: none !important;
      }
    `;
  }

  function addon68_cleanButtons() {
    if (addon68_guard) return;
    addon68_guard = true;
    try {
      const forumBtn = document.getElementById('addon66NavForumBtn');
      if (forumBtn) {
        forumBtn.setAttribute('aria-label', 'Public Q&A Forum');
        forumBtn.setAttribute('title', 'กระทู้ถาม-ตอบสาธารณะ');

        Array.from(forumBtn.childNodes).forEach((node) => {
          if (node.nodeType === Node.TEXT_NODE && node.textContent.trim() !== '') {
            node.textContent = '';
          }
        });

        forumBtn.querySelectorAll('span').forEach((sp) => {
          if (sp.id !== 'addon66ForumUnreadDot') {
            sp.style.setProperty('display', 'none', 'important');
          }
        });
      }
    } finally {
      addon68_guard = false;
    }
  }

  function addon68_run() {
    addon68_injectStyles();
    addon68_cleanButtons();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addon68_run);
  } else {
    addon68_run();
  }

  const addon68_obs = new MutationObserver(() => {
    if (addon68_guard) return;
    addon68_run();
  });

  if (document.body) {
    addon68_obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
})();
/* === 69. GENDER SELECTION AT REGISTRATION & NEW STUDENT SPRITES (APPEND-ONLY) === */
(function initAddon69() {
  const ADDON69_MALE_URL = 'https://i.ibb.co/LXJQcF1y/file-00000000aaec8211ae6d59fbafaaaba4.png';
  const ADDON69_FEMALE_URL = 'https://i.ibb.co/Z63jWtJy/1000012894.png';
  const ADDON69_LEGACY_DEFAULT_SUBSTR = '1000012736';
  const ADDON69_PENDING_GENDER_KEY = 'addon69_pending_reg_gender_v1';
  const ADDON69_STYLE_ID = 'addon69_gender_sprite_styles';

  let addon69_selectedRegGender = localStorage.getItem(ADDON69_PENDING_GENDER_KEY) || 'male';
  let addon69_processedCache = {}; // url -> dataUrl (cutout black bg)
  let addon69_observerGuard = false;

  /* --- 1. Helpers: ภาษา, ผู้ใช้ปัจจุบัน, URL ตัวละครตามเพศ --- */
  function addon69_isEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    try {
      if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
        return String(currentUser.settings.lang).toLowerCase() === 'en';
      }
    } catch (e) {}
    return false;
  }

  function addon69_getUser() {
    try {
      if (typeof currentUser !== 'undefined' && currentUser) return currentUser;
    } catch (e) {}
    return window.currentUser || null;
  }

  function addon69_normalizeGender(g) {
    return String(g || '').toLowerCase().trim() === 'female' ? 'female' : 'male';
  }

  function addon69_getRawSpriteUrl(gender) {
    return addon69_normalizeGender(gender) === 'female' ? ADDON69_FEMALE_URL : ADDON69_MALE_URL;
  }

  function addon69_isDefaultOrLegacySprite(spriteVal) {
    const s = String(spriteVal || '').trim();
    if (!s) return true;
    if (s.includes(ADDON69_LEGACY_DEFAULT_SUBSTR)) return true;
    if (s === ADDON69_MALE_URL || s === ADDON69_FEMALE_URL) return true;
    if (s === addon69_processedCache[ADDON69_MALE_URL] || s === addon69_processedCache[ADDON69_FEMALE_URL]) {
      return true;
    }
    return false;
  }

  /* --- 2. ฟังก์ชันตัดพื้นหลังสีดำขอบภาพอัตโนมัติ (Flood-Fill Edge Black Keying) --- */
  function addon69_cutoutBlackEdgeBg(imgUrl) {
    if (!imgUrl || addon69_processedCache[imgUrl]) {
      return Promise.resolve(addon69_processedCache[imgUrl] || imgUrl);
    }

    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        try {
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          if (!w || !h) {
            resolve(imgUrl);
            return;
          }

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, w, h);

          const imgData = ctx.getImageData(0, 0, w, h);
          const data = imgData.data;

          // ตรวจมุมภาพ 4 มุมว่าเป็นสีดำทึบหรือไม่ (R,G,B < 26 และ Alpha > 200)
          const isDarkPixel = (idx) =>
            data[idx + 3] > 200 && data[idx] < 28 && data[idx + 1] < 28 && data[idx + 2] < 28;

          const corners = [
            0,
            (w - 1) * 4,
            (h - 1) * w * 4,
            ((h - 1) * w + (w - 1)) * 4
          ];
          const hasDarkCorners = corners.some((idx) => isDarkPixel(idx));

          if (!hasDarkCorners) {
            addon69_processedCache[imgUrl] = imgUrl;
            resolve(imgUrl);
            return;
          }

          // Flood-fill จากขอบภาพทั้งหมดเพื่อตัดเฉพาะพื้นหลังสีดำด้านนอก (ไม่กระทบเส้นผม/รองเท้าสีเข้มด้านใน)
          const visited = new Uint8Array(w * h);
          const queue = new Int32Array(w * h);
          let head = 0;
          let tail = 0;

          const enqueueIfDark = (x, y) => {
            const p = y * w + x;
            if (visited[p]) return;
            const idx = p * 4;
            if (isDarkPixel(idx)) {
              visited[p] = 1;
              queue[tail++] = p;
            }
          };

          for (let x = 0; x < w; x++) {
            enqueueIfDark(x, 0);
            enqueueIfDark(x, h - 1);
          }
          for (let y = 0; y < h; y++) {
            enqueueIfDark(0, y);
            enqueueIfDark(w - 1, y);
          }

          while (head < tail) {
            const p = queue[head++];
            const idx = p * 4;
            data[idx + 3] = 0; // ทำให้โปร่งใส

            const x = p % w;
            const y = (p - x) / w;
            if (x > 0) enqueueIfDark(x - 1, y);
            if (x + 1 < w) enqueueIfDark(x + 1, y);
            if (y > 0) enqueueIfDark(x, y - 1);
            if (y + 1 < h) enqueueIfDark(x, y + 1);
          }

          // ลดขอบหยักสีดำ 1px รอบตัวละคร
          for (let y = 1; y < h - 1; y++) {
            for (let x = 1; x < w - 1; x++) {
              const p = y * w + x;
              if (visited[p]) continue;
              const idx = p * 4;
              if (data[idx + 3] > 0 && data[idx] < 42 && data[idx + 1] < 42 && data[idx + 2] < 42) {
                if (visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w]) {
                  data[idx + 3] = Math.round(data[idx + 3] * 0.25);
                }
              }
            }
          }

          ctx.putImageData(imgData, 0, 0);
          const cleanDataUrl = canvas.toDataURL('image/png');
          addon69_processedCache[imgUrl] = cleanDataUrl;
          resolve(cleanDataUrl);
        } catch (err) {
          // กรณีติด CORS fallback ไปใช้ URL ต้นฉบับพร้อม CSS blend/drop-shadow
          addon69_processedCache[imgUrl] = imgUrl;
          resolve(imgUrl);
        }
      };
      img.onerror = function () {
        resolve(imgUrl);
      };
      img.src = imgUrl;
    });
  }

  /* --- 3. ฉีด CSS สำหรับเวทีตัวละคร & ปุ่มเลือกเพศ (Inline SVG + 16px Mobile Safe) --- */
  function addon69_injectStyles() {
    if (document.getElementById(ADDON69_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = ADDON69_STYLE_ID;
    style.textContent = `
      /* เวทีตัวละครกลมกลืน ไม่เป็นกรอบสี่เหลี่ยมดำ */
      #addonRpgCompanionBox .rpg-sprite-stage,
      .rpg-sprite-stage {
        background: transparent !important;
        box-shadow: none !important;
      }
      #addonRpgCompanionBox .rpg-sprite-stage img,
      .rpg-sprite-stage img {
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        object-fit: contain !important;
        filter: drop-shadow(0 4px 8px rgba(23, 35, 59, 0.24));
      }

      /* กล่องเลือกเพศในหน้าสมัครสมาชิก */
      #addon69_reg_gender_wrap {
        margin: 10px 0 14px 0;
        padding: 12px;
        border-radius: 14px;
        border: 1px solid var(--border, #E8E3D9);
        background: var(--card-2, #FAF8F3);
      }
      .addon69_gender_grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
        margin-top: 8px;
      }
      .addon69_gender_card {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 10px 8px;
        border-radius: 12px;
        border: 2px solid var(--border, #E8E3D9);
        background: var(--card, #FFFFFF);
        color: var(--text, #26334A);
        cursor: pointer;
        transition: transform 0.14s ease, border-color 0.18s ease, background-color 0.18s ease;
      }
      .addon69_gender_card:active {
        transform: scale(0.97);
      }
      .addon69_gender_card.active {
        border-color: #65BFA5;
        background: rgba(101, 191, 165, 0.14);
        box-shadow: 0 3px 10px rgba(101, 191, 165, 0.18);
      }
      .addon69_gender_thumb {
        width: 56px;
        height: 56px;
        object-fit: contain;
        border-radius: 10px;
        background: transparent;
      }
      .addon69_gender_label {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 13px;
        font-weight: 700;
      }
    `;
    document.head.appendChild(style);
  }

  /* --- 4. อัปเดตตัวละครให้ตรงกับเพศของ currentUser (ลบล้าง URL เก่า 1000012736.png) --- */
  function addon69_syncUserSpriteWithGender(forceReset = false) {
    const u = addon69_getUser();
    if (!u) return false;

    const gender = addon69_normalizeGender(u.gender || addon69_selectedRegGender);
    u.gender = gender;

    const targetRawUrl = addon69_getRawSpriteUrl(gender);
    const currentSprite = String(u.rpgSprite || '').trim();

    if (forceReset || addon69_isDefaultOrLegacySprite(currentSprite)) {
      const resolvedSrc = addon69_processedCache[targetRawUrl] || targetRawUrl;
      if (u.rpgSprite !== resolvedSrc) {
        u.rpgSprite = resolvedSrc;
      }
      return true;
    }
    return false;
  }

  /* --- 5. อัปเดต <img> บนเวทีตัวละครทันทีหลังตัดพื้นหลังสีดำเสร็จ --- */
  function addon69_refreshStageImages() {
    const u = addon69_getUser();
    if (!u) return;
    const gender = addon69_normalizeGender(u.gender);
    const rawUrl = addon69_getRawSpriteUrl(gender);

    addon69_cutoutBlackEdgeBg(rawUrl).then((cleanUrl) => {
      if (addon69_isDefaultOrLegacySprite(u.rpgSprite)) {
        u.rpgSprite = cleanUrl;
      }
      document
        .querySelectorAll('#addonRpgCompanionBox .rpg-sprite-stage img, .rpg-sprite-stage img')
        .forEach((img) => {
          const src = img.getAttribute('src') || '';
          if (
            src.includes(ADDON69_LEGACY_DEFAULT_SUBSTR) ||
            src === ADDON69_MALE_URL ||
            src === ADDON69_FEMALE_URL
          ) {
            img.src = cleanUrl;
          }
        });
    });
  }

  /* --- 6. แสดง/ซ่อนช่องเลือกเพศในหน้าสมัครสมาชิก (#authView) --- */
  function addon69_renderAuthGenderPicker() {
    const authView = document.getElementById('authView');
    const displayNameInput = document.getElementById('authDisplayName');
    if (!authView || !displayNameInput) return;

    const isRegisterMode =
      displayNameInput.offsetParent !== null &&
      window.getComputedStyle(displayNameInput).display !== 'none';

    let wrap = document.getElementById('addon69_reg_gender_wrap');

    if (!isRegisterMode) {
      if (wrap) wrap.style.display = 'none';
      return;
    }

    const en = addon69_isEn();
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'addon69_reg_gender_wrap';
      displayNameInput.insertAdjacentElement('afterend', wrap);
    }

    wrap.style.display = 'block';
    const maleSrc = addon69_processedCache[ADDON69_MALE_URL] || ADDON69_MALE_URL;
    const femaleSrc = addon69_processedCache[ADDON69_FEMALE_URL] || ADDON69_FEMALE_URL;

    wrap.innerHTML = `
      <div style="font-size:13px;font-weight:700;color:var(--text,#26334A);">
        ${en ? 'Select Main Character Gender' : 'เลือกเพศตัวละครหลักของคุณ'}
      </div>
      <div class="addon69_gender_grid">
        <button type="button" class="addon69_gender_card ${
          addon69_selectedRegGender === 'male' ? 'active' : ''
        }" data-addon69-gender="male">
          <img class="addon69_gender_thumb" src="${maleSrc}" alt="Male Student Sprite" />
          <span class="addon69_gender_label">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#3B82F6" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10" cy="14" r="5"></circle>
              <line x1="19" y1="5" x2="13.6" y2="10.4"></line>
              <line x1="14" y1="5" x2="19" y2="5"></line>
              <line x1="19" y1="5" x2="19" y2="10"></line>
            </svg>
            <span>${en ? 'Male' : 'ชาย (Male)'}</span>
          </span>
        </button>

        <button type="button" class="addon69_gender_card ${
          addon69_selectedRegGender === 'female' ? 'active' : ''
        }" data-addon69-gender="female">
          <img class="addon69_gender_thumb" src="${femaleSrc}" alt="Female Student Sprite" />
          <span class="addon69_gender_label">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#EC4899" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="9" r="5"></circle>
              <line x1="12" y1="14" x2="12" y2="21"></line>
              <line x1="9" y1="18" x2="15" y2="18"></line>
            </svg>
            <span>${en ? 'Female' : 'หญิง (Female)'}</span>
          </span>
        </button>
      </div>
    `;

    wrap.querySelectorAll('[data-addon69-gender]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = addon69_normalizeGender(btn.getAttribute('data-addon69-gender'));
        addon69_selectedRegGender = chosen;
        localStorage.setItem(ADDON69_PENDING_GENDER_KEY, chosen);
        addon69_renderAuthGenderPicker();
      });
    });

    // ประมวลผลตัดพื้นหลังสีดำให้ภาพตัวอย่างในหน้าสมัครสมาชิกด้วย
    Promise.all([
      addon69_cutoutBlackEdgeBg(ADDON69_MALE_URL),
      addon69_cutoutBlackEdgeBg(ADDON69_FEMALE_URL)
    ]).then(([cleanM, cleanF]) => {
      const thumbs = wrap.querySelectorAll('.addon69_gender_thumb');
      if (thumbs[0] && thumbs[0].src !== cleanM) thumbs[0].src = cleanM;
      if (thumbs[1] && thumbs[1].src !== cleanF) thumbs[1].src = cleanF;
    });
  }

  /* --- 7. เพิ่มตัวเลือกเปลี่ยนเพศในหน้าตั้งค่าระบบ (#sec-settings) --- */
  function addon69_injectSettingsGenderControl() {
    const settingsCard = document.querySelector('#sec-settings .card');
    if (!settingsCard || document.getElementById('addon69_settings_gender_box')) return;

    const u = addon69_getUser();
    const curGender = addon69_normalizeGender(u?.gender || 'male');
    const en = addon69_isEn();

    const box = document.createElement('div');
    box.id = 'addon69_settings_gender_box';
    box.style.cssText =
      'margin-bottom:14px;padding:12px 14px;border-radius:14px;border:1px solid var(--border,#E8E3D9);background:var(--card-2,#FAF8F3);';

    box.innerHTML = `
      <label for="addon69_settings_gender_select" style="font-size:13px;font-weight:700;color:var(--text,#26334A);margin-bottom:6px;display:block;">
        ${en ? 'Character Gender (Main Student Sprite)' : 'เพศตัวละครหลัก (Character Gender)'}
      </label>
      <select id="addon69_settings_gender_select" style="width:100%;font-size:16px !important;min-height:44px;border-radius:12px;padding:10px 12px;border:1px solid var(--border,#E8E3D9);background:var(--card,#FFFFFF);color:var(--text,#26334A);">
        <option value="male" ${curGender === 'male' ? 'selected' : ''}>
          ${en ? 'Male (Student Outfit)' : 'ชาย (Male — ชุดนักศึกษาชาย)'}
        </option>
        <option value="female" ${curGender === 'female' ? 'selected' : ''}>
          ${en ? 'Female (Student Outfit)' : 'หญิง (Female — ชุดนักศึกษาหญิง)'}
        </option>
      </select>
    `;

    const grid = settingsCard.querySelector('.grid-2');
    if (grid) {
      settingsCard.insertBefore(box, grid);
    } else {
      settingsCard.appendChild(box);
    }

    document.getElementById('addon69_settings_gender_select')?.addEventListener('change', (e) => {
      const newGender = addon69_normalizeGender(e.target.value);
      const userObj = addon69_getUser();
      if (!userObj) return;

      userObj.gender = newGender;
      addon69_syncUserSpriteWithGender(true);

      if (typeof window.saveCurrentUser === 'function') {
        window.saveCurrentUser();
      }
      if (typeof window.renderRpgCompanionBox === 'function') {
        window.renderRpgCompanionBox();
      }
      addon69_refreshStageImages();
    });
  }

  /* --- 8. Non-Destructive Function Wrapping --- */
  // 8.1 ห่อหุ้ม window.handleAuth (บันทึกเพศตอนสมัครสมาชิก)
  const addon69_prevHandleAuth = window.handleAuth;
  window.handleAuth = async function () {
    const displayNameInput = document.getElementById('authDisplayName');
    const isReg =
      displayNameInput &&
      displayNameInput.offsetParent !== null &&
      window.getComputedStyle(displayNameInput).display !== 'none';

    const chosenGender = addon69_normalizeGender(addon69_selectedRegGender);
    const res =
      typeof addon69_prevHandleAuth === 'function'
        ? await addon69_prevHandleAuth.apply(this, arguments)
        : undefined;

    const u = addon69_getUser();
    if (u && isReg) {
      u.gender = chosenGender;
      addon69_syncUserSpriteWithGender(true);
      if (typeof window.saveCurrentUser === 'function') {
        window.saveCurrentUser();
      }
      if (typeof window.renderRpgCompanionBox === 'function') {
        window.renderRpgCompanionBox();
      }
      addon69_refreshStageImages();
    }
    return res;
  };

  // 8.2 ห่อหุ้ม window.bootApp
  const addon69_prevBootApp = window.bootApp;
  window.bootApp = function () {
    const res = typeof addon69_prevBootApp === 'function' ? addon69_prevBootApp.apply(this, arguments) : undefined;
    addon69_syncUserSpriteWithGender(false);
    addon69_injectSettingsGenderControl();
    addon69_refreshStageImages();
    return res;
  };

  // 8.3 ห่อหุ้ม window.renderRpgCompanionBox (แทนที่ 1000012736.png ด้วยตัวละครชาย/หญิงชุดใหม่)
  const addon69_prevRenderRpg = window.renderRpgCompanionBox;
  window.renderRpgCompanionBox = function () {
    addon69_syncUserSpriteWithGender(false);
    const res =
      typeof addon69_prevRenderRpg === 'function' ? addon69_prevRenderRpg.apply(this, arguments) : undefined;
    addon69_refreshStageImages();
    return res;
  };

  // 8.4 ห่อหุ้ม window.resetRpgCompanionSprite (รีเซ็ตกลับเป็นชุดนักศึกษาตรงตามเพศของบัญชี)
  const addon69_prevResetRpg = window.resetRpgCompanionSprite;
  window.resetRpgCompanionSprite = function () {
    const res =
      typeof addon69_prevResetRpg === 'function' ? addon69_prevResetRpg.apply(this, arguments) : undefined;
    const u = addon69_getUser();
    if (u) {
      addon69_syncUserSpriteWithGender(true);
      if (typeof window.saveCurrentUser === 'function') {
        window.saveCurrentUser();
      }
      if (typeof addon69_prevRenderRpg === 'function') {
        addon69_prevRenderRpg.apply(this, arguments);
      }
      addon69_refreshStageImages();
    }
    return res;
  };

  // 8.5 ห่อหุ้ม window.saveCurrentUser (ป้องกันการเขียนทับกลับเป็น 1000012736.png)
  const addon69_prevSaveCurrentUser = window.saveCurrentUser;
  window.saveCurrentUser = function () {
    const u = addon69_getUser();
    if (u) {
      if (!u.gender) u.gender = addon69_normalizeGender(addon69_selectedRegGender);
      if (addon69_isDefaultOrLegacySprite(u.rpgSprite)) {
        u.rpgSprite = addon69_getRawSpriteUrl(u.gender);
      }
    }
    return typeof addon69_prevSaveCurrentUser === 'function'
      ? addon69_prevSaveCurrentUser.apply(this, arguments)
      : undefined;
  };

  /* --- 9. Bootstrap & Safe Observer --- */
  function addon69_bootstrap() {
    addon69_injectStyles();
    addon69_renderAuthGenderPicker();
    addon69_syncUserSpriteWithGender(false);
    addon69_injectSettingsGenderControl();
    addon69_refreshStageImages();

    if (document.body) {
      const obs = new MutationObserver(() => {
        if (addon69_observerGuard) return;
        addon69_observerGuard = true;
        try {
          addon69_renderAuthGenderPicker();
          if (!document.getElementById('addon69_settings_gender_box') && document.querySelector('#sec-settings .card')) {
            addon69_injectSettingsGenderControl();
          }
        } finally {
          addon69_observerGuard = false;
        }
      });
      obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addon69_bootstrap);
  } else {
    addon69_bootstrap();
  }
})();
/* === 70. HOTFIX: CRISP PIXEL SPRITE RENDERING, AUTO-CROP & GENDER SYNC (REPLACEMENT) === */
(function initAddon70() {
  const ADDON70_MALE_URL = 'https://i.ibb.co/LXJQcF1y/file-00000000aaec8211ae6d59fbafaaaba4.png';
  const ADDON70_FEMALE_URL = 'https://i.ibb.co/Z63jWtJy/1000012894.png';
  const ADDON70_STYLE_ID = 'addon70_crisp_sprite_hotfix_style';

  let addon70_cleanCache = {}; // 'male' | 'female' -> clean cropped transparent PNG dataURL
  let addon70_building = {};
  let addon70_obsGuard = false;

  function addon70_getUser() {
    try {
      if (typeof currentUser !== 'undefined' && currentUser) return currentUser;
    } catch (e) {}
    return window.currentUser || null;
  }

  function addon70_getGender() {
    const u = addon70_getUser();
    const sel = document.getElementById('addon69_settings_gender_select');
    const raw = (sel && sel.value) || (u && u.gender) || 'male';
    return String(raw).toLowerCase().trim() === 'female' ? 'female' : 'male';
  }

  /* --- 1. ตัดพื้นหลังสีดำเฉพาะนอกเส้นขอบขาว + Auto-Crop ขอบว่าง + เร่งความคมชัดสี --- */
  function addon70_buildCrispSprite(gender) {
    const g = gender === 'female' ? 'female' : 'male';
    if (addon70_cleanCache[g]) return Promise.resolve(addon70_cleanCache[g]);
    if (addon70_building[g]) return addon70_building[g];

    const srcUrl = g === 'female' ? ADDON70_FEMALE_URL : ADDON70_MALE_URL;

    addon70_building[g] = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        try {
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, 0, 0, w, h);

          const imgData = ctx.getImageData(0, 0, w, h);
          const data = imgData.data;

          // 1) Flood-fill ลบเฉพาะพื้นหลังสีดำสนิทจากขอบภาพ (หยุดทันทีเมื่อชนเส้นขอบขาว/ตัวละคร)
          const visited = new Uint8Array(w * h);
          const queue = new Int32Array(w * h);
          let head = 0;
          let tail = 0;

          const isPureBgBlack = (p) => {
            const i = p * 4;
            return data[i] <= 18 && data[i + 1] <= 18 && data[i + 2] <= 18;
          };

          const pushIfBg = (x, y) => {
            const p = y * w + x;
            if (!visited[p] && isPureBgBlack(p)) {
              visited[p] = 1;
              queue[tail++] = p;
            }
          };

          for (let x = 0; x < w; x++) {
            pushIfBg(x, 0);
            pushIfBg(x, h - 1);
          }
          for (let y = 0; y < h; y++) {
            pushIfBg(0, y);
            pushIfBg(w - 1, y);
          }

          while (head < tail) {
            const p = queue[head++];
            data[p * 4 + 3] = 0;
            const x = p % w;
            const y = (p - x) / w;
            if (x > 0) pushIfBg(x - 1, y);
            if (x + 1 < w) pushIfBg(x + 1, y);
            if (y > 0) pushIfBg(x, y - 1);
            if (y + 1 < h) pushIfBg(x, y + 1);
          }

          // 2) หา Bounding Box ของตัวละครเพื่อ Crop ขอบโปร่งใสส่วนเกินออก (ตัวละครจะใหญ่เต็มกรอบทันที)
          let minX = w, minY = h, maxX = 0, maxY = 0;
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const p = y * w + x;
              if (data[p * 4 + 3] > 20) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }

          ctx.putImageData(imgData, 0, 0);

          if (maxX > minX && maxY > minY) {
            const pad = 2;
            const sx = Math.max(0, minX - pad);
            const sy = Math.max(0, minY - pad);
            const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
            const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2);

            const cropCanvas = document.createElement('canvas');
            cropCanvas.width = sw;
            cropCanvas.height = sh;
            const cropCtx = cropCanvas.getContext('2d');
            cropCtx.imageSmoothingEnabled = false;
            cropCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);

            const finalUrl = cropCanvas.toDataURL('image/png');
            addon70_cleanCache[g] = finalUrl;
            resolve(finalUrl);
          } else {
            const fallbackUrl = canvas.toDataURL('image/png');
            addon70_cleanCache[g] = fallbackUrl;
            resolve(fallbackUrl);
          }
        } catch (err) {
          addon70_cleanCache[g] = srcUrl;
          resolve(srcUrl);
        }
      };
      img.onerror = function () {
        resolve(srcUrl);
      };
      img.src = srcUrl;
    });

    return addon70_building[g];
  }

  /* --- 2. ซ่อนแถบหมวก/เงาบั๊กด้านบนหัว และบังคับสีสดคมชัดระดับ Pixel Art --- */
  function addon70_injectStyles() {
    let style = document.getElementById(ADDON70_STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = ADDON70_STYLE_ID;
      document.head.appendChild(style);
    }
    style.textContent = `
      /* ลบแถบสีดำ/เงาที่พาดทับหน้าผากตัวละครในเวที RPG */
      #addonRpgCompanionBox .rpg-sprite-stage::before,
      #addonRpgCompanionBox .rpg-sprite-stage::after,
      .rpg-sprite-stage::before,
      .rpg-sprite-stage::after,
      #addonRpgCompanionBox [class*="hat"],
      #addonRpgCompanionBox [class*="visor"],
      #addonRpgCompanionBox [class*="headgear"],
      #addonRpgCompanionBox [class*="shadow"] {
        display: none !important;
        opacity: 0 !important;
        background: transparent !important;
      }

      /* จัดเวทีตัวละครให้สว่างนุ่มนวล เพื่อให้เส้นขอบและสีเสื้อ/ผมเด่นชัด */
      #addonRpgCompanionBox .rpg-sprite-stage,
      .rpg-sprite-stage {
        position: relative !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        background: radial-gradient(circle at 50% 55%, rgba(255, 255, 255, 0.14) 0%, rgba(23, 35, 59, 0.25) 100%) !important;
        border-radius: 16px !important;
        padding: 4px !important;
        overflow: hidden !important;
      }

      /* ขยายตัวละครเต็มพื้นที่และเร่งความคมชัดของสี */
      #addonRpgCompanionBox .rpg-sprite-stage img,
      .rpg-sprite-stage img {
        width: 94% !important;
        height: 94% !important;
        max-width: 118px !important;
        max-height: 118px !important;
        object-fit: contain !important;
        object-position: center center !important;
        image-rendering: -moz-crisp-edges !important;
        image-rendering: pixelated !important;
        opacity: 1 !important;
        mix-blend-mode: normal !important;
        filter: contrast(1.06) saturate(1.14) brightness(1.04) !important;
      }
    `;
  }

  /* --- 3. บังคับอัปเดตตัวละครให้ตรงเพศปัจจุบันทันที --- */
  async function addon70_applyCorrectSprite(forceUpdate = false) {
    addon70_injectStyles();
    const u = addon70_getUser();
    const gender = addon70_getGender();
    const cleanDataUrl = await addon70_buildCrispSprite(gender);

    if (u) {
      u.gender = gender;
      const cur = String(u.rpgSprite || '');
      const isBuiltIn =
        !cur ||
        cur.includes('1000012736') ||
        cur.includes('LXJQcF1y') ||
        cur.includes('Z63jWtJy') ||
        cur.startsWith('data:image/png');

      if (forceUpdate || isBuiltIn) {
        u.rpgSprite = cleanDataUrl;
      }
    }

    document
      .querySelectorAll('#addonRpgCompanionBox .rpg-sprite-stage img, .rpg-sprite-stage img')
      .forEach((img) => {
        if (img.src !== cleanDataUrl) {
          img.src = cleanDataUrl;
        }
      });
  }

  /* --- 4. เชื่อมต่อ Select เปลี่ยนเพศในหน้าตั้งค่า & ปุ่มรีเซ็ตให้ทำงานทันที --- */
  function addon70_bindControls() {
    const genderSelect = document.getElementById('addon69_settings_gender_select');
    if (genderSelect && !genderSelect.dataset.addon70Bound) {
      genderSelect.dataset.addon70Bound = '1';
      const u = addon70_getUser();
      if (u && u.gender) {
        genderSelect.value = addon70_getGender();
      }
      genderSelect.addEventListener('change', async () => {
        const chosen = addon70_getGender();
        const userObj = addon70_getUser();
        if (userObj) {
          userObj.gender = chosen;
          userObj.rpgSprite = await addon70_buildCrispSprite(chosen);
          if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
        }
        await addon70_applyCorrectSprite(true);
      });
    }
  }

  /* --- 5. ห่อหุ้ม renderRpgCompanionBox & resetRpgCompanionSprite --- */
  const addon70_prevRenderRpg = window.renderRpgCompanionBox;
  window.renderRpgCompanionBox = function () {
    const res =
      typeof addon70_prevRenderRpg === 'function' ? addon70_prevRenderRpg.apply(this, arguments) : undefined;
    addon70_applyCorrectSprite(false);
    return res;
  };

  const addon70_prevResetRpg = window.resetRpgCompanionSprite;
  window.resetRpgCompanionSprite = function () {
    const res =
      typeof addon70_prevResetRpg === 'function' ? addon70_prevResetRpg.apply(this, arguments) : undefined;
    addon70_applyCorrectSprite(true).then(() => {
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
    });
    return res;
  };

  /* --- 6. Bootstrap & Safe Observer --- */
  function addon70_bootstrap() {
    addon70_injectStyles();
    addon70_bindControls();
    addon70_applyCorrectSprite(false);

    if (document.body) {
      const obs = new MutationObserver(() => {
        if (addon70_obsGuard) return;
        addon70_obsGuard = true;
        try {
          addon70_bindControls();
          const stageImg = document.querySelector('#addonRpgCompanionBox .rpg-sprite-stage img');
          if (stageImg) {
            const g = addon70_getGender();
            const cached = addon70_cleanCache[g];
            if (cached && stageImg.src !== cached) {
              stageImg.src = cached;
            }
          }
        } finally {
          addon70_obsGuard = false;
        }
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addon70_bootstrap);
  } else {
    addon70_bootstrap();
  }
})();
/* === 71. HOTFIX: RESTORE REGISTER TAB SWITCH & REGISTRATION SUBMIT (APPEND-ONLY) === */
(function initAddon71() {
  const ADDON71_MALE_URL = 'https://i.ibb.co/LXJQcF1y/file-00000000aaec8211ae6d59fbafaaaba4.png';
  const ADDON71_FEMALE_URL = 'https://i.ibb.co/Z63jWtJy/1000012894.png';
  const ADDON71_PENDING_GENDER_KEY = 'addon69_pending_reg_gender_v1';

  let addon71_mode = 'login'; // 'login' | 'register'
  let addon71_gender = localStorage.getItem(ADDON71_PENDING_GENDER_KEY) || 'male';
  let addon71_guard = false;

  function addon71_isEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    return false;
  }

  /* --- 1. บังคับสลับโหมด เข้าสู่ระบบ <-> สมัครสมาชิก ให้ทำงานแน่นอน --- */
  function addon71_setAuthMode(mode) {
    addon71_guard = true;
    try {
      addon71_mode = mode === 'register' ? 'register' : 'login';
      const isReg = addon71_mode === 'register';
      const en = addon71_isEn();

      // เรียกฟังก์ชันสลับแท็บเดิมของระบบหากมี
      if (typeof window.switchAuthTab === 'function') {
        try {
          window.switchAuthTab(addon71_mode);
        } catch (e) {}
      }

      // อัปเดตสไตล์ปุ่มแท็บด้านบนทั้ง 2 ปุ่ม
      const authView = document.getElementById('authView');
      if (authView) {
        const btns = Array.from(authView.querySelectorAll('button'));
        btns.forEach((b) => {
          const txt = (b.textContent || '').trim();
          if (txt.includes('เข้าสู่ระบบ') || txt.toLowerCase() === 'login') {
            if (b.id !== 'authSubmitBtn' && b.type !== 'submit') {
              b.style.background = !isReg ? '#65BFA5' : 'rgba(255,255,255,0.06)';
              b.style.color = !isReg ? '#17233B' : '#F3F0E8';
            }
          }
          if (txt.includes('สมัครสมาชิก') || txt.toLowerCase() === 'register') {
            if (b.id !== 'authSubmitBtn' && b.type !== 'submit') {
              b.style.background = isReg ? '#65BFA5' : 'rgba(255,255,255,0.06)';
              b.style.color = isReg ? '#17233B' : '#F3F0E8';
            }
          }
        });
      }

      // แสดง/ซ่อนช่องกรอกชื่อผู้ใช้งาน (Display Name)
      const displayInput = document.getElementById('authDisplayName');
      if (displayInput) {
        displayInput.style.setProperty('display', isReg ? 'block' : 'none', 'important');
        if (displayInput.parentElement && displayInput.parentElement.id !== 'authView') {
          const pTag = displayInput.previousElementSibling;
          if (pTag && pTag.tagName === 'LABEL') {
            pTag.style.setProperty('display', isReg ? 'block' : 'none', 'important');
          }
        }
      }

      // แสดง/ซ่อนกล่องเลือกเพศ (จากส่วนที่ 69 หรือสร้างใหม่หากไม่มี)
      addon71_renderGenderBox(isReg);

      // อัปเดตข้อความปุ่ม Submit ด้านล่าง
      const submitBtn =
        document.getElementById('authSubmitBtn') ||
        (authView && authView.querySelector('button[type="submit"], button:last-of-type'));
      if (submitBtn) {
        submitBtn.textContent = isReg
          ? en
            ? 'Create Account'
            : 'สมัครสมาชิก'
          : en
          ? 'Login'
          : 'เข้าสู่ระบบ';
      }
    } finally {
      addon71_guard = false;
    }
  }

  /* --- 2. กล่องเลือกเพศตอนสมัครสมาชิก --- */
  function addon71_renderGenderBox(show) {
    const displayInput = document.getElementById('authDisplayName');
    if (!displayInput) return;

    let wrap = document.getElementById('addon69_reg_gender_wrap');
    if (!show) {
      if (wrap) wrap.style.setProperty('display', 'none', 'important');
      return;
    }

    const en = addon71_isEn();
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'addon69_reg_gender_wrap';
      displayInput.insertAdjacentElement('afterend', wrap);
    }

    wrap.style.setProperty('display', 'block', 'important');
    wrap.style.margin = '10px 0 14px 0';
    wrap.style.padding = '12px';
    wrap.style.borderRadius = '14px';
    wrap.style.border = '1px solid rgba(255,255,255,0.12)';
    wrap.style.background = 'rgba(255,255,255,0.04)';

    wrap.innerHTML = `
      <div style="font-size:13px;font-weight:700;margin-bottom:8px;color:#F3F0E8;">
        ${en ? 'Select Main Character Gender' : 'เลือกเพศตัวละครหลักของคุณ'}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <button type="button" data-a71-g="male" style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 8px;border-radius:12px;border:2px solid ${
          addon71_gender === 'male' ? '#65BFA5' : 'rgba(255,255,255,0.14)'
        };background:${
      addon71_gender === 'male' ? 'rgba(101,191,165,0.18)' : 'rgba(23,35,59,0.7)'
    };color:#F3F0E8;cursor:pointer;">
          <img src="${ADDON71_MALE_URL}" alt="Male" style="width:52px;height:52px;object-fit:contain;" />
          <span style="font-size:13px;font-weight:700;">${en ? 'Male' : 'ชาย (Male)'}</span>
        </button>
        <button type="button" data-a71-g="female" style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 8px;border-radius:12px;border:2px solid ${
          addon71_gender === 'female' ? '#65BFA5' : 'rgba(255,255,255,0.14)'
        };background:${
      addon71_gender === 'female' ? 'rgba(101,191,165,0.18)' : 'rgba(23,35,59,0.7)'
    };color:#F3F0E8;cursor:pointer;">
          <img src="${ADDON71_FEMALE_URL}" alt="Female" style="width:52px;height:52px;object-fit:contain;" />
          <span style="font-size:13px;font-weight:700;">${en ? 'Female' : 'หญิง (Female)'}</span>
        </button>
      </div>
    `;

    wrap.querySelectorAll('[data-a71-g]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        addon71_gender = btn.getAttribute('data-a71-g') === 'female' ? 'female' : 'male';
        localStorage.setItem(ADDON71_PENDING_GENDER_KEY, addon71_gender);
        addon71_renderGenderBox(true);
      });
    });
  }

  /* --- 3. ผูก Event Click ให้ปุ่มแท็บ "เข้าสู่ระบบ" และ "สมัครสมาชิก" โดยตรง --- */
  function addon71_bindAuthTabs() {
    const authView = document.getElementById('authView');
    if (!authView) return;

    const buttons = Array.from(authView.querySelectorAll('button'));
    buttons.forEach((btn) => {
      if (btn.dataset.addon71Bound === '1') return;
      const txt = (btn.textContent || '').trim();
      const isSubmit =
        btn.id === 'authSubmitBtn' ||
        btn.type === 'submit' ||
        btn === buttons[buttons.length - 1];

      if (!isSubmit && (txt.includes('สมัครสมาชิก') || txt.toLowerCase() === 'register')) {
        btn.dataset.addon71Bound = '1';
        btn.style.pointerEvents = 'auto';
        btn.style.cursor = 'pointer';
        btn.addEventListener(
          'click',
          (e) => {
            e.preventDefault();
            e.stopPropagation();
            addon71_setAuthMode('register');
          },
          true
        );
      } else if (!isSubmit && (txt.includes('เข้าสู่ระบบ') || txt.toLowerCase() === 'login')) {
        btn.dataset.addon71Bound = '1';
        btn.style.pointerEvents = 'auto';
        btn.style.cursor = 'pointer';
        btn.addEventListener(
          'click',
          (e) => {
            e.preventDefault();
            e.stopPropagation();
            addon71_setAuthMode('login');
          },
          true
        );
      }
    });
  }

  /* --- 4. ห่อหุ้ม handleAuth ให้รองรับการสมัครสมาชิกเมื่ออยู่ในโหมด register --- */
  const addon71_prevHandleAuth = window.handleAuth;
  window.handleAuth = async function () {
    // ตรวจสอบว่าผู้ใช้กรอก Display Name หรืออยู่ในโหมดสมัครสมาชิก
    const displayInput = document.getElementById('authDisplayName');
    if (addon71_mode === 'register' && displayInput) {
      displayInput.style.display = 'block';
    }
    const res =
      typeof addon71_prevHandleAuth === 'function'
        ? await addon71_prevHandleAuth.apply(this, arguments)
        : undefined;

    try {
      const u = typeof currentUser !== 'undefined' ? currentUser : window.currentUser;
      if (u && addon71_mode === 'register') {
        u.gender = addon71_gender;
        u.rpgSprite = addon71_gender === 'female' ? ADDON71_FEMALE_URL : ADDON71_MALE_URL;
        if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      }
    } catch (e) {}
    return res;
  };

  function addon71_init() {
    addon71_bindAuthTabs();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addon71_init);
  } else {
    addon71_init();
  }

  // เฝ้าดูเฉพาะตอน DOM ของ #authView เปลี่ยนแปลง
  const authEl = document.getElementById('authView') || document.body;
  if (authEl) {
    const obs = new MutationObserver(() => {
      if (addon71_guard) return;
      addon71_bindAuthTabs();
    });
    obs.observe(authEl, { childList: true, subtree: true });
  }
})();
/* === 72. APPEND-ONLY ZERO-LOOP REGISTER TAB & OBSERVER SHIELD === */
(function initAddon72() {
  const ADDON72_MALE_URL = 'https://i.ibb.co/LXJQcF1y/file-00000000aaec8211ae6d59fbafaaaba4.png';
  const ADDON72_FEMALE_URL = 'https://i.ibb.co/Z63jWtJy/1000012894.png';
  const ADDON72_GENDER_KEY = 'addon69_pending_reg_gender_v1';

  /* 1. ดักบล็อก MutationObserver ที่เฝ้าดู attributeFilter: ['style', 'class'] บน document.body (ต้นเหตุที่ทำให้ค้าง) */
  if (!window.__addon72_obsPatched && typeof MutationObserver !== 'undefined') {
    window.__addon72_obsPatched = true;
    const origObserve = MutationObserver.prototype.observe;
    MutationObserver.prototype.observe = function (target, options) {
      if (
        target === document.body &&
        options &&
        options.attributes === true &&
        Array.isArray(options.attributeFilter) &&
        options.attributeFilter.includes('style') &&
        options.attributeFilter.includes('class')
      ) {
        return; // บล็อกตัวที่วนลูปค้างจากด้านล่างสุดทันที
      }
      return origObserve.apply(this, arguments);
    };
  }

  let addon72_isRegister = false;
  let addon72_gender = localStorage.getItem(ADDON72_GENDER_KEY) || 'male';

  function addon72_isEn() {
    return typeof window._forceAddonLang === 'string' && window._forceAddonLang.toLowerCase() === 'en';
  }

  function addon72_switchMode(toRegister) {
    addon72_isRegister = !!toRegister;
    const en = addon72_isEn();
    const authView = document.getElementById('authView');
    if (!authView) return;

    if (typeof window.switchAuthTab === 'function') {
      try {
        window.switchAuthTab(addon72_isRegister ? 'register' : 'login');
      } catch (e) {}
    }

    const allBtns = Array.from(authView.querySelectorAll('button'));
    const submitBtn =
      document.getElementById('authSubmitBtn') ||
      authView.querySelector('button[type="submit"]') ||
      allBtns[allBtns.length - 1];

    allBtns.forEach((b) => {
      if (b === submitBtn || b.hasAttribute('data-addon72-gender')) return;
      const t = (b.textContent || '').trim();
      if (t.includes('เข้าสู่ระบบ') || t.toLowerCase().includes('login')) {
        b.style.background = !addon72_isRegister ? '#65BFA5' : 'rgba(255,255,255,0.08)';
        b.style.color = !addon72_isRegister ? '#17233B' : '#F3F0E8';
      } else if (t.includes('สมัครสมาชิก') || t.toLowerCase().includes('register')) {
        b.style.background = addon72_isRegister ? '#65BFA5' : 'rgba(255,255,255,0.08)';
        b.style.color = addon72_isRegister ? '#17233B' : '#F3F0E8';
      }
    });

    const nameInput = document.getElementById('authDisplayName');
    if (nameInput) {
      nameInput.style.setProperty('display', addon72_isRegister ? 'block' : 'none', 'important');
      const prev = nameInput.previousElementSibling;
      if (prev && prev.tagName === 'LABEL') {
        prev.style.setProperty('display', addon72_isRegister ? 'block' : 'none', 'important');
      }
    }

    addon72_renderGenderPicker(addon72_isRegister);

    if (submitBtn) {
      submitBtn.textContent = addon72_isRegister
        ? en
          ? 'Create Account'
          : 'สมัครสมาชิก'
        : en
        ? 'Login'
        : 'เข้าสู่ระบบ';
    }
  }

  function addon72_renderGenderPicker(visible) {
    const nameInput = document.getElementById('authDisplayName');
    if (!nameInput) return;

    let box = document.getElementById('addon69_reg_gender_wrap');
    if (!visible) {
      if (box) box.style.setProperty('display', 'none', 'important');
      return;
    }

    if (!box) {
      box = document.createElement('div');
      box.id = 'addon69_reg_gender_wrap';
      nameInput.insertAdjacentElement('afterend', box);
    }

    const en = addon72_isEn();
    box.style.cssText =
      'display:block !important;margin:10px 0 14px 0;padding:12px;border-radius:14px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.05);';

    box.innerHTML = `
      <div style="font-size:13px;font-weight:700;margin-bottom:8px;color:#F3F0E8;">
        ${en ? 'Select Main Character Gender' : 'เลือกเพศตัวละครหลักของคุณ'}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <button type="button" data-addon72-gender="male" style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 8px;border-radius:12px;border:2px solid ${
          addon72_gender === 'male' ? '#65BFA5' : 'rgba(255,255,255,0.15)'
        };background:${
      addon72_gender === 'male' ? 'rgba(101,191,165,0.2)' : 'rgba(23,35,59,0.75)'
    };color:#F3F0E8;cursor:pointer;">
          <img src="${ADDON72_MALE_URL}" alt="Male" style="width:52px;height:52px;object-fit:contain;" />
          <span style="font-size:13px;font-weight:700;">${en ? 'Male' : 'ชาย (Male)'}</span>
        </button>
        <button type="button" data-addon72-gender="female" style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 8px;border-radius:12px;border:2px solid ${
          addon72_gender === 'female' ? '#65BFA5' : 'rgba(255,255,255,0.15)'
        };background:${
      addon72_gender === 'female' ? 'rgba(101,191,165,0.2)' : 'rgba(23,35,59,0.75)'
    };color:#F3F0E8;cursor:pointer;">
          <img src="${ADDON72_FEMALE_URL}" alt="Female" style="width:52px;height:52px;object-fit:contain;" />
          <span style="font-size:13px;font-weight:700;">${en ? 'Female' : 'หญิง (Female)'}</span>
        </button>
      </div>
    `;

    box.querySelectorAll('[data-addon72-gender]').forEach((btn) => {
      btn.onclick = function (e) {
        e.preventDefault();
        e.stopPropagation();
        addon72_gender = btn.getAttribute('data-addon72-gender') === 'female' ? 'female' : 'male';
        localStorage.setItem(ADDON72_GENDER_KEY, addon72_gender);
        addon72_renderGenderPicker(true);
      };
    });
  }

  document.addEventListener(
    'click',
    function (e) {
      const btn = e.target && e.target.closest ? e.target.closest('#authView button') : null;
      if (!btn || btn.hasAttribute('data-addon72-gender')) return;

      const authView = document.getElementById('authView');
      if (!authView) return;

      const allBtns = Array.from(authView.querySelectorAll('button'));
      const submitBtn =
        document.getElementById('authSubmitBtn') ||
        authView.querySelector('button[type="submit"]') ||
        allBtns[allBtns.length - 1];

      if (btn === submitBtn) return;

      const label = (btn.textContent || '').trim();
      if (label.includes('สมัครสมาชิก') || label.toLowerCase().includes('register')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        addon72_switchMode(true);
      } else if (label.includes('เข้าสู่ระบบ') || label.toLowerCase().includes('login')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        addon72_switchMode(false);
      }
    },
    true
  );

  const addon72_prevHandleAuth = window.handleAuth;
  window.handleAuth = async function () {
    const nameInput = document.getElementById('authDisplayName');
    if (addon72_isRegister && nameInput) {
      nameInput.style.setProperty('display', 'block', 'important');
    }
    const res =
      typeof addon72_prevHandleAuth === 'function'
        ? await addon72_prevHandleAuth.apply(this, arguments)
        : undefined;

    try {
      const u = typeof currentUser !== 'undefined' ? currentUser : window.currentUser;
      if (u && addon72_isRegister) {
        u.gender = addon72_gender;
        u.rpgSprite = addon72_gender === 'female' ? ADDON72_FEMALE_URL : ADDON72_MALE_URL;
        if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      }
    } catch (err) {}
    return res;
  };
})();
/* === 73. FORCE SHOW DISPLAY NAME & GENDER PICKER ON REGISTER TAB === */
(function initAddon73() {
  const ADDON73_MALE_URL = 'https://i.ibb.co/LXJQcF1y/file-00000000aaec8211ae6d59fbafaaaba4.png';
  const ADDON73_FEMALE_URL = 'https://i.ibb.co/Z63jWtJy/1000012894.png';
  const ADDON73_GENDER_KEY = 'addon69_pending_reg_gender_v1';

  let addon73_gender = localStorage.getItem(ADDON73_GENDER_KEY) || 'male';

  function addon73_isEn() {
    return typeof window._forceAddonLang === 'string' && window._forceAddonLang.toLowerCase() === 'en';
  }

  function addon73_buildGenderHtml() {
    const en = addon73_isEn();
    return `
      <div style="font-size:13px;font-weight:700;margin-bottom:8px;color:#F3F0E8;">
        ${en ? 'Select Main Character Gender' : 'เลือกเพศตัวละครหลักของคุณ'}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <button type="button" data-addon73-gender="male" style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 8px;border-radius:12px;border:2px solid ${
          addon73_gender === 'male' ? '#65BFA5' : 'rgba(255,255,255,0.15)'
        };background:${
      addon73_gender === 'male' ? 'rgba(101,191,165,0.22)' : 'rgba(23,35,59,0.75)'
    };color:#F3F0E8;cursor:pointer;">
          <img src="${ADDON73_MALE_URL}" alt="Male" style="width:52px;height:52px;object-fit:contain;" />
          <span style="font-size:13px;font-weight:700;">${en ? 'Male' : 'ชาย (Male)'}</span>
        </button>
        <button type="button" data-addon73-gender="female" style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 8px;border-radius:12px;border:2px solid ${
          addon73_gender === 'female' ? '#65BFA5' : 'rgba(255,255,255,0.15)'
        };background:${
      addon73_gender === 'female' ? 'rgba(101,191,165,0.22)' : 'rgba(23,35,59,0.75)'
    };color:#F3F0E8;cursor:pointer;">
          <img src="${ADDON73_FEMALE_URL}" alt="Female" style="width:52px;height:52px;object-fit:contain;" />
          <span style="font-size:13px;font-weight:700;">${en ? 'Female' : 'หญิง (Female)'}</span>
        </button>
      </div>
    `;
  }

  function addon73_syncRegisterFields(isRegister) {
    const authView = document.getElementById('authView');
    if (!authView) return;

    const en = addon73_isEn();
    const passInput =
      document.getElementById('authPass') ||
      document.getElementById('authPassword') ||
      authView.querySelector('input[type="password"]');

    // 1. หาหรือสร้างช่องกรอกชื่อผู้ใช้งาน (Display Name) และเปิดกล่องครอบชั้นนอกทั้งหมด
    let nameInput = document.getElementById('authDisplayName');
    if (nameInput) {
      nameInput.style.setProperty('display', isRegister ? 'block' : 'none', 'important');
      // เปิดกล่อง div ครอบชั้นนอกเผื่อทั้งกล่องถูกซ่อนด้วย display:none
      let parent = nameInput.parentElement;
      while (parent && parent !== authView && parent.tagName === 'DIV') {
        if (window.getComputedStyle(parent).display === 'none' || parent.style.display === 'none') {
          parent.style.setProperty('display', isRegister ? 'block' : 'none', 'important');
        }
        parent = parent.parentElement;
      }
      const prevLabel = nameInput.previousElementSibling;
      if (prevLabel && prevLabel.tagName === 'LABEL') {
        prevLabel.style.setProperty('display', isRegister ? 'block' : 'none', 'important');
      }
    } else if (passInput) {
      // กรณีไม่มี #authDisplayName ใน DOM ให้สร้างขึ้นมาต่อท้ายช่องรหัสผ่านทันที
      let fallbackWrap = document.getElementById('addon73_displayname_wrap');
      if (!fallbackWrap) {
        fallbackWrap = document.createElement('div');
        fallbackWrap.id = 'addon73_displayname_wrap';
        fallbackWrap.style.marginTop = '12px';
        fallbackWrap.innerHTML = `
          <label style="display:block;font-size:13px;font-weight:600;margin-bottom:6px;color:#F3F0E8;">
            ${en ? 'Display Name' : 'ชื่อผู้ใช้งาน (Display Name)'}
          </label>
          <input id="authDisplayName" type="text" placeholder="${
            en ? 'Enter your display name' : 'กรอกชื่อที่จะแสดงในแอป'
          }" style="width:100%;font-size:16px;padding:12px 14px;border-radius:12px;border:1px solid rgba(255,255,255,0.14);background:rgba(15,23,42,0.55);color:#F3F0E8;" />
        `;
        passInput.insertAdjacentElement('afterend', fallbackWrap);
        nameInput = document.getElementById('authDisplayName');
      }
      fallbackWrap.style.setProperty('display', isRegister ? 'block' : 'none', 'important');
    }

    // 2. วางกล่องเลือกเพศต่อท้ายช่องกรอกชื่อ (หรือต่อท้ายช่องรหัสผ่าน)
    const anchorEl =
      document.getElementById('addon73_displayname_wrap') ||
      (nameInput && nameInput.parentElement && nameInput.parentElement !== authView ? nameInput.parentElement : nameInput) ||
      passInput;

    let genderBox = document.getElementById('addon73_gender_box');
    if (!isRegister) {
      if (genderBox) genderBox.style.setProperty('display', 'none', 'important');
      return;
    }

    if (!genderBox && anchorEl) {
      genderBox = document.createElement('div');
      genderBox.id = 'addon73_gender_box';
      anchorEl.insertAdjacentElement('afterend', genderBox);
    }

    if (genderBox) {
      genderBox.style.cssText =
        'display:block !important;margin:12px 0 14px 0;padding:12px;border-radius:14px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.05);';
      genderBox.innerHTML = addon73_buildGenderHtml();

      genderBox.querySelectorAll('[data-addon73-gender]').forEach((gBtn) => {
        gBtn.onclick = function (e) {
          e.preventDefault();
          e.stopPropagation();
          addon73_gender = gBtn.getAttribute('data-addon73-gender') === 'female' ? 'female' : 'male';
          localStorage.setItem(ADDON73_GENDER_KEY, addon73_gender);
          addon73_syncRegisterFields(true);
        };
      });
    }
  }

  /* 3. ดักตอนกดแท็บ เข้าสู่ระบบ / สมัครสมาชิก (ทำงานหลังส่วนที่ 72 เสร็จ 10ms เพื่อไม่ให้โดนทับ) */
  document.addEventListener(
    'click',
    function (e) {
      const btn = e.target && e.target.closest ? e.target.closest('#authView button') : null;
      if (!btn || btn.hasAttribute('data-addon73-gender') || btn.hasAttribute('data-addon72-gender')) return;

      const label = (btn.textContent || '').trim();
      const authView = document.getElementById('authView');
      const allBtns = authView ? Array.from(authView.querySelectorAll('button')) : [];
      const submitBtn =
        document.getElementById('authSubmitBtn') ||
        (authView && authView.querySelector('button[type="submit"]')) ||
        allBtns[allBtns.length - 1];

      if (btn === submitBtn) return;

      if (label.includes('สมัครสมาชิก') || label.toLowerCase().includes('register')) {
        setTimeout(() => addon73_syncRegisterFields(true), 10);
      } else if (label.includes('เข้าสู่ระบบ') || label.toLowerCase().includes('login')) {
        setTimeout(() => addon73_syncRegisterFields(false), 10);
      }
    },
    true
  );

  /* 4. บันทึกเพศและรูปตัวละครทันทีเมื่อกดปุ่มสมัครสมาชิก */
  const addon73_prevHandleAuth = window.handleAuth;
  window.handleAuth = async function () {
    const res =
      typeof addon73_prevHandleAuth === 'function'
        ? await addon73_prevHandleAuth.apply(this, arguments)
        : undefined;

    try {
      const genderBox = document.getElementById('addon73_gender_box');
      const wasRegister = genderBox && genderBox.style.display !== 'none';
      const u = typeof currentUser !== 'undefined' ? currentUser : window.currentUser;
      if (u && wasRegister) {
        u.gender = addon73_gender;
        u.rpgSprite = addon73_gender === 'female' ? ADDON73_FEMALE_URL : ADDON73_MALE_URL;
        if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
      }
    } catch (err) {}
    return res;
  };
})();
/* === 74. CLEAN SINGLE-HANDLER REGISTER DISPLAY NAME & GENDER PICKER === */
(function initAddon74() {
  const ADDON74_STYLE_ID = 'addon74_styles';
  const ADDON74_NAME_BOX_ID = 'addon74_name_box';
  const ADDON74_GENDER_BOX_ID = 'addon74_gender_box';
  const ADDON74_SPRITE_MALE = 'https://i.ibb.co/LXJQcF1y/file-00000000aaec8211ae6d59fbafaaaba4.png';
  const ADDON74_SPRITE_FEMALE = 'https://i.ibb.co/Z63jWtJy/1000012894.png';

  let addon74_isRegister = false;
  let addon74_selectedGender = 'male';

  function addon74_injectStyles() {
    if (document.getElementById(ADDON74_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = ADDON74_STYLE_ID;
    style.textContent = `
      #${ADDON74_NAME_BOX_ID},
      #${ADDON74_GENDER_BOX_ID} {
        margin-top: 10px;
        margin-bottom: 10px;
        text-align: left;
      }
      #${ADDON74_NAME_BOX_ID} label,
      #${ADDON74_GENDER_BOX_ID} .addon74_label {
        display: block;
        font-size: 12px;
        font-weight: 700;
        color: var(--text, #f8fafc);
        margin-bottom: 6px;
      }
      #${ADDON74_NAME_BOX_ID} input {
        width: 100%;
        box-sizing: border-box;
        min-height: 42px;
        padding: 9px 12px;
        border-radius: 10px;
        border: 1px solid var(--border, rgba(148, 163, 184, 0.35));
        background: var(--bg, #0f172a);
        color: var(--text, #f8fafc);
        font-size: 16px;
      }
      .addon74_gender_grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
      }
      .addon74_gender_btn {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 10px 8px;
        border-radius: 12px;
        border: 1.5px solid var(--border, rgba(148, 163, 184, 0.3));
        background: var(--bg, #0f172a);
        color: var(--muted, #94a3b8);
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
        transition: all 0.15s ease;
        -webkit-tap-highlight-color: transparent;
      }
      .addon74_gender_btn img {
        width: 54px;
        height: 54px;
        object-fit: contain;
        image-rendering: pixelated;
        pointer-events: none;
      }
      .addon74_gender_btn.active {
        border-color: #38bdf8;
        background: rgba(14, 165, 233, 0.18);
        color: #f8fafc;
        box-shadow: 0 0 12px rgba(56, 189, 248, 0.3);
      }
      #addon69_reg_gender_wrap,
      #addon73_gender_box {
        display: none !important;
      }
    `;
    document.head.appendChild(style);
  }

  function addon74_hideLegacyGenderBoxes() {
    ['addon69_reg_gender_wrap', 'addon73_gender_box'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.style.setProperty('display', 'none', 'important');
    });
  }

  function addon74_updateGenderSelectionUI(gender) {
    addon74_selectedGender = gender === 'female' ? 'female' : 'male';
    const box = document.getElementById(ADDON74_GENDER_BOX_ID);
    if (!box) return;
    box.querySelectorAll('.addon74_gender_btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-gender') === addon74_selectedGender);
    });
  }

  function addon74_ensureRegisterFieldsVisible() {
    const authView = document.getElementById('authView');
    if (!authView) return;

    addon74_injectStyles();
    addon74_hideLegacyGenderBoxes();

    const authIdInput = document.getElementById('authId');
    const authPassInput = document.getElementById('authPass');
    const anchorEl = authIdInput || authPassInput;
    if (!anchorEl) return;

    const anchorWrapper =
      anchorEl.closest('.form-group, .input-group, .field, div') &&
      anchorEl.parentElement !== authView
        ? anchorEl.parentElement
        : anchorEl;

    // 1. บังคับแสดงช่องกรอกชื่อผู้ใช้งาน (#authDisplayName)
    let nameBox = document.getElementById(ADDON74_NAME_BOX_ID);
    let displayNameInput = document.getElementById('authDisplayName');

    if (displayNameInput && (!nameBox || !nameBox.contains(displayNameInput))) {
      // มี #authDisplayName อยู่แล้วใน DOM แต่ซ่อนอยู่ -> บังคับเปิดแสดงผล
      const existingParent = displayNameInput.parentElement;
      if (existingParent && existingParent !== authView && existingParent.id !== 'authView') {
        existingParent.style.setProperty('display', 'block', 'important');
      }
      displayNameInput.style.setProperty('display', 'block', 'important');

      if (!nameBox) {
        nameBox = document.createElement('div');
        nameBox.id = ADDON74_NAME_BOX_ID;
        const lbl = document.createElement('label');
        lbl.setAttribute('for', 'authDisplayName');
        lbl.textContent = 'ชื่อผู้ใช้งาน (Display Name)';
        nameBox.appendChild(lbl);
        nameBox.appendChild(displayNameInput);
        if (authIdInput && anchorWrapper && anchorWrapper.parentNode) {
          anchorWrapper.parentNode.insertBefore(nameBox, anchorWrapper);
        } else if (anchorWrapper && anchorWrapper.parentNode) {
          anchorWrapper.insertAdjacentElement('afterend', nameBox);
        }
      }
    } else if (!nameBox) {
      nameBox = document.createElement('div');
      nameBox.id = ADDON74_NAME_BOX_ID;
      nameBox.innerHTML = `
        <label for="authDisplayName">ชื่อผู้ใช้งาน (Display Name)</label>
        <input id="authDisplayName" type="text" placeholder="กรอกชื่อที่ต้องการแสดงในระบบ..." autocomplete="name" />
      `;
      if (authIdInput && anchorWrapper && anchorWrapper.parentNode) {
        anchorWrapper.parentNode.insertBefore(nameBox, anchorWrapper);
      } else if (anchorWrapper && anchorWrapper.parentNode) {
        anchorWrapper.insertAdjacentElement('afterend', nameBox);
      }
    }

    if (nameBox) {
      nameBox.style.setProperty('display', 'block', 'important');
    }
    displayNameInput = document.getElementById('authDisplayName');
    if (displayNameInput) {
      displayNameInput.style.setProperty('display', 'block', 'important');
    }

    // 2. สร้างและแสดงกล่องเลือกเพศต่อท้ายช่องกรอกชื่อผู้ใช้งาน
    let genderBox = document.getElementById(ADDON74_GENDER_BOX_ID);
    if (!genderBox && nameBox && nameBox.parentNode) {
      genderBox = document.createElement('div');
      genderBox.id = ADDON74_GENDER_BOX_ID;
      genderBox.innerHTML = `
        <span class="addon74_label">เลือกเพศตัวละคร (Gender)</span>
        <div class="addon74_gender_grid">
          <button type="button" class="addon74_gender_btn active" data-gender="male">
            <img src="${ADDON74_SPRITE_MALE}" alt="Male" />
            <span>ชาย (Male)</span>
          </button>
          <button type="button" class="addon74_gender_btn" data-gender="female">
            <img src="${ADDON74_SPRITE_FEMALE}" alt="Female" />
            <span>หญิง (Female)</span>
          </button>
        </div>
      `;
      nameBox.insertAdjacentElement('afterend', genderBox);

      genderBox.querySelectorAll('.addon74_gender_btn').forEach((btn) => {
        btn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          addon74_updateGenderSelectionUI(btn.getAttribute('data-gender'));
        });
      });
    }

    if (genderBox) {
      genderBox.style.setProperty('display', 'block', 'important');
      addon74_updateGenderSelectionUI(addon74_selectedGender);
    }
  }

  function addon74_hideRegisterFields() {
    const nameBox = document.getElementById(ADDON74_NAME_BOX_ID);
    const displayNameInput = document.getElementById('authDisplayName');
    const genderBox = document.getElementById(ADDON74_GENDER_BOX_ID);

    if (nameBox) nameBox.style.setProperty('display', 'none', 'important');
    if (displayNameInput) displayNameInput.style.setProperty('display', 'none', 'important');
    if (genderBox) genderBox.style.setProperty('display', 'none', 'important');
    addon74_hideLegacyGenderBoxes();
  }

  // ดักจับ Event 'click' ระดับ document (Capture Phase) บนปุ่มแท็บภายใน #authView
  document.addEventListener(
    'click',
    function (e) {
      const authView = document.getElementById('authView');
      if (!authView || !authView.contains(e.target)) return;

      const btn = e.target.closest('button, [role="tab"]');
      if (!btn) return;

      // ยกเว้นปุ่ม Submit ด้านล่างสุดและปุ่มเลือกเพศของเราเอง
      if (
        btn.id === 'authSubmitBtn' ||
        btn.type === 'submit' ||
        btn.classList.contains('addon74_gender_btn')
      ) {
        return;
      }

      const txt = (btn.textContent || '').trim().toLowerCase();
      const isRegisterTab = txt.includes('สมัครสมาชิก') || txt.includes('register');
      const isLoginTab = txt.includes('เข้าสู่ระบบ') || txt.includes('login');

      if (isRegisterTab) {
        addon74_isRegister = true;
        try {
          window.authMode = 'register';
          if (typeof authMode !== 'undefined') authMode = 'register';
        } catch (err) {}

        setTimeout(() => {
          addon74_ensureRegisterFieldsVisible();
        }, 30);
      } else if (isLoginTab) {
        addon74_isRegister = false;
        try {
          window.authMode = 'login';
          if (typeof authMode !== 'undefined') authMode = 'login';
        } catch (err) {}

        addon74_hideRegisterFields();
      }
    },
    true
  );

  // Non-destructive Wrap ฟังก์ชัน window.handleAuth เดิม
  const addon74_prevHandleAuth = window.handleAuth;
  window.handleAuth = async function (e) {
    const currentMode =
      addon74_isRegister ||
      (typeof window.authMode === 'string' && window.authMode === 'register') ||
      (typeof authMode === 'string' && authMode === 'register');

    let enteredDisplayName = '';
    if (currentMode) {
      const nameInput = document.getElementById('authDisplayName');
      enteredDisplayName = String(nameInput?.value || '').trim();

      if (!enteredDisplayName) {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        alert('กรุณากรอกชื่อผู้ใช้งาน (Display Name)');
        nameInput?.focus();
        return;
      }

      try {
        window.authMode = 'register';
        if (typeof authMode !== 'undefined') authMode = 'register';
      } catch (err) {}
    }

    const res =
      typeof addon74_prevHandleAuth === 'function'
        ? await addon74_prevHandleAuth.apply(this, arguments)
        : undefined;

    if (currentMode) {
      const activeUser =
        (typeof currentUser !== 'undefined' && currentUser) || window.currentUser || null;
      if (activeUser && typeof activeUser === 'object') {
        const chosenGender = addon74_selectedGender === 'female' ? 'female' : 'male';
        const chosenSprite =
          chosenGender === 'female' ? ADDON74_SPRITE_FEMALE : ADDON74_SPRITE_MALE;

        activeUser.gender = chosenGender;
        activeUser.rpgSprite = chosenSprite;
        if (enteredDisplayName && !activeUser.displayName) {
          activeUser.displayName = enteredDisplayName;
        }
        if (enteredDisplayName && !activeUser.name) {
          activeUser.name = enteredDisplayName;
        }

        if (typeof saveCurrentUser === 'function') {
          saveCurrentUser();
        } else if (typeof window.saveCurrentUser === 'function') {
          window.saveCurrentUser();
        }
      }
    }

    return res;
  };
})();
/* === 75. FIX AUTH TAB SYNC & FORCE REGISTER FIELDS BY SUBMIT BUTTON TEXT === */
(function initAddon75() {
  const ADDON75_STYLE_ID = 'addon75_styles';
  const ADDON75_NAME_BOX_ID = 'addon75_name_box';
  const ADDON75_GENDER_BOX_ID = 'addon75_gender_box';
  const ADDON75_SPRITE_MALE = 'https://i.ibb.co/LXJQcF1y/file-00000000aaec8211ae6d59fbafaaaba4.png';
  const ADDON75_SPRITE_FEMALE = 'https://i.ibb.co/Z63jWtJy/1000012894.png';

  let addon75_selectedGender = 'male';
  let addon75_pollTimer = null;

  function addon75_injectStyles() {
    if (document.getElementById(ADDON75_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = ADDON75_STYLE_ID;
    style.textContent = `
      #${ADDON75_NAME_BOX_ID},
      #${ADDON75_GENDER_BOX_ID} {
        margin-top: 10px;
        margin-bottom: 10px;
        text-align: left;
      }
      #${ADDON75_NAME_BOX_ID} label,
      #${ADDON75_GENDER_BOX_ID} .addon75_label {
        display: block;
        font-size: 12px;
        font-weight: 700;
        color: var(--text, #f8fafc);
        margin-bottom: 6px;
      }
      #${ADDON75_NAME_BOX_ID} input {
        width: 100%;
        box-sizing: border-box;
        min-height: 42px;
        padding: 9px 12px;
        border-radius: 10px;
        border: 1px solid var(--border, rgba(148, 163, 184, 0.35));
        background: var(--bg, #0f172a);
        color: var(--text, #f8fafc);
        font-size: 16px;
      }
      .addon75_gender_grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
      }
      .addon75_gender_btn {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 10px 8px;
        border-radius: 12px;
        border: 1.5px solid var(--border, rgba(148, 163, 184, 0.3));
        background: var(--bg, #0f172a);
        color: var(--muted, #94a3b8);
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
        transition: all 0.15s ease;
        -webkit-tap-highlight-color: transparent;
      }
      .addon75_gender_btn img {
        width: 54px;
        height: 54px;
        object-fit: contain;
        image-rendering: pixelated;
        pointer-events: none;
      }
      .addon75_gender_btn.active {
        border-color: #38bdf8;
        background: rgba(14, 165, 233, 0.18);
        color: #f8fafc;
        box-shadow: 0 0 12px rgba(56, 189, 248, 0.3);
      }
    `;
    document.head.appendChild(style);
  }

  function addon75_getSelectedGender() {
    const active74 = document.querySelector('#addon74_gender_box .addon74_gender_btn.active');
    if (active74) {
      const g = active74.getAttribute('data-gender');
      if (g === 'female' || g === 'male') return g;
    }
    const active75 = document.querySelector(`#${ADDON75_GENDER_BOX_ID} .addon75_gender_btn.active`);
    if (active75) {
      const g = active75.getAttribute('data-gender');
      if (g === 'female' || g === 'male') return g;
    }
    return addon75_selectedGender === 'female' ? 'female' : 'male';
  }

  function addon75_setGender(gender) {
    addon75_selectedGender = gender === 'female' ? 'female' : 'male';
    document.querySelectorAll(`#${ADDON75_GENDER_BOX_ID} .addon75_gender_btn`).forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-gender') === addon75_selectedGender);
    });
    document.querySelectorAll('#addon74_gender_box .addon74_gender_btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-gender') === addon75_selectedGender);
    });
  }

  function addon75_getSubmitButton(authView) {
    const byId = document.getElementById('authSubmitBtn');
    if (byId && authView.contains(byId)) return byId;

    const candidates = Array.from(authView.querySelectorAll('button')).filter(
      (btn) =>
        !btn.classList.contains('addon74_gender_btn') &&
        !btn.classList.contains('addon75_gender_btn')
    );
    if (!candidates.length) return null;

    const explicitSubmit = candidates.find((b) => b.type === 'submit');
    if (explicitSubmit) return explicitSubmit;

    return candidates[candidates.length - 1];
  }

  function addon75_detectRegisterMode(authView) {
    const submitBtn = addon75_getSubmitButton(authView);
    if (!submitBtn) return false;
    const text = (submitBtn.textContent || '').trim().toLowerCase();
    return (
      text.includes('สมัครสมาชิก') ||
      text.includes('register') ||
      text.includes('create account')
    );
  }

  function addon75_syncTopTabs(authView, isRegisterMode) {
    const submitBtn = addon75_getSubmitButton(authView);
    const buttons = Array.from(authView.querySelectorAll('button, [role="tab"]')).filter(
      (btn) =>
        btn !== submitBtn &&
        !btn.classList.contains('addon74_gender_btn') &&
        !btn.classList.contains('addon75_gender_btn')
    );

    let loginTab = null;
    let registerTab = null;

    for (const btn of buttons) {
      const txt = (btn.textContent || '').trim().toLowerCase();
      if (!loginTab && (txt.includes('เข้าสู่ระบบ') || txt.includes('login'))) {
        loginTab = btn;
      } else if (
        !registerTab &&
        (txt.includes('สมัครสมาชิก') || txt.includes('register') || txt.includes('create account'))
      ) {
        registerTab = btn;
      }
    }

    const applyActive = (el) => {
      if (!el) return;
      el.style.setProperty('background', '#65BFA5', 'important');
      el.style.setProperty('color', '#17233B', 'important');
    };

    const applyInactive = (el) => {
      if (!el) return;
      el.style.setProperty('background', 'rgba(255, 255, 255, 0.06)', 'important');
      el.style.setProperty('color', '#F3F0E8', 'important');
    };

    if (isRegisterMode) {
      applyActive(registerTab);
      applyInactive(loginTab);
    } else {
      applyActive(loginTab);
      applyInactive(registerTab);
    }
  }

  function addon75_ensureRegisterFields(authView) {
    addon75_injectStyles();

    const authIdInput = document.getElementById('authId');
    const anchorEl = authIdInput || document.getElementById('authPass');
    const anchorWrapper =
      anchorEl &&
      anchorEl.closest('.form-group, .input-group, .field, div') &&
      anchorEl.parentElement !== authView
        ? anchorEl.parentElement
        : anchorEl;

    // 1. บังคับแสดงช่องกรอกชื่อผู้ใช้งาน (#addon74_name_box หรือสร้าง #addon75_name_box)
    const box74Name = document.getElementById('addon74_name_box');
    let box75Name = document.getElementById(ADDON75_NAME_BOX_ID);
    let displayNameInput = document.getElementById('authDisplayName');
    let activeNameBox = null;

    if (box74Name) {
      box74Name.style.setProperty('display', 'block', 'important');
      activeNameBox = box74Name;
    } else {
      if (!box75Name) {
        box75Name = document.createElement('div');
        box75Name.id = ADDON75_NAME_BOX_ID;

        if (displayNameInput) {
          const lbl = document.createElement('label');
          lbl.setAttribute('for', 'authDisplayName');
          lbl.textContent = 'ชื่อผู้ใช้งาน (Display Name)';
          box75Name.appendChild(lbl);
          box75Name.appendChild(displayNameInput);
        } else {
          box75Name.innerHTML = `
            <label for="authDisplayName">ชื่อผู้ใช้งาน (Display Name)</label>
            <input id="authDisplayName" type="text" placeholder="กรอกชื่อที่ต้องการแสดงในระบบ..." autocomplete="name" />
          `;
        }

        if (anchorWrapper && anchorWrapper.parentNode) {
          anchorWrapper.parentNode.insertBefore(box75Name, anchorWrapper);
        }
      }
      box75Name.style.setProperty('display', 'block', 'important');
      activeNameBox = box75Name;
    }

    displayNameInput = document.getElementById('authDisplayName');
    if (displayNameInput) {
      if (
        displayNameInput.parentElement &&
        displayNameInput.parentElement !== authView &&
        displayNameInput.parentElement.id !== 'authView'
      ) {
        displayNameInput.parentElement.style.setProperty('display', 'block', 'important');
      }
      displayNameInput.style.setProperty('display', 'block', 'important');
    }

    // 2. บังคับแสดงกล่องเลือกเพศ (#addon74_gender_box หรือสร้าง #addon75_gender_box)
    const box74Gender = document.getElementById('addon74_gender_box');
    let box75Gender = document.getElementById(ADDON75_GENDER_BOX_ID);

    if (box74Gender) {
      box74Gender.style.setProperty('display', 'block', 'important');
      if (box75Gender) box75Gender.style.setProperty('display', 'none', 'important');
    } else {
      if (!box75Gender && activeNameBox && activeNameBox.parentNode) {
        box75Gender = document.createElement('div');
        box75Gender.id = ADDON75_GENDER_BOX_ID;
        box75Gender.innerHTML = `
          <span class="addon75_label">เลือกเพศตัวละคร (Gender)</span>
          <div class="addon75_gender_grid">
            <button type="button" class="addon75_gender_btn active" data-gender="male">
              <img src="${ADDON75_SPRITE_MALE}" alt="Male" />
              <span>ชาย (Male)</span>
            </button>
            <button type="button" class="addon75_gender_btn" data-gender="female">
              <img src="${ADDON75_SPRITE_FEMALE}" alt="Female" />
              <span>หญิง (Female)</span>
            </button>
          </div>
        `;
        activeNameBox.insertAdjacentElement('afterend', box75Gender);

        box75Gender.querySelectorAll('.addon75_gender_btn').forEach((btn) => {
          btn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            addon75_setGender(btn.getAttribute('data-gender'));
          });
        });
      }
      if (box75Gender) {
        box75Gender.style.setProperty('display', 'block', 'important');
        addon75_setGender(addon75_getSelectedGender());
      }
    }
  }

  function addon75_hideRegisterFields() {
    [
      'addon74_name_box',
      ADDON75_NAME_BOX_ID,
      'authDisplayName',
      'addon74_gender_box',
      ADDON75_GENDER_BOX_ID,
    ].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.style.setProperty('display', 'none', 'important');
    });
  }

  function addon75_syncAuthUI() {
    const authView = document.getElementById('authView');
    if (!authView || authView.offsetParent === null) return;

    const isRegisterMode = addon75_detectRegisterMode(authView);
    addon75_syncTopTabs(authView, isRegisterMode);

    if (isRegisterMode) {
      addon75_ensureRegisterFields(authView);
    } else {
      addon75_hideRegisterFields();
    }
  }

  window.addon75_syncAuthUI = addon75_syncAuthUI;

  // Non-destructive Wrap ฟังก์ชัน window.switchAuthTab เดิม
  if (typeof window.switchAuthTab === 'function') {
    const addon75_prevSwitchAuthTab = window.switchAuthTab;
    window.switchAuthTab = function () {
      const res = addon75_prevSwitchAuthTab.apply(this, arguments);
      setTimeout(addon75_syncAuthUI, 20);
      return res;
    };
  }

  // Polling ทุก 300ms เฉพาะตอนที่ #authView เปิดแสดงผลอยู่บนหน้าจอ และหยุดทันทีเมื่อล็อกอินแล้ว
  function addon75_startPoll() {
    if (addon75_pollTimer) return;
    addon75_pollTimer = setInterval(() => {
      const activeUser =
        (typeof currentUser !== 'undefined' && currentUser) || window.currentUser || null;
      const authView = document.getElementById('authView');

      if (activeUser && (!authView || authView.offsetParent === null)) {
        clearInterval(addon75_pollTimer);
        addon75_pollTimer = null;
        return;
      }

      if (authView && authView.offsetParent !== null) {
        addon75_syncAuthUI();
      }
    }, 300);
  }

  addon75_startPoll();
  setTimeout(addon75_syncAuthUI, 50);

  // Non-destructive Wrap ฟังก์ชัน window.handleAuth เดิม
  const addon75_prevHandleAuth = window.handleAuth;
  window.handleAuth = async function (e) {
    const authView = document.getElementById('authView');
    const isRegisterMode = authView ? addon75_detectRegisterMode(authView) : false;

    let enteredDisplayName = '';
    if (isRegisterMode) {
      const nameInput = document.getElementById('authDisplayName');
      enteredDisplayName = String(nameInput?.value || '').trim();
    }

    const res =
      typeof addon75_prevHandleAuth === 'function'
        ? await addon75_prevHandleAuth.apply(this, arguments)
        : undefined;

    if (isRegisterMode) {
      const activeUser =
        (typeof currentUser !== 'undefined' && currentUser) || window.currentUser || null;
      if (activeUser && typeof activeUser === 'object') {
        const chosenGender = addon75_getSelectedGender();
        const chosenSprite =
          chosenGender === 'female' ? ADDON75_SPRITE_FEMALE : ADDON75_SPRITE_MALE;

        activeUser.gender = chosenGender;
        activeUser.rpgSprite = chosenSprite;

        if (enteredDisplayName) {
          activeUser.displayName = enteredDisplayName;
          if (!activeUser.name) {
            activeUser.name = enteredDisplayName;
          }
        }

        if (typeof saveCurrentUser === 'function') {
          saveCurrentUser();
        } else if (typeof window.saveCurrentUser === 'function') {
          window.saveCurrentUser();
        }
      }
    }

    return res;
  };
})();
/* === 76. DASHBOARD-ONLY RPG COMPANION, ANTI-FLICKER & CRISP CENTERED SPRITES === */
(function initAddon76() {
  const ADDON76_STYLE_ID = 'addon76_styles';
  const ADDON76_CLEAN_IMG_ID = 'addon76_clean_sprite_img';
  const ADDON76_SPRITE_MALE = 'https://i.ibb.co/LXJQcF1y/file-00000000aaec8211ae6d59fbafaaaba4.png';
  const ADDON76_SPRITE_FEMALE = 'https://i.ibb.co/Z63jWtJy/1000012894.png';

  const addon76_spriteCache = {
    male: null,
    female: null,
  };
  const addon76_pendingPromises = {
    male: null,
    female: null,
  };

  let addon76_lastAppliedSrc = '';
  let addon76_lastAppliedGender = '';
  let addon76_syncTimer = null;

  function addon76_injectStyles() {
    if (document.getElementById(ADDON76_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = ADDON76_STYLE_ID;
    style.textContent = `
      /* บังคับให้กล่องตัวละครคู่ใจแสดงเฉพาะเมื่ออยู่ใน #sec-dashboard และซ่อนเมื่ออยู่นอกหน้า Dashboard */
      #addonRpgCompanionBox {
        display: none !important;
      }
      #sec-dashboard:not(.hidden):not([style*="display: none"]) #addonRpgCompanionBox,
      #sec-today:not(.hidden):not([style*="display: none"]) #addonRpgCompanionBox {
        display: block !important;
        margin-top: 12px !important;
        margin-bottom: 14px !important;
      }

      /* จัดตำแหน่งเวทีตัวละครให้อยู่กึ่งกลางกล่องพอดี */
      #addonRpgCompanionBox .rpg-sprite-stage {
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        width: 100% !important;
        min-height: 120px !important;
        margin: 0 auto !important;
        padding: 8px 0 !important;
        box-sizing: border-box !important;
        position: relative !important;
        overflow: hidden !important;
      }

      /* ซ่อน <img> ตัวเก่าใน .rpg-sprite-stage ที่โดนส่วนที่ 69/70 สั่งเปลี่ยน src ซ้ำจนกระพริบ */
      #addonRpgCompanionBox .rpg-sprite-stage img:not(#${ADDON76_CLEAN_IMG_ID}) {
        display: none !important;
        opacity: 0 !important;
        visibility: hidden !important;
        pointer-events: none !important;
      }

      /* รูปตัวละครตัวใหม่ที่ตัดพื้นหลังและขัดขอบแล้ว คมชัด นิ่งสนิท กึ่งกลางเป๊ะ */
      #${ADDON76_CLEAN_IMG_ID} {
        display: block !important;
        width: 104px !important;
        height: 104px !important;
        max-width: 104px !important;
        max-height: 104px !important;
        margin: 0 auto !important;
        object-fit: contain !important;
        object-position: center center !important;
        image-rendering: pixelated !important;
        image-rendering: crisp-edges !important;
        animation: none !important;
        transition: none !important;
        transform: none !important;
        filter: none !important;
        visibility: visible !important;
        opacity: 1 !important;
      }
    `;
    document.head.appendChild(style);
  }

  function addon76_getCurrentGender() {
    const settingsSelect = document.getElementById('addon69_settings_gender_select');
    if (settingsSelect && (settingsSelect.value === 'female' || settingsSelect.value === 'male')) {
      return settingsSelect.value;
    }

    const activeUser =
      (typeof currentUser !== 'undefined' && currentUser) || window.currentUser || null;
    if (activeUser) {
      if (activeUser.gender === 'female') return 'female';
      if (activeUser.gender === 'male') return 'male';
      if (
        typeof activeUser.rpgSprite === 'string' &&
        activeUser.rpgSprite.includes('1000012894')
      ) {
        return 'female';
      }
    }

    return 'male';
  }

  function addon76_processImageToCrispDataURL(imgEl) {
    const w = imgEl.naturalWidth || imgEl.width;
    const h = imgEl.naturalHeight || imgEl.height;
    if (!w || !h) return null;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(imgEl, 0, 0, w, h);

    let imgData;
    try {
      imgData = ctx.getImageData(0, 0, w, h);
    } catch (e) {
      return null;
    }

    const data = imgData.data;
    const totalPixels = w * h;
    const visited = new Uint8Array(totalPixels);
    const queue = new Int32Array(totalPixels);
    let head = 0;
    let tail = 0;

    const isNearBlack = (idx) => {
      const p = idx * 4;
      const a = data[p + 3];
      if (a === 0) return true;
      return data[p] <= 25 && data[p + 1] <= 25 && data[p + 2] <= 25;
    };

    const enqueueIfBg = (x, y) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return;
      const idx = y * w + x;
      if (visited[idx]) return;
      if (isNearBlack(idx)) {
        visited[idx] = 1;
        queue[tail++] = idx;
      }
    };

    // 1. Flood-fill จากขอบภาพทั้ง 4 ด้านเพื่อตัดพื้นหลังสีดำสนิท (R<=25, G<=25, B<=25)
    for (let x = 0; x < w; x++) {
      enqueueIfBg(x, 0);
      enqueueIfBg(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      enqueueIfBg(0, y);
      enqueueIfBg(w - 1, y);
    }

    while (head < tail) {
      const idx = queue[head++];
      const p = idx * 4;
      data[p + 3] = 0;

      const x = idx % w;
      const y = (idx - x) / w;

      enqueueIfBg(x - 1, y);
      enqueueIfBg(x + 1, y);
      enqueueIfBg(x, y - 1);
      enqueueIfBg(x, y + 1);
    }

    // 2. ขัดขอบพิกเซลสีขาวสว่างที่ติดกับพื้นที่โปร่งใส (Anti-White-Fringe)
    // ทำ 2 รอบเพื่อให้เส้นขอบขาวหยัก 1-2px รอบตัวละครหายสนิท
    const dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];

    for (let pass = 0; pass < 2; pass++) {
      const toClear = [];
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          const p = idx * 4;
          if (data[p + 3] === 0) continue;

          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];

          if (r > 210 && g > 210 && b > 210) {
            let touchesTransparent = false;
            for (let d = 0; d < dirs.length; d++) {
              const nx = x + dirs[d][0];
              const ny = y + dirs[d][1];
              if (nx < 0 || nx >= w || ny < 0 || ny >= h) {
                touchesTransparent = true;
                break;
              }
              const np = (ny * w + nx) * 4;
              if (data[np + 3] === 0) {
                touchesTransparent = true;
                break;
              }
            }
            if (touchesTransparent) {
              toClear.push(p);
            }
          }
        }
      }
      for (let i = 0; i < toClear.length; i++) {
        data[toClear[i] + 3] = 0;
      }
    }

    ctx.putImageData(imgData, 0, 0);

    // 3. Auto-Crop ขอบโปร่งใสส่วนเกินออก เพื่อให้ตัวละครใหญ่เต็มสัดส่วน
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const a = data[(y * w + x) * 4 + 3];
        if (a > 0) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      return canvas.toDataURL('image/png');
    }

    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    const size = Math.max(cropW, cropH);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = size;
    outCanvas.height = size;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return canvas.toDataURL('image/png');

    outCtx.imageSmoothingEnabled = false;
    const offsetX = Math.floor((size - cropW) / 2);
    const offsetY = Math.floor((size - cropH) / 2);
    outCtx.drawImage(canvas, minX, minY, cropW, cropH, offsetX, offsetY, cropW, cropH);

    return outCanvas.toDataURL('image/png');
  }

  function addon76_prepareCrispSprite(gender) {
    const key = gender === 'female' ? 'female' : 'male';
    const rawUrl = key === 'female' ? ADDON76_SPRITE_FEMALE : ADDON76_SPRITE_MALE;

    if (addon76_spriteCache[key]) {
      return Promise.resolve(addon76_spriteCache[key]);
    }
    if (addon76_pendingPromises[key]) {
      return addon76_pendingPromises[key];
    }

    addon76_pendingPromises[key] = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const processed = addon76_processImageToCrispDataURL(img);
        addon76_spriteCache[key] = processed || rawUrl;
        addon76_pendingPromises[key] = null;
        resolve(addon76_spriteCache[key]);
      };
      img.onerror = () => {
        addon76_spriteCache[key] = rawUrl;
        addon76_pendingPromises[key] = null;
        resolve(rawUrl);
      };
      img.src = rawUrl;
    });

    return addon76_pendingPromises[key];
  }

  function addon76_mountBoxToDashboard() {
    const box = document.getElementById('addonRpgCompanionBox');
    if (!box) return null;

    const dashboardSec =
      document.getElementById('sec-dashboard') || document.getElementById('sec-today');
    if (!dashboardSec) return box;

    if (!dashboardSec.contains(box)) {
      const motivationCard = document.getElementById('cozy_motivation_card');
      const welcomeHeader = document.getElementById('cozy_welcome_header');

      if (motivationCard && motivationCard.parentNode === dashboardSec) {
        motivationCard.insertAdjacentElement('afterend', box);
      } else if (welcomeHeader && welcomeHeader.parentNode === dashboardSec) {
        welcomeHeader.insertAdjacentElement('afterend', box);
      } else if (dashboardSec.firstElementChild) {
        dashboardSec.insertBefore(box, dashboardSec.firstElementChild);
      } else {
        dashboardSec.appendChild(box);
      }
    }

    return box;
  }

  function addon76_isDashboardVisible() {
    const dashboardSec =
      document.getElementById('sec-dashboard') || document.getElementById('sec-today');
    if (!dashboardSec) return false;
    if (dashboardSec.classList.contains('hidden')) return false;
    const inlineDisplay = (dashboardSec.style && dashboardSec.style.display) || '';
    if (inlineDisplay.toLowerCase() === 'none') return false;
    return dashboardSec.offsetParent !== null;
  }

  function addon76_renderCleanSprite(forceGender) {
    addon76_injectStyles();
    const box = addon76_mountBoxToDashboard();
    if (!box) return;

    const isDashOpen = addon76_isDashboardVisible();
    if (!isDashOpen) {
      box.style.setProperty('display', 'none', 'important');
      return;
    }

    box.style.setProperty('display', 'block', 'important');

    const stage = box.querySelector('.rpg-sprite-stage');
    if (!stage) return;

    let cleanImg = document.getElementById(ADDON76_CLEAN_IMG_ID);
    if (!cleanImg) {
      cleanImg = document.createElement('img');
      cleanImg.id = ADDON76_CLEAN_IMG_ID;
      cleanImg.alt = 'RPG Companion';
      stage.appendChild(cleanImg);
    } else if (cleanImg.parentElement !== stage) {
      stage.appendChild(cleanImg);
    }

    const gender =
      forceGender === 'female' || forceGender === 'male'
        ? forceGender
        : addon76_getCurrentGender();

    // อัปเดตเฉพาะเมื่อเพศหรือ src เปลี่ยนจริงเท่านั้น (ป้องกันการกระพริบ 100%)
    if (
      addon76_lastAppliedGender === gender &&
      addon76_lastAppliedSrc &&
      cleanImg.getAttribute('src') === addon76_lastAppliedSrc
    ) {
      return;
    }

    addon76_prepareCrispSprite(gender).then((finalSrc) => {
      if (!finalSrc) return;
      const latestGender = addon76_getCurrentGender();
      if (latestGender !== gender && !forceGender) return;

      const currentImg = document.getElementById(ADDON76_CLEAN_IMG_ID);
      if (!currentImg) return;

      if (currentImg.getAttribute('src') !== finalSrc) {
        currentImg.setAttribute('src', finalSrc);
      }
      addon76_lastAppliedGender = gender;
      addon76_lastAppliedSrc = finalSrc;
    });
  }

  function addon76_bindSettingsGenderListener() {
    const settingsSelect = document.getElementById('addon69_settings_gender_select');
    if (!settingsSelect || settingsSelect.dataset.addon76Bound === '1') return;

    settingsSelect.dataset.addon76Bound = '1';
    settingsSelect.addEventListener('change', () => {
      const nextGender = settingsSelect.value === 'female' ? 'female' : 'male';
      const activeUser =
        (typeof currentUser !== 'undefined' && currentUser) || window.currentUser || null;
      if (activeUser && typeof activeUser === 'object') {
        activeUser.gender = nextGender;
        activeUser.rpgSprite =
          nextGender === 'female' ? ADDON76_SPRITE_FEMALE : ADDON76_SPRITE_MALE;
        if (typeof saveCurrentUser === 'function') {
          saveCurrentUser();
        } else if (typeof window.saveCurrentUser === 'function') {
          window.saveCurrentUser();
        }
      }
      addon76_renderCleanSprite(nextGender);
    });
  }

  // โหลดล่วงหน้าและทำ Cache ถาวรทั้งชายและหญิงตั้งแต่เริ่มต้น
  addon76_injectStyles();
  addon76_prepareCrispSprite('male');
  addon76_prepareCrispSprite('female');

  // Non-destructive Wrap window.renderRpgCompanionBox
  if (typeof window.renderRpgCompanionBox === 'function') {
    const addon76_prevRenderRpg = window.renderRpgCompanionBox;
    window.renderRpgCompanionBox = function () {
      const res = addon76_prevRenderRpg.apply(this, arguments);
      addon76_renderCleanSprite();
      return res;
    };
  }

  // Non-destructive Wrap window.bootApp
  if (typeof window.bootApp === 'function') {
    const addon76_prevBootApp = window.bootApp;
    window.bootApp = function () {
      const res = addon76_prevBootApp.apply(this, arguments);
      setTimeout(() => {
        addon76_bindSettingsGenderListener();
        addon76_renderCleanSprite();
      }, 60);
      return res;
    };
  }

  // ซิงค์สถานะการแสดงผลเฉพาะหน้า Dashboard และผูก Event Settings แบบเบาๆ (ไม่ใช้ MutationObserver บน document.body)
  function addon76_startLightweightSync() {
    if (addon76_syncTimer) return;
    addon76_syncTimer = setInterval(() => {
      addon76_bindSettingsGenderListener();
      const box = document.getElementById('addonRpgCompanionBox');
      if (!box) return;

      const dashboardSec =
        document.getElementById('sec-dashboard') || document.getElementById('sec-today');
      if (dashboardSec && !dashboardSec.contains(box)) {
        addon76_mountBoxToDashboard();
      }

      const isDashOpen = addon76_isDashboardVisible();
      if (!isDashOpen) {
        if (box.style.display !== 'none') {
          box.style.setProperty('display', 'none', 'important');
        }
      } else {
        if (box.style.display === 'none') {
          box.style.setProperty('display', 'block', 'important');
        }
        const cleanImg = document.getElementById(ADDON76_CLEAN_IMG_ID);
        const currentGender = addon76_getCurrentGender();
        if (!cleanImg || addon76_lastAppliedGender !== currentGender) {
          addon76_renderCleanSprite(currentGender);
        }
      }
    }, 350);
  }

  addon76_startLightweightSync();
  setTimeout(() => {
    addon76_bindSettingsGenderListener();
    addon76_renderCleanSprite();
  }, 100);
})();
/* === 77. FIX RPG COMPANION 2-COLUMN LAYOUT & FULL-COLOR CRISP SPRITE === */
(function initAddon77() {
  const ADDON77_STYLE_ID = 'addon77_styles';
  const ADDON77_SPRITE_MALE = 'https://i.ibb.co/LXJQcF1y/file-00000000aaec8211ae6d59fbafaaaba4.png';
  const ADDON77_SPRITE_FEMALE = 'https://i.ibb.co/Z63jWtJy/1000012894.png';

  let addon77_lastGender = '';
  let addon77_lastSrc = '';
  let addon77_syncTimer = null;

  function addon77_injectStyles() {
    if (document.getElementById(ADDON77_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = ADDON77_STYLE_ID;
    style.textContent = `
      /* โครงสร้างกล่องหลัก #addonRpgCompanionBox */
      #addonRpgCompanionBox {
        width: 100% !important;
        max-width: 100% !important;
        box-sizing: border-box !important;
        overflow: hidden !important;
        margin-top: 12px !important;
        margin-bottom: 14px !important;
      }

      /* ยกเลิก CSS ของส่วนที่ 76 ที่บังคับ .rpg-sprite-stage กว้าง 100% และคืนค่าเลย์เอาต์ 2 คอลัมน์ */
      #addonRpgCompanionBox .rpg-sprite-stage {
        width: 104px !important;
        min-width: 104px !important;
        max-width: 104px !important;
        height: 126px !important;
        min-height: 126px !important;
        max-height: 126px !important;
        flex: 0 0 104px !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        border-radius: 14px !important;
        background: #0B111E !important;
        border: 1px solid rgba(255, 255, 255, 0.12) !important;
        overflow: hidden !important;
        margin: 0 !important;
        padding: 4px !important;
        box-sizing: border-box !important;
        position: relative !important;
      }

      /* แถวเนื้อหาหลักแบบ 2 คอลัมน์ (ซ้ายกรอบตัวละคร / ขวาข้อมูล HP, EXP, ปุ่ม) */
      #addonRpgCompanionBox .addon77_main_row {
        display: flex !important;
        flex-direction: row !important;
        align-items: stretch !important;
        gap: 12px !important;
        width: 100% !important;
        max-width: 100% !important;
        box-sizing: border-box !important;
      }

      /* คอลัมน์ขวา */
      #addonRpgCompanionBox .addon77_right_col {
        flex: 1 1 auto !important;
        min-width: 0 !important;
        max-width: 100% !important;
        display: flex !important;
        flex-direction: column !important;
        justify-content: space-between !important;
        box-sizing: border-box !important;
      }

      /* ซ่อน img ตัวเก่าใน .rpg-sprite-stage และแสดงเฉพาะ #addon76_clean_sprite_img ด้วยสีสดเต็ม 100% */
      #addonRpgCompanionBox .rpg-sprite-stage img:not(#addon76_clean_sprite_img) {
        display: none !important;
        opacity: 0 !important;
        visibility: hidden !important;
        pointer-events: none !important;
      }

      #addonRpgCompanionBox .rpg-sprite-stage #addon76_clean_sprite_img {
        width: 96px !important;
        height: 116px !important;
        max-width: 96px !important;
        max-height: 116px !important;
        object-fit: contain !important;
        object-position: center center !important;
        image-rendering: pixelated !important;
        image-rendering: crisp-edges !important;
        filter: none !important;
        opacity: 1 !important;
        mix-blend-mode: normal !important;
        animation: none !important;
        transition: none !important;
        transform: none !important;
        display: block !important;
        visibility: visible !important;
        margin: auto !important;
      }
    `;
    document.head.appendChild(style);
  }

  function addon77_getCurrentGender() {
    const settingsSelect = document.getElementById('addon69_settings_gender_select');
    if (settingsSelect && (settingsSelect.value === 'female' || settingsSelect.value === 'male')) {
      return settingsSelect.value;
    }

    const activeUser =
      (typeof currentUser !== 'undefined' && currentUser) || window.currentUser || null;
    if (activeUser) {
      if (activeUser.gender === 'female') return 'female';
      if (activeUser.gender === 'male') return 'male';
      if (
        typeof activeUser.rpgSprite === 'string' &&
        activeUser.rpgSprite.includes('1000012894')
      ) {
        return 'female';
      }
    }

    return 'male';
  }

  function addon77_isDashboardVisible() {
    const dashboardSec =
      document.getElementById('sec-dashboard') || document.getElementById('sec-today');
    if (!dashboardSec) return false;
    if (dashboardSec.classList.contains('hidden')) return false;
    const inlineDisplay = (dashboardSec.style && dashboardSec.style.display) || '';
    if (inlineDisplay.toLowerCase() === 'none') return false;
    return dashboardSec.offsetParent !== null;
  }

  function addon77_mountAfterProfileCard() {
    const box = document.getElementById('addonRpgCompanionBox');
    if (!box) return null;

    const profHpFill = document.getElementById('profHpFill');
    if (profHpFill) {
      let profileCard = profHpFill.parentElement;
      while (
        profileCard &&
        profileCard.parentElement &&
        profileCard.parentElement !== document.body &&
        !profileCard.classList.contains('card') &&
        !profileCard.classList.contains('profile-card') &&
        !profileCard.id.toLowerCase().includes('profile')
      ) {
        profileCard = profileCard.parentElement;
      }

      if (profileCard && profileCard.parentNode && profileCard !== box) {
        if (profileCard.nextElementSibling !== box) {
          profileCard.insertAdjacentElement('afterend', box);
        }
        return box;
      }
    }

    const welcomeHeader = document.getElementById('cozy_welcome_header');
    if (welcomeHeader && welcomeHeader.parentNode) {
      if (welcomeHeader.previousElementSibling !== box) {
        welcomeHeader.parentNode.insertBefore(box, welcomeHeader);
      }
    }

    return box;
  }

  function addon77_enforceTwoColumnStructure(box) {
    if (!box) return;
    const stage = box.querySelector('.rpg-sprite-stage');
    if (!stage) return;

    const row = stage.parentElement;
    if (!row || row === box) return;

    if (!row.classList.contains('addon77_main_row')) {
      row.classList.add('addon77_main_row');
    }

    const siblings = Array.from(row.children).filter((el) => el !== stage);
    if (siblings.length === 1) {
      siblings[0].classList.add('addon77_right_col');
    } else if (siblings.length > 1) {
      const rightCol = document.createElement('div');
      rightCol.className = 'addon77_right_col';
      siblings.forEach((el) => rightCol.appendChild(el));
      row.appendChild(rightCol);
    }
  }

  function addon77_syncCompanionUI(forceGender) {
    addon77_injectStyles();
    const box = addon77_mountAfterProfileCard();
    if (!box) return;

    const isDashOpen = addon77_isDashboardVisible();
    if (!isDashOpen) {
      box.style.setProperty('display', 'none', 'important');
      return;
    }

    box.style.setProperty('display', 'block', 'important');
    addon77_enforceTwoColumnStructure(box);

    const stage = box.querySelector('.rpg-sprite-stage');
    if (!stage) return;

    let spriteImg = document.getElementById('addon76_clean_sprite_img');
    if (!spriteImg) {
      spriteImg = document.createElement('img');
      spriteImg.id = 'addon76_clean_sprite_img';
      spriteImg.alt = 'RPG Companion';
      stage.appendChild(spriteImg);
    } else if (spriteImg.parentElement !== stage) {
      stage.appendChild(spriteImg);
    }

    const gender =
      forceGender === 'female' || forceGender === 'male'
        ? forceGender
        : addon77_getCurrentGender();
    const targetSrc = gender === 'female' ? ADDON77_SPRITE_FEMALE : ADDON77_SPRITE_MALE;

    // ใช้ URL ต้นฉบับโดยตรง (ไม่ผ่าน Canvas Flood-Fill) และอัปเดตเฉพาะเมื่อค่าเปลี่ยนจริง
    if (
      addon77_lastGender !== gender ||
      addon77_lastSrc !== targetSrc ||
      spriteImg.getAttribute('src') !== targetSrc
    ) {
      spriteImg.setAttribute('src', targetSrc);
      addon77_lastGender = gender;
      addon77_lastSrc = targetSrc;
    }
  }

  function addon77_bindSettingsGenderSelect() {
    const settingsSelect = document.getElementById('addon69_settings_gender_select');
    if (!settingsSelect || settingsSelect.dataset.addon77Bound === '1') return;

    settingsSelect.dataset.addon77Bound = '1';
    settingsSelect.addEventListener('change', () => {
      const nextGender = settingsSelect.value === 'female' ? 'female' : 'male';
      const activeUser =
        (typeof currentUser !== 'undefined' && currentUser) || window.currentUser || null;
      if (activeUser && typeof activeUser === 'object') {
        activeUser.gender = nextGender;
        activeUser.rpgSprite =
          nextGender === 'female' ? ADDON77_SPRITE_FEMALE : ADDON77_SPRITE_MALE;
        if (typeof saveCurrentUser === 'function') {
          saveCurrentUser();
        } else if (typeof window.saveCurrentUser === 'function') {
          window.saveCurrentUser();
        }
      }
      addon77_syncCompanionUI(nextGender);
    });
  }

  // Non-destructive Wrap window.renderRpgCompanionBox
  if (typeof window.renderRpgCompanionBox === 'function') {
    const addon77_prevRenderRpg = window.renderRpgCompanionBox;
    window.renderRpgCompanionBox = function () {
      const res = addon77_prevRenderRpg.apply(this, arguments);
      addon77_syncCompanionUI();
      return res;
    };
  }

  // Non-destructive Wrap window.bootApp
  if (typeof window.bootApp === 'function') {
    const addon77_prevBootApp = window.bootApp;
    window.bootApp = function () {
      const res = addon77_prevBootApp.apply(this, arguments);
      setTimeout(() => {
        addon77_bindSettingsGenderSelect();
        addon77_syncCompanionUI();
      }, 60);
      return res;
    };
  }

  // ซิงค์ตำแหน่งและการแสดงผลเฉพาะหน้า Dashboard แบบเบาๆ (ห้ามใช้ MutationObserver บน document.body)
  function addon77_startSyncLoop() {
    if (addon77_syncTimer) return;
    addon77_syncTimer = setInterval(() => {
      addon77_bindSettingsGenderSelect();
      addon77_syncCompanionUI();
    }, 300);
  }

  addon77_injectStyles();
  addon77_startSyncLoop();
  setTimeout(() => {
    addon77_bindSettingsGenderSelect();
    addon77_syncCompanionUI();
  }, 80);
})();
/* === 78. STOP DUAL-TIMER CONFLICT, LOCK COMPANION POSITION & ZERO-FLICKER === */
(function initAddon78() {
  const ADDON78_STYLE_ID = 'addon78_zero_flicker_styles';
  const ADDON78_SPRITE_ID = 'addon78_final_sprite';
  const ADDON78_MALE_URL = 'https://i.ibb.co/LXJQcF1y/file-00000000aaec8211ae6d59fbafaaaba4.png';
  const ADDON78_FEMALE_URL = 'https://i.ibb.co/Z63jWtJy/1000012894.png';

  let addon78_timerId = null;
  let addon78_lastGender = null;

  /* --- 1. ยกเลิก Timer เก่าที่รันซ้ำซ้อนจากส่วนที่ 76 และ 77 ทันที --- */
  function addon78_clearConflictingTimers() {
    if (window._addon76Interval) {
      clearInterval(window._addon76Interval);
      window._addon76Interval = null;
    }
    if (window._addon77Interval) {
      clearInterval(window._addon77Interval);
      window._addon77Interval = null;
    }
    if (window.addon76_timer) {
      clearInterval(window.addon76_timer);
      window.addon76_timer = null;
    }
    if (window.addon77_timer) {
      clearInterval(window.addon77_timer);
      window.addon77_timer = null;
    }

    // ล้าง interval IDs ล่าสุดที่อาจถูกสร้างจากส่วนที่ 76-77 แบบไม่เก็บตัวแปร Global
    const addon78_probeId = setInterval(function () {}, 999999);
    clearInterval(addon78_probeId);
    for (let addon78_i = Math.max(1, addon78_probeId - 12); addon78_i < addon78_probeId; addon78_i++) {
      if (addon78_i !== addon78_timerId) {
        clearInterval(addon78_i);
      }
    }
  }

  /* --- 2. ตรวจสอบเพศปัจจุบันของผู้ใช้ --- */
  function addon78_getCurrentGender() {
    try {
      const addon78_select = document.getElementById('addon69_settings_gender_select');
      if (addon78_select && addon78_select.value) {
        return String(addon78_select.value).trim().toLowerCase() === 'female' ? 'female' : 'male';
      }
    } catch (e) {}

    try {
      const addon78_user =
        (typeof currentUser !== 'undefined' && currentUser) || window.currentUser || null;
      if (addon78_user) {
        const addon78_raw =
          addon78_user.gender ||
          addon78_user.sex ||
          (addon78_user.bioData && addon78_user.bioData.gender) ||
          (addon78_user.settings && addon78_user.settings.gender) ||
          '';
        if (String(addon78_raw).trim().toLowerCase() === 'female') return 'female';
        if (String(addon78_raw).trim().toLowerCase() === 'male') return 'male';
      }
    } catch (e) {}

    try {
      const addon78_ls = localStorage.getItem('addon69_companion_gender');
      if (addon78_ls && String(addon78_ls).trim().toLowerCase() === 'female') return 'female';
    } catch (e) {}

    return 'male';
  }

  /* --- 3. ฉีด CSS บังคับขนาดเวที รูปภาพเดียว 100% ไม่กระพริบ และล็อกความสูงกล่องคำพูด --- */
  function addon78_injectStyles() {
    if (document.getElementById(ADDON78_STYLE_ID)) return;
    const addon78_style = document.createElement('style');
    addon78_style.id = ADDON78_STYLE_ID;
    addon78_style.textContent = `
      /* ล็อกเวทีตัวละครไม่ให้ขยับหรือยืดหด */
      #addonRpgCompanionBox .rpg-sprite-stage {
        width: 104px !important;
        min-width: 104px !important;
        max-width: 104px !important;
        height: 126px !important;
        min-height: 126px !important;
        max-height: 126px !important;
        flex: 0 0 104px !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        background: #0B111E !important;
        border-radius: 14px !important;
        border: 1px solid rgba(255,255,255,0.12) !important;
        overflow: hidden !important;
        margin: 0 !important;
        padding: 4px !important;
        box-sizing: border-box !important;
      }

      /* ซ่อนรูปภาพตัวอื่นๆ ทั้งหมดจากส่วนที่ 76/77/เดิม เพื่อหยุดการซ้อนทับและกระพริบ 100% */
      #addonRpgCompanionBox .rpg-sprite-stage img:not(#${ADDON78_SPRITE_ID}),
      #addon76_clean_sprite_img {
        display: none !important;
        opacity: 0 !important;
        visibility: hidden !important;
        width: 0 !important;
        height: 0 !important;
        position: absolute !important;
        pointer-events: none !important;
      }

      /* แสดงเฉพาะรูปภาพหลักตัวเดียวของส่วนที่ 78 (สีสด 100% ไม่ผ่าน Canvas) */
      #${ADDON78_SPRITE_ID} {
        width: 96px !important;
        height: 116px !important;
        max-width: 96px !important;
        max-height: 116px !important;
        object-fit: contain !important;
        object-position: center center !important;
        image-rendering: pixelated !important;
        filter: none !important;
        opacity: 1 !important;
        visibility: visible !important;
        animation: none !important;
        transition: none !important;
        transform: none !important;
        display: block !important;
        margin: auto !important;
        position: static !important;
      }

      /* ล็อกความสูงขั้นต่ำของกล่องคำพูดตัวละครด้านล่างไม่ให้กระโดดขึ้น-ลงเวลาเปลี่ยนประโยค */
      #addonRpgCompanionBox .rpg-quote-box,
      #addonRpgCompanionBox .rpg-companion-quote,
      #addonRpgCompanionBox [id*="Quote"],
      #addonRpgCompanionBox [class*="quote"] {
        min-height: 44px !important;
        display: flex !important;
        align-items: center !important;
        box-sizing: border-box !important;
      }

      /* ซ่อนกล่องตัวละครเมื่อไม่อยู่ในแท็บ Dashboard/Today */
      #addonRpgCompanionBox.addon78_hidden_tab {
        display: none !important;
      }
    `;
    document.head.appendChild(addon78_style);
  }

  /* --- 4. ตรวจสอบว่าแท็บ Dashboard (#sec-dashboard หรือ #sec-today) เปิดอยู่หรือไม่ --- */
  function addon78_isDashboardTabActive() {
    const addon78_dash =
      document.getElementById('sec-dashboard') || document.getElementById('sec-today');
    if (!addon78_dash) return true;

    const addon78_inlineDisplay = addon78_dash.style.display;
    if (addon78_inlineDisplay === 'none') return false;
    if (addon78_dash.classList.contains('hidden')) return false;

    const addon78_computed = window.getComputedStyle(addon78_dash).display;
    return addon78_computed !== 'none';
  }

  /* --- 5. ล็อกตำแหน่งกล่องตัวละครให้อยู่ใต้กล่องโปรไฟล์หลัก (#profHpFill) เสมอ --- */
  function addon78_lockCompanionPositionAndVisibility() {
    const addon78_box = document.getElementById('addonRpgCompanionBox');
    if (!addon78_box) return;

    const addon78_isDash = addon78_isDashboardTabActive();
    if (!addon78_isDash) {
      addon78_box.classList.add('addon78_hidden_tab');
      addon78_box.style.setProperty('display', 'none', 'important');
      return;
    }

    addon78_box.classList.remove('addon78_hidden_tab');
    addon78_box.style.removeProperty('display');

    const addon78_profHp = document.getElementById('profHpFill');
    const addon78_profileCard = addon78_profHp
      ? addon78_profHp.closest('.card') || addon78_profHp.parentElement
      : null;

    if (addon78_profileCard && addon78_profileCard.parentNode) {
      if (addon78_profileCard.nextElementSibling !== addon78_box) {
        addon78_profileCard.insertAdjacentElement('afterend', addon78_box);
      }
    }
  }

  /* --- 6. อัปเดต #addon78_final_sprite เฉพาะเมื่อค่า src ไม่ตรงกับเพศปัจจุบัน --- */
  function addon78_syncSpriteImage(forceGender) {
    const addon78_box = document.getElementById('addonRpgCompanionBox');
    if (!addon78_box) return;

    const addon78_stage = addon78_box.querySelector('.rpg-sprite-stage');
    if (!addon78_stage) return;

    const addon78_gender = forceGender || addon78_getCurrentGender();
    const addon78_targetUrl =
      addon78_gender === 'female' ? ADDON78_FEMALE_URL : ADDON78_MALE_URL;

    let addon78_img = document.getElementById(ADDON78_SPRITE_ID);
    if (!addon78_img) {
      addon78_img = document.createElement('img');
      addon78_img.id = ADDON78_SPRITE_ID;
      addon78_img.alt = 'Companion Character';
      addon78_img.decoding = 'async';
      addon78_stage.appendChild(addon78_img);
    } else if (addon78_img.parentNode !== addon78_stage) {
      addon78_stage.appendChild(addon78_img);
    }

    // เขียนทับ src เฉพาะเมื่อไม่ตรงกับเพศปัจจุบันเท่านั้น เพื่อหยุดการกระพริบ 100%
    if (addon78_img.getAttribute('src') !== addon78_targetUrl) {
      addon78_img.setAttribute('src', addon78_targetUrl);
    }
    addon78_lastGender = addon78_gender;

    // ล็อกความสูงขั้นต่ำให้กล่องคำพูดด้านล่าง (กรณีไม่มีคลาสตรงตาม Selector)
    const addon78_lastChild = addon78_box.lastElementChild;
    if (
      addon78_lastChild &&
      !addon78_lastChild.contains(addon78_stage) &&
      addon78_lastChild.style.minHeight !== '44px'
    ) {
      addon78_lastChild.style.minHeight = '44px';
    }
  }

  /* --- 7. เชื่อมต่อกับการเปลี่ยนเพศในหน้า Settings (#addon69_settings_gender_select) --- */
  function addon78_bindGenderSelectListener() {
    const addon78_select = document.getElementById('addon69_settings_gender_select');
    if (!addon78_select || addon78_select.dataset.addon78Bound === '1') return;
    addon78_select.dataset.addon78Bound = '1';

    addon78_select.addEventListener('change', function () {
      const addon78_newGender =
        String(addon78_select.value || '').trim().toLowerCase() === 'female' ? 'female' : 'male';
      addon78_syncSpriteImage(addon78_newGender);
    });
  }

  /* --- 8. วงรอบควบคุมหลักเพียงตัวเดียวของส่วนที่ 78 --- */
  function addon78_tick() {
    addon78_injectStyles();
    addon78_lockCompanionPositionAndVisibility();
    addon78_syncSpriteImage();
    addon78_bindGenderSelectListener();
  }

  function addon78_startSingleController() {
    addon78_clearConflictingTimers();
    addon78_tick();

    if (addon78_timerId) clearInterval(addon78_timerId);
    addon78_timerId = setInterval(addon78_tick, 450);
  }

  /* --- 9. Non-destructive Wrap สำหรับ window.bootApp และ window.renderRpgCompanionBox --- */
  const addon78_prevBootApp = window.bootApp;
  window.bootApp = function () {
    const addon78_res =
      typeof addon78_prevBootApp === 'function'
        ? addon78_prevBootApp.apply(this, arguments)
        : undefined;
    setTimeout(addon78_startSingleController, 80);
    return addon78_res;
  };

  const addon78_prevRenderRpgCompanionBox = window.renderRpgCompanionBox;
  window.renderRpgCompanionBox = function () {
    const addon78_res =
      typeof addon78_prevRenderRpgCompanionBox === 'function'
        ? addon78_prevRenderRpgCompanionBox.apply(this, arguments)
        : undefined;
    addon78_tick();
    return addon78_res;
  };

  const addon78_prevShowSection = window.showSection;
  window.showSection = function () {
    const addon78_res =
      typeof addon78_prevShowSection === 'function'
        ? addon78_prevShowSection.apply(this, arguments)
        : undefined;
    setTimeout(addon78_lockCompanionPositionAndVisibility, 20);
    return addon78_res;
  };

  // เริ่มทำงานทันทีเมื่อโหลดสคริปต์
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addon78_startSingleController);
  } else {
    addon78_startSingleController();
  }
})();
/* === 79. ELIMINATE ALL BOX & SPRITE FLICKERING (ATOMIC RENDER LOCK) === */
(function initAddon79() {
  const ADDON79_STYLE_ID = 'addon79_atomic_render_lock_styles';
  const ADDON79_SPRITE_ID = 'addon79_sprite';
  const ADDON79_MALE_URL = 'https://i.ibb.co/LXJQcF1y/file-00000000aaec8211ae6d59fbafaaaba4.png';
  const ADDON79_FEMALE_URL = 'https://i.ibb.co/Z63jWtJy/1000012894.png';

  let addon79_monitorTimer = null;

  /* --- 1. Preload รูปภาพทั้ง 2 เพศไว้ใน Memory ทันที --- */
  const addon79_preloadMale = new Image();
  addon79_preloadMale.decoding = 'async';
  addon79_preloadMale.src = ADDON79_MALE_URL;

  const addon79_preloadFemale = new Image();
  addon79_preloadFemale.decoding = 'async';
  addon79_preloadFemale.src = ADDON79_FEMALE_URL;

  /* --- 2. ตรวจสอบเพศปัจจุบันของผู้ใช้ --- */
  function addon79_getCurrentGender() {
    try {
      const addon79_select = document.getElementById('addon69_settings_gender_select');
      if (addon79_select && addon79_select.value) {
        return String(addon79_select.value).trim().toLowerCase() === 'female' ? 'female' : 'male';
      }
    } catch (e) {}

    try {
      const addon79_user =
        (typeof currentUser !== 'undefined' && currentUser) || window.currentUser || null;
      if (addon79_user) {
        const addon79_raw =
          addon79_user.gender ||
          addon79_user.sex ||
          (addon79_user.bioData && addon79_user.bioData.gender) ||
          (addon79_user.settings && addon79_user.settings.gender) ||
          '';
        if (String(addon79_raw).trim().toLowerCase() === 'female') return 'female';
        if (String(addon79_raw).trim().toLowerCase() === 'male') return 'male';
      }
    } catch (e) {}

    try {
      const addon79_ls = localStorage.getItem('addon69_companion_gender');
      if (addon79_ls && String(addon79_ls).trim().toLowerCase() === 'female') return 'female';
    } catch (e) {}

    return 'male';
  }

  /* --- 3. ฉีด CSS ความสำคัญสูงสุดเพื่อหยุดการซ่อน-แสดงและล็อกเวทีตัวละคร --- */
  function addon79_injectStyles() {
    if (document.getElementById(ADDON79_STYLE_ID)) return;
    const addon79_style = document.createElement('style');
    addon79_style.id = ADDON79_STYLE_ID;
    addon79_style.textContent = `
      /* บังคับแสดงกล่องตัวละครเมื่ออยู่ใน #sec-dashboard เสมอ ตัดวงจรการซ่อนของส่วนที่ 76-78 */
      html body #sec-dashboard #addonRpgCompanionBox,
      html body #sec-dashboard #addonRpgCompanionBox.addon78_hidden_tab {
        display: block !important;
        visibility: visible !important;
        opacity: 1 !important;
      }

      /* ล็อกเวทีตัวละคร 2 คอลัมน์ซ้ายคงที่ */
      html body #sec-dashboard #addonRpgCompanionBox .rpg-sprite-stage {
        width: 104px !important;
        min-width: 104px !important;
        max-width: 104px !important;
        height: 126px !important;
        min-height: 126px !important;
        max-height: 126px !important;
        flex: 0 0 104px !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        background: #0B111E !important;
        border-radius: 14px !important;
        border: 1px solid rgba(255,255,255,0.12) !important;
        overflow: hidden !important;
        margin: 0 !important;
        padding: 4px !important;
        box-sizing: border-box !important;
      }

      /* ซ่อนรูปภาพตัวอื่นทั้งหมดในเวที */
      html body #sec-dashboard #addonRpgCompanionBox .rpg-sprite-stage img:not(#${ADDON79_SPRITE_ID}),
      #addon76_clean_sprite_img,
      #addon78_final_sprite {
        display: none !important;
        opacity: 0 !important;
        visibility: hidden !important;
        width: 0 !important;
        height: 0 !important;
        position: absolute !important;
        pointer-events: none !important;
      }

      /* รูปตัวละครหลักของส่วนที่ 79 คมชัด สีสด 100% นิ่งสนิท */
      html body #sec-dashboard #addonRpgCompanionBox .rpg-sprite-stage #${ADDON79_SPRITE_ID},
      #${ADDON79_SPRITE_ID} {
        width: 96px !important;
        height: 116px !important;
        max-width: 96px !important;
        max-height: 116px !important;
        object-fit: contain !important;
        object-position: center center !important;
        image-rendering: pixelated !important;
        filter: none !important;
        opacity: 1 !important;
        visibility: visible !important;
        animation: none !important;
        transition: none !important;
        transform: none !important;
        display: block !important;
        margin: auto !important;
        position: static !important;
      }

      /* ล็อกความสูงขั้นต่ำของกล่องคำพูดด้านล่างไม่ให้กระโดด */
      html body #sec-dashboard #addonRpgCompanionBox .rpg-quote-box,
      html body #sec-dashboard #addonRpgCompanionBox .rpg-companion-quote,
      html body #sec-dashboard #addonRpgCompanionBox [id*="Quote"],
      html body #sec-dashboard #addonRpgCompanionBox [class*="quote"] {
        min-height: 44px !important;
        display: flex !important;
        align-items: center !important;
        box-sizing: border-box !important;
      }
    `;
    document.head.appendChild(addon79_style);
  }

  /* --- 4. ย้าย #addonRpgCompanionBox เข้าไปไว้บนสุดของ #sec-dashboard (เหนือ #cozy_welcome_header) --- */
  function addon79_anchorBoxInsideDashboard() {
    const addon79_dash = document.getElementById('sec-dashboard');
    const addon79_box = document.getElementById('addonRpgCompanionBox');
    if (!addon79_dash || !addon79_box) return;

    addon79_box.classList.remove('addon78_hidden_tab');

    const addon79_welcome = document.getElementById('cozy_welcome_header');
    if (addon79_welcome && addon79_welcome.parentNode === addon79_dash) {
      if (addon79_box.parentNode !== addon79_dash || addon79_box.nextElementSibling !== addon79_welcome) {
        addon79_dash.insertBefore(addon79_box, addon79_welcome);
      }
    } else if (addon79_box.parentNode !== addon79_dash || addon79_dash.firstElementChild !== addon79_box) {
      addon79_dash.insertBefore(addon79_box, addon79_dash.firstChild);
    }

    if (addon79_box.style.display === 'none') {
      addon79_box.style.removeProperty('display');
    }
  }

  /* --- 5. เสียบ <img id="addon79_sprite"> แบบ Synchronous ทันที (Zero-Gap Atomic Render) --- */
  function addon79_injectSpriteImmediately(forceGender) {
    const addon79_box = document.getElementById('addonRpgCompanionBox');
    if (!addon79_box) return;

    const addon79_stage = addon79_box.querySelector('.rpg-sprite-stage');
    if (!addon79_stage) return;

    const addon79_gender = forceGender || addon79_getCurrentGender();
    const addon79_targetUrl =
      addon79_gender === 'female' ? ADDON79_FEMALE_URL : ADDON79_MALE_URL;

    let addon79_img = document.getElementById(ADDON79_SPRITE_ID);
    if (!addon79_img) {
      addon79_img = document.createElement('img');
      addon79_img.id = ADDON79_SPRITE_ID;
      addon79_img.alt = 'Companion Character';
      addon79_img.decoding = 'sync';
      addon79_img.setAttribute('src', addon79_targetUrl);
      addon79_stage.appendChild(addon79_img);
    } else {
      if (addon79_img.parentNode !== addon79_stage) {
        addon79_stage.appendChild(addon79_img);
      }
      if (addon79_img.getAttribute('src') !== addon79_targetUrl) {
        addon79_img.setAttribute('src', addon79_targetUrl);
      }
    }

    // ล็อกความสูงขั้นต่ำให้กล่องคำพูดด้านล่างกรณีไม่มีคลาสเฉพาะ
    const addon79_lastChild = addon79_box.lastElementChild;
    if (
      addon79_lastChild &&
      !addon79_lastChild.contains(addon79_stage) &&
      addon79_lastChild.style.minHeight !== '44px'
    ) {
      addon79_lastChild.style.minHeight = '44px';
    }
  }

  /* --- 6. ซิงก์ตำแหน่ง + รูปภาพแบบ Atomic --- */
  function addon79_atomicSync(forceGender) {
    addon79_injectStyles();
    addon79_anchorBoxInsideDashboard();
    addon79_injectSpriteImmediately(forceGender);
  }

  /* --- 7. เชื่อมต่อกับการเปลี่ยนเพศในหน้า Settings (#addon69_settings_gender_select) --- */
  function addon79_bindGenderSelect() {
    const addon79_select = document.getElementById('addon69_settings_gender_select');
    if (!addon79_select || addon79_select.dataset.addon79Bound === '1') return;
    addon79_select.dataset.addon79Bound = '1';

    addon79_select.addEventListener('change', function () {
      const addon79_newGender =
        String(addon79_select.value || '').trim().toLowerCase() === 'female' ? 'female' : 'male';
      addon79_atomicSync(addon79_newGender);
    });
  }

  /* --- 8. Non-destructive Wrap สำหรับ window.renderRpgCompanionBox (0ms Synchronous) --- */
  const addon79_prevRenderRpgCompanionBox = window.renderRpgCompanionBox;
  window.renderRpgCompanionBox = function () {
    const addon79_res =
      typeof addon79_prevRenderRpgCompanionBox === 'function'
        ? addon79_prevRenderRpgCompanionBox.apply(this, arguments)
        : undefined;
    // รันทันทีในบรรทัดถัดไป (0ms) ก่อน Browser Paint เพื่อไม่ให้รูปตัวละครหายแม้แต่เสี้ยววินาทีเดียว
    addon79_anchorBoxInsideDashboard();
    addon79_injectSpriteImmediately();
    return addon79_res;
  };

  /* --- 9. Non-destructive Wrap สำหรับ window.addon75_syncAuthUI, window.showSection และ window.bootApp --- */
  const addon79_prevSyncAuthUI = window.addon75_syncAuthUI;
  window.addon75_syncAuthUI = function () {
    const addon79_res =
      typeof addon79_prevSyncAuthUI === 'function'
        ? addon79_prevSyncAuthUI.apply(this, arguments)
        : undefined;
    addon79_atomicSync();
    return addon79_res;
  };

  const addon79_prevShowSection = window.showSection;
  window.showSection = function () {
    const addon79_res =
      typeof addon79_prevShowSection === 'function'
        ? addon79_prevShowSection.apply(this, arguments)
        : undefined;
    addon79_atomicSync();
    return addon79_res;
  };

  const addon79_prevBootApp = window.bootApp;
  window.bootApp = function () {
    const addon79_res =
      typeof addon79_prevBootApp === 'function'
        ? addon79_prevBootApp.apply(this, arguments)
        : undefined;
    addon79_atomicSync();
    setTimeout(addon79_atomicSync, 50);
    return addon79_res;
  };

  /* --- 10. เริ่มทำงานและคงตำแหน่งใน #sec-dashboard --- */
  function addon79_init() {
    addon79_atomicSync();
    addon79_bindGenderSelect();

    if (addon79_monitorTimer) clearInterval(addon79_monitorTimer);
    addon79_monitorTimer = setInterval(function () {
      addon79_anchorBoxInsideDashboard();
      addon79_injectSpriteImmediately();
      addon79_bindGenderSelect();
    }, 300);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addon79_init);
  } else {
    addon79_init();
  }
})();
/* === 80. LOCK COMPANION BOX POSITION AGAINST LEGACY DOM MOVERS === */
(function initAddon80() {
  const ADDON80_TARGET_ID = 'addonRpgCompanionBox';
  const ADDON80_STYLE_ID = 'addon80_position_lock_styles';

  if (typeof window.__addon80_allowMove === 'undefined') {
    window.__addon80_allowMove = false;
  }

  /* --- 1. ตรวจสอบว่าเป็น Element เป้าหมาย (#addonRpgCompanionBox) หรือไม่ --- */
  function addon80_isTargetBox(addon80_node) {
    return Boolean(
      addon80_node &&
      addon80_node.nodeType === 1 &&
      addon80_node.id === ADDON80_TARGET_ID
    );
  }

  /* --- 2. ห่อหุ้ม (Monkey-Patch) Element.prototype.insertBefore และ insertAdjacentElement --- */
  if (!Element.prototype.__addon80_domPatched) {
    Element.prototype.__addon80_domPatched = true;

    const addon80_origInsertBefore = Element.prototype.insertBefore;
    Element.prototype.insertBefore = function (addon80_newNode, addon80_referenceNode) {
      if (addon80_isTargetBox(addon80_newNode) && !window.__addon80_allowMove) {
        return addon80_newNode;
      }
      return addon80_origInsertBefore.call(this, addon80_newNode, addon80_referenceNode);
    };

    const addon80_origInsertAdjacentElement = Element.prototype.insertAdjacentElement;
    if (typeof addon80_origInsertAdjacentElement === 'function') {
      Element.prototype.insertAdjacentElement = function (addon80_position, addon80_element) {
        if (addon80_isTargetBox(addon80_element) && !window.__addon80_allowMove) {
          return addon80_element;
        }
        return addon80_origInsertAdjacentElement.call(this, addon80_position, addon80_element);
      };
    }
  }

  /* --- 3. ฉีด CSS ล็อกลำดับการแสดงผลให้ #addonRpgCompanionBox อยู่เหนือ #cozy_welcome_header เสมอ --- */
  function addon80_injectStyles() {
    if (document.getElementById(ADDON80_STYLE_ID)) return;
    const addon80_style = document.createElement('style');
    addon80_style.id = ADDON80_STYLE_ID;
    addon80_style.textContent = `
      html body #sec-dashboard #addonRpgCompanionBox,
      html body #sec-today #addonRpgCompanionBox {
        display: block !important;
        visibility: visible !important;
        opacity: 1 !important;
        order: -10 !important;
      }
    `;
    document.head.appendChild(addon80_style);
  }

  /* --- 4. จัดวางตำแหน่งที่ถูกต้องเพียงครั้งเดียวตอนเริ่มต้นด้วยธง __addon80_allowMove --- */
  function addon80_placeBoxOnce() {
    addon80_injectStyles();

    const addon80_dash =
      document.getElementById('sec-dashboard') || document.getElementById('sec-today');
    const addon80_box = document.getElementById(ADDON80_TARGET_ID);
    if (!addon80_dash || !addon80_box) return false;

    const addon80_welcome = document.getElementById('cozy_welcome_header');
    const addon80_alreadyFirst =
      addon80_box.parentNode === addon80_dash &&
      (addon80_welcome
        ? addon80_box.nextElementSibling === addon80_welcome
        : addon80_dash.firstElementChild === addon80_box);

    if (!addon80_alreadyFirst) {
      window.__addon80_allowMove = true;
      try {
        if (addon80_welcome && addon80_welcome.parentNode === addon80_dash) {
          addon80_dash.insertBefore(addon80_box, addon80_welcome);
        } else {
          addon80_dash.insertBefore(addon80_box, addon80_dash.firstChild);
        }
      } finally {
        window.__addon80_allowMove = false;
      }
    }

    addon80_box.classList.remove('addon78_hidden_tab');
    if (addon80_box.style.display === 'none') {
      addon80_box.style.removeProperty('display');
    }
    return true;
  }

  /* --- 5. Non-destructive Wrap เฉพาะตอน bootApp / renderRpgCompanionBox หากกล่องเพิ่งถูกสร้าง --- */
  const addon80_prevBootApp = window.bootApp;
  window.bootApp = function () {
    const addon80_res =
      typeof addon80_prevBootApp === 'function'
        ? addon80_prevBootApp.apply(this, arguments)
        : undefined;
    addon80_placeBoxOnce();
    return addon80_res;
  };

  const addon80_prevRenderRpgCompanionBox = window.renderRpgCompanionBox;
  window.renderRpgCompanionBox = function () {
    const addon80_res =
      typeof addon80_prevRenderRpgCompanionBox === 'function'
        ? addon80_prevRenderRpgCompanionBox.apply(this, arguments)
        : undefined;
    addon80_placeBoxOnce();
    return addon80_res;
  };

  /* --- 6. เรียกจัดวางครั้งแรกทันที (และเผื่อกรณี DOM ยังโหลดไม่เสร็จ) --- */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addon80_placeBoxOnce, { once: true });
  } else {
    addon80_placeBoxOnce();
  }
})();
/* === FIX BIO MODAL FREEZE (หยุดลูปตีกันระหว่างส่วนที่ 44, 47 และ 48) === */
(function fixBioModalFreeze() {
  // 1. ล้างปุ่มที่ค้างอยู่และป้องกันการสร้างซ้ำซ้อน
  const cleanupConflictButtons = () => {
    ['addon44BioWorkBtn', 'addon47BioWorkBtn'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.remove();
    });
  };

  // 2. ครอบทับ openBioModal ให้ทำงานแบบสะอาด ไม่กระตุ้น Observer วนลูป
  const _origOpenBio = window.openBioModal;
  window.openBioModal = function (...args) {
    cleanupConflictButtons();
    const res = typeof _origOpenBio === 'function' ? _origOpenBio.apply(this, args) : undefined;
    
    // ตรวจสอบให้แน่ใจว่าตัว Modal สามารถกดโต้ตอบได้ (ไม่โดน overlay บัง)
    const bioModal = document.getElementById('bioProfileModal');
    if (bioModal) {
      bioModal.style.pointerEvents = 'auto';
    }
    return res;
  };
})();
/* === 81. HOTFIX BIO MODAL FREEZE & RESTORE RPG COMPANION === */
(function initAddon81() {
  'use strict';

  if (window.__addon81_installed) return;
  window.__addon81_installed = true;

  const BIO_ID = 'bioProfileModal';
  const BOX_ID = 'addonRpgCompanionBox';
  const STYLE_ID = 'addon81_hotfix_styles';
  const BOX_BASE_CSS = 'width:100%;margin-bottom:12px;box-sizing:border-box;';
  const LEGACY_BIO_BTN_IDS = ['addon44BioWorkBtn', 'addon47BioWorkBtn'];
  /* ข้อความที่ส่วนที่ 47 ใช้ค้นหาปุ่มบันทึกไบโอ (ตัวจุดชนวนลูป 47 <-> 48) */
  const LEGACY_SAVE_TEXT_RE = /บันทึกข้อมูลไบโอ|Save Bio/;
  const ZWSP = '\u200B';

  /* ------------------------------------------------------------------
     0. Helpers
  ------------------------------------------------------------------ */
  function a81_user() {
    try {
      return (typeof currentUser !== 'undefined' && currentUser) || window.currentUser || null;
    } catch (e) {
      return null;
    }
  }

  function a81_isEn() {
    try {
      if (typeof window._forceAddonLang === 'string') {
        return window._forceAddonLang.toLowerCase() === 'en';
      }
      const u = a81_user();
      if (u && u.settings && u.settings.lang) return String(u.settings.lang).toLowerCase() === 'en';
    } catch (e) {}
    return false;
  }

  function a81_esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function a81_injectStyles() {
    if (document.getElementById(STYLE_ID) || !document.head) return;
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = `
      /* กล่องตัวละครคู่ใจ: แสดงเฉพาะหน้าหลัก */
      html body #${BOX_ID}.addon81_show,
      html body #sec-dashboard #${BOX_ID}.addon81_show,
      html body #sec-today #${BOX_ID}.addon81_show {
        display: block !important;
        visibility: visible !important;
        opacity: 1 !important;
        position: static !important;
        order: 0 !important;
      }
      html body #${BOX_ID}.addon81_hide {
        display: none !important;
      }

      /* หน้าไบโอ: ลื่นบน iOS Safari / Android */
      #${BIO_ID} input,
      #${BIO_ID} textarea {
        font-size: 16px;
        touch-action: manipulation;
        -webkit-user-select: text;
        user-select: text;
      }
      #${BIO_ID} button,
      #${BIO_ID} label {
        touch-action: manipulation;
        -webkit-tap-highlight-color: transparent;
      }
      #${BIO_ID} > div {
        overscroll-behavior: contain;
        -webkit-overflow-scrolling: touch;
      }
    `;
    document.head.appendChild(st);
  }

  /* ==================================================================
     PART A. แก้ปุ่ม "หน้าไบโอ" ค้าง (#bioProfileModal)

     สาเหตุจริง: ส่วนที่ 47 ฉีดปุ่ม #addon47BioWorkBtn ต่อท้ายปุ่ม "บันทึกข้อมูลไบโอ"
     ส่วนที่ 48 ลบปุ่มนั้นทิ้งทันที -> MutationObserver ของทั้งสองส่วนกระตุ้นกันเอง
     ไม่สิ้นสุด (microtask loop) จน main thread ค้างก่อน Modal จะถูกวาด
     วิธีแก้: ตัดตัวจุดชนวน (ข้อความปุ่มที่ 47 ค้นหา) โดยไม่แก้โค้ดเดิม
  ================================================================== */

  function a81_findSaveBtn(modal) {
    return (
      Array.from(modal.querySelectorAll('button')).find((b) =>
        (b.getAttribute('onclick') || '').indexOf('saveBioProfile') !== -1
      ) || null
    );
  }

  /* แก้ข้อความปุ่มบันทึกด้วยตัวอักษรความกว้างศูนย์ (มองไม่เห็น) ให้ส่วนที่ 47 หาไม่เจอ
     และลบปุ่มงานที่ส่วนที่ 44/47 อาจฉีดเข้ามาในหน้าไบโอ — เขียน DOM เฉพาะเมื่อจำเป็น */
  function a81_normalizeModal(modal) {
    LEGACY_BIO_BTN_IDS.forEach((id) => {
      modal.querySelectorAll('[id="' + id + '"]').forEach((el) => el.remove());
    });
    Array.from(modal.querySelectorAll('button')).forEach((b) => {
      const t = b.textContent || '';
      if (LEGACY_SAVE_TEXT_RE.test(t)) {
        b.textContent = a81_isEn() ? 'Save' + ZWSP + ' Bio Profile' : 'บันทึกข้อมูล' + ZWSP + 'ไบโอ';
      }
    });
  }

  /* กรณี points <= 0: ล็อกรูป/ไบโอตามกติกาเดิม แต่แสดงแบนเนอร์ในหน้าต่าง ไม่ใช้ alert บล็อกหน้าจอ */
  function a81_applyDangerState(modal) {
    const u = a81_user();
    const danger = !!u && (Number(u.points) || 0) <= 0;
    const saveBtn = a81_findSaveBtn(modal);
    const quote = modal.querySelector('#bioQuoteInput');
    const avatarInp = modal.querySelector('#avatarUploadInput');
    const avatarLabel = modal.querySelector('label[for="avatarUploadInput"]');
    const msg = a81_isEn()
      ? 'Cannot change avatar or bio motto until points are greater than 0.'
      : 'ไม่สามารถเปลี่ยนรูปหรือคำเตือนใจได้ จนกว่าแต้มจะกลับมามากกว่า 0';

    let banner = modal.querySelector('.addon-bio-penalty-lock-msg');
    if (danger) {
      if (!banner) {
        banner = document.createElement('div');
        banner.className = 'addon-bio-penalty-lock-msg';
        banner.style.cssText =
          'background:rgba(220,38,38,0.22);border:1px solid #ef4444;color:#fca5a5;font-size:12px;' +
          'font-weight:700;padding:9px 11px;border-radius:10px;margin-bottom:10px;line-height:1.4;';
        const form = quote && quote.closest('div[style*="flex-direction:column"]');
        if (form) form.insertBefore(banner, form.firstChild);
        else if (modal.firstElementChild) modal.firstElementChild.appendChild(banner);
      }
      if (banner && banner.textContent !== msg) banner.textContent = msg;
      if (quote) { quote.readOnly = true; quote.disabled = true; }
      if (avatarInp) avatarInp.disabled = true;
      if (avatarLabel) { avatarLabel.style.pointerEvents = 'none'; avatarLabel.style.opacity = '0.45'; }
      if (saveBtn) { saveBtn.disabled = true; saveBtn.style.opacity = '0.5'; }
    } else {
      if (banner) banner.remove();
      if (quote) { quote.readOnly = false; quote.disabled = false; }
      if (avatarInp) avatarInp.disabled = false;
      if (avatarLabel) { avatarLabel.style.pointerEvents = ''; avatarLabel.style.opacity = ''; }
      if (saveBtn) { saveBtn.disabled = false; saveBtn.style.opacity = ''; }
    }
  }

  /* บังคับให้ Modal แสดงเต็มจอและรับการแตะได้ (inline เท่านั้น เพื่อให้ปุ่ม "ปิด" ที่ตั้ง
     style.display='none' ยังปิดได้ปกติ) */
  function a81_forceModalVisible(modal) {
    const s = modal.style;
    s.setProperty('position', 'fixed', 'important');
    s.setProperty('top', '0', 'important');
    s.setProperty('right', '0', 'important');
    s.setProperty('bottom', '0', 'important');
    s.setProperty('left', '0', 'important');
    s.setProperty('align-items', 'center', 'important');
    s.setProperty('justify-content', 'center', 'important');
    s.setProperty('display', 'flex', 'important');
    s.setProperty('visibility', 'visible', 'important');
    s.setProperty('opacity', '1', 'important');
    s.setProperty('z-index', '10080', 'important');
    s.setProperty('pointer-events', 'auto', 'important');
  }

  /* Observer เฉพาะ Element #bioProfileModal เท่านั้น + Guard กันลูป */
  function a81_bindModal(modal) {
    if (modal.dataset.addon81Bound === '1') return;
    modal.dataset.addon81Bound = '1';

    modal.addEventListener('click', function (e) {
      if (e.target === modal) modal.style.display = 'none';
    });

    let guard = false;
    const mo = new MutationObserver(function () {
      if (guard) return;
      if (modal.style.display === 'none') return;
      guard = true;
      try {
        a81_normalizeModal(modal);
      } catch (err) {
        /* เงียบไว้ ไม่ให้กระทบหน้าจอ */
      } finally {
        mo.takeRecords();
        guard = false;
      }
    });
    mo.observe(modal, { childList: true, subtree: true, characterData: true });
  }

  /* ปิด alert แจ้งเตือนล็อกแต้ม <= 0 ที่ส่วนที่ 20 สั่งเด้งตอนเปิดหน้าไบโอ (เฉพาะช่วงเปิดเท่านั้น) */
  function a81_muteLockAlertBriefly(ms) {
    const orig = window.alert;
    if (typeof orig !== 'function' || orig.__addon81_muted) return;
    const muted = function (msg) {
      if (/ไม่สามารถเปลี่ยนรูปหรือคำเตือนใจได้|Cannot change avatar or bio motto/.test(String(msg || ''))) {
        return undefined;
      }
      return orig.apply(this, arguments);
    };
    muted.__addon81_muted = true;
    window.alert = muted;
    setTimeout(function () {
      if (window.alert === muted) window.alert = orig;
    }, ms);
  }

  /* Modal สำรอง เผื่อสายโซ่ฟังก์ชันเดิมพังจนไม่มีฟอร์ม (โครงสร้าง/ID เหมือนของเดิม) */
  function a81_renderFallbackModal() {
    const u = a81_user();
    if (!u) return null;
    let modal = document.getElementById(BIO_ID);
    if (!modal) {
      modal = document.createElement('div');
      modal.id = BIO_ID;
      modal.className = 'ios-full-modal';
      modal.style.cssText =
        'position:fixed;inset:0;background:rgba(2,6,23,0.92);z-index:10080;display:flex;align-items:center;justify-content:center;padding:16px;';
      document.body.appendChild(modal);
    }
    const bio = u.bioData || { quote: '', major: '', goal: '' };
    const en = a81_isEn();
    const initial = a81_esc((u.name || 'U')[0]);
    const avatar = u.avatar
      ? '<img id="bioAvatarPreview" src="' + a81_esc(u.avatar) + '" style="width:96px;height:96px;border-radius:50%;object-fit:cover;border:3px solid #10b981;">'
      : '<div id="bioAvatarPreview" style="width:96px;height:96px;border-radius:50%;background:#064e3b;border:3px solid #10b981;display:flex;align-items:center;justify-content:center;font-size:32px;font-weight:bold;color:#34d399;">' + initial + '</div>';
    const field = 'width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;color:#fff;padding:8px 10px;border-radius:8px;';
    const lbl = 'color:#94a3b8;font-size:11px;display:block;margin-bottom:4px;';

    modal.innerHTML =
      '<div style="background:#0f172a;border:1px solid #334155;border-radius:16px;width:100%;max-width:400px;padding:20px;color:#fff;position:relative;max-height:86dvh;overflow-y:auto;">' +
      '<button type="button" onclick="document.getElementById(\'' + BIO_ID + '\').style.display=\'none\'" style="position:absolute;top:14px;right:14px;background:#ef4444;color:#fff;border:none;border-radius:8px;padding:5px 10px;font-weight:bold;cursor:pointer;">' + (en ? 'Close' : 'ปิด') + '</button>' +
      '<div style="text-align:center;margin-bottom:16px;"><div style="position:relative;width:96px;height:96px;margin:0 auto 10px;">' + avatar +
      '<label for="avatarUploadInput" style="position:absolute;bottom:0;right:0;background:#10b981;color:#020617;font-size:11px;font-weight:bold;padding:4px 8px;border-radius:99px;cursor:pointer;">' + (en ? 'Change' : 'เปลี่ยนรูป') + '</label>' +
      '<input type="file" id="avatarUploadInput" accept="image/*" style="display:none;" onchange="handleAvatarUpload(event)"></div>' +
      '<h3 style="margin:0;font-size:18px;color:#fff;">' + a81_esc(u.name) + '</h3>' +
      '<div style="font-size:12px;color:#34d399;margin-top:2px;">' + a81_esc(u.points) + ' pts | HP: ' + a81_esc(u.hp) + '%</div></div>' +
      '<div style="display:flex;flex-direction:column;gap:10px;font-size:13px;">' +
      '<div><label style="' + lbl + '">' + (en ? 'Faculty / Major / Year' : 'คณะ / สาขา / ชั้นปี') + '</label><input id="bioMajorInput" type="text" value="' + a81_esc(bio.major) + '" style="' + field + '"></div>' +
      '<div><label style="' + lbl + '">' + (en ? 'Goal this term' : 'เป้าหมายเทอมนี้ (Goal)') + '</label><input id="bioGoalInput" type="text" value="' + a81_esc(bio.goal) + '" style="' + field + '"></div>' +
      '<div><label style="' + lbl + '">' + (en ? 'Bio / Motto' : 'ไบโอ / คติเตือนใจ (Bio)') + '</label><textarea id="bioQuoteInput" rows="2" style="' + field + 'resize:none;">' + a81_esc(bio.quote) + '</textarea></div>' +
      '<button type="button" onclick="saveBioProfile()" style="background:#10b981;color:#020617;font-weight:bold;border:none;padding:10px;border-radius:10px;cursor:pointer;margin-top:4px;">' + (en ? 'Save' : 'บันทึกข้อมูล') + ZWSP + (en ? ' Bio Profile' : 'ไบโอ') + '</button>' +
      '</div></div>';
    return modal;
  }

  const a81_prevOpenBioModal = window.openBioModal;
  let a81_opening = false; /* Non-reentrant guard */

  window.openBioModal = function () {
    if (a81_opening) return undefined;
    a81_opening = true;
    try {
      /* ล้างปุ่มที่ทำให้เกิดลูป ก่อนและหลังเรนเดอร์ */
      LEGACY_BIO_BTN_IDS.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.remove();
      });
      a81_muteLockAlertBriefly(300);

      if (typeof a81_prevOpenBioModal === 'function') {
        try {
          a81_prevOpenBioModal.apply(this, arguments);
        } catch (err) {
          console.warn('[addon81] openBioModal chain error:', err);
        }
      }

      let modal = document.getElementById(BIO_ID);
      if (!modal || !modal.querySelector('#bioMajorInput')) {
        modal = a81_renderFallbackModal();
      }
      if (!modal) return undefined;

      a81_normalizeModal(modal);
      a81_applyDangerState(modal);
      a81_forceModalVisible(modal);
      a81_bindModal(modal);
    } finally {
      a81_opening = false;
    }
    return undefined;
  };

  /* ==================================================================
     PART B. กู้คืนกล่องตัวละครคู่ใจ (#addonRpgCompanionBox)

     สาเหตุจริง: ส่วนที่ 80 บล็อก insertBefore/insertAdjacentElement ของกล่องนี้ตลอดเวลา
     ทำให้ renderRpgCompanionBox() ที่สร้างกล่องใหม่ใส่เข้า DOM ไม่ได้ (กล่องหาย) และ
     ส่วนที่ 78 (ใต้การ์ดโปรไฟล์) กับ 79/80 (บนสุดของแดชบอร์ด) ย้ายขัดกันเอง
     วิธีแก้: ใช้ธง __addon80_allowMove เฉพาะตอนที่ส่วนที่ 81 วางกล่องเอง (ไม่แตะ prototype)
     ผู้ย้ายเก่ายังถูกบล็อกอยู่ จึงไม่แย่งตำแหน่งกัน
  ================================================================== */

  function a81_dashSections() {
    return ['sec-dashboard', 'sec-today']
      .map((id) => document.getElementById(id))
      .filter(Boolean);
  }

  function a81_isDashboardActive() {
    const secs = a81_dashSections();
    if (!secs.length) return true;
    return secs.some((d) => {
      if (d.style.display === 'none') return false;
      if (d.classList.contains('hidden')) return false;
      try {
        return window.getComputedStyle(d).display !== 'none';
      } catch (e) {
        return true;
      }
    });
  }

  function a81_findAnchor() {
    const widget = document.getElementById('addonWidgetBox');
    if (widget && widget.parentNode) return widget;
    const header = document.getElementById('bioMiniHeader');
    if (header && header.parentNode) return header;
    return null;
  }

  /* วางกล่องไว้ใต้การ์ดโปรไฟล์ — ไม่ทำอะไรหากอยู่ถูกที่แล้ว (ไม่มีการย้ายซ้ำ) */
  function a81_placeBox(box) {
    const anchor = a81_findAnchor();
    if (!anchor) return false;
    if (box.parentNode === anchor.parentNode && anchor.nextElementSibling === box) return true;

    const prevFlag = window.__addon80_allowMove;
    window.__addon80_allowMove = true;
    try {
      anchor.parentNode.insertBefore(box, anchor.nextSibling);
    } finally {
      window.__addon80_allowMove = prevFlag;
    }
    return true;
  }

  function a81_syncBox() {
    const box = document.getElementById(BOX_ID);
    if (!box) return false;
    a81_injectStyles();
    a81_placeBox(box);

    if (a81_isDashboardActive()) {
      if (box.classList.contains('addon81_hide')) box.classList.remove('addon81_hide');
      if (box.classList.contains('addon78_hidden_tab')) box.classList.remove('addon78_hidden_tab');
      if (!box.classList.contains('addon81_show')) box.classList.add('addon81_show');
      if (box.style.getPropertyValue('display') === 'none') box.style.removeProperty('display');
      if (box.style.getPropertyValue('visibility') === 'hidden') box.style.removeProperty('visibility');
      if (box.style.getPropertyValue('opacity') === '0') box.style.removeProperty('opacity');
    } else {
      if (box.classList.contains('addon81_show')) box.classList.remove('addon81_show');
      if (!box.classList.contains('addon81_hide')) box.classList.add('addon81_hide');
    }
    return true;
  }

  /* สร้างกล่องเปล่าและวางให้ถูกที่ "ก่อน" renderRpgCompanionBox ของเดิมทำงาน
     ฟังก์ชันเดิมจะนำกล่องนี้ไปเติมเนื้อหา (รูป/HP/EXP/เลเวล/ฉายา/ชื่อพาร์ทเนอร์/คำพูด/ปุ่มเปลี่ยนตัวละคร) */
  function a81_ensureBox() {
    let box = document.getElementById(BOX_ID);
    if (box) return box;
    if (!a81_findAnchor()) return null;
    box = document.createElement('div');
    box.id = BOX_ID;
    box.style.cssText = BOX_BASE_CSS;
    a81_placeBox(box);
    return box;
  }

  const a81_prevRenderRpg = window.renderRpgCompanionBox;
  window.renderRpgCompanionBox = function () {
    try {
      if (a81_user()) a81_ensureBox();
    } catch (e) {}
    try {
      return typeof a81_prevRenderRpg === 'function' ? a81_prevRenderRpg.apply(this, arguments) : undefined;
    } finally {
      a81_syncBox();
    }
  };

  /* หากกล่องหายไปเลย ให้เรียกเรนเดอร์ใหม่ (จำกัดจำนวนครั้ง กันวนลูป) */
  let a81_missTries = 0;
  function a81_restoreIfMissing() {
    if (document.getElementById(BOX_ID)) {
      a81_missTries = 0;
      return;
    }
    if (!a81_user() || !a81_findAnchor() || a81_missTries >= 6) return;
    if (typeof window.renderRpgCompanionBox !== 'function') return;
    a81_missTries++;
    try {
      window.renderRpgCompanionBox();
    } catch (e) {
      console.warn('[addon81] renderRpgCompanionBox error:', e);
    }
  }

  function a81_tick() {
    a81_restoreIfMissing();
    a81_syncBox();
  }

  /* Hook แบบไม่ทำลายของเดิม: ซิงก์ทันที + ซ้ำอีกครั้งหลังตัวเก่าทำงานเสร็จ */
  ['showSection', 'bootApp', 'renderDashboard', 'renderAll'].forEach(function (name) {
    const prev = window[name];
    if (typeof prev !== 'function') return;
    window[name] = function () {
      if (name === 'bootApp') a81_missTries = 0;
      try {
        return prev.apply(this, arguments);
      } finally {
        a81_tick();
        setTimeout(a81_tick, 60);
      }
    };
  });

  /* ตัวควบคุมเดียว: ทำงานแบบ Idempotent (เขียน DOM เฉพาะเมื่อสถานะไม่ตรง) */
  if (window.__addon81_timer) clearInterval(window.__addon81_timer);
  window.__addon81_timer = setInterval(a81_tick, 800);

  /* ------------------------------------------------------------------
     เริ่มต้น
  ------------------------------------------------------------------ */
  function a81_init() {
    a81_injectStyles();
    LEGACY_BIO_BTN_IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.remove();
    });
    a81_tick();
    setTimeout(a81_tick, 300);
    setTimeout(a81_tick, 1200);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', a81_init, { once: true });
  } else {
    a81_init();
  }
})();

/* === 82. ADMIN DIRECT PUSH & PERSISTENT ALERT SYSTEM (APPEND-ONLY) === */
(function initAddon82() {
  'use strict';
  if (window.__addon82_loaded) return;
  window.__addon82_loaded = true;

  const addon82_MODAL_ID = 'addon62_user_manager_modal';
  const addon82_STYLE_ID = 'addon82_styles';
  const addon82_CARD_ID = 'addon82_card';
  const addon82_OVERLAY_ID = 'addon82_overlay';
  const addon82_SESSION_LS = 'addon82_session';
  const addon82_SHOWN_LS = 'addon82_shown_ids';
  const addon82_IDB_NAME = 'Addon82SessionVault';
  const addon82_IDB_STORE = 'session';
  const addon82_POLL_MS = 10000;
  const addon82_PERIODIC_TAG = 'addon82-alert-check';
  const addon82_SYNC_TAG = 'addon82-alert-sync';
  const addon82_QUERY = '?orderBy=%22%24key%22&limitToLast=20';

  const addon82_DEFAULT_TITLE = 'แจ้งเตือนจากแอดมิน';
  const addon82_PRESETS = [
    '🍚 ได้เวลากินข้าวแล้ว',
    '📚 อย่าลืมเข้าเรียน/เช็กชื่อ',
    '💧 พักดื่มน้ำหน่อย'
  ];

  /* ---------------- State (ทุกตัวแปรขึ้นต้น addon82_) ---------------- */
  let addon82_selectedKey = null;
  let addon82_draft = { title: addon82_DEFAULT_TITLE, message: '', priority: 'normal' };
  let addon82_sending = false;
  let addon82_statusText = '';
  let addon82_historyHtml = '';
  let addon82_historyKey = null;
  let addon82_polling = false;
  let addon82_queue = [];
  let addon82_showing = false;
  let addon82_lastSessionJson = '';
  let addon82_audioCtx = null;
  let addon82_sirenStop = null;
  let addon82_permAsked = false;
  const addon82_shownIds = new Set();

  try {
    JSON.parse(localStorage.getItem(addon82_SHOWN_LS) || '[]').forEach((id) => addon82_shownIds.add(id));
  } catch (e) {}

  /* ---------------- Helpers ---------------- */
  function addon82_esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function addon82_getUser() {
    try {
      if (typeof currentUser !== 'undefined' && currentUser) return currentUser;
    } catch (e) {}
    if (window.currentUser) return window.currentUser;
    return null;
  }

  function addon82_isAdmin() {
    const u = addon82_getUser();
    if (!u) return false;
    const uname = String(u.username || u.name || u.id || '').trim().toLowerCase();
    return Boolean(u.isAdmin || uname === 'admin1' || uname === 'adminnam');
  }

  function addon82_dbUrl() {
    try {
      if (typeof FIREBASE_DB_URL !== 'undefined' && FIREBASE_DB_URL) return String(FIREBASE_DB_URL).replace(/\/+$/, '');
    } catch (e) {}
    if (window.FIREBASE_DB_URL) return String(window.FIREBASE_DB_URL).replace(/\/+$/, '');
    return '';
  }

  function addon82_safeKey(str) {
    try {
      if (typeof safeCloudKey === 'function') return safeCloudKey(str);
    } catch (e) {}
    return encodeURIComponent(String(str || '').trim().toLowerCase()).replace(/\./g, '%2E');
  }

  function addon82_myKey() {
    const u = addon82_getUser();
    return u && u.id ? addon82_safeKey(u.id) : '';
  }

  function addon82_newAlertId() {
    return 'a82_' + String(Date.now()).padStart(13, '0') + '_' + Math.random().toString(36).slice(2, 7);
  }

  function addon82_fmtTime(ts) {
    try {
      return new Date(Number(ts) || 0).toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  }

  async function addon82_fetchJson(url, opts) {
    const res = await fetch(url, opts);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }

  /* ---------------- Styles ---------------- */
  function addon82_injectStyles() {
    if (document.getElementById(addon82_STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = addon82_STYLE_ID;
    st.textContent = `
      #${addon82_CARD_ID} { border:1px solid rgba(244,63,94,0.45); background:rgba(244,63,94,0.07); border-radius:14px; padding:14px; margin-bottom:12px; }
      #${addon82_CARD_ID} .a82_title { font-size:14px; font-weight:800; color:#fda4af; margin-bottom:10px; }
      #${addon82_CARD_ID} label { display:block; font-size:11.5px; color:#94a3b8; margin:8px 0 4px; }
      #${addon82_CARD_ID} input[type=text], #${addon82_CARD_ID} textarea {
        width:100%; font-size:16px; padding:11px 12px; border-radius:10px; border:1px solid #334155;
        background:#0b1220; color:#f8fafc; outline:none; font-family:inherit; -webkit-appearance:none; appearance:none;
      }
      #${addon82_CARD_ID} textarea { min-height:84px; resize:vertical; }
      #${addon82_CARD_ID} .a82_presets { display:flex; flex-wrap:wrap; gap:8px; margin-top:8px; }
      #${addon82_CARD_ID} .a82_chip { min-height:44px; padding:8px 12px; border-radius:999px; border:1px solid #334155; background:#1e293b; color:#e2e8f0; font-size:13px; font-weight:700; touch-action:manipulation; }
      #${addon82_CARD_ID} .a82_prio { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:4px; }
      #${addon82_CARD_ID} .a82_prio button { min-height:48px; padding:8px; border-radius:10px; border:1px solid #334155; background:#0b1220; color:#cbd5e1; font-size:12.5px; font-weight:700; line-height:1.3; touch-action:manipulation; }
      #${addon82_CARD_ID} .a82_prio button.on { border-color:#f43f5e; background:rgba(244,63,94,0.18); color:#fff; }
      #${addon82_CARD_ID} .a82_send { width:100%; min-height:50px; margin-top:12px; border:none; border-radius:12px; background:#e11d48; color:#fff; font-size:15px; font-weight:800; touch-action:manipulation; }
      #${addon82_CARD_ID} .a82_send:disabled { opacity:.55; }
      #${addon82_CARD_ID} .a82_status { font-size:12.5px; margin-top:8px; min-height:18px; color:#6ee7b7; }
      #${addon82_CARD_ID} .a82_hist_item { font-size:12px; color:#cbd5e1; padding:7px 9px; border-radius:8px; background:rgba(15,23,42,0.7); margin-top:6px; word-break:break-word; }
      #${addon82_OVERLAY_ID} { position:fixed; left:0; right:0; top:0; height:100dvh; z-index:2147483000; display:flex; justify-content:center;
        padding:calc(env(safe-area-inset-top, 0px) + 10px) 12px calc(env(safe-area-inset-bottom, 0px) + 10px); pointer-events:none; }
      #${addon82_OVERLAY_ID}.urgent { align-items:center; background:rgba(127,29,29,0.82); pointer-events:auto; animation:a82_pulse 1s ease-in-out infinite; }
      #${addon82_OVERLAY_ID}.normal { align-items:flex-start; }
      #${addon82_OVERLAY_ID} .a82_box { pointer-events:auto; width:100%; max-width:440px; background:#0f172a; border:1px solid #f43f5e; border-radius:16px; padding:16px; color:#f8fafc; box-shadow:0 12px 40px rgba(0,0,0,.55); }
      #${addon82_OVERLAY_ID}.urgent .a82_box { padding:22px 18px; text-align:center; border-width:2px; }
      #${addon82_OVERLAY_ID} .a82_box_t { font-size:13px; font-weight:800; color:#fbbf24; margin-bottom:6px; }
      #${addon82_OVERLAY_ID}.urgent .a82_box_t { font-size:16px; }
      #${addon82_OVERLAY_ID} .a82_box_m { font-size:16px; line-height:1.5; word-break:break-word; }
      #${addon82_OVERLAY_ID}.urgent .a82_box_m { font-size:20px; font-weight:800; }
      #${addon82_OVERLAY_ID} .a82_ack { width:100%; min-height:48px; margin-top:12px; border:none; border-radius:12px; background:#e11d48; color:#fff; font-size:15px; font-weight:800; touch-action:manipulation; }
      @keyframes a82_pulse { 0%,100% { background:rgba(127,29,29,0.82); } 50% { background:rgba(220,38,38,0.88); } }
    `;
    document.head.appendChild(st);
  }

  /* ======================================================================
     ฝั่งแอดมิน: การ์ดส่งแจ้งเตือนในหน้า Detail ของส่วนที่ 62
     ====================================================================== */
  function addon82_resolveSelectedKey(modal) {
    if (addon82_selectedKey) return addon82_selectedKey;
    const txt = modal.textContent || '';
    const m = txt.match(/User ID:\s*([^\s]+)/);
    return m ? addon82_safeKey(m[1]) : null;
  }

  function addon82_cardHtml() {
    const d = addon82_draft;
    return `
      <div class="a82_title">📣 ส่งข้อความแจ้งเตือนถึงผู้ใช้นี้ (Send Direct Alert)</div>
      <label for="addon82_title_inp">หัวข้อแจ้งเตือน</label>
      <input type="text" id="addon82_title_inp" maxlength="60" value="${addon82_esc(d.title)}" />
      <label for="addon82_msg_inp">ข้อความแจ้งเตือน</label>
      <textarea id="addon82_msg_inp" maxlength="300" placeholder="เช่น ได้เวลากินข้าวแล้ว!">${addon82_esc(d.message)}</textarea>
      <div class="a82_presets">
        ${addon82_PRESETS.map((p, i) => `<button type="button" class="a82_chip" data-a82-preset="${i}">${addon82_esc(p)}</button>`).join('')}
      </div>
      <label>ความสำคัญ</label>
      <div class="a82_prio">
        <button type="button" data-a82-prio="normal" class="${d.priority === 'normal' ? 'on' : ''}">ปกติ<br>(เสียงแจ้งเตือน + แบนเนอร์)</button>
        <button type="button" data-a82-prio="urgent" class="${d.priority === 'urgent' ? 'on' : ''}">ด่วนมาก<br>(ไซเรน/TTS + แบนเนอร์เต็มตา)</button>
      </div>
      <button type="button" class="a82_send" id="addon82_send_btn" ${addon82_sending ? 'disabled' : ''}>🚀 ส่งแจ้งเตือนทันที</button>
      <div class="a82_status" id="addon82_status">${addon82_esc(addon82_statusText)}</div>
      <label>ประวัติการส่งล่าสุด 3 รายการ</label>
      <div id="addon82_history">${addon82_historyHtml || '<div class="a82_hist_item">ยังไม่มีประวัติ</div>'}</div>
    `;
  }

  function addon82_bindCard(card, userKey) {
    const t = card.querySelector('#addon82_title_inp');
    const m = card.querySelector('#addon82_msg_inp');
    t.addEventListener('input', () => { addon82_draft.title = t.value; });
    m.addEventListener('input', () => { addon82_draft.message = m.value; });

    card.querySelectorAll('[data-a82-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-a82-preset'));
        m.value = addon82_PRESETS[idx] || '';
        addon82_draft.message = m.value;
      });
    });

    card.querySelectorAll('[data-a82-prio]').forEach((btn) => {
      btn.addEventListener('click', () => {
        addon82_draft.priority = btn.getAttribute('data-a82-prio') === 'urgent' ? 'urgent' : 'normal';
        card.querySelectorAll('[data-a82-prio]').forEach((b) => {
          b.classList.toggle('on', b.getAttribute('data-a82-prio') === addon82_draft.priority);
        });
      });
    });

    card.querySelector('#addon82_send_btn').addEventListener('click', () => addon82_sendAlert(userKey));
  }

  function addon82_ensureCard() {
    const modal = document.getElementById(addon82_MODAL_ID);
    if (!modal) { addon82_selectedKey = null; return; }
    const body = modal.querySelector('.addon62_scroll_body');
    const isDetail = !!modal.querySelector('#addon62_back_btn');
    const existing = document.getElementById(addon82_CARD_ID);
    if (!body || !isDetail || !addon82_isAdmin()) {
      if (existing && !isDetail) existing.remove();
      return;
    }
    const userKey = addon82_resolveSelectedKey(modal);
    if (!userKey) return;
    if (existing && existing.getAttribute('data-user-key') === userKey && body.contains(existing)) return;
    if (existing) existing.remove();

    addon82_injectStyles();
    const card = document.createElement('div');
    card.id = addon82_CARD_ID;
    card.setAttribute('data-user-key', userKey);
    card.innerHTML = addon82_cardHtml();
    const first = body.firstElementChild;
    if (first && first.nextSibling) body.insertBefore(card, first.nextSibling);
    else body.appendChild(card);
    addon82_bindCard(card, userKey);

    if (addon82_historyKey !== userKey) {
      addon82_historyKey = userKey;
      addon82_historyHtml = '';
      addon82_statusText = '';
    }
    addon82_loadHistory(userKey);
  }

  function addon82_setStatus(text, isErr) {
    addon82_statusText = text;
    const el = document.getElementById('addon82_status');
    if (el) {
      el.textContent = text;
      el.style.color = isErr ? '#fca5a5' : '#6ee7b7';
    }
  }

  async function addon82_loadHistory(userKey) {
    const url = addon82_dbUrl();
    if (!url) return;
    try {
      const data = await addon82_fetchJson(`${url}/adminAlerts/${userKey}.json?orderBy=%22%24key%22&limitToLast=3`);
      const list = Object.values(data || {}).filter((v) => v && typeof v === 'object')
        .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0)).slice(0, 3);
      addon82_historyHtml = list.map((a) => `
        <div class="a82_hist_item">
          ${a.priority === 'urgent' ? '🚨' : '🔔'} <b>${addon82_esc(a.title)}</b> — ${addon82_esc(a.message)}<br>
          <span style="color:#94a3b8;">${addon82_esc(addon82_fmtTime(a.createdAt))} • ${a.delivered === true ? '✅ ผู้ใช้ได้รับแล้ว' : '⏳ รอผู้ใช้รับ'}</span>
        </div>`).join('');
      const el = document.getElementById('addon82_history');
      if (el && addon82_historyKey === userKey) {
        el.innerHTML = addon82_historyHtml || '<div class="a82_hist_item">ยังไม่มีประวัติ</div>';
      }
    } catch (e) {
      console.warn('[addon82] loadHistory error:', e);
    }
  }

  async function addon82_sendAlert(userKey) {
    if (addon82_sending) return;
    const url = addon82_dbUrl();
    const title = String(addon82_draft.title || '').trim() || addon82_DEFAULT_TITLE;
    const message = String(addon82_draft.message || '').trim();
    if (!url) { addon82_setStatus('❌ ไม่พบ FIREBASE_DB_URL', true); return; }
    if (!message) { addon82_setStatus('⚠️ กรุณากรอกข้อความแจ้งเตือน', true); return; }

    addon82_sending = true;
    const btn = document.getElementById('addon82_send_btn');
    if (btn) btn.disabled = true;
    addon82_setStatus('กำลังส่ง...');

    const alertId = addon82_newAlertId();
    const adminUser = addon82_getUser() || {};
    const payload = {
      id: alertId,
      title: title,
      message: message,
      priority: addon82_draft.priority === 'urgent' ? 'urgent' : 'normal',
      createdAt: Date.now(),
      from: String(adminUser.displayName || adminUser.username || adminUser.id || 'admin'),
      delivered: false,
      notifiedSw: false
    };

    try {
      const res = await fetch(`${url}/adminAlerts/${userKey}/${alertId}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      addon82_setStatus('✅ ส่งแจ้งเตือนสำเร็จ (' + addon82_fmtTime(payload.createdAt) + ')');
      addon82_draft.message = '';
      const m = document.getElementById('addon82_msg_inp');
      if (m) m.value = '';
      await addon82_loadHistory(userKey);
    } catch (e) {
      addon82_setStatus('❌ ส่งไม่สำเร็จ: ' + (e.message || e), true);
    } finally {
      addon82_sending = false;
      const b2 = document.getElementById('addon82_send_btn');
      if (b2) b2.disabled = false;
    }
  }

  /* จับ userKey จากการแตะการ์ดผู้ใช้ในส่วนที่ 62 (capture, ไม่รบกวน handler เดิม) */
  document.addEventListener('click', function (ev) {
    try {
      const card = ev.target && ev.target.closest ? ev.target.closest('.addon62_user_card') : null;
      if (card) {
        const key = card.getAttribute('data-user-key');
        if (key) addon82_selectedKey = key;
      } else if (ev.target && ev.target.closest && ev.target.closest('#addon62_back_btn')) {
        addon82_selectedKey = null;
      }
    } catch (e) {}
  }, true);

  /* ======================================================================
     ฝั่งผู้ใช้: Session Vault (localStorage + IndexedDB)
     ====================================================================== */
  function addon82_idbOpen() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('no idb'));
      const req = indexedDB.open(addon82_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(addon82_IDB_STORE)) req.result.createObjectStore(addon82_IDB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function addon82_idbWrite(value) {
    const db = await addon82_idbOpen();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(addon82_IDB_STORE, 'readwrite');
      if (value === null) tx.objectStore(addon82_IDB_STORE).delete('current');
      else tx.objectStore(addon82_IDB_STORE).put(value, 'current');
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  function addon82_postToSw(msg) {
    try {
      if (!('serviceWorker' in navigator)) return;
      navigator.serviceWorker.ready.then((reg) => {
        const target = reg.active || navigator.serviceWorker.controller;
        if (target) target.postMessage(msg);
      }).catch(() => {});
    } catch (e) {}
  }

  async function addon82_saveSession() {
    const key = addon82_myKey();
    const url = addon82_dbUrl();
    if (!key || !url) return;
    const data = { userKey: key, dbUrl: url, savedAt: Date.now() };
    const json = key + '|' + url;
    if (json === addon82_lastSessionJson) return;
    addon82_lastSessionJson = json;
    try { localStorage.setItem(addon82_SESSION_LS, JSON.stringify(data)); } catch (e) {}
    try { await addon82_idbWrite(data); } catch (e) { console.warn('[addon82] idb write:', e); }
    addon82_postToSw({ type: 'ADDON82_SET_SESSION', userKey: key, dbUrl: url });
    addon82_registerBackground();
  }

  async function addon82_clearSession() {
    addon82_lastSessionJson = '';
    try { localStorage.removeItem(addon82_SESSION_LS); } catch (e) {}
    try { await addon82_idbWrite(null); } catch (e) {}
    addon82_postToSw({ type: 'ADDON82_CLEAR' });
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        if (reg.periodicSync && reg.periodicSync.unregister) await reg.periodicSync.unregister(addon82_PERIODIC_TAG).catch(() => {});
        if (reg.getNotifications) {
          const list = await reg.getNotifications();
          list.forEach((n) => { if (String(n.tag || '').indexOf('addon82-') === 0) n.close(); });
        }
      }
    } catch (e) {}
    addon82_stopPolling();
    addon82_queue = [];
    addon82_showing = false;
    addon82_stopSiren();
    const ov = document.getElementById(addon82_OVERLAY_ID);
    if (ov) ov.remove();
  }

  async function addon82_registerBackground() {
    try {
      if (!('serviceWorker' in navigator)) return;
      const reg = await navigator.serviceWorker.ready;
      if (reg.periodicSync && reg.periodicSync.register) {
        try { await reg.periodicSync.register(addon82_PERIODIC_TAG, { minInterval: 15 * 60 * 1000 }); } catch (e) {}
      }
      if (reg.sync && reg.sync.register) {
        try { await reg.sync.register(addon82_SYNC_TAG); } catch (e) {}
      }
    } catch (e) {}
  }

  function addon82_closeSwNotifications() {
    try {
      if (!('serviceWorker' in navigator)) return;
      navigator.serviceWorker.ready.then((reg) => {
        if (!reg.getNotifications) return;
        reg.getNotifications().then((list) => {
          list.forEach((n) => { if (String(n.tag || '').indexOf('addon82-') === 0) n.close(); });
        });
      }).catch(() => {});
    } catch (e) {}
  }

  /* ======================================================================
     ฝั่งผู้ใช้: เสียง / TTS / กล่องแจ้งเตือน
     ====================================================================== */
  function addon82_getAudio() {
    try {
      if (!addon82_audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        addon82_audioCtx = new AC();
      }
      if (addon82_audioCtx.state === 'suspended') addon82_audioCtx.resume().catch(() => {});
      return addon82_audioCtx;
    } catch (e) { return null; }
  }

  function addon82_chime() {
    const ctx = addon82_getAudio();
    if (!ctx) return;
    try {
      [880, 1175].forEach((f, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        const t0 = ctx.currentTime + i * 0.18;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
        o.connect(g); g.connect(ctx.destination);
        o.start(t0); o.stop(t0 + 0.45);
      });
    } catch (e) {}
  }

  function addon82_stopSiren() {
    if (typeof addon82_sirenStop === 'function') {
      try { addon82_sirenStop(); } catch (e) {}
    }
    addon82_sirenStop = null;
  }

  function addon82_siren() {
    addon82_stopSiren();
    const ctx = addon82_getAudio();
    if (!ctx) return;
    try {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      g.gain.value = 0.12;
      o.connect(g); g.connect(ctx.destination);
      const t0 = ctx.currentTime;
      for (let i = 0; i < 8; i++) {
        o.frequency.setValueAtTime(i % 2 === 0 ? 700 : 950, t0 + i * 0.5);
      }
      o.start(t0);
      o.stop(t0 + 4);
      addon82_sirenStop = () => { try { o.stop(); } catch (e) {} };
    } catch (e) {}
  }

  function addon82_speak(text) {
    try {
      if (typeof window.speakRoastAlert === 'function') { window.speakRoastAlert(text); return; }
    } catch (e) {}
    try {
      if (!('speechSynthesis' in window) || document.hidden) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'th-TH';
      const th = (window.speechSynthesis.getVoices() || []).find((v) => /^th/i.test(v.lang || ''));
      if (th) u.voice = th;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }

  function addon82_showNext() {
    if (addon82_showing) return;
    const alertObj = addon82_queue.shift();
    if (!alertObj) return;
    addon82_showing = true;
    addon82_injectStyles();

    const urgent = alertObj.priority === 'urgent';
    let ov = document.getElementById(addon82_OVERLAY_ID);
    if (!ov) {
      ov = document.createElement('div');
      ov.id = addon82_OVERLAY_ID;
      document.body.appendChild(ov);
    }
    ov.className = urgent ? 'urgent' : 'normal';
    ov.innerHTML = `
      <div class="a82_box" role="alertdialog" aria-live="assertive">
        <div class="a82_box_t">${urgent ? '🚨 ' : '📣 '}${addon82_esc(alertObj.title || addon82_DEFAULT_TITLE)}</div>
        <div class="a82_box_m">${addon82_esc(alertObj.message)}</div>
        <button type="button" class="a82_ack" id="addon82_ack_btn">รับทราบ</button>
      </div>`;
    document.getElementById('addon82_ack_btn').addEventListener('click', () => {
      addon82_stopSiren();
      try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) {}
      ov.remove();
      addon82_showing = false;
      setTimeout(addon82_showNext, 150);
    });

    try { if (navigator.vibrate) navigator.vibrate(urgent ? [400, 150, 400, 150, 600] : [200, 100, 200]); } catch (e) {}
    if (urgent) addon82_siren(); else addon82_chime();
    setTimeout(() => addon82_speak(String(alertObj.message || '')), urgent ? 900 : 300);
  }

  function addon82_rememberShown(id) {
    addon82_shownIds.add(id);
    try {
      const arr = Array.from(addon82_shownIds).slice(-50);
      localStorage.setItem(addon82_SHOWN_LS, JSON.stringify(arr));
    } catch (e) {}
  }

  /* ======================================================================
     ฝั่งผู้ใช้: Foreground polling ทุก 10 วินาที (มี Guard กันซ้อน)
     ====================================================================== */
  async function addon82_pollOnce() {
    if (addon82_polling) return;
    const key = addon82_myKey();
    const url = addon82_dbUrl();
    if (!key || !url) return;
    addon82_polling = true;
    try {
      addon82_saveSession();
      const data = await addon82_fetchJson(`${url}/adminAlerts/${key}.json${addon82_QUERY}`);
      if (!data || typeof data !== 'object') return;
      const fresh = Object.entries(data)
        .filter(([id, v]) => v && typeof v === 'object' && v.delivered !== true && !addon82_shownIds.has(id))
        .sort((a, b) => (Number(a[1].createdAt) || 0) - (Number(b[1].createdAt) || 0));
      for (const [id, v] of fresh) {
        addon82_rememberShown(id);
        fetch(`${url}/adminAlerts/${key}/${id}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ delivered: true, deliveredAt: Date.now() })
        }).catch(() => {});
        addon82_queue.push(v);
      }
      if (fresh.length) {
        addon82_closeSwNotifications();
        addon82_showNext();
      }
    } catch (e) {
      console.warn('[addon82] poll error:', e);
    } finally {
      addon82_polling = false;
    }
  }

  function addon82_stopPolling() {
    if (window.__addon82_poll_timer) {
      clearInterval(window.__addon82_poll_timer);
      window.__addon82_poll_timer = null;
    }
  }

  function addon82_startPolling() {
    if (window.__addon82_poll_timer) return;
    window.__addon82_poll_timer = setInterval(() => {
      if (document.hidden) return;
      addon82_pollOnce();
    }, addon82_POLL_MS);
  }

  function addon82_onLoggedIn() {
    if (!addon82_myKey()) return;
    addon82_startPolling();
    addon82_saveSession();
    addon82_pollOnce();
  }

  /* ขอสิทธิ์ Notification ครั้งเดียวจากการแตะจริงของผู้ใช้ (iOS ต้องมี gesture) */
  document.addEventListener('pointerup', function () {
    if (addon82_permAsked || !addon82_myKey()) return;
    addon82_permAsked = true;
    try {
      if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
    } catch (e) {}
  }, { once: false, passive: true });

  /* ---------------- Hooks แบบไม่ทำลายของเดิม ---------------- */
  (function wrapBootApp() {
    const prev = window.bootApp;
    if (typeof prev !== 'function') return;
    window.bootApp = function () {
      let result;
      try {
        result = prev.apply(this, arguments);
        return result;
      } finally {
        setTimeout(addon82_onLoggedIn, 400);
        setTimeout(addon82_onLoggedIn, 1500);
      }
    };
  })();

  (function wrapLogout() {
    const prev = window.logout;
    if (typeof prev !== 'function') return;
    window.logout = function () {
      try { addon82_clearSession(); } catch (e) {}
      return prev.apply(this, arguments);
    };
  })();

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      addon82_closeSwNotifications();
      addon82_onLoggedIn();
    } else {
      addon82_saveSession();
      addon82_registerBackground();
    }
  });

  /* ตัวควบคุมเดียวสำหรับฝั่งแอดมิน: Idempotent, ไม่ใช้ MutationObserver บน body */
  if (window.__addon82_admin_timer) clearInterval(window.__addon82_admin_timer);
  window.__addon82_admin_timer = setInterval(function () {
    if (document.hidden) return;
    if (!document.getElementById(addon82_MODAL_ID)) {
      addon82_selectedKey = null;
      return;
    }
    addon82_ensureCard();
  }, 600);

  function addon82_init() {
    addon82_injectStyles();
    addon82_onLoggedIn();
    setTimeout(addon82_onLoggedIn, 1200);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addon82_init, { once: true });
  } else {
    addon82_init();
  }
})();
/* === 83. CLASS / MAKEUP ALERTS + FORUM ALERT + MORNING CHECK-IN (APPEND-ONLY, a83_) === */
(function a83_init() {
  'use strict';
  if (window.a83_installed) return;
  window.a83_installed = true;

  const a83_START_DELAY_MS = 1300;          // ต้องมากกว่า 1,200ms เพื่อไม่ให้โดนส่วนที่ 57 ล้างทิ้ง
  const a83_CLASS_TICK_MS = 20000;
  const a83_FORUM_TICK_MS = 20000;
  const a83_MORNING_TICK_MS = 60000;
  const a83_SENT_KEY = 'a83_sent_alerts_v1';
  const a83_FORUM_TS_PREFIX = 'a83_forum_last_ts_v1_';
  const a83_MORNING_PREFIX = 'a83_morning_done_v1_';
  const a83_FORUM_MODAL_ID = 'addon66ForumModal';

  let a83_forumBusy = false;
  let a83_started = false;

  /* ---------- Helpers ---------- */
  function a83_isEn() {
    try {
      if (typeof window._forceAddonLang === 'string') return window._forceAddonLang.toLowerCase() === 'en';
      if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
        return String(currentUser.settings.lang).toLowerCase() === 'en';
      }
    } catch (e) {}
    return false;
  }

  function a83_user() {
    try {
      if (typeof currentUser !== 'undefined' && currentUser) return currentUser;
    } catch (e) {}
    return window.currentUser || null;
  }

  function a83_uid(u) {
    if (!u) return '';
    return String(u.id || u.username || u.userId || u.email || u.name || '').trim();
  }

  function a83_today() {
    if (typeof window.todayStr === 'function') return window.todayStr(0);
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function a83_toMins(t) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(t);
    const p = String(t || '').split(':').map((v) => parseInt(v, 10));
    return (p[0] || 0) * 60 + (p[1] || 0);
  }

  function a83_tone() {
    const u = a83_user();
    const t = u?.roastTone;
    return t === 'STRICT' || t === 'POLITE' || t === 'HARSH' ? t : 'HARSH';
  }

  function a83_esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function a83_dbBase() {
    let raw = '';
    try {
      if (typeof FIREBASE_DB_URL !== 'undefined' && FIREBASE_DB_URL) raw = FIREBASE_DB_URL;
    } catch (e) {}
    if (!raw && window.FIREBASE_DB_URL) raw = window.FIREBASE_DB_URL;
    if (!raw) raw = 'https://lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app';
    return String(raw).replace(/\/+$/, '');
  }

  /* ---------- ประวัติแจ้งเตือนที่ส่งแล้ว (แยกตามวันที่ + รหัสรายการ) ---------- */
  function a83_loadSent() {
    try {
      const raw = JSON.parse(localStorage.getItem(a83_SENT_KEY) || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch (e) {
      return {};
    }
  }

  function a83_saveSent(map) {
    try {
      const today = a83_today();
      Object.keys(map).forEach((k) => {
        if (k.slice(0, 10) !== today) delete map[k]; // เก็บเฉพาะของวันนี้
      });
      localStorage.setItem(a83_SENT_KEY, JSON.stringify(map));
    } catch (e) {}
  }

  function a83_wasSent(key) {
    return Boolean(a83_loadSent()[key]);
  }

  function a83_markSent(key) {
    const map = a83_loadSent();
    map[key] = Date.now();
    a83_saveSent(map);
  }

  /* ---------- ส่งแจ้งเตือน: banner + เสียง + System Notification ---------- */
  async function a83_notify(title, body, tag) {
    try {
      if (typeof window.pushSystemRoastNotification === 'function') {
        // ฟังก์ชันเดิมจัดการเสียงพูด, banner และ Service Worker notification ให้แล้ว
        await window.pushSystemRoastNotification(title, body);
        return;
      }
    } catch (e) {}

    try {
      if (typeof window.speakRoastAlert === 'function') window.speakRoastAlert(body);
    } catch (e) {}
    try {
      if (typeof window.showIosInAppBanner === 'function') window.showIosInAppBanner(a83_esc(title), a83_esc(body));
    } catch (e) {}

    try {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      const opts = {
        body,
        icon: './logo.png',
        badge: './logo.png',
        vibrate: [300, 150, 300],
        tag: tag || ('a83-' + Date.now()),
        renotify: true
      };
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        if (reg && reg.showNotification) {
          await reg.showNotification(title, opts);
          return;
        }
      }
      new Notification(title, opts);
    } catch (e) {}
  }

  /* ---------- ข้อความแจ้งเตือนเข้าเรียน (3 โหมด x 2 ภาษา x 3 ช่วง) ---------- */
  const a83_MSG = {
    TH: {
      HARSH: {
        p45: (n, s) => `อีก 45 นาที ${n} จะเริ่ม (${s} น.) ลุกไปอาบน้ำแต่งตัวได้แล้วโว้ย! อย่ามัวนอนอืด เตรียมออกจากหอเดี๋ยวนี้!`,
        p15: (n, s) => `เหลืออีก 15 นาที ${n} จะเริ่ม (${s} น.) แล้ว! รีบไปห้องเรียนเดี๋ยวนี้ ชักช้าเดี๋ยวสายนะเว้ย!`,
        now: (n, s) => `ถึงเวลา ${n} (${s} น.) แล้วโว้ย! รีบเข้าห้องแล้วถ่ายรูปเช็กชื่อด่วน เดี๋ยวติดเอฟ!`
      },
      STRICT: {
        p45: (n, s) => `อีก 45 นาทีจะถึงคาบ ${n} (${s} น.) เริ่มอาบน้ำแต่งตัวและเตรียมตัวเดินทางได้แล้ว อย่าชักช้า!`,
        p15: (n, s) => `อีก 15 นาทีคาบ ${n} (${s} น.) จะเริ่มแล้ว รีบไปห้องเรียนได้แล้ว เดี๋ยวจะสาย!`,
        now: (n, s) => `ถึงเวลาเรียน ${n} (${s} น.) แล้ว! รีบเข้าห้องเรียนและถ่ายรูปเช็กชื่อทันที!`
      },
      POLITE: {
        p45: (n, s) => `อีก 45 นาทีจะถึงคาบ ${n} (${s} น.) แล้วครับ เริ่มอาบน้ำแต่งตัวและเตรียมตัวออกเดินทางกันเถอะครับ`,
        p15: (n, s) => `อีก 15 นาทีจะถึงคาบ ${n} (${s} น.) แล้วครับ เดินทางไปห้องเรียนได้เลยนะครับ`,
        now: (n, s) => `ถึงเวลาเรียน ${n} (${s} น.) แล้วครับ เข้าห้องเรียนและอย่าลืมถ่ายรูปเช็กชื่อนะครับ สู้ๆ ครับ!`
      }
    },
    EN: {
      HARSH: {
        p45: (n, s) => `45 minutes until ${n} (${s}). Get your lazy butt up, shower and get dressed NOW!`,
        p15: (n, s) => `Only 15 minutes until ${n} (${s}). Move it to the classroom, you're about to be late!`,
        now: (n, s) => `${n} starts NOW (${s})! Get in the room and snap your check-in photo before you get an F!`
      },
      STRICT: {
        p45: (n, s) => `45 minutes until ${n} (${s}). Start getting ready and prepare to leave. No dawdling.`,
        p15: (n, s) => `15 minutes until ${n} (${s}). Head to the classroom now or you'll be late.`,
        now: (n, s) => `${n} (${s}) has started. Get into class and take your check-in photo immediately.`
      },
      POLITE: {
        p45: (n, s) => `${n} starts in 45 minutes (${s}). Time to shower, get dressed and get ready to head out.`,
        p15: (n, s) => `${n} starts in 15 minutes (${s}). Please make your way to the classroom.`,
        now: (n, s) => `It's time for ${n} (${s}). Please head in and remember to take your check-in photo. Good luck!`
      }
    }
  };

  function a83_titleFor(stage, name, en) {
    if (stage === 'p45') return en ? `LifeFlow • Get ready: ${name}` : `LifeFlow • เตรียมตัวไปเรียน ${name}`;
    if (stage === 'p15') return en ? `LifeFlow • Class soon: ${name}` : `LifeFlow • ใกล้เข้าเรียน ${name}`;
    return en ? `LifeFlow • Class time: ${name}` : `LifeFlow • ถึงเวลาเรียน ${name}`;
  }

  function a83_isCheckedToday(it, today) {
    if (it.lastCheckedDate === today) return true;
    if (it.type === 'makeup' && it.done) return true;
    return false;
  }

  function a83_isScheduledToday(it, today, dow) {
    if (it.date) return it.date === today;
    if (it.type === 'makeup') return false;
    if (it.day !== undefined && it.day !== null && it.day !== '' && Number(it.day) === dow) return true;
    if (Array.isArray(it.days) && it.days.includes(dow)) return true;
    return false;
  }

  function a83_stageFor(diff) {
    if (diff <= 45 && diff >= 41) return 'p45';
    if (diff <= 15 && diff >= 11) return 'p15';
    if (diff <= 0 && diff >= -5) return 'now';
    return null;
  }

  function a83_checkClasses() {
    const u = a83_user();
    if (!u || !Array.isArray(u.items)) return;

    const now = new Date();
    const today = a83_today();
    const dow = now.getDay();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const en = a83_isEn();
    const tone = a83_tone();
    const pack = (en ? a83_MSG.EN : a83_MSG.TH)[tone];

    u.items.forEach((it) => {
      if (!it || (it.type !== 'class' && it.type !== 'makeup') || !it.start) return;
      if (a83_isCheckedToday(it, today)) return;
      if (!a83_isScheduledToday(it, today, dow)) return;

      const stage = a83_stageFor(a83_toMins(it.start) - nowMins);
      if (!stage) return;

      const key = `${today}_${a83_uid(u)}_${it.id}_${stage}`;
      if (a83_wasSent(key)) return;
      a83_markSent(key);

      const label = it.type === 'makeup'
        ? (en ? `${it.name || 'Makeup class'} (makeup)` : `${it.name || 'เรียนชดเชย'} (ชดเชย)`)
        : (it.name || (en ? 'Class' : 'วิชาเรียน'));

      a83_notify(a83_titleFor(stage, label, en), pack[stage](label, it.start), `a83-class-${it.id}-${stage}`);
    });
  }

  /* ---------- กระทู้ถาม-ตอบใหม่ ---------- */
  function a83_forumModalOpen() {
    const m = document.getElementById(a83_FORUM_MODAL_ID);
    return Boolean(m && m.style.display === 'flex');
  }

  async function a83_checkForum() {
    const u = a83_user();
    if (!u || a83_forumBusy || document.hidden) return;
    a83_forumBusy = true;

    try {
      const uid = a83_uid(u);
      const tsKey = a83_FORUM_TS_PREFIX + uid;
      const res = await fetch(`${a83_dbBase()}/publicThreads.json`, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!data || typeof data !== 'object') return;

      const stored = localStorage.getItem(tsKey);
      const lastTs = Number(stored || 0);
      const myName = String(u.name || u.username || '').trim();

      let newest = lastTs;
      const fresh = [];
      Object.keys(data).forEach((tid) => {
        const th = data[tid];
        if (!th || typeof th !== 'object') return;
        const created = Number(th.createdAt || 0);
        if (!created) return;
        if (created > newest) newest = created;
        if (created > lastTs) fresh.push({ id: tid, ...th, createdAt: created });
      });

      if (newest > lastTs) localStorage.setItem(tsKey, String(newest));

      // ครั้งแรกของบัญชี: ตั้งจุดอ้างอิงเฉย ๆ ไม่แจ้งกระทู้เก่าย้อนหลังรัว ๆ
      if (stored === null) return;
      if (!fresh.length || a83_forumModalOpen()) return;

      fresh.sort((a, b) => a.createdAt - b.createdAt);
      const mine = (t) => (t.authorId && String(t.authorId) === uid) ||
        (!t.authorId && myName && String(t.authorName || '') === myName);
      const others = fresh.filter((t) => !mine(t));
      if (!others.length) return;

      const en = a83_isEn();
      const last = others[others.length - 1];
      const who = String(last.authorName || (en ? 'Someone' : 'ผู้ใช้'));
      const topic = String(last.title || '').slice(0, 80);
      const extra = others.length > 1
        ? (en ? ` (+${others.length - 1} more)` : ` (และอีก ${others.length - 1} กระทู้)`)
        : '';

      a83_notify(
        en ? 'LifeFlow • New forum thread' : 'LifeFlow • กระทู้ถาม-ตอบใหม่',
        (en ? `${who} posted: ${topic}` : `${who} ตั้งกระทู้: ${topic}`) + extra,
        'a83-forum-' + last.id
      );
    } catch (e) {
      /* เงียบไว้ รอรอบถัดไป */
    } finally {
      a83_forumBusy = false;
    }
  }

  /* ---------- แจ้งเตือนตอนเช้าให้เข้าแอป (07:30-10:30, วันละครั้งต่อบัญชี) ---------- */
  function a83_checkMorning() {
    const u = a83_user();
    if (!u) return;

    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    if (mins < 7 * 60 + 30 || mins > 10 * 60 + 30) return;

    const today = a83_today();
    const doneKey = `${a83_MORNING_PREFIX}${a83_uid(u)}_${today}`;
    try {
      if (localStorage.getItem(doneKey)) return;
      localStorage.setItem(doneKey, '1');
      // ล้างคีย์ของวันก่อน ๆ
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.indexOf(a83_MORNING_PREFIX) === 0 && !k.endsWith('_' + today)) localStorage.removeItem(k);
      }
    } catch (e) {}

    const en = a83_isEn();
    const dow = now.getDay();
    const items = Array.isArray(u.items) ? u.items : [];
    const todays = items
      .filter((it) => it && (it.type === 'class' || it.type === 'makeup') && it.start && a83_isScheduledToday(it, today, dow))
      .sort((a, b) => a83_toMins(a.start) - a83_toMins(b.start));

    let body;
    if (todays.length) {
      const first = todays[0];
      body = en
        ? `Good morning! You have ${todays.length} class${todays.length > 1 ? 'es' : ''} today. First one starts at ${first.start}${first.name ? ` (${first.name})` : ''}.`
        : `อรุณสวัสดิ์! วันนี้คุณมีเรียน ${todays.length} วิชา คาบแรกเริ่ม ${first.start} น.${first.name ? ` (${first.name})` : ''}`;
    } else {
      body = en
        ? 'Good morning! No classes today. Open the app and roll your daily quest!'
        : 'อรุณสวัสดิ์! วันนี้ไม่มีเรียน เข้าแอปมาสุ่มรับเควสประจำวันกันเถอะ!';
    }

    a83_notify(en ? 'LifeFlow • Good morning' : 'LifeFlow • สวัสดีตอนเช้า', body, 'a83-morning-' + today);
  }

  /* ---------- ลูปแบบ setTimeout ต่อเนื่อง (ไม่ใช่ setInterval จึงไม่โดน clearInterval ย้อนหลังของส่วนที่ 57) ---------- */
  function a83_loop(fn, ms, slot) {
    function tick() {
      try { fn(); } catch (e) {}
      window[slot] = setTimeout(tick, ms);
    }
    if (window[slot]) clearTimeout(window[slot]);
    window[slot] = setTimeout(tick, ms);
  }

  function a83_runAllNow() {
    a83_checkClasses();
    a83_checkMorning();
    a83_checkForum();
  }

  function a83_start() {
    if (a83_started) return;
    a83_started = true;

    a83_loop(a83_checkClasses, a83_CLASS_TICK_MS, 'a83_classTimer');
    a83_loop(a83_checkForum, a83_FORUM_TICK_MS, 'a83_forumTimer');
    a83_loop(a83_checkMorning, a83_MORNING_TICK_MS, 'a83_morningTimer');

    a83_runAllNow();
  }

  // รันทันทีเมื่อผู้ใช้สลับกลับมาเปิดแอป (iOS Safari / Android PWA)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') a83_runAllNow();
  });
  window.addEventListener('pageshow', () => {
    if (!document.hidden && a83_started) a83_runAllNow();
  });

  // ตั้งเวลาเริ่มหลังโหลดสคริปต์ >= 1,200ms
  setTimeout(a83_start, a83_START_DELAY_MS);

  window.a83_runAllNow = a83_runAllNow;
})();
/* === 84. FRIEND ERRAND & TASK BOARD (a84_) === */
(function a84_init() {
  'use strict';
  if (window.a84_installed) return;
  window.a84_installed = true;

  /* ---------- Constants ---------- */
  const a84_START_DELAY_MS = 1500;      // ต้อง >= 1400ms เพื่อไม่ให้โดนส่วนที่ 57 ล้างทิ้ง
  const a84_TICK_MS = 3000;             // ลูปหลัก (ตรวจปุ่มบนแถบนำทาง)
  const a84_POLL_EVERY_TICKS = 4;       // ดึงข้อมูลจาก Firebase ทุก ~12 วินาที
  const a84_MODAL_ID = 'a84FriendTaskModal';
  const a84_BTN_ID = 'a84NavTaskBtn';
  const a84_DOT_ID = 'a84TaskUnreadDot';
  const a84_STYLE_ID = 'a84_styles';
  const a84_SEEN_PREFIX = 'a84_seen_ts_v1_';
  const a84_NOTIFIED_PREFIX = 'a84_notified_v1_';
  const a84_MAX_POINTS = 1000000;
  const a84_PAID_KEEP = 300;

  let a84_started = false;
  let a84_tab = 'open';                 // 'open' | 'mine' | 'post'
  let a84_tasks = {};                   // taskId -> task
  let a84_tickCount = 0;
  let a84_pollBusy = false;
  let a84_payBusy = false;
  let a84_actBusy = false;
  let a84_toastTimer = null;

  /* ---------- Language ---------- */
  const a84_TXT = {
    title:        { th: 'รับงานจากเพื่อน', en: 'Friend Errands' },
    navTitle:     { th: 'รับงานจากเพื่อน', en: 'Friend Errands' },
    tabOpen:      { th: 'งานเปิดรับ', en: 'Open' },
    tabMine:      { th: 'งานของฉัน', en: 'My Tasks' },
    tabPost:      { th: '+ โพสต์ให้งาน', en: '+ Post Task' },
    close:        { th: 'ปิด', en: 'Close' },
    myPoints:     { th: 'แต้มของฉัน', en: 'My points' },
    emptyOpen:    { th: 'ยังไม่มีงานเปิดรับจากเพื่อนตอนนี้', en: 'No open errands from friends right now' },
    emptyMine:    { th: 'คุณยังไม่มีงานที่โพสต์หรือรับไว้', en: 'You have no posted or accepted tasks yet' },
    loading:      { th: 'กำลังโหลด...', en: 'Loading...' },
    fTitle:       { th: 'หัวข้อชื่องาน', en: 'Task title' },
    fTitlePh:     { th: 'เช่น ฝากซื้อข้าวกล่องร้านป้าหน้ามอ', en: 'e.g. Buy a lunch box from the shop near campus' },
    fDesc:        { th: 'รายละเอียดงาน', en: 'Task details' },
    fDescPh:      { th: 'เช่น ขอข้าวกะเพราหมูสับไข่ดาว ส่งที่หอพักตึก B ชั้น 3', en: 'e.g. Basil pork rice with fried egg, deliver to Dorm B, 3rd floor' },
    fPoints:      { th: 'รางวัลแต้ม (Points)', en: 'Reward points' },
    fPointsHint:  { th: 'ระบบจะหักแต้มจากคุณทันทีเพื่อค้ำประกันรางวัล และคืนให้หากยกเลิกก่อนงานเสร็จ', en: 'Points are deducted now as escrow and refunded if you cancel before completion' },
    fCash:        { th: 'ค่าตอบแทนเงินสด / ค่าส่ง (ไม่บังคับ)', en: 'Cash reward / delivery fee (optional)' },
    fCashPh:      { th: 'เช่น โอนค่าส่งให้ 30 บาท + ค่าข้าวตามจริง', en: 'e.g. Transfer 30 THB delivery fee + actual food cost' },
    fSubmit:      { th: 'โพสต์งาน', en: 'Post task' },
    needTitle:    { th: 'กรุณากรอกหัวข้อชื่องาน', en: 'Please enter a task title' },
    needDesc:     { th: 'กรุณากรอกรายละเอียดงาน', en: 'Please enter task details' },
    badPoints:    { th: 'รางวัลแต้มต้องเป็นตัวเลข 0 ขึ้นไป', en: 'Reward points must be a number >= 0' },
    notEnough:    { th: 'แต้มของคุณไม่พอสำหรับค้ำประกันรางวัล', en: 'Not enough points to escrow this reward' },
    needLogin:    { th: 'กรุณาเข้าสู่ระบบก่อน', en: 'Please log in first' },
    posted:       { th: 'โพสต์งานเรียบร้อยแล้ว', en: 'Task posted' },
    postFail:     { th: 'โพสต์งานไม่สำเร็จ (ตรวจสอบอินเทอร์เน็ต) คืนแต้มให้แล้ว', en: 'Could not post (check connection). Points refunded.' },
    netFail:      { th: 'เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ ลองใหม่อีกครั้ง', en: 'Could not reach the server. Please retry.' },
    accept:       { th: 'รับงาน', en: 'Accept' },
    deliver:      { th: 'ส่งมอบงาน', en: 'Deliver' },
    confirm:      { th: 'ยืนยันรับงาน', en: 'Confirm received' },
    cancel:       { th: 'ยกเลิกงาน', en: 'Cancel task' },
    del:          { th: 'ลบ (แอดมิน)', en: 'Delete (admin)' },
    accepted:     { th: 'รับงานแล้ว', en: 'Task accepted' },
    taken:        { th: 'งานนี้ถูกรับไปแล้วหรือไม่เปิดรับอีกต่อไป', en: 'This task was already taken or is no longer open' },
    ownTask:      { th: 'ไม่สามารถรับงานที่ตัวเองโพสต์ได้', en: 'You cannot accept your own task' },
    gone:         { th: 'ไม่พบงานนี้แล้ว', en: 'This task no longer exists' },
    cannotCancel: { th: 'งานนี้เสร็จสิ้นแล้ว ยกเลิกไม่ได้', en: 'This task is completed and cannot be cancelled' },
    cancelled:    { th: 'ยกเลิกงานแล้ว คืนแต้มให้เรียบร้อย', en: 'Task cancelled, points refunded' },
    deleted:      { th: 'ลบงานแล้ว', en: 'Task deleted' },
    askCancel:    { th: 'ยืนยันยกเลิกงานนี้? แต้มค้ำประกันจะถูกคืนให้คุณ', en: 'Cancel this task? Your escrowed points will be refunded.' },
    askDelete:    { th: 'ลบงานนี้ออกจากระบบ?', en: 'Delete this task from the board?' },
    askConfirm:   { th: 'ยืนยันว่าได้รับงานแล้ว? แต้มรางวัลจะโอนให้ผู้รับงาน', en: 'Confirm the work is done? Reward points go to the worker.' },
    askDeliver:   { th: 'ยืนยันส่งมอบงานนี้?', en: 'Mark this task as delivered?' },
    doneWorker:   { th: 'ส่งมอบงานแล้ว แต้มรางวัลกำลังโอนเข้ากระเป๋าคุณ ผู้จ้างจะโอนค่าตอบแทนตามที่ตกลง', en: 'Delivered! Reward points are on their way. The poster will pay any cash as agreed.' },
    donePoster:   { th: 'ยืนยันรับงานแล้ว อย่าลืมโอนค่าตอบแทน/ค่าส่งให้ผู้รับงาน', en: 'Confirmed! Remember to pay the cash reward / delivery fee to the worker.' },
    payNotice:    { th: 'งานเสร็จแล้ว กรุณาโอนค่าตอบแทน', en: 'Task finished. Please pay' },
    gotPoints:    { th: 'ได้รับแต้มรางวัล', en: 'Points received' },
    refundPoints: { th: 'ได้รับแต้มคืน', en: 'Points refunded' },
    pts:          { th: 'แต้ม', en: 'pts' },
    by:           { th: 'โดย', en: 'by' },
    worker:       { th: 'ผู้รับงาน', en: 'Worker' },
    cashLbl:      { th: 'ค่าตอบแทนเงินสด', en: 'Cash' },
    payCash:      { th: 'ผู้จ้างต้องโอนค่าตอบแทน', en: 'Poster to pay' },
    stOpen:       { th: 'เปิดรับ', en: 'Open' },
    stAccepted:   { th: 'กำลังทำ', en: 'In progress' },
    stCompleted:  { th: 'เสร็จสิ้น', en: 'Completed' },
    roleMine:     { th: 'ฉันโพสต์', en: 'I posted' },
    roleWork:     { th: 'ฉันรับงาน', en: 'I accepted' },
    anon:         { th: 'ผู้ใช้', en: 'User' }
  };

  function a84_isEn() {
    try {
      if (typeof window._forceAddonLang === 'string') return window._forceAddonLang.toLowerCase() === 'en';
      if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
        return String(currentUser.settings.lang).toLowerCase() === 'en';
      }
    } catch (e) {}
    return false;
  }

  function a84_t(key) {
    const row = a84_TXT[key];
    if (!row) return key;
    return a84_isEn() ? row.en : row.th;
  }

  /* ---------- Helpers ---------- */
  function a84_user() {
    try {
      if (typeof currentUser !== 'undefined' && currentUser) return currentUser;
    } catch (e) {}
    return window.currentUser || null;
  }

  function a84_norm(id) {
    return String(id || '').trim().toLowerCase();
  }

  function a84_safeKey(id) {
    try {
      if (typeof safeCloudKey === 'function') return safeCloudKey(id);
    } catch (e) {}
    return encodeURIComponent(String(id || '').trim().toLowerCase()).replace(/\./g, '%2E');
  }

  function a84_myId() {
    const u = a84_user();
    return u && u.id ? a84_norm(u.id) : '';
  }

  function a84_myKey() {
    const u = a84_user();
    return u && u.id ? a84_safeKey(u.id) : '';
  }

  function a84_myName() {
    const u = a84_user();
    if (!u) return a84_t('anon');
    return String(u.name || u.displayName || u.username || u.id || a84_t('anon'));
  }

  function a84_isAdmin() {
    const u = a84_user();
    if (!u || !u.id) return false;
    const uid = a84_norm(u.id);
    return uid === 'admin1' || uid === 'adminnam' || Boolean(u.isAdmin);
  }

  function a84_esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function a84_dbBase() {
    try {
      if (typeof FIREBASE_DB_URL !== 'undefined' && FIREBASE_DB_URL) {
        return String(FIREBASE_DB_URL).replace(/\/+$/, '');
      }
    } catch (e) {}
    if (window.FIREBASE_DB_URL) return String(window.FIREBASE_DB_URL).replace(/\/+$/, '');
    return ['https:/', 'lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app'].join('/');
  }

  async function a84_req(path, method, body) {
    try {
      const opt = { method: method || 'GET' };
      if (body !== undefined) {
        opt.headers = { 'Content-Type': 'application/json' };
        opt.body = JSON.stringify(body);
      }
      const res = await fetch(a84_dbBase() + path + '.json', opt);
      if (!res.ok) return { ok: false, data: null };
      let data = null;
      try { data = await res.json(); } catch (e) {}
      return { ok: true, data };
    } catch (e) {
      return { ok: false, data: null };
    }
  }

  function a84_friendIds() {
    const ids = new Set();
    const u = a84_user();
    if (!u) return ids;
    const sources = [u.friends, u.friendList, u.social && u.social.friends, u.cloudFriends];
    sources.forEach((src) => {
      if (Array.isArray(src)) {
        src.forEach((item) => {
          if (typeof item === 'string' && item.trim()) ids.add(a84_norm(item));
          else if (item && typeof item === 'object' && (item.id || item.friendId || item.userId)) {
            ids.add(a84_norm(item.id || item.friendId || item.userId));
          }
        });
      } else if (src && typeof src === 'object') {
        Object.entries(src).forEach(([k, val]) => {
          if (val === true || (val && typeof val === 'object' && val.status !== 'pending' && val.status !== 'blocked')) {
            const cand = (val && typeof val === 'object' && (val.id || val.userId)) ? (val.id || val.userId) : k;
            if (cand) ids.add(a84_norm(cand));
          }
        });
      }
    });
    return ids;
  }

  function a84_newTaskId() {
    return 'a84_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function a84_fmtTime(ts) {
    const d = new Date(Number(ts) || Date.now());
    const p = (n) => String(n).padStart(2, '0');
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function a84_cleanPoints(v) {
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(n, a84_MAX_POINTS);
  }

  function a84_lsGet(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : raw;
    } catch (e) { return fallback; }
  }

  function a84_lsSet(key, val) {
    try { localStorage.setItem(key, val); } catch (e) {}
  }

  function a84_save() {
    try {
      if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser();
    } catch (e) {}
  }

  function a84_refreshApp() {
    try {
      if (typeof window.renderAll === 'function') window.renderAll();
    } catch (e) {}
  }

  function a84_normalizeTasks(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    Object.keys(raw).forEach((id) => {
      const t = raw[id];
      if (t && typeof t === 'object' && t.title) out[id] = Object.assign({}, t, { id });
    });
    return out;
  }

  /* ---------- Styles ---------- */
  function a84_injectStyles() {
    if (document.getElementById(a84_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = a84_STYLE_ID;
    style.textContent = `
      html body #addon51IgBottomBar #a84NavTaskBtn,
      #a84NavTaskBtn {
        position: relative !important;
        width: 56px !important; min-width: 56px !important; max-width: 56px !important;
        height: 44px !important;
        padding: 0 !important; margin: 0 !important; gap: 0 !important;
        background: transparent !important; background-color: transparent !important;
        border: none !important; box-shadow: none !important;
        border-radius: 12px !important;
        color: #F3F0E8 !important;
        display: inline-flex !important; align-items: center !important; justify-content: center !important;
        font-size: 0 !important; line-height: 0 !important;
        overflow: visible !important; flex-shrink: 0 !important;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      html body #addon51IgBottomBar #a84NavTaskBtn:active { transform: scale(0.92) !important; background: transparent !important; }
      html body #addon51IgBottomBar #a84NavTaskBtn > svg,
      #a84NavTaskBtn > svg {
        width: 22px !important; height: 22px !important; display: block !important; margin: 0 !important; flex-shrink: 0 !important;
      }
      #a84NavTaskBtn > #a84TaskUnreadDot {
        position: absolute !important; top: 8px !important; right: 12px !important;
        width: 9px !important; height: 9px !important; border-radius: 50% !important;
        background: #EF4444 !important; border: 1.5px solid #17233B !important;
        z-index: 3 !important; pointer-events: none !important; display: none;
      }
      #a84NavTaskBtn > #a84TaskUnreadDot.a84_show { display: block !important; }

      body.a84_modal_active #addon51IgBottomBar,
      body.a84_modal_active #addonLangSwitchPill,
      body.a84_modal_active .chat-fab { display: none !important; }

      #a84FriendTaskModal {
        position: fixed; inset: 0; z-index: 100000;
        display: none; flex-direction: column;
        height: 100vh; height: 100dvh;
        background: var(--bg, #09090b); color: var(--text, #f4f4f6);
        padding-bottom: env(safe-area-inset-bottom, 0px);
      }
      #a84FriendTaskModal.a84_open { display: flex; }
      #a84FriendTaskModal .a84_head {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: calc(env(safe-area-inset-top, 0px) + 12px) calc(env(safe-area-inset-right, 0px) + 14px) 12px calc(env(safe-area-inset-left, 0px) + 14px);
        background: #F3F0E8; color: #17233B;
        border-bottom: 1px solid var(--border, #272730);
      }
      #a84FriendTaskModal .a84_head h2 { font-size: 17px; font-weight: 800; color: #17233B; margin: 0; }
      #a84FriendTaskModal .a84_pts { font-size: 12px; font-weight: 700; color: #17233B; opacity: .8; margin-top: 2px; }
      #a84FriendTaskModal .a84_close {
        background: #17233B; color: #F3F0E8; border: none; border-radius: 10px;
        padding: 8px 14px; font-size: 14px; font-weight: 700; cursor: pointer;
      }
      #a84FriendTaskModal .a84_tabs {
        display: flex; gap: 6px; padding: 10px calc(env(safe-area-inset-right, 0px) + 12px) 8px calc(env(safe-area-inset-left, 0px) + 12px);
        background: var(--bg, #09090b);
      }
      #a84FriendTaskModal .a84_tab {
        flex: 1; padding: 10px 6px; border-radius: 12px; font-size: 13px; font-weight: 700;
        background: var(--card, #121216); color: var(--text, #f4f4f6);
        border: 1px solid var(--border, #272730); cursor: pointer;
      }
      #a84FriendTaskModal .a84_tab.a84_active { background: #65BFA5; color: #17233B; border-color: #65BFA5; }
      #a84FriendTaskModal .a84_body {
        flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch;
        padding: 6px calc(env(safe-area-inset-right, 0px) + 12px) 24px calc(env(safe-area-inset-left, 0px) + 12px);
      }
      #a84FriendTaskModal .a84_card {
        background: var(--card, #121216); border: 1px solid var(--border, #272730);
        border-radius: 16px; padding: 14px; margin-bottom: 10px;
      }
      #a84FriendTaskModal .a84_card h3 { font-size: 15px; font-weight: 800; margin: 0 0 4px; word-break: break-word; }
      #a84FriendTaskModal .a84_desc { font-size: 13.5px; line-height: 1.5; color: var(--text, #f4f4f6); opacity: .9; white-space: pre-wrap; word-break: break-word; }
      #a84FriendTaskModal .a84_meta { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
      #a84FriendTaskModal .a84_chip {
        font-size: 11.5px; font-weight: 700; padding: 3px 9px; border-radius: 999px;
        background: rgba(101,191,165,.16); color: #65BFA5; border: 1px solid rgba(101,191,165,.35);
      }
      #a84FriendTaskModal .a84_chip.a84_warn { background: rgba(245,158,11,.14); color: #f59e0b; border-color: rgba(245,158,11,.35); }
      #a84FriendTaskModal .a84_chip.a84_mute { background: transparent; color: var(--muted, #9ca3af); border-color: var(--border, #272730); }
      #a84FriendTaskModal .a84_note { font-size: 12.5px; color: #f59e0b; margin: 6px 0; line-height: 1.45; }
      #a84FriendTaskModal .a84_actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
      #a84FriendTaskModal .a84_btn {
        flex: 1; min-width: 110px; padding: 10px 12px; border-radius: 12px; border: none;
        font-size: 14px; font-weight: 800; cursor: pointer;
        background: #65BFA5; color: #17233B;
      }
      #a84FriendTaskModal .a84_btn.a84_ghost { background: transparent; color: var(--text, #f4f4f6); border: 1px solid var(--border, #272730); }
      #a84FriendTaskModal .a84_btn.a84_danger { background: #ef4444; color: #fff; }
      #a84FriendTaskModal .a84_btn[disabled] { opacity: .55; cursor: default; }
      #a84FriendTaskModal .a84_empty { text-align: center; color: var(--muted, #9ca3af); padding: 40px 12px; font-size: 14px; }
      #a84FriendTaskModal label.a84_lbl { display: block; font-size: 13px; font-weight: 700; margin: 12px 0 6px; }
      #a84FriendTaskModal .a84_hint { font-size: 12px; color: var(--muted, #9ca3af); margin-top: 4px; line-height: 1.4; }
      #a84FriendTaskModal input.a84_input,
      #a84FriendTaskModal textarea.a84_input {
        width: 100%; font-size: 16px; padding: 12px; border-radius: 12px;
        background: var(--card-2, #1a1a20); color: var(--text, #f4f4f6);
        border: 1px solid var(--border, #272730); outline: none; font-family: inherit;
      }
      #a84FriendTaskModal textarea.a84_input { min-height: 96px; resize: vertical; }
      #a84FriendTaskModal input.a84_input:focus,
      #a84FriendTaskModal textarea.a84_input:focus { border-color: #65BFA5; }
      #a84FriendTaskModal .a84_submit { width: 100%; margin-top: 16px; padding: 14px; font-size: 16px; }

      #a84_toast {
        position: fixed; left: 50%; transform: translateX(-50%);
        top: calc(env(safe-area-inset-top, 0px) + 14px);
        max-width: min(92vw, 420px); z-index: 100001;
        background: #17233B; color: #F3F0E8; border: 1px solid #65BFA5;
        border-radius: 14px; padding: 12px 16px; font-size: 14px; font-weight: 600;
        line-height: 1.45; box-shadow: 0 8px 24px rgba(0,0,0,.4);
      }
    `;
    document.head.appendChild(style);
  }

  /* ---------- Toast ---------- */
  function a84_toast(msg) {
    let el = document.getElementById('a84_toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'a84_toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.display = 'block';
    if (a84_toastTimer) clearTimeout(a84_toastTimer);
    a84_toastTimer = setTimeout(() => {
      const t = document.getElementById('a84_toast');
      if (t) t.style.display = 'none';
    }, 4200);
  }

  /* ---------- Nav button ---------- */
  function a84_btnHtml() {
    return `
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect>
        <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path>
      </svg>
      <span id="${a84_DOT_ID}"></span>
    `;
  }

  function a84_ensureNavBtn() {
    const bar = document.getElementById('addon51IgBottomBar');
    if (!bar || !a84_user()) return;
    let btn = document.getElementById(a84_BTN_ID);
    if (btn && btn.parentElement === bar) return;
    if (btn) btn.remove();

    btn = document.createElement('button');
    btn.id = a84_BTN_ID;
    btn.type = 'button';
    btn.title = a84_t('navTitle');
    btn.setAttribute('aria-label', a84_t('navTitle'));
    btn.innerHTML = a84_btnHtml();
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      a84_openModal();
    });

    const chatBtn = document.getElementById('addon51NavChatBtn');
    if (chatBtn && chatBtn.parentElement === bar) chatBtn.insertAdjacentElement('afterend', btn);
    else bar.appendChild(btn);
    a84_updateDot();
  }

  function a84_updateDot() {
    const dot = document.getElementById(a84_DOT_ID);
    if (!dot) return;
    const myKey = a84_myKey();
    if (!myKey) { dot.classList.remove('a84_show'); return; }
    const seen = Number(a84_lsGet(a84_SEEN_PREFIX + myKey, '0')) || 0;
    let unread = false;
    Object.values(a84_tasks).forEach((t) => {
      const upd = Number(t.updatedAt || t.createdAt) || 0;
      if (upd <= seen) return;
      if (t.posterKey === myKey) {
        if (t.status !== 'open' && t.acceptedByKey !== myKey) unread = true;
      } else if (t.acceptedByKey === myKey) {
        // งานที่ฉันรับ เปลี่ยนสถานะโดยอีกฝ่าย
        if (t.status === 'completed' && t.completedBy !== myKey) unread = true;
      } else if (t.status === 'open' && a84_canSeeOpen(t)) {
        unread = true;
      }
    });
    dot.classList.toggle('a84_show', unread);
  }

  function a84_markSeen() {
    const myKey = a84_myKey();
    if (!myKey) return;
    a84_lsSet(a84_SEEN_PREFIX + myKey, String(Date.now()));
    a84_updateDot();
  }

  /* ---------- Visibility ---------- */
  function a84_canSeeOpen(t) {
    const myKey = a84_myKey();
    if (!t || !myKey) return false;
    if (t.posterKey === myKey || a84_isAdmin()) return true;
    return a84_friendIds().has(a84_norm(t.posterId));
  }

  /* ---------- Modal ---------- */
  function a84_buildModal() {
    let modal = document.getElementById(a84_MODAL_ID);
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = a84_MODAL_ID;
    modal.innerHTML = `
      <div class="a84_head">
        <div>
          <h2 id="a84HeadTitle"></h2>
          <div class="a84_pts" id="a84HeadPts"></div>
        </div>
        <button type="button" class="a84_close" id="a84CloseBtn"></button>
      </div>
      <div class="a84_tabs" id="a84Tabs"></div>
      <div class="a84_body" id="a84Body"></div>
    `;
    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      const closeBtn = e.target.closest('#a84CloseBtn');
      if (closeBtn) { a84_closeModal(); return; }
      const tabBtn = e.target.closest('[data-a84-tab]');
      if (tabBtn) { a84_setTab(tabBtn.getAttribute('data-a84-tab')); return; }
      const actBtn = e.target.closest('[data-a84-act]');
      if (actBtn) {
        a84_handleAction(actBtn.getAttribute('data-a84-act'), actBtn.getAttribute('data-a84-id'));
        return;
      }
      if (e.target.closest('#a84SubmitBtn')) { a84_submitTask(); }
    });
    return modal;
  }

  function a84_openModal() {
    if (!a84_user()) { a84_toast(a84_t('needLogin')); return; }
    a84_injectStyles();
    const modal = a84_buildModal();
    modal.classList.add('a84_open');
    document.body.classList.add('a84_modal_active');
    a84_tab = 'open';
    a84_renderAll(true);
    a84_pollTasks().then(() => {
      a84_markSeen();
    });
    a84_markSeen();
  }

  function a84_closeModal() {
    const modal = document.getElementById(a84_MODAL_ID);
    if (modal) modal.classList.remove('a84_open');
    document.body.classList.remove('a84_modal_active');
    a84_markSeen();
  }

  function a84_isOpen() {
    const modal = document.getElementById(a84_MODAL_ID);
    return !!(modal && modal.classList.contains('a84_open'));
  }

  function a84_setTab(tab) {
    if (tab !== 'open' && tab !== 'mine' && tab !== 'post') return;
    a84_tab = tab;
    a84_renderAll(true);
  }

  /* ---------- Rendering ---------- */
  function a84_renderChrome() {
    const title = document.getElementById('a84HeadTitle');
    const pts = document.getElementById('a84HeadPts');
    const closeBtn = document.getElementById('a84CloseBtn');
    const tabs = document.getElementById('a84Tabs');
    if (!title || !pts || !closeBtn || !tabs) return;
    const u = a84_user();
    title.textContent = a84_t('title');
    pts.textContent = a84_t('myPoints') + ': ' + (Number(u && u.points) || 0);
    closeBtn.textContent = a84_t('close');
    tabs.innerHTML = [
      ['open', 'tabOpen'], ['mine', 'tabMine'], ['post', 'tabPost']
    ].map(([id, label]) =>
      `<button type="button" class="a84_tab${a84_tab === id ? ' a84_active' : ''}" data-a84-tab="${id}">${a84_esc(a84_t(label))}</button>`
    ).join('');
  }

  function a84_statusChip(t) {
    if (t.status === 'completed') return `<span class="a84_chip">${a84_esc(a84_t('stCompleted'))}</span>`;
    if (t.status === 'accepted') return `<span class="a84_chip a84_warn">${a84_esc(a84_t('stAccepted'))}</span>`;
    return `<span class="a84_chip">${a84_esc(a84_t('stOpen'))}</span>`;
  }

  function a84_cardHtml(t, ctx) {
    const myKey = a84_myKey();
    const isPoster = t.posterKey === myKey;
    const isWorker = t.acceptedByKey === myKey;
    const admin = a84_isAdmin();
    const pts = a84_cleanPoints(t.points);
    const id = a84_esc(t.id);

    let chips = `<span class="a84_chip">⭐ ${pts} ${a84_esc(a84_t('pts'))}</span>` + a84_statusChip(t);
    if (ctx === 'mine') {
      chips += `<span class="a84_chip a84_mute">${a84_esc(isPoster ? a84_t('roleMine') : a84_t('roleWork'))}</span>`;
    }
    chips += `<span class="a84_chip a84_mute">${a84_esc(a84_fmtTime(t.updatedAt || t.createdAt))}</span>`;

    let info = `<div class="a84_hint">${a84_esc(a84_t('by'))} ${a84_esc(t.posterName || a84_t('anon'))}`;
    if (t.acceptedByName) info += ` · ${a84_esc(a84_t('worker'))}: ${a84_esc(t.acceptedByName)}`;
    info += '</div>';

    const cash = t.cash ? `<div class="a84_note">💵 ${a84_esc(a84_t('cashLbl'))}: ${a84_esc(t.cash)}</div>` : '';

    let notice = '';
    if (t.status === 'completed' && t.cash) {
      if (isPoster) notice = `<div class="a84_note">💸 ${a84_esc(a84_t('payNotice'))}: ${a84_esc(t.cash)}</div>`;
      else if (isWorker) notice = `<div class="a84_note">💸 ${a84_esc(a84_t('payCash'))}: ${a84_esc(t.cash)}</div>`;
    }

    const btns = [];
    if (t.status === 'open') {
      if (!isPoster) btns.push(`<button type="button" class="a84_btn" data-a84-act="accept" data-a84-id="${id}">${a84_esc(a84_t('accept'))}</button>`);
      if (isPoster) btns.push(`<button type="button" class="a84_btn a84_ghost" data-a84-act="cancel" data-a84-id="${id}">${a84_esc(a84_t('cancel'))}</button>`);
    } else if (t.status === 'accepted') {
      if (isWorker) btns.push(`<button type="button" class="a84_btn" data-a84-act="complete" data-a84-id="${id}">${a84_esc(a84_t('deliver'))}</button>`);
      if (isPoster) {
        btns.push(`<button type="button" class="a84_btn" data-a84-act="complete" data-a84-id="${id}">${a84_esc(a84_t('confirm'))}</button>`);
        btns.push(`<button type="button" class="a84_btn a84_ghost" data-a84-act="cancel" data-a84-id="${id}">${a84_esc(a84_t('cancel'))}</button>`);
      }
    }
    if (admin) btns.push(`<button type="button" class="a84_btn a84_danger" data-a84-act="adminDelete" data-a84-id="${id}">${a84_esc(a84_t('del'))}</button>`);

    return `
      <div class="a84_card">
        <h3>${a84_esc(t.title)}</h3>
        <div class="a84_desc">${a84_esc(t.desc)}</div>
        <div class="a84_meta">${chips}</div>
        ${cash}${notice}${info}
        ${btns.length ? `<div class="a84_actions">${btns.join('')}</div>` : ''}
      </div>
    `;
  }

  function a84_formHtml() {
    return `
      <div class="a84_card" id="a84Form">
        <label class="a84_lbl" for="a84InTitle">${a84_esc(a84_t('fTitle'))} *</label>
        <input class="a84_input" id="a84InTitle" type="text" maxlength="80" autocomplete="off" placeholder="${a84_esc(a84_t('fTitlePh'))}" />

        <label class="a84_lbl" for="a84InDesc">${a84_esc(a84_t('fDesc'))} *</label>
        <textarea class="a84_input" id="a84InDesc" maxlength="600" placeholder="${a84_esc(a84_t('fDescPh'))}"></textarea>

        <label class="a84_lbl" for="a84InPoints">${a84_esc(a84_t('fPoints'))}</label>
        <input class="a84_input" id="a84InPoints" type="number" inputmode="numeric" min="0" step="1" value="0" />
        <div class="a84_hint">${a84_esc(a84_t('fPointsHint'))}</div>

        <label class="a84_lbl" for="a84InCash">${a84_esc(a84_t('fCash'))}</label>
        <input class="a84_input" id="a84InCash" type="text" maxlength="120" autocomplete="off" placeholder="${a84_esc(a84_t('fCashPh'))}" />

        <button type="button" class="a84_btn a84_submit" id="a84SubmitBtn">${a84_esc(a84_t('fSubmit'))}</button>
      </div>
    `;
  }

  function a84_renderAll(force) {
    if (!a84_isOpen()) return;
    a84_renderChrome();
    const body = document.getElementById('a84Body');
    if (!body) return;
    const myKey = a84_myKey();

    if (a84_tab === 'post') {
      // ไม่เรนเดอร์ทับฟอร์มระหว่างที่ผู้ใช้กำลังพิมพ์ เว้นแต่สลับแท็บ/ภาษา
      if (force || !body.querySelector('#a84Form')) body.innerHTML = a84_formHtml();
      return;
    }

    const all = Object.values(a84_tasks);
    let list;
    if (a84_tab === 'open') {
      list = all.filter((t) => t.status === 'open' && a84_canSeeOpen(t));
      list.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
    } else {
      list = all.filter((t) => t.posterKey === myKey || t.acceptedByKey === myKey);
      list.sort((a, b) => (Number(b.updatedAt || b.createdAt) || 0) - (Number(a.updatedAt || a.createdAt) || 0));
    }

    if (!list.length) {
      body.innerHTML = `<div class="a84_empty">${a84_esc(a84_t(a84_tab === 'open' ? 'emptyOpen' : 'emptyMine'))}</div>`;
      return;
    }
    const scroll = body.scrollTop;
    body.innerHTML = list.map((t) => a84_cardHtml(t, a84_tab)).join('');
    body.scrollTop = scroll;
  }

  /* ---------- Actions ---------- */
  async function a84_submitTask() {
    if (a84_actBusy) return;
    const u = a84_user();
    if (!u || !u.id) { a84_toast(a84_t('needLogin')); return; }

    const title = String(document.getElementById('a84InTitle')?.value || '').trim();
    const desc = String(document.getElementById('a84InDesc')?.value || '').trim();
    const rawPts = String(document.getElementById('a84InPoints')?.value ?? '0').trim();
    const cash = String(document.getElementById('a84InCash')?.value || '').trim();

    if (!title) { a84_toast(a84_t('needTitle')); return; }
    if (!desc) { a84_toast(a84_t('needDesc')); return; }
    const num = Number(rawPts === '' ? '0' : rawPts);
    if (!Number.isFinite(num) || num < 0 || Math.floor(num) !== num) { a84_toast(a84_t('badPoints')); return; }
    const pts = Math.min(num, a84_MAX_POINTS);
    const have = Number(u.points) || 0;
    if (pts > have) { a84_toast(a84_t('notEnough')); return; }

    a84_actBusy = true;
    const btn = document.getElementById('a84SubmitBtn');
    if (btn) btn.disabled = true;
    try {
      // หักแต้มค้ำประกันก่อน
      u.points = have - pts;
      a84_save();

      const now = Date.now();
      const id = a84_newTaskId();
      const task = {
        id,
        title: title.slice(0, 80),
        desc: desc.slice(0, 600),
        points: pts,
        cash: cash.slice(0, 120),
        posterId: a84_myId(),
        posterKey: a84_myKey(),
        posterName: a84_myName(),
        status: 'open',
        acceptedBy: '',
        acceptedByName: '',
        acceptedByKey: '',
        createdAt: now,
        updatedAt: now
      };
      const res = await a84_req('/friendErrands/' + id, 'PATCH', task);
      if (!res.ok) {
        u.points = (Number(u.points) || 0) + pts;   // คืนแต้ม
        a84_save();
        a84_toast(a84_t('postFail'));
        a84_renderChrome();
        return;
      }
      a84_tasks[id] = task;
      a84_toast(a84_t('posted'));
      a84_refreshApp();
      a84_tab = 'mine';
      a84_renderAll(true);
    } finally {
      a84_actBusy = false;
      const b2 = document.getElementById('a84SubmitBtn');
      if (b2) b2.disabled = false;
    }
  }

  async function a84_fetchTask(id) {
    const res = await a84_req('/friendErrands/' + encodeURIComponent(id), 'GET');
    if (!res.ok) return { ok: false, task: null };
    if (!res.data || typeof res.data !== 'object') return { ok: true, task: null };
    return { ok: true, task: Object.assign({}, res.data, { id }) };
  }

  async function a84_sendPayout(workerKey, payoutId, entry) {
    if (!workerKey) return false;
    const res = await a84_req('/friendTaskPayouts/' + workerKey + '/' + payoutId, 'PATCH', entry);
    return res.ok;
  }

  async function a84_handleAction(act, id) {
    if (a84_actBusy || !id) return;
    const u = a84_user();
    if (!u || !u.id) { a84_toast(a84_t('needLogin')); return; }
    a84_actBusy = true;
    try {
      if (act === 'accept') await a84_doAccept(id);
      else if (act === 'complete') await a84_doComplete(id);
      else if (act === 'cancel') await a84_doCancel(id, false);
      else if (act === 'adminDelete') await a84_doCancel(id, true);
    } finally {
      a84_actBusy = false;
      a84_renderAll(false);
    }
  }

  async function a84_doAccept(id) {
    const myKey = a84_myKey();
    const cur = await a84_fetchTask(id);
    if (!cur.ok) { a84_toast(a84_t('netFail')); return; }
    if (!cur.task) { delete a84_tasks[id]; a84_toast(a84_t('gone')); return; }
    if (cur.task.posterKey === myKey) { a84_toast(a84_t('ownTask')); return; }
    if (cur.task.status !== 'open') { a84_tasks[id] = cur.task; a84_toast(a84_t('taken')); return; }

    const now = Date.now();
    const patch = {
      status: 'accepted',
      acceptedBy: a84_myId(),
      acceptedByKey: myKey,
      acceptedByName: a84_myName(),
      acceptedAt: now,
      updatedAt: now
    };
    const res = await a84_req('/friendErrands/' + encodeURIComponent(id), 'PATCH', patch);
    if (!res.ok) { a84_toast(a84_t('netFail')); return; }

    // ตรวจซ้ำว่าเรายังเป็นผู้รับงานจริง (กันกดรับชนกัน)
    const verify = await a84_fetchTask(id);
    if (verify.ok && verify.task) {
      a84_tasks[id] = verify.task;
      if (verify.task.acceptedByKey !== myKey) { a84_toast(a84_t('taken')); return; }
    } else {
      a84_tasks[id] = Object.assign({}, cur.task, patch);
    }
    a84_toast(a84_t('accepted'));
  }

  async function a84_doComplete(id) {
    const myKey = a84_myKey();
    if (!window.confirm(a84_t(a84_tasks[id] && a84_tasks[id].posterKey === myKey ? 'askConfirm' : 'askDeliver'))) return;

    const cur = await a84_fetchTask(id);
    if (!cur.ok) { a84_toast(a84_t('netFail')); return; }
    const t = cur.task;
    if (!t) { delete a84_tasks[id]; a84_toast(a84_t('gone')); return; }
    if (t.status !== 'accepted') { a84_tasks[id] = t; a84_toast(a84_t('taken')); return; }
    if (t.posterKey !== myKey && t.acceptedByKey !== myKey) return;

    const now = Date.now();
    const patch = { status: 'completed', completedAt: now, completedBy: myKey, payoutDone: false, updatedAt: now };
    const res = await a84_req('/friendErrands/' + encodeURIComponent(id), 'PATCH', patch);
    if (!res.ok) { a84_toast(a84_t('netFail')); return; }
    const done = Object.assign({}, t, patch);
    a84_tasks[id] = done;

    await a84_ensurePayout(done);

    a84_markNotified(id);
    a84_toast(a84_t(t.posterKey === myKey ? 'donePoster' : 'doneWorker') + (t.cash ? ' (' + t.cash + ')' : ''));
  }

  // ส่งแต้มรางวัลเข้าคิวของผู้รับงาน (payoutId คงที่ต่องาน จึงส่งซ้ำได้ปลอดภัย)
  async function a84_ensurePayout(t) {
    if (!t || t.status !== 'completed' || t.payoutDone === true) return;
    const pts = a84_cleanPoints(t.points);
    let ok = true;
    if (pts > 0 && t.acceptedByKey) {
      ok = await a84_sendPayout(t.acceptedByKey, 'a84p_' + t.id, {
        taskId: t.id, kind: 'reward', points: pts,
        title: String(t.title || '').slice(0, 80),
        fromName: String(t.posterName || ''), ts: Date.now()
      });
    }
    if (ok) {
      const r = await a84_req('/friendErrands/' + encodeURIComponent(t.id), 'PATCH', { payoutDone: true });
      if (r.ok && a84_tasks[t.id]) a84_tasks[t.id].payoutDone = true;
    }
  }

  async function a84_doCancel(id, asAdmin) {
    const myKey = a84_myKey();
    if (!window.confirm(a84_t(asAdmin ? 'askDelete' : 'askCancel'))) return;

    const cur = await a84_fetchTask(id);
    if (!cur.ok) { a84_toast(a84_t('netFail')); return; }
    const t = cur.task;
    if (!t) { delete a84_tasks[id]; a84_toast(a84_t('gone')); return; }

    const isPoster = t.posterKey === myKey;
    if (!asAdmin) {
      if (!isPoster) return;
      if (t.status === 'completed') { a84_tasks[id] = t; a84_toast(a84_t('cannotCancel')); return; }
    } else if (!a84_isAdmin()) {
      return;
    }

    const res = await a84_req('/friendErrands/' + encodeURIComponent(id), 'DELETE');
    if (!res.ok) { a84_toast(a84_t('netFail')); return; }
    delete a84_tasks[id];

    const pts = a84_cleanPoints(t.points);
    const needsRefund = t.status !== 'completed' && pts > 0;
    if (needsRefund) {
      if (isPoster) {
        const u = a84_user();
        u.points = (Number(u.points) || 0) + pts;
        a84_save();
        a84_refreshApp();
      } else {
        // แอดมินลบงานของคนอื่น: ส่งแต้มคืนผ่านคิว ไม่แก้ points ของเจ้าของโดยตรง
        await a84_sendPayout(t.posterKey, 'a84r_' + t.id, {
          taskId: t.id, kind: 'refund', points: pts,
          title: String(t.title || '').slice(0, 80), fromName: 'Admin', ts: Date.now()
        });
      }
    }
    a84_toast(a84_t(asAdmin && !isPoster ? 'deleted' : 'cancelled'));
  }

  /* ---------- Payout queue (รับแต้มเข้าเครื่องตัวเอง) ---------- */
  async function a84_processPayouts() {
    if (a84_payBusy) return;
    const u = a84_user();
    const myKey = a84_myKey();
    if (!u || !myKey) return;
    a84_payBusy = true;
    try {
      const res = await a84_req('/friendTaskPayouts/' + myKey, 'GET');
      if (!res.ok || !res.data || typeof res.data !== 'object') return;

      if (!Array.isArray(u.a84_paidPayouts)) u.a84_paidPayouts = [];
      let gained = 0;
      let refunded = 0;
      const toDelete = [];

      Object.keys(res.data).forEach((pid) => {
        const p = res.data[pid];
        toDelete.push(pid);
        if (!p || typeof p !== 'object') return;
        if (u.a84_paidPayouts.indexOf(pid) !== -1) return;   // เคยรับแล้ว กันรับซ้ำ
        const pts = a84_cleanPoints(p.points);
        if (pts > 0) {
          u.points = (Number(u.points) || 0) + pts;
          if (p.kind === 'refund') refunded += pts; else gained += pts;
        }
        u.a84_paidPayouts.push(pid);
      });

      if (u.a84_paidPayouts.length > a84_PAID_KEEP) {
        u.a84_paidPayouts = u.a84_paidPayouts.slice(-a84_PAID_KEEP);
      }

      if (gained > 0 || refunded > 0) {
        a84_save();                 // บันทึกก่อน แล้วค่อยลบคิว
        a84_refreshApp();
      }
      for (const pid of toDelete) {
        await a84_req('/friendTaskPayouts/' + myKey + '/' + pid, 'DELETE');
      }
      if (gained > 0) a84_toast('⭐ ' + a84_t('gotPoints') + ' +' + gained + ' ' + a84_t('pts'));
      else if (refunded > 0) a84_toast('⭐ ' + a84_t('refundPoints') + ' +' + refunded + ' ' + a84_t('pts'));
      if (a84_isOpen()) a84_renderChrome();
    } finally {
      a84_payBusy = false;
    }
  }

  /* ---------- Notification: ผู้จ้างต้องโอนเงินค่าส่ง ---------- */
  function a84_getNotified() {
    const myKey = a84_myKey();
    try {
      const raw = a84_lsGet(a84_NOTIFIED_PREFIX + myKey, null);
      return raw === null ? null : JSON.parse(raw);
    } catch (e) { return []; }
  }

  function a84_markNotified(id) {
    const myKey = a84_myKey();
    if (!myKey) return;
    let arr = a84_getNotified();
    if (!Array.isArray(arr)) arr = [];
    if (arr.indexOf(id) === -1) arr.push(id);
    a84_lsSet(a84_NOTIFIED_PREFIX + myKey, JSON.stringify(arr.slice(-200)));
  }

  function a84_checkPayNotices() {
    const myKey = a84_myKey();
    if (!myKey) return;
    const mine = Object.values(a84_tasks).filter((t) => t.status === 'completed' && t.posterKey === myKey);
    let notified = a84_getNotified();
    if (notified === null) {
      // เปิดใช้ครั้งแรก: ทำเครื่องหมายงานเก่าทั้งหมดโดยไม่เด้งแจ้งเตือนย้อนหลัง
      a84_lsSet(a84_NOTIFIED_PREFIX + myKey, JSON.stringify(mine.map((t) => t.id)));
      return;
    }
    for (const t of mine) {
      if (notified.indexOf(t.id) !== -1) continue;
      a84_markNotified(t.id);
      a84_toast('💸 ' + a84_t('payNotice') + ': ' + (t.cash || t.title));
      break; // เด้งทีละงาน
    }
  }

  /* ---------- Polling ---------- */
  async function a84_pollTasks() {
    if (a84_pollBusy || !a84_user()) return;
    a84_pollBusy = true;
    try {
      const res = await a84_req('/friendErrands', 'GET');
      if (!res.ok) return;
      a84_tasks = a84_normalizeTasks(res.data);

      // ลองส่งแต้มรางวัลซ้ำหากรอบก่อนส่งไม่สำเร็จ (ปลอดภัยเพราะ payoutId คงที่)
      const myKey = a84_myKey();
      const pending = Object.values(a84_tasks).filter((t) =>
        t.status === 'completed' && t.payoutDone !== true && (t.posterKey === myKey || t.acceptedByKey === myKey));
      for (const t of pending) await a84_ensurePayout(t);

      a84_checkPayNotices();
      a84_updateDot();
      if (a84_isOpen() && !a84_actBusy) a84_renderAll(false);
    } finally {
      a84_pollBusy = false;
    }
  }

  async function a84_pollAll() {
    await a84_processPayouts();
    await a84_pollTasks();
  }

  /* ---------- Loop แบบ setTimeout (ห้ามใช้ setInterval) ---------- */
  function a84_loop() {
    try {
      a84_ensureNavBtn();
      a84_tickCount += 1;
      if (a84_tickCount % a84_POLL_EVERY_TICKS === 0 && !document.hidden) a84_pollAll();
    } catch (e) {}
    window.a84_loopTimer = setTimeout(a84_loop, a84_TICK_MS);
  }

  function a84_start() {
    if (a84_started) return;
    a84_started = true;
    a84_injectStyles();
    a84_ensureNavBtn();
    a84_pollAll();
    if (window.a84_loopTimer) clearTimeout(window.a84_loopTimer);
    window.a84_loopTimer = setTimeout(a84_loop, a84_TICK_MS);
  }

  /* ---------- Non-destructive hooks ---------- */
  const a84_prevBootApp = window.bootApp;
  window.bootApp = function () {
    const res = typeof a84_prevBootApp === 'function' ? a84_prevBootApp.apply(this, arguments) : undefined;
    setTimeout(() => {
      a84_injectStyles();
      a84_ensureNavBtn();
      a84_pollAll();
    }, 1500);
    return res;
  };

  const a84_prevToggleLang = window.toggleAddonForceLang;
  window.toggleAddonForceLang = function () {
    const res = typeof a84_prevToggleLang === 'function' ? a84_prevToggleLang.apply(this, arguments) : undefined;
    setTimeout(() => {
      const btn = document.getElementById(a84_BTN_ID);
      if (btn) { btn.title = a84_t('navTitle'); btn.setAttribute('aria-label', a84_t('navTitle')); }
      if (a84_isOpen()) a84_renderAll(true);
    }, 120);
    return res;
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && a84_started) a84_pollAll();
  });

  setTimeout(a84_start, a84_START_DELAY_MS);

  window.a84_openTaskBoard = a84_openModal;
})();

/* === 85. CLASS CANCELLED (ยกคลาส) WITH SCREENSHOT PROOF & +2 PTS (a85_) === */
(function a85_init() {
  'use strict';
  if (window.a85_installed) return;
  window.a85_installed = true;

  /* ---------- Constants ---------- */
  const a85_START_DELAY_MS = 1600;      // >= 1600ms เพื่อไม่ให้โดนส่วนที่ 57 ล้างทิ้ง
  const a85_TICK_MS = 2500;             // ลูปตรวจ/ฉีดปุ่มซ้ำ (setTimeout แบบ recursive)
  const a85_MODAL_ID = 'a85CancelClassModal';
  const a85_STYLE_ID = 'a85_styles';
  const a85_BTN_CLASS = 'a85_btn';
  const a85_BADGE_CLASS = 'a85_badge';
  const a85_POINTS = 2;
  const a85_MAX_W = 960;
  const a85_QUALITY = 0.78;
  const a85_MAX_PROOFS = 9;             // เท่ากับขีดจำกัด proofLogs ของส่วนเช็กชื่อเดิม

  let a85_started = false;
  let a85_pendingId = null;
  let a85_imageData = '';
  let a85_busy = false;
  let a85_fileToken = 0;
  let a85_patchTimer = null;

  /* ---------- Language ---------- */
  const a85_TXT = {
    btn:        { th: 'ยกคลาส (+2)', en: 'Cancelled (+2)' },
    badge:      { th: '📢 ยกคลาสแล้ว (+2 แต้ม)', en: '📢 Class cancelled (+2 pts)' },
    title:      { th: '📢 ยกคลาส / ส่งหลักฐาน', en: '📢 Class Cancelled / Proof' },
    hint:       { th: 'เลือกรูปแคปหน้าจอแชทหรือประกาศยกคลาสจากคลังรูปภาพ', en: 'Pick a screenshot of the chat or announcement from your gallery' },
    pickLabel:  { th: 'เลือกรูปหลักฐาน', en: 'Choose proof image' },
    compress:   { th: 'กำลังบีบอัดรูป...', en: 'Compressing image...' },
    ready:      { th: 'พร้อมส่งหลักฐาน', en: 'Ready to submit' },
    readFail:   { th: 'อ่านรูปนี้ไม่สำเร็จ ลองเลือกรูปอื่น (JPG/PNG)', en: 'Could not read this image. Try another (JPG/PNG).' },
    confirm:    { th: 'ยืนยันยกคลาส & รับ +2 แต้ม', en: 'Confirm cancellation & get +2 pts' },
    close:      { th: 'ปิด', en: 'Close' },
    needImage:  { th: 'กรุณาเลือกรูปหลักฐานก่อน', en: 'Please choose a proof image first' },
    needLogin:  { th: 'กรุณาเข้าสู่ระบบก่อน', en: 'Please log in first' },
    gone:       { th: 'ไม่พบรายการวิชานี้แล้ว', en: 'This class no longer exists' },
    already:    { th: 'วิชานี้ของวันนี้ถูกเช็กชื่อ/ยกคลาสไปแล้ว', en: 'This class is already checked in or cancelled today' },
    saveFail:   { th: 'บันทึกไม่สำเร็จ (พื้นที่เก็บข้อมูลอาจเต็ม) ยังไม่ได้รับแต้ม ลองใหม่อีกครั้ง', en: 'Save failed (storage may be full). No points awarded. Please retry.' },
    successFn:  { th: (n) => `บันทึกยกคลาส ${n} สำเร็จ! +2 แต้ม`, en: (n) => `Class "${n}" cancelled and logged! +2 pts` }
  };

  function a85_isEn() {
    if (typeof window._forceAddonLang === 'string') return window._forceAddonLang.toLowerCase() === 'en';
    try {
      if (typeof currentUser !== 'undefined' && currentUser && currentUser.settings && currentUser.settings.lang) {
        return String(currentUser.settings.lang).toLowerCase() === 'en';
      }
    } catch (e) {}
    return false;
  }

  function a85_t(key) {
    const row = a85_TXT[key];
    if (!row) return '';
    return a85_isEn() ? row.en : row.th;
  }

  /* ---------- Data helpers ---------- */
  function a85_user() {
    try { return (typeof currentUser !== 'undefined' && currentUser) ? currentUser : null; } catch (e) { return null; }
  }

  function a85_today() {
    try { if (typeof window.todayStr === 'function') return window.todayStr(0); } catch (e) {}
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function a85_isScheduledToday(it, today, dow) {
    if (it.date) return it.date === today;
    if (it.type === 'makeup') return false;
    if (it.day !== undefined && it.day !== null && it.day !== '' && Number(it.day) === dow) return true;
    if (Array.isArray(it.days) && it.days.includes(dow)) return true;
    return false;
  }

  function a85_todayItems(u, today) {
    const dow = new Date().getDay();
    return (u.items || []).filter((it) =>
      it && (it.type === 'class' || it.type === 'makeup') && a85_isScheduledToday(it, today, dow)
    );
  }

  function a85_isChecked(it, today) {
    return it.lastCheckedDate === today || (it.type === 'makeup' && Boolean(it.done));
  }

  function a85_isCancelled(it, today) {
    return it.cancelledTodayDate === today;
  }

  /* จับคู่การ์ดกับวิชาด้วย "ชื่อวิชา + เวลาเรียนจริง" (ไม่ใช้ Index) */
  function a85_matchItem(row, items) {
    const rowText = row.textContent || '';
    const rowIsMakeup = /\[ชดเชย\]|\[Make-up\]/.test(rowText);
    let cands = items.filter((it) => {
      const nm = String(it.name || '').trim();
      const st = String(it.start || '').trim();
      const ed = String(it.end || '').trim();
      if (!nm || !st) return false;
      if (!rowText.includes(nm) || !rowText.includes(st)) return false;
      if (ed && !rowText.includes(ed)) return false;
      return true;
    });
    if (!cands.length) return null;
    const typed = cands.filter((it) => (it.type === 'makeup') === rowIsMakeup);
    if (typed.length) cands = typed;
    cands.sort((a, b) => {
      const ac = a.code && rowText.includes(`[${a.code}]`) ? 1 : 0;
      const bc = b.code && rowText.includes(`[${b.code}]`) ? 1 : 0;
      if (ac !== bc) return bc - ac;
      return String(b.name).length - String(a.name).length;
    });
    return cands[0];
  }

  /* ---------- Styles ---------- */
  function a85_injectStyles() {
    if (document.getElementById(a85_STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = a85_STYLE_ID;
    st.textContent = `
      .a85_btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;padding:6px 10px;border-radius:8px;
        border:1px solid #E0A93B;background:#F4C95D;color:#3b2a05;font-size:12px;font-weight:700;cursor:pointer;
        white-space:nowrap;line-height:1.2;transition:filter .15s,transform .1s;}
      .a85_btn:hover{filter:brightness(1.05);}
      .a85_btn:active{transform:scale(.97);}
      .a85_badge{display:inline-block;margin-top:2px;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700;
        background:rgba(244,201,93,.22);border:1px solid #E0A93B;color:#B7791F;}
      #${a85_MODAL_ID}{display:none;position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.6);
        align-items:center;justify-content:center;padding:14px;}
      #${a85_MODAL_ID} .a85_box{width:100%;max-width:420px;max-height:90vh;overflow:auto;border-radius:16px;padding:16px;
        background:var(--card,#fffaf0);color:var(--text,#2b2118);border:1px solid var(--border,#e5d9c3);
        box-shadow:0 12px 40px rgba(0,0,0,.35);}
      #${a85_MODAL_ID} .a85_title{font-size:16px;font-weight:800;margin-bottom:6px;color:#E0A93B;}
      #${a85_MODAL_ID} .a85_subject{font-size:14px;font-weight:700;}
      #${a85_MODAL_ID} .a85_time{font-size:12px;color:var(--muted,#8a7a63);margin-bottom:10px;}
      #${a85_MODAL_ID} .a85_hint{font-size:12px;color:var(--muted,#8a7a63);margin-bottom:8px;}
      #${a85_MODAL_ID} input[type=file]{width:100%;font-size:12px;margin-bottom:8px;}
      #${a85_MODAL_ID} .a85_preview{display:none;width:100%;max-height:260px;object-fit:contain;border-radius:10px;
        border:1px solid var(--border,#e5d9c3);background:rgba(0,0,0,.06);margin-bottom:6px;}
      #${a85_MODAL_ID} .a85_status{font-size:11px;min-height:15px;color:var(--muted,#8a7a63);margin-bottom:10px;}
      #${a85_MODAL_ID} .a85_actions{display:flex;gap:8px;flex-wrap:wrap;}
      #${a85_MODAL_ID} .a85_ok{flex:1;min-width:160px;padding:10px 12px;border-radius:10px;border:1px solid #E0A93B;
        background:#F4C95D;color:#3b2a05;font-size:13px;font-weight:800;cursor:pointer;}
      #${a85_MODAL_ID} .a85_ok:disabled{opacity:.45;cursor:not-allowed;}
      #${a85_MODAL_ID} .a85_close{padding:10px 14px;border-radius:10px;border:1px solid var(--border,#e5d9c3);
        background:transparent;color:var(--text,#2b2118);font-size:13px;font-weight:600;cursor:pointer;}
    `;
    document.head.appendChild(st);
  }

  /* ---------- Inject button / badge into #todayList ---------- */
  function a85_patchToday() {
    const u = a85_user();
    const list = document.getElementById('todayList');
    if (!u || !Array.isArray(u.items) || !list) return;
    a85_injectStyles();

    const today = a85_today();
    const items = a85_todayItems(u, today);

    list.querySelectorAll('.item-row').forEach((row) => {
      const oldBtn = row.querySelector('.' + a85_BTN_CLASS);
      const oldBadge = row.querySelector('.' + a85_BADGE_CLASS);
      const matched = a85_matchItem(row, items);

      if (!matched) {
        if (oldBtn) oldBtn.remove();
        return;
      }

      const info = row.firstElementChild;
      const wrap = row.children[1];

      /* ยกคลาสแล้ว: เปลี่ยนป้ายสถานะ ซ่อนปุ่มทั้งหมด */
      if (a85_isCancelled(matched, today)) {
        if (oldBtn) oldBtn.remove();
        row.querySelectorAll('.badge').forEach((b) => { b.style.display = 'none'; });
        if (wrap) wrap.querySelectorAll('button').forEach((b) => { b.style.display = 'none'; });
        if (info) {
          let badge = oldBadge;
          if (!badge) {
            badge = document.createElement('span');
            badge.className = a85_BADGE_CLASS;
            info.appendChild(badge);
          }
          const txt = a85_t('badge');
          if (badge.textContent !== txt) badge.textContent = txt;
        }
        return;
      }

      /* ไม่ได้ยกคลาส: คืนค่าป้ายเดิมหากเคยซ่อนไว้ */
      if (oldBadge) {
        oldBadge.remove();
        row.querySelectorAll('.badge').forEach((b) => { b.style.display = ''; });
        if (wrap) wrap.querySelectorAll('button').forEach((b) => { b.style.display = ''; });
      }

      /* เช็กชื่อ/เสร็จสิ้นแล้ว → ไม่แสดงปุ่ม */
      if (a85_isChecked(matched, today)) {
        if (oldBtn) oldBtn.remove();
        return;
      }

      if (!wrap || !wrap.querySelector('button')) return;

      let btn = oldBtn;
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-sm ' + a85_BTN_CLASS;
      }
      btn.setAttribute('data-a85-id', String(matched.id));
      const label = a85_t('btn');
      if (btn.textContent !== label) btn.textContent = label;

      const absent = wrap.querySelector('.btn-danger');
      if (absent) {
        if (btn.parentNode !== wrap || absent.nextElementSibling !== btn) absent.insertAdjacentElement('afterend', btn);
      } else if (btn.parentNode !== wrap) {
        wrap.appendChild(btn);
      }
      wrap.style.flexWrap = 'wrap';
    });
  }

  function a85_schedulePatch(delay) {
    if (a85_patchTimer) clearTimeout(a85_patchTimer);
    a85_patchTimer = setTimeout(() => {
      a85_patchTimer = null;
      try { a85_patchToday(); } catch (e) {}
    }, delay || 60);
  }

  /* ---------- Modal ---------- */
  function a85_ensureModal() {
    let m = document.getElementById(a85_MODAL_ID);
    if (m) return m;
    a85_injectStyles();
    m = document.createElement('div');
    m.id = a85_MODAL_ID;
    m.innerHTML = `
      <div class="a85_box" role="dialog" aria-modal="true">
        <div class="a85_title" id="a85_title"></div>
        <div class="a85_subject" id="a85_subject"></div>
        <div class="a85_time" id="a85_time"></div>
        <div class="a85_hint" id="a85_hint"></div>
        <input type="file" id="a85_file" accept="image/*" />
        <img class="a85_preview" id="a85_preview" alt="" />
        <div class="a85_status" id="a85_status"></div>
        <div class="a85_actions">
          <button type="button" class="a85_ok" id="a85_okBtn" disabled></button>
          <button type="button" class="a85_close" id="a85_closeBtn"></button>
        </div>
      </div>`;
    document.body.appendChild(m);

    m.addEventListener('click', (e) => { if (e.target === m) a85_closeModal(); });
    m.querySelector('#a85_closeBtn').addEventListener('click', a85_closeModal);
    m.querySelector('#a85_okBtn').addEventListener('click', a85_confirm);
    m.querySelector('#a85_file').addEventListener('change', a85_onFileChange);
    return m;
  }

  function a85_refreshModalText() {
    const m = document.getElementById(a85_MODAL_ID);
    if (!m) return;
    m.querySelector('#a85_title').textContent = a85_t('title');
    m.querySelector('#a85_hint').textContent = a85_t('hint');
    m.querySelector('#a85_okBtn').textContent = a85_t('confirm');
    m.querySelector('#a85_closeBtn').textContent = a85_t('close');
  }

  function a85_isOpen() {
    const m = document.getElementById(a85_MODAL_ID);
    return !!m && m.style.display !== 'none' && m.style.display !== '';
  }

  function a85_closeModal() {
    const m = document.getElementById(a85_MODAL_ID);
    if (m) m.style.display = 'none';
    a85_pendingId = null;
    a85_imageData = '';
    a85_fileToken += 1;
  }

  function a85_openModal(itemId) {
    const u = a85_user();
    if (!u) return alert(a85_t('needLogin'));
    const it = (u.items || []).find((i) => i && String(i.id) === String(itemId));
    if (!it) return alert(a85_t('gone'));
    const today = a85_today();
    if (a85_isChecked(it, today) || a85_isCancelled(it, today)) return alert(a85_t('already'));

    const m = a85_ensureModal();
    a85_pendingId = it.id;
    a85_imageData = '';
    a85_fileToken += 1;
    a85_refreshModalText();

    m.querySelector('#a85_subject').textContent = `${it.code ? `[${it.code}] ` : ''}${it.name || ''}`;
    m.querySelector('#a85_time').textContent = `${it.start || ''} - ${it.end || ''}`;
    const fileEl = m.querySelector('#a85_file');
    fileEl.value = '';
    const prev = m.querySelector('#a85_preview');
    prev.removeAttribute('src');
    prev.style.display = 'none';
    m.querySelector('#a85_status').textContent = '';
    m.querySelector('#a85_okBtn').disabled = true;
    m.style.display = 'flex';
  }

  /* ---------- Image compress (canvas, max 960px, quality 0.78) ---------- */
  function a85_compressFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read_failed'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('decode_failed'));
        img.onload = () => {
          try {
            let w = img.naturalWidth || img.width;
            let h = img.naturalHeight || img.height;
            if (!w || !h) throw new Error('empty_image');
            if (w > a85_MAX_W) {
              h = Math.round((h * a85_MAX_W) / w);
              w = a85_MAX_W;
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL('image/jpeg', a85_QUALITY));
          } catch (err) {
            reject(err);
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function a85_onFileChange(e) {
    const m = document.getElementById(a85_MODAL_ID);
    if (!m) return;
    const file = e.target.files && e.target.files[0];
    const okBtn = m.querySelector('#a85_okBtn');
    const status = m.querySelector('#a85_status');
    const prev = m.querySelector('#a85_preview');
    a85_imageData = '';
    okBtn.disabled = true;
    if (!file) {
      prev.style.display = 'none';
      status.textContent = '';
      return;
    }
    const token = ++a85_fileToken;
    status.textContent = a85_t('compress');
    a85_compressFile(file).then((dataUrl) => {
      if (token !== a85_fileToken) return;
      a85_imageData = dataUrl;
      prev.src = dataUrl;
      prev.style.display = 'block';
      const kb = Math.round((dataUrl.length * 3) / 4 / 1024);
      status.textContent = `${a85_t('ready')} (~${kb} KB)`;
      okBtn.disabled = false;
    }).catch(() => {
      if (token !== a85_fileToken) return;
      prev.style.display = 'none';
      status.textContent = a85_t('readFail');
    });
  }

  /* ---------- Confirm: proof log + mark done + +2 pts ---------- */
  function a85_persist() {
    if (typeof saveCurrentUser === 'function') return saveCurrentUser();
    if (typeof window.saveCurrentUser === 'function') return window.saveCurrentUser();
  }

  function a85_confirm() {
    if (a85_busy) return;
    const u = a85_user();
    if (!u) return alert(a85_t('needLogin'));
    if (!a85_imageData) return alert(a85_t('needImage'));

    const it = (u.items || []).find((i) => i && String(i.id) === String(a85_pendingId));
    if (!it) { a85_closeModal(); return alert(a85_t('gone')); }

    const today = a85_today();
    if (a85_isChecked(it, today) || a85_isCancelled(it, today)) {
      a85_closeModal();
      return alert(a85_t('already'));
    }

    a85_busy = true;

    /* snapshot สำหรับ rollback หากบันทึกไม่สำเร็จ */
    const prevProofs = Array.isArray(u.proofLogs) ? u.proofLogs.slice() : null;
    const prevPoints = u.points;
    const prevChecked = it.lastCheckedDate;
    const prevCancelled = it.cancelledTodayDate;
    const prevDone = it.done;

    try {
      const title = `${it.code ? `[${it.code}] ` : ''}${it.name || ''}`;
      const timeRange = `${it.start || ''}-${it.end || ''}`;
      if (!Array.isArray(u.proofLogs)) u.proofLogs = [];
      u.proofLogs.unshift({
        id: 'pf_' + Date.now(),
        type: 'class_cancelled',
        title: title,
        subject: it.name || '',
        date: today,
        time: timeRange,
        note: a85_isEn() ? `Class cancelled (${timeRange})` : `ยกคลาส (${timeRange})`,
        image: a85_imageData,
        photo: a85_imageData,          // IG Grid เดิมอ่านจากฟิลด์ photo
        gpsStatus: '',
        points: a85_POINTS,
        pts: a85_POINTS,               // IG Grid เดิมอ่านจากฟิลด์ pts
        reports: [],
        penalized: false,
        timeStr: new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
      });
      if (u.proofLogs.length > a85_MAX_PROOFS) u.proofLogs = u.proofLogs.slice(0, a85_MAX_PROOFS);

      it.lastCheckedDate = today;
      it.cancelledTodayDate = today;
      if (it.type === 'makeup') it.done = true;

      u.points = (Number(u.points) || 0) + a85_POINTS;

      a85_persist();
    } catch (err) {
      if (prevProofs) u.proofLogs = prevProofs; else delete u.proofLogs;
      u.points = prevPoints;
      it.lastCheckedDate = prevChecked;
      it.cancelledTodayDate = prevCancelled;
      it.done = prevDone;
      a85_busy = false;
      alert(a85_t('saveFail'));
      return;
    }

    const name = it.name || '';
    a85_busy = false;
    a85_closeModal();
    try { if (typeof fireConfetti === 'function') fireConfetti(); } catch (e) {}
    try { if (typeof renderAll === 'function') renderAll(); } catch (e) {}
    a85_patchToday();
    a85_schedulePatch(150);
    alert(a85_isEn() ? a85_TXT.successFn.en(name) : a85_TXT.successFn.th(name));
  }

  /* ---------- Click delegation ---------- */
  document.addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('.' + a85_BTN_CLASS) : null;
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    a85_openModal(b.getAttribute('data-a85-id'));
  }, true);

  /* ---------- Loop แบบ setTimeout recursive ---------- */
  function a85_loop() {
    try {
      if (!document.hidden) a85_patchToday();
    } catch (e) {}
    window.a85_loopTimer = setTimeout(a85_loop, a85_TICK_MS);
  }

  function a85_start() {
    if (a85_started) return;
    a85_started = true;
    a85_injectStyles();
    a85_patchToday();
    if (window.a85_loopTimer) clearTimeout(window.a85_loopTimer);
    window.a85_loopTimer = setTimeout(a85_loop, a85_TICK_MS);
  }

  /* ---------- Non-destructive hooks ---------- */
  const a85_prevRenderAll = window.renderAll;
  if (typeof a85_prevRenderAll === 'function') {
    window.renderAll = function () {
      const res = a85_prevRenderAll.apply(this, arguments);
      a85_schedulePatch(60);
      return res;
    };
  }

  const a85_prevBootApp = window.bootApp;
  window.bootApp = function () {
    const res = typeof a85_prevBootApp === 'function' ? a85_prevBootApp.apply(this, arguments) : undefined;
    setTimeout(() => {
      a85_injectStyles();
      a85_patchToday();
    }, 1700);
    return res;
  };

  const a85_prevToggleLang = window.toggleAddonForceLang;
  window.toggleAddonForceLang = function () {
    const res = typeof a85_prevToggleLang === 'function' ? a85_prevToggleLang.apply(this, arguments) : undefined;
    setTimeout(() => {
      a85_patchToday();
      if (a85_isOpen()) a85_refreshModalText();
    }, 120);
    return res;
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && a85_started) a85_schedulePatch(100);
  });

  setTimeout(a85_start, a85_START_DELAY_MS);

  window.a85_openCancelClass = a85_openModal;
})();

/* ==========================================================================
   86. iOS SAFARI USER-GESTURE CAMERA FIX (เช็กชื่อเข้าเรียน: กดปุ๊บ กล้องเด้งปั๊บ)
   --------------------------------------------------------------------------
   สาเหตุ: attendClass / attendMakeupClass เดิมมี await (ดึง GPS) คั่นก่อนเปิดกล้อง
           iOS Safari จึงตัดสิทธิ์ User Gesture แล้วบล็อก input[capture].click()
   วิธีแก้: ครอบทับแบบ Non-destructive เฉพาะ attended === true
           1) ตรวจเงื่อนไขเบื้องต้น (เช็กซ้ำ / ช่วงเวลา) แบบ Synchronous ไม่มี await
           2) สร้าง <input type="file" accept="image/*" capture="environment"> แล้ว .click() ทันที (0ms)
           3) ดึง GPS ขนานไปกับการถ่ายรูป เมื่อถ่ายเสร็จจึงนำพิกัดมาตรวจระยะแล้วบันทึกผล
           attended !== true (ขาดเรียน) ส่งต่อให้ฟังก์ชันเดิมทั้งหมด ไม่แตะต้อง
   ตัวแปร/ฟังก์ชันทั้งหมดขึ้นต้นด้วย a86_ — ส่วนที่ 1-85 ไม่ถูกแก้ไข (Append-Only)
   ========================================================================== */
(function a86_iosGestureCameraFix() {
  'use strict';
  if (window.a86_installed) return;
  window.a86_installed = true;

  const a86_POINTS = 5;
  const a86_HP_GAIN = 5;
  const a86_EXP_CLASS = 25;
  const a86_MAKEUP_GIVES_EXP = false;      // ระบบเดิมของคาบชดเชยไม่มี EXP จึงคงไว้ตามเดิม (เปลี่ยนเป็น true ถ้าต้องการให้ +25 EXP ด้วย)
  const a86_MAX_PROOFS = 9;                // เท่ากับขีดจำกัด proofLogs ของส่วนเช็กชื่อเดิม
  const a86_MAX_DIM = 540;                 // ย่อรูปประหยัด RAM บน iOS
  const a86_JPEG_QUALITY = 0.65;
  const a86_FOCUS_CANCEL_DELAY_MS = 1800;  // ใช้เฉพาะ fallback ตรวจจับกดยกเลิกในเบราว์เซอร์เก่าที่ไม่มี event 'cancel'
  const a86_FOCUS_ARM_DELAY_MS = 900;      // กัน focus ปลอมที่เกิดทันทีหลังสั่งเปิดกล้อง
  const a86_GPS_TIMEOUT_MS = 10000;

  /* ---------- ข้อความ 2 ภาษา ---------- */
  const a86_TXT = {
    already:   { th: 'คุณเช็คชื่อวิชานี้ของวันนี้ไปแล้ว!', en: 'You have already checked in for this class today!' },
    alreadyMk: { th: 'คุณเช็คชื่อคาบเรียนชดเชยนี้ไปแล้ว!', en: 'You have already checked in for this make-up class!' },
    alreadyFn: {
      th: (n, s, e) => `วิชานี้ (${n} เวลา ${s}-${e}) ได้เช็กชื่อและรับแต้มของวันนี้ไปแล้ว ไม่สามารถเช็กชื่อซ้ำในวันเดียวกันได้`,
      en: (n, s, e) => `This class (${n} ${s}-${e}) has already been checked in today. Duplicate check-ins on the same day are blocked.`
    },
    windowFn: {
      th: (n, s, e) => `หมดเวลาหรือยังไม่ถึงเวลาเช็กชื่อ!\nวิชา ${n} (${s}-${e}) เช็กชื่อได้เฉพาะช่วงก่อนเริ่ม 15 นาที จนถึงหลังเริ่ม 45 นาทีเท่านั้น`,
      en: (n, s, e) => `Outside check-in window!\nClass ${n} (${s}-${e}) allows check-in from 15 mins before start up to 45 mins after start.`
    },
    windowMkFn: {
      th: (n, s, e) => `หมดเวลาหรือยังไม่ถึงเวลาเช็กชื่อ!\nคาบชดเชย ${n} (${s}-${e}) เช็กชื่อได้เฉพาะช่วงก่อนเริ่ม 15 นาที จนถึงหลังเริ่ม 45 นาทีเท่านั้น`,
      en: (n, s, e) => `Outside check-in window!\nMake-up class ${n} (${s}-${e}) allows check-in from 15 mins before start up to 45 mins after start.`
    },
    noGeo:     { th: 'อุปกรณ์ไม่รองรับ GPS ไม่สามารถเช็กชื่อได้', en: 'Device does not support GPS. Check-in is not possible.' },
    needGps:   { th: 'กรุณาเปิด GPS (Location) และอนุญาตสิทธิ์ตำแหน่งที่ตั้งก่อนกดเข้าเรียนครับ', en: 'Please enable GPS (Location) permission before checking in.' },
    farFn: {
      th: (place, d, r) => `เช็กชื่อไม่ผ่าน! คุณอยู่ห่างจาก "${place}" ประมาณ ${d.toLocaleString()} เมตร (อนุญาตไม่เกิน ${r.toLocaleString()} เมตร)`,
      en: (place, d, r) => `Check-in failed! You are ${d.toLocaleString()} m away from "${place}" (max ${r.toLocaleString()} m).`
    },
    gpsOkFn: {
      th: (place, d) => `ยืนยันพิกัด GPS แล้ว: ${place} (ห่าง ${d.toLocaleString()} ม.)`,
      en: (place, d) => `GPS Verified: ${place} (${d.toLocaleString()} m away)`
    },
    gpsRawFn: {
      th: (la, ln, ac) => `พิกัด GPS: ${la}, ${ln} (±${ac}m)`,
      en: (la, ln, ac) => `GPS: ${la}, ${ln} (±${ac}m)`
    },
    gpsNone:   { th: 'ไม่มีข้อมูลพิกัด GPS ยืนยัน', en: 'No Verified GPS Coordinates' },
    campusFallback: { th: 'สถานที่เรียน', en: 'Campus' },
    stampClassFn: { th: (n) => `เข้าเรียน: ${n}`, en: (n) => `Attended: ${n}` },
    stampMkFn:    { th: (n) => `เรียนชดเชย: ${n}`, en: (n) => `Make-up Class: ${n}` },
    camBlocked: { th: 'เบราว์เซอร์ไม่อนุญาตให้เปิดกล้อง', en: 'The browser did not allow the camera to open.' },
    imgReadFail: { th: 'อ่านไฟล์รูปไม่สำเร็จ', en: 'Could not read the photo file.' },
    imgProcFail: { th: 'ประมวลผลรูปภาพไม่สำเร็จ', en: 'Could not process the photo.' },
    camFailFn: {
      th: (err) => `ยกเลิกการเช็กชื่อ: ${err} (ต้องถ่ายรูปสดยืนยันเท่านั้นจึงจะได้แต้ม)`,
      en: (err) => `Check-in cancelled: ${err} (Live photo proof is required to earn points).`
    },
    saveFail:  { th: 'บันทึกการเช็กชื่อไม่สำเร็จ กรุณาลองใหม่อีกครั้ง', en: 'Could not save the check-in. Please try again.' },
    okClassFn: {
      th: (n) => `ยืนยันเข้าเรียน ${n} สำเร็จ! +5 แต้ม (โพสต์ลงแคตตาล็อกหลักฐานแล้ว)`,
      en: (n) => `Class ${n} check-in confirmed! +5 pts (posted to Proof Gallery).`
    },
    okMkFn: {
      th: (n) => `ยืนยันเข้าเรียนชดเชย ${n} สำเร็จ! +5 แต้ม (โพสต์ลงคลังหลักฐานแล้ว)`,
      en: (n) => `Make-up class ${n} check-in confirmed! +5 pts (posted to Proof Gallery).`
    }
  };

  function a86_isEn() {
    if (typeof window._forceAddonLang === 'string') return window._forceAddonLang.toLowerCase() === 'en';
    try {
      if (typeof currentUser !== 'undefined' && currentUser && currentUser.settings && currentUser.settings.lang) {
        return String(currentUser.settings.lang).toLowerCase() === 'en';
      }
    } catch (e) {}
    return false;
  }

  function a86_t(key) {
    const row = a86_TXT[key];
    if (!row) return '';
    return a86_isEn() ? row.en : row.th;
  }

  function a86_tf(key) {
    const row = a86_TXT[key];
    if (!row) return '';
    const fn = a86_isEn() ? row.en : row.th;
    return fn.apply(null, Array.prototype.slice.call(arguments, 1));
  }

  /* ---------- Utilities ---------- */
  function a86_user() {
    try {
      if (typeof currentUser !== 'undefined' && currentUser && Array.isArray(currentUser.items)) return currentUser;
    } catch (e) {}
    return null;
  }

  function a86_today() {
    if (typeof window.todayStr === 'function') return window.todayStr();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function a86_mins(t) {
    if (typeof window.timeToMins === 'function') return window.timeToMins(t);
    const p = String(t || '0:0').split(':').map(Number);
    return (p[0] || 0) * 60 + (p[1] || 0);
  }

  function a86_keyPart(v) {
    return String(v == null ? '' : v).trim().toLowerCase().replace(/\s+/g, '');
  }

  // ต้องตรงกับ buildDailyClaimKey ของส่วนที่ 21 เพื่อให้ระบบกันเช็กซ้ำ/กันลบแล้วสร้างใหม่ยังทำงานร่วมกัน
  function a86_claimKey(today, it) {
    return `${today}_${a86_keyPart(it.code)}_${a86_keyPart(it.name)}_${a86_keyPart(it.start)}-${a86_keyPart(it.end)}`;
  }

  function a86_prepClaimList(u, today) {
    if (!Array.isArray(u.dailyClaimedClasses)) u.dailyClaimedClasses = [];
    u.dailyClaimedClasses = u.dailyClaimedClasses.filter((k) => String(k).startsWith(`${today}_`));
  }

  function a86_distance(lat1, lon1, lat2, lon2) {
    if (typeof window.calcDistanceMeters === 'function') return Math.round(window.calcDistanceMeters(lat1, lon1, lat2, lon2));
    const R = 6371e3;
    const toRad = (x) => (x * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return Math.round(R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))));
  }

  function a86_persist() {
    if (typeof window.saveCurrentUser === 'function') return window.saveCurrentUser();
    if (typeof saveCurrentUser === 'function') return saveCurrentUser();
  }

  function a86_changeHp(delta) {
    if (typeof window.changeHp === 'function') return window.changeHp(delta);
    if (typeof changeHp === 'function') return changeHp(delta);
    if (currentUser) currentUser.hp = Math.max(0, Math.min(100, (Number(currentUser.hp == null ? 100 : currentUser.hp)) + delta));
  }

  function a86_confetti() {
    try {
      if (typeof window.fireConfetti === 'function') return window.fireConfetti();
      if (typeof fireConfetti === 'function') return fireConfetti();
    } catch (e) {}
  }

  function a86_rerender() {
    try {
      if (typeof window.renderAll === 'function') window.renderAll();
      else if (typeof renderAll === 'function') renderAll();
    } catch (e) {}
    try {
      const gridModal = document.getElementById('timetableGridModal');
      if (gridModal && gridModal.style.display === 'flex' && typeof window.openTimetableGrid === 'function') {
        window.openTimetableGrid();
      }
    } catch (e) {}
  }

  /* ---------- ล็อก/ปลดล็อกปุ่มเช็กชื่อ ---------- */
  let a86_busy = false;
  let a86_lockedBtns = [];

  function a86_lockButtons() {
    a86_lockedBtns = [];
    try {
      const list = document.querySelectorAll(
        'button[onclick*="attendClass("], button[onclick*="attendMakeupClass("], .addon-mk-attend-btn'
      );
      Array.prototype.forEach.call(list, (b) => {
        if (!b.disabled) {
          b.disabled = true;
          a86_lockedBtns.push(b);
        }
      });
    } catch (e) {}
  }

  function a86_unlock() {
    a86_busy = false;
    a86_lockedBtns.forEach((b) => { try { b.disabled = false; } catch (e) {} });
    a86_lockedBtns = [];
  }

  /* ---------- GPS แบบขนาน (เริ่มทันทีหลังสั่งเปิดกล้อง, ไม่ reject) ---------- */
  function a86_startGps() {
    const st = { done: false, pos: null, err: null, promise: null };
    st.promise = new Promise((resolve) => {
      const ok = (p) => { st.pos = p; st.done = true; resolve(st); };
      const bad = (e) => { st.err = e || new Error('gps'); st.done = true; resolve(st); };
      if (!navigator.geolocation) return bad(new Error('nogeo'));
      try {
        navigator.geolocation.getCurrentPosition(ok, bad, {
          enableHighAccuracy: true,
          timeout: a86_GPS_TIMEOUT_MS,
          maximumAge: 0
        });
      } catch (e) {
        bad(e);
      }
    });
    return st;
  }

  /* ---------- ถ่ายรูป: สร้าง input + click() แบบ Synchronous ในจังหวะกด ---------- */
  // คืน { promise, cancel } — promise: resolve(dataURL) | resolve(null)=ผู้ใช้ยกเลิก | reject(ข้อความ)
  function a86_openCameraNow(labelText, gpsState) {
    let settled = false;
    let inp = null;
    let resolveFn = null;
    let rejectFn = null;
    let focusTimer = null;
    const openedAt = Date.now();

    const promise = new Promise((res, rej) => { resolveFn = res; rejectFn = rej; });

    function cleanup() {
      if (focusTimer) { clearTimeout(focusTimer); focusTimer = null; }
      window.removeEventListener('focus', onFocusBack, true);
      document.removeEventListener('visibilitychange', onVisible, true);
      try { if (inp) inp.value = ''; } catch (e) {}
      try { if (inp) inp.remove(); } catch (e) {}
      inp = null;
    }
    function finishOk(val) { if (settled) return; settled = true; cleanup(); resolveFn(val); }
    function finishCancel() { if (settled) return; settled = true; cleanup(); resolveFn(null); }
    function finishErr(msg) { if (settled) return; settled = true; cleanup(); rejectFn(msg); }

    // fallback สำหรับเบราว์เซอร์ที่ไม่ยิง 'cancel' (iOS เก่า): กลับมาหน้าเว็บแล้วไม่มีไฟล์ = ยกเลิก
    // ไม่ตัดสินว่ายกเลิกระหว่างรอ GPS (กล่องขอสิทธิ์ตำแหน่งทำให้ focus กระพริบได้)
    function scheduleCancelCheck() {
      if (settled) return;
      if (focusTimer) clearTimeout(focusTimer);
      focusTimer = setTimeout(function check() {
        focusTimer = null;
        if (settled) return;
        if (inp && inp.files && inp.files.length) return;         // มีไฟล์แล้ว รอ change
        if (gpsState && !gpsState.done) { focusTimer = setTimeout(check, 700); return; }
        if (document.visibilityState && document.visibilityState !== 'visible') return;
        finishCancel();
      }, a86_FOCUS_CANCEL_DELAY_MS);
    }
    function onFocusBack() {
      if (Date.now() - openedAt < a86_FOCUS_ARM_DELAY_MS) return;
      scheduleCancelCheck();
    }
    function onVisible() {
      if (document.visibilityState === 'visible' && Date.now() - openedAt >= a86_FOCUS_ARM_DELAY_MS) scheduleCancelCheck();
    }

    try {
      inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/*';
      inp.setAttribute('capture', 'environment');
      inp.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0.01;z-index:20001;';

      inp.addEventListener('change', function (e) {
        const f = e && e.target && e.target.files && e.target.files[0];
        if (!f) return finishCancel();
        a86_processPhoto(f, labelText).then(finishOk, (m) => finishErr(m));
      }, { once: true });
      inp.addEventListener('cancel', finishCancel, { once: true });

      document.body.appendChild(inp);
      window.addEventListener('focus', onFocusBack, true);
      document.addEventListener('visibilitychange', onVisible, true);

      inp.click();    // ← จังหวะ 0ms ภายใน User Gesture เดิม
    } catch (err) {
      finishErr(a86_t('camBlocked'));
    }

    return { promise, cancel: finishCancel };
  }

  // ย่อรูป + ประทับเวลา (ใช้ Object URL แทน FileReader dataURL เพื่อลดการใช้ RAM บน iOS)
  function a86_processPhoto(file, labelText) {
    return new Promise((resolve, reject) => {
      let objUrl = '';
      const img = new Image();
      const free = () => {
        try { if (objUrl) URL.revokeObjectURL(objUrl); } catch (e) {}
        objUrl = '';
        try { img.onload = null; img.onerror = null; img.src = ''; } catch (e) {}
      };
      img.onerror = () => { free(); reject(a86_t('imgReadFail')); };
      img.onload = () => {
        try {
          const w0 = img.naturalWidth || img.width || a86_MAX_DIM;
          const h0 = img.naturalHeight || img.height || a86_MAX_DIM;
          const scale = Math.min(1, a86_MAX_DIM / Math.max(w0, h0, 1));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(w0 * scale));
          c.height = Math.max(1, Math.round(h0 * scale));
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, c.width, c.height);
          const stampTime = new Date().toLocaleString(a86_isEn() ? 'en-GB' : 'th-TH', {
            day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
          });
          ctx.fillStyle = 'rgba(2,6,23,0.8)';
          ctx.fillRect(0, Math.max(0, c.height - 34), c.width, 34);
          ctx.fillStyle = '#34d399';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText(`✓ ${labelText} | ${stampTime}`, 10, c.height - 12);
          const out = c.toDataURL('image/jpeg', a86_JPEG_QUALITY);
          c.width = 0;
          c.height = 0;
          free();
          resolve(out);
        } catch (e) {
          free();
          reject(a86_t('imgProcFail'));
        }
      };
      try {
        objUrl = URL.createObjectURL(file);
        img.src = objUrl;
      } catch (e) {
        free();
        reject(a86_t('imgReadFail'));
      }
    });
  }

  /* ---------- ตัวหลัก: kind = 'class' | 'makeup' ---------- */
  // ส่วนที่รันแบบ Synchronous (ก่อนถึง await ตัวแรก) ต้องจบที่ inp.click() เท่านั้น
  function a86_checkin(kind, id) {
    const isMk = kind === 'makeup';
    const u = a86_user();
    if (!u) return Promise.resolve();
    if (a86_busy) return Promise.resolve();

    const it = u.items.find((i) => i && String(i.id) === String(id) && (!isMk || i.type === 'makeup'));
    if (!it) return Promise.resolve();

    const today = a86_today();

    /* 1) เช็กชื่อซ้ำ (Synchronous) */
    if (isMk) {
      if (it.lastCheckedDate === today || it.done) {
        alert(a86_t('alreadyMk'));
        return Promise.resolve();
      }
    } else {
      a86_prepClaimList(u, today);
      const claimKey0 = a86_claimKey(today, it);
      if (it.lastCheckedDate === today || u.dailyClaimedClasses.indexOf(claimKey0) !== -1) {
        alert(a86_tf('alreadyFn', it.name, it.start, it.end));
        return Promise.resolve();
      }
    }

    /* 2) ช่วงเวลาเรียน (Synchronous) */
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const startMins = a86_mins(it.start);
    const endMins = a86_mins(it.end);
    if (nowMins < startMins - 15 || nowMins > Math.max(startMins + 45, endMins)) {
      alert(a86_tf(isMk ? 'windowMkFn' : 'windowFn', it.name, it.start, it.end));
      return Promise.resolve();
    }

    /* 3) เช็กว่าอุปกรณ์รองรับ GPS เมื่อเปิดตรวจพิกัดไว้ (Synchronous) */
    const gpsCfg = u.campusGps;
    const gpsRequired = !!(gpsCfg && gpsCfg.enabled && !isNaN(Number(gpsCfg.lat)) && !isNaN(Number(gpsCfg.lng)));
    if (gpsRequired && !navigator.geolocation) {
      alert(a86_t('noGeo'));
      return Promise.resolve();
    }

    /* 4) ล็อกปุ่ม + เปิดกล้องทันที (0ms) — ห้ามมี await ก่อนบรรทัดนี้ */
    a86_busy = true;
    a86_lockButtons();
    const stampLabel = isMk ? a86_tf('stampMkFn', it.name) : a86_tf('stampClassFn', it.name);
    // GPS ต้องเริ่มหลังสั่งเปิดกล้อง แต่อยู่ใน tick เดียวกัน: สร้างตัวถือสถานะก่อนเพื่อให้ fallback cancel อ้างอิงได้
    const gpsState = { done: false };
    const cam = a86_openCameraNow(stampLabel, gpsState);
    const realGps = a86_startGps();                     // 5) GPS ขนานกับการถ่ายรูป
    realGps.promise.then(() => { gpsState.done = true; });

    return a86_finish(kind, it, id, today, cam.promise, realGps).catch((err) => {
      try { console.error('a86 check-in error', err); } catch (e) {}
      a86_unlock();
    });
  }

  async function a86_finish(kind, it, id, today, photoPromise, gps) {
    const isMk = kind === 'makeup';
    let photoUrl = null;

    try {
      photoUrl = await photoPromise;
    } catch (errMsg) {
      a86_unlock();
      alert(a86_tf('camFailFn', errMsg));
      return;
    }

    /* ผู้ใช้กดยกเลิกกล้อง: ปลดล็อกทันที ไม่ให้แต้ม */
    if (!photoUrl) {
      a86_unlock();
      return;
    }

    /* ถ่ายเสร็จแล้ว จึงรอผล GPS (ปกติเสร็จไปแล้วระหว่างถ่ายรูป) */
    const u = a86_user();
    if (!u) { a86_unlock(); return; }
    const gpsCfg = u.campusGps;
    const gpsRequired = !!(gpsCfg && gpsCfg.enabled && !isNaN(Number(gpsCfg.lat)) && !isNaN(Number(gpsCfg.lng)));

    if (gpsRequired) {
      await gps.promise;                                // รอได้เต็มที่ (timeout 10 วินาทีอยู่ใน getCurrentPosition)
    } else if (!gps.done) {
      await Promise.race([gps.promise, new Promise((r) => setTimeout(r, 1500))]);   // ไม่บังคับ GPS: รอสั้นๆ ไม่ให้หน่วง
    }

    let captureCoords = null;
    let distanceToCampus = null;
    let gpsStatus = a86_t('gpsNone');

    if (gps.pos && gps.pos.coords) {
      captureCoords = {
        lat: Number(gps.pos.coords.latitude.toFixed(6)),
        lng: Number(gps.pos.coords.longitude.toFixed(6)),
        accuracy: Math.round(gps.pos.coords.accuracy || 0),
        capturedAt: new Date().toISOString()
      };
      gpsStatus = a86_tf('gpsRawFn', captureCoords.lat, captureCoords.lng, captureCoords.accuracy);
    }

    if (gpsRequired) {
      if (!captureCoords) {
        a86_unlock();
        alert(a86_t('needGps'));
        return;
      }
      const radius = Number(gpsCfg.radius || 1500);
      const place = gpsCfg.placeName || a86_t('campusFallback');
      const dist = a86_distance(captureCoords.lat, captureCoords.lng, Number(gpsCfg.lat), Number(gpsCfg.lng));
      if (dist > radius) {
        a86_unlock();
        alert(a86_tf('farFn', place, dist, radius));
        return;
      }
      distanceToCampus = dist;
      gpsStatus = a86_tf('gpsOkFn', place, dist);
    }

    /* ตรวจซ้ำอีกรอบหลังถ่ายเสร็จ (กันกรณีข้อมูลเปลี่ยนระหว่างรอกล้อง เช่น ซิงก์จากคลาวด์) */
    const it2 = u.items.find((i) => i && String(i.id) === String(id) && (!isMk || i.type === 'makeup'));
    if (!it2) { a86_unlock(); return; }
    let claimKey = '';
    if (isMk) {
      if (it2.lastCheckedDate === today || it2.done) { a86_unlock(); alert(a86_t('alreadyMk')); return; }
    } else {
      a86_prepClaimList(u, today);
      claimKey = a86_claimKey(today, it2);
      if (it2.lastCheckedDate === today || u.dailyClaimedClasses.indexOf(claimKey) !== -1) {
        a86_unlock();
        alert(a86_tf('alreadyFn', it2.name, it2.start, it2.end));
        return;
      }
    }

    /* บันทึกผล (พร้อม rollback หากพัง) */
    const prevPoints = u.points;
    const prevHp = u.hp;
    const prevLastChecked = it2.lastCheckedDate;
    const prevDone = it2.done;
    const prevProofs = Array.isArray(u.proofLogs) ? u.proofLogs.slice() : null;
    const prevClaims = Array.isArray(u.dailyClaimedClasses) ? u.dailyClaimedClasses.slice() : null;

    try {
      it2.lastCheckedDate = today;
      it2.done = true;
      u.points = (Number(u.points) || 0) + a86_POINTS;
      a86_changeHp(a86_HP_GAIN);

      if (!Array.isArray(u.proofLogs)) u.proofLogs = [];
      const codePart = it2.code ? `[${it2.code}] ` : '';
      u.proofLogs.unshift({
        id: (isMk ? 'pf_mk_' : 'pf_') + Date.now(),
        type: 'เข้าเรียน',
        title: isMk ? `[ชดเชย] ${codePart}${it2.name}` : `${codePart}${it2.name}`,
        note: isMk ? `เข้าเรียนชดเชยตรงเวลา (${it2.start}-${it2.end})` : `เข้าเรียนตรงเวลา (${it2.start}-${it2.end})`,
        photo: photoUrl,
        gpsStatus: gpsStatus,
        captureCoords: captureCoords,
        distanceToCampus: distanceToCampus,
        factCheckStatus: captureCoords ? 'gps_captured' : 'no_gps',
        pendingPenalty: null,
        pts: a86_POINTS,
        reports: [],
        penalized: false,
        timeStr: new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
      });
      if (u.proofLogs.length > a86_MAX_PROOFS) u.proofLogs = u.proofLogs.slice(0, a86_MAX_PROOFS);

      if (!isMk && u.dailyClaimedClasses.indexOf(claimKey) === -1) u.dailyClaimedClasses.push(claimKey);

      a86_persist();
    } catch (err) {
      u.points = prevPoints;
      u.hp = prevHp;
      it2.lastCheckedDate = prevLastChecked;
      it2.done = prevDone;
      if (prevProofs) u.proofLogs = prevProofs; else delete u.proofLogs;
      if (prevClaims) u.dailyClaimedClasses = prevClaims; else delete u.dailyClaimedClasses;
      a86_unlock();
      alert(a86_t('saveFail'));
      return;
    }

    /* +25 EXP (เหมือน hook ส่วนที่ 30 ที่ครอบ attendClass เดิม) */
    if (!isMk || a86_MAKEUP_GIVES_EXP) {
      try {
        if (typeof window.lfExp30GrantExp === 'function') window.lfExp30GrantExp(a86_EXP_CLASS, isMk ? 'attendMakeupClass' : 'attendClass');
      } catch (e) {}
    }

    const name = it2.name || '';
    a86_unlock();
    a86_confetti();
    a86_rerender();
    alert(isMk ? a86_tf('okMkFn', name) : a86_tf('okClassFn', name));
  }

  /* ---------- Non-destructive wrap ---------- */
  const a86_prevAttendClass = window.attendClass;
  window.attendClass = function (id, attended) {
    if (attended === true) return a86_checkin('class', id);
    return typeof a86_prevAttendClass === 'function' ? a86_prevAttendClass.apply(this, arguments) : undefined;
  };

  const a86_prevAttendMakeupClass = window.attendMakeupClass;
  window.attendMakeupClass = function (id, attended) {
    if (attended === true) return a86_checkin('makeup', id);
    return typeof a86_prevAttendMakeupClass === 'function' ? a86_prevAttendMakeupClass.apply(this, arguments) : undefined;
  };
})();

/* ==========================================================================
   87. FIX: บันทึกวิชาเรียนใหม่แล้วมีวิชาอื่นโผล่แทรกเข้ามาเอง (a87_)
   --------------------------------------------------------------------------
   สาเหตุ: 1) ส่วนที่ 11 / 12 / 32 ต่างตั้ง setTimeout หลัง submit ฟอร์มเพิ่มวิชา
              แล้ว push รายการ "ชดเชย" ซ้ำ (ส่วนที่ 32 ยังสร้าง cls_ios_...)
           2) ส่วนที่ 32 (lfGuard32PersistAndProtectItems) ดึง LocalStorage /
              IndexedDB / Cloud กลับมา Merge ทันทีหลังบันทึก วิชาเก่า/ที่เคยลบเลยเด้งกลับ
   วิธีแก้ (ครอบทับแบบ Non-destructive ไม่แก้ส่วนที่ 1-86):
     A) ล็อก a87_isSavingClass 800ms หลังกดบันทึก — ให้เหลือรายการใหม่ได้ "1 รายการ"
        (ตัวที่ addItem เดิมสร้าง) รายการอื่นที่โผล่เข้ามาในช่วงนี้ถูกลบก่อน save / render
        ถ้าผู้ใช้กดยกเลิกตอนเตือนเวลาชน หรือเวลาไม่ถูกต้อง จะไม่เหลือรายการใหม่เลย
     B) 3 วินาทีหลังเพิ่มวิชา: ห่อ lfGuard32PersistAndProtectItems / syncCloudSocialState
        ไม่ให้ Merge จาก Backup / Cloud ทับ และเขียน Backup (LS + IDB) ให้ตรง items ล่าสุดทันที
     C) alert / Toast ซ้ำถูกกดทิ้ง แสดง Toast เดียวตอนบันทึกสำเร็จ
   ตัวแปร/ฟังก์ชันทั้งหมดขึ้นต้นด้วย a87_ — ส่วนที่ 1-86 ไม่ถูกแก้ไข (Append-Only)
   ========================================================================== */
(function a87_classSaveDedupeFix() {
  'use strict';
  if (window.a87_installed) return;
  window.a87_installed = true;

  const a87_LOCK_MS = 800;
  const a87_RECENT_ADD_MS = 3000;
  const a87_DB_NAME = 'LifeFlowIosTimetableVault32';
  const a87_STORE_NAME = 'itemsBackupStore';
  const a87_LS_PREFIX = 'lf_backup_items_';
  const a87_S32_BANNER_RE = /บันทึกตารางเรียนลงเครื่องและ Cloud สำเร็จ|Class schedule saved to Device & Cloud/;

  let a87_isSavingClass = false;
  let a87_lockTimers = [];
  let a87_baseKeys = null;   // key ของรายการทั้งหมดก่อนกดบันทึก
  let a87_snap = null;       // ค่าในฟอร์มก่อน addItem รีเซ็ตฟอร์ม
  let a87_legitKey = '';     // key ของรายการใหม่ตัวเดียวที่อนุญาต
  let a87_cancelled = false; // ผู้ใช้กดยกเลิกตอนเตือนเวลาชน
  let a87_toastShown = false;
  let a87_alertSeen = 0;
  let a87_lastAddAt = 0;
  let a87_syncGuard = 0;

  /* อ่านอย่างเดียว ไว้ดีบัก */
  try {
    Object.defineProperty(window, 'a87_isSavingClass', { get: function () { return a87_isSavingClass; }, configurable: true });
  } catch (e) {}

  /* ---------- helpers ---------- */
  function a87_user() {
    try { return (typeof currentUser !== 'undefined' && currentUser) ? currentUser : null; } catch (e) { return null; }
  }
  function a87_items() {
    const u = a87_user();
    return u && Array.isArray(u.items) ? u.items : null;
  }
  function a87_isEn() {
    if (typeof window._forceAddonLang === 'string') return window._forceAddonLang.toLowerCase() === 'en';
    const u = a87_user();
    return !!(u && u.settings && String(u.settings.lang || '').toLowerCase() === 'en');
  }
  function a87_sig(it) {
    return [
      it.type || '',
      String(it.code || '').trim().toLowerCase(),
      String(it.name || '').trim().toLowerCase(),
      String(it.day === undefined || it.day === null ? '' : it.day),
      String(it.start || '')
    ].join('|');
  }
  function a87_keyOf(it) {
    if (it.id !== undefined && it.id !== null && String(it.id).trim() !== '') return 'id:' + String(it.id).trim();
    return 'sig:' + a87_sig(it);
  }
  function a87_isClassForm(form) {
    if (!form || form.tagName !== 'FORM') return false;
    if (form.closest && form.closest('#sec-class')) return true;
    return !!form.querySelector('#c_code') || (form.textContent || '').includes('บันทึกตารางเรียน');
  }
  function a87_readSnap() {
    const v = (id) => {
      const el = document.getElementById(id);
      return el && typeof el.value === 'string' ? el.value.trim() : '';
    };
    const s = { code: v('c_code'), name: v('c_name'), day: v('c_day'), start: v('c_start'), end: v('c_end') };
    s.valid = !!(s.code || s.name) && !!s.start && !!s.end && s.end > s.start;
    return s;
  }
  function a87_matchesSnap(it) {
    if (!a87_snap || !it || it.type !== 'class') return false;
    const sameCode = a87_snap.code && String(it.code || '').trim() === a87_snap.code;
    const sameName = a87_snap.name && String(it.name || '').trim() === a87_snap.name;
    return !!(sameCode || sameName) &&
      String(it.day === undefined || it.day === null ? '' : it.day) === String(a87_snap.day) &&
      String(it.start || '') === String(a87_snap.start);
  }
  function a87_freshItems() {
    const items = a87_items();
    if (!items || !a87_baseKeys) return [];
    return items.filter((it) => it && typeof it === 'object' && !a87_baseKeys.has(a87_keyOf(it)));
  }
  function a87_resolveLegit(fresh) {
    if (a87_cancelled || (a87_snap && !a87_snap.valid)) return '';
    if (a87_legitKey && fresh.some((it) => a87_keyOf(it) === a87_legitKey)) return a87_legitKey;
    const pick = fresh.find(a87_matchesSnap) || fresh.find((it) => it.type === 'class');
    return pick ? a87_keyOf(pick) : '';
  }

  /* ---------- Backup LocalStorage + IndexedDB ให้ตรงกับ items ล่าสุด (เขียนทับ ไม่ Merge) ---------- */
  function a87_userId() {
    const u = a87_user();
    if (u) return String(u.id || u.uid || u.username || 'default_user').trim();
    try {
      return String(localStorage.getItem('currentUserId') || localStorage.getItem('lf_last_user_id') || 'default_user').trim();
    } catch (e) { return 'default_user'; }
  }
  function a87_syncBackups() {
    const items = a87_items();
    if (!items || !items.length) return;
    const uid = a87_userId();
    if (!uid) return;
    let clone = [];
    try { clone = JSON.parse(JSON.stringify(items.filter((it) => it && typeof it === 'object'))); } catch (e) { return; }
    if (!clone.length) return;
    const stamp = Date.now();
    try {
      localStorage.setItem(a87_LS_PREFIX + uid, JSON.stringify({ items: clone, updatedAt: stamp }));
      localStorage.setItem('lf_last_user_id', uid);
    } catch (e) {}
    try {
      if (!('indexedDB' in window)) return;
      const req = indexedDB.open(a87_DB_NAME, 1);
      req.onupgradeneeded = function (ev) {
        const db = ev.target.result;
        if (!db.objectStoreNames.contains(a87_STORE_NAME)) db.createObjectStore(a87_STORE_NAME, { keyPath: 'userId' });
      };
      req.onsuccess = function () {
        const db = req.result;
        try {
          const tx = db.transaction(a87_STORE_NAME, 'readwrite');
          tx.objectStore(a87_STORE_NAME).put({ userId: uid, items: clone, updatedAt: stamp });
          tx.oncomplete = function () { db.close(); };
          tx.onerror = function () { db.close(); };
          tx.onabort = function () { db.close(); };
        } catch (e) { try { db.close(); } catch (e2) {} }
      };
      req.onerror = function () {};
    } catch (e) {}
  }

  /* ---------- Toast เดียว ---------- */
  (function a87_injectStyle() {
    if (document.getElementById('a87Style')) return;
    const st = document.createElement('style');
    st.id = 'a87Style';
    /* ซ่อน Toast "บันทึกตารางเรียนลงเครื่องและ Cloud" ของส่วนที่ 32 (กรณีไม่มี showIosInAppBanner) */
    st.textContent = '#lfGuard32SavedToast{display:none !important;}';
    (document.head || document.documentElement).appendChild(st);
  })();

  function a87_showToast(it) {
    const en = a87_isEn();
    const name = (it && (it.name || it.code)) || '';
    const hrs = it && it.hours ? ' (' + it.hours + (en ? ' hrs' : ' ชม.') + ')' : '';
    const msg = en ? '✅ Saved class "' + name + '"' + hrs : '✅ บันทึกวิชา "' + name + '" เรียบร้อยแล้ว' + hrs;
    let t = document.getElementById('a87SavedToast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'a87SavedToast';
      t.style.cssText = [
        'position:fixed', 'bottom:max(20px, env(safe-area-inset-bottom, 20px))', 'left:50%',
        'transform:translateX(-50%)', 'z-index:100002', 'background:rgba(6,78,59,0.96)',
        'border:1.5px solid #34d399', 'color:#ecfdf5', 'padding:10px 16px', 'border-radius:12px',
        'font-size:12.5px', 'font-weight:800', 'box-shadow:0 10px 28px rgba(0,0,0,0.65)',
        'max-width:92vw', 'text-align:center', 'pointer-events:none'
      ].join(';');
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.display = 'block';
    clearTimeout(t._a87Timer);
    t._a87Timer = setTimeout(function () { t.style.display = 'none'; }, 2600);
  }

  /* ---------- A) คัดกรองรายการที่โผล่เกินในช่วงล็อก ---------- */
  function a87_onCommitted(it) {
    a87_lastAddAt = Date.now();
    a87_syncBackups();
    if (!a87_toastShown) {
      a87_toastShown = true;
      a87_showToast(it);
    }
  }

  function a87_sanitize() {
    if (!a87_isSavingClass) return 0;
    const items = a87_items();
    if (!items) return 0;
    const fresh = a87_freshItems();
    if (!fresh.length) return 0;

    const keep = a87_resolveLegit(fresh);
    if (keep && !a87_legitKey) {
      a87_legitKey = keep;
      a87_onCommitted(fresh.find((it) => a87_keyOf(it) === keep));
    }

    const kept = [];
    let keptLegit = false;
    items.forEach((it) => {
      if (!it || typeof it !== 'object') { kept.push(it); return; }
      const k = a87_keyOf(it);
      if (a87_baseKeys.has(k)) { kept.push(it); return; }
      if (keep && k === keep && !keptLegit) { keptLegit = true; kept.push(it); }
    });
    const removed = items.length - kept.length;
    if (removed > 0) items.splice(0, items.length, ...kept);
    return removed;
  }

  function a87_commitCleanState() {
    a87_syncBackups();
    try { if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser(); } catch (e) {}
    try { if (typeof window.renderAll === 'function') window.renderAll(); } catch (e) {}
  }

  function a87_runPass() {
    if (!a87_isSavingClass) return;
    if (a87_sanitize() > 0) a87_commitCleanState();
  }

  function a87_endLock() {
    if (!a87_isSavingClass) return;
    const removed = a87_sanitize();
    if (removed > 0) a87_commitCleanState();
    else if (a87_legitKey) a87_syncBackups();
    a87_isSavingClass = false;
    a87_lockTimers.forEach(clearTimeout);
    a87_lockTimers = [];
    a87_baseKeys = null;
    a87_snap = null;
    a87_legitKey = '';
    a87_cancelled = false;
  }

  function a87_beginLock(form, items) {
    a87_isSavingClass = true;
    a87_baseKeys = new Set(items.filter((it) => it && typeof it === 'object').map(a87_keyOf));
    a87_snap = a87_readSnap();
    a87_legitKey = '';
    a87_cancelled = false;
    a87_toastShown = false;
    a87_alertSeen = 0;
    a87_lockTimers.forEach(clearTimeout);
    a87_lockTimers = [100, 220, 420, 700].map((ms) => setTimeout(a87_runPass, ms));
    a87_lockTimers.push(setTimeout(a87_endLock, a87_LOCK_MS));
  }

  /* capture: ก่อน addItem / ส่วน 11 / 12 (ส่วน 32 ที่ดัก capture ไว้ก่อนหน้ายังทำงานตามเดิม) */
  document.addEventListener('submit', function (e) {
    if (!a87_isClassForm(e.target)) return;
    if (a87_isSavingClass) {          // กดซ้ำระหว่างล็อก 800ms
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    const items = a87_items();
    if (!items) return;
    a87_beginLock(e.target, items);
  }, true);

  /* bubble: หลัง addItem เดิม push เสร็จ (ก่อน setTimeout ของส่วน 11/12/32) ล็อกตัวจริงไว้ทันที */
  document.addEventListener('submit', function (e) {
    if (!a87_isSavingClass || !a87_isClassForm(e.target)) return;
    a87_sanitize();
  }, false);

  /* ---------- confirm: จำว่าผู้ใช้กดยกเลิกตอนเตือนเวลาชน ---------- */
  const a87_origConfirm = window.confirm;
  window.confirm = function () {
    const r = a87_origConfirm.apply(window, arguments);
    if (a87_isSavingClass && r === false) a87_cancelled = true;
    return r;
  };

  /* ---------- C) alert ซ้ำ: ช่วงล็อก ถ้าบันทึกสำเร็จ/ยกเลิกแล้ว ไม่เด้ง alert; ถ้าแค่ error ให้เด้งครั้งเดียว ---------- */
  const a87_origAlert = window.alert;
  window.alert = function () {
    if (a87_isSavingClass) {
      a87_alertSeen++;
      const committed = a87_cancelled || !!a87_legitKey || a87_freshItems().length > 0;
      if (committed || a87_alertSeen > 1) return;
    }
    return a87_origAlert.apply(window, arguments);
  };

  /* Toast ของส่วนที่ 32 ("บันทึกตารางเรียนลงเครื่องและ Cloud สำเร็จ") ถูกแทนด้วย Toast ของส่วนนี้ */
  const a87_prevBanner = window.showIosInAppBanner;
  if (typeof a87_prevBanner === 'function') {
    window.showIosInAppBanner = function (title, body) {
      if (a87_S32_BANNER_RE.test(String(title || '') + ' ' + String(body || ''))) return;
      return a87_prevBanner.apply(this, arguments);
    };
  }

  /* ---------- save / render: คัดกรองก่อนบันทึกและก่อนวาดหน้าจอ ---------- */
  const a87_prevSave = window.saveCurrentUser;
  if (typeof a87_prevSave === 'function') {
    window.saveCurrentUser = function () {
      if (a87_isSavingClass) a87_sanitize();
      return a87_prevSave.apply(this, arguments);
    };
  }

  const a87_prevRender = window.renderAll;
  if (typeof a87_prevRender === 'function') {
    window.renderAll = function () {
      if (a87_isSavingClass) a87_sanitize();
      return a87_prevRender.apply(this, arguments);
    };
  }

  /* ---------- B) 3 วินาทีหลังเพิ่มวิชา: ห้าม Merge Backup / Cloud ทับ ---------- */
  function a87_recent() {
    return a87_syncGuard > 0 || (Date.now() - a87_lastAddAt) < a87_RECENT_ADD_MS;
  }

  const a87_prevPersist = window.lfGuard32PersistAndProtectItems;
  if (typeof a87_prevPersist === 'function') {
    window.lfGuard32PersistAndProtectItems = async function (options) {
      if (a87_recent()) {
        a87_sanitize();
        a87_syncBackups();
        const safeOpts = Object.assign({}, options || {}, { mergeWithBackup: false, syncCloud: false });
        return a87_prevPersist.call(this, safeOpts);
      }
      return a87_prevPersist.apply(this, arguments);
    };
  }

  const a87_prevSync = window.syncCloudSocialState;
  if (typeof a87_prevSync === 'function') {
    window.syncCloudSocialState = async function () {
      const guard = (Date.now() - a87_lastAddAt) < a87_RECENT_ADD_MS;
      if (guard) a87_syncGuard++;
      try {
        return await a87_prevSync.apply(this, arguments);
      } finally {
        if (guard) {
          a87_syncGuard--;
          a87_sanitize();
        }
      }
    };
  }
})();

/* =====================================================================
   88. ระบบ "งานชั้นเรียน" (Classwork & AI Classroom Auto-Fill) (a88_)
   - เมนู "9. งานชั้นเรียน" ใน #catMenu + หน้าต่าง #a88ClassworkModal
   - AI Vision อ่านรูปแคปจาก Google Classroom แล้วกรอกฟอร์มอัตโนมัติ
   - แทรกการ์ดงานใน #todayList ล่วงหน้า 3 วัน (และงานที่เลยกำหนด)
   - ปุ่มเริ่มทำงาน (จับเวลา 24 ชม.) / ส่งหลักฐาน / หัก 1 แต้มต่อชั่วโมงที่เกิน
   ตัวแปร/ฟังก์ชัน/คลาส CSS/ID ขึ้นต้นด้วย a88_ — ส่วนที่ 1-87 ไม่ถูกแก้ไข (Append-Only)
   ===================================================================== */
(function initAddon88() {
  'use strict';
  if (window.a88_initialized) return;
  window.a88_initialized = true;

  const a88_PTS_REWARD = 10;
  const a88_EXP_REWARD = 25;
  const a88_MAX_PROOF_LOGS = 9;
  const a88_PENALTY_CHECK_MS = 30000;

  let a88_loopActive = false;
  let a88_loopTimer = null;
  let a88_lastPenaltyCheck = 0;
  let a88_busyAi = false;
  let a88_busySubmit = false;
  let a88_keyCache = '';
  let a88_pendingProofId = null;
  let a88_courseList = [];

  /* ---------------------------------------------------------------
     ภาษา / helper พื้นฐาน
     --------------------------------------------------------------- */
  function a88_lang() {
    if (window._forceAddonLang === 'en' || window._forceAddonLang === 'th') return window._forceAddonLang;
    try {
      const l = String(currentUser && currentUser.settings && currentUser.settings.lang || '').toLowerCase();
      if (l === 'en' || l === 'th') return l;
    } catch (e) {}
    return 'th';
  }
  function a88_tx(th, en) { return a88_lang() === 'en' ? en : th; }
  function a88_esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function a88_user() {
    try { return (typeof currentUser !== 'undefined' && currentUser) ? currentUser : null; } catch (e) { return null; }
  }
  function a88_list() {
    const u = a88_user();
    if (!u) return [];
    if (!Array.isArray(u.classworks)) u.classworks = [];
    return u.classworks;
  }
  function a88_find(id) { return a88_list().find(function (c) { return c && c.id === id; }) || null; }
  function a88_save() {
    try { if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser(); } catch (e) {}
  }
  function a88_banner(title, body) {
    try {
      if (typeof window.showIosInAppBanner === 'function') { window.showIosInAppBanner(title, body); return; }
    } catch (e) {}
    try { alert(title + (body ? '\n' + body : '')); } catch (e2) {}
  }
  function a88_rerender() {
    try {
      if (typeof window.renderAll === 'function') window.renderAll();
      else a88_injectToday();
    } catch (e) {}
    a88_renderList();
  }
  function a88_pad(n) { return String(n).padStart(2, '0'); }

  /* ---------------------------------------------------------------
     วัน/เวลา Deadline
     --------------------------------------------------------------- */
  function a88_parseDue(cw) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(cw.dueDate || ''));
    if (!m) return null;
    const tm = /^(\d{1,2}):(\d{2})$/.exec(String(cw.dueTime || '23:59')) || [null, '23', '59'];
    return new Date(+m[1], +m[2] - 1, +m[3], +tm[1], +tm[2], 0, 0);
  }
  function a88_daysLeft(cw) {
    const d = a88_parseDue(cw);
    if (!d) return 9999;
    const t = new Date();
    const a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const b = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
    return Math.round((a - b) / 86400000);
  }
  function a88_dueInfo(cw) {
    const d = a88_parseDue(cw);
    const left = a88_daysLeft(cw);
    if (d && Date.now() > d.getTime()) {
      return { text: a88_tx('เลยกำหนดส่งแล้ว', 'Overdue'), level: 'danger' };
    }
    if (left <= 0) return { text: a88_tx('ส่งวันนี้!', 'Due today!'), level: 'danger' };
    if (left === 1) return { text: a88_tx('เหลือเวลาอีก 1 วัน ก่อนส่ง', '1 day left before deadline'), level: 'warn' };
    return {
      text: a88_tx('เหลือเวลาอีก ' + left + ' วัน ก่อนส่ง', left + ' days left before deadline'),
      level: left <= 3 ? 'warn' : 'ok'
    };
  }
  function a88_cdText(endMs) {
    const remain = endMs - Date.now();
    const abs = Math.abs(remain);
    const h = Math.floor(abs / 3600000);
    const m = Math.floor((abs % 3600000) / 60000);
    const s = Math.floor((abs % 60000) / 1000);
    const t = a88_pad(h) + ':' + a88_pad(m) + ':' + a88_pad(s);
    return remain >= 0 ? t : '+' + t;
  }

  /* ---------------------------------------------------------------
     CSS
     --------------------------------------------------------------- */
  function a88_injectStyle() {
    if (document.getElementById('a88_style')) return;
    const st = document.createElement('style');
    st.id = 'a88_style';
    st.textContent = [
      '.a88_overlay{position:fixed;inset:0;z-index:99990;background:rgba(0,0,0,.72);display:none;align-items:stretch;justify-content:center;}',
      '.a88_overlay.a88_open{display:flex;}',
      '.a88_sheet{width:100%;max-width:560px;height:100dvh;max-height:100dvh;background:var(--card,#121216);color:var(--text,#f4f4f6);display:flex;flex-direction:column;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);}',
      '@media(min-width:600px){.a88_overlay{align-items:center;}.a88_sheet{height:92dvh;max-height:92dvh;border-radius:14px;border:1px solid var(--border,#272730);}}',
      '.a88_head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;border-bottom:1px solid var(--border,#272730);}',
      '.a88_head h3{font-size:16px;margin:0;}',
      '.a88_close{min-width:44px;min-height:44px;border-radius:10px;border:1px solid var(--border,#272730);background:var(--card-2,#1a1a20);color:var(--text,#f4f4f6);font-size:15px;cursor:pointer;padding:0 14px;}',
      '.a88_body{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:14px;}',
      '.a88_sec{background:var(--card-2,#1a1a20);border:1px solid var(--border,#272730);border-radius:12px;padding:12px;margin-bottom:14px;}',
      '.a88_sec h4{font-size:14px;margin:0 0 10px 0;}',
      '.a88_field{margin-bottom:9px;}',
      '.a88_field label{display:block;font-size:12px;color:var(--muted,#9ca3af);margin-bottom:4px;}',
      '.a88_sheet input,.a88_sheet select,.a88_sheet textarea{font-size:16px;width:100%;padding:10px 11px;border-radius:8px;border:1px solid var(--border,#272730);background:var(--bg,#09090b);color:var(--text,#f4f4f6);outline:none;}',
      '.a88_sheet textarea{min-height:70px;resize:vertical;}',
      '.a88_row{display:flex;gap:8px;}',
      '.a88_row>.a88_field{flex:1;min-width:0;}',
      '.a88_btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:10px 14px;min-height:44px;border-radius:10px;border:1px solid var(--border,#272730);background:var(--card-2,#1a1a20);color:var(--text,#f4f4f6);font-size:14px;cursor:pointer;text-align:center;}',
      '.a88_btn_primary{background:var(--accent,#e11d48);border-color:var(--accent,#e11d48);color:#fff;}',
      '.a88_btn_ok{background:rgba(16,185,129,.15);border-color:var(--ok,#10b981);color:#6ee7b7;}',
      '.a88_btn_danger{background:rgba(239,68,68,.15);border-color:var(--danger,#ef4444);color:#fca5a5;}',
      '.a88_btn[disabled]{opacity:.55;pointer-events:none;}',
      '.a88_btn_block{width:100%;}',
      '.a88_ai_status{font-size:12px;margin-top:8px;min-height:16px;color:var(--muted,#9ca3af);}',
      '.a88_ai_status.a88_err{color:#fca5a5;}.a88_ai_status.a88_good{color:#6ee7b7;}',
      '.a88_card{border:1px solid var(--border,#272730);border-radius:12px;padding:11px;margin-bottom:10px;background:var(--card,#121216);}',
      '.a88_card.a88_danger{border-color:var(--danger,#ef4444);}',
      '.a88_card.a88_warn{border-color:var(--warn,#f59e0b);}',
      '.a88_card.a88_done{opacity:.75;}',
      '.a88_title{font-size:14px;font-weight:700;margin-bottom:2px;word-break:break-word;}',
      '.a88_sub{font-size:12px;color:var(--muted,#9ca3af);margin-bottom:6px;word-break:break-word;}',
      '.a88_badge{display:inline-block;font-size:11px;padding:3px 8px;border-radius:999px;border:1px solid var(--border,#272730);margin:0 6px 6px 0;}',
      '.a88_badge.a88_danger{color:#fca5a5;border-color:var(--danger,#ef4444);background:rgba(239,68,68,.12);}',
      '.a88_badge.a88_warn{color:#fcd34d;border-color:var(--warn,#f59e0b);background:rgba(245,158,11,.12);}',
      '.a88_badge.a88_ok{color:#6ee7b7;border-color:var(--ok,#10b981);background:rgba(16,185,129,.12);}',
      '.a88_cd{font-variant-numeric:tabular-nums;font-weight:700;font-size:18px;letter-spacing:.5px;margin:2px 0 8px 0;}',
      '.a88_cd.a88_over{color:#fca5a5;}',
      '.a88_actions{display:flex;gap:8px;flex-wrap:wrap;}',
      '.a88_actions .a88_btn{flex:1;}',
      '.a88_actions .a88_btn_icon{flex:0 0 auto;}',
      '.a88_today_box{margin-bottom:12px;}',
      '.a88_today_head{font-size:13px;font-weight:700;margin-bottom:8px;}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ---------------------------------------------------------------
     การ์ดงาน (ใช้ทั้งใน Modal และหน้าหลัก)
     --------------------------------------------------------------- */
  function a88_cardHtml(cw, inModal) {
    const st = cw.status || 'pending';
    const info = a88_dueInfo(cw);
    const course = ((cw.code ? '[' + cw.code + '] ' : '') + (cw.courseName || '')).trim();
    const lvl = st === 'completed' ? '' : (info.level === 'ok' ? '' : ' a88_' + info.level);
    let h = '<div class="a88_card' + lvl + (st === 'completed' ? ' a88_done' : '') + '" data-a88-id="' + a88_esc(cw.id) + '">';
    h += '<div class="a88_title">📚 ' + a88_esc(cw.title) + '</div>';
    if (course) h += '<div class="a88_sub">' + a88_esc(course) + '</div>';
    if (cw.description && inModal) h += '<div class="a88_sub">' + a88_esc(cw.description) + '</div>';
    h += '<div class="a88_sub">' + a88_tx('กำหนดส่ง: ', 'Due: ') + a88_esc(cw.dueDate || '-') + ' ' + a88_esc(cw.dueTime || '') + '</div>';

    if (st === 'completed') {
      h += '<span class="a88_badge a88_ok">' + a88_tx('✅ ส่งงานแล้ว', '✅ Submitted') + '</span>';
    } else {
      h += '<span class="a88_badge a88_' + info.level + '">⏳ ' + a88_esc(info.text) + '</span>';
      if (Number(cw.penalizedHours) > 0) {
        h += '<span class="a88_badge a88_danger">' + a88_tx('⚠️ ถูกหัก ' + cw.penalizedHours + ' แต้มแล้ว', '⚠️ -' + cw.penalizedHours + ' pts so far') + '</span>';
      }
    }

    if (st === 'pending') {
      h += '<div class="a88_actions"><button class="a88_btn a88_btn_primary" onclick="a88_act(\'start\',\'' + a88_esc(cw.id) + '\')">' +
        a88_tx('▶️ เริ่มทำงาน (จับเวลา 24 ชม.)', '▶️ Start (24h timer)') + '</button></div>';
    } else if (st === 'in_progress') {
      const end = Number(cw.deadline24hAt) || 0;
      const over = end && Date.now() > end;
      h += '<div class="a88_cd' + (over ? ' a88_over' : '') + '" data-a88-end="' + end + '">' + a88_cdText(end) + '</div>';
      h += '<div class="a88_actions">' +
        '<button class="a88_btn a88_btn_ok" onclick="a88_act(\'live\',\'' + a88_esc(cw.id) + '\')">' + a88_tx('📸 ส่งหลักฐานงาน', '📸 Submit proof') + '</button>' +
        '<button class="a88_btn a88_btn_icon" title="' + a88_tx('เลือกรูปจากเครื่อง', 'Choose from gallery') + '" onclick="a88_act(\'gallery\',\'' + a88_esc(cw.id) + '\')">🖼️</button>' +
        '</div>';
    }
    if (inModal) {
      h += '<div class="a88_actions" style="margin-top:8px;"><button class="a88_btn a88_btn_danger" style="min-height:36px;padding:6px 10px;font-size:12px;" onclick="a88_act(\'delete\',\'' + a88_esc(cw.id) + '\')">🗑️ ' + a88_tx('ลบงานนี้', 'Delete') + '</button></div>';
    }
    h += '</div>';
    return h;
  }

  /* ---------------------------------------------------------------
     แทรกการ์ดใน #todayList (ล่วงหน้า 3 วัน + เลยกำหนด)
     --------------------------------------------------------------- */
  function a88_todayEntries() {
    return a88_list().filter(function (cw) {
      if (!cw || cw.status === 'completed') return false;
      return cw.status === 'in_progress' || a88_daysLeft(cw) <= 3;
    }).sort(function (a, b) {
      const da = a88_parseDue(a), db = a88_parseDue(b);
      return (da ? da.getTime() : 0) - (db ? db.getTime() : 0);
    });
  }
  function a88_injectToday() {
    const listEl = document.getElementById('todayList');
    if (!listEl || !a88_user()) return;
    const entries = a88_todayEntries();
    let box = document.getElementById('a88TodayBox');
    if (!entries.length) { if (box) box.remove(); return; }

    const sig = entries.map(function (cw) {
      return cw.id + '|' + cw.status + '|' + a88_dueInfo(cw).text + '|' + (cw.penalizedHours || 0) + '|' + a88_lang();
    }).join(';');
    if (box && box.parentNode === listEl && box.getAttribute('data-sig') === sig) return;

    if (box) box.remove();
    box = document.createElement('div');
    box.id = 'a88TodayBox';
    box.className = 'a88_today_box';
    box.setAttribute('data-sig', sig);
    box.innerHTML = '<div class="a88_today_head">' + a88_tx('📚 งานชั้นเรียนที่ใกล้ส่ง (ล่วงหน้า 3 วัน)', '📚 Classwork due soon (3-day window)') + '</div>' +
      entries.map(function (cw) { return a88_cardHtml(cw, false); }).join('');

    /* ลบข้อความ "ยังไม่มีรายการ" ถ้าไม่มีรายการอื่นใน todayList */
    if (listEl.children.length === 1 && !listEl.querySelector('.item-row')) {
      listEl.innerHTML = '';
    }
    listEl.insertBefore(box, listEl.firstChild);
  }

  /* ---------------------------------------------------------------
     เมนู "9. งานชั้นเรียน"
     --------------------------------------------------------------- */
  function a88_ensureMenu() {
    const catMenu = document.getElementById('catMenu');
    if (!catMenu) return;
    let btn = document.getElementById('a88CatItem');
    const label = a88_tx('9. งานชั้นเรียน', '9. Classwork');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'a88CatItem';
      btn.className = 'dropdown-item';
      btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg><span id="a88CatLabel"></span>';
      btn.onclick = function () {
        catMenu.classList.add('hidden');
        a88_open();
      };
      catMenu.appendChild(btn);
    }
    const lb = document.getElementById('a88CatLabel');
    if (lb && lb.textContent !== label) lb.textContent = label;
  }

  /* ---------------------------------------------------------------
     Modal
     --------------------------------------------------------------- */
  function a88_modalHtml() {
    return '' +
      '<div class="a88_sheet" role="dialog" aria-modal="true">' +
        '<div class="a88_head"><h3>' + a88_tx('📚 งานชั้นเรียน', '📚 Classwork') + '</h3>' +
        '<button class="a88_close" onclick="a88_close()">✕ ' + a88_tx('ปิด', 'Close') + '</button></div>' +
        '<div class="a88_body">' +
          '<div class="a88_sec">' +
            '<h4>' + a88_tx('➕ เพิ่มงานชั้นเรียน', '➕ Add classwork') + '</h4>' +
            '<label class="a88_btn a88_btn_primary a88_btn_block" for="a88_file" id="a88_aiBtn">' + a88_tx('🤖 อัปโหลดรูปแคปจาก Google Classroom (AI กรอกให้)', '🤖 Upload Google Classroom screenshot (AI auto-fill)') + '</label>' +
            '<input type="file" id="a88_file" accept="image/*" style="display:none" onchange="a88_onAiFile(this)">' +
            '<div class="a88_ai_status" id="a88_aiStatus"></div>' +
            '<div style="height:8px"></div>' +
            '<div class="a88_field"><label>' + a88_tx('วิชา', 'Course') + '</label><select id="a88_course" onchange="a88_onCourse()"></select></div>' +
            '<div class="a88_row">' +
              '<div class="a88_field"><label>' + a88_tx('รหัสวิชา', 'Course code') + '</label><input id="a88_code" type="text" autocomplete="off"></div>' +
              '<div class="a88_field"><label>' + a88_tx('ชื่อวิชา', 'Course name') + '</label><input id="a88_cname" type="text" autocomplete="off"></div>' +
            '</div>' +
            '<div class="a88_field"><label>' + a88_tx('ชื่อหัวข้องาน', 'Title') + '</label><input id="a88_title" type="text" autocomplete="off"></div>' +
            '<div class="a88_field"><label>' + a88_tx('รายละเอียดงาน', 'Description') + '</label><textarea id="a88_desc"></textarea></div>' +
            '<div class="a88_row">' +
              '<div class="a88_field"><label>' + a88_tx('วันครบกำหนดส่ง', 'Due date') + '</label><input id="a88_due" type="date"></div>' +
              '<div class="a88_field"><label>' + a88_tx('เวลา', 'Time') + '</label><input id="a88_time" type="time" value="23:59"></div>' +
            '</div>' +
            '<button class="a88_btn a88_btn_ok a88_btn_block" onclick="a88_saveNew()">' + a88_tx('💾 บันทึกงาน', '💾 Save classwork') + '</button>' +
          '</div>' +
          '<div class="a88_sec">' +
            '<h4>' + a88_tx('📋 รายการงานชั้นเรียนทั้งหมด', '📋 All classwork') + '</h4>' +
            '<div id="a88_listBox"></div>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function a88_ensureModal() {
    let m = document.getElementById('a88ClassworkModal');
    if (m) return m;
    a88_injectStyle();
    m = document.createElement('div');
    m.id = 'a88ClassworkModal';
    m.className = 'a88_overlay';
    m.innerHTML = a88_modalHtml();
    m.addEventListener('click', function (e) { if (e.target === m) a88_close(); });
    document.body.appendChild(m);
    return m;
  }

  function a88_buildCourseOptions() {
    const sel = document.getElementById('a88_course');
    if (!sel) return;
    const u = a88_user();
    const seen = {};
    a88_courseList = [];
    ((u && u.items) || []).forEach(function (it) {
      if (!it || it.type !== 'class') return;
      const key = (it.code || '') + '|' + (it.name || '');
      if (seen[key]) return;
      seen[key] = true;
      a88_courseList.push({ code: it.code || '', name: it.name || '' });
    });
    let h = '<option value="">' + a88_tx('— เลือกวิชาจากตาราง —', '— Choose from timetable —') + '</option>';
    a88_courseList.forEach(function (c, i) {
      h += '<option value="' + i + '">' + a88_esc((c.code ? '[' + c.code + '] ' : '') + c.name) + '</option>';
    });
    h += '<option value="__custom__">' + a88_tx('✏️ กรอกเอง (ไม่อยู่ในตาราง)', '✏️ Enter manually') + '</option>';
    sel.innerHTML = h;
  }

  window.a88_onCourse = function () {
    const sel = document.getElementById('a88_course');
    if (!sel) return;
    const code = document.getElementById('a88_code');
    const name = document.getElementById('a88_cname');
    if (sel.value === '__custom__') { code.value = ''; name.value = ''; code.focus(); return; }
    const c = a88_courseList[Number(sel.value)];
    if (sel.value !== '' && c) { code.value = c.code; name.value = c.name; }
  };

  function a88_renderList() {
    const box = document.getElementById('a88_listBox');
    if (!box) return;
    const rank = { in_progress: 0, pending: 1, completed: 2 };
    const items = a88_list().slice().sort(function (a, b) {
      const ra = rank[a.status] != null ? rank[a.status] : 1, rb = rank[b.status] != null ? rank[b.status] : 1;
      if (ra !== rb) return ra - rb;
      const da = a88_parseDue(a), db = a88_parseDue(b);
      return (da ? da.getTime() : 0) - (db ? db.getTime() : 0);
    });
    box.innerHTML = items.length
      ? items.map(function (cw) { return a88_cardHtml(cw, true); }).join('')
      : '<div class="a88_sub">' + a88_tx('ยังไม่มีงานชั้นเรียน', 'No classwork yet') + '</div>';
  }

  function a88_open() {
    if (!a88_user()) return;
    const m = a88_ensureModal();
    a88_buildCourseOptions();
    a88_renderList();
    m.classList.add('a88_open');
  }
  function a88_isOpen() {
    const m = document.getElementById('a88ClassworkModal');
    return !!(m && m.classList.contains('a88_open'));
  }
  window.a88_close = function () {
    const m = document.getElementById('a88ClassworkModal');
    if (m) m.classList.remove('a88_open');
  };
  window.a88_open = a88_open;
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && a88_isOpen()) window.a88_close(); });

  function a88_refreshLang() {
    a88_ensureMenu();
    const m = document.getElementById('a88ClassworkModal');
    if (m) {
      const ids = ['a88_course', 'a88_code', 'a88_cname', 'a88_title', 'a88_desc', 'a88_due', 'a88_time'];
      const snap = {};
      ids.forEach(function (id) { const el = document.getElementById(id); if (el) snap[id] = el.value; });
      m.innerHTML = a88_modalHtml();
      a88_buildCourseOptions();
      ids.forEach(function (id) { const el = document.getElementById(id); if (el && snap[id] != null) el.value = snap[id]; });
      a88_renderList();
    }
    a88_injectToday();
  }

  /* ---------------------------------------------------------------
     บันทึกงานใหม่ / ลบ
     --------------------------------------------------------------- */
  window.a88_saveNew = function () {
    const u = a88_user();
    if (!u) return;
    const val = function (id) { const el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; };
    const cw = {
      id: 'cw_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      code: val('a88_code'),
      courseName: val('a88_cname'),
      title: val('a88_title'),
      description: val('a88_desc'),
      dueDate: val('a88_due'),
      dueTime: val('a88_time') || '23:59',
      status: 'pending',
      createdAt: Date.now(),
      startedAt: 0,
      deadline24hAt: 0,
      penalizedHours: 0
    };
    if (!cw.title) { alert(a88_tx('กรุณากรอกชื่อหัวข้องาน', 'Please enter the title')); return; }
    if (!cw.code && !cw.courseName) { alert(a88_tx('กรุณาเลือกหรือกรอกวิชา', 'Please choose or enter a course')); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cw.dueDate)) { alert(a88_tx('กรุณาเลือกวันครบกำหนดส่ง', 'Please choose a due date')); return; }
    const dup = a88_list().some(function (x) {
      return x.status !== 'completed' && x.title === cw.title && x.code === cw.code && x.courseName === cw.courseName && x.dueDate === cw.dueDate;
    });
    if (dup) { alert(a88_tx('มีงานนี้อยู่ในรายการแล้ว', 'This classwork already exists')); return; }

    a88_list().push(cw);
    a88_save();
    ['a88_code', 'a88_cname', 'a88_title', 'a88_desc', 'a88_due'].forEach(function (id) { const el = document.getElementById(id); if (el) el.value = ''; });
    const t = document.getElementById('a88_time'); if (t) t.value = '23:59';
    const s = document.getElementById('a88_course'); if (s) s.value = '';
    a88_setStatus('', '');
    a88_rerender();
    a88_banner(a88_tx('บันทึกงานชั้นเรียนแล้ว', 'Classwork saved'), cw.title);
  };

  function a88_delete(id) {
    const cw = a88_find(id);
    if (!cw) return;
    if (!confirm(a88_tx('ลบงาน "' + cw.title + '" ?', 'Delete "' + cw.title + '"?'))) return;
    const u = a88_user();
    u.classworks = a88_list().filter(function (c) { return c.id !== id; });
    a88_save();
    a88_rerender();
  }

  /* ---------------------------------------------------------------
     เริ่มทำงาน (24-Hour Mission Timer)
     --------------------------------------------------------------- */
  function a88_start(id) {
    const cw = a88_find(id);
    if (!cw || cw.status !== 'pending') return;
    cw.startedAt = Date.now();
    cw.deadline24hAt = cw.startedAt + 86400000;
    cw.status = 'in_progress';
    cw.penalizedHours = 0;
    a88_save();
    a88_rerender();
    a88_startLoop();
    a88_banner(a88_tx('▶️ เริ่มจับเวลา 24 ชม.', '▶️ 24h timer started'), cw.title);
  }

  /* ---------------------------------------------------------------
     บทลงโทษเมื่อเกิน 24 ชม. (-1 แต้ม / ชั่วโมงเต็มที่เกิน)
     --------------------------------------------------------------- */
  function a88_checkPenalties(doRender) {
    const u = a88_user();
    if (!u || !Array.isArray(u.classworks)) return 0;
    const now = Date.now();
    let total = 0;
    const names = [];
    u.classworks.forEach(function (cw) {
      if (!cw || cw.status !== 'in_progress') return;
      const end = Number(cw.deadline24hAt) || 0;
      if (!end || now <= end) return;
      const overdueHours = Math.floor((now - end) / 3600000);
      const done = Math.max(0, Math.floor(Number(cw.penalizedHours) || 0));
      if (overdueHours > done) {
        const diffHours = overdueHours - done;
        u.points = (Number(u.points) || 0) - diffHours;
        cw.penalizedHours = overdueHours;
        total += diffHours;
        names.push(cw.title);
      }
    });
    if (total > 0) {
      a88_save();
      a88_banner(
        a88_tx('⏰ เกิน 24 ชม. ถูกหัก ' + total + ' แต้ม', '⏰ Over 24h: -' + total + ' pts'),
        names.join(', ')
      );
      if (doRender) a88_rerender();
    }
    return total;
  }

  /* ---------------------------------------------------------------
     ส่งหลักฐาน
     --------------------------------------------------------------- */
  function a88_loadImage(src) {
    return new Promise(function (resolve, reject) {
      const im = new Image();
      im.onload = function () { resolve(im); };
      im.onerror = function () { reject(new Error('image load failed')); };
      im.src = src;
    });
  }
  function a88_drawJpeg(img, maxW, quality, stampText) {
    const w0 = img.naturalWidth || img.width, h0 = img.naturalHeight || img.height;
    const scale = Math.min(1, maxW / w0);
    const w = Math.max(1, Math.round(w0 * scale)), h = Math.max(1, Math.round(h0 * scale));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    if (stampText) {
      const fs = Math.max(12, Math.round(w / 32));
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, h - fs * 2.6, w, fs * 2.6);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold ' + fs + 'px system-ui, sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillText(stampText, fs * 0.6, h - fs * 2.3, w - fs * 1.2);
      ctx.font = fs * 0.85 + 'px system-ui, sans-serif';
      ctx.fillText(new Date().toLocaleString(a88_lang() === 'en' ? 'en-GB' : 'th-TH'), fs * 0.6, h - fs * 1.2, w - fs * 1.2);
    }
    const out = c.toDataURL('image/jpeg', quality);
    c.width = 0; c.height = 0;
    return out;
  }
  async function a88_fileToJpeg(file, maxW, quality, stampText) {
    const url = URL.createObjectURL(file);
    try {
      const img = await a88_loadImage(url);
      return a88_drawJpeg(img, maxW, quality, stampText);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function a88_recompress(dataUrl) {
    try {
      if (!dataUrl || dataUrl.length < 350000) return dataUrl;
      const img = await a88_loadImage(dataUrl);
      return a88_drawJpeg(img, 1024, 0.8, '');
    } catch (e) { return dataUrl; }
  }

  function a88_finish(cw, photo) {
    const u = a88_user();
    if (!u) return;
    cw.status = 'completed';
    cw.completedAt = Date.now();
    u.points = (Number(u.points) || 0) + a88_PTS_REWARD;

    const title = (cw.code ? '[' + cw.code + '] ' : '') + cw.title;
    const note = 'ส่งงานชั้นเรียน: ' + (cw.courseName || cw.code || '');
    try {
      if (typeof pushProofRecord === 'function') {
        pushProofRecord('งานชั้นเรียน', title, note, photo, '', a88_PTS_REWARD);
      } else {
        if (!Array.isArray(u.proofLogs)) u.proofLogs = [];
        u.proofLogs.unshift({
          id: 'pf_' + Date.now(), type: 'งานชั้นเรียน', title: title, note: note, photo: photo || '',
          gpsStatus: '', pts: a88_PTS_REWARD, reports: [], penalized: false,
          timeStr: new Date().toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
        });
      }
      if (Array.isArray(u.proofLogs) && u.proofLogs.length > a88_MAX_PROOF_LOGS) u.proofLogs = u.proofLogs.slice(0, a88_MAX_PROOF_LOGS);
    } catch (e) {}

    try { if (typeof window.lfExp30GrantExp === 'function') window.lfExp30GrantExp(a88_EXP_REWARD, 'classwork'); } catch (e) {}
    try { if (typeof fireConfetti === 'function') fireConfetti(); } catch (e) {}
    a88_save();
    a88_rerender();
    a88_banner(
      a88_tx('✅ ส่งงานสำเร็จ! +' + a88_PTS_REWARD + ' แต้ม +' + a88_EXP_REWARD + ' EXP', '✅ Submitted! +' + a88_PTS_REWARD + ' pts +' + a88_EXP_REWARD + ' EXP'),
      cw.title
    );
  }

  /* ถ่ายรูปสด: ต้องเรียกกล้องทันทีใน gesture ของผู้ใช้ (ห้ามมี await ก่อนหน้า) */
  async function a88_submitLive(id) {
    const cw = a88_find(id);
    if (!cw || cw.status !== 'in_progress' || a88_busySubmit) return;
    if (typeof window.captureLivePhotoWithStamp !== 'function') { a88_pickGallery(id); return; }
    a88_busySubmit = true;
    try {
      let photo = await window.captureLivePhotoWithStamp(a88_tx('งานชั้นเรียน: ', 'Classwork: ') + cw.title);
      if (!photo) return;
      photo = await a88_recompress(photo);
      const again = a88_find(id);
      if (again && again.status === 'in_progress') a88_finish(again, photo);
    } catch (e) {
      alert(a88_tx('ส่งหลักฐานไม่สำเร็จ: ', 'Could not submit proof: ') + (e && e.message ? e.message : e));
    } finally {
      a88_busySubmit = false;
    }
  }

  function a88_pickGallery(id) {
    const cw = a88_find(id);
    if (!cw || cw.status !== 'in_progress') return;
    let el = document.getElementById('a88_proofFile');
    if (!el) {
      el = document.createElement('input');
      el.type = 'file';
      el.accept = 'image/*';
      el.id = 'a88_proofFile';
      el.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;font-size:16px;';
      el.addEventListener('change', a88_onProofFile);
      document.body.appendChild(el);
    }
    a88_pendingProofId = id;
    el.value = '';
    el.click();
  }

  async function a88_onProofFile(ev) {
    const el = ev.target;
    const file = el.files && el.files[0];
    el.value = '';
    const id = a88_pendingProofId;
    a88_pendingProofId = null;
    if (!file || !id || a88_busySubmit) return;
    const cw = a88_find(id);
    if (!cw || cw.status !== 'in_progress') return;
    a88_busySubmit = true;
    try {
      const photo = await a88_fileToJpeg(file, 1024, 0.8, a88_tx('งานชั้นเรียน: ', 'Classwork: ') + cw.title);
      const again = a88_find(id);
      if (again && again.status === 'in_progress') a88_finish(again, photo);
    } catch (e) {
      alert(a88_tx('อ่านรูปไม่สำเร็จ กรุณาลองใหม่', 'Could not read the image, please try again'));
    } finally {
      a88_busySubmit = false;
    }
  }

  window.a88_act = function (action, id) {
    try {
      if (action === 'start') return a88_start(id);
      if (action === 'live') return a88_submitLive(id);
      if (action === 'gallery') return a88_pickGallery(id);
      if (action === 'delete') return a88_delete(id);
    } catch (e) {}
  };

  /* ---------------------------------------------------------------
     AI Vision: อ่านรูปแคปจาก Google Classroom
     --------------------------------------------------------------- */
  function a88_dbUrl() {
    try { if (typeof FIREBASE_DB_URL === 'string' && FIREBASE_DB_URL.trim()) return FIREBASE_DB_URL.trim().replace(/\/+$/, ''); } catch (e) {}
    if (typeof window.FIREBASE_DB_URL === 'string' && window.FIREBASE_DB_URL.trim()) return window.FIREBASE_DB_URL.trim().replace(/\/+$/, '');
    return '';
  }
  async function a88_getKey() {
    const u = a88_user();
    const local = (u && u.settings && u.settings.apiKey) ? String(u.settings.apiKey).trim() : '';
    if (local) return local;
    if (a88_keyCache) return a88_keyCache;
    const base = a88_dbUrl();
    if (!base) return '';
    const nodes = ['geminiApiKey', 'openrouterApiKey'];
    for (let i = 0; i < nodes.length; i++) {
      try {
        const r = await fetch(base + '/systemConfig/' + nodes[i] + '.json').catch(function () { return null; });
        if (r && r.ok) {
          const v = await r.json();
          const k = typeof v === 'string' ? v.trim() : (v && typeof v.key === 'string' ? v.key.trim() : '');
          if (k) { a88_keyCache = k; return k; }
        }
      } catch (e) {}
    }
    return '';
  }

  function a88_setStatus(text, kind) {
    const el = document.getElementById('a88_aiStatus');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'a88_ai_status' + (kind === 'err' ? ' a88_err' : kind === 'ok' ? ' a88_good' : '');
  }

  function a88_buildPrompt() {
    const t = new Date();
    const today = t.getFullYear() + '-' + a88_pad(t.getMonth() + 1) + '-' + a88_pad(t.getDate());
    return [
      'You read a screenshot of a Google Classroom assignment (Thai or English UI).',
      'Extract the assignment details and reply ONLY with strict JSON (no markdown, no explanation) in exactly this shape:',
      '{"code":"","courseName":"","title":"","description":"","dueDate":"YYYY-MM-DD","dueTime":"HH:MM"}',
      'Rules:',
      '- Today is ' + today + '. dueDate must be a Gregorian date YYYY-MM-DD. If the year is missing, use the nearest upcoming date. If it is a Buddhist Era year (e.g. 2569), convert to Gregorian (subtract 543).',
      '- dueTime is 24-hour HH:MM (e.g. "11:59 PM" -> "23:59"). If no time is shown, use "23:59".',
      '- code is the course code (e.g. "ENG101") if visible, otherwise "".',
      '- courseName is the class/course name shown in the screenshot, otherwise "".',
      '- title is the assignment title. description is the assignment instructions, shortened to at most 300 characters.',
      '- Use "" for anything you cannot read. Never invent values.'
    ].join('\n');
  }

  async function a88_askVision(dataUrl, key) {
    const m = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
    if (!m) throw new Error('bad image');
    const mime = m[1], b64 = m[2];
    const prompt = a88_buildPrompt();

    if (key.indexOf('sk-or-') === 0) {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
        body: JSON.stringify({
          model: 'google/gemini-2.0-flash-001',
          messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: dataUrl } }] }]
        })
      });
      if (!res.ok) throw new Error('OpenRouter HTTP ' + res.status);
      const data = await res.json();
      const txt = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      if (!txt) throw new Error('empty response');
      return String(txt);
    }
    if (key.indexOf('gsk_') === 0) throw new Error('NO_VISION');

    const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
    let lastErr = null;
    for (let i = 0; i < models.length; i++) {
      try {
        const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + models[i] + ':generateContent?key=' + encodeURIComponent(key), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }, { inlineData: { mimeType: mime, data: b64 } }] }],
            generationConfig: { temperature: 0.1 }
          })
        });
        if (!res.ok) { lastErr = new Error('Gemini HTTP ' + res.status); continue; }
        const data = await res.json();
        const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
        const txt = Array.isArray(parts) ? parts.map(function (p) { return p && p.text ? p.text : ''; }).join('') : '';
        if (txt) return txt;
        lastErr = new Error('empty response');
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('AI failed');
  }

  function a88_applyExtract(raw) {
    const mm = String(raw).match(/\{[\s\S]*\}/);
    if (!mm) return 0;
    let o;
    try { o = JSON.parse(mm[0]); } catch (e) { return 0; }
    if (!o || typeof o !== 'object') return 0;
    let filled = 0;
    const set = function (id, v) {
      const el = document.getElementById(id);
      v = v == null ? '' : String(v).trim();
      if (el && v) { el.value = v; filled++; }
    };
    set('a88_code', o.code);
    set('a88_cname', o.courseName);
    set('a88_title', o.title);
    set('a88_desc', o.description);

    let d = String(o.dueDate || '').trim();
    const dm = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(d);
    if (dm) {
      let y = +dm[1];
      if (y > 2400) y -= 543;
      set('a88_due', y + '-' + a88_pad(+dm[2]) + '-' + a88_pad(+dm[3]));
    }
    const tm = /^(\d{1,2}):(\d{2})/.exec(String(o.dueTime || '').trim());
    if (tm && +tm[1] < 24 && +tm[2] < 60) set('a88_time', a88_pad(+tm[1]) + ':' + tm[2]);

    /* จับคู่วิชากับ Dropdown อัตโนมัติ */
    const sel = document.getElementById('a88_course');
    if (sel) {
      const code = String(o.code || '').trim().toLowerCase();
      const cname = String(o.courseName || '').trim().toLowerCase();
      let hit = -1;
      a88_courseList.forEach(function (c, i) {
        if (hit >= 0) return;
        if ((code && c.code.toLowerCase() === code) || (cname && c.name.toLowerCase() === cname)) hit = i;
      });
      sel.value = hit >= 0 ? String(hit) : ((code || cname) ? '__custom__' : '');
    }
    return filled;
  }

  window.a88_onAiFile = async function (input) {
    const file = input && input.files && input.files[0];
    if (input) input.value = '';
    if (!file || a88_busyAi) return;
    a88_busyAi = true;
    const btn = document.getElementById('a88_aiBtn');
    if (btn) btn.setAttribute('disabled', 'disabled');
    try {
      a88_setStatus(a88_tx('⏳ กำลังย่อรูป...', '⏳ Compressing image...'), '');
      const dataUrl = await a88_fileToJpeg(file, 1024, 0.8, '');
      a88_setStatus(a88_tx('🤖 AI กำลังอ่านรูปจาก Classroom...', '🤖 AI is reading the Classroom screenshot...'), '');
      const key = await a88_getKey();
      if (!key) throw new Error('NO_KEY');
      const raw = await a88_askVision(dataUrl, key);
      const n = a88_applyExtract(raw);
      if (!n) throw new Error('PARSE');
      a88_setStatus(a88_tx('✅ AI กรอกข้อมูลให้แล้ว ' + n + ' ช่อง กรุณาตรวจสอบก่อนบันทึก', '✅ AI filled ' + n + ' fields. Please review before saving.'), 'ok');
    } catch (e) {
      const msg = String(e && e.message || e);
      let th, en;
      if (msg === 'NO_KEY') { th = '❌ ไม่พบ API Key (ตั้งค่าใน Settings หรือรอคีย์กลาง)'; en = '❌ No API key found (set one in Settings)'; }
      else if (msg === 'NO_VISION') { th = '❌ คีย์ Groq อ่านรูปไม่ได้ กรุณาใช้ Gemini หรือ OpenRouter'; en = '❌ Groq keys cannot read images; use Gemini or OpenRouter'; }
      else if (msg === 'PARSE') { th = '❌ AI อ่านข้อมูลจากรูปไม่สำเร็จ ลองรูปที่ชัดขึ้นหรือกรอกเอง'; en = '❌ AI could not read the image; try a clearer one or fill manually'; }
      else { th = '❌ อ่านรูปไม่สำเร็จ (' + msg + ') กรอกเองได้เลย'; en = '❌ Could not read the image (' + msg + '); fill in manually'; }
      a88_setStatus(a88_tx(th, en), 'err');
    } finally {
      a88_busyAi = false;
      if (btn) btn.removeAttribute('disabled');
    }
  };

  /* ---------------------------------------------------------------
     ลูปเบื้องหลัง: setTimeout แบบ recursive + Guard Flag + visibilitychange
     --------------------------------------------------------------- */
  function a88_loop() {
    a88_loopTimer = null;
    if (document.hidden) { a88_loopActive = false; return; }
    let hasCd = false;
    try {
      const els = document.querySelectorAll('[data-a88-end]');
      hasCd = els.length > 0;
      els.forEach(function (el) {
        const end = Number(el.getAttribute('data-a88-end')) || 0;
        if (!end) return;
        el.textContent = a88_cdText(end);
        el.classList.toggle('a88_over', Date.now() > end);
      });
      const now = Date.now();
      if (now - a88_lastPenaltyCheck >= a88_PENALTY_CHECK_MS) {
        a88_lastPenaltyCheck = now;
        a88_checkPenalties(true);
        a88_ensureMenu();
        a88_injectToday();
      }
    } catch (e) {}
    a88_loopTimer = setTimeout(a88_loop, hasCd ? 1000 : 5000);
  }
  function a88_startLoop() {
    if (a88_loopTimer) clearTimeout(a88_loopTimer);
    a88_loopActive = true;
    a88_loopTimer = setTimeout(a88_loop, 1000);
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    try {
      a88_lastPenaltyCheck = Date.now();
      a88_checkPenalties(true);
      a88_injectToday();
    } catch (e) {}
    a88_startLoop();
  });

  /* ---------------------------------------------------------------
     Non-destructive Function Wrapping
     --------------------------------------------------------------- */
  function a88_afterBoot() {
    if (!a88_user()) return;
    a88_list();
    a88_injectStyle();
    a88_ensureMenu();
    a88_lastPenaltyCheck = Date.now();
    a88_checkPenalties(true);
    a88_injectToday();
    a88_startLoop();
  }

  const a88_prevBoot = window.bootApp;
  if (typeof a88_prevBoot === 'function') {
    window.bootApp = function () {
      const r = a88_prevBoot.apply(this, arguments);
      try { a88_afterBoot(); } catch (e) {}
      return r;
    };
  }

  const a88_prevRenderDash = window.renderDashboard;
  if (typeof a88_prevRenderDash === 'function') {
    window.renderDashboard = function () {
      const r = a88_prevRenderDash.apply(this, arguments);
      try { a88_injectToday(); } catch (e) {}
      return r;
    };
  }

  const a88_prevRenderAll = window.renderAll;
  if (typeof a88_prevRenderAll === 'function') {
    window.renderAll = function () {
      const r = a88_prevRenderAll.apply(this, arguments);
      try { a88_injectToday(); } catch (e) {}
      return r;
    };
  }

  const a88_prevToggleLang = window.toggleAddonForceLang;
  if (typeof a88_prevToggleLang === 'function') {
    window.toggleAddonForceLang = function () {
      const r = a88_prevToggleLang.apply(this, arguments);
      setTimeout(a88_refreshLang, 80);
      return r;
    };
  }
  document.addEventListener('change', function (e) {
    if (e && e.target && e.target.id === 'set_lang') setTimeout(a88_refreshLang, 120);
  });

  /* เริ่มต้น: เมนู + (ถ้าล็อกอินอยู่แล้ว) ตรวจบทลงโทษทันที */
  a88_injectStyle();
  a88_ensureMenu();
  setTimeout(function () { try { a88_afterBoot(); } catch (e) {} }, 600);
})();

/* =====================================================================
   89. ธีม "Sakura Pastel / Kawaii Pink" (a89_)
   - เพิ่มตัวเลือก <option value="sakura-pink"> ใน #cozy_mode_select (ส่วนที่ 65)
     หากไม่มีกล่องเลือกธีม จะสร้างกล่องสำรอง #a89_theme_box ให้เอง
   - ใช้ html[data-cozy-mode="sakura-pink"] (ส่วนที่ 65 ตั้งค่า attribute + บันทึก
     localStorage 'lifeflow_cozy_theme_mode_v1' + currentUser.settings.cozyMode ให้แล้ว)
   - การตกแต่ง Kawaii ทั้งหมดเป็น CSS + SVG Data URI ในตัว ซ่อนเองเมื่อสลับธีมอื่น
   - คงสีแดงวิกฤต (html.cozy_critical_override) เมื่อแต้ม <= 0 หรือ HP = 0
   ตัวแปร/ฟังก์ชัน/คลาส CSS/ID ขึ้นต้นด้วย a89_ — ส่วนที่ 1-88 ไม่ถูกแก้ไข (Append-Only)
   ===================================================================== */
(function initAddon89() {
  'use strict';
  if (window.a89_initialized) return;
  window.a89_initialized = true;

  const a89_MODE = 'sakura-pink';
  const a89_MODE_KEY = 'lifeflow_cozy_theme_mode_v1';
  const a89_STYLE_ID = 'a89_sakura_styles';
  const a89_BOX_ID = 'a89_theme_box';
  const a89_SELECT_ID = 'a89_mode_select';
  const a89_META_PINK = '#FDE8F0';
  const a89_LOOP_MS = 2000;
  const a89_BACKUP_AFTER_MISSES = 3;

  let a89_loopActive = false;
  let a89_loopTimer = null;
  let a89_selectMisses = 0;
  let a89_origMeta = null;
  let a89_metaObserved = false;

  /* ---------------------------------------------------------------
     Helpers: ภาษา / ผู้ใช้ / โหมด
     --------------------------------------------------------------- */
  function a89_isEn() {
    if (window._forceAddonLang === 'en') return true;
    if (window._forceAddonLang === 'th') return false;
    try {
      if (typeof currentUser !== 'undefined' && currentUser && currentUser.settings && currentUser.settings.lang) {
        return String(currentUser.settings.lang).toLowerCase() === 'en';
      }
    } catch (e) {}
    return false;
  }
  function a89_tx(th, en) { return a89_isEn() ? en : th; }
  function a89_user() {
    try { if (typeof currentUser !== 'undefined' && currentUser) return currentUser; } catch (e) {}
    return window.currentUser || null;
  }
  function a89_storedMode() {
    const u = a89_user();
    let ls = '';
    try { ls = localStorage.getItem(a89_MODE_KEY) || ''; } catch (e) {}
    return (u && u.settings && u.settings.cozyMode) || ls || 'cozy-light';
  }
  function a89_isActive() {
    return document.documentElement.getAttribute('data-cozy-mode') === a89_MODE;
  }
  function a89_isCritical() {
    const u = a89_user();
    if (!u) return false;
    return Number(u.points == null ? 0 : u.points) <= 0 || Number(u.hp == null ? 100 : u.hp) <= 0 || Boolean(u.isDead);
  }
  function a89_esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------------------------------------------------------------
     SVG Data URI (ไม่พึ่งลิงก์ภายนอก)
     --------------------------------------------------------------- */
  function a89_uri(svg) {
    return 'url("data:image/svg+xml;utf8,' + encodeURIComponent(svg) + '")';
  }
  function a89_flower(x, y, s, op) {
    let p = '';
    for (let k = 0; k < 5; k++) p += '<ellipse cx="0" cy="-8" rx="5" ry="8" transform="rotate(' + (k * 72) + ')"/>';
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')" opacity="' + op + '"><g fill="#F9A8D4">' + p + '</g><circle r="3" fill="#F472B6"/></g>';
  }
  function a89_cloud(x, y, s, op) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')" fill="#fff" opacity="' + op + '">' +
      '<ellipse cx="0" cy="0" rx="26" ry="9"/><ellipse cx="-14" cy="-6" rx="14" ry="9"/><ellipse cx="12" cy="-5" rx="16" ry="10"/></g>';
  }
  function a89_heart(x, y, s, op, col) {
    return '<path transform="translate(' + x + ' ' + y + ') scale(' + s + ')" opacity="' + op + '" fill="' + col + '" d="M0 5 C-9 -2 -7 -9 0 -4 C7 -9 9 -2 0 5Z"/>';
  }
  function a89_sparkle(x, y, s, op) {
    return '<path transform="translate(' + x + ' ' + y + ') scale(' + s + ')" opacity="' + op + '" fill="#fff" d="M0 -5 L1.5 -1.5 L5 0 L1.5 1.5 L0 5 L-1.5 1.5 L-5 0 L-1.5 -1.5Z"/>';
  }

  function a89_petalTile() {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="260" height="260" viewBox="0 0 260 260">' +
      a89_flower(38, 46, 1.0, 0.45) + a89_flower(170, 28, 0.7, 0.4) + a89_flower(214, 128, 1.1, 0.4) +
      a89_flower(90, 150, 0.6, 0.38) + a89_flower(30, 210, 0.8, 0.4) + a89_flower(150, 226, 0.9, 0.38) +
      a89_cloud(120, 90, 1.0, 0.55) + a89_cloud(206, 206, 0.8, 0.5) + a89_cloud(48, 128, 0.7, 0.45) +
      '</svg>';
  }
  function a89_bannerTile() {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="90" viewBox="0 0 180 90">' +
      a89_flower(22, 24, 0.9, 0.5) + a89_flower(96, 62, 0.7, 0.45) + a89_flower(160, 22, 1.0, 0.5) +
      a89_flower(60, 8, 0.5, 0.4) + a89_sparkle(130, 70, 1, 0.9) + a89_sparkle(42, 64, 0.8, 0.9) +
      '</svg>';
  }
  function a89_stageTile() {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="108" height="112" viewBox="0 0 108 112">' +
      a89_heart(18, 24, 1.0, 0.7, '#F9A8D4') + a89_heart(90, 34, 0.7, 0.65, '#F472B6') + a89_heart(94, 94, 0.9, 0.6, '#F9A8D4') +
      a89_flower(14, 62, 0.55, 0.6) + a89_flower(80, 10, 0.45, 0.55) +
      a89_sparkle(26, 92, 1.1, 0.95) + a89_sparkle(72, 18, 1.0, 0.95) + a89_sparkle(100, 62, 0.8, 0.9) +
      '</svg>';
  }
  function a89_mascot() {
    const stroke = 'stroke="#F3B6CF" stroke-width="2" stroke-linejoin="round"';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="72" viewBox="0 0 96 72">' +
      '<polygon points="18,26 20,4 42,17" fill="#fff" ' + stroke + '/>' +
      '<polygon points="78,26 76,4 54,17" fill="#fff" ' + stroke + '/>' +
      '<polygon points="23,21 24,11 34,17" fill="#F9A8D4"/>' +
      '<polygon points="73,21 72,11 62,17" fill="#F9A8D4"/>' +
      '<ellipse cx="48" cy="40" rx="32" ry="25" fill="#fff" ' + stroke + '/>' +
      '<ellipse cx="35" cy="40" rx="3.3" ry="4.4" fill="#4A2538"/>' +
      '<ellipse cx="61" cy="40" rx="3.3" ry="4.4" fill="#4A2538"/>' +
      '<circle cx="36" cy="38.2" r="1.2" fill="#fff"/><circle cx="62" cy="38.2" r="1.2" fill="#fff"/>' +
      '<ellipse cx="25" cy="49" rx="6" ry="3.6" fill="#F9A8D4" opacity="0.75"/>' +
      '<ellipse cx="71" cy="49" rx="6" ry="3.6" fill="#F9A8D4" opacity="0.75"/>' +
      '<polygon points="46,45 50,45 48,48" fill="#F472B6"/>' +
      '<path d="M42.5 51 Q45.2 54.5 48 51 Q50.8 54.5 53.5 51" fill="none" stroke="#4A2538" stroke-width="1.6" stroke-linecap="round"/>' +
      '<g stroke="#E9B5CB" stroke-width="1.3" stroke-linecap="round"><line x1="14" y1="42" x2="4" y2="40"/><line x1="14" y1="47" x2="4" y2="49"/><line x1="82" y1="42" x2="92" y2="40"/><line x1="82" y1="47" x2="92" y2="49"/></g>' +
      a89_flower(72, 12, 0.6, 1) +
      '<ellipse cx="31" cy="66" rx="9" ry="5.5" fill="#fff" ' + stroke + '/>' +
      '<ellipse cx="65" cy="66" rx="9" ry="5.5" fill="#fff" ' + stroke + '/>' +
      '<g stroke="#F3B6CF" stroke-width="1.2" stroke-linecap="round"><line x1="29" y1="64" x2="29" y2="68"/><line x1="33" y1="64" x2="33" y2="68"/><line x1="63" y1="64" x2="63" y2="68"/><line x1="67" y1="64" x2="67" y2="68"/></g>' +
      '</svg>';
  }

  /* ---------------------------------------------------------------
     CSS
     --------------------------------------------------------------- */
  const S = 'html[data-cozy-mode="' + a89_MODE + '"]';
  function a89_rule(selectors, body) {
    return selectors.split(',').map(function (s) { return S + ' ' + s.trim(); }).join(',\n') + ' {\n' + body + '\n}';
  }

  function a89_buildCss() {
    const petals = a89_uri(a89_petalTile());
    const banner = a89_uri(a89_bannerTile());
    const stage = a89_uri(a89_stageTile());
    const mascot = a89_uri(a89_mascot());
    const grad = 'linear-gradient(135deg, #F472B6, #EC4899)';

    const css = [];

    /* --- ตัวแปรสี --- */
    css.push(S + ' {\n' +
      '  --bg: #FFF5F8; --surface: #FFF5F8; --card: rgba(255,255,255,0.92); --card-2: #FFF0F6;\n' +
      '  --accent: #EC4899; --accent-hover: #DB2777; --accent-soft: rgba(244,114,182,0.18);\n' +
      '  --ok: #34B38A; --danger: #E11D48; --warn: #F59E0B; --pink: #F472B6; --mint: #6EC9A8;\n' +
      '  --text: #4A2538; --muted: #9D6B84; --border: #F8C8DC;\n' +
      '  --cozy-shadow: 0 6px 20px rgba(236,72,153,0.08); --cozy-shadow-lg: 0 10px 28px rgba(236,72,153,0.14);\n' +
      '  --a89-row-bd: #FBCFE8; --a89-pop: #FFFFFF; --a89-input: #FFFFFF; --a89-track: #FCE7F3;\n' +
      '  color-scheme: light;\n}');

    css.push(a89_rule('body',
      '  background-color: #FFF5F8 !important;\n' +
      '  background-image: ' + petals + ', linear-gradient(180deg, #FDE8F0 0%, #FFF5F8 45%, #FCE7F0 100%) !important;\n' +
      '  background-size: 260px 260px, 100% 100% !important;\n' +
      '  background-repeat: repeat, no-repeat !important;\n' +
      '  color: var(--text) !important;'));

    /* --- Topbar --- */
    css.push(a89_rule('.topbar',
      '  background: rgba(253,232,240,0.88) !important;\n' +
      '  -webkit-backdrop-filter: blur(10px) !important; backdrop-filter: blur(10px) !important;\n' +
      '  border-bottom: 1px solid #F8C8DC !important;\n' +
      '  padding: calc(10px + env(safe-area-inset-top, 0px)) 14px 10px 14px !important;\n' +
      '  box-shadow: 0 4px 14px rgba(236,72,153,0.10) !important;'));
    css.push(a89_rule('.topbar .btn',
      '  background: #FFFFFF !important; border: 1px solid #F8C8DC !important; color: #BE185D !important;\n' +
      '  border-radius: 12px !important; min-height: 40px !important;'));
    css.push(a89_rule('.topbar .btn-primary, .topbar .addon64_cat_icon_btn',
      '  background: #EC4899 !important; border-color: #EC4899 !important; color: #FFFFFF !important;'));
    css.push(a89_rule('.topbar .addon64_user_icon_btn',
      '  background: #FFFFFF !important; border: 1px solid #F8C8DC !important; color: #DB2777 !important;'));
    css.push(a89_rule('.topbar .badge',
      '  background: ' + grad + ' !important; color: #FFFFFF !important; border: none !important; font-weight: 700 !important;'));

    /* --- เมนู Dropdown / Modal --- */
    css.push(a89_rule('.dropdown-menu',
      '  background: var(--a89-pop) !important; border: 1px solid #F8C8DC !important; border-radius: 14px !important;\n' +
      '  box-shadow: 0 12px 30px rgba(236,72,153,0.18) !important;'));
    css.push(a89_rule('.dropdown-item',
      '  color: var(--text) !important; border-radius: 10px !important;'));
    css.push(a89_rule('.dropdown-item:hover, .dropdown-item.active',
      '  background: #FFE4EF !important; color: #BE185D !important;'));
    css.push(a89_rule('.modal-backdrop',
      '  background: rgba(74,37,56,0.45) !important;'));
    css.push(a89_rule('.modal-box',
      '  background: var(--a89-pop) !important; border: 1px solid #F8C8DC !important; border-radius: 18px !important;\n' +
      '  box-shadow: 0 18px 40px rgba(236,72,153,0.18) !important; color: var(--text) !important;'));

    /* --- การ์ด / แถว --- */
    css.push(a89_rule('.card, .addon44-card',
      '  background: var(--card) !important; border: 1px solid #F8C8DC !important; border-radius: 18px !important;\n' +
      '  box-shadow: 0 6px 20px rgba(236,72,153,0.08) !important; color: var(--text) !important;'));
    css.push(a89_rule('.item-row',
      '  background: var(--card-2) !important; border: 1px solid var(--a89-row-bd) !important; border-radius: 14px !important;'));

    /* --- ปุ่ม & Badge --- */
    css.push(a89_rule('.btn',
      '  background: #FFF5F8 !important; border: 1px solid #F472B6 !important; color: #BE185D !important; border-radius: 12px !important;'));
    css.push(a89_rule('.btn-primary, .addon44-btn-primary, .a88_btn_primary',
      '  background: ' + grad + ' !important; border-color: #EC4899 !important; color: #FFFFFF !important;'));
    css.push(a89_rule('.btn-ok, .a88_btn_ok',
      '  background: rgba(52,179,138,0.14) !important; border-color: #34B38A !important; color: #047857 !important;'));
    css.push(a89_rule('.btn-danger, .a88_btn_danger',
      '  background: rgba(225,29,72,0.10) !important; border-color: #E11D48 !important; color: #BE123C !important;'));
    css.push(a89_rule('.a88_close',
      '  background: #FFF5F8 !important; border-color: #F472B6 !important; color: #BE185D !important;'));
    css.push(a89_rule('.badge',
      '  background: rgba(244,114,182,0.16) !important; color: #BE185D !important; border-color: #F472B6 !important;'));
    css.push(a89_rule('.badge-ok, .a88_badge.a88_ok',
      '  background: rgba(52,179,138,0.14) !important; color: #047857 !important; border-color: #34B38A !important;'));
    css.push(a89_rule('.badge-warn, .a88_badge.a88_danger',
      '  background: rgba(225,29,72,0.10) !important; color: #BE123C !important; border-color: #E11D48 !important;'));
    css.push(a89_rule('.a88_badge.a88_warn',
      '  background: rgba(245,158,11,0.14) !important; color: #B45309 !important; border-color: #F59E0B !important;'));

    /* --- HP / Progress --- */
    css.push(a89_rule('.hp-bar',
      '  background: var(--a89-track) !important;'));
    css.push(a89_rule('#profHpFill, .hp-fill, #weeklyPctBar',
      '  background: linear-gradient(90deg, #F472B6, #EC4899) !important;'));
    css.push(a89_rule('#profHpFill.low, .hp-fill.low',
      '  background: linear-gradient(90deg, #FB7185, #E11D48) !important;'));

    /* --- ช่องกรอก (16px กัน iOS Safari ซูมเอง) --- */
    css.push(a89_rule('input, select, textarea, .addon44-input',
      '  background: var(--a89-input) !important; color: var(--text) !important; border: 1px solid #F8C8DC !important;\n' +
      '  border-radius: 12px !important; font-size: 16px !important;'));
    css.push(a89_rule('input:focus, select:focus, textarea:focus, .addon44-input:focus',
      '  border-color: #EC4899 !important; box-shadow: 0 0 0 3px rgba(236,72,153,0.18) !important;'));

    /* --- แถบล่าง / แชท --- */
    css.push(a89_rule('#addon51IgBottomBar',
      '  background: rgba(255,255,255,0.94) !important; border-top: 1px solid #F8C8DC !important;\n' +
      '  padding-bottom: env(safe-area-inset-bottom, 0px) !important;'));
    css.push(a89_rule('.chat-fab',
      '  background: ' + grad + ' !important; color: #FFFFFF !important; box-shadow: 0 8px 20px rgba(236,72,153,0.30) !important;'));
    css.push(a89_rule('.chat-window',
      '  background: var(--a89-pop) !important; border: 1px solid #F8C8DC !important; border-radius: 18px !important; color: var(--text) !important;'));
    css.push(a89_rule('.msg-user',
      '  background: ' + grad + ' !important; color: #FFFFFF !important;'));
    css.push(a89_rule('.msg-ai',
      '  background: #FFF0F6 !important; color: var(--text) !important; border: 1px solid #FBCFE8 !important;'));

    /* --- การ์ดต้อนรับ + มาสคอตแมวขาว (#cozy_welcome_header) --- */
    css.push(a89_rule('#cozy_welcome_header, .cozy_welcome_card',
      '  position: relative !important; min-height: 78px !important; padding-right: 100px !important;\n' +
      '  background-color: #FFE4EF !important;\n' +
      '  background-image: ' + banner + ', linear-gradient(135deg, #FFD6E7 0%, #FFE9F2 55%, #FBCFE8 100%) !important;\n' +
      '  background-size: 180px 90px, 100% 100% !important; background-repeat: repeat, no-repeat !important;\n' +
      '  border: 1px solid #F8C8DC !important; border-radius: 20px !important;\n' +
      '  box-shadow: 0 8px 22px rgba(236,72,153,0.16) !important; color: var(--text) !important;'));
    css.push(a89_rule('#cozy_welcome_header > div > div:nth-child(1)', '  color: #DB2777 !important;'));
    css.push(a89_rule('#cozy_welcome_header > div > div:nth-child(2)', '  color: #4A2538 !important;'));
    css.push(a89_rule('#cozy_welcome_header > div > div:nth-child(3)', '  color: #9D6B84 !important;'));
    css.push(a89_rule('#cozy_welcome_header .cozy_cat_avatar', '  display: none !important;'));
    css.push(a89_rule('#cozy_welcome_header::after',
      '  content: ""; position: absolute; top: 8px; right: 10px; width: 78px; height: 58px; pointer-events: none;\n' +
      '  background: ' + mascot + ' center / contain no-repeat;'));
    css.push(a89_rule('.cozy_motivation_card',
      '  background: #FFF0F6 !important; border: 1px solid #FBCFE8 !important; border-radius: 18px !important;'));
    css.push(a89_rule('.cozy_motivation_card .cozy_cat_avatar',
      '  border-color: #F472B6 !important; background: #FFE4EF !important;'));

    /* --- ตัวละครคู่ใจ (ไม่แตะตำแหน่ง/ขนาดรูปตัวละคร) --- */
    css.push(a89_rule('#addonRpgCompanionBox',
      '  background: var(--card) !important; border: 1px solid #F8C8DC !important; border-radius: 18px !important;\n' +
      '  box-shadow: 0 6px 20px rgba(236,72,153,0.08) !important; color: var(--text) !important;'));
    css.push(a89_rule('#addonRpgCompanionBox .rpg-window-frame',
      '  background: var(--card-2) !important; border: 1px solid var(--a89-row-bd) !important; border-radius: 14px !important;'));
    css.push(a89_rule('#addonRpgCompanionBox .rpg-sprite-stage:not(.is-critical)',
      '  background-color: #FBCFE8 !important;\n' +
      '  background-image: ' + stage + ', radial-gradient(circle, #FFF0F6 0%, #FBCFE8 100%) !important;\n' +
      '  background-size: 100% 100%, 100% 100% !important; background-repeat: no-repeat, no-repeat !important;\n' +
      '  border: 1.5px solid #F8C8DC !important; border-radius: 50% !important; overflow: visible !important;\n' +
      '  box-shadow: 0 4px 14px rgba(236,72,153,0.18) !important;'));

    /* --- สีแดงวิกฤต (แต้ม <= 0 หรือ HP = 0) คงไว้ตามเดิม --- */
    css.push('html.cozy_critical_override' + S.slice(4) + ' {\n' +
      '  --text: #FEE2E2; --muted: #FCA5A5; --card: #3B0F19; --card-2: #4A1420; --border: #7F1D1D;\n' +
      '  --a89-row-bd: #7F1D1D; --a89-pop: #3B0F19; --a89-input: #4A1420; --a89-track: #4A1420;\n' +
      '  color-scheme: dark;\n}');
    css.push('html.cozy_critical_override' + S.slice(4) + ' body {\n' +
      '  background: #2B0B12 !important; color: #FEE2E2 !important;\n}');
    css.push('html.cozy_critical_override' + S.slice(4) + ' .card,\n' +
      'html.cozy_critical_override' + S.slice(4) + ' #addonRpgCompanionBox {\n' +
      '  background: #3B0F19 !important; border-color: #EF4444 !important; color: #FEE2E2 !important;\n}');
    css.push('html.cozy_critical_override' + S.slice(4) + ' .topbar {\n' +
      '  background: rgba(43,11,18,0.92) !important; border-bottom-color: #EF4444 !important;\n}');

    return css.join('\n\n');
  }

  function a89_injectStyles() {
    if (document.getElementById(a89_STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = a89_STYLE_ID;
    st.textContent = a89_buildCss();
    document.head.appendChild(st);
  }

  /* ---------------------------------------------------------------
     สถานะธีม + theme-color (แถบสถานะมือถือ)
     --------------------------------------------------------------- */
  function a89_syncMode() {
    /* ส่วนที่ 65 ตั้ง attribute ให้อยู่แล้ว — ตรงนี้กันกรณีค่าที่บันทึกเป็น sakura-pink แต่ attribute ยังไม่ถูกตั้ง */
    if (a89_storedMode() === a89_MODE && !a89_isActive() && document.documentElement.getAttribute('data-cozy-mode') !== null) {
      document.documentElement.setAttribute('data-cozy-mode', a89_MODE);
    }
    document.documentElement.classList.toggle('cozy_critical_override', a89_isActive() ? a89_isCritical() : document.documentElement.classList.contains('cozy_critical_override'));
  }

  function a89_syncMeta() {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    if (a89_isActive()) {
      if (a89_origMeta === null) a89_origMeta = meta.getAttribute('content') || '';
      if (meta.getAttribute('content') !== a89_META_PINK) meta.setAttribute('content', a89_META_PINK);
    } else if (a89_origMeta !== null) {
      if (meta.getAttribute('content') === a89_META_PINK) meta.setAttribute('content', a89_origMeta || '#17233B');
      a89_origMeta = null;
    }
    if (!a89_metaObserved && typeof MutationObserver === 'function') {
      a89_metaObserved = true;
      /* เฝ้าเฉพาะ <meta theme-color> (ไม่ใช่ document.body) เพื่อกันส่วนที่ 65 รีเซ็ตสีกลับเป็นกรมท่า */
      new MutationObserver(function () { a89_syncMeta(); }).observe(meta, { attributes: true, attributeFilter: ['content'] });
    }
  }

  /* ---------------------------------------------------------------
     ตัวเลือกธีมในหน้าตั้งค่า
     --------------------------------------------------------------- */
  function a89_optionLabel() {
    return a89_tx('Sakura Pastel (ธีมชมพูพาสเทลสุดละมุน)', 'Sakura Pastel (Soft Kawaii Pink)');
  }

  function a89_removeBackupBox() {
    const b = document.getElementById(a89_BOX_ID);
    if (b) b.remove();
  }

  function a89_saveMode(mode) {
    try { localStorage.setItem(a89_MODE_KEY, mode); } catch (e) {}
    const u = a89_user();
    if (u) {
      if (!u.settings) u.settings = {};
      u.settings.cozyMode = mode;
      try { if (typeof window.saveCurrentUser === 'function') window.saveCurrentUser(); } catch (e) {}
    }
  }

  function a89_applyModeDirect(mode) {
    const root = document.documentElement;
    if (mode === 'legacy') {
      root.removeAttribute('data-cozy-mode');
      root.classList.remove('cozy_critical_override');
    } else {
      root.setAttribute('data-cozy-mode', mode);
      root.classList.toggle('cozy_critical_override', a89_isCritical());
    }
    a89_syncMeta();
  }

  function a89_ensureCozyOption(sel) {
    let opt = sel.querySelector('option[value="' + a89_MODE + '"]');
    if (!opt) {
      opt = document.createElement('option');
      opt.value = a89_MODE;
      sel.appendChild(opt);
    }
    const label = a89_optionLabel();
    if (opt.textContent !== label) opt.textContent = label;
    if (a89_storedMode() === a89_MODE && sel.value !== a89_MODE) sel.value = a89_MODE;
  }

  function a89_buildBackupBox(card) {
    const mode = a89_storedMode();
    const box = document.createElement('div');
    box.id = a89_BOX_ID;
    box.style.cssText = 'margin-bottom:14px;padding:12px 14px;border-radius:14px;border:1px solid var(--border);background:var(--card-2);';
    const opts = [
      [a89_MODE, a89_optionLabel()],
      ['cozy-light', a89_tx('Cozy Focus Light (โทนครีมอบอุ่น)', 'Cozy Focus Light (Warm Cream)')],
      ['cozy-dark', a89_tx('Cozy Focus Dark (โหมดมืดถนอมสายตา)', 'Cozy Focus Dark (Midnight Navy)')],
      ['legacy', a89_tx('ธีมดั้งเดิม (Classic RPG)', 'Classic RPG Theme (Original)')]
    ];
    box.innerHTML =
      '<label for="' + a89_SELECT_ID + '" style="font-size:13px;font-weight:700;color:var(--text);margin-bottom:6px;display:block;">' +
      a89_tx('โหมดหน้าตาแอป (ธีม)', 'Appearance Mode (Theme)') + '</label>' +
      '<select id="' + a89_SELECT_ID + '">' +
      opts.map(function (o) {
        return '<option value="' + o[0] + '"' + (mode === o[0] ? ' selected' : '') + '>' + a89_esc(o[1]) + '</option>';
      }).join('') + '</select>';
    const grid = card.querySelector('.grid-2');
    if (grid) card.insertBefore(box, grid); else card.appendChild(box);
    const sel = box.querySelector('select');
    sel.addEventListener('change', function (e) {
      const next = e.target.value;
      a89_saveMode(next);
      a89_applyModeDirect(next);
    });
  }

  function a89_ensureThemeSelector() {
    const cozySel = document.getElementById('cozy_mode_select');
    if (cozySel) {
      a89_selectMisses = 0;
      a89_removeBackupBox();
      a89_ensureCozyOption(cozySel);
      return;
    }
    const card = document.querySelector('#sec-settings .card');
    if (!card) return;
    const existing = document.getElementById(a89_BOX_ID);
    if (existing) {
      const sel = document.getElementById(a89_SELECT_ID);
      const wantLabel = a89_optionLabel();
      const o = sel && sel.querySelector('option[value="' + a89_MODE + '"]');
      if (o && o.textContent !== wantLabel) { existing.remove(); a89_buildBackupBox(card); }
      else if (sel && sel.value !== a89_storedMode() && a89_storedMode() !== 'cozy-light') sel.value = a89_storedMode();
      return;
    }
    /* รอให้ส่วนที่ 65 ฉีดกล่องเลือกธีมก่อน หากยังไม่มีหลายรอบจึงสร้างกล่องสำรอง */
    a89_selectMisses++;
    if (a89_selectMisses >= a89_BACKUP_AFTER_MISSES) a89_buildBackupBox(card);
  }

  function a89_refresh() {
    try {
      a89_injectStyles();
      a89_syncMode();
      a89_ensureThemeSelector();
      a89_syncMeta();
    } catch (e) {}
  }
  window.a89_refresh = a89_refresh;

  /* ---------------------------------------------------------------
     ลูปเบา ๆ: setTimeout แบบ recursive + Guard Flag + visibilitychange
     --------------------------------------------------------------- */
  function a89_loop() {
    a89_loopTimer = null;
    if (document.hidden) { a89_loopActive = false; return; }
    a89_refresh();
    a89_loopTimer = setTimeout(a89_loop, a89_LOOP_MS);
  }
  function a89_startLoop() {
    if (a89_loopTimer) clearTimeout(a89_loopTimer);
    a89_loopActive = true;
    a89_loopTimer = setTimeout(a89_loop, a89_LOOP_MS);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    a89_refresh();
    a89_startLoop();
  });

  /* เมื่อผู้ใช้เปลี่ยนตัวเลือกธีม: ให้ส่วนที่ 65 ทำงานก่อน แล้วค่อยซิงก์ theme-color */
  document.addEventListener('change', function (e) {
    const id = e && e.target && e.target.id;
    if (id === 'cozy_mode_select' || id === a89_SELECT_ID) setTimeout(a89_refresh, 40);
    if (id === 'set_lang') setTimeout(a89_refresh, 120);
  });

  /* ---------------------------------------------------------------
     Non-destructive Function Wrapping
     --------------------------------------------------------------- */
  const a89_prevBoot = window.bootApp;
  if (typeof a89_prevBoot === 'function') {
    window.bootApp = function () {
      const r = a89_prevBoot.apply(this, arguments);
      a89_refresh();
      a89_startLoop();
      return r;
    };
  }
  const a89_prevRenderAll = window.renderAll;
  if (typeof a89_prevRenderAll === 'function') {
    window.renderAll = function () {
      const r = a89_prevRenderAll.apply(this, arguments);
      a89_refresh();
      return r;
    };
  }
  const a89_prevRenderDash = window.renderDashboard;
  if (typeof a89_prevRenderDash === 'function') {
    window.renderDashboard = function () {
      const r = a89_prevRenderDash.apply(this, arguments);
      a89_syncMeta();
      return r;
    };
  }
  const a89_prevSave = window.saveCurrentUser;
  if (typeof a89_prevSave === 'function') {
    window.saveCurrentUser = function () {
      const r = a89_prevSave.apply(this, arguments);
      /* แต้ม/HP เปลี่ยนมักตามด้วยการบันทึก — คงสถานะสีแดงวิกฤตให้ตรงกับธีมซากุระ */
      try { if (a89_isActive()) document.documentElement.classList.toggle('cozy_critical_override', a89_isCritical()); } catch (e) {}
      return r;
    };
  }
  const a89_prevToggleLang = window.toggleAddonForceLang;
  if (typeof a89_prevToggleLang === 'function') {
    window.toggleAddonForceLang = function () {
      const r = a89_prevToggleLang.apply(this, arguments);
      setTimeout(a89_refresh, 100);
      setTimeout(a89_refresh, 400);
      return r;
    };
  }

  /* เริ่มต้น */
  a89_injectStyles();
  a89_refresh();
  a89_startLoop();
})();
/* =====================================================================
   a89-sw-bg.js — LifeFlow Background System Notification (ส่วนที่ 89, ฝั่ง Service Worker)

   วิธีติดตั้ง (ทำครั้งเดียว): เปิดไฟล์ sw.js เดิมของโปรเจกต์ แล้วเพิ่มบรรทัดนี้ "บรรทัดแรกสุด"
       importScripts('./a89-sw-bg.js');
   จากนั้นอัปโหลด a89-sw-bg.js ไว้โฟลเดอร์เดียวกับ sw.js / index.html

   ไฟล์นี้ไม่ไปแก้ handler เดิมของ sw.js (เพิ่มเฉพาะ listener ของตัวเอง)
   - อ่านตารางเวลา/เซสชันจาก IndexedDB "a89_BgNotifyVault" ที่หน้าเว็บเขียนไว้
   - ตรวจเวลาแจ้งเตือน + ดึง adminAlerts + publicThreads จาก Firebase RTDB ในเบื้องหลัง
   - แสดง System Notification ผ่าน self.registration.showNotification (มีเสียง/สั่น/ค้างจนกดปิด)
   - กันแจ้งซ้ำด้วย notifiedKeys ใน IndexedDB (ใช้ร่วมกับหน้าเว็บ)
   ===================================================================== */
(function a89_swInit() {
  'use strict';
  if (self.a89_swInstalled) return;
  self.a89_swInstalled = true;

  const A89_DB = 'a89_BgNotifyVault';
  const A89_STORE = 'kv';
  const A89_PERIODIC_TAG = 'a89-bg-schedule-check';
  const A89_GRACE_MS = 20 * 60 * 1000;        // แจ้งย้อนหลังได้ไม่เกิน 20 นาทีหลังเวลาเป้าหมาย
  const A89_FORUM_MIN_GAP_MS = 60 * 1000;     // ดึงกระทู้ไม่ถี่กว่า 1 ครั้ง/นาที
  const A89_KEEP_KEYS_MS = 3 * 24 * 3600 * 1000;
  const A89_FETCH_TIMEOUT_MS = 8000;
  const A89_DEFAULT_DB = 'https://lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app';

  /* ------------------------- IndexedDB ------------------------- */
  function a89_idbOpen() {
    return new Promise(function (resolve, reject) {
      let req;
      try { req = indexedDB.open(A89_DB, 1); } catch (e) { reject(e); return; }
      req.onupgradeneeded = function () {
        if (!req.result.objectStoreNames.contains(A89_STORE)) req.result.createObjectStore(A89_STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }
  async function a89_idbGet(key) {
    const db = await a89_idbOpen();
    return new Promise(function (resolve, reject) {
      const tx = db.transaction(A89_STORE, 'readonly');
      const rq = tx.objectStore(A89_STORE).get(key);
      rq.onsuccess = function () { resolve(rq.result); };
      rq.onerror = function () { reject(rq.error); };
      tx.oncomplete = function () { db.close(); };
    });
  }
  /* อ่าน-แก้-เขียนภายใน transaction เดียว เพื่อไม่ให้ชนกับหน้าเว็บที่เขียน notifiedKeys พร้อมกัน */
  async function a89_idbMerge(key, fn) {
    const db = await a89_idbOpen();
    return new Promise(function (resolve, reject) {
      const tx = db.transaction(A89_STORE, 'readwrite');
      const st = tx.objectStore(A89_STORE);
      const rq = st.get(key);
      rq.onsuccess = function () {
        let next;
        try { next = fn(rq.result); } catch (e) { next = rq.result; }
        st.put(next, key);
      };
      tx.oncomplete = function () { db.close(); resolve(); };
      tx.onerror = function () { db.close(); reject(tx.error); };
      tx.onabort = function () { db.close(); reject(tx.error); };
    });
  }

  /* ------------------------- Helpers ------------------------- */
  function a89_sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function a89_perm() {
    try { return self.Notification ? self.Notification.permission : 'denied'; } catch (e) { return 'denied'; }
  }
  async function a89_hasVisibleClient() {
    try {
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      return list.some(function (c) { return c.visibilityState === 'visible'; });
    } catch (e) { return false; }
  }
  async function a89_fetchJson(url) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl ? setTimeout(function () { ctl.abort(); }, A89_FETCH_TIMEOUT_MS) : null;
    try {
      const res = await fetch(url, { cache: 'no-store', signal: ctl ? ctl.signal : undefined });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  function a89_dbBase(session) {
    const raw = (session && (session.FIREBASE_DB_URL || session.dbUrl)) || A89_DEFAULT_DB;
    return String(raw).replace(/\/+$/, '');
  }
  function a89_show(title, body, tag, extra) {
    const data = Object.assign({ a89: true, url: './' }, (extra && extra.data) || {});
    const urgent = !!(extra && extra.urgent);
    return self.registration.showNotification(title, {
      body: body,
      icon: './logo.png',
      badge: './logo.png',
      tag: tag,
      renotify: true,
      requireInteraction: true,
      vibrate: urgent ? [500, 200, 500, 200, 500] : [300, 150, 300],
      silent: false,
      data: data
    });
  }
  async function a89_markNotified(key) {
    await a89_idbMerge('notifiedKeys', function (cur) {
      const map = cur && typeof cur === 'object' ? cur : {};
      const now = Date.now();
      Object.keys(map).forEach(function (k) { if (now - Number(map[k] || 0) > A89_KEEP_KEYS_MS) delete map[k]; });
      map[key] = now;
      return map;
    });
  }

  /* ------------------------- 1) คิวเวลาเรียน/งาน ------------------------- */
  async function a89_checkQueue(session, visible, notified) {
    const queue = await a89_idbGet('queue');
    if (!Array.isArray(queue)) return 0;
    const now = Date.now();
    let shown = 0;
    for (let i = 0; i < queue.length; i++) {
      const ev = queue[i];
      if (!ev || !ev.key || !ev.ts) continue;
      if (ev.ts > now || now - ev.ts > A89_GRACE_MS) continue;
      if (notified[ev.key]) continue;
      if (visible) continue; // เปิดแอปอยู่: ให้ส่วนที่ 83 แจ้งในแอปแทน (ไม่ mark เพื่อไม่ให้พลาดถ้าออกจากแอปทันที)
      try {
        await a89_show(ev.title, ev.body, ev.tag || ('a89-' + ev.key), {});
        await a89_markNotified(ev.key);
        notified[ev.key] = now;
        shown++;
      } catch (e) {}
    }
    return shown;
  }

  /* ------------------------- 2) adminAlerts ------------------------- */
  async function a89_checkAdminAlerts(session, visible, notified) {
    if (!session.userKey) return 0;
    const base = a89_dbBase(session);
    const url = base + '/adminAlerts/' + session.userKey + '.json?orderBy=%22%24key%22&limitToLast=20';
    const data = await a89_fetchJson(url);
    if (!data || typeof data !== 'object') return 0;
    const fresh = Object.keys(data)
      .map(function (id) { return { id: id, v: data[id] }; })
      .filter(function (x) {
        return x.v && typeof x.v === 'object' && x.v.delivered !== true && x.v.notifiedSw !== true && !notified['a89|admin|' + x.id];
      })
      .sort(function (a, b) { return (Number(a.v.createdAt) || 0) - (Number(b.v.createdAt) || 0); });
    let shown = 0;
    for (let i = 0; i < fresh.length; i++) {
      const x = fresh[i];
      if (visible) break; // เปิดแอปอยู่: ส่วนที่ 82 โพลล์และแสดงในแอปอยู่แล้ว
      const urgent = x.v.priority === 'urgent';
      const title = (urgent ? '🚨 ' : '🔔 ') + String(x.v.title || 'LifeFlow');
      try {
        await a89_show(title, String(x.v.message || ''), 'a89-admin-' + x.id, { urgent: urgent });
        await a89_markNotified('a89|admin|' + x.id);
        notified['a89|admin|' + x.id] = Date.now();
        shown++;
        /* ไม่แตะ delivered — ให้ส่วนที่ 82 แสดงแจ้งเตือนค้างในแอปอีกครั้งเมื่อผู้ใช้เปิดแอป */
        fetch(base + '/adminAlerts/' + session.userKey + '/' + encodeURIComponent(x.id) + '.json', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notifiedSw: true, notifiedSwAt: Date.now() })
        }).catch(function () {});
      } catch (e) {}
    }
    return shown;
  }

  /* ------------------------- 3) กระทู้ใหม่ (publicThreads) ------------------------- */
  async function a89_checkForum(session, visible) {
    const meta = (await a89_idbGet('forumMeta')) || {};
    const now = Date.now();
    if (now - Number(meta.lastFetchAt || 0) < A89_FORUM_MIN_GAP_MS) return 0;
    const forumTs = await a89_idbGet('forumTs'); // { uid, ts } ซิงก์กับ localStorage ของส่วนที่ 83 ฝั่งหน้าเว็บ
    const data = await a89_fetchJson(a89_dbBase(session) + '/publicThreads.json');
    await a89_idbMerge('forumMeta', function (cur) { return Object.assign({}, cur || {}, { lastFetchAt: Date.now() }); });
    if (!data || typeof data !== 'object') return 0;

    const lastTs = forumTs && forumTs.uid === session.uid ? Number(forumTs.ts || 0) : 0;
    const hasBaseline = !!(forumTs && forumTs.uid === session.uid && forumTs.ts);
    let newest = lastTs;
    const fresh = [];
    Object.keys(data).forEach(function (tid) {
      const th = data[tid];
      if (!th || typeof th !== 'object') return;
      const created = Number(th.createdAt || 0);
      if (!created) return;
      if (created > newest) newest = created;
      if (created > lastTs) fresh.push(Object.assign({ id: tid }, th, { createdAt: created }));
    });

    if (!hasBaseline) { // ครั้งแรก: ตั้งจุดอ้างอิงเฉยๆ ไม่แจ้งย้อนหลัง
      await a89_idbMerge('forumTs', function () { return { uid: session.uid, ts: newest }; });
      return 0;
    }
    if (visible) return 0; // เปิดแอปอยู่ ให้ส่วนที่ 83 ดูแล (ไม่เลื่อน ts)
    if (!fresh.length) return 0;
    await a89_idbMerge('forumTs', function () { return { uid: session.uid, ts: newest }; });

    const myName = String(session.name || '').trim();
    const others = fresh.filter(function (t) {
      const mine = (t.authorId && String(t.authorId) === session.uid) ||
        (!t.authorId && myName && String(t.authorName || '') === myName);
      return !mine;
    }).sort(function (a, b) { return a.createdAt - b.createdAt; });
    if (!others.length) return 0;

    const en = String(session.lang || 'th').toLowerCase() === 'en';
    const last = others[others.length - 1];
    const who = String(last.authorName || (en ? 'Someone' : 'ผู้ใช้'));
    const topic = String(last.title || '').slice(0, 80);
    const extra = others.length > 1 ? (en ? ' (+' + (others.length - 1) + ' more)' : ' (และอีก ' + (others.length - 1) + ' กระทู้)') : '';
    await a89_show(
      en ? 'LifeFlow • New forum thread' : 'LifeFlow • กระทู้ถาม-ตอบใหม่',
      (en ? who + ' posted: ' + topic : who + ' ตั้งกระทู้: ' + topic) + extra,
      'a89-forum-' + last.id, {}
    );
    return 1;
  }

  /* ------------------------- ตัวรันหลัก (กันรันซ้อน) ------------------------- */
  let a89_running = null;
  async function a89_doCheck() {
    if (a89_perm() !== 'granted') return;
    const session = await a89_idbGet('session');
    if (!session || !session.userKey) return;
    const visible = await a89_hasVisibleClient();
    const notified = (await a89_idbGet('notifiedKeys')) || {};
    try { await a89_checkQueue(session, visible, notified); } catch (e) {}
    try { await a89_checkAdminAlerts(session, visible, notified); } catch (e) {}
    try { await a89_checkForum(session, visible); } catch (e) {}
  }
  function a89_check() {
    if (a89_running) return a89_running;
    a89_running = a89_doCheck().catch(function () {}).then(function () { a89_running = null; });
    return a89_running;
  }

  /* ------------------------- Event listeners (เพิ่มเฉพาะของเรา) ------------------------- */
  self.addEventListener('message', function (event) {
    const d = event.data || {};
    if (d.type === 'A89_PING') {
      try { if (event.source && event.source.postMessage) event.source.postMessage({ type: 'A89_PONG', v: 1 }); } catch (e) {}
      return;
    }
    if (d.type === 'A89_CHECK') {
      event.waitUntil(a89_check());
      return;
    }
    if (d.type === 'A89_TEST') {
      const delay = Math.max(0, Math.min(Number(d.delayMs) || 0, 25000));
      event.waitUntil(
        a89_sleep(delay).then(function () {
          return a89_show(
            String(d.title || 'LifeFlow • Test'),
            String(d.body || ''),
            String(d.tag || ('a89-test-' + Date.now())),
            { urgent: true }
          );
        }).catch(function () {})
      );
    }
  });

  self.addEventListener('periodicsync', function (event) {
    if (event.tag === A89_PERIODIC_TAG) event.waitUntil(a89_check());
  });
  self.addEventListener('sync', function (event) {
    if (event.tag === A89_PERIODIC_TAG) event.waitUntil(a89_check());
  });

  self.addEventListener('notificationclick', function (event) {
    const n = event.notification;
    if (!n || !n.data || n.data.a89 !== true) return; // ปล่อยให้ handler เดิมจัดการของตัวเอง
    try { n.close(); } catch (e) {}
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
        for (let i = 0; i < list.length; i++) {
          if ('focus' in list[i]) return list[i].focus();
        }
        if (self.clients.openWindow) return self.clients.openWindow(n.data.url || './');
      }).catch(function () {})
    );
  });

  self.addEventListener('activate', function (event) {
    event.waitUntil(a89_check());
  });
})();
