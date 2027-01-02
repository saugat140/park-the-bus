using Npgsql;
using Testcontainers.PostgreSql;

namespace ParkTheBus.Api.Tests;

public sealed class PostgresFixture : IAsyncLifetime
{
    private readonly PostgreSqlContainer _container = new PostgreSqlBuilder("postgres:16").Build();

    public string ConnectionString => _container.GetConnectionString();

    public async Task InitializeAsync()
    {
        await _container.StartAsync();
        await using var dataSource = NpgsqlDataSource.Create(ConnectionString);
        foreach (var relative in new[]
                 {
                     Path.Combine("db", "001_schema.sql"),
                     Path.Combine("db", "004_tier_assignment.sql"),
                     Path.Combine("db", "005_rarity_recompute.sql"),
                     Path.Combine("db", "006_attempts.sql")
                 })
        {
            var path = FindRepoFile(relative);
            var sql = await File.ReadAllTextAsync(path);
            await using var apply = dataSource.CreateCommand(sql);
            await apply.ExecuteNonQueryAsync();
        }

        await using (var seed = dataSource.CreateCommand(SeedSql))
            await seed.ExecuteNonQueryAsync();
    }

    // Play and rarity tests write submissions and may rewrite tiers. Put the
    // curated answer metadata back so later tests see the seed scale.
    public async Task ResetDynamicDataAsync()
    {
        await using var dataSource = NpgsqlDataSource.Create(ConnectionString);
        await using (var clear = dataSource.CreateCommand(
                         """
                         DELETE FROM answer_reports;
                         DELETE FROM attempts;
                         DELETE FROM submissions;
                         DELETE FROM prompt_starts;
                         """))
            await clear.ExecuteNonQueryAsync();

        await using (var restore = dataSource.CreateCommand(RestoreAnswerMetaSql))
            await restore.ExecuteNonQueryAsync();
    }

    public async Task DisposeAsync() => await _container.DisposeAsync();

    private static string FindRepoFile(string relativePath)
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            var candidate = Path.Combine(dir.FullName, relativePath);
            if (File.Exists(candidate))
                return candidate;
            dir = dir.Parent;
        }

        throw new InvalidOperationException($"{relativePath} was not found above the test output.");
    }

    // Matching fixtures mirror db/001_schema_test.sql (#54). UTF-8 in this
    // file is fine; the SQL smoke test uses U& escapes for Windows pipes.
    private const string SeedSql = """
        INSERT INTO entities (kind, canonical_name, disambiguation) VALUES
          ('player', 'Secret Striker', 'must not leave the database'),
          ('player', 'Cristiano Ronaldo', 'Portugal'),
          ('player', 'Ronaldo', 'Brazil, born 1976'),
          ('player', 'Thomas Müller', 'Germany, born 1989'),
          ('player', 'Thomas Muller', 'a different Muller'),
          ('player', 'N''Golo Kanté', NULL),
          ('player', 'Harry Kane', NULL),
          ('player', 'Martin Ødegaard', NULL),
          ('player', 'Jean-Pierre Papin', NULL),
          ('player', 'J. J. Okocha', 'Nigeria'),
          ('player', 'Someone Else', 'not on the prompt');

        INSERT INTO entity_aliases (entity_id, alias)
        SELECT id, canonical_name FROM entities;

        INSERT INTO entity_aliases (entity_id, alias)
        SELECT id, 'Hidden Alias' FROM entities WHERE canonical_name = 'Secret Striker';

        INSERT INTO entity_aliases (entity_id, alias)
        SELECT id, 'Ronaldo' FROM entities WHERE canonical_name = 'Cristiano Ronaldo';

        INSERT INTO entity_aliases (entity_id, alias)
        SELECT id, 'Müller' FROM entities WHERE canonical_name = 'Thomas Müller'
        UNION ALL
        SELECT id, 'Muller' FROM entities WHERE canonical_name = 'Thomas Muller';

        INSERT INTO prompts (prompt_text, answer_kind, difficulty, status, source_notes) VALUES
          ('Name a forward from the sample', 'player', 2, 'reviewed', 'hidden research note'),
          ('Name a club from the sample', 'club', 3, 'reviewed', NULL),
          ('This draft must stay off the response', 'player', 1, 'draft', NULL),
          ('Name a goalkeeper scheduled for the next date', 'player', 2, 'reviewed', NULL),
          ('Draft day prompt', 'player', 1, 'draft', NULL),
          ('Name a Ronaldo', 'player', 2, 'reviewed', NULL),
          ('Name a squad player', 'player', 1, 'reviewed', NULL),
          ('Name either Müller', 'player', 1, 'reviewed', NULL);

        INSERT INTO daily_puzzles (puzzle_date) VALUES
          ('2026-11-22'),
          ('2026-11-23'),
          ('2026-11-24');

        INSERT INTO daily_puzzle_prompts (puzzle_date, position, prompt_id)
        SELECT DATE '2026-11-23', 1, id FROM prompts WHERE prompt_text = 'Name a forward from the sample';

        INSERT INTO daily_puzzle_prompts (puzzle_date, position, prompt_id)
        SELECT DATE '2026-11-23', 2, id FROM prompts WHERE prompt_text = 'Name a club from the sample';

        INSERT INTO daily_puzzle_prompts (puzzle_date, position, prompt_id)
        SELECT DATE '2026-11-23', 3, id FROM prompts WHERE prompt_text = 'This draft must stay off the response';

        INSERT INTO daily_puzzle_prompts (puzzle_date, position, prompt_id)
        SELECT DATE '2026-11-23', 4, id FROM prompts WHERE prompt_text = 'Name a Ronaldo';

        INSERT INTO daily_puzzle_prompts (puzzle_date, position, prompt_id)
        SELECT DATE '2026-11-23', 5, id FROM prompts WHERE prompt_text = 'Name a squad player';

        INSERT INTO daily_puzzle_prompts (puzzle_date, position, prompt_id)
        SELECT DATE '2026-11-23', 6, id FROM prompts WHERE prompt_text = 'Name either Müller';

        INSERT INTO daily_puzzle_prompts (puzzle_date, position, prompt_id)
        SELECT DATE '2026-11-24', 1, id FROM prompts WHERE prompt_text = 'Name a goalkeeper scheduled for the next date';

        INSERT INTO daily_puzzle_prompts (puzzle_date, position, prompt_id)
        SELECT DATE '2026-11-22', 1, id FROM prompts WHERE prompt_text = 'Draft day prompt';

        INSERT INTO prompt_answers (prompt_id, entity_id, fame, prior_rarity, tier_number)
        SELECT p.id, e.id, 5, 0, 1
        FROM prompts AS p
        CROSS JOIN entities AS e
        WHERE p.prompt_text = 'Name a forward from the sample'
          AND e.canonical_name = 'Secret Striker';

        INSERT INTO prompt_answers (prompt_id, entity_id, fame, prior_rarity, tier_number)
        SELECT p.id, e.id, 5, 0, 1
        FROM prompts AS p
        CROSS JOIN entities AS e
        WHERE p.prompt_text = 'Name a Ronaldo'
          AND e.canonical_name = 'Cristiano Ronaldo';

        INSERT INTO prompt_answers (prompt_id, entity_id, fame, prior_rarity, tier_number)
        SELECT p.id, e.id, 2, 75, 4
        FROM prompts AS p
        CROSS JOIN entities AS e
        WHERE p.prompt_text = 'Name a Ronaldo'
          AND e.canonical_name = 'Ronaldo'
          AND e.disambiguation = 'Brazil, born 1976';

        INSERT INTO prompt_answers (prompt_id, entity_id, fame, prior_rarity, tier_number)
        SELECT p.id, e.id, v.fame, v.prior_rarity, v.tier_number
        FROM prompts AS p
        CROSS JOIN (
          VALUES
            ('N''Golo Kanté', 4::smallint, 25::numeric, 2::smallint),
            ('Martin Ødegaard', 4, 25, 2),
            ('Jean-Pierre Papin', 3, 50, NULL),
            ('Cristiano Ronaldo', 5, 0, 5),
            ('Ronaldo', 5, 0, 5),
            ('J. J. Okocha', 3, 50, 3),
            ('Harry Kane', 4, 25, 2)
        ) AS v(canonical_name, fame, prior_rarity, tier_number)
        JOIN entities AS e ON e.canonical_name = v.canonical_name
          AND (e.canonical_name <> 'Ronaldo' OR e.disambiguation = 'Brazil, born 1976')
        WHERE p.prompt_text = 'Name a squad player';

        INSERT INTO prompt_answers (prompt_id, entity_id, fame, prior_rarity, tier_number)
        SELECT p.id, e.id, 3, 50, 1
        FROM prompts AS p
        CROSS JOIN entities AS e
        WHERE p.prompt_text = 'Name either Müller'
          AND e.canonical_name IN ('Thomas Müller', 'Thomas Muller');

        INSERT INTO prompt_answers (prompt_id, entity_id, fame, prior_rarity, tier_number)
        SELECT p.id, e.id, 4, 25, 2
        FROM prompts AS p
        CROSS JOIN entities AS e
        WHERE p.prompt_text = 'Name either Müller'
          AND e.canonical_name = 'Harry Kane';
        """;

    private const string RestoreAnswerMetaSql = """
        UPDATE prompt_answers AS pa
        SET observed_count = 0,
            blended_rarity = NULL,
            prior_rarity = v.prior_rarity,
            tier_number = v.tier_number
        FROM prompts AS p
        JOIN entities AS e ON true
        JOIN (
          VALUES
            ('Name a forward from the sample', 'Secret Striker', NULL::text, 0::numeric, 1::smallint),
            ('Name a Ronaldo', 'Cristiano Ronaldo', 'Portugal', 0, 1),
            ('Name a Ronaldo', 'Ronaldo', 'Brazil, born 1976', 75, 4),
            ('Name a squad player', 'N''Golo Kanté', NULL, 25, 2),
            ('Name a squad player', 'Martin Ødegaard', NULL, 25, 2),
            ('Name a squad player', 'Jean-Pierre Papin', NULL, 50, NULL),
            ('Name a squad player', 'Cristiano Ronaldo', 'Portugal', 0, 5),
            ('Name a squad player', 'Ronaldo', 'Brazil, born 1976', 0, 5),
            ('Name a squad player', 'J. J. Okocha', 'Nigeria', 50, 3),
            ('Name a squad player', 'Harry Kane', NULL, 25, 2),
            ('Name either Müller', 'Thomas Müller', 'Germany, born 1989', 50, 1),
            ('Name either Müller', 'Thomas Muller', 'a different Muller', 50, 1),
            ('Name either Müller', 'Harry Kane', NULL, 25, 2)
        ) AS v(prompt_text, canonical_name, disambiguation, prior_rarity, tier_number)
          ON p.prompt_text = v.prompt_text
         AND e.canonical_name = v.canonical_name
         AND e.disambiguation IS NOT DISTINCT FROM v.disambiguation
        WHERE pa.prompt_id = p.id
          AND pa.entity_id = e.id;
        """;
}

[CollectionDefinition(Name)]
public sealed class PostgresCollection : ICollectionFixture<PostgresFixture>
{
    public const string Name = "postgres";
}
