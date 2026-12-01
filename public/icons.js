const paths = {
  pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1116 0z M15 10a3 3 0 11-6 0 3 3 0 016 0',
  plane: 'm2 14 8 1 7 6 2-1-4-7 6-6q2-3 0-4-1-1-3 1l-6 6-8-3-2 1 6 5-4 1z',
  case: 'M5 7h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V9q0-2 2-2z M8 7V4h8v3 M8 9v10m8-10v10',
  wallet: 'M4 6h14v4 M3 8l16-5v3 M4 7h15q2 0 2 2v11H4z M16 12h5v4h-5z',
  route: 'M7 5a2 2 0 110 .01 M17 19a2 2 0 110 .01 M9 5h7a4 4 0 010 8H8a3 3 0 000 6h7',
  card: 'M3 5h18v14H3z M3 10h18 M6 15h4',
  people: 'M9 11a4 4 0 110-8 4 4 0 010 8z M2 21v-2a7 7 0 0114 0v2 M16 4a4 4 0 010 7 M18 14q4 1 4 6',
  check: 'm4 12 5 5L20 6',
  clock: 'M12 22a10 10 0 110-20 10 10 0 010 20z M12 6v6l4 2',
  book: 'M3 3q5-1 9 2 4-3 9-2v15q-5-1-9 2-4-3-9-2z M12 5v15',
  menu: 'M3 6h18M3 12h18M3 18h18',
  plus: 'M12 4v16M4 12h16',
  sun: 'M12 16a4 4 0 110-8 4 4 0 010 8z M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M20 4l-2 2M6 18l-2 2',
  calendar: 'M3 6h18v15H3z M7 3v6m10-6v6 M3 11h18',
  compass: 'M12 22a10 10 0 110-20 10 10 0 010 20z M16 8l-3 6-5 2 3-6z',
  spark: 'm12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3z',
  camera: 'M2 7h5l2-3h6l2 3h5v13H2z M16 13a4 4 0 11-8 0 4 4 0 018 0',
  bell: 'M4 17h16l-2-4V9a6 6 0 00-12 0v4z M10 20q2 3 4 0',
  home: 'm2 11 10-8 10 8 M5 10v11h14V10',
  user: 'M16 7a4 4 0 11-8 0 4 4 0 018 0z M4 21a8 8 0 0116 0',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 018 0v3',
  car: 'm3 13 3-7h12l3 7v6H3z M4 13h16 M6 17h2m8 0h2',
  ticket: 'M2 6h20v4a2 2 0 000 4v4H2v-4a2 2 0 000-4z M15 6v3m0 3v2m0 2v2',
  hotel: 'M2 20V6m0 9h20v5m-17-9h4v4m2-6h9v6',
};
export const icon = (k, n = 22) =>
  '<svg width="' +
  n +
  '" height="' +
  n +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  (paths[k] || paths.compass) +
  '"/></svg>';
