using System.Net;

namespace ParkTheBus.Api.Tests;

// Issue #88. Live means the process is up. Ready means PostgreSQL answers.
[Collection(PostgresCollection.Name)]
public sealed class HealthTests(PostgresFixture postgres) : IDisposable
{
    // Nothing listens on port 1, so connecting fails straight away.
    private const string UnreachableDatabase =
        "Host=127.0.0.1;Port=1;Database=park_the_bus;Username=postgres;Password=postgres;Timeout=3";

    private static readonly DateTimeOffset Now = new(2026, 12, 11, 12, 0, 0, TimeSpan.Zero);
    private readonly List<ApiFactory> _factories = [];

    [Theory]
    [InlineData("/health/live")]
    [InlineData("/health/ready")]
    public async Task Both_endpoints_return_200_when_the_database_is_up(string path)
    {
        using var client = ClientFor(postgres.ConnectionString);

        var response = await client.GetAsync(path);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("Healthy", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Ready_returns_503_when_the_database_is_unreachable()
    {
        using var client = ClientFor(UnreachableDatabase);

        var response = await client.GetAsync("/health/ready");
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Equal("Unhealthy", body);
    }

    [Fact]
    public async Task Live_stays_200_when_the_database_is_unreachable()
    {
        using var client = ClientFor(UnreachableDatabase);

        var response = await client.GetAsync("/health/live");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("Healthy", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Responses_leave_out_connection_details()
    {
        using var client = ClientFor(UnreachableDatabase);

        var body = await (await client.GetAsync("/health/ready")).Content.ReadAsStringAsync();

        Assert.DoesNotContain("127.0.0.1", body);
        Assert.DoesNotContain("postgres", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Npgsql", body);
    }

    private HttpClient ClientFor(string connectionString)
    {
        var factory = new ApiFactory(connectionString, new TestClock(Now));
        _factories.Add(factory);
        return factory.CreateClient();
    }

    public void Dispose()
    {
        foreach (var factory in _factories)
            factory.Dispose();
    }
}
