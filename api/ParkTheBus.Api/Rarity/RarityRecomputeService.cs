using Microsoft.Extensions.Options;
using Npgsql;
using ParkTheBus.Api.Play;

namespace ParkTheBus.Api.Rarity;

// Issue #27. Calls the SQL recompute. The puzzle does not depend on this job.
public sealed class RarityRecomputeService(
    NpgsqlDataSource dataSource,
    IOptions<GameOptions> options,
    ILogger<RarityRecomputeService> logger)
{
    public async Task<int> RecomputeAsync(CancellationToken cancellationToken)
    {
        var strength = Math.Max(1, options.Value.RarityPriorStrength);
        await using var command = dataSource.CreateCommand(
            "SELECT recompute_prompt_answer_rarity(@strength)");
        command.Parameters.AddWithValue("strength", strength);
        var updated = Convert.ToInt32(await command.ExecuteScalarAsync(cancellationToken));
        logger.LogInformation(
            "Rarity recompute updated {Count} prompt answers with prior strength {Strength}",
            updated,
            strength);
        return updated;
    }
}
