import * as path from 'path';

export function generateFileName(index: number, originalName: string): string {
  const extension = path.extname(originalName).toLowerCase();

  return `${index.toString().padStart(2, '0')}${extension}`;
}
