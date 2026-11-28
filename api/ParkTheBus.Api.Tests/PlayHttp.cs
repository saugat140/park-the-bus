using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ParkTheBus.Api.Play;

namespace ParkTheBus.Api.Tests;

internal static class PlayHttp
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public static async Task<(HttpStatusCode Status, StartPromptResponse? Body)> Start(
        HttpClient client,
        long promptId,
        Guid sessionId)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, $"/puzzles/today/prompts/{promptId}/start")
        {
            Content = JsonContent.Create(new StartPromptRequest(sessionId))
        };
        request.Headers.Add("X-Session-Id", sessionId.ToString());
        var response = await client.SendAsync(request);
        var raw = await response.Content.ReadAsStringAsync();
        var body = string.IsNullOrWhiteSpace(raw)
            ? null
            : JsonSerializer.Deserialize<StartPromptResponse>(raw, JsonOptions);
        return (response.StatusCode, body);
    }

    public static async Task<(HttpStatusCode Status, AnswerPromptResponse? Body, string Raw)> Answer(
        HttpClient client,
        long promptId,
        Guid sessionId,
        string text,
        string? disambiguation = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, $"/puzzles/today/prompts/{promptId}/answer")
        {
            Content = JsonContent.Create(new AnswerPromptRequest(sessionId, text, disambiguation))
        };
        request.Headers.Add("X-Session-Id", sessionId.ToString());
        var response = await client.SendAsync(request);
        var raw = await response.Content.ReadAsStringAsync();
        var body = string.IsNullOrWhiteSpace(raw)
            ? null
            : JsonSerializer.Deserialize<AnswerPromptResponse>(raw, JsonOptions);
        return (response.StatusCode, body, raw);
    }
}
