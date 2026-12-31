// أهداف مقترحة من بيانات الجسم، كلها قابلة للتعديل.
// الطاقة الأساسية: معادلة Mifflin–St Jeor. البروتين: 1.6–2.2 جم/كجم من خطة 2027.
// البداية بسعرات الثبات دون عجز: أول أسبوعين تسجيل دون تغيير.

export const ACTIVITY = {
  sedentary: { factor: 1.2, label: 'قليل الحركة' },
  light: { factor: 1.375, label: 'حركة خفيفة' },
  moderate: { factor: 1.55, label: 'متوسط (3–5 تمارين أسبوعيًا)' },
  high: { factor: 1.725, label: 'عالٍ (تمرين شبه يومي)' },
};
export const PROTEIN_RANGE = [1.6, 2.2];
export const MIN_WATER_ML = 2000;

const LIMITS = { age: [16, 90], weightKg: [35, 250], heightCm: [130, 220] };

export function bodyErrors(body) {
  const errors = {};
  for (const [field, [min, max]] of Object.entries(LIMITS)) {
    const v = body[field];
    if (!Number.isFinite(v) || v < min || v > max) errors[field] = `اكتب رقمًا بين ${min} و${max}`;
  }
  if (!['male', 'female'].includes(body.sex)) errors.sex = 'اختر النوع';
  if (!ACTIVITY[body.activity]) errors.activity = 'اختر مستوى النشاط';
  return errors;
}

const round = (n, step) => Math.round(n / step) * step;

export function suggestTargets(body) {
  if (Object.keys(bodyErrors(body)).length) return null;
  const { weightKg, heightCm, age, sex, activity } = body;
  const resting = 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);
  const calories = round(resting * ACTIVITY[activity].factor, 10);
  const [low, high] = PROTEIN_RANGE.map((g) => round(g * weightKg, 5));
  const protein = round((low + high) / 2, 5);
  const fat = round((calories * 0.28) / 9, 5);
  return {
    calories,
    protein,
    proteinLow: low,
    proteinHigh: high,
    fat,
    carbs: round(Math.max(0, calories - protein * 4 - fat * 9) / 4, 5),
    fiber: round((calories / 1000) * 14, 1),
    waterMl: MIN_WATER_ML,
  };
}
