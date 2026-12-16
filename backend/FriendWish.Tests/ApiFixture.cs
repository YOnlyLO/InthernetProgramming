using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using FriendWish.Api.Dtos.Auth;
using System.Text.Json;
using FriendWish.DataAccess;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace FriendWish.Tests;

// Для каждого класса свой сервер и новая БД. Имя из строки подключения не используется для удаления.
public class ApiFixture : IAsyncLifetime
{
    private readonly string database = $"friendwish_test_{Guid.NewGuid():N}";
    private readonly NpgsqlConnectionStringBuilder settings = new(
        Environment.GetEnvironmentVariable("FRIENDWISH_TEST_POSTGRES")
        ?? throw new InvalidOperationException("Задайте FRIENDWISH_TEST_POSTGRES по инструкции backend/README.md."))
    {
        Database = "postgres",
        Pooling = false
    };
    private bool created;
    private WebApplicationFactory<Program>? factory;
    protected IServiceProvider Services => factory!.Services;
    public const string Password = "Example123";

    protected virtual void Configure(IWebHostBuilder builder) { }
    protected virtual bool Browser => false;

    public async Task InitializeAsync()
    {
        await ExecuteAsync($"CREATE DATABASE {database}");
        created = true;
        var connection = new NpgsqlConnectionStringBuilder(settings.ConnectionString) { Database = database };
        factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Testing");
            builder.UseSetting("ConnectionStrings:FriendWish", connection.ConnectionString);
            builder.UseSetting("Jwt:SecretKey", Convert.ToHexString(RandomNumberGenerator.GetBytes(32)));
            Configure(builder);
        });
        if (Browser)
            factory.UseKestrel(options => options.Listen(IPAddress.Loopback, 0));

        await using var scope = Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<FriendWishDbContext>();
        if (db.Database.GetDbConnection().Database != database)
            throw new InvalidOperationException("API не подключён к тестовой БД.");
        // В том числе создаёт уникальный индекс ux_friendships_pair из SQL миграции.
        await db.Database.MigrateAsync();
    }

    private async Task ExecuteAsync(string sql)
    {
        await using var connection = new NpgsqlConnection(settings.ConnectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        await command.ExecuteNonQueryAsync();
    }

    public async Task DisposeAsync()
    {
        try
        {
            if (factory != null)
                await factory.DisposeAsync();
        }
        finally
        {
            if (created)
                await ExecuteAsync($"DROP DATABASE {database} WITH (FORCE)");
        }
    }

    public HttpClient Client() => factory!.CreateClient();

    public static async Task<Guid> RegisterAsync(HttpClient client, string name)
    {
        var request = new RegisterRequest
        {
            Name = name, UserName = name, Email = $"{name}@example.test",
            Password = Password, ConfirmPassword = Password
        };
        using var response = await client.PostAsJsonAsync("/api/auth/register", request);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var profile = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("User", profile.GetProperty("role").GetString());
        return profile.GetProperty("id").GetGuid();
    }

    public static async Task<Guid> SignInAsync(HttpClient client, string name)
    {
        var id = await RegisterAsync(client, name);
        using var response = await client.PostAsJsonAsync("/api/auth/login",
            new { email = $"{name}@example.test", password = Password });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var login = await response.Content.ReadFromJsonAsync<LoginResponse>();
        Assert.False(string.IsNullOrWhiteSpace(login?.AccessToken));
        client.DefaultRequestHeaders.Authorization = new("Bearer", login.AccessToken);
        return id;
    }
}
