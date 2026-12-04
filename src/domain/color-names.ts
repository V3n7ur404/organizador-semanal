export const COLOR_NAMES: Record<string, string> = {
  rosa: 'Rosa',
  pessego: 'Pêssego',
  mel: 'Mel',
  salvia: 'Sálvia',
  agua: 'Água',
  ceu: 'Céu',
  lavanda: 'Lavanda',
  malva: 'Malva',
}

export function colorName(color: string): string {
  return COLOR_NAMES[color] ?? color
}
