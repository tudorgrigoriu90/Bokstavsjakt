import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROTOCOL_VERSION, protocolJsonSchema } from '../src';

/**
 * NFR-REL-6 / BJ-113 AC4: the contract may only change together with a PROTOCOL_VERSION bump.
 * `schema-snapshot.json` stores the SHA-256 of the contract's JSON Schema for every protocol
 * version. `npm run schema:update -w @bokstavsjakt/protocol` records the hash for the current
 * version and refuses to overwrite the hash of an existing version. Refinements (code-point
 * lengths, room-code alphabet) are not part of JSON Schema; their contract tests cover them.
 */
const SNAPSHOT = join(__dirname, '..', 'schema-snapshot.json');

interface Snapshot {
  protocolVersion: number;
  hashes: Record<string, string>;
}

const schema = protocolJsonSchema();
const hash = createHash('sha256').update(JSON.stringify(schema)).digest('hex');

describe('protocol schema snapshot', () => {
  if (process.env['UPDATE_PROTOCOL_SNAPSHOT'] === '1') {
    it('records the hash of the current version', () => {
      const previous: Snapshot | null = existsSync(SNAPSHOT)
        ? (JSON.parse(readFileSync(SNAPSHOT, 'utf8')) as Snapshot)
        : null;
      const known = previous?.hashes[String(PROTOCOL_VERSION)];
      if (known !== undefined && known !== hash) {
        throw new Error(`PROTOCOL_VERSION ${PROTOCOL_VERSION} is already recorded: bump it first`);
      }
      const next: Snapshot = {
        protocolVersion: PROTOCOL_VERSION,
        hashes: { ...previous?.hashes, [String(PROTOCOL_VERSION)]: hash },
      };
      writeFileSync(SNAPSHOT, `${JSON.stringify(next, null, 2)}\n`);
    });
    return;
  }

  const stored = JSON.parse(readFileSync(SNAPSHOT, 'utf8')) as Snapshot;

  it('matches the recorded hash of PROTOCOL_VERSION (bump the version for any change)', () => {
    expect(stored.protocolVersion).toBe(PROTOCOL_VERSION);
    expect(stored.hashes[String(PROTOCOL_VERSION)]).toBe(hash);
  });
});
