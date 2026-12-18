using System.Net;
using System.Net.Http.Json;
using ParkTheBus.Api.Play;

namespace ParkTheBus.Api.Tests;

// Issue #112. A prompt started just before 00:00 UTC is judged against the puzzle date
// it was started under, within its own timer. The fixture's "forward" prompt is only in
// the 2026-11-23 puzzle, so after midnight it is not in "today" at all.
[Collection(PostgresCollection.Name)]
public sealed class PlayAcrossMidnightTests(PostgresFixture postgres) : IDisposable
{
    private readonly List<ApiFactory> _factories = [];
    private static readonly DateTimeOffset BeforeMidnight = new(2026, 11, 23, 23, 59, 50, TimeSpan.Zero);

    [Fact]
    public async Task Answer_after_midnight_scores_against_the_date_the_prompt_started_on()
    {
        await postgres.ResetDynamicDataAsync();
        var clock = new TestClock(BeforeMidnight);
        using var client = Client(clock);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a forward from the sample");

        Assert.Equal(HttpStatusCode.OK, (await PlayHttp.Start(client, promptId, session)).Status);
        clock.Advance(TimeSpan.FromSeconds(20)); // 00:00:10 on the 24th, inside the 25 s timer

        var answer = await PlayHttp.Answer(client, promptId, session, "Secret Striker");

        Assert.Equal(HttpStatusCode.OK, answer.Status);
        Assert.Equal(AnswerOutcomes.Correct, answer.Body!.Outcome);
        Assert.Equal(10, answer.Body.Points);
        Assert.Equal(new DateOnly(2026, 11, 23), await SubmissionDate(session));
    }

    [Fact]
    public async Task Answer_after_midnight_and_after_the_timer_is_a_timeout()
    {
        await postgres.ResetDynamicDataAsync();
        var clock = new TestClock(BeforeMidnight);
        using var client = Client(clock);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a forward from the sample");

        Assert.Equal(HttpStatusCode.OK, (await PlayHttp.Start(client, promptId, session)).Status);
        clock.Advance(TimeSpan.FromSeconds(30)); // 00:00:20, past the 25 s timer

        var answer = await PlayHttp.Answer(client, promptId, session, "Secret Striker");

        Assert.Equal(HttpStatusCode.OK, answer.Status);
        Assert.Equal(AnswerOutcomes.TimedOut, answer.Body!.Outcome);
        Assert.Equal(0, answer.Body.Points);
        Assert.Equal(new DateOnly(2026, 11, 23), await SubmissionDate(session));
    }

    [Fact]
    public async Task Second_answer_after_midnight_returns_the_stored_submission()
    {
        await postgres.ResetDynamicDataAsync();
        var clock = new TestClock(BeforeMidnight);
        using var client = Client(clock);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a forward from the sample");

        Assert.Equal(HttpStatusCode.OK, (await PlayHttp.Start(client, promptId, session)).Status);
        clock.Advance(TimeSpan.FromSeconds(12));
        Assert.Equal(HttpStatusCode.OK, (await PlayHttp.Answer(client, promptId, session, "Secret Striker")).Status);

        var again = await PlayHttp.Answer(client, promptId, session, "Nobody");

        Assert.Equal(HttpStatusCode.Conflict, again.Status);
        Assert.Equal(AnswerOutcomes.Correct, again.Body!.Outcome); // the stored result, not the new text
        Assert.Equal(1, await SubmissionCount(session));
    }

    [Fact]
    public async Task A_start_from_two_days_ago_is_not_resolved()
    {
        await postgres.ResetDynamicDataAsync();
        var clock = new TestClock(new DateTimeOffset(2026, 11, 23, 12, 0, 0, TimeSpan.Zero));
        using var client = Client(clock);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a forward from the sample");

        Assert.Equal(HttpStatusCode.OK, (await PlayHttp.Start(client, promptId, session)).Status);
        clock.SetUtcNow(new DateTimeOffset(2026, 11, 25, 0, 0, 10, TimeSpan.Zero));

        var answer = await PlayHttp.Answer(client, promptId, session, "Secret Striker");

        // Not in the 25th's puzzle and not resolved from the 23rd's start: nothing is scored.
        Assert.Equal(HttpStatusCode.NotFound, answer.Status);
        Assert.Equal(0, await SubmissionCount(session));
    }

    [Fact]
    public async Task Starting_after_midnight_cannot_use_a_prompt_that_is_not_in_the_new_puzzle()
    {
        await postgres.ResetDynamicDataAsync();
        var clock = new TestClock(new DateTimeOffset(2026, 11, 24, 0, 0, 10, TimeSpan.Zero));
        using var client = Client(clock);
        var promptId = await PromptId("Name a forward from the sample");

        var start = await PlayHttp.Start(client, promptId, Guid.NewGuid());

        Assert.Equal(HttpStatusCode.NotFound, start.Status);
    }

    [Fact]
    public async Task Report_after_midnight_attaches_to_the_date_the_prompt_started_on()
    {
        await postgres.ResetDynamicDataAsync();
        var clock = new TestClock(BeforeMidnight);
        using var client = Client(clock);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a forward from the sample");

        Assert.Equal(HttpStatusCode.OK, (await PlayHttp.Start(client, promptId, session)).Status);
        clock.Advance(TimeSpan.FromSeconds(15)); // 00:00:05 on the 24th

        using var request = new HttpRequestMessage(HttpMethod.Post, $"/puzzles/today/prompts/{promptId}/report")
        {
            Content = JsonContent.Create(new ReportAnswerRequest(session, "Another Forward", ReportKinds.Missing, null))
        };
        request.Headers.Add("X-Session-Id", session.ToString());
        var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        await using var dataSource = Npgsql.NpgsqlDataSource.Create(postgres.ConnectionString);
        await using var command = dataSource.CreateCommand(
            "SELECT puzzle_date FROM answer_reports WHERE session_id = $1");
        command.Parameters.AddWithValue(session);
        var date = (DateOnly)(await command.ExecuteScalarAsync())!;
        Assert.Equal(new DateOnly(2026, 11, 23), date);
    }

    private HttpClient Client(TestClock clock)
    {
        var factory = new ApiFactory(postgres.ConnectionString, clock);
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
        await using var dataSource = Npgsql.NpgsqlDataSource.Create(postgres.ConnectionString);
        await using var command = dataSource.CreateCommand(
            "SELECT id FROM prompts WHERE prompt_text = $1");
        command.Parameters.AddWithValue(text);
        return (long)(await command.ExecuteScalarAsync())!;
    }

    private async Task<DateOnly> SubmissionDate(Guid session)
    {
        await using var dataSource = Npgsql.NpgsqlDataSource.Create(postgres.ConnectionString);
        await using var command = dataSource.CreateCommand(
            "SELECT puzzle_date FROM submissions WHERE session_id = $1");
        command.Parameters.AddWithValue(session);
        return (DateOnly)(await command.ExecuteScalarAsync())!;
    }

    private async Task<long> SubmissionCount(Guid session)
    {
        await using var dataSource = Npgsql.NpgsqlDataSource.Create(postgres.ConnectionString);
        await using var command = dataSource.CreateCommand(
            "SELECT count(*) FROM submissions WHERE session_id = $1");
        command.Parameters.AddWithValue(session);
        return (long)(await command.ExecuteScalarAsync())!;
    }
}
