const paths = {
  home: 'M3 10.5 10.6 4a2.2 2.2 0 0 1 2.8 0l7.6 6.5V19q0 2-2 2h-4v-6h-6v6H5q-2 0-2-2Z',
  history: 'M3 5v5h5M3.4 10A9 9 0 1 1 5 18M12 7v5l3 2',
  dictionary: 'M19 3H7a3 3 0 0 0-3 3v12a3 3 0 0 1 3-3h12ZM4 18q0 3 3 3h13m-2-6v6M9 7h5',
  modes: 'm4 17 1 3 3-1L20 7q1-1-1-3t-3-1L4 15ZM14 5l4 4M3 21h9m4 0h5',
  models: 'm12 2 9 5-9 5-9-5Zm-9 10 9 5 9-5M3 17l9 5 9-5',
  settings: 'm10 2-.7 2.3-2 .9-2.2-.9-2 3.6L5 9.6v4.8l-1.9 1.7 2 3.6 2.2-.9 2 .9.7 2.3h4l.7-2.3 2-.9 2.2.9 2-3.6-1.9-1.7V9.6l1.9-1.7-2-3.6-2.2.9-2-.9L14 2Zm5.5 10a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  panel: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm4 0v16',
  system: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18Zm0 0v18',
  light: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  dark: 'M20.8 14A9 9 0 1 1 10 3.2 8.5 8.5 0 0 0 20.8 14Z',
  device: 'M4 5q0-1 1-1h14q1 0 1 1v12H4ZM2 20h20',
  micOff: 'M9 5a3 3 0 0 1 6 0v5M9 9v2a3 3 0 0 0 4.4 2.6M5 10v1a7 7 0 0 0 12 5M19 10v1l-.2 1.5M12 18v4m-4 0h8M2 2l20 20',
  mic: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-4 0h8',
  box: 'm12 2 9 5v10l-9 5-9-5V7Zm0 20V12L3 7m9 5 9-5M7.5 4.5l9 5',
  wave: 'M2 10v4m5-8v12m5-15v18m5-13v8m5-6v4',
  natural: 'M3 21 15 9M6 18C3 7 13 4 21 3c0 10-4 18-15 15Zm5-5h5',
  clean: 'm4 15 11-12q1-1 2 0l4 4q1 1 0 2L10 21H8l-4-4q-1-1 0-2Zm4-4 7 6m-5 4h11',
  professional: 'M5 7h14q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V9q0-2 2-2Zm3 0V5q0-2 2-2h4q2 0 2 2v2M3 12q9 4 18 0m-9 1v3',
  developer: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  back: 'M20 12H4m6-6-6 6 6 6',
  down: 'm6 9 6 6 6-6',
  close: 'M6 6l12 12M6 18 18 6',
  plus: 'M12 4v16M4 12h16',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  check: 'm4 12 5 5L20 6',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  lock: 'M5 10h14v11H5Zm2 0V7a5 5 0 1 1 10 0v3m-5 4v3',
  alert: 'M12 7v6m0 4v.1M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
}

export function Icon({ name, size = 20 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  )
}

export function BrandMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 36 36" width="32" height="32" className="brand-mark">
      <path d="M3 14v7m6-12v16m6-10v15m6-20v15m6-20v15m6-10v4"
        stroke="currentColor" strokeWidth="4.25" strokeLinecap="round" />
    </svg>
  )
}
