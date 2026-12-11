using Microsoft.Extensions.Diagnostics.HealthChecks;
using Npgsql;

namespace ParkTheBus.Api.Health;

// Issue #88. Ready means PostgreSQL answers a trivial query in time.
// The result carries no details; the reason goes to the log only.
public sealed class DatabaseHealthCheck(
    NpgsqlDataSource dataSource,
    ILogger<DatabaseHealthCheck> logger) : IHealthCheck
{
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(3);

    public async Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(Timeout);

        try
        {
            await using var command = dataSource.CreateCommand("SELECT 1");
            await command.ExecuteScalarAsync(timeout.Token);
            return HealthCheckResult.Healthy();
        }
        catch (Exception ex)
        {
            logger.LogWarning("Database health check failed: {Error}", ex.Message);
            return HealthCheckResult.Unhealthy();
        }
    }
}
