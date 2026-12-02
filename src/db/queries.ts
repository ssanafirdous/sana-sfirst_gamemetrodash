import { desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  characterInventory,
  gameSessions,
  playerAchievements,
  players,
  playerStats,
  purchaseRecords,
} from './schema.ts';

export interface AchievementInput {
  code: string;
  title: string;
}

export async function getOrCreatePlayer(
  uid: string,
  email: string,
  displayName: string,
  avatarUrl?: string | null
) {
  try {
    const cleanName = displayName.trim().slice(0, 64) || 'Metro Runner';
    const cleanEmail = email.trim().slice(0, 254) || 'runner@metrodash.app';

    const inserted = await db
      .insert(players)
      .values({
        uid,
        email: cleanEmail,
        displayName: cleanName,
        avatarUrl: avatarUrl || null,
      })
      .onConflictDoUpdate({
        target: players.uid,
        set: {
          email: cleanEmail,
          displayName: cleanName,
          ...(avatarUrl !== undefined ? { avatarUrl: avatarUrl || null } : {}),
          updatedAt: new Date(),
        },
      })
      .returning();

    await db
      .insert(playerStats)
      .values({
        playerUid: uid,
        bestScore: 0,
        totalDistance: 0,
        totalCoinsCollected: 0,
        totalRuns: 0,
      })
      .onConflictDoNothing({ target: playerStats.playerUid });

    await db
      .insert(characterInventory)
      .values({
        playerUid: uid,
        characterId: 'dash',
        runsCount: 0,
      })
      .onConflictDoNothing({
        target: [characterInventory.playerUid, characterInventory.characterId],
      });

    return inserted[0];
  } catch (error) {
    console.error('getOrCreatePlayer failed:', error);
    throw new Error('Failed to sync player record.', { cause: error });
  }
}

export async function recordGameSession(params: {
  uid: string;
  email: string;
  displayName: string;
  characterId: string;
  score: number;
  coinsCollected: number;
  distanceMeters: number;
  durationSeconds: number;
  achievements?: AchievementInput[];
}) {
  try {
    await getOrCreatePlayer(params.uid, params.email, params.displayName);

    const [session] = await db
      .insert(gameSessions)
      .values({
        playerUid: params.uid,
        characterId: params.characterId,
        score: params.score,
        coinsCollected: params.coinsCollected,
        distanceMeters: params.distanceMeters,
        durationSeconds: params.durationSeconds,
      })
      .returning();

    await db
      .insert(playerStats)
      .values({
        playerUid: params.uid,
        bestScore: params.score,
        totalDistance: params.distanceMeters,
        totalCoinsCollected: params.coinsCollected,
        totalRuns: 1,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: playerStats.playerUid,
        set: {
          bestScore: sql`GREATEST(${playerStats.bestScore}, ${params.score})`,
          totalDistance: sql`${playerStats.totalDistance} + ${params.distanceMeters}`,
          totalCoinsCollected: sql`${playerStats.totalCoinsCollected} + ${params.coinsCollected}`,
          totalRuns: sql`${playerStats.totalRuns} + 1`,
          updatedAt: new Date(),
        },
      });

    await db
      .insert(characterInventory)
      .values({
        playerUid: params.uid,
        characterId: params.characterId,
        runsCount: 1,
      })
      .onConflictDoUpdate({
        target: [characterInventory.playerUid, characterInventory.characterId],
        set: {
          runsCount: sql`${characterInventory.runsCount} + 1`,
        },
      });

    if (params.achievements && params.achievements.length > 0) {
      for (const ach of params.achievements) {
        await db
          .insert(playerAchievements)
          .values({
            playerUid: params.uid,
            achievementCode: ach.code,
            title: ach.title,
          })
          .onConflictDoNothing({
            target: [playerAchievements.playerUid, playerAchievements.achievementCode],
          });
      }
    }

    return session;
  } catch (error) {
    console.error('recordGameSession failed:', error);
    throw new Error('Failed to record game session.', { cause: error });
  }
}

export async function recordPurchase(params: {
  uid: string;
  email: string;
  displayName: string;
  itemType: 'character' | 'upgrade' | 'bundle' | 'bonus';
  itemId: string;
  coinCost: number;
  unlockedCharacterId?: string;
}) {
  try {
    await getOrCreatePlayer(params.uid, params.email, params.displayName);

    const [purchase] = await db
      .insert(purchaseRecords)
      .values({
        playerUid: params.uid,
        itemType: params.itemType,
        itemId: params.itemId,
        coinCost: params.coinCost,
      })
      .returning();

    if (params.unlockedCharacterId) {
      await db
        .insert(characterInventory)
        .values({
          playerUid: params.uid,
          characterId: params.unlockedCharacterId,
          runsCount: 0,
        })
        .onConflictDoNothing({
          target: [characterInventory.playerUid, characterInventory.characterId],
        });
    }

    return purchase;
  } catch (error) {
    console.error('recordPurchase failed:', error);
    throw new Error('Failed to record purchase.', { cause: error });
  }
}

export async function getLeaderboard(limitCount = 20) {
  try {
    const safeLimit = Math.min(Math.max(1, limitCount), 50);
    const rows = await db
      .select({
        uid: players.uid,
        displayName: players.displayName,
        avatarUrl: players.avatarUrl,
        bestScore: playerStats.bestScore,
        totalDistance: playerStats.totalDistance,
        totalCoinsCollected: playerStats.totalCoinsCollected,
        totalRuns: playerStats.totalRuns,
      })
      .from(playerStats)
      .innerJoin(players, eq(playerStats.playerUid, players.uid))
      .orderBy(desc(playerStats.bestScore), desc(playerStats.totalDistance))
      .limit(safeLimit);

    return rows;
  } catch (error) {
    console.error('getLeaderboard failed:', error);
    throw new Error('Failed to load leaderboard.', { cause: error });
  }
}

export async function getPlayerAnalytics(uid: string) {
  try {
    const [stats] = await db
      .select()
      .from(playerStats)
      .where(eq(playerStats.playerUid, uid));

    const recentSessions = await db
      .select()
      .from(gameSessions)
      .where(eq(gameSessions.playerUid, uid))
      .orderBy(desc(gameSessions.createdAt))
      .limit(12);

    const purchases = await db
      .select()
      .from(purchaseRecords)
      .where(eq(purchaseRecords.playerUid, uid))
      .orderBy(desc(purchaseRecords.createdAt))
      .limit(15);

    const characters = await db
      .select()
      .from(characterInventory)
      .where(eq(characterInventory.playerUid, uid));

    const achievements = await db
      .select()
      .from(playerAchievements)
      .where(eq(playerAchievements.playerUid, uid))
      .orderBy(desc(playerAchievements.unlockedAt));

    return {
      stats: stats || {
        playerUid: uid,
        bestScore: 0,
        totalDistance: 0,
        totalCoinsCollected: 0,
        totalRuns: 0,
      },
      recentSessions,
      purchases,
      characters,
      achievements,
    };
  } catch (error) {
    console.error('getPlayerAnalytics failed:', error);
    throw new Error('Failed to load player analytics.', { cause: error });
  }
}
