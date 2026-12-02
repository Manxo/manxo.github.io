/* Demo mode only (used while CONFIG.SCRIPT_URL is not set). Mirrors the backend's response shape. */
function demoData(email) {
  const trades = ['Garment', 'Tailoring', 'Embroidery'];
  const yps = Array.from({ length: 24 }, (_, i) => ({
    email: i === 0 ? 'yp@demo.org' : `yp${i}@demo.org`,
    code: `YP/BTS/${String(70 + i).padStart(4, '0')}`,
    name: i === 0 ? 'Onyinyechi Onele Cynthia' : `Demo YP ${i}`,
    trade: trades[i % 3],
    mcp: `MCP/BTS/${140 + (i % 6)}`,
  }));
  const attendance = [];
  yps.forEach((y, i) => {
    for (let t = Date.UTC(2026, 8, 16); t <= Date.UTC(2026, 9, 16); t += 864e5) {
      const d = new Date(t);
      if (d.getUTCDay() === 0) continue;
      ['AM', 'PM'].forEach((s, k) => {
        if (Math.random() < 0.86 - (i % 5) * 0.04 - k * 0.03) attendance.push({ code: y.code, date: d.toISOString().slice(0, 10), session: s });
      });
    }
  });
  if (email === 'admin@demo.org') return { role: 'admin', user: { name: 'MERL Admin', email }, yps, attendance };
  const me = yps.find(y => y.email === email);
  if (!me) return { error: 'We could not find that email. Check the spelling or contact your MCP.' };
  return { role: 'yp', user: me, yps: [me], attendance: attendance.filter(a => a.code === me.code) };
}
