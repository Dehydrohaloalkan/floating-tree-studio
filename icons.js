const paths = {
 swap:'<path d="M3 8h17m-4-4 4 4-4 4M21 16H4m4-4-4 4 4 4"/>',
 expand:'<path d="M14 3h7v7m0-7-8 8M10 21H3v-7m0 7 8-8"/>',
 collapse:'<path d="M21 3l-7 7m0-6v6h6M3 21l7-7m-6 0h6v6"/>',
 shuffle:'<path d="M3 6h3c4 0 8 12 12 12h3m-4-4 4 4-4 4M3 18h3c1.6 0 3-1.8 4.5-4M13 9c2-3 3-3 5-3h3m-4-4 4 4-4 4"/>',undo:'<path d="M4 9h10a6 6 0 0 1 0 12M4 9l5-5M4 9l5 5"/>', image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.4"/><path d="m4 17 5-5 4 4 3-3 4 4"/>',
 printer:'<path d="M6 9V3h12v6M6 17H4a1 1 0 0 1-1-1v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-2"/><path d="M7 14h10v7H7zM17 12h1"/>',
 cube:'<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>',
 plan:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 7v3m-1.5-1.5h3M16 13v4m-2-2h4"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="m10 3 4 0 .6 2.2 2 .9 2.1-.9 2 3.5-1.6 1.6.1 2.7 1.5 1.6-2 3.5-2.2-.7-2 .9-.5 2.2h-4l-.6-2.2-2-.9-2.1.8-2-3.5L5 13l-.1-2.5-1.6-1.6 2-3.5 2.2.8 2-.9z"/>',
 sliders:'<path d="M3 6h6m5 0h7M3 12h11m5 0h2M3 18h3m5 0h10"/><circle cx="11.5" cy="6" r="2.5"/><circle cx="16.5" cy="12" r="2.5"/><circle cx="8.5" cy="18" r="2.5"/>',
 view:'<path d="m12 3 8 4v10l-8 4-8-4V7zM4 7l8 5 8-5m-8 5v9"/>',chevron:'<path d="m6 9 6 6 6-6"/>',right:'<path d="m9 5 7 7-7 7"/>',left:'<path d="m15 5-7 7 7 7"/>',plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',fit:'<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
 mouse:'<rect x="6" y="2" width="12" height="20" rx="6"/><path d="M12 6v4"/>',ruler:'<path d="m3 15 12-12 6 6L9 21zM12 6l2 2m-5 1 2 2m-5 1 2 2"/>',filter:'<path d="M3 6h18M6 12h12m-9 6h6"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',check:'<path d="m5 12 4 4L19 6"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>'
};
export function icons(root=document){root.querySelectorAll('i[data-i]').forEach(el=>{el.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+paths[el.dataset.i]+'</svg>';});}
