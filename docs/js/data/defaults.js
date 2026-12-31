// البيانات المبدئية: عامة تمامًا ودون أي معلومة شخصية، بمعرّفات ثابتة ووقت 0
// حتى لا تتكرر بين الجهازين ولا تغلب أي تعديل من المستخدم.
import { seedRecord } from '../core/records.js';

const track = (slug, name, icon, color, order, enabled = true) =>
  ['tracks', `track:${slug}`, { name, icon, color, order, enabled, focus: false }];

const template = (type, seasonId, fields) =>
  ['dayTemplates', seasonId ? `tpl:${type}:${seasonId.split(':')[1]}` : `tpl:${type}`, { dayType: type, seasonId, ...fields }];

const block = (kind, label, start, duration) => ({ kind, label, start: start * 60, duration: duration * 60 });
const RAMADAN = 'season:ramadan-2027';
const night = block('sleep', 'النوم', 23, 7.5);

export const FIXED = {
  cases: { key: 'cases', title: 'تسجيل الحالات', icon: 'clipboard' },
  anki: { key: 'anki', title: 'مراجعة Anki', icon: 'cards', habitId: 'habit:anki' },
};

const rows = [
  track('medicine', 'الطب', 'stethoscope', 'medicine', 1),
  track('project', 'المشروع', 'rocket', 'project', 2),
  track('body', 'الجسم', 'dumbbell', 'body', 3),
  track('family', 'الأسرة والنفس', 'heart', 'family', 4),
  track('content', 'المحتوى', 'video', 'content', 5, false),
  track('writing', 'الكتابة', 'pen', 'writing', 6, false),
  track('management', 'إدارة الأعمال', 'briefcase', 'management', 7, false),

  template('normal', null, {
    name: 'اليوم العادي', taskCap: 3, highCap: null, allowHeavy: true, fixedTasks: [],
    blocks: [block('work', 'المستشفى', 8, 6), block('focus', 'وقت التركيز', 17, 2), night],
  }),
  template('off', null, {
    name: 'الإجازة', taskCap: 5, highCap: 2, allowHeavy: true, fixedTasks: [],
    blocks: [block('focus', 'وقت التركيز', 10, 2), block('review', 'المراجعة الأسبوعية', 17, 0.5), night],
  }),
  template('oncall', null, {
    name: 'النبطشية', taskCap: 2, highCap: 0, allowHeavy: false, fixedTasks: ['cases', 'anki'], blocks: [],
  }),
  template('postcall', null, {
    name: 'بعد النبطشية', taskCap: 2, highCap: 0, allowHeavy: false, fixedTasks: [],
    blocks: [block('sleep', 'نوم الاستشفاء', 9, 5), night],
  }),
  template('normal', RAMADAN, {
    name: 'اليوم العادي في رمضان', taskCap: 3, highCap: null, allowHeavy: true, fixedTasks: [],
    blocks: [block('meal', 'السحور', 4, 0.5), block('work', 'المستشفى', 8, 6), block('meal', 'الإفطار', 18, 1), block('focus', 'وقت التركيز', 21, 1.5)],
  }),
  template('off', RAMADAN, {
    name: 'الإجازة في رمضان', taskCap: 5, highCap: 2, allowHeavy: true, fixedTasks: [],
    blocks: [block('meal', 'السحور', 4, 0.5), block('focus', 'وقت التركيز', 11, 2), block('meal', 'الإفطار', 18, 1), block('review', 'المراجعة الأسبوعية', 21, 0.5)],
  }),

  ['seasons', RAMADAN, { name: 'رمضان', from: '2027-02-08', to: '2027-03-08', dayStart: 3 * 60, estimated: true }],

  ['cycles', 'cycle:2027-1', { name: 'الربع الأول', startKey: '2027-01-02', endKey: '2027-04-02' }],
  ['cycles', 'cycle:2027-2', { name: 'الربع الثاني', startKey: '2027-04-03', endKey: '2027-07-02' }],
  ['cycles', 'cycle:2027-3', { name: 'الربع الثالث', startKey: '2027-07-03', endKey: '2027-10-01' }],
  ['cycles', 'cycle:2027-4', { name: 'الربع الرابع', startKey: '2027-10-02', endKey: '2027-12-31' }],

  ['habits', 'habit:workout', {
    name: 'التمرين', icon: 'dumbbell', trackId: 'track:body', order: 1, enabled: true,
    fullLabel: 'تمرين كامل', minLabel: '10 دقائق إطالة ومشي',
    targets: [{ key: 'gym', label: 'جيم', count: 3 }, { key: 'combat', label: 'قتالي', count: 1 }],
  }],
  ['habits', 'habit:reading', {
    name: 'القراءة', icon: 'book', trackId: 'track:family', order: 2, enabled: true,
    fullLabel: 'هدف اليوم', minLabel: '5 صفحات', targets: [],
  }],
  ['habits', 'habit:nutrition', {
    name: 'التغذية', icon: 'meal', trackId: 'track:body', order: 3, enabled: true,
    fullLabel: 'تسجيل كامل', minLabel: 'البروتين + 2 لتر ماء', targets: [],
  }],
  ['habits', 'habit:anki', {
    name: 'مراجعة Anki', icon: 'cards', trackId: 'track:medicine', order: 4, enabled: true,
    fullLabel: 'كل بطاقات اليوم', minLabel: '10 دقائق', targets: [],
  }],

  ['settings', 'set:body', { age: null, sex: null, weightKg: null, heightCm: null, activity: null }],
  ['settings', 'set:targets', { calories: null, protein: null, fat: null, carbs: null, fiber: null, waterMl: null }],
  ['settings', 'set:schedule', { dayStart: 5 * 60, offWeekdays: [5], shiftStart: 8 * 60, shiftDuration: 24 * 60 }],
  ['settings', 'set:links', { osteonUrl: null }],
];

export const defaultRecords = () => rows.map(([store, id, fields]) => [store, seedRecord(id, fields)]);
