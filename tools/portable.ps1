# Run with PowerShell 7 after building and checking the fresh example exports.
param([string]$BundleName = 'Stitchback-1.1.1.zip')
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$files = @(
    '打开里针.html'
    '使用说明.txt'
    'LICENSE'
    '示例/晴窗杯垫.stitchback.json'
    '示例/晴窗杯垫-原寸纸样.pdf'
    '示例/晴窗杯垫-裁线单.pdf'
)
if ([IO.Path]::GetFileName($BundleName) -cne $BundleName -or $BundleName -notlike '*.zip') { throw 'Use a file name with a .zip extension.' }
$dest = Join-Path $root $BundleName
if (Test-Path -LiteralPath $dest) { throw 'The output already exists. Choose another destination or archive the previous package first.' }
foreach ($entry in $files) {
    if (-not (Test-Path -LiteralPath (Join-Path $root $entry) -PathType Leaf)) { throw "Missing $entry" }
}
$archive = [IO.Compression.ZipFile]::Open($dest,[IO.Compression.ZipArchiveMode]::Create,[Text.Encoding]::UTF8)
try {
    foreach ($entry in $files) {
        $null = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,(Join-Path $root $entry),$entry,[IO.Compression.CompressionLevel]::Optimal)
    }
} finally {
    $archive.Dispose()
}
$check = Join-Path $root ('.work\便携 解压验证 ' + [DateTime]::Now.ToString('HHmmssfff'))
Expand-Archive -LiteralPath $dest -DestinationPath $check
foreach ($entry in $files) {
    $original = Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $root $entry)
    $copy = Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $check $entry)
    if ($original.Hash -ne $copy.Hash) { throw "Mismatch $entry" }
}
Get-Item -LiteralPath $dest | Select-Object Name, Length
Write-Host "Verified all $($files.Count) files in $check"
$env:APP = Join-Path $check '打开里针.html'
