import * as protocol from '../src';

describe('@bokstavsjakt/protocol', () => {
  it('exports the protocol version', () => {
    expect(protocol.PROTOCOL_VERSION).toBe(19);
  });

  it('defines every export', () => {
    for (const [name, value] of Object.entries(protocol)) {
      expect([name, value]).not.toEqual([name, undefined]);
    }
  });

  it('exposes the contract limits', () => {
    expect(protocol.MAX_CHAT_LENGTH).toBe(120);
    expect(protocol.MAX_REPORT_SNAPSHOT_LENGTH).toBe(2000);
    expect(protocol.REPORT_REASONS).toEqual(['nickname', 'chat', 'answers', 'behaviour', 'other']);
  });
});
