/**
 * Version of the client ↔ server contract (docs/API.md). Bump it for every schema change; the
 * snapshot test (`schema-snapshot.json`) fails until it is bumped and the snapshot regenerated
 * with `npm run schema:update -w @bokstavsjakt/protocol` (NFR-REL-6).
 */
export const PROTOCOL_VERSION = 19;

export {
  AnswerTextSchema,
  AvatarIdSchema,
  CategoryListSchema,
  CategorySchema,
  CategorySetSchema,
  ChatModeSchema,
  DailyResultSchema,
  DateSchema,
  ExtendedStatsSchema,
  IdSchema,
  LangSchema,
  LateJoinScoreSchema,
  LeaderboardRowSchema,
  LetterSchema,
  NicknameSchema,
  PasswordSchema,
  PlayerViewSchema,
  ProfileSchema,
  ProfileSettingsSchema,
  ResultReasonSchema,
  ReviewGroupSchema,
  ReviewTimerSchema,
  RoomCodeSchema,
  ROOM_NICKNAME_MAX,
  RoomNicknameSchema,
  RoomSettingsSchema,
  RoomSnapshotSchema,
  RoomStateSchema,
  RoundResultSchema,
  RoundViewSchema,
  StatsSchema,
  StopRuleSchema,
  TimePresetSchema,
  TimestampSchema,
  UiLanguageSchema,
} from './shared';
export {
  MAX_CHAT_LENGTH,
  MAX_REPORT_SNAPSHOT_LENGTH,
  REPORT_REASONS,
  RPC,
  RPC_NAMES,
  type RpcName,
  type RpcRequest,
  type RpcResponse,
} from './rpc';
export {
  EVENT_PAYLOADS,
  EVENT_TYPES,
  RealtimeEventSchema,
  type EventPayload,
  type EventType,
  type RealtimeEvent,
} from './events';
export {
  ErrorCodeSchema,
  parseRealtimeEvent,
  parseRpcRequest,
  parseRpcResponse,
  safeParseTolerant,
  ProtocolError,
  toErrorCode,
} from './parse';
export { protocolJsonSchema, type ProtocolJsonSchema } from './jsonSchema';
export type * from './types';
