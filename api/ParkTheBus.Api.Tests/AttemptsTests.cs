using System.Net;
using Npgsql;
using ParkTheBus.Api.Play;

namespace ParkTheBus.Api.Tests;

// Issue #156, ADR 0009. Several guesses per prompt inside one timer.
[Collection(PostgresCollection.Name)]
public sealed class AttemptsTests(PostgresFixture postgres) : IDisposable
{
    private readonly List<ApiFactory> _factories = [];
    private readonly DateTimeOffset _day = new(2026, 11, 23, 12, 0, 0, TimeSpan.Zero);

    [Fact]
    public async Task A_wrong_guess_with_attempts_left_reveals_nothing_and_writes_no_result()
    {
        await postgres.ResetDynamicDataAsync();
        var clock = new TestClock(_day);
        using var client = Client(clock, maxAttempts: 3);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a forward from the sample");
        await PlayHttp.Start(client, promptId, session);

        var wrong = await PlayHttp.Answer(client, promptId, session, "Nobody");

        Assert.Equal(HttpStatusCode.OK, wrong.Status);
        Assert.Equal(AnswerOutcomes.Incorrect, wrong.Body!.Outcome);
        Assert.Equal(0, wrong.Body.Points);
        Assert.Equal(2, wrong.Body.AttemptsLeft);
        Assert.Null(wrong.Body.Answers);
        Assert.Null(wrong.Body.Matched);
        Assert.Null(wrong.Body.MatchedTier);
        Assert.DoesNotContain("Secret Striker", wrong.Raw);
        Assert.Equal(0, await Count("submissions", promptId, session));
        Assert.Equal(1, await Count("attempts", promptId, session));
    }

    [Fact]
    public async Task Repeating_a_guess_in_other_letters_uses_no_attempt()
    {
        await postgres.ResetDynamicDataAsync();
        var clock = new TestClock(_day);
        using var client = Client(clock, maxAttempts: 3);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a forward from the sample");
        await PlayHttp.Start(client, promptId, session);

        var first = await PlayHttp.Answer(client, promptId, session, "Nobody");
        var repeat = await PlayHttp.Answer(client, promptId, session, "  NOBODY! ");

        Assert.Equal(2, first.Body!.AttemptsLeft);
        Assert.Equal(AnswerOutcomes.Incorrect, repeat.Body!.Outcome);
        Assert.Equal(2, repeat.Body.AttemptsLeft);
        Assert.Null(repeat.Body.Answers);
        Assert.Equal(1, await Count("attempts", promptId, session));
    }

    [Fact]
    public async Task The_last_wrong_guess_ends_the_prompt_with_zero_points()
    {
        await postgres.ResetDynamicDataAsync();
        var clock = new TestClock(_day);
        using var client = Client(clock, maxAttempts: 3);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a forward from the sample");
        await PlayHttp.Start(client, promptId, session);

        Assert.Equal(2, (await PlayHttp.Answer(client, promptId, session, "Nobody")).Body!.AttemptsLeft);
        Assert.Equal(1, (await PlayHttp.Answer(client, promptId, session, "Somebody")).Body!.AttemptsLeft);
        var last = await PlayHttp.Answer(client, promptId, session, "Anybody");

        Assert.Equal(HttpStatusCode.OK, last.Status);
        Assert.Equal(AnswerOutcomes.Incorrect, last.Body!.Outcome);
        Assert.Equal(0, last.Body.Points);
        Assert.Equal(0, last.Body.AttemptsLeft);
        Assert.NotEmpty(last.Body.Answers!);
        Assert.Equal(1, await Count("submissions", promptId, session));
        Assert.Equal(3, await Count("attempts", promptId, session));

        var again = await PlayHttp.Answer(client, promptId, session, "Hidden Alias");
        Assert.Equal(HttpStatusCode.Conflict, again.Status);
        Assert.Equal(AnswerOutcomes.Incorrect, again.Body!.Outcome);
        Assert.Equal(0, again.Body.Points);
        Assert.Equal(1, await Count("submissions", promptId, session));
    }

    [Fact]
    public async Task A_correct_second_guess_is_scored_and_ends_the_prompt()
    {
        await postgres.ResetDynamicDataAsync();
        var clock = new TestClock(_day);
        using var client = Client(clock, maxAttempts: 3);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a forward from the sample");
        await PlayHttp.Start(client, promptId, session);

        await PlayHttp.Answer(client, promptId, session, "Nobody");
        var correct = await PlayHttp.Answer(client, promptId, session, "Hidden Alias");

        Assert.Equal(AnswerOutcomes.Correct, correct.Body!.Outcome);
        Assert.Equal(10, correct.Body.Points);
        Assert.Equal("Secret Striker", correct.Body.Matched!.Name);
        Assert.Null(correct.Body.AttemptsLeft);
        Assert.NotEmpty(correct.Body.Answers!);
        Assert.Equal(2, await Count("attempts", promptId, session));
        Assert.Equal(1, await Count("submissions", promptId, session));

        var again = await PlayHttp.Answer(client, promptId, session, "Hidden Alias");
        Assert.Equal(HttpStatusCode.Conflict, again.Status);
        Assert.Equal(AnswerOutcomes.Correct, again.Body!.Outcome);
        Assert.Equal(10, again.Body.Points);
    }

    [Fact]
    public async Task Did_you_mean_uses_no_attempt()
    {
        await postgres.ResetDynamicDataAsync();
        var clock = new TestClock(_day);
        using var client = Client(clock, maxAttempts: 3);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a Ronaldo");
        await PlayHttp.Start(client, promptId, session);

        var ambiguous = await PlayHttp.Answer(client, promptId, session, "Ronaldo");

        Assert.Equal(AnswerOutcomes.Ambiguous, ambiguous.Body!.Outcome);
        Assert.Equal(3, ambiguous.Body.AttemptsLeft);
        Assert.Equal(2, ambiguous.Body.Choices!.Count);
        Assert.Null(ambiguous.Body.Answers);
        Assert.Equal(0, await Count("attempts", promptId, session));

        var chosen = await PlayHttp.Answer(client, promptId, session, "Ronaldo", "Portugal");
        Assert.Equal(AnswerOutcomes.Correct, chosen.Body!.Outcome);
        Assert.Equal(1, await Count("attempts", promptId, session));
    }

    [Fact]
    public async Task A_guess_after_the_deadline_is_a_timeout_even_after_a_wrong_guess()
    {
        await postgres.ResetDynamicDataAsync();
        var clock = new TestClock(_day);
        using var client = Client(clock, maxAttempts: 3);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a forward from the sample");
        await PlayHttp.Start(client, promptId, session);
        await PlayHttp.Answer(client, promptId, session, "Nobody");

        clock.Advance(TimeSpan.FromSeconds(26));
        var late = await PlayHttp.Answer(client, promptId, session, "Hidden Alias");

        Assert.Equal(AnswerOutcomes.TimedOut, late.Body!.Outcome);
        Assert.Equal(0, late.Body.Points);
        Assert.NotEmpty(late.Body.Answers!);
        Assert.Equal(1, await Count("submissions", promptId, session));
    }

    [Fact]
    public async Task Blank_input_uses_no_attempt_before_the_deadline_and_times_out_after_it()
    {
        await postgres.ResetDynamicDataAsync();
        var clock = new TestClock(_day);
        using var client = Client(clock, maxAttempts: 3);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a forward from the sample");
        await PlayHttp.Start(client, promptId, session);

        var blank = await PlayHttp.Answer(client, promptId, session, "   ");
        Assert.Equal(AnswerOutcomes.Incorrect, blank.Body!.Outcome);
        Assert.Equal(3, blank.Body.AttemptsLeft);
        Assert.Null(blank.Body.Answers);
        Assert.Equal(0, await Count("attempts", promptId, session));
        Assert.Equal(0, await Count("submissions", promptId, session));

        clock.Advance(TimeSpan.FromSeconds(26));
        var expired = await PlayHttp.Answer(client, promptId, session, "");
        Assert.Equal(AnswerOutcomes.TimedOut, expired.Body!.Outcome);
        Assert.Equal(1, await Count("submissions", promptId, session));
    }

    [Fact]
    public async Task Start_reports_the_attempts_so_a_refresh_keeps_the_count()
    {
        await postgres.ResetDynamicDataAsync();
        var clock = new TestClock(_day);
        using var client = Client(clock, maxAttempts: 3);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a forward from the sample");

        var first = await PlayHttp.Start(client, promptId, session);
        Assert.Equal(3, first.Body!.MaxAttempts);
        Assert.Equal(0, first.Body.AttemptsUsed);

        await PlayHttp.Answer(client, promptId, session, "Nobody");
        var refreshed = await PlayHttp.Start(client, promptId, session);

        Assert.Equal(3, refreshed.Body!.MaxAttempts);
        Assert.Equal(1, refreshed.Body.AttemptsUsed);
        Assert.Equal(first.Body.StartedAt, refreshed.Body.StartedAt);
    }

    [Fact]
    public async Task Two_answers_at_once_for_one_session_write_one_result()
    {
        await postgres.ResetDynamicDataAsync();
        var clock = new TestClock(_day);
        using var client = Client(clock, maxAttempts: 3);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a forward from the sample");
        await PlayHttp.Start(client, promptId, session);

        var results = await Task.WhenAll(
            Enumerable.Range(0, 6).Select(_ => PlayHttp.Answer(client, promptId, session, "Hidden Alias")));

        Assert.All(results, r => Assert.True(
            r.Status is HttpStatusCode.OK or HttpStatusCode.Conflict,
            $"unexpected status {r.Status}"));
        Assert.Single(results, r => r.Status == HttpStatusCode.OK);
        Assert.Equal(1, await Count("submissions", promptId, session));
        Assert.Equal(1, await Count("attempts", promptId, session));
    }

    [Fact]
    public async Task With_one_attempt_the_first_wrong_guess_still_ends_the_prompt()
    {
        await postgres.ResetDynamicDataAsync();
        var clock = new TestClock(_day);
        using var client = Client(clock, maxAttempts: 1);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a forward from the sample");
        var started = await PlayHttp.Start(client, promptId, session);
        Assert.Equal(1, started.Body!.MaxAttempts);

        var wrong = await PlayHttp.Answer(client, promptId, session, "Nobody");

        Assert.Equal(AnswerOutcomes.Incorrect, wrong.Body!.Outcome);
        Assert.Equal(0, wrong.Body.AttemptsLeft);
        Assert.NotEmpty(wrong.Body.Answers!);
        Assert.Equal(1, await Count("submissions", promptId, session));
    }

    private HttpClient Client(TestClock clock, int maxAttempts)
    {
        var factory = new ApiFactory(postgres.ConnectionString, clock, maxAttempts);
        _factories.Add(factory);
        return factory.CreateClient();
    }

    public void Dispose()
    {
        foreach (var factory in _factories)
            factory.Dispose();
    }

    private async Task<long> PromptId(string text)
    {
        await using var dataSource = NpgsqlDataSource.Create(postgres.ConnectionString);
        await using var command = dataSource.CreateCommand("SELECT id FROM prompts WHERE prompt_text = $1");
        command.Parameters.AddWithValue(text);
        return (long)(await command.ExecuteScalarAsync())!;
    }

    private async Task<int> Count(string table, long promptId, Guid session)
    {
        await using var dataSource = NpgsqlDataSource.Create(postgres.ConnectionString);
        await using var command = dataSource.CreateCommand(
            $"SELECT count(*)::integer FROM {table} WHERE prompt_id = $1 AND session_id = $2");
        command.Parameters.AddWithValue(promptId);
        command.Parameters.AddWithValue(session);
        return (int)(await command.ExecuteScalarAsync())!;
    }
}
