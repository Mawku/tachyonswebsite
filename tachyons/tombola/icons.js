const paths = {
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h1"/>',
  addUser: '<circle cx="9" cy="7" r="4"/><path d="M2 21v-2q0-5 7-5t7 5v2M19 8v6m-3-3h6"/>',
  user: '<circle cx="12" cy="7" r="4"/><path d="M4 21q0-7 8-7t8 7"/>',
  users: '<circle cx="9" cy="7" r="4"/><path d="M2 21v-2q0-5 7-5t7 5v2M16 3a4 4 0 0 1 0 8m2 4q4 1 4 6"/>',
  sound: '<path d="M11 4 5 9H2v6h3l6 5zM15 8q4 4 0 8m3-11q7 7 0 14"/>',
  mute: '<path d="M11 4 5 9H2v6h3l6 5zM16 9l6 6m0-6-6 6"/>',
  settings: '<path d="m9 4 1-2h4l1 2 2 1 2.5-.2 2 3.5L20 11v2l1.5 2.7-2 3.5L17 19l-2 1-1 2h-4l-1-2-2-1-2.5.2-2-3.5L4 13v-2L2.5 8.3l2-3.5L7 5Z"/><circle cx="12" cy="12" r="3.5"/>',
  grid: [3,14].flatMap(x=>[3,14].map(y=>'<rect x="'+x+'" y="'+y+'" width="7" height="7" rx="1.3"/>')).join(''),
  cards:'<rect x="6" y="7" width="16" height="13" rx="2"/><path d="M18 4H4a2 2 0 0 0-2 2v10m4-4h16m-11 0v8m6-8v8"/>',
  expand:'<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  history:'<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2"/>',
  reset:'<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',
  help:'<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3m0 3h.01"/>',
  shuffle:'<path d="M2 6h2c7 0 8 12 14 12h4m-3-3 3 3-3 3M2 18h2q3 0 5-3m5-6q2-3 4-3h4m-3-3 3 3-3 3"/>',
  right:'<path d="m9 6 6 6-6 6"/>', down:'<path d="m6 9 6 6 6-6"/>',
  x:'<path d="m6 6 12 12M6 18 18 6"/>', pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  plus:'<path d="M5 12h14M12 5v14"/>', minus:'<path d="M5 12h14"/>'
};
export const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${paths[key]}</svg>`;
document.querySelectorAll('[data-i]').forEach(i => i.outerHTML = icon(i.dataset.i));
