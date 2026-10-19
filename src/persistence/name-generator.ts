const NAMES = [
  'Alaric',
  'Ashara',
  'Brynn',
  'Caelum',
  'Cedric',
  'Cira',
  'Dagna',
  'Dorin',
  'Eira',
  'Elara',
  'Fenn',
  'Freya',
  'Galen',
  'Grimm',
  'Hilda',
  'Helka',
  'Ivar',
  'Isolde',
  'Jora',
  'Jareth',
  'Kael',
  'Kyra',
  'Liora',
  'Leoric',
  'Maren',
  'Magnus',
  'Nyx',
  'Nerys',
  'Orin',
  'Ondra',
  'Petra',
  'Pyrus',
  'Quinn',
  'Quelara',
  'Rook',
  'Rhea',
  'Sable',
  'Sigrid',
  'Thane',
  'Talia',
  'Ula',
  'Ulric',
  'Vesper',
  'Vash',
  'Wren',
  'Wynne',
  'Xara',
  'Xander',
  'Yara',
  'Yorick',
  'Zephyr',
  'Zara',
];

export function generateName(usedNames: ReadonlySet<string>): string {
  const available = NAMES.filter(n => !usedNames.has(n));
  if (available.length > 0) {
    // eslint-disable-next-line no-restricted-properties -- a name is picked before the run exists, so there is no seed yet and nothing to replay
    return available[Math.floor(Math.random() * available.length)];
  }

  // eslint-disable-next-line no-restricted-properties -- a name is picked before the run exists, so there is no seed yet and nothing to replay
  const base = NAMES[Math.floor(Math.random() * NAMES.length)];
  let suffix = 2;
  while (usedNames.has(`${base} ${toRoman(suffix)}`)) {
    suffix++;
  }
  return `${base} ${toRoman(suffix)}`;
}

function toRoman(n: number): string {
  const numerals: [number, string][] = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let result = '';
  let remaining = n;
  for (const [value, symbol] of numerals) {
    while (remaining >= value) {
      result += symbol;
      remaining -= value;
    }
  }
  return result;
}
