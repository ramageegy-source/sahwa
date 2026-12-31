// حالة الواجهة المشتركة: المستودع واليوم الحالي.
import { contextOf, todayKey } from '../data/actions.js';

export const app = {
  repo: null,
  get now() { return new Date(); },
  get ctx() { return contextOf(this.repo); },
  get today() { return todayKey(this.repo, this.now); },
  tracks() { return this.repo.list('tracks').filter((t) => t.enabled).sort((a, b) => a.order - b.order); },
  track(id) { return this.repo.get('tracks', id); },
};
export const trackVar = (track) => (track ? { '--track': `var(--c-${track.color})` } : {});
