export function isPositiveInt(value) {
  return Number.isSafeInteger(Number(value)) && Number(value) > 0 && String(value).trim() !== '';
}

export function isNonNegativeMoney(value) {
  const text = String(value ?? '').trim();
  return /^\d{1,8}(\.\d{1,2})?$/.test(text);
}

export function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? '').trim()) && String(value).length <= 190;
}
