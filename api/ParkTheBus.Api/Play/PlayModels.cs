namespace ParkTheBus.Api.Play;

public sealed record StartPromptRequest(Guid SessionId);

public sealed record StartPromptResponse(
    DateTimeOffset StartedAt,
    DateTimeOffset EndsAt,
    int DurationSeconds);

public sealed record AnswerPromptRequest(
    Guid SessionId,
    string Text,
    string? Disambiguation = null);

public sealed record AnswerChoice(string Name, string? Disambiguation);

// Issue #30. SharePercent is among correct submissions for this puzzle date.
public sealed record RevealedAnswer(
    string Name,
    string? Disambiguation,
    int Points,
    string? Tier,
    double? SharePercent);

public sealed record AnswerPromptResponse(
    string Outcome,
    int Points,
    AnswerChoice? Matched,
    string? MatchedTier,
    double? MatchedSharePercent,
    IReadOnlyList<AnswerChoice>? Choices,
    IReadOnlyList<RevealedAnswer>? Answers,
    // Issue #121. Correct answers for this prompt and date: what every percentage is out of.
    int SampleSize = 0);

public static class AnswerOutcomes
{
    public const string Correct = "correct";
    public const string Incorrect = "incorrect";
    public const string TimedOut = "timedOut";
    public const string Ambiguous = "ambiguous";
}
