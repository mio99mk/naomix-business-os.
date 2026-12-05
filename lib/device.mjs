// Short, human device label from a User-Agent header, e.g. "iPhone · Safari". No fingerprinting: only the label is stored.
export function deviceLabel(ua) {
  const s = String(ua || '').slice(0, 400);
  if (!s) return 'Непознат уред';
  const os = /iPhone/.test(s) ? 'iPhone' : /iPad/.test(s) ? 'iPad' : /Android/.test(s) ? 'Android'
    : /Windows/.test(s) ? 'Windows' : /Mac OS X|Macintosh/.test(s) ? 'Mac' : /Linux/.test(s) ? 'Linux' : 'Друг систем';
  const br = /Edg\//.test(s) ? 'Edge' : /OPR\//.test(s) ? 'Opera' : /Firefox\/|FxiOS/.test(s) ? 'Firefox'
    : /Chrome\/|CriOS/.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : /node|curl|undici/i.test(s) ? 'Скрипта' : 'Прелистувач';
  return `${os} · ${br}`;
}
