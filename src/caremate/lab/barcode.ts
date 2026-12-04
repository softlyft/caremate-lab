const CODE39: Record<string, string> = {
  '0': 'nnnwwnwnn',
  '1': 'wnnwnnnnw',
  '2': 'nnwwnnnnw',
  '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn',
  '6': 'nnwwwnnnn',
  '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn',
  '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw',
  B: 'nnwnnwnnw',
  C: 'wnwnnwnnn',
  D: 'nnnnwwnnw',
  E: 'wnnnwwnnn',
  F: 'nnwnwwnnn',
  G: 'nnnnnwwnw',
  H: 'wnnnnwwnn',
  I: 'nnwnnwwnn',
  J: 'nnnnwwwnn',
  K: 'wnnnnnnww',
  L: 'nnwnnnnww',
  M: 'wnwnnnnwn',
  N: 'nnnnwnnww',
  O: 'wnnnwnnwn',
  P: 'nnwnwnnwn',
  Q: 'nnnnnnwww',
  R: 'wnnnnnwwn',
  S: 'nnwnnnwwn',
  T: 'nnnnwnwwn',
  U: 'wwnnnnnnw',
  V: 'nwwnnnnnw',
  W: 'wwwnnnnnn',
  X: 'nwnnwnnnw',
  Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn',
  '-': 'nwnnnnwnw',
  '.': 'wwnnnnwnn',
  ' ': 'nwwnnnwnn',
  '*': 'nwnnwnwnn',
  $: 'nwnwnwnnn',
  '/': 'nwnwnnnwn',
  '+': 'nwnnnwnwn',
  '%': 'nnnwnwnwn',
};

export interface BarcodeBar {
  x: number;
  width: number;
}

export function code39Bars(value: string): { bars: BarcodeBar[]; width: number } {
  const text = `*${value.trim().toUpperCase()}*`;
  const narrow = 1;
  const wide = 3;
  const bars: BarcodeBar[] = [];
  let x = 10;
  for (const [index, character] of [...text].entries()) {
    const pattern = CODE39[character];
    if (!pattern) {
      throw new Error(`Cannot print a label for ${character}.`);
    }
    for (const [element, size] of [...pattern].entries()) {
      const width = size === 'w' ? wide : narrow;
      if (element % 2 === 0) {
        bars.push({ x, width });
      }
      x += width;
    }
    if (index < text.length - 1) {
      x += narrow;
    }
  }
  return { bars, width: x + 10 };
}
