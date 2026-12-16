# Rebuild the multi-size icon with Windows' own GDI+ renderer.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
function New-TracePen([string]$color,[float]$width,[int]$alpha=255) {
    $c = [System.Drawing.Color]::FromArgb($alpha,[System.Drawing.ColorTranslator]::FromHtml($color))
    $pen = [System.Drawing.Pen]::new($c,$width)
    $pen.StartCap = $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    return $pen
}
function New-IconFrame([int]$size) {
    $bitmap = [System.Drawing.Bitmap]::new(1024,1024)
    $g = [System.Drawing.Graphics]::FromImage($bitmap)
    $g.ScaleTransform(4,4)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $small = $size -le 32
    $tile = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $tile.AddArc(3,3,104,104,180,90)
    $tile.AddArc(149,3,104,104,270,90)
    $tile.AddArc(149,149,104,104,0,90)
    $tile.AddArc(3,149,104,104,90,90)
    $tile.CloseFigure()
    $navy = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
        [System.Drawing.Rectangle]::new(0,0,256,256),
        [System.Drawing.Color]::FromArgb(30,49,77),
        [System.Drawing.Color]::FromArgb(8,16,30),60.0)
    $g.FillPath($navy,$tile)
    $edge = New-TracePen '#8AADDA' 2.5 89
    $g.DrawPath($edge,$tile)
    $thin = if ($small) { 11 } else { 6 }
    $bold = if ($small) { 19 } else { 14 }
    $orbitA = New-TracePen '#78AEFF' $thin
    $orbitB = New-TracePen '#64EBD4' $thin
    $beam = New-TracePen '#E6F4FF' ($thin*0.8)
    $gold = New-TracePen '#FFCC5C' $bold
    $shadow = New-TracePen '#0D1B30' ($bold+7)
    $trace = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $trace.AddBezier(35,156,66,210,116,232,176,199)
    $trace.AddBezier(176,199,245,161,228,47,181,47)
    $trace.AddBezier(181,47,138,47,133,114,187,129)
    $r1 = [float][Math]::Sqrt(52*52 + 43*43)
    $r2 = [float][Math]::Sqrt(34*34 + 29*29)
    $g.DrawEllipse($orbitA,(101-$r1),(115-$r1),(2*$r1),(2*$r1))
    $g.DrawEllipse($orbitB,(153-$r2),(158-$r2),(2*$r2),(2*$r2))
    $g.DrawLine($beam,101,115,153,158)
    $g.DrawLine($beam,153,158,187,129)
    $g.FillEllipse($beam.Brush,93,107,16,16)
    $g.FillEllipse($beam.Brush,146,151,14,14)
    $g.DrawPath($shadow,$trace)
    $g.DrawPath($gold,$trace)
    $g.FillEllipse($gold.Brush,173,115,28,28)
    $g.FillEllipse([System.Drawing.Brushes]::White,179,121,16,16)
    foreach($obj in @($edge,$tile,$navy,$orbitA,$orbitB,$beam,$gold,$trace,$shadow,$g)){ $obj.Dispose() }
    $frame = [System.Drawing.Bitmap]::new($size,$size)
    $out = [System.Drawing.Graphics]::FromImage($frame)
    $out.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $out.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
    $out.DrawImage($bitmap,0,0,$size,$size)
    $out.Dispose()
    $bitmap.Dispose()
    return $frame
}

$sizes = @(16,24,32,48,64,128,256)
$blocks = @()
foreach ($size in $sizes) {
    $frame = New-IconFrame $size
    $stream = [System.IO.MemoryStream]::new()
    $frame.Save($stream,[System.Drawing.Imaging.ImageFormat]::Png)
    $blocks += ,$stream.ToArray()
    $stream.Dispose()
    $frame.Dispose()
}
[System.IO.File]::WriteAllBytes((Join-Path $PSScriptRoot 'icon-preview.png'),$blocks[-1])
# ICONDIR and its directory entries. A zero dimension stands for 256.
$stream = [System.IO.MemoryStream]::new()
$writer = [System.IO.BinaryWriter]::new($stream)
$writer.Write([uint16]0)
$writer.Write([uint16]1)
$writer.Write([uint16]$sizes.Count)
$offset = 6 + 16*$sizes.Count
for($i=0; $i -lt $sizes.Count; $i++) {
    $side = [byte]($sizes[$i] % 256)
    $writer.Write($side)
    $writer.Write($side)
    $writer.Write([uint16]0)
    $writer.Write([uint16]1)
    $writer.Write([uint16]32)
    $writer.Write([uint32]$blocks[$i].Length)
    $writer.Write([uint32]$offset)
    $offset += $blocks[$i].Length
}
foreach ($block in $blocks) { $writer.Write([byte[]]$block) }
$writer.Flush()
[System.IO.File]::WriteAllBytes((Join-Path $PSScriptRoot 'app.ico'),$stream.ToArray())
$writer.Dispose()
$stream.Dispose()
