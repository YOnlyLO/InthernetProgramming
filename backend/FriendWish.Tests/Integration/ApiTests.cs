using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FriendWish.Api.Dtos.Wishes;
using static FriendWish.Tests.ApiFixture;

namespace FriendWish.Tests.Integration;

[Trait("Category", "Integration")]
public class ApiTests(ApiFixture api) : IClassFixture<ApiFixture>
{
    [Fact]
    public async Task ProtectedRoutes_RequireTokenAndAdminRole()
    {
        using var client = api.Client();
        await AssertProblem(await client.GetAsync("/api/profile"), HttpStatusCode.Unauthorized);
        var id = await SignInAsync(client, "reader");
        var profile = await client.GetFromJsonAsync<JsonElement>("/api/profile");
        Assert.Equal(id, profile.GetProperty("id").GetGuid());
        await AssertProblem(await client.GetAsync("/api/admin/users"), HttpStatusCode.Forbidden);
        await AssertProblem(await client.PutAsync($"/api/admin/users/{id}/block", null), HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Registration_RejectsMismatchedPasswords()
    {
        using var client = api.Client();
        var response = await client.PostAsJsonAsync("/api/auth/register", new
        {
            name = "Анна", userName = "anna", email = "anna@example.test",
            password = Password, confirmPassword = "Another123"
        });
        await AssertProblem(response, HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Wishes_OnlyOwnerCanUpdateAndDelete()
    {
        using var owner = api.Client();
        using var stranger = api.Client();
        var id = await SignInAsync(owner, "owner");
        await SignInAsync(stranger, "stranger");
        var wish = await CreateWishAsync(owner);
        Assert.Equal(id, wish.UserId);
        var path = $"/api/wishes/{wish.Id}";
        var edit = new { title = "Блокнот", price = 199.99m };
        await AssertProblem(await stranger.PutAsJsonAsync(path, edit), HttpStatusCode.Forbidden);
        await AssertProblem(await stranger.DeleteAsync(path), HttpStatusCode.Forbidden);
        Assert.Equal("Книга", Assert.Single(await ReadAsync(owner)).Title);

        Assert.Equal(HttpStatusCode.OK, (await owner.PutAsJsonAsync(path, edit)).StatusCode);
        var updated = Assert.Single(await ReadAsync(owner));
        Assert.Equal(edit.title, updated.Title);
        Assert.Equal(edit.price, updated.Price);
        Assert.Equal(HttpStatusCode.NoContent, (await owner.DeleteAsync(path)).StatusCode);
        Assert.Empty(await ReadAsync(owner));
    }

    [Fact]
    public async Task Friendship_GrantsAccessOnlyWhileAccepted()
    {
        using var alice = api.Client();
        using var bob = api.Client();
        var aliceId = await SignInAsync(alice, "alice");
        var bobId = await SignInAsync(bob, "bobby");
        var wish = await CreateWishAsync(bob);
        var list = $"/api/users/{bobId}/wishes";
        const string requests = "/api/friends/requests";
        await AssertProblem(await alice.GetAsync(list), HttpStatusCode.Forbidden);

        var request = await SendAsync(alice, bobId);
        var incoming = await bob.GetFromJsonAsync<JsonElement>(requests);
        Assert.Equal(request, incoming.GetProperty("incoming")[0].GetProperty("id").GetGuid());
        var outgoing = await alice.GetFromJsonAsync<JsonElement>(requests);
        Assert.Equal(request, outgoing.GetProperty("outgoing")[0].GetProperty("id").GetGuid());
        await AssertProblem(await alice.GetAsync(list), HttpStatusCode.Forbidden);
        Assert.Equal(HttpStatusCode.NoContent, (await bob.PostAsync($"{requests}/{request}/decline", null)).StatusCode);
        await AssertProblem(await alice.GetAsync(list), HttpStatusCode.Forbidden);

        var retry = await SendAsync(alice, bobId);
        Assert.Equal(request, retry);
        Assert.Equal(HttpStatusCode.NoContent, (await bob.PostAsync($"{requests}/{retry}/accept", null)).StatusCode);
        Assert.Equal(wish.Id, Assert.Single(await ReadAsync(alice, list)).Id);
        Assert.Equal(HttpStatusCode.NoContent, (await bob.DeleteAsync($"/api/friends/{aliceId}")).StatusCode);
        await AssertProblem(await alice.GetAsync(list), HttpStatusCode.Forbidden);
    }

    private static async Task<Guid> SendAsync(HttpClient client, Guid to)
    {
        using var response = await client.PostAsync($"/api/friends/requests/{to}", null);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var request = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Pending", request.GetProperty("status").GetString());
        return request.GetProperty("id").GetGuid();
    }

    private static async Task<WishResponse> CreateWishAsync(HttpClient client)
    {
        using var response = await client.PostAsJsonAsync("/api/wishes", new { title = "Книга" });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<WishResponse>())!;
    }

    private static async Task<WishResponse[]> ReadAsync(HttpClient client, string path = "/api/wishes")
        => (await client.GetFromJsonAsync<WishResponse[]>(path))!;

    private static async Task AssertProblem(HttpResponseMessage response, HttpStatusCode expected)
    {
        using (response)
        {
            Assert.Equal(expected, response.StatusCode);
            Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
            var error = await response.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal((int)expected, error.GetProperty("status").GetInt32());
            Assert.False(string.IsNullOrWhiteSpace(error.GetProperty("detail").GetString()));
        }
    }
}
