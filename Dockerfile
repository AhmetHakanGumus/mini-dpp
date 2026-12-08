# 1) React arayüzünü derle (çıktı: src/MiniDpp.Api/wwwroot)
FROM node:20-alpine AS client
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# 2) .NET API'yi yayınla; derlenen arayüz wwwroot içine girer
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS api
WORKDIR /app
COPY src/MiniDpp.Api/MiniDpp.Api.csproj src/MiniDpp.Api/
RUN dotnet restore src/MiniDpp.Api/MiniDpp.Api.csproj
COPY src/ src/
COPY --from=client /app/src/MiniDpp.Api/wwwroot src/MiniDpp.Api/wwwroot
RUN dotnet publish src/MiniDpp.Api -c Release -o /out --no-restore

# 3) Çalışma imajı
FROM mcr.microsoft.com/dotnet/aspnet:9.0
WORKDIR /app
COPY --from=api /out ./
# SQLite dosyası kalıcı volume'da tutulur
ENV ConnectionStrings__Dpp="Data Source=/data/dpp.db" \
    ASPNETCORE_URLS=http://+:8080
VOLUME /data
EXPOSE 8080
ENTRYPOINT ["dotnet", "MiniDpp.Api.dll"]
