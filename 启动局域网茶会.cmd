@echo off
setlocal
cd /d "%~dp0"
set "TEA_PORT=17836"
set "TEA_NODE=%ProgramFiles%\nodejs\node.exe"
if not exist "%TEA_NODE%" for %%I in (node.exe) do set "TEA_NODE=%%~$PATH:I"
if not exist "%TEA_NODE%" set "TEA_NODE=%ProgramFiles%\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1130-87-0_26.1130.87.0_x64__3k8sg7r9htsxt\dependencies\node\bin\node.exe"
if not exist "%TEA_NODE%" (
  echo Node.js 22 or later is required. Check your PATH.
  if /i not "%~1"=="--check" pause
  exit /b 1
)
if /i "%~1"=="--check" (
  "%TEA_NODE%" lan-server.cjs --check
  exit /b
)
"%TEA_NODE%" lan-server.cjs --open
pause
