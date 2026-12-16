using FriendWish.Api.Auth;
using FriendWish.Core.Common;
using FriendWish.Core.Interfaces.Auth;
using FriendWish.Core.Interfaces.Repositories;
using FriendWish.Core.Models;
using FriendWish.Core.Services;
using Moq;

namespace FriendWish.Tests.Unit;

[Trait("Category", "Unit")]
public class AuthTests
{
    private const string Password = "Example123";
    private const string Email = "anna@example.test";
    private readonly Mock<IUserRepository> users = new();
    private readonly Mock<IJwtProvider> jwt = new();
    private readonly PasswordHasher hasher = new();
    private AuthService Service => new(users.Object, hasher, jwt.Object);

    [Fact]
    public void Hash_UsesRandomSaltAndChecksPassword()
    {
        var hash = hasher.Hash(Password);
        Assert.NotEqual(Password, hash);
        Assert.NotEqual(hash, hasher.Hash(Password));
        Assert.True(hasher.Verify(Password, hash));
        Assert.False(hasher.Verify("wrong", hash));
    }

    [Fact]
    public void Verify_RejectsDamagedHash()
    {
        var parts = hasher.Hash(Password).Split('$');
        parts[3] = string.Empty;
        Assert.False(hasher.Verify(Password, string.Join('$', parts)));
    }

    [Fact]
    public async Task Register_NormalizesAndStoresHash()
    {
        var user = await Service.RegisterAsync("Анна", "Anna", " Anna@Example.test ", Password);
        Assert.Equal(Email, user.Email);
        Assert.Equal("anna", user.UserName);
        Assert.True(hasher.Verify(Password, user.PasswordHash));
        users.Verify(x => x.AddAsync(user, default), Times.Once);
    }

    [Theory]
    [InlineData("", "anna", Email, Password)]
    [InlineData("Анна", "bad name", Email, Password)]
    [InlineData("Анна", "anna", "invalid", Password)]
    [InlineData("Анна", "anna", Email, "1234567")]
    public async Task Register_RejectsInvalidInput(string name, string login, string email, string password)
    {
        await Assert.ThrowsAsync<DomainException>(() => Service.RegisterAsync(name, login, email, password));
        users.Verify(x => x.AddAsync(It.IsAny<User>(), default), Times.Never);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Register_RejectsDuplicate(bool duplicateEmail)
    {
        users.Setup(x => x.ExistsByEmailAsync(Email, default)).ReturnsAsync(duplicateEmail);
        users.Setup(x => x.ExistsByUserNameAsync("anna", default)).ReturnsAsync(!duplicateEmail);
        await Assert.ThrowsAsync<ConflictException>(() =>
            Service.RegisterAsync("Анна", "Anna", Email.ToUpperInvariant(), Password));
        users.Verify(x => x.AddAsync(It.IsAny<User>(), default), Times.Never);
    }

    [Fact]
    public async Task Login_IssuesTokenOnlyForActiveUserWithCorrectPassword()
    {
        var user = User.Create("Анна", "anna", Email, hasher.Hash(Password));
        users.Setup(x => x.GetByEmailAsync(Email, default)).ReturnsAsync(user);
        jwt.Setup(x => x.GenerateToken(user)).Returns("token");

        await Assert.ThrowsAsync<InvalidCredentialsException>(() => Service.LoginAsync("other@example.test", Password));
        await Assert.ThrowsAsync<InvalidCredentialsException>(() => Service.LoginAsync(Email, "wrong"));
        Assert.Equal("token", await Service.LoginAsync(Email.ToUpperInvariant(), Password));
        user.Block();
        await Assert.ThrowsAsync<ForbiddenException>(() => Service.LoginAsync(Email, Password));
        jwt.Verify(x => x.GenerateToken(user), Times.Once);
    }
}
