# .NET API: ürün verisi, CSV içe aktarma, HTML/JSON-LD pasaport ve QR
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /app
COPY src/MiniDpp.Api/MiniDpp.Api.csproj src/MiniDpp.Api/
RUN dotnet restore src/MiniDpp.Api/MiniDpp.Api.csproj
COPY src/ src/
RUN dotnet publish src/MiniDpp.Api -c Release -o /out --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:9.0
WORKDIR /app
COPY --from=build /out ./
# SQLite dosyası kalıcı volume'da tutulur
ENV ConnectionStrings__Dpp="Data Source=/data/dpp.db" \
    ASPNETCORE_URLS=http://+:8080
VOLUME /data
EXPOSE 8080
ENTRYPOINT ["dotnet", "MiniDpp.Api.dll"]
