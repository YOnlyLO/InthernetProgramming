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
