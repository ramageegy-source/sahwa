import { button, h } from '../dom.js';
import { icon } from '../icons.js';
import { openSheet } from '../sheet.js';
import { taskSheet } from './task.js';
import { habitSheet } from './habit.js';
import { sleepSheet } from './sleep.js';

/** نفس الأنواع التي تفتحها اختصارات أيقونة التطبيق: #/add/<kind> */
export const ADD = {
  meal: { label: 'وجبة', icon: 'meal', open: () => habitSheet('habit:nutrition') },
  pages: { label: 'صفحات', icon: 'book', open: () => habitSheet('habit:reading') },
  sleep: { label: 'نوم', icon: 'moon', open: () => sleepSheet() },
  workout: { label: 'تمرين', icon: 'dumbbell', open: () => habitSheet('habit:workout') },
  task: { label: 'مهمة', icon: 'tasks', open: () => taskSheet() },
};

export const addSheet = () => openSheet('إضافة سريعة', ({ close }) => h('div', { class: 'add-grid' },
  Object.values(ADD).map((a) => button([icon(a.icon, 26), h('span', {}, a.label)], () => { close(); a.open(); }))));
