// تصدير ملف البيانات ومشاركته. .json ليس من أنواع Web Share المسموحة، فالمشاركة بامتداد .txt بنفس المحتوى.
import { calendarKey } from '../core/daykey.js';

const fileName = (ext) => `sahwa-backup-${calendarKey(new Date())}.${ext}`;

export function download(repo) {
  const blob = new Blob([JSON.stringify(repo.dump())], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: fileName('json') });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return repo.setMeta('lastExportAt', Date.now());
}

export const shareFile = (repo) => new File([JSON.stringify(repo.dump())], fileName('txt'), { type: 'text/plain' });
export const canShare = () => {
  const probe = new File(['{}'], 'sahwa.txt', { type: 'text/plain' });
  return Boolean(navigator.canShare?.({ files: [probe] }));
};

/** يرجع false لو أغلق المستخدم لوحة المشاركة */
export async function share(repo) {
  try {
    await navigator.share({ files: [shareFile(repo)], title: 'بيانات صَحْوَة' });
  } catch (error) {
    if (error.name === 'AbortError') return false;
    throw error;
  }
  await repo.setMeta('lastExportAt', Date.now());
  return true;
}
