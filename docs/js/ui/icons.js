const NS = 'http://www.w3.org/2000/svg';
const PATHS = {
  today: 'M12 3v2M5.6 5.6 7 7M3 12h2M19 12h2M17 7l1.4-1.4M7 16a5 5 0 0 1 10 0M3 20h18',
  tasks: 'M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M12 6h8M12 12h8M12 18h8',
  log: 'M5 4h11l3 3v13H5zM9 10h6M9 14h6',
  goals: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M9 5l7 7-7 7',
  forward: 'M15 5l-7 7 7 7',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
  meal: 'M7 3v7a2 2 0 0 0 2 2v9M5 3v5M9 3v5M17 3c-2 1-3 4-3 7h3v11',
  dumbbell: 'M7 7v10M4 9.5v5M17 7v10M20 9.5v5M7 12h10',
  book: 'M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14',
  cards: 'M7 8h12v12H7zM5 16H4V4h12v1',
  clipboard: 'M8 5H6v16h12V5h-2M9 3h6v4H9zM9 12h6M9 16h4',
  stethoscope: 'M6 3v5a4 4 0 0 0 8 0V3M10 12v3a5 5 0 0 0 10 0v-2M20 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  rocket: 'M12 15l-3-3c1-5 4-8 10-9-1 6-4 9-9 10M9 12H5l2-4h4M12 15v4l4-2v-4M5 16c-1 1-1 3-1 4 1 0 3 0 4-1',
  heart: 'M12 20S4 15 4 9a4 4 0 0 1 8-1.5A4 4 0 0 1 20 9c0 6-8 11-8 11z',
  video: 'M4 6h11v12H4zM15 10l5-3v10l-5-3z',
  pen: 'M4 20l1-5L16 4l4 4L9 19z',
  briefcase: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  link: 'M10 14L20 4M14 4h6v6M18 14v6H4V6h6',
  share: 'M12 15V4M8 8l4-4 4 4M5 13v7h14v-7',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  sunset: 'M12 9V3M9 6l3 3 3-3M3 20h18M7 16a5 5 0 0 1 10 0M3 16h1M20 16h1',
};

export function icon(name, size = 22) {
  const svg = document.createElementNS(NS, 'svg');
  const attrs = { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' };
  Object.entries(attrs).forEach(([k, v]) => svg.setAttribute(k, v));
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', PATHS[name] ?? PATHS.log);
  svg.append(path);
  return svg;
}
