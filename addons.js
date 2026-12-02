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
    box.innerHTML += `<div class="msg-ai">ข้อมูลปัจจุบันของคุณ:\n• เวลาว่างวันนี้: ${freeToday || 'เต็มทั้งวัน'}\n• งานค้าง: ${pending || 'ไม่มี'}\n(ใส่ API Key ในตั้งค่าเพื่อคุยกับ AI)</div>`;
    box.scrollTop = box.scrollHeight;
    return;
  }

  const msgId = 'ai_' + Date.now();
  box.innerHTML += `<div class="msg-ai" id="${msgId}">กำลังวิเคราะห์ตาราง...</div>`;
  box.scrollTop = box.scrollHeight;

  const sysPrompt = `คุณคือโค้ชวินัยส่วนตัว ตอบกระชับ ตรงประเด็น อ้างอิงข้อมูลผู้ใช้: [${contextStr}]`;

  try {
    // 1. กรณีใช้ OpenRouter API Key (sk-or-v1-...)
    if (apiKey.startsWith('sk-or-')) {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: 'google/gemini-2.0-flash-exp:free',
          messages: [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: q }
          ]
        })
      });
      const data = await res.json();
      const ans = data?.choices?.[0]?.message?.content;
      document.getElementById(msgId).textContent = ans || `OpenRouter Error: ${data?.error?.message || 'ไม่สามารถเชื่อมต่อได้'}`;
      box.scrollTop = box.scrollHeight;
      return;
    }

    // 2. กรณีใช้ Groq API Key (gsk_...)
    if (apiKey.startsWith('gsk_')) {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          messages: [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: q }
          ]
        })
      });
      const data = await res.json();
      const ans = data?.choices?.[0]?.message?.content;
      document.getElementById(msgId).textContent = ans || `Groq Error: ${data?.error?.message || 'ไม่สามารถเชื่อมต่อได้'}`;
      box.scrollTop = box.scrollHeight;
      return;
    }

    // 3. กรณีใช้ Gemini API Key (AIzaSy...)
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: `${sysPrompt}\nคำถาม: ${q}` }] }]
      })
    });
    const data = await res.json();
    const ans = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    document.getElementById(msgId).textContent = ans || `Gemini Error: ${data?.error?.message || 'ไม่สามารถเชื่อมต่อได้'}`;
  } catch (err) {
    document.getElementById(msgId).textContent = `เกิดข้อผิดพลาดเครือข่าย: ${err.message}`;
  }

  box.scrollTop = box.scrollHeight;
};
