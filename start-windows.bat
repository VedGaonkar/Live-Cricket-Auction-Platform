@echo off
title Cricket Auction Platform Server
echo ============================================================
echo   Starting Live Cricket Auction Platform
echo ============================================================
echo.
if not exist "data\auction.db" (
  echo Initializing SQLite database and seeding demo dataset...
  call npx prisma migrate deploy
  call npm run db:seed
)
echo Starting production server on http://localhost:4000 ...
echo Press Ctrl+C to stop the server.
echo.
call npm start
pause
