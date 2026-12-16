using FriendWish.Core.Common;
using FriendWish.Core.Enums;
using FriendWish.Core.Interfaces.Repositories;
using FriendWish.Core.Models;
using FriendWish.Core.Services;
using Moq;

namespace FriendWish.Tests.Unit;

[Trait("Category", "Unit")]
public class ServiceTests
{
    private readonly Mock<IUserRepository> users = new();
    private readonly Mock<IWishRepository> wishes = new();
    private readonly Mock<IFriendshipRepository> friendships = new();
    private readonly User user = User.Create("Анна", "anna", "anna@example.test", "hash");
    private readonly Guid other = Guid.NewGuid();

    public ServiceTests()
    {
        users.Setup(x => x.GetByIdAsync(user.Id, default)).ReturnsAsync(user);
    }

    [Theory]
    [InlineData(" ", 10)]
    [InlineData("Книга", -1)]
    public async Task InvalidWish_IsNotSaved(string title, int price)
    {
        var service = new WishService(wishes.Object, friendships.Object);
        await Assert.ThrowsAsync<DomainException>(() =>
            service.CreateAsync(user.Id, title, null, null, price, null));
        wishes.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task InvalidEdit_PreservesExistingWish()
    {
        var service = new WishService(wishes.Object, friendships.Object);
        var wish = await service.CreateAsync(user.Id, "Книга", null, null, 300m, null);
        wishes.Setup(x => x.GetByIdAsync(wish.Id, default)).ReturnsAsync(wish);
        await Assert.ThrowsAsync<DomainException>(() =>
            service.UpdateAsync(user.Id, wish.Id, "Игра", null, null, 1.234m, null));
        await Assert.ThrowsAsync<DomainException>(() =>
            service.UpdateAsync(user.Id, wish.Id, "Игра", null, "invalid", null, null));
        Assert.Equal("Книга", wish.Title);
        Assert.Equal(300m, wish.Price);
        wishes.Verify(x => x.UpdateAsync(wish, default), Times.Never);
    }

    [Fact]
    public async Task OnlyOwnerCanModifyWish()
    {
        var service = new WishService(wishes.Object, friendships.Object);
        var wish = await service.CreateAsync(user.Id, "Книга", null, null, null, null);
        wishes.Setup(x => x.GetByIdAsync(wish.Id, default)).ReturnsAsync(wish);
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            service.UpdateAsync(other, wish.Id, "Игра", null, null, null, null));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.DeleteAsync(other, wish.Id));
        Assert.Equal("Книга", wish.Title);
        wishes.Verify(x => x.DeleteAsync(wish.Id, default), Times.Never);
    }

    [Fact]
    public async Task OnlyAcceptedFriendCanReadWishes()
    {
        var service = new WishService(wishes.Object, friendships.Object);
        var request = Friendship.Create(other, user.Id);
        friendships.Setup(x => x.GetBetweenAsync(other, user.Id, default)).ReturnsAsync(request);
        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetFriendWishesAsync(other, user.Id));
        wishes.VerifyNoOtherCalls();

        request.Accept(user.Id);
        await service.GetFriendWishesAsync(other, user.Id);
        wishes.Verify(x => x.GetByUserIdAsync(user.Id, default), Times.Once);
    }

    [Fact]
    public async Task Requests_RejectSelfAndDuplicates_AcceptReciprocalRequest()
    {
        var service = new FriendshipService(friendships.Object, users.Object);
        await Assert.ThrowsAsync<DomainException>(() => service.SendRequestAsync(user.Id, user.Id));
        var request = await service.SendRequestAsync(other, user.Id);
        Assert.Equal(FriendshipStatus.Pending, request.Status);
        friendships.Setup(x => x.GetBetweenAsync(other, user.Id, default)).ReturnsAsync(request);
        await Assert.ThrowsAsync<ConflictException>(() => service.SendRequestAsync(other, user.Id));

        var incoming = Friendship.Create(user.Id, other);
        friendships.Setup(x => x.GetBetweenAsync(other, user.Id, default)).ReturnsAsync(incoming);
        Assert.True((await service.SendRequestAsync(other, user.Id)).IsAccepted);
        friendships.Verify(x => x.UpdateAsync(incoming, default), Times.Once);
        await Assert.ThrowsAsync<ConflictException>(() => service.SendRequestAsync(other, user.Id));
    }

    [Fact]
    public async Task Admin_CanChangeRoleAndStatusOfAnotherUser()
    {
        var service = new AdminService(users.Object);
        await service.ChangeRoleAsync(other, user.Id, UserRole.Admin);
        Assert.True(user.IsAdmin);
        await service.BlockAsync(other, user.Id);
        Assert.True(user.IsBlocked);
        await service.UnblockAsync(other, user.Id);
        Assert.False(user.IsBlocked);
        users.Verify(x => x.UpdateAsync(user, default), Times.Exactly(3));
    }

    [Fact]
    public async Task Admin_CannotBlockOrDemoteSelf()
    {
        var service = new AdminService(users.Object);
        await Assert.ThrowsAsync<DomainException>(() => service.BlockAsync(other, other));
        await Assert.ThrowsAsync<DomainException>(() => service.ChangeRoleAsync(other, other, UserRole.User));
        users.Verify(x => x.UpdateAsync(It.IsAny<User>(), default), Times.Never);
    }
}
