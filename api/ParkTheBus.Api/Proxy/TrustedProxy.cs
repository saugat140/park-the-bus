using System.Net;
using Microsoft.AspNetCore.HttpOverrides;
using IPNetwork = System.Net.IPNetwork;

namespace ParkTheBus.Api.Proxy;

// Issue #115. Behind a reverse proxy the connection comes from the proxy, and the
// player's address is in X-Forwarded-For. That header is only believed when the
// connection comes from a network listed in Proxy:TrustedNetworks
// (Proxy__TrustedNetworks), a comma-separated list of addresses or CIDR ranges.
// Empty, the default, trusts nothing: anyone can send the header.
public static class TrustedProxy
{
    public const string ConfigurationKey = "Proxy:TrustedNetworks";

    // Returns null when nothing is configured, so the middleware is not added at all.
    public static ForwardedHeadersOptions? FromConfiguration(IConfiguration configuration)
    {
        var entries = (configuration[ConfigurationKey] ?? string.Empty)
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (entries.Length == 0)
            return null;

        var options = new ForwardedHeadersOptions
        {
            ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto,
            // Only the entry our own proxy appended. Anything before it came from the client.
            ForwardLimit = 1
        };
        // The framework trusts loopback by default; trust exactly what is configured.
        options.KnownProxies.Clear();
        options.KnownIPNetworks.Clear();
        foreach (var entry in entries)
            options.KnownIPNetworks.Add(Parse(entry));

        return options;
    }

    private static IPNetwork Parse(string entry)
    {
        if (IPAddress.TryParse(entry, out var address))
            return new IPNetwork(address, address.GetAddressBytes().Length * 8);

        if (IPNetwork.TryParse(entry, out var network) && network.PrefixLength > 0)
            return network;

        // A typo must not silently change who is trusted, and /0 would trust everyone.
        throw new InvalidOperationException(
            $"{ConfigurationKey}: '{entry}' is not an IP address or CIDR range (a /0 range is not allowed).");
    }
}
