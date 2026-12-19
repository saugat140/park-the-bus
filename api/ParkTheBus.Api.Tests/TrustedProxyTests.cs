using System.Net;
using System.Text;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using ParkTheBus.Api.Proxy;

namespace ParkTheBus.Api.Tests;

// Issue #115. With a limit of one request per window, the rate limiter shows which
// address the API used as its key: a second request is rejected only if both
// requests were attributed to the same address. No database is needed, because an
// empty session id is refused before any query.
public sealed class TrustedProxyTests : IDisposable
{
    private const string Proxy = "10.1.2.3";
    private const string Stranger = "203.0.113.9";
    private readonly List<IDisposable> _factories = [];

    [Fact]
    public async Task A_trusted_proxy_supplies_the_player_address()
    {
        var factory = Factory(trusted: Proxy);

        Assert.Equal(400, await Send(factory, Proxy, "198.51.100.1"));
        Assert.Equal(400, await Send(factory, Proxy, "198.51.100.2"));
        Assert.Equal(429, await Send(factory, Proxy, "198.51.100.1"));
    }

    [Fact]
    public async Task A_forged_header_from_an_untrusted_address_is_ignored()
    {
        var factory = Factory(trusted: Proxy);

        Assert.Equal(400, await Send(factory, Stranger, "198.51.100.1"));
        Assert.Equal(429, await Send(factory, Stranger, "198.51.100.2"));
    }

    [Fact]
    public async Task Nothing_is_trusted_by_default_not_even_loopback()
    {
        var factory = Factory(trusted: "");

        Assert.Equal(400, await Send(factory, "127.0.0.1", "198.51.100.1"));
        Assert.Equal(429, await Send(factory, "127.0.0.1", "198.51.100.2"));
    }

    [Fact]
    public async Task Only_the_entry_the_proxy_appended_is_used()
    {
        var factory = Factory(trusted: "10.1.2.0/24");

        // The player sends a different fake first entry each time; the proxy appends the same address.
        Assert.Equal(400, await Send(factory, Proxy, "192.0.2.1, 198.51.100.7"));
        Assert.Equal(429, await Send(factory, Proxy, "192.0.2.2, 198.51.100.7"));
    }

    [Theory]
    [InlineData("0.0.0.0/0")]
    [InlineData("::/0")]
    [InlineData("proxy")]
    public void A_value_that_is_not_a_bounded_range_is_refused(string value)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { [TrustedProxy.ConfigurationKey] = value })
            .Build();

        Assert.Throws<InvalidOperationException>(() => TrustedProxy.FromConfiguration(configuration));
    }

    private WebApplicationFactory<Program> Factory(string trusted)
    {
        var baseFactory = new ApiFactory(
            "Host=localhost;Database=unused;Username=unused;Password=unused",
            new TestClock(DateTimeOffset.UnixEpoch));
        var factory = baseFactory.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Game:PlayPermitLimit", "1");
            builder.UseSetting(TrustedProxy.ConfigurationKey, trusted);
        });
        _factories.Add(factory);
        _factories.Add(baseFactory);
        return factory;
    }

    private static async Task<int> Send(WebApplicationFactory<Program> factory, string from, string forwardedFor)
    {
        var context = await factory.Server.SendAsync(http =>
        {
            var body = Encoding.UTF8.GetBytes($$"""{"sessionId":"{{Guid.Empty}}"}""");
            http.Connection.RemoteIpAddress = IPAddress.Parse(from);
            http.Request.Method = HttpMethods.Post;
            http.Request.Path = "/puzzles/today/prompts/1/start";
            http.Request.ContentType = "application/json";
            http.Request.ContentLength = body.Length;
            http.Request.Body = new MemoryStream(body);
            http.Request.Headers["X-Session-Id"] = "same-session";
            http.Request.Headers["X-Forwarded-For"] = forwardedFor;
        });
        return context.Response.StatusCode;
    }

    public void Dispose()
    {
        foreach (var factory in _factories)
            factory.Dispose();
    }
}
