# Build stage
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY ["Buddy.csproj", "./"]
RUN dotnet restore "Buddy.csproj"
COPY . .
RUN dotnet build "Buddy.csproj" -c Release -o /app/build
RUN dotnet publish "Buddy.csproj" -c Release -o /app/publish /p:UseAppHost=false

# Runtime stage
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
EXPOSE 8080
EXPOSE 8081
COPY --from=build /app/publish .
ENTRYPOINT ["dotnet", "Buddy.dll"]
