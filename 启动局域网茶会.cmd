@echo off
setlocal
cd /d "%~dp0"
set "TEA_PORT=17836"
set "TEA_NODE=%ProgramFiles%\nodejs\node.exe"
if not exist "%TEA_NODE%" set "TEA_NODE=C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1130-87-0_26.1130.87.0_x64__3k8sg7r9htsxt\dependencies\node\bin\node.exe"
if not exist "%TEA_NODE%" set "TEA_NODE=node.exe"
if /i "%~1"=="--check" (
  "%TEA_NODE%" lan-server.cjs --check
  exit /b
)
"%TEA_NODE%" lan-server.cjs --open
pause
