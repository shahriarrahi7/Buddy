@echo off
echo =========================================================
echo Publishing Buddy Application for Production Deployment...
echo =========================================================
dotnet publish Buddy.csproj -c Release -o ./publish
echo.
echo Production build successfully generated in ./publish folder!
echo You can host this in IIS, Windows Service, Docker, or Cloud.
pause
