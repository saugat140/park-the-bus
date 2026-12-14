using Microsoft.Extensions.Options;
using Npgsql;
using ParkTheBus.Api.Play;

namespace ParkTheBus.Api.Rarity;

// Issues #27 and #89. Calls the SQL recompute. The puzzle does not depend on this job.
// A PostgreSQL advisory lock makes several API copies run it once: the copy that gets
// the lock recomputes, the others skip. Advisory locks belong to one connection, so the
// lock and the recompute share a single open connection.
public sealed class RarityRecomputeService(
    NpgsqlDataSource dataSource,
    IOptions<GameOptions> options,
    ILogger<RarityRecomputeService> logger)
{
    // Arbitrary constant shared by every API copy. Spells "ptbrar" in ASCII.
    public const long AdvisoryLockKey = 0x707462726172;

    // Returns the number of updated prompt answers, or null when another copy holds the lock.
    public async Task<int?> RecomputeAsync(CancellationToken cancellationToken)
    {
        var strength = Math.Max(1, options.Value.RarityPriorStrength);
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
                "SELECT recompute_prompt_answer_rarity(@strength)", connection);
            command.Parameters.AddWithValue("strength", strength);
            var updated = Convert.ToInt32(await command.ExecuteScalarAsync(cancellationToken));
            logger.LogInformation(
                "Rarity recompute updated {Count} prompt answers with prior strength {Strength}",
                updated,
                strength);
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
