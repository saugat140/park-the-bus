using System.Net;
using ParkTheBus.Api.Play;

namespace ParkTheBus.Api.Tests;

// Issue #26. Accents, apostrophes, typos, ambiguous names, wrong answers,
// timeouts, and duplicate submissions through the play API.
[Collection(PostgresCollection.Name)]
public sealed class MatchingAndScoringTests(PostgresFixture postgres) : IDisposable
{
    private readonly List<ApiFactory> _factories = [];
    private readonly DateTimeOffset _day = new(2026, 11, 23, 15, 0, 0, TimeSpan.Zero);

    [Theory]
    [InlineData("Martin Ødegaard", "Martin Ødegaard", 20)]
    [InlineData("Martin Odegaard", "Martin Ødegaard", 20)]
    [InlineData("Odegard", "Martin Ødegaard", 20)]
    [InlineData("N'Golo Kanté", "N'Golo Kanté", 20)]
    [InlineData("N’Golo Kante", "N'Golo Kanté", 20)]
    [InlineData("Kante", "N'Golo Kanté", 20)]
    [InlineData("Harry Kena", "Harry Kane", 20)]
    [InlineData("Harr", "Harry Kane", 20)]
    [InlineData("J.J. Okocha", "J. J. Okocha", 40)]
    [InlineData("JJ Okocha", "J. J. Okocha", 40)]
    [InlineData("Papin", "Jean-Pierre Papin", 0)]
    public async Task Accent_apostrophe_typo_and_prefix_answers_score(
        string input,
        string matchedName,
        int points)
    {
        var clock = new TestClock(_day);
        using var client = Client(clock);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a squad player");

        Assert.Equal(HttpStatusCode.OK, (await PlayHttp.Start(client, promptId, session)).Status);
        var answer = await PlayHttp.Answer(client, promptId, session, input);

        Assert.Equal(HttpStatusCode.OK, answer.Status);
        Assert.Equal(AnswerOutcomes.Correct, answer.Body!.Outcome);
        Assert.Equal(matchedName, answer.Body.Matched!.Name);
        Assert.Equal(points, answer.Body.Points);
        Assert.NotNull(answer.Body.Answers);
    }

    [Fact]
    public async Task Shared_alias_is_ambiguous_until_disambiguation_is_sent()
    {
        var clock = new TestClock(_day);
        using var client = Client(clock);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a Ronaldo");

        Assert.Equal(HttpStatusCode.OK, (await PlayHttp.Start(client, promptId, session)).Status);

        var ambiguous = await PlayHttp.Answer(client, promptId, session, "Ronaldo");
        Assert.Equal(AnswerOutcomes.Ambiguous, ambiguous.Body!.Outcome);
        Assert.Null(ambiguous.Body.Answers);
        Assert.Equal(2, ambiguous.Body.Choices!.Count);

        var confirmed = await PlayHttp.Answer(
            client, promptId, session, "Ronaldo", "Brazil, born 1976");
        Assert.Equal(AnswerOutcomes.Correct, confirmed.Body!.Outcome);
        Assert.Equal("Ronaldo", confirmed.Body.Matched!.Name);
        Assert.Equal(60, confirmed.Body.Points);
    }

    [Fact]
    public async Task Muller_without_accent_is_ambiguous_across_both_entities()
    {
        var clock = new TestClock(_day);
        using var client = Client(clock);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name either Müller");

        Assert.Equal(HttpStatusCode.OK, (await PlayHttp.Start(client, promptId, session)).Status);

        var ambiguous = await PlayHttp.Answer(client, promptId, session, "Muller");
        Assert.Equal(AnswerOutcomes.Ambiguous, ambiguous.Body!.Outcome);
        Assert.Contains(ambiguous.Body.Choices!, c => c.Name == "Thomas Müller");
        Assert.Contains(ambiguous.Body.Choices!, c => c.Name == "Thomas Muller");

        var confirmed = await PlayHttp.Answer(
            client, promptId, session, "Muller", "Germany, born 1989");
        Assert.Equal(AnswerOutcomes.Correct, confirmed.Body!.Outcome);
        Assert.Equal("Thomas Müller", confirmed.Body.Matched!.Name);
        Assert.Equal(10, confirmed.Body.Points);
    }

    [Fact]
    public async Task Entity_not_on_the_prompt_and_unknown_text_are_incorrect()
    {
        var clock = new TestClock(_day);
        using var client = Client(clock);
        var promptId = await PromptId("Name a squad player");

        var offList = await AnswerOnce(client, clock, promptId, "Someone Else");
        Assert.Equal(AnswerOutcomes.Incorrect, offList.Body!.Outcome);
        Assert.Equal(0, offList.Body.Points);
        Assert.Null(offList.Body.Matched);

        var unknown = await AnswerOnce(client, clock, promptId, "Kaen");
        Assert.Equal(AnswerOutcomes.Incorrect, unknown.Body!.Outcome);
        Assert.Equal(0, unknown.Body.Points);
    }

    [Fact]
    public async Task Timeout_and_duplicate_submission_are_rejected_after_finish()
    {
        var clock = new TestClock(_day);
        using var client = Client(clock);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a squad player");

        Assert.Equal(HttpStatusCode.OK, (await PlayHttp.Start(client, promptId, session)).Status);
        clock.Advance(TimeSpan.FromSeconds(25));

        var timedOut = await PlayHttp.Answer(client, promptId, session, "Harry Kane");
        Assert.Equal(AnswerOutcomes.TimedOut, timedOut.Body!.Outcome);
        Assert.Equal(0, timedOut.Body.Points);
        Assert.Null(timedOut.Body.Matched);
        Assert.NotEmpty(timedOut.Body.Answers!);

        var duplicate = await PlayHttp.Answer(client, promptId, session, "Harry Kane");
        Assert.Equal(HttpStatusCode.Conflict, duplicate.Status);
        Assert.Equal(0, duplicate.Body!.Points);
    }

    [Fact]
    public async Task Correct_answer_blocks_a_second_submission()
    {
        var clock = new TestClock(_day);
        using var client = Client(clock);
        var session = Guid.NewGuid();
        var promptId = await PromptId("Name a squad player");

        Assert.Equal(HttpStatusCode.OK, (await PlayHttp.Start(client, promptId, session)).Status);
        var first = await PlayHttp.Answer(client, promptId, session, "Harry Kane");
        Assert.Equal(AnswerOutcomes.Correct, first.Body!.Outcome);
        Assert.Equal(20, first.Body.Points);

        var second = await PlayHttp.Answer(client, promptId, session, "Papin");
        Assert.Equal(HttpStatusCode.Conflict, second.Status);
        Assert.Equal(AnswerOutcomes.Correct, second.Body!.Outcome);
        Assert.Equal(20, second.Body.Points);
    }

    private async Task<(HttpStatusCode Status, AnswerPromptResponse? Body, string Raw)> AnswerOnce(
        HttpClient client,
        TestClock clock,
        long promptId,
        string text)
    {
        var session = Guid.NewGuid();
        Assert.Equal(HttpStatusCode.OK, (await PlayHttp.Start(client, promptId, session)).Status);
        return await PlayHttp.Answer(client, promptId, session, text);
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
}
