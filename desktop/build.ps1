param([switch]$Check)
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$homeDir = $PSScriptRoot
$lab = Split-Path $homeDir -Parent
$root = $lab
$cache = Join-Path $env:LOCALAPPDATA 'FourierLab'
$version = '1.0.4370.26'
$pkgRoot = Join-Path $cache "sdk\$version"
New-Item -ItemType Directory -Path $pkgRoot -Force | Out-Null
$package = Join-Path $pkgRoot 'webview2.nupkg'
if (-not (Test-Path -LiteralPath $package)) {
  Invoke-WebRequest -Uri "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -UseBasicParsing -OutFile $package
}
if((Get-FileHash -LiteralPath $package -Algorithm SHA256).Hash -ne '1C0DACAC84B70109B3FD42F90C53A0BA942ABC3A87590D7A4E0CCD86E4A06CF4'){throw 'WebView2 SDK checksum failed.'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead($package)
try {
  foreach ($part in @('lib/net462/Microsoft.Web.WebView2.Core.dll','lib/net462/Microsoft.Web.WebView2.WinForms.dll','runtimes/win-x64/native/WebView2Loader.dll','LICENSE.txt','NOTICE.txt')){
    $target = Join-Path $pkgRoot $part
    New-Item -ItemType Directory -Path (Split-Path $target -Parent) -Force | Out-Null
    [IO.Compression.ZipFileExtensions]::ExtractToFile($zip.GetEntry($part),$target,$true)
  }
} finally { $zip.Dispose() }
$core = Join-Path $pkgRoot 'lib\net462\Microsoft.Web.WebView2.Core.dll'
$forms = Join-Path $pkgRoot 'lib\net462\Microsoft.Web.WebView2.WinForms.dll'
$loader = Join-Path $pkgRoot 'runtimes\win-x64\native\WebView2Loader.dll'
$notices = Join-Path $homeDir 'WebView2-NOTICES.txt'
[IO.File]::WriteAllText($notices,"Microsoft WebView2 SDK $version" + [Environment]::NewLine + [IO.File]::ReadAllText("$pkgRoot\LICENSE.txt") + [Environment]::NewLine + [Environment]::NewLine + [IO.File]::ReadAllText("$pkgRoot\NOTICE.txt"))
& node (Join-Path $lab 'build.cjs')
if ($LASTEXITCODE -ne 0) { throw 'Web build failed.' }
$html = Join-Path $root 'index.html'
$out = Join-Path $root '傅里叶绘图仪.exe'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$opts = @('/nologo','/target:winexe','/optimize+','/platform:x64','/codepage:65001',
  "/win32icon:$homeDir\app.ico","/win32manifest:$homeDir\app.manifest",
  '/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll',"/reference:$core","/reference:$forms",
  "/resource:$core,Microsoft.Web.WebView2.Core.dll","/resource:$forms,Microsoft.Web.WebView2.WinForms.dll",
  "/resource:$loader,WebView2Loader.dll","/resource:$html,index.html","/resource:$notices,Notices")
if ($Check) {
  $out = Join-Path $cache 'PlayerCheck.exe'
  $opts += '/define:CHECK'
  $opts += (Join-Path $homeDir 'PlaybackChecks.cs')
}
& $csc "/out:$out" @opts (Join-Path $homeDir 'Player.cs')
if ($LASTEXITCODE -ne 0) { throw 'Desktop build failed.' }
Write-Output $out
