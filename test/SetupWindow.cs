// Compile only with the test entry point, never ship in the installer.
// Exercise the actual FormClosing guard without showing a window, installing
// a product, reading a user's preferences or launching the desktop.
using System;
using System.IO;
using System.Text;
using System.Reflection;
using System.Windows.Forms;

internal static class Package
{
    internal const string Version = "0.22.9";
    internal const string ProductCode = "{00000000-0000-0000-0000-000000000000}";
    internal const string MsiHash = "", AppHash = "";
    internal const long MsiBytes = 2L;
    internal const int InstalledMB = 101, DownloadMB = 20;
}

internal static class TestWindow
{
    static void Expect(bool condition, string message)
    {
        if (!condition) throw new Exception(message);
    }

    static Version Parse(string metadata, string local)
    {
        using (MemoryStream stream = new MemoryStream(Encoding.UTF8.GetBytes(metadata)))
            return SetupUpdate.Check(stream, local);
    }

    static void CheckMetadata()
    {
        string prefix = "https://github.com/OopsItsLucy/Kite-Slicer/releases/";
        string digest = new string('b', 64);
        string asset = "{'name':'Kite-Slicer-Windows.exe','state':'uploaded','size':4122,'digest':'sha256:" + digest +
            "','browser_download_url':'" + prefix + "download/v0.22.10/Kite-Slicer-Windows.exe'}";
        string doc = ("{'tag_name':'v0.22.10','html_url':'" + prefix + "tag/v0.22.10','draft':false," +
            "'prerelease':false,'assets':[" + asset + "]}").Replace('\'', '"');
        string current = Package.Version;
        Expect(Parse(doc, current) == new Version(0,22,10), "Numerical comparison");
        Expect(Parse(doc, "0.23.1") == new Version(0,23,1), "Never downgrade");
        Expect(Parse(doc, "0.22.10") == new Version(0,22,10), "Same build");
        foreach (string value in new string[] {
            doc.Replace("v0.22.10","v0.22.10-beta"), doc.Replace("v0.22.10","v0.022.10"),
            doc.Replace("github.com","example.invalid"), doc.Replace("download/v","download/other/v"),
            doc.Replace(digest, "1234"), doc.Replace("uploaded","missing"), doc.Replace("4122", "0"),
            doc.Replace("4122","2147483648"), doc.Replace("false","true"), doc.Replace("draft","other"),
            doc.Replace(".exe",".msi"), doc.Replace("]}", "," + asset.Replace('\'','"') + "]}"),
            new string(' ', 512 * 1024) + doc, "not json", "" })
            Expect(Parse(value, current) == null, "Rejected unusable release");
        string file = Path.Combine(Environment.CurrentDirectory, "workspace.json");
        Expect(SetupUpdate.Enabled(Environment.CurrentDirectory), "New setup");
        File.WriteAllText(file, "{\"config\":{\"autoUpdates\":false},\"queue\":[]}");
        Expect(!SetupUpdate.Enabled(Environment.CurrentDirectory), "Respect opt-out");
        File.WriteAllText(file, "{\"config\":{},\"queue\":[]}");
        Expect(SetupUpdate.Enabled(Environment.CurrentDirectory), "Existing setup");
        Console.WriteLine("OK installer release selection, malformed metadata, offline, opt-out");
    }

    [STAThread]
    static int Main(string[] args)
    {
        try {
            CheckMetadata();
            Application.EnableVisualStyles();
            FieldInfo phase = typeof(SetupWindow).GetField("phase", BindingFlags.NonPublic | BindingFlags.Instance);
            using (SetupWindow window = new SetupWindow()) {
                Expect(window.Handle != IntPtr.Zero && !window.Visible, "Hidden setup handle");
                phase.SetValue(window, Phase.Install);
                window.Close();
                Expect(!window.IsDisposed, "Protected active installation");
                window.FinishAction(false, 0);
                Expect(!window.IsDisposed && window.Result == 0, "Completed install waits for user");
                phase.SetValue(window, Phase.Opening);
                window.FinishAction(true, 32);
                Expect(!window.IsDisposed && window.Result == 32, "Can retry launch");
                phase.SetValue(window, Phase.Opening);
                window.FinishAction(true, 0);
                Expect(window.IsDisposed && window.Result == 0, "Successful launch closes setup");
            }
            Console.WriteLine("OK setup guard, install, failed launch, retry, close after launch");
            if (args.Length == 1 && args[0] == "--live") {
                Version live = SetupUpdate.Latest("0.0.1");
                Expect(live != null && live > new Version(0,0,1), "Public check");
                Console.WriteLine("Latest release from setup " + live);
            }
            return 0;
        }
        catch (Exception ex) { Console.Error.WriteLine(ex.Message); return 1; }
    }
}
