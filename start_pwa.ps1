param(
  [int]$Port = 8765,
  [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$prefix = "http://localhost:$Port/"

$mimeTypes = @{
  '.html'        = 'text/html; charset=utf-8'
  '.js'          = 'application/javascript; charset=utf-8'
  '.css'         = 'text/css; charset=utf-8'
  '.json'        = 'application/json; charset=utf-8'
  '.webmanifest' = 'application/manifest+json; charset=utf-8'
  '.woff2'       = 'font/woff2'
  '.png'         = 'image/png'
  '.jpg'         = 'image/jpeg'
  '.jpeg'        = 'image/jpeg'
  '.svg'         = 'image/svg+xml'
  '.ico'         = 'image/x-icon'
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($prefix)

try {
  $listener.Start()
} catch {
  # Likely already running on this port — just open the browser
  if (-not $NoBrowser) {
    Start-Process "${prefix}index.html"
  }
  exit 0
}

Write-Host "Fritech PDF Tool v2 PWA server running at $prefix" -ForegroundColor Green
Write-Host "Press Ctrl+C or close this window to stop." -ForegroundColor DarkGray

if (-not $NoBrowser) {
  Start-Process "${prefix}index.html"
}

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $reqPath = $ctx.Request.Url.AbsolutePath
    if ([string]::IsNullOrWhiteSpace($reqPath) -or $reqPath -eq '/') {
      $reqPath = '/index.html'
    }
    $relPath = [Uri]::UnescapeDataString($reqPath.TrimStart('/')).Replace('/', '\')
    $fullPath = [System.IO.Path]::GetFullPath((Join-Path $root $relPath))

    if (-not $fullPath.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $fullPath -PathType Leaf)) {
      $ctx.Response.StatusCode = 404
      $bytes = [System.Text.Encoding]::UTF8.GetBytes("Not Found")
      $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
      $ctx.Response.Close()
      continue
    }

    $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
    $ctx.Response.ContentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { 'application/octet-stream' }
    $ctx.Response.AddHeader('Cache-Control', 'no-cache')
    $data = [System.IO.File]::ReadAllBytes($fullPath)
    $ctx.Response.ContentLength64 = $data.Length
    $ctx.Response.OutputStream.Write($data, 0, $data.Length)
    $ctx.Response.Close()
  }
} finally {
  $listener.Stop()
}
