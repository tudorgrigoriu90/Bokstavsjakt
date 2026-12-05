import { ApiError } from '@/api/errors';

import { fakeSupabase, rpcFailure } from '../../test/utils';
import { exportFileName, exportMyDataAsFile } from './exportMyData';

const written: { uri: string; text: string }[] = [];
const mockShare = jest.fn(async (_uri: string, _opts: unknown) => undefined);
const mockAvailable = jest.fn(async () => true);

jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(dir: { uri: string }, name: string) {
      this.uri = `${dir.uri}/${name}`;
    }
    create(): void {
      // in memory: nothing to create
    }
    write(text: string) {
      written.push({ uri: this.uri, text });
      return Promise.resolve();
    }
  }
  return { File, Paths: { cache: { uri: 'file:///cache' } } };
});
jest.mock('expo-sharing', () => ({
  shareAsync: (uri: string, opts: unknown) => mockShare(uri, opts),
  isAvailableAsync: () => mockAvailable(),
}));

const DATA = { profile: { nickname: 'Kim' }, stats: { gamesPlayed: 3 } };
const NOW = new Date('2026-12-01T23:30:00Z'); // already 2 Dec in Stockholm

beforeEach(() => {
  written.length = 0;
  mockShare.mockClear();
  mockAvailable.mockResolvedValue(true);
});

describe('exportMyDataAsFile (BJ-252)', () => {
  it('names the file by the Stockholm date', () => {
    expect(exportFileName(NOW)).toBe('bokstavsjakt-data-2026-12-02.json');
  });

  it('writes the server export as pretty JSON and opens the share sheet', async () => {
    fakeSupabase({ export_my_data: () => DATA });
    await exportMyDataAsFile({ now: NOW, dialogTitle: 'Din data' });
    expect(written).toEqual([
      {
        uri: 'file:///cache/bokstavsjakt-data-2026-12-02.json',
        text: JSON.stringify(DATA, null, 2),
      },
    ]);
    expect(mockShare).toHaveBeenCalledWith('file:///cache/bokstavsjakt-data-2026-12-02.json', {
      mimeType: 'application/json',
      UTI: 'public.json',
      dialogTitle: 'Din data',
    });
  });

  it('fails without a share sheet, before asking the server', async () => {
    const { rpc } = fakeSupabase({ export_my_data: () => DATA });
    mockAvailable.mockResolvedValue(false);
    await expect(exportMyDataAsFile({ now: NOW, dialogTitle: 'x' })).rejects.toMatchObject({
      code: 'unknown',
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('passes server errors on and shares nothing', async () => {
    fakeSupabase({
      export_my_data: () => {
        throw rpcFailure('rate_limited');
      },
    });
    const err = await exportMyDataAsFile({ now: NOW, dialogTitle: 'x' }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(mockShare).not.toHaveBeenCalled();
  });
});
