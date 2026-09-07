param(
  [string[]]$Asset = @('ashtray', 'brass', 'lighter1', 'lighter2', 'lighter3', 'lighter4', 'engraved'),
  [ValidateRange(256, 2048)][int]$TextureSize = 512,
  [ValidateRange(1, 100)][int]$TextureQuality = 86
)

$ErrorActionPreference = 'Stop'

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$tempRoot = [IO.Path]::GetTempPath()
$work = Join-Path $tempRoot ('smoke-miniprogram-models-' + [Guid]::NewGuid().ToString('N'))
$cli = '@gltf-transform/cli@4.5.0'

# Each runtime GLB lives in its own <=2 MB Mini Program package.  Ratios are
# starting points, not triangle counts: the build prints the final inspect data
# so regressions can be checked against the intended ~50k-triangle budget.
$definitions = @{
  ashtray = @{ Source = 'glb\ashtray.glb'; Output = 'miniprogram\pkg-ritual\assets\ashtray.glb'; Ratio = '0.10'; PreserveDataMaps = $false }
  brass = @{ Source = 'glb\lighter.glb'; Output = 'miniprogram\pkg-model-brass\assets\lighter.glb'; Ratio = '0.08'; PreserveDataMaps = $true }
  lighter1 = @{ Source = 'glb\星盘合金-5w.glb'; Output = 'miniprogram\pkg-model-lighter1\assets\lighter.glb'; PreserveDataMaps = $true }
  lighter2 = @{ Source = 'glb\lighter6-5w.glb'; Output = 'miniprogram\pkg-model-lighter2\assets\lighter.glb'; PreserveDataMaps = $true }
  lighter3 = @{ Source = 'glb\lighter5-5w.glb'; Output = 'miniprogram\pkg-model-lighter3\assets\lighter.glb'; PreserveDataMaps = $true }
  lighter4 = @{ Source = 'glb\铜芯旧火-5w.glb'; Output = 'miniprogram\pkg-model-lighter4\assets\lighter.glb'; PreserveDataMaps = $true }
  engraved = @{ Source = 'glb\雕花款-5w.glb'; Output = 'miniprogram\pkg-model-engraved\assets\lighter.glb'; PreserveDataMaps = $true }
}

function Invoke-GltfTransform([string[]]$Arguments, [string]$Failure) {
  & npx -y $cli @Arguments
  if ($LASTEXITCODE -ne 0) { throw $Failure }
}

New-Item -ItemType Directory -Path $work | Out-Null
try {
  foreach ($name in $Asset) {
    if (-not $definitions.ContainsKey($name)) {
      throw "Unknown asset '$name'. Choose from: $($definitions.Keys -join ', ')"
    }

    $definition = $definitions[$name]
    $source = Join-Path $repoRoot $definition.Source
    $output = Join-Path $repoRoot $definition.Output
    if (-not (Test-Path -LiteralPath $source -PathType Leaf)) {
      throw "Missing source model: $source"
    }

    $assetWork = Join-Path $work $name
    New-Item -ItemType Directory -Path $assetWork | Out-Null
    $welded = Join-Path $assetWork 'welded.glb'
    $simplified = Join-Path $assetWork 'simplified.glb'
    $quantized = Join-Path $assetWork 'quantized.glb'
    $resized = Join-Path $assetWork 'resized.glb'
    $runtime = Join-Path $assetWork 'runtime.glb'

    Write-Output "Building $name from $($definition.Source)"
    Invoke-GltfTransform -Arguments @('weld', $source, $welded) -Failure "glTF weld failed: $name"
    $geometryInput = $welded
    if ($definition.Ratio) {
      Invoke-GltfTransform -Arguments @('simplify', $welded, $simplified, '--ratio', $definition.Ratio, '--error', '0.0015', '--lock-border', 'true') -Failure "glTF simplify failed: $name"
      $geometryInput = $simplified
    }
    Invoke-GltfTransform -Arguments @('quantize', $geometryInput, $quantized, '--quantize-position', '14', '--quantize-normal', '10', '--quantize-texcoord', '12') -Failure "glTF quantize failed: $name"
    Invoke-GltfTransform -Arguments @('resize', $quantized, $resized, '--width', "$TextureSize", '--height', "$TextureSize") -Failure "glTF texture resize failed: $name"
    $textureSlots = if ($definition.PreserveDataMaps) { 'baseColorTexture' } else { '*' }
    Invoke-GltfTransform -Arguments @('jpeg', $resized, $runtime, '--quality', "$TextureQuality", '--formats', '*', '--slots', $textureSlots) -Failure "glTF JPEG conversion failed: $name"

    $runtimeInfo = Get-Item -LiteralPath $runtime
    if ($runtimeInfo.Length -gt 1900000) {
      throw "Runtime model exceeds the 1.9 MB package budget: $name ($($runtimeInfo.Length) bytes)"
    }
    $outputDir = Split-Path -Parent $output
    New-Item -ItemType Directory -Force -Path $outputDir | Out-Null
    Copy-Item -LiteralPath $runtime -Destination $output -Force
    Invoke-GltfTransform -Arguments @('inspect', $output, '--format', 'csv') -Failure "glTF inspect failed: $name"
    Get-Item -LiteralPath $output | Select-Object FullName, Length
  }
} finally {
  if (Test-Path -LiteralPath $work) {
    $resolvedWork = (Resolve-Path -LiteralPath $work).Path
    $resolvedTemp = (Resolve-Path -LiteralPath $tempRoot).Path
    if ($resolvedWork.StartsWith($resolvedTemp, [StringComparison]::OrdinalIgnoreCase) -and
        (Split-Path $resolvedWork -Leaf).StartsWith('smoke-miniprogram-models-')) {
      Remove-Item -LiteralPath $resolvedWork -Recurse -Force
    }
  }
}
