/* ==========================================================================
   ADDONS PART 2 (ไฟล์ส่วนเสริมชุดที่ 2 - เริ่มตั้งแต่ส่วนที่ 44 เป็นต้นไป)
   โหลดต่อจาก app.js และ addons.js
   ========================================================================== */

/* === 44. [ชื่อฟีเจอร์ใหม่ของคุณ] === */
(function initAddonPart2Template() {
  // ฟังก์ชันเช็กภาษาปัจจุบัน (อ้างอิงร่วมกับ addons.js และระบบหลัก)
  function isEn() {
    if (typeof window._forceAddonLang === 'string') {
      return window._forceAddonLang.toLowerCase() === 'en';
    }
    if (typeof currentUser !== 'undefined' && currentUser?.settings?.lang) {
      return String(currentUser.settings.lang).toLowerCase() === 'en';
    }
    return false;
  }

  // ฟังก์ชันเริ่มต้นทำงานเมื่อแอปพร้อม
  function onAppReady() {
    // ใส่โค้ดหรือ Event Listener ของฟีเจอร์ใหม่ตรงนี้
  }

  // Hook เข้ากับ bootApp เดิมอย่างปลอดภัย (ไม่ทับของเก่า)
  const _prevBootApp44 = window.bootApp;
  window.bootApp = function(user) {
    const res = typeof _prevBootApp44 === 'function' ? _prevBootApp44.apply(this, arguments) : undefined;
    setTimeout(onAppReady, 250);
    return res;
  };

  // กรณีผู้ใช้ล็อกอินค้างไว้อยู่แล้วตอนโหลดสคริปต์
  if (typeof currentUser !== 'undefined' && currentUser && currentUser.id) {
    setTimeout(onAppReady, 250);
  }
})();
