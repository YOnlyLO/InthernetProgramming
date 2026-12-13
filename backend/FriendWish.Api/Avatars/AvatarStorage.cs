using FriendWish.Core.Common;
using Microsoft.AspNetCore.Http.Extensions;
using SkiaSharp;

namespace FriendWish.Api.Avatars;

public sealed class AvatarStorage
{
    internal const string Route = "/api/avatars";
    internal const long MaxFileSize = 5 * 1024 * 1024;
    internal const long MaxRequestSize = MaxFileSize + 64 * 1024;
    private const int MaxDimension = 4096;
    private const int GuidLength = 32;

    private readonly string directory;
    private readonly ILogger<AvatarStorage> logger;

    public AvatarStorage(IConfiguration configuration, ILogger<AvatarStorage> logger)
    {
        this.logger = logger;
        var path = configuration["Avatars:Directory"]
            ?? Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData, Environment.SpecialFolderOption.DoNotVerify),
                "FriendWish", "Avatars");

        if (!Path.IsPathFullyQualified(path))
            throw new InvalidOperationException("Avatars:Directory должен быть абсолютным путём вне Git-репозитория.");

        directory = Path.GetFullPath(path);
        for (var parent = new DirectoryInfo(directory); parent is not null; parent = parent.Parent)
        {
            var git = Path.Combine(parent.FullName, ".git");
            if (Directory.Exists(git) || File.Exists(git))
                throw new InvalidOperationException("Avatars:Directory должен быть вне Git-репозитория.");
        }
    }

    internal async Task<string> SaveAsync(Guid ownerId, IFormFile? file, CancellationToken cancellationToken)
    {
        if (file is null || file.Length == 0)
            throw new DomainException("Выберите непустой файл аватара.");

        if (file.Length > MaxFileSize)
            throw new DomainException("Размер аватара не должен превышать 5 МиБ.");

        var extension = ValidateImage(file);
        cancellationToken.ThrowIfCancellationRequested();

        var fileName = $"{ownerId:N}-{Guid.NewGuid():N}{extension}";
        Directory.CreateDirectory(directory);

        var path = Path.Combine(directory, fileName);
        var destination = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, useAsync: true);
        try
        {
            await using (destination)
            {
                await file.CopyToAsync(destination, cancellationToken);
            }
        }
        catch
        {
            DeleteFile(fileName);
            throw;
        }

        return $"{Route}/{fileName}";
    }

    internal FileStream? OpenRead(string fileName)
    {
        // Удаление прежнего аватара не прерывает выдачу файла, который уже открыт для чтения.
        try
        {
            return new FileStream(Path.Combine(directory, fileName), FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete);
        }
        catch (FileNotFoundException)
        {
            return null;
        }
        catch (DirectoryNotFoundException)
        {
            return null;
        }
    }

    internal void Delete(Guid ownerId, string? storedUrl)
    {
        if (GetFileName(storedUrl) is { } fileName && TryGetOwner(fileName, out var owner) && owner == ownerId)
            DeleteFile(fileName);
    }

    internal static string? ToPublicUrl(HttpRequest request, string? storedUrl)
    {
        return GetFileName(storedUrl) is { } fileName && TryGetOwner(fileName, out _)
            ? UriHelper.BuildAbsolute(request.Scheme, request.Host, request.PathBase, new PathString(storedUrl))
            : storedUrl;
    }

    internal static string? GetManagedUrl(HttpRequest request, Guid ownerId, string? url)
    {
        var value = url?.Trim();
        var publicBase = UriHelper.BuildAbsolute(request.Scheme, request.Host, request.PathBase).TrimEnd('/');
        if (value?.StartsWith(publicBase + Route + "/", StringComparison.Ordinal) == true)
            value = value[publicBase.Length..];

        return GetFileName(value) is { } fileName && TryGetOwner(fileName, out var owner) && owner == ownerId
            ? value
            : null;
    }

    internal static bool TryGetOwner(string fileName, out Guid ownerId)
    {
        ownerId = default;
        var extensionIndex = 2 * GuidLength + 1;
        if (fileName.Length <= extensionIndex || fileName[GuidLength] != '-')
            return false;

        return GetExtensionContentType(fileName[extensionIndex..]) is not null
            && Guid.TryParseExact(fileName.AsSpan(GuidLength + 1, GuidLength), "N", out _)
            && Guid.TryParseExact(fileName.AsSpan(0, GuidLength), "N", out ownerId);
    }

    internal static string GetContentType(string fileName) => GetExtensionContentType(Path.GetExtension(fileName))!;

    private static string? GetExtensionContentType(string extension) => extension switch
    {
        ".jpg" => "image/jpeg",
        ".png" => "image/png",
        ".webp" => "image/webp",
        _ => null
    };

    private static string? GetFileName(string? url) =>
        url?.StartsWith(Route + "/", StringComparison.Ordinal) == true ? url[(Route.Length + 1)..] : null;

    private static string ValidateImage(IFormFile file)
    {
        using var source = file.OpenReadStream();
        using var codec = SKCodec.Create(source);
        var extension = codec?.EncodedFormat switch
        {
            SKEncodedImageFormat.Jpeg => ".jpg",
            SKEncodedImageFormat.Png => ".png",
            SKEncodedImageFormat.Webp => ".webp",
            _ => null
        };

        if (codec is null || extension is null)
            throw new DomainException("Выберите корректное изображение JPEG, PNG или WebP.");

        var info = codec.Info;
        if (info.Width is <= 0 or > MaxDimension || info.Height is <= 0 or > MaxDimension)
            throw new DomainException("Ширина и высота аватара не должны превышать 4096 пикселей.");

        // Проверяем декодирование пикселей, поскольку заголовок сохраняется и у обрезанного файла.
        using var bitmap = new SKBitmap(info);
        if (codec.GetPixels(info, bitmap.GetPixels()) != SKCodecResult.Success)
            throw new DomainException("Изображение повреждено или загружено не полностью.");

        return extension;
    }

    private void DeleteFile(string fileName)
    {
        try
        {
            File.Delete(Path.Combine(directory, fileName));
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            logger.LogWarning(exception, "Не удалось удалить файл аватара {FileName}.", fileName);
        }
    }
}
