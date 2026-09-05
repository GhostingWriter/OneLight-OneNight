$ErrorActionPreference = 'Stop'

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$source = Join-Path $repoRoot 'lighter.glb'
$output = Join-Path $repoRoot 'miniprogram\pkg-ritual\assets\lighter.glb'
$tempRoot = [IO.Path]::GetTempPath()
$work = Join-Path $tempRoot ('smoke-miniprogram-lighter-' + [Guid]::NewGuid().ToString('N'))

if (-not (Test-Path -LiteralPath $source -PathType Leaf)) {
  throw "Missing source model: $source"
}

New-Item -ItemType Directory -Path $work | Out-Null
try {
  $welded = Join-Path $work 'lighter-welded.glb'
  $simplified = Join-Path $work 'lighter-simplified.glb'
  $resized = Join-Path $work 'lighter-resized.glb'
  $runtime = Join-Path $work 'lighter-runtime.glb'

  npx -y '@gltf-transform/cli@4.5.0' weld $source $welded
  if ($LASTEXITCODE -ne 0) { throw 'glTF weld failed' }
  npx -y '@gltf-transform/cli@4.5.0' simplify $welded $simplified --ratio 0.08 --error 0.0015 --lock-border true
  if ($LASTEXITCODE -ne 0) { throw 'glTF simplify failed' }
  npx -y '@gltf-transform/cli@4.5.0' resize $simplified $resized --width 1024 --height 1024
  if ($LASTEXITCODE -ne 0) { throw 'glTF texture resize failed' }
  npx -y '@gltf-transform/cli@4.5.0' jpeg $resized $runtime --quality 90 --formats '*' --slots '*'
  if ($LASTEXITCODE -ne 0) { throw 'glTF JPEG conversion failed' }

  Copy-Item -LiteralPath $runtime -Destination $output -Force
  Get-Item -LiteralPath $output | Select-Object FullName, Length
} finally {
  if (Test-Path -LiteralPath $work) {
    $resolvedWork = (Resolve-Path -LiteralPath $work).Path
    $resolvedTemp = (Resolve-Path -LiteralPath $tempRoot).Path
    if ($resolvedWork.StartsWith($resolvedTemp, [StringComparison]::OrdinalIgnoreCase) -and
        (Split-Path $resolvedWork -Leaf).StartsWith('smoke-miniprogram-lighter-')) {
      Remove-Item -LiteralPath $resolvedWork -Recurse -Force
    }
  }
}
