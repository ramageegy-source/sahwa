// يعمل قبل رسم الصفحة حتى لا تومض بلون خاطئ. LocalStorage للمظهر فقط.
(function () {
  var choice = 'auto';
  try { choice = localStorage.getItem('sahwa-theme') || 'auto'; } catch (e) { /* التخزين مغلق */ }
  var light = choice === 'light' || (choice === 'auto' && matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
})();
