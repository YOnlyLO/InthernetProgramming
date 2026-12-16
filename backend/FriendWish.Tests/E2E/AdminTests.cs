using Microsoft.Playwright;
using static Microsoft.Playwright.Assertions;

namespace FriendWish.Tests.E2E;

[Trait("Category", "E2E")]
public class AdminTests(BrowserFixture api) : IClassFixture<BrowserFixture>
{
    [Fact]
    public async Task Admin_ChangesRoleAndControlsLogin()
    {
        using var client = api.Client();
        await api.CreateAdminAsync(client, "admin");
        await ApiFixture.RegisterAsync(client, "member");

        using var playwright = await Playwright.CreateAsync();
        await using var browser = await playwright.Chromium.LaunchAsync();
        // NewPageAsync создаёт независимый контекст с отдельным localStorage для каждого пользователя.
        var admin = await browser.NewPageAsync();
        var member = await browser.NewPageAsync();
        await LoginAsync(admin, "admin");
        await admin.GetByRole(AriaRole.Link, new() { Name = "Управление" }).ClickAsync();
        var row = admin.GetByRole(AriaRole.Row).Filter(new() { HasText = "member@example.test" });
        await row.GetByRole(AriaRole.Button, new() { Name = "Назначить администратором" }).ClickAsync();
        await Expect(row.GetByRole(AriaRole.Cell, new() { Name = "Администратор", Exact = true })).ToBeVisibleAsync();
        await admin.ReloadAsync();
        await row.GetByRole(AriaRole.Button, new() { Name = "Заблокировать", Exact = true }).ClickAsync();
        await Expect(row.GetByText("Заблокирован", new() { Exact = true })).ToBeVisibleAsync();

        await LoginAsync(member, "member");
        await Expect(member.GetByRole(AriaRole.Alert)).ToContainTextAsync("заблокирована");
        await row.GetByRole(AriaRole.Button, new() { Name = "Разблокировать" }).ClickAsync();
        await Expect(row.GetByText("Активен", new() { Exact = true })).ToBeVisibleAsync();

        await LoginAsync(member, "member");
        await member.GetByRole(AriaRole.Link, new() { Name = "Управление" }).ClickAsync();
        await Expect(member.GetByRole(AriaRole.Row).Filter(new() { HasText = "member@example.test" }))
            .ToContainTextAsync("Ваш аккаунт");
    }

    private async Task LoginAsync(IPage page, string name)
    {
        await page.GotoAsync($"{api.Address}/login");
        await page.Locator("input[name=email]").FillAsync($"{name}@example.test");
        await page.Locator("input[name=password]").FillAsync(ApiFixture.Password);
        await page.GetByRole(AriaRole.Button, new() { Name = "Войти" }).ClickAsync();
    }
}
