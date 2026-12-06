import type { z } from 'zod';
import type {
  CategorySchema,
  CategorySetSchema,
  DailyResultSchema,
  ExtendedStatsSchema,
  LeaderboardRowSchema,
  PlayerViewSchema,
  ProfileSchema,
  ProfileSettingsSchema,
  ReviewGroupSchema,
  RoomSettingsSchema,
  RoomSnapshotSchema,
  RoundResultSchema,
  RoundViewSchema,
  StatsSchema,
} from './shared';

/** Inferred wire types (docs/API.md §2). */
export type CategoryWire = z.infer<typeof CategorySchema>;
export type RoomSettingsWire = z.infer<typeof RoomSettingsSchema>;
export type PlayerView = z.infer<typeof PlayerViewSchema>;
export type RoundView = z.infer<typeof RoundViewSchema>;
export type RoundResult = z.infer<typeof RoundResultSchema>;
export type RoomSnapshot = z.infer<typeof RoomSnapshotSchema>;
export type ReviewGroup = z.infer<typeof ReviewGroupSchema>;
export type Profile = z.infer<typeof ProfileSchema>;
export type ProfileSettings = z.infer<typeof ProfileSettingsSchema>;
export type CategorySet = z.infer<typeof CategorySetSchema>;
export type DailyResult = z.infer<typeof DailyResultSchema>;
export type LeaderboardRow = z.infer<typeof LeaderboardRowSchema>;
export type Stats = z.infer<typeof StatsSchema>;
export type ExtendedStats = z.infer<typeof ExtendedStatsSchema>;
