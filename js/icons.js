// 線條圖示：工具列和按鈕共用。
export const svg = (d, w = 2.2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const I = {
  on: svg('<path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11"/>'), off: svg('<path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/>'), full: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'), exit: svg('<path d="M10 4H5v16h5M14 8l5 4-5 4M19 12H9"/>'),
  dex: svg('<path d="M12 6c-2-2-5-2-8-2v14c3 0 6 0 8 2 2-2 5-2 8-2V4c-3 0-6 0-8 2zM12 6v14"/>'),
  water: svg('<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>'), foam: svg('<circle cx="9" cy="14" r="5"/><circle cx="17" cy="9" r="3.4"/><circle cx="17.5" cy="17.5" r="2"/><circle cx="9" cy="5" r="1.6"/>'), dryer: svg('<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a2.6 2.6 0 1 1-2.6 3M3 16h8a2.4 2.4 0 1 1-2.4 2.6"/>'),
  sheep: svg('<path d="M6.500 15a3.500 3.500 0 0 1-1.500-6 3.500 3.500 0 0 1 4.500-3.500 3.600 3.600 0 0 1 6 0A3.200 3.200 0 0 1 18.500 9M6.500 15h8.500M8 15v4M13.500 15v4M15 9.500c3-1.500 6 0 6 2s-2 3.500-4 3.500-3-2-2-5.500zM18.500 11.500h.01"/>'),
  // 洗羊台控制台：從上往下看的轉動方向
  cw: svg('<path d="M20.200 4.300v5.700h-5.700M19.600 14.500A8 8 0 1 1 17.800 6.700L20 9.800"/>'), ccw: svg('<g transform="matrix(-1 0 0 1 24 0)"><path d="M20.200 4.300v5.700h-5.700M19.600 14.500A8 8 0 1 1 17.800 6.700L20 9.800"/></g>'), stop: svg('<rect x="6" y="6" width="12" height="12" rx="1.500"/>'), up: svg('<path d="M12 20V5M5.500 11 12 4.500 18.500 11"/>'), down: svg('<path d="M12 4v15M5.500 13 12 19.500 18.500 13"/>'),
  mud: svg('<path d="M12 4c5 0 8 4 7 9s-4 7-8 7-7-4-7-8 3-8 8-8zM9 10h.01M14 9h.01M13 15h.01"/>'), hand: svg('<path d="M7 12V6.5a1.5 1.5 0 0 1 3 0V11V4.5a1.5 1.5 0 0 1 3 0V11V6a1.5 1.5 0 0 1 3 0v6V9a1.5 1.5 0 0 1 3 0v5c0 4-2.500 7-6.500 7S8 19 6 15l-1.800-3c-.8-1.500 1.300-2.700 2.300-1.300z"/>'), toss: svg('<path d="M4 19C6 10 12 7 19 9M14 4l5 5-5 4"/>'), steal: svg('<path d="M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4"/>'),
};
