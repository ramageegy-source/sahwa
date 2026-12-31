// ساعة منطقية هجينة: رقم بالمللي ثانية لا يرجع للخلف أبدًا، حتى لو ساعة أحد الجهازين متأخرة.
export function createClock({ now = Date.now, last = 0 } = {}) {
  let current = last;
  return {
    tick() {
      current = Math.max(now(), current + 1);
      return current;
    },
    observe(ts) {
      if (Number.isFinite(ts) && ts > current) current = ts;
    },
    get last() {
      return current;
    },
  };
}
