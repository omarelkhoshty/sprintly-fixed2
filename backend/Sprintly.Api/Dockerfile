# Builds the Sprintly API into a container. Render builds this automatically from GitHub.

# 1) Build
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY Sprintly.Api.csproj .
RUN dotnet restore
COPY . .
RUN dotnet publish -c Release -o /app --no-restore

# 2) Run
FROM mcr.microsoft.com/dotnet/aspnet:8.0
WORKDIR /app
COPY --from=build /app .
# Render sets PORT (and ConnectionStrings__Supabase); 8080 is the fallback when running the container yourself.
ENV PORT=8080
EXPOSE 8080
ENTRYPOINT ["dotnet", "Sprintly.Api.dll"]
