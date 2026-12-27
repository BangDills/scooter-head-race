export const SCOOTER_PALETTES = [
  { id: 'coral', name: 'Sunset Coral', body: '#ff5a36', shade: '#cc3a1d', accent: '#fff4e6', helmet: '#fff7ee', jacket: '#d93e28' },
  { id: 'mint', name: 'Mint Vespa', body: '#2ec4b6', shade: '#198f84', accent: '#f4fffd', helmet: '#ffd166', jacket: '#1f7a73' },
  { id: 'mustard', name: 'Mustard Gold', body: '#f4b942', shade: '#c48a1e', accent: '#23201c', helmet: '#ff5a36', jacket: '#d48224' },
  { id: 'cobalt', name: 'Cobalt Ocean', body: '#3182ce', shade: '#1e5791', accent: '#eef7ff', helmet: '#f6ad55', jacket: '#234e78' },
  { id: 'cream', name: 'Pearl Cream', body: '#f5efe6', shade: '#c9bfb0', accent: '#d95d39', helmet: '#2a9d8f', jacket: '#3d5a80' },
  { id: 'berry', name: 'Crimson Berry', body: '#d6336c', shade: '#9e1c4a', accent: '#fff0f6', helmet: '#ffd166', jacket: '#8f1d44' }
];

export function getPaletteById(id) {
  return SCOOTER_PALETTES.find((p) => p.id === id) || SCOOTER_PALETTES[0];
}
