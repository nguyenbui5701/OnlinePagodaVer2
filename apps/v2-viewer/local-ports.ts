export function localPort(value: string | undefined, fallback: number) {
  if (value === undefined || value === '') return fallback;
  if (!/^\d{1,5}$/.test(value) || +value < 1024 || +value > 65535) throw new Error('Invalid loopback port');
  return +value;
}
