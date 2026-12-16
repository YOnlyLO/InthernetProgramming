using Microsoft.Playwright;
using static Microsoft.Playwright.Assertions;

namespace FriendWish.Tests.E2E;

[Trait("Category", "E2E")]
public class FriendshipTests(BrowserFixture api) : IClassFixture<BrowserFixture>
{
    [Fact]
    public async Task FriendCanSeeWishAfterAcceptingRequest()
    {
        using var playwright = await Playwright.CreateAsync();
        await using var browser = await playwright.Chromium.LaunchAsync();
        var owner = await RegisterAndLoginAsync(browser, "alice");
        var friend = await RegisterAndLoginAsync(browser, "boris");

        const string title = "Атлас звёздного неба";
        await owner.GetByRole(AriaRole.Link, new() { Name = "Мои желания" }).ClickAsync();
        await owner.GetByRole(AriaRole.Button, new() { Name = "Добавить желание" }).ClickAsync();
        await owner.GetByLabel("Название").FillAsync(title);
        await owner.GetByRole(AriaRole.Button, new() { Name = "Сохранить" }).ClickAsync();
        await Expect(owner.GetByText(title)).ToBeVisibleAsync();

        await owner.GetByRole(AriaRole.Link, new() { Name = "Друзья", Exact = true }).ClickAsync();
        await owner.GetByRole(AriaRole.Searchbox).FillAsync("boris");
        await owner.GetByRole(AriaRole.Button, new() { Name = "Найти" }).ClickAsync();
        var result = owner.GetByRole(AriaRole.Listitem).Filter(new() { HasText = "@boris" });
        await result.GetByRole(AriaRole.Button, new() { Name = "Добавить в друзья" }).ClickAsync();
        await Expect(owner.GetByText("Ожидает ответа", new() { Exact = true })).ToBeVisibleAsync();

        await friend.GetByRole(AriaRole.Link, new() { Name = "Друзья", Exact = true }).ClickAsync();
        var alice = friend.GetByRole(AriaRole.Listitem).Filter(new() { HasText = "@alice" });
        await alice.GetByRole(AriaRole.Button, new() { Name = "Принять" }).ClickAsync();
        await Expect(alice.GetByRole(AriaRole.Button, new() { Name = "Удалить из друзей" })).ToBeVisibleAsync();
        await alice.GetByRole(AriaRole.Link).ClickAsync();
        await friend.GetByRole(AriaRole.Button, new() { Name = "Посмотреть список желаний" }).ClickAsync();
        await Expect(friend.GetByText(title, new() { Exact = true })).ToBeVisibleAsync();
    }

    private async Task<IPage> RegisterAndLoginAsync(IBrowser browser, string name)
    {
        var page = await browser.NewPageAsync();
        var email = $"{name}@example.test";
        await page.GotoAsync($"{api.Address}/register");
        await page.Locator("input[name=name]").FillAsync(name);
        await page.Locator("input[name=userName]").FillAsync(name);
        await page.Locator("input[name=email]").FillAsync(email);
        await page.Locator("input[name=password]").FillAsync(ApiFixture.Password);
        await page.Locator("input[name=confirmPassword]").FillAsync(ApiFixture.Password);
        await page.GetByRole(AriaRole.Button, new() { Name = "Зарегистрироваться" }).ClickAsync();

        await page.WaitForURLAsync("**/login?registered=1");
        await page.Locator("input[name=email]").FillAsync(email);
        await page.Locator("input[name=password]").FillAsync(ApiFixture.Password);
        await page.GetByRole(AriaRole.Button, new() { Name = "Войти" }).ClickAsync();
        await page.WaitForURLAsync("**/feed");
        return page;
    }
}
