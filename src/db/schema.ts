import { relations } from 'drizzle-orm';
import {
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const players = pgTable('players', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull(),
  avatarUrl: text('avatar_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const playerStats = pgTable('player_stats', {
  playerUid: text('player_uid')
    .primaryKey()
    .references(() => players.uid, { onDelete: 'cascade' }),
  bestScore: integer('best_score').default(0).notNull(),
  totalDistance: integer('total_distance').default(0).notNull(),
  totalCoinsCollected: integer('total_coins_collected').default(0).notNull(),
  totalRuns: integer('total_runs').default(0).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const gameSessions = pgTable('game_sessions', {
  id: serial('id').primaryKey(),
  playerUid: text('player_uid')
    .references(() => players.uid, { onDelete: 'cascade' })
    .notNull(),
  characterId: text('character_id').notNull(),
  score: integer('score').notNull(),
  coinsCollected: integer('coins_collected').notNull(),
  distanceMeters: integer('distance_meters').notNull(),
  durationSeconds: integer('duration_seconds').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const purchaseRecords = pgTable('purchase_records', {
  id: serial('id').primaryKey(),
  playerUid: text('player_uid')
    .references(() => players.uid, { onDelete: 'cascade' })
    .notNull(),
  itemType: text('item_type').notNull(),
  itemId: text('item_id').notNull(),
  coinCost: integer('coin_cost').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const characterInventory = pgTable(
  'character_inventory',
  {
    id: serial('id').primaryKey(),
    playerUid: text('player_uid')
      .references(() => players.uid, { onDelete: 'cascade' })
      .notNull(),
    characterId: text('character_id').notNull(),
    runsCount: integer('runs_count').default(0).notNull(),
    unlockedAt: timestamp('unlocked_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('char_inv_player_char_idx').on(table.playerUid, table.characterId),
  ]
);

export const playerAchievements = pgTable(
  'player_achievements',
  {
    id: serial('id').primaryKey(),
    playerUid: text('player_uid')
      .references(() => players.uid, { onDelete: 'cascade' })
      .notNull(),
    achievementCode: text('achievement_code').notNull(),
    title: text('title').notNull(),
    unlockedAt: timestamp('unlocked_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('player_ach_uid_code_idx').on(table.playerUid, table.achievementCode),
  ]
);

export const playersRelations = relations(players, ({ one, many }) => ({
  stats: one(playerStats, {
    fields: [players.uid],
    references: [playerStats.playerUid],
  }),
  sessions: many(gameSessions),
  purchases: many(purchaseRecords),
  characters: many(characterInventory),
  achievements: many(playerAchievements),
}));

export const playerStatsRelations = relations(playerStats, ({ one }) => ({
  player: one(players, {
    fields: [playerStats.playerUid],
    references: [players.uid],
  }),
}));

export const gameSessionsRelations = relations(gameSessions, ({ one }) => ({
  player: one(players, {
    fields: [gameSessions.playerUid],
    references: [players.uid],
  }),
}));

export const purchaseRecordsRelations = relations(purchaseRecords, ({ one }) => ({
  player: one(players, {
    fields: [purchaseRecords.playerUid],
    references: [players.uid],
  }),
}));

export const characterInventoryRelations = relations(characterInventory, ({ one }) => ({
  player: one(players, {
    fields: [characterInventory.playerUid],
    references: [players.uid],
  }),
}));

export const playerAchievementsRelations = relations(playerAchievements, ({ one }) => ({
  player: one(players, {
    fields: [playerAchievements.playerUid],
    references: [players.uid],
  }),
}));
