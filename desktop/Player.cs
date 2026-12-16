using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("圆上圆 · 傅里叶绘图仪")]
[assembly: AssemblyProduct("傅里叶绘图仪")]
[assembly: AssemblyDescription("导入 SVG，计算复数傅里叶系数，播放旋转向量合成动画")]
[assembly: AssemblyVersion("1.2.0.0")]
[assembly: AssemblyFileVersion("1.2.0.0")]

internal static class Program
{
    internal static readonly string Cache = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FourierLab");

    [STAThread]
    static void Main(string[] args)
    {
        AppDomain.CurrentDomain.AssemblyResolve += ResolveWebView;
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try
        {
            Directory.CreateDirectory(Cache);
            Run(args.Length > 0 ? args[0] : null);
        }
        catch (Exception ex) { StartupFailure(ex); }
    }

    // Keep the two managed assemblies and the whole page inside the executable.
    static Assembly ResolveWebView(object sender, ResolveEventArgs args)
    {
        string name = new AssemblyName(args.Name).Name;
        if (name != "Microsoft.Web.WebView2.Core" && name != "Microsoft.Web.WebView2.WinForms") return null;
        return Assembly.Load(Resource(name + ".dll"));
    }

    internal static byte[] Resource(string name)
    {
        using (Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using (var bytes = new MemoryStream())
        {
            if (stream == null) throw new FileNotFoundException(name);
            stream.CopyTo(bytes);
            return bytes.ToArray();
        }
    }

    static string Digest(byte[] bytes)
    {
        using (var sha = SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-", "");
    }

    internal static string LoaderFolder()
    {
        byte[] data = Resource("WebView2Loader.dll");
        string hash = Digest(data);
        string dir = Path.Combine(Cache, "runtime", hash.Substring(0, 16));
        Directory.CreateDirectory(dir);
        string dest = Path.Combine(dir, "WebView2Loader.dll");
        if (!File.Exists(dest))
        {
            string tmp = Path.Combine(dir, Path.GetRandomFileName());
            File.WriteAllBytes(tmp, data);
            try { File.Move(tmp, dest); }
            catch (IOException) { if (!File.Exists(dest)) throw; }
            finally { if (File.Exists(tmp)) File.Delete(tmp); }
        }
        if (Digest(File.ReadAllBytes(dest)) != hash) throw new InvalidDataException("本地 WebView2 加载组件校验失败。");
        return dir;
    }

    static void Run(string input) { Application.Run(new Player(input)); }

    internal static void StartupFailure(Exception ex)
    {
#if CHECK
        File.WriteAllText(Path.Combine(Cache, "check.txt"), "FAIL " + ex);
        Environment.ExitCode = 1;
#else
        // A machine without a functional WebView2 Runtime can still open the embedded offline version.
        try
        {
            string dir = Path.Combine(Cache, "offline");
            Directory.CreateDirectory(dir);
            string path = Path.Combine(dir, "傅里叶绘图仪.html");
            File.WriteAllBytes(path, Resource("index.html"));
            Process.Start(new ProcessStartInfo(path) { UseShellExecute = true });
        }
        catch
        {
            MessageBox.Show("无法启动绘图窗口。请检查 Microsoft Edge WebView2 运行时，或双击同目录的 HTML 文件。\r\n" + ex.Message,
                "傅里叶绘图仪", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }
#endif
    }
}

internal sealed partial class Player : Form
{
    const string Home = "https://fourier.localhost/";
    readonly WebView2 view = new WebView2();
    readonly string input;
    bool inFullscreen;
    Rectangle previousBounds;
    FormWindowState previousState;
    Label waiting;
    CoreWebView2 Core { get { return view.CoreWebView2; } }

    [DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(IntPtr hwnd, int key, ref int value, int size);

    internal Player(string file)
    {
        input = file;
        Text = "圆上圆 · 傅里叶绘图仪";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = Color.FromArgb(12, 15, 20);
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(550, 440);
        AutoScaleMode = AutoScaleMode.None;
        Rectangle work = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(Math.Min(1460, work.Width), Math.Min(960, work.Height));
        WindowState = FormWindowState.Maximized;
#if CHECK
        ShowInTaskbar = false;
        Opacity = 0;
        WindowState = FormWindowState.Normal;
#endif
        waiting = new Label {
            Text = "正在加载傅里叶绘图仪…", Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter,
            ForeColor = Color.FromArgb(255, 205, 98), Font = new Font("Microsoft YaHei UI", 12)
        };
        view.Dock = DockStyle.Fill;
        view.DefaultBackgroundColor = BackColor;
        Controls.Add(view);
        Controls.Add(waiting);
        waiting.BringToFront();
        Shown += Initialize;
    }

    async void Initialize(object sender, EventArgs args)
    {
        try
        {
            int dark = 1;
            DwmSetWindowAttribute(Handle, 20, ref dark, sizeof(int));
            CoreWebView2Environment.SetLoaderDllFolderPath(Program.LoaderFolder());
            string profile = Path.Combine(Program.Cache, "WebView");
#if CHECK
            profile = Path.Combine(Program.Cache, "CheckWebView");
#endif
            var env = await CoreWebView2Environment.CreateAsync(null, profile);
            if (IsDisposed) return;
            await view.EnsureCoreWebView2Async(env);
            if (IsDisposed) return;
            view.AllowExternalDrop = true;
            Core.Settings.AreDefaultContextMenusEnabled = false;
            Core.Settings.IsStatusBarEnabled = false;
            Core.Settings.AreDevToolsEnabled = false;
            Core.Settings.IsZoomControlEnabled = false;
            Core.Settings.IsWebMessageEnabled = true;
            Core.Settings.AreHostObjectsAllowed = false;
            Core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            Core.Settings.IsPinchZoomEnabled = false;
            Core.Settings.IsSwipeNavigationEnabled = false;
            Core.Settings.IsPasswordAutosaveEnabled = false;
            Core.Settings.IsGeneralAutofillEnabled = false;
            // The only page is served from the local process. No HTTP server.
            byte[] html = Program.Resource("index.html");
            Core.AddWebResourceRequestedFilter(Home + "*", CoreWebView2WebResourceContext.All);
            Core.WebResourceRequested += delegate(object _, CoreWebView2WebResourceRequestedEventArgs e) {
                if (e.Request.Uri == Home) {
                    e.Response = env.CreateWebResourceResponse(new MemoryStream(html, false), 200, "OK",
                        "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\n");
                } else {
                    e.Response = env.CreateWebResourceResponse(null, 404, "Not Found", "");
                }
            };
            Core.NewWindowRequested += delegate(object _, CoreWebView2NewWindowRequestedEventArgs e) { e.Handled = true; };
            Core.NavigationStarting += delegate(object _, CoreWebView2NavigationStartingEventArgs e) {
                if (e.Uri != Home) e.Cancel = true;
            };
            Core.PermissionRequested += delegate(object _, CoreWebView2PermissionRequestedEventArgs e) {
                e.State = CoreWebView2PermissionState.Deny;
            };
            Core.WebMessageReceived += SaveExport;
            Core.ContainsFullScreenElementChanged += delegate { Fullscreen(Core.ContainsFullScreenElement); };
            Core.NavigationCompleted += Ready;
            Core.Navigate(Home);
        }
        catch (Exception ex) { Fail(ex); }
    }

    async void Ready(object sender, CoreWebView2NavigationCompletedEventArgs args)
    {
        if (IsDisposed || waiting == null) return;
        try
        {
            if (!args.IsSuccess) throw new InvalidOperationException(args.WebErrorStatus.ToString());
            string loaded = await Core.ExecuteScriptAsync("Boolean(typeof current === 'function' && current() && screenEl.width)");
            if (loaded != "true") throw new InvalidOperationException("图形未能初始化。");
            if (!String.IsNullOrEmpty(input)) await OpenSvg(input);
            if (IsDisposed) return;
            waiting.Dispose();
            waiting = null;
#if CHECK
            await Verify();
            Close();
#else
            view.Focus();
#endif
        }
        catch (Exception ex) { Fail(ex); }
    }

    void Fail(Exception ex)
    {
        if (IsDisposed) return;
        Program.StartupFailure(ex);
        Close();
    }

    // A file dropped on the .exe is passed to the same inert XML parser as a file selected in the UI.
    async Task OpenSvg(string arg)
    {
        byte[] data = null;
        string name = null;
        try
        {
            var file = new FileInfo(arg);
            if (!file.Extension.Equals(".svg", StringComparison.OrdinalIgnoreCase) || !file.Exists) throw new IOException();
            if (file.Length > 8 * 1024 * 1024) throw new IOException();
            data = File.ReadAllBytes(file.FullName);
            name = file.Name;
        }
        catch (Exception) { data = null; }
        if (data == null)
        {
            await Core.ExecuteScriptAsync("message('请选择不超过 8 MiB 的本机 SVG 文件。')");
            return;
        }
        string b64 = Convert.ToBase64String(data);
        string fileName = Convert.ToBase64String(Encoding.UTF8.GetBytes(name));
        string code = "(()=>{const decode=x=>new TextDecoder().decode(Uint8Array.from(atob(x),v=>v.charCodeAt(0)));"
            + "loadShape({icon:'pen',name:decode('" + fileName + "'),text:decode('" + b64 + "')});return s.items.length})()";
        await Core.ExecuteScriptAsync(code);
    }

    void Fullscreen(bool enter)
    {
        if (enter == inFullscreen || IsDisposed) return;
        inFullscreen = enter;
        if (enter)
        {
            previousState = WindowState;
            previousBounds = previousState == FormWindowState.Normal ? Bounds : RestoreBounds;
            var screen = Screen.FromControl(this).Bounds;
            WindowState = FormWindowState.Normal;
            FormBorderStyle = FormBorderStyle.None;
            Bounds = screen;
        }
        else
        {
            FormBorderStyle = FormBorderStyle.Sizable;
            Bounds = previousBounds;
            WindowState = previousState;
        }
    }

    CoreWebView2SharedBuffer pending;
    string destination;

    void ExportFinished(string status)
    {
        if (pending != null) pending.Dispose();
        pending = null;
        destination = null;
        if (!IsDisposed) Core.PostWebMessageAsString(status);
    }

    void SaveExport(object sender, CoreWebView2WebMessageReceivedEventArgs args)
    {
        if (args.Source != Home) return;
        string command = args.TryGetWebMessageAsString();
        // Keep the native file picker outside the WebView callback.
        BeginInvoke(new Action(delegate {
            if (IsDisposed) return;
            try
            {
                if (command == "cancel") { ExportFinished("canceled"); return; }
                if (command == "ready" && pending != null)
                {
                    using (var source = pending.OpenStream())
                    using (var target = File.Create(destination)) source.CopyTo(target);
                    ExportFinished("saved");
                    return;
                }
                string[] parts = command.Split('|');
                ulong size;
                if (pending != null || parts.Length != 3 || parts[0] != "save" ||
                    !UInt64.TryParse(parts[1], out size) || size == 0 || size > 536870912)
                    throw new InvalidDataException();
                string name = Path.GetFileName(parts[2]);
                string ext = Path.GetExtension(name).TrimStart('.').ToLowerInvariant();
                switch (ext)
                {
                    case "csv": case "txt": case "png": case "svg": case "mp4": case "webm": break;
                    default: throw new InvalidDataException();
                }
#if CHECK
                destination = Path.Combine(Program.Cache, "check-export." + ext);
                results.AppendLine("save " + name + " " + size);
#else
                using (var dialog = new SaveFileDialog())
                {
                    dialog.Title = "导出绘图结果";
                    dialog.FileName = name;
                    dialog.DefaultExt = ext;
                    dialog.Filter = ext.ToUpperInvariant() + " 文件 (*." + ext + ")|*." + ext;
                    dialog.AddExtension = true;
                    dialog.OverwritePrompt = true;
                    dialog.RestoreDirectory = true;
                    if (dialog.ShowDialog(this) != DialogResult.OK) { ExportFinished("canceled"); return; }
                    destination = dialog.FileName;
                }
#endif
                pending = Core.Environment.CreateSharedBuffer(size);
                Core.PostSharedBufferToScript(pending, CoreWebView2SharedBufferAccess.ReadWrite, null);
            }
            catch (Exception) { ExportFinished("error"); }
        }));
    }

    protected override void OnFormClosed(FormClosedEventArgs args)
    {
        if (pending != null) pending.Dispose();
        base.OnFormClosed(args);
    }
}
