using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Npgsql;
using ParkTheBus.Api.Play;
using ParkTheBus.Api.Rarity;

namespace ParkTheBus.Api.Tests;

[Collection(PostgresCollection.Name)]
public sealed class RarityRecomputeTests(PostgresFixture postgres)
{
    [Fact]
    public async Task Recompute_blends_observed_shares_with_the_fame_prior_and_sets_tiers()
    {
        await postgres.ResetDynamicDataAsync();
        try
        {
            var promptId = await PromptId("Name a Ronaldo");
            var cristianoId = await EntityId("Cristiano Ronaldo");
            var brazilId = await EntityId("Ronaldo");

            // Nine common, one rare. Strength 20 → weight 10/30.
            await InsertCorrect(promptId, cristianoId, 9);
            await InsertCorrect(promptId, brazilId, 1);

            await using var dataSource = NpgsqlDataSource.Create(postgres.ConnectionString);
            var service = new RarityRecomputeService(
                dataSource,
                Options.Create(new GameOptions { RarityPriorStrength = 20 }),
                NullLogger<RarityRecomputeService>.Instance);

            var updated = await service.RecomputeAsync(CancellationToken.None);
            Assert.True(updated >= 2);

            var cristiano = await ReadAnswer(promptId, cristianoId);
            var brazil = await ReadAnswer(promptId, brazilId);

            Assert.Equal(9, cristiano.ObservedCount);
            Assert.Equal(1, brazil.ObservedCount);
            Assert.Equal(0m, cristiano.PriorRarity);
            Assert.Equal(75m, brazil.PriorRarity);
            AssertRounded(10m / 3m, cristiano.BlendedRarity);
            // Brazil prior 75: (2/3)*75 + (1/3)*90 = 50 + 30 = 80 → Champions League
            Assert.Equal(80m, brazil.BlendedRarity);
            Assert.Equal((short)1, cristiano.TierNumber);
            Assert.Equal((short)5, brazil.TierNumber);
        }
        finally
        {
            await postgres.ResetDynamicDataAsync();
        }
    }

    [Fact]
    public async Task Recompute_clears_blend_when_a_prompt_has_no_correct_submissions()
    {
        await postgres.ResetDynamicDataAsync();
        try
        {
            var promptId = await PromptId("Name a forward from the sample");
            var entityId = await EntityId("Secret Striker");
            await InsertCorrect(promptId, entityId, 3);

            await using var dataSource = NpgsqlDataSource.Create(postgres.ConnectionString);
            var service = new RarityRecomputeService(
                dataSource,
                Options.Create(new GameOptions { RarityPriorStrength = 20 }),
                NullLogger<RarityRecomputeService>.Instance);
            await service.RecomputeAsync(CancellationToken.None);

            await using (var delete = dataSource.CreateCommand(
                             "DELETE FROM submissions WHERE prompt_id = $1"))
            {
                delete.Parameters.AddWithValue(promptId);
                await delete.ExecuteNonQueryAsync();
            }

            await service.RecomputeAsync(CancellationToken.None);
            var row = await ReadAnswer(promptId, entityId);
            Assert.Equal(0, row.ObservedCount);
            Assert.Null(row.BlendedRarity);
            Assert.Equal((short)1, row.TierNumber);
        }
        finally
        {
            await postgres.ResetDynamicDataAsync();
        }
    }

    [Fact]
    public async Task Recompute_skips_while_another_instance_holds_the_lock_and_runs_after_release()
    {
        await using var dataSource = NpgsqlDataSource.Create(postgres.ConnectionString);
        var service = new RarityRecomputeService(
            dataSource,
            Options.Create(new GameOptions { RarityPriorStrength = 20 }),
            NullLogger<RarityRecomputeService>.Instance);

        // Stands in for the other API copy: same key, separate connection.
        await using var other = await dataSource.OpenConnectionAsync();
        await using (var hold = new NpgsqlCommand("SELECT pg_try_advisory_lock(@key)", other))
        {
            hold.Parameters.AddWithValue("key", RarityRecomputeService.AdvisoryLockKey);
            Assert.True((bool)(await hold.ExecuteScalarAsync())!);
        }

        Assert.Null(await service.RecomputeAsync(CancellationToken.None));

        await using (var release = new NpgsqlCommand("SELECT pg_advisory_unlock(@key)", other))
        {
            release.Parameters.AddWithValue("key", RarityRecomputeService.AdvisoryLockKey);
            await release.ExecuteScalarAsync();
        }

        Assert.NotNull(await service.RecomputeAsync(CancellationToken.None));
    }

    [Fact]
    public async Task Recompute_releases_the_lock_when_it_finishes()
    {
        await using var dataSource = NpgsqlDataSource.Create(postgres.ConnectionString);
        var service = new RarityRecomputeService(
            dataSource,
            Options.Create(new GameOptions { RarityPriorStrength = 20 }),
            NullLogger<RarityRecomputeService>.Instance);

        Assert.NotNull(await service.RecomputeAsync(CancellationToken.None));
        Assert.NotNull(await service.RecomputeAsync(CancellationToken.None));
    }

    private static void AssertRounded(decimal expected, decimal? actual)
    {
        Assert.NotNull(actual);
        Assert.Equal(decimal.Round(expected, 6), actual.Value);
    }

    [Fact]
    public void Hosted_service_waits_until_the_next_configured_utc_hour()
    {
        var clock = new TestClock(new DateTimeOffset(2026, 11, 28, 1, 0, 0, TimeSpan.Zero));
        var hosted = new RarityRecomputeHostedService(
            new DummyScopeFactory(),
            clock,
            Options.Create(new GameOptions
            {
                EnableRarityRecomputeHostedService = true,
                RarityRecomputeHourUtc = 3
            }),
            NullLogger<RarityRecomputeHostedService>.Instance);

        Assert.Equal(TimeSpan.FromHours(2), hosted.DelayUntilNextRun(clock.GetUtcNow()));

        clock.SetUtcNow(new DateTimeOffset(2026, 11, 28, 3, 0, 0, TimeSpan.Zero));
        Assert.Equal(TimeSpan.FromDays(1), hosted.DelayUntilNextRun(clock.GetUtcNow()));
    }

    private async Task InsertCorrect(long promptId, long entityId, int count)
    {
        await using var dataSource = NpgsqlDataSource.Create(postgres.ConnectionString);
        await using var command = dataSource.CreateCommand(
            """
            INSERT INTO submissions (
              puzzle_date, prompt_id, session_id, raw_input,
              matched_entity_id, correct, points)
            SELECT
              DATE '2026-11-23', $1, gen_random_uuid(), 'seed',
              $2, true, 10
            FROM generate_series(1, $3)
            """);
        command.Parameters.AddWithValue(promptId);
        command.Parameters.AddWithValue(entityId);
        command.Parameters.AddWithValue(count);
        await command.ExecuteNonQueryAsync();
    }

    private async Task<(int ObservedCount, decimal? PriorRarity, decimal? BlendedRarity, short? TierNumber)> ReadAnswer(
        long promptId,
        long entityId)
    {
        await using var dataSource = NpgsqlDataSource.Create(postgres.ConnectionString);
        await using var command = dataSource.CreateCommand(
            """
            SELECT observed_count, prior_rarity, blended_rarity, tier_number
            FROM prompt_answers
            WHERE prompt_id = $1 AND entity_id = $2
            """);
        command.Parameters.AddWithValue(promptId);
        command.Parameters.AddWithValue(entityId);
        await using var reader = await command.ExecuteReaderAsync();
        Assert.True(await reader.ReadAsync());
        return (
            reader.GetInt32(0),
            reader.IsDBNull(1) ? null : reader.GetDecimal(1),
            reader.IsDBNull(2) ? null : reader.GetDecimal(2),
            reader.IsDBNull(3) ? null : reader.GetInt16(3));
    }

    private async Task<long> PromptId(string text)
    {
        await using var dataSource = NpgsqlDataSource.Create(postgres.ConnectionString);
        await using var command = dataSource.CreateCommand(
            "SELECT id FROM prompts WHERE prompt_text = $1");
        command.Parameters.AddWithValue(text);
        return (long)(await command.ExecuteScalarAsync())!;
    }

    private async Task<long> EntityId(string canonicalName)
    {
        await using var dataSource = NpgsqlDataSource.Create(postgres.ConnectionString);
        await using var command = dataSource.CreateCommand(
            "SELECT id FROM entities WHERE canonical_name = $1 ORDER BY id LIMIT 1");
        command.Parameters.AddWithValue(canonicalName);
        return (long)(await command.ExecuteScalarAsync())!;
    }

    private sealed class DummyScopeFactory : IServiceScopeFactory
    {
        public IServiceScope CreateScope() => throw new NotSupportedException();
    }
}
