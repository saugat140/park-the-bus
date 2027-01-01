using Microsoft.Extensions.Options;
using Npgsql;
using ParkTheBus.Api.Play;

namespace ParkTheBus.Api.Rarity;

// Issues #27, #89 and #119. Calls the SQL recompute. The puzzle does not depend on this job.
// A PostgreSQL advisory lock makes several API copies run it once: the copy that gets
// the lock recomputes, the others skip. Advisory locks belong to one connection, so the
// lock and the recompute share a single open connection.
public sealed class RarityRecomputeService(
    NpgsqlDataSource dataSource,
    TimeProvider clock,
    IOptions<GameOptions> options,
    ILogger<RarityRecomputeService> logger)
{
    // Arbitrary constant shared by every API copy. Spells "ptbrar" in ASCII.
    public const long AdvisoryLockKey = 0x707462726172;

    // Returns the number of updated prompt answers, or null when another copy holds the lock.
    public async Task<int?> RecomputeAsync(CancellationToken cancellationToken)
    {
        var strength = Math.Max(1, options.Value.RarityPriorStrength);
        var useObserved = options.Value.UseObservedRarity;
        // The puzzle for this UTC date is live while the job runs: its tiers are frozen.
        var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);

        await using (var tryLock = new NpgsqlCommand("SELECT pg_try_advisory_lock(@key)", connection))
        {
            tryLock.Parameters.AddWithValue("key", AdvisoryLockKey);
            if (!(bool)(await tryLock.ExecuteScalarAsync(cancellationToken))!)
            {
                logger.LogInformation("Rarity recompute skipped: another instance is running it");
                return null;
            }
        }

        try
        {
            await using var command = new NpgsqlCommand(
                "SELECT recompute_prompt_answer_rarity(@strength, @use_observed, @today)", connection);
            command.Parameters.AddWithValue("strength", strength);
            command.Parameters.AddWithValue("use_observed", useObserved);
            command.Parameters.AddWithValue("today", today);
            var updated = Convert.ToInt32(await command.ExecuteScalarAsync(cancellationToken));
            logger.LogInformation(
                "Rarity recompute updated {Count} prompt answers with prior strength {Strength}, observed rarity {Mode}, tiers frozen for {Today}",
                updated,
                strength,
                useObserved ? "on" : "off",
                today);
            return updated;
        }
        finally
        {
            // Not cancellable on purpose: the lock must be released even when stopping.
            await using var unlock = new NpgsqlCommand("SELECT pg_advisory_unlock(@key)", connection);
            unlock.Parameters.AddWithValue("key", AdvisoryLockKey);
            await unlock.ExecuteScalarAsync(CancellationToken.None);
        }
    }
}
