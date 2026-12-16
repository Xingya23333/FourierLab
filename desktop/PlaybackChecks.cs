#if CHECK
using System;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using System.Windows.Forms;

internal sealed partial class Player
{
    readonly StringBuilder results = new StringBuilder();
    async Task<string> RunJs(string script)
    {
        string val = await Core.ExecuteScriptAsync(script);
        results.AppendLine(script + " = " + val);
        return val;
    }
    async Task CheckJs(string test)
    {
        if (await RunJs(test) != "true") throw new Exception(results.ToString());
    }

    async Task Verify()
    {
        try
        {
            await RunJs("[document.hidden,isDesktop,s.t,s.playing,s.items.length,innerWidth,innerHeight,$('videoType').textContent]");
            await CheckJs("Boolean(isDesktop && s.playing && current() && !document.hidden)");
            if (input != null) await CheckJs("s.shape.icon==='pen'");
            await CheckJs("Lesson.stage===0 && Lesson.projection.k===-1 && s.m===65");
            await RunJs("window.beforeAnimation = [s.t, $('stageValue').textContent]");
            await Task.Delay(840);
            await CheckJs("s.t>beforeAnimation[0]+0.004 && $('stageValue').textContent!==beforeAnimation[1]");
            await RunJs("$('play').click();window.beforePause=s.t");
            await Task.Delay(300);
            await CheckJs("!s.playing && s.t===beforePause");
            await RunJs("$('reset').click()");
            await CheckJs("s.playing && s.t<0.12");
            await RunJs("Lesson.go(1,false,0.18);'assembly'");
            await CheckJs("Lesson.attached===2 && $('transfer').width>0 && $('bankCount').textContent.includes('64')");
            await RunJs("Lesson.go(2,true,0.67);window.tip0=$('sum').textContent");
            await Task.Delay(400);
            await CheckJs("s.t>0.67 && $('sum').textContent!==window.tip0");
            await RunJs("play(false);s.t=0.74;draw();'prepared'");
            await Task.Delay(250);
            using(var stream = File.Create(Path.Combine(Program.Cache,"check-canvas.png")))
                await Core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,stream);
            await RunJs("window.checkDrop = new DataTransfer();checkDrop.items.add(new File(['<svg><path d=\"M0 0 L10 0L10 20Z\"/><circle r=\"1\"/></svg>'],'outline.svg',{type:'image/svg+xml'}));window.dispatchEvent(new DragEvent('drop',{dataTransfer:checkDrop}))");
            await Task.Delay(350);
            await CheckJs("s.items.length===2 && s.playing && s.t>0 && s.shape.name==='outline.svg'");
            await RunJs("exportAs('coeff');'csv requested'");
            await CheckExport(".csv",2000,6000);
            if (input == null) {
                await CheckJs("!$('videoExport').hidden");
                await RunJs("loadShape(examples[0]);s.speed=4;$('videoExport').click();'video requested'");
                await Task.Delay(800);
                await CheckJs("$('recording').open && s.t>0");
                await CheckExport(".mp4",12000,16000);
            }
            results.AppendLine("PASS");
            File.WriteAllText(Path.Combine(Program.Cache,"check.txt"), results.ToString());
        }
        catch(Exception ex) { throw new InvalidOperationException(results.ToString(),ex); }
    }

    async Task CheckExport(string extension, int bytes, int timeoutMs)
    {
        string file=Path.Combine(Program.Cache, "check-export"+extension);
        for (int i=0;i<timeoutMs/200;i++)
        {
            await Task.Delay(200);
            FileInfo fi=new FileInfo(file);
            if(fi.Exists && fi.LastWriteTimeUtc>=System.Diagnostics.Process.GetCurrentProcess().StartTime.ToUniversalTime() && fi.Length>bytes){
                results.AppendLine("saved "+extension+" bytes="+fi.Length);
                return;
            }
        }
        await RunJs("[$('recording').open,$('toast').textContent,$('videoType').textContent]");
        throw new IOException("No valid new export " + extension);
    }
}
#endif
