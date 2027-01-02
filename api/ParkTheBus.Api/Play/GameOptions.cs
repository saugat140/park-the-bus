namespace ParkTheBus.Api.Play;

public sealed class GameOptions
{
    public const string SectionName = "Game";

    // Product default from the early mockup. Not tied to prompts-per-day.
    public int PromptDurationSeconds { get; set; } = 25;

    public int PlayPermitLimit { get; set; } = 60;

    public int PlayWindowSeconds { get; set; } = 60;

    // Issue #27. Equal weight between fame prior and observations at this many
    // correct answers on a prompt.
    public int RarityPriorStrength { get; set; } = 20;

    // Issue #119. Off: tiers follow the curated fame prior and the nightly job only
    // records observed counts. On: tiers follow the blend of fame and observed shares.
    // Either way the tiers of today's puzzle do not change during its UTC date.
    public bool UseObservedRarity { get; set; } = false;

    // Issue #156, ADR 0009. Guesses per prompt inside one timer. 1 keeps the first
    // judged guess final; the game screen asks for more in #157.
    public int MaxAttempts { get; set; } = 1;

    public int RarityRecomputeHourUtc { get; set; } = 3;

    public bool EnableRarityRecomputeHostedService { get; set; } = true;
}
