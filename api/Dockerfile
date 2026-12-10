# Build context is api/:  docker build -t ptb-api ./api

# Build stage: full SDK.
# global.json (10.0.201, latestFeature) is outside the build context; the 10.0 tag satisfies it.
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Project file first, so the restore layer is cached until packages change.
COPY ParkTheBus.Api/ParkTheBus.Api.csproj ParkTheBus.Api/
RUN dotnet restore ParkTheBus.Api/ParkTheBus.Api.csproj

COPY ParkTheBus.Api/ ParkTheBus.Api/
RUN dotnet publish ParkTheBus.Api/ParkTheBus.Api.csproj -c Release -o /app --no-restore

# Runtime stage: ASP.NET runtime only. Listens on port 8080.
FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app .

# Non-root user that ships with the .NET images.
USER app

ENTRYPOINT ["dotnet", "ParkTheBus.Api.dll"]
