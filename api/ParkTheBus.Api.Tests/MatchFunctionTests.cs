using Npgsql;

namespace ParkTheBus.Api.Tests;

// Issue #26. Direct SQL coverage for normalize/match/score under Testcontainers.
// Complements db/001_schema_test.sql, which stays a psql smoke test.
[Collection(PostgresCollection.Name)]
public sealed class MatchFunctionTests(PostgresFixture postgres)
{
    [Theory]
    [InlineData("Thomas Müller", "thomas muller")]
    [InlineData("N'Golo Kanté", "ngolo kante")]
    [InlineData("N’Golo Kanté", "ngolo kante")]
    [InlineData("J.J. Okocha", "j j okocha")]
    [InlineData("  Harry   Kane ", "harry kane")]
    public async Task Normalize_answer_folds_accents_apostrophes_and_periods(
        string input,
        string expected)
    {
        await using var dataSource = NpgsqlDataSource.Create(postgres.ConnectionString);
        await using var command = dataSource.CreateCommand("SELECT normalize_answer($1)");
        command.Parameters.AddWithValue(input);
        Assert.Equal(expected, (string)(await command.ExecuteScalarAsync())!);
    }

    [Theory]
    [InlineData("Name a squad player", "Kane", "Harry Kane", "word")]
    [InlineData("Name a squad player", "Harry Kena", "Harry Kane", "typo")]
    [InlineData("Name a squad player", "Odegard", "Martin Ødegaard", "typo")]
    [InlineData("Name a squad player", "J.J. Okocha", "J. J. Okocha", "exact")]
    [InlineData("Name a squad player", "JJ Okocha", "J. J. Okocha", "typo")]
    [InlineData("Name a squad player", "Harr", "Harry Kane", "prefix")]
    [InlineData("Name either Müller", "muler", "Thomas Müller", "typo")]
    public async Task Match_prompt_answer_returns_the_best_rank_only(
        string promptText,
        string raw,
        string expectedName,
        string expectedKind)
    {
        var promptId = await PromptId(promptText);
        await using var dataSource = NpgsqlDataSource.Create(postgres.ConnectionString);
        await using var command = dataSource.CreateCommand(
            """
            SELECT canonical_name, match_kind
            FROM match_prompt_answer($1, $2)
            ORDER BY canonical_name
            """);
        command.Parameters.AddWithValue(promptId);
        command.Parameters.AddWithValue(raw);

        var rows = new List<(string Name, string Kind)>();
        await using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
            rows.Add((reader.GetString(0), reader.GetString(1)));

        Assert.Contains(rows, r => r.Name == expectedName && r.Kind == expectedKind);
        Assert.All(rows, r => Assert.Equal(expectedKind, r.Kind));
    }

    [Fact]
    public async Task Kaen_and_short_prefix_match_nothing_and_off_prompt_entity_is_absent()
    {
        var promptId = await PromptId("Name a squad player");
        Assert.Empty(await Match(promptId, "Kaen"));
        Assert.Empty(await Match(promptId, "Ka"));
        Assert.Empty(await Match(promptId, "Someone Else"));
        Assert.Empty(await Match(promptId, "   "));
    }

    [Fact]
    public async Task Score_uses_tier_points_and_null_tier_scores_null()
    {
        var promptId = await PromptId("Name a squad player");
        Assert.Equal(20, await Score(promptId, "Harry Kane"));
        Assert.Equal(80, await Score(promptId, "Cristiano Ronaldo"));
        Assert.Null(await Score(promptId, "Jean-Pierre Papin"));
        Assert.Null(await Score(promptId, "Someone Else"));
    }

    private async Task<IReadOnlyList<(string Name, string Kind)>> Match(long promptId, string raw)
    {
        await using var dataSource = NpgsqlDataSource.Create(postgres.ConnectionString);
        await using var command = dataSource.CreateCommand(
            "SELECT canonical_name, match_kind FROM match_prompt_answer($1, $2)");
        command.Parameters.AddWithValue(promptId);
        command.Parameters.AddWithValue(raw);
        var rows = new List<(string, string)>();
        await using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
            rows.Add((reader.GetString(0), reader.GetString(1)));
        return rows;
    }

    private async Task<int?> Score(long promptId, string canonicalName)
    {
        await using var dataSource = NpgsqlDataSource.Create(postgres.ConnectionString);
        await using var command = dataSource.CreateCommand(
            """
            SELECT score_prompt_answer($1, e.id)
            FROM entities AS e
            WHERE e.canonical_name = $2
            LIMIT 1
            """);
        command.Parameters.AddWithValue(promptId);
        command.Parameters.AddWithValue(canonicalName);
        var value = await command.ExecuteScalarAsync();
        return value is null or DBNull ? null : Convert.ToInt32(value);
    }

    private async Task<long> PromptId(string text)
    {
        await using var dataSource = NpgsqlDataSource.Create(postgres.ConnectionString);
        await using var command = dataSource.CreateCommand(
            "SELECT id FROM prompts WHERE prompt_text = $1");
        command.Parameters.AddWithValue(text);
        return (long)(await command.ExecuteScalarAsync())!;
    }
}
