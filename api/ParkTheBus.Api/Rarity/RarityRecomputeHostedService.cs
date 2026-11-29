using Microsoft.Extensions.Options;
using ParkTheBus.Api.Play;

namespace ParkTheBus.Api.Rarity;

// Issue #27. Runs once per UTC day. Hangfire is not required.
public sealed class RarityRecomputeHostedService(
    IServiceScopeFactory scopeFactory,
    TimeProvider clock,
    IOptions<GameOptions> options,
    ILogger<RarityRecomputeHostedService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!options.Value.EnableRarityRecomputeHostedService)
        {
            logger.LogInformation("Nightly rarity recompute hosted service is disabled");
            return;
        }

        while (!stoppingToken.IsCancellationRequested)
        {
            var delay = DelayUntilNextRun(clock.GetUtcNow());
            try
            {
                await Task.Delay(delay, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }

            try
            {
                await using var scope = scopeFactory.CreateAsyncScope();
                var recompute = scope.ServiceProvider.GetRequiredService<RarityRecomputeService>();
                await recompute.RecomputeAsync(stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                // A failed night must not stop later nights or the API.
                logger.LogError(ex, "Nightly rarity recompute failed");
            }
        }
    }

    public TimeSpan DelayUntilNextRun(DateTimeOffset now)
    {
        var hour = Math.Clamp(options.Value.RarityRecomputeHourUtc, 0, 23);
        var todayRun = new DateTimeOffset(now.Year, now.Month, now.Day, hour, 0, 0, TimeSpan.Zero);
        var next = now < todayRun ? todayRun : todayRun.AddDays(1);
        var delay = next - now;
        return delay < TimeSpan.FromSeconds(1) ? TimeSpan.FromSeconds(1) : delay;
    }
}
