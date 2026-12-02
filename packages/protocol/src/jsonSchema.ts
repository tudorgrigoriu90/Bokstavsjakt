import { z } from 'zod';
import { EVENT_TYPES, RealtimeEventSchema } from './events';
import { RPC, RPC_NAMES } from './rpc';

type JsonSchema = z.core.JSONSchema.BaseSchema;

export interface ProtocolJsonSchema {
  rpc: Record<string, { request: JsonSchema; response: JsonSchema }>;
  events: JsonSchema;
  eventTypes: string[];
}

/**
 * JSON Schema of the whole contract (refinements such as code-point lengths are not expressible
 * and are left out). Used for the version snapshot and by non-TypeScript consumers.
 */
export function protocolJsonSchema(): ProtocolJsonSchema {
  const rpc: ProtocolJsonSchema['rpc'] = {};
  for (const name of RPC_NAMES) {
    rpc[name] = {
      request: z.toJSONSchema(RPC[name].request, { unrepresentable: 'any' }),
      response: z.toJSONSchema(RPC[name].response, { unrepresentable: 'any' }),
    };
  }
  return {
    rpc,
    events: z.toJSONSchema(RealtimeEventSchema, { unrepresentable: 'any' }),
    eventTypes: [...EVENT_TYPES],
  };
}
