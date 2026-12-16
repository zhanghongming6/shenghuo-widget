param(
    [Parameter(Mandatory)][string]$Version,
    [Parameter(Mandatory)][string]$DistPath,
    [Parameter(Mandatory)][string]$OutPath
)
$ErrorActionPreference = 'Stop'
if ($Version -notmatch '^(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})$') {
    throw 'Unsupported installer version'
}
if (Test-Path -LiteralPath $OutPath) {
    throw 'Output must be a new, empty staging path'
}
New-Item -ItemType Directory -Path $OutPath | Out-Null
$manifest = [ordered]@{
    version = $Version
    releasedAt = [DateTime]::UtcNow.ToString('o')
    notes = @("Windows widget $Version package. Prepared from a successful GitHub build.")
}
foreach ($kind in @('setup','portable')) {
    $name = "shenghuo-widget-$kind-$Version.exe"
    $src = Join-Path $DistPath $name
    $file = Get-Item -LiteralPath $src
    if ($file.PSIsContainer -or ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
        $file.Length -lt 1MB -or $file.Length -gt 256MB) {
        throw "Unexpected Windows release file: $name"
    }
    $read = [IO.File]::OpenRead($src)
    try {
        if ($read.ReadByte() -ne 77 -or $read.ReadByte() -ne 90) { throw "Missing PE signature in $name" }
    } finally {
        $read.Dispose()
    }
    $dst = Join-Path $OutPath $name
    Copy-Item -LiteralPath $src -Destination $dst
    $manifest["${kind}Url"] = "https://www.cyagent.bond/oil/install/$name"
    $manifest["${kind}Size"] = (Get-Item -LiteralPath $dst).Length
    $manifest["${kind}Sha256"] = (Get-FileHash -LiteralPath $dst -Algorithm SHA256).Hash.ToLowerInvariant()
}
[IO.File]::WriteAllText((Join-Path $OutPath 'version.json'),
    (($manifest | ConvertTo-Json -Depth 4) + [char]10), [Text.UTF8Encoding]::new($false))
