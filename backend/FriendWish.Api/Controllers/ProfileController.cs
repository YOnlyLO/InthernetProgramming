using FriendWish.Api.Auth;
using FriendWish.Api.Avatars;
using FriendWish.Api.Dtos.Profile;
using FriendWish.Api.Mappers;
using FriendWish.Core.Common;
using FriendWish.Core.Interfaces.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FriendWish.Api.Controllers;

/// <summary>
/// Профиль текущего пользователя.
/// </summary>
[ApiController]
[Route("api/profile")]
[Authorize]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
public class ProfileController(IUserService userService, AvatarStorage avatars) : ControllerBase
{
    /// <summary>
    /// Возвращает свой профиль.
    /// </summary>
    [HttpGet]
    [ProducesResponseType<ProfileResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ProfileResponse> Get(CancellationToken cancellationToken)
    {
        // Токен может пережить пользователя, например после пересоздания базы.
        var user = await userService.GetByIdAsync(User.GetUserId(), cancellationToken)
            ?? throw new NotFoundException("Пользователь не найден.");

        return user.ToProfileResponse(Request);
    }

    /// <summary>
    /// Меняет имя и аватар.
    /// </summary>
    [HttpPut]
    [ProducesResponseType<ProfileResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ProfileResponse> Update(UpdateProfileRequest request, CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();
        var managedUrl = AvatarStorage.GetManagedUrl(Request, userId, request.AvatarUrl);
        var (user, previousAvatarUrl) = await userService.UpdateProfileAsync(
            userId,
            request.Name,
            managedUrl ?? request.AvatarUrl,
            requireCurrentAvatar: managedUrl is not null,
            cancellationToken: cancellationToken);

        if (previousAvatarUrl != user.AvatarUrl)
            avatars.Delete(userId, previousAvatarUrl);

        return user.ToProfileResponse(Request);
    }

    /// <summary>
    /// Загружает аватар текущего пользователя. Поле file принимает JPEG, PNG или WebP до 5 МиБ.
    /// </summary>
    [HttpPost("avatar")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(AvatarStorage.MaxRequestSize)]
    [ProducesResponseType<ProfileResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status413PayloadTooLarge)]
    public async Task<ProfileResponse> UploadAvatar(IFormFile? file, CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();
        var avatarUrl = await avatars.SaveAsync(userId, file, cancellationToken);
        try
        {
            // После записи файла завершаем смену ссылки даже при отключении клиента.
            cancellationToken.ThrowIfCancellationRequested();
            var (user, previousAvatarUrl) = await userService.UpdateProfileAsync(userId, name: null, avatarUrl);
            avatars.Delete(userId, previousAvatarUrl);
            return user.ToProfileResponse(Request);
        }
        catch (Exception exception) when (exception is DomainException or OperationCanceledException)
        {
            avatars.Delete(userId, avatarUrl);
            throw;
        }
    }

    /// <summary>
    /// Возвращает изображение по ссылке из профиля.
    /// </summary>
    [AllowAnonymous]
    [HttpGet(AvatarStorage.Route + "/{fileName}")]
    [ProducesResponseType<FileStreamResult>(StatusCodes.Status200OK, "image/jpeg", "image/png", "image/webp")]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetAvatar(string fileName, CancellationToken cancellationToken)
    {
        if (!AvatarStorage.TryGetOwner(fileName, out var ownerId))
            return NotFound();

        var user = await userService.GetByIdAsync(ownerId, cancellationToken);
        if (user?.AvatarUrl != $"{AvatarStorage.Route}/{fileName}")
            return NotFound();

        var stream = avatars.OpenRead(fileName);
        if (stream is null)
            return NotFound();

        Response.Headers.CacheControl = "no-cache";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(stream, AvatarStorage.GetContentType(fileName));
    }

    /// <summary>
    /// Меняет пароль. Неверный текущий пароль — 400, а не 401, чтобы клиент не разлогинил пользователя.
    /// </summary>
    [HttpPut("password")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ChangePassword(
        ChangePasswordRequest request,
        CancellationToken cancellationToken)
    {
        await userService.ChangePasswordAsync(
            User.GetUserId(),
            request.CurrentPassword,
            request.NewPassword,
            cancellationToken);

        return NoContent();
    }
}
