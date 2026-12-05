import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { ApiError } from '../api/errors';
import { exportMyData } from '../api/privacy';
import { stockholmDate } from '../lib/time';

/** `bokstavsjakt-data-YYYY-MM-DD.json`, dated in Europe/Stockholm like the rest of the game. */
export function exportFileName(now: Date): string {
  return `bokstavsjakt-data-${stockholmDate(now)}.json`;
}

/**
 * "Exportera mina data" (FR-112): everything the server stores about me, written as a `.json`
 * file in the app cache and handed to the share sheet. The file lives in the cache directory, so
 * the system may remove it; nothing is kept elsewhere on the phone.
 */
export async function exportMyDataAsFile({
  now,
  dialogTitle,
}: {
  now: Date;
  dialogTitle: string;
}): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new ApiError('unknown');
  const data = await exportMyData();
  const file = new File(Paths.cache, exportFileName(now));
  file.create({ overwrite: true });
  await file.write(JSON.stringify(data, null, 2));
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle,
  });
}
