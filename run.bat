@echo off
echo ===================================================
echo Ensuring MS SQL LocalDB instance is started...
echo ===================================================
sqllocaldb start MSSQLLocalDB
echo.
echo ===================================================
echo Starting Buddy Social Network on http://127.0.0.1:5188
echo ===================================================
dotnet run --urls "http://127.0.0.1:5188"
pause
