using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.RateLimiting;
using Npgsql;
using ParkTheBus.Api.Health;
using ParkTheBus.Api.Play;
using ParkTheBus.Api.Proxy;
using ParkTheBus.Api.Puzzles;
using ParkTheBus.Api.Rarity;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("ParkTheBus");
if (string.IsNullOrWhiteSpace(connectionString))
{
    throw new InvalidOperationException(
        "ConnectionStrings:ParkTheBus is required. Set ConnectionStrings__ParkTheBus.");
}

builder.Services.Configure<GameOptions>(builder.Configuration.GetSection(GameOptions.SectionName));
var gameOptions = builder.Configuration.GetSection(GameOptions.SectionName).Get<GameOptions>() ?? new GameOptions();

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton(NpgsqlDataSource.Create(connectionString));
builder.Services.AddSingleton<TodayPuzzleReader>();
builder.Services.AddSingleton<PromptPlayService>();
builder.Services.AddSingleton<AnswerReportService>();
builder.Services.AddSingleton<RarityRecomputeService>();
builder.Services.AddHostedService<RarityRecomputeHostedService>();
builder.Services.AddControllers();
builder.Services.AddHealthChecks()
    .AddCheck<DatabaseHealthCheck>("database", tags: ["ready"]);
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("play", httpContext =>
    {
        var ip = httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        var session = httpContext.Request.Headers["X-Session-Id"].FirstOrDefault()
            ?? httpContext.Request.Headers["x-session-id"].FirstOrDefault()
            ?? "anon";
        return RateLimitPartition.GetFixedWindowLimiter(
            $"{ip}:{session}",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = Math.Max(1, gameOptions.PlayPermitLimit),
                Window = TimeSpan.FromSeconds(Math.Max(1, gameOptions.PlayWindowSeconds)),
                QueueLimit = 0
            });
    });
});

var app = builder.Build();

// First, so the redirect and the rate limiter see the player's address and scheme.
if (TrustedProxy.FromConfiguration(app.Configuration) is { } forwardedHeaders)
    app.UseForwardedHeaders(forwardedHeaders);

app.UseHttpsRedirection();
app.UseRateLimiter();

// Issue #88. Neither endpoint uses a rate-limit policy.
// Live: the process answers. Ready: PostgreSQL answers. Redis, if added,
// stays out of ready because the game works without it.
app.MapHealthChecks("/health/live", new HealthCheckOptions { Predicate = _ => false });
app.MapHealthChecks("/health/ready", new HealthCheckOptions
{
    Predicate = check => check.Tags.Contains("ready")
});

app.MapControllers();
app.Run();

public partial class Program;
