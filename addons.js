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
    box.innerHTML += `<div class="msg-ai">ข้อมูลปัจจุบันของคุณ:\n• เวลาว่างวันนี้: ${freeToday || 'เต็มทั้งวัน'}\n• งานค้าง: ${pending || 'ไม่มี'}\n(กรุณาใส่ API Key ในตั้งค่าเพื่อคุยกับ AI)</div>`;
    box.scrollTop = box.scrollHeight;
    return;
  }

  // สร้าง ID ไม่ซ้ำกันในแต่ละข้อความ ป้องกันอาการค้าง
  const msgId = 'ai_' + Date.now();
  box.innerHTML += `<div class="msg-ai" id="${msgId}">กำลังวิเคราะห์ตาราง...</div>`;
  box.scrollTop = box.scrollHeight;

  const payload = {
    contents: [{ role: 'user', parts: [{ text: `คุณคือโค้ชวินัยส่วนตัว ตอบกระชับ ตรงประเด็น อ้างอิงข้อมูลผู้ใช้: [${contextStr}]\nคำถาม: ${q}` }] }]
  };

  // ลองเรียก Google AI Studio Endpoint ก่อน แล้วค่อยสลับไป Vertex AI
  const endpoints = [
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
    `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=${apiKey}`
  ];

  let lastErr = 'ไม่สามารถเชื่อมต่อได้';
  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      const ans = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (ans) {
        document.getElementById(msgId).textContent = ans;
        box.scrollTop = box.scrollHeight;
        return;
      }
      if (data?.error?.message) lastErr = data.error.message;
    } catch (err) {
      lastErr = err.message;
    }
  }

  document.getElementById(msgId).textContent = `เกิดข้อผิดพลาด: ${lastErr}\n\nคำแนะนำ: กดเข้าลิงก์ด้านล่างเพื่อกดปุ่ม ENABLE เปิดใช้งาน API หรือสร้างคีย์ที่ขึ้นต้นด้วย AIzaSy...\nhttps://console.developers.google.com/apis/api/aiplatform.googleapis.com/overview?project=509362205851`;
  box.scrollTop = box.scrollHeight;
};
