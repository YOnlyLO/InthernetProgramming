using FriendWish.Core.Enums;
using FriendWish.DataAccess;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;

namespace FriendWish.Tests.E2E;

public class BrowserFixture : ApiFixture
{
    protected override bool Browser => true;

    public string Address => Services.GetRequiredService<IServer>()
        .Features.Get<IServerAddressesFeature>()!.Addresses.Single();

    protected override void Configure(IWebHostBuilder builder)
    {
        builder.ConfigureServices(services => services.AddSingleton<IStartupFilter, AngularFiles>());
    }

    public async Task CreateAdminAsync(HttpClient client, string name)
    {
        var id = await RegisterAsync(client, name);
        await using var scope = Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<FriendWishDbContext>();
        var user = await db.Users.SingleAsync(u => u.Id == id);
        user.Role = UserRole.Admin;
        await db.SaveChangesAsync();
    }

    // Один origin для SPA и API, без отдельного ng serve и фиксированного порта.
    private sealed class AngularFiles(IWebHostEnvironment environment) : IStartupFilter
    {
        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
        {
            var root = Path.GetFullPath("../../frontend/dist/friendwish/browser", environment.ContentRootPath);
            if (!File.Exists(Path.Combine(root, "index.html")))
                throw new InvalidOperationException("Сначала соберите frontend по инструкции backend/README.md.");

            var files = new PhysicalFileProvider(root);
            app.ApplicationServices.GetRequiredService<Microsoft.Extensions.Hosting.IHostApplicationLifetime>()
                .ApplicationStopped.Register(files.Dispose);
            app.Use(async (context, proceed) =>
            {
                var path = context.Request.Path;
                if (!path.StartsWithSegments("/api") && !Path.HasExtension(path.Value))
                    context.Request.Path = "/index.html";
                await proceed();
            });
            app.UseStaticFiles(new StaticFileOptions { FileProvider = files });
            next(app);
        };
    }
}
