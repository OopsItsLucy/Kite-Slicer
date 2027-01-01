// Built by windows_setup.py with the Windows .NET Framework compiler.
// The MSI owns registration, shortcuts, upgrades and removal. This wrapper
// does not launch Kite unless the user chooses the launch button.
using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Threading.Tasks;
using System.Windows.Forms;

internal enum Phase { Welcome, Verify, Install, Confirm, Complete, Restart, Error, Opening }

internal static class Setup
{
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("msi.dll", CharSet = CharSet.Unicode)]
    private static extern int MsiQueryProductState(string product);

    internal static bool Installed { get { return MsiQueryProductState(Package.ProductCode) == 5; } }
    private static string Local
    {
        get
        {
            string path = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            if (!Path.IsPathRooted(path) || path.StartsWith(@"\\") || path.Contains("\""))
                throw new UnauthorizedAccessException();
            return path;
        }
    }
    internal static string Folder { get { return Path.Combine(Local, "Programs", "Kite Slicer"); } }
    private static string App { get { return Path.Combine(Folder, "Kite Slicer.exe"); } }

    internal static Stream Resource(string name)
    {
        Stream file = Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
        if (file == null) throw new InvalidDataException();
        return file;
    }

    private static bool Matches(Stream stream, string expected)
    {
        using (SHA256 hash = SHA256.Create())
            return String.Equals(BitConverter.ToString(hash.ComputeHash(stream)).Replace("-", ""),
                                 expected, StringComparison.OrdinalIgnoreCase);
    }

    private static bool Verify(Stream msi)
    {
        return msi.Length == Package.MsiBytes && Matches(msi, Package.MsiHash);
    }

    private static bool Running()
    {
        bool running = false;
        using (Process self = Process.GetCurrentProcess())
            foreach (Process app in Process.GetProcessesByName("Kite Slicer"))
                using (app)
                    if (app.Id != self.Id && app.SessionId == self.SessionId) running = true;
        return running;
    }

    private static void CheckPath(string path)
    {
        if ((Directory.Exists(path) || File.Exists(path)) &&
            (File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
            throw new UnauthorizedAccessException();
    }

    private static void CheckDestination()
    {
        CheckPath(Path.Combine(Local, "Programs"));
        CheckPath(Folder);
        CheckPath(App);
    }

    private static int CheckApplication(bool launch)
    {
        CheckDestination();
        if (!Installed || !File.Exists(App)) return 1603;
        using (FileStream binary = File.OpenRead(App))
        {
            if (!Matches(binary, Package.AppHash)) return 1603;
            if (!launch) return 0;
            if (Running()) return 32;
            using (Process app = Process.Start(new ProcessStartInfo(App) {
                UseShellExecute = false, WorkingDirectory = Folder
            })) return app == null ? 1157 : 0;
        }
    }

    private static int Install(IProgress<Phase> progress)
    {
        if (Running()) return 32;
        CheckDestination();
        string work = Path.Combine(Local, "KiteSetup-" + Guid.NewGuid().ToString("N"));
        string path = Path.Combine(work, "Kite.msi");
        if (Directory.Exists(work)) return 5;
        Directory.CreateDirectory(work);
        bool created = false;
        try
        {
            CheckPath(work);
            using (Stream payload = Resource("Kite.msi"))
            using (FileStream file = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                created = true;
                payload.CopyTo(file, 1024 * 1024);
            }
            // Read back the bytes Windows Installer will see. Keep the handle
            // open without write or delete sharing until the transaction ends.
            using (FileStream file = File.OpenRead(path))
            {
                if (!Verify(file)) return 1620;
                if (Running()) return 32;
                if (progress != null) progress.Report(Phase.Install);
                string args = "/i \"" + path + "\" /qn /norestart MSIRESTARTMANAGERCONTROL=DisableShutdown";
                if (Installed) args += " REINSTALL=ALL REINSTALLMODE=vomus";
                string program = Path.Combine(Environment.SystemDirectory, "msiexec.exe");
                using (Process installer = Process.Start(new ProcessStartInfo(program, args) {
                    WorkingDirectory = Environment.SystemDirectory,
                    UseShellExecute = false, CreateNoWindow = true
                }))
                {
                    if (installer == null) return 1601;
                    installer.WaitForExit();
                    if (installer.ExitCode != 0) return installer.ExitCode;
                }
            }
            if (progress != null) progress.Report(Phase.Confirm);
            return CheckApplication(false);
        }
        finally
        {
            // Only our file and its empty directory. Never recurse here.
            try
            {
                if (created) File.Delete(path);
                Directory.Delete(work);
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }

    internal static int Run(bool launch, IProgress<Phase> progress)
    {
        try { return launch ? CheckApplication(true) : Install(progress); }
        catch (UnauthorizedAccessException) { return 5; }
        catch (InvalidDataException) { return 1620; }
        catch (Win32Exception error) { return error.NativeErrorCode; }
        catch (IOException error) { return error.HResult & 0xffff; }
        catch (Exception) { return launch ? 1157 : 1603; }
    }

    [STAThread]
    private static int Main(string[] args)
    {
        if (args.Length != 0)
        {
            if (args.Length != 1) return 1639;
            if (args[0] == "--quiet") return Run(false, null);
            if (args[0] != "--verify") return 1639;
            try { using (Stream file = Resource("Kite.msi")) return Verify(file) ? 0 : 1620; }
            catch (Exception) { return 1620; }
        }
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try
        {
            using (SetupWindow window = new SetupWindow())
            {
                Application.Run(window);
                return window.Result;
            }
        }
        catch (Exception)
        {
            MessageBox.Show(CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "de"
                ? "Die Einrichtung konnte nicht starten. Prüfe deinen Benutzerordner und lade das Installationsprogramm erneut."
                : "Setup could not start. Check your user folder and download the installer again.",
                "Kite Slicer", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1603;
        }
    }
}

internal sealed class SetupWindow : Form
{
    private static readonly Color Ink = Color.FromArgb(242, 245, 248);
    private static readonly Color Muted = Color.FromArgb(178, 191, 204);
    private static readonly Color Mint = Color.FromArgb(85, 223, 194);
    private static readonly Color Line = Color.FromArgb(46, 55, 67);
    private readonly float scale;
    private readonly Image logo, knot;
    private readonly Label title, copy, detail, note, status, waiting;
    private readonly Button language, primary, secondary, upgrade;
    private Version available;
    private bool checkFinished, updateDisabled, openFailed;
    private readonly Timer timer = new Timer { Interval = 30 };
    private readonly bool repair = Setup.Installed;
    private bool english = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName != "de";
    private bool retryLaunch;
    private Phase phase;
    private int tick;
    internal int Result = 1602;

    private string T(string de, string en) { return english ? en : de; }
    private int Px(int units) { return (int)Math.Round(units * scale); }
    private Rectangle Box(int x, int y, int w, int h)
    {
        return new Rectangle(Px(x), Px(y), Px(w), Px(h));
    }

    private static Image Picture(string name)
    {
        using (Stream stream = Setup.Resource(name))
        using (Image image = Image.FromStream(stream)) return new Bitmap(image);
    }

    private Label Caption(Rectangle area, int size, bool bold, Color color, string text)
    {
        Label label = new Label {
            Bounds = area, ForeColor = color, BackColor = Color.Transparent, Text = text,
            AutoEllipsis = true, AutoSize = false, UseMnemonic = false, TextAlign = ContentAlignment.MiddleLeft,
            Font = new Font(bold ? "Segoe UI Semibold" : "Segoe UI", size * scale, GraphicsUnit.Pixel)
        };
        Controls.Add(label);
        return label;
    }

    private sealed class ActionButton : Button
    {
        private readonly bool accent;
        internal ActionButton(Rectangle area, float scale, bool highlight)
        {
            accent = highlight;
            Bounds = area;
            Cursor = Cursors.Hand;
            FlatStyle = FlatStyle.Flat;
            FlatAppearance.BorderSize = 0;
            // The WinForms flat button renderer may reuse a previous button's
            // back buffer. Own every pixel, including the rounded corners.
            SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint |
                ControlStyles.OptimizedDoubleBuffer | ControlStyles.Opaque, true);
            ForeColor = accent ? Color.FromArgb(8, 41, 37) : Ink;
            Font = new Font("Segoe UI Semibold", 14 * scale, GraphicsUnit.Pixel);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            SetupWindow owner = Parent as SetupWindow;
            using (Brush background = new SolidBrush(Parent == null ? BackColor : Parent.BackColor))
                g.FillRectangle(background, ClientRectangle);
            if (owner != null)
            {
                GraphicsState state = g.Save();
                g.SetClip(ClientRectangle, CombineMode.Intersect);
                g.TranslateTransform(-Left, -Top);
                owner.PaintSurface(g);
                g.Restore(state);
            }
            g.SmoothingMode = SmoothingMode.AntiAlias;
            bool hover = ClientRectangle.Contains(PointToClient(MousePosition));
            Color fill = accent ? (hover ? Color.FromArgb(124, 234, 207) : Mint) :
                (hover ? Color.FromArgb(53, 65, 77) : Color.FromArgb(38, 46, 56));
            int d = Height * 2 / 5;
            using (GraphicsPath path = new GraphicsPath())
            using (Brush brush = new SolidBrush(fill))
            {
                path.AddArc(0, 0, d, d, 180, 90);
                path.AddArc(Width - d - 1, 0, d, d, 270, 90);
                path.AddArc(Width - d - 1, Height - d - 1, d, d, 0, 90);
                path.AddArc(0, Height - d - 1, d, d, 90, 90);
                path.CloseFigure();
                g.FillPath(brush, path);
            }
            TextRenderer.DrawText(g, Text, Font, ClientRectangle, ForeColor,
                TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix);
            if (Focused && ShowFocusCues)
                ControlPaint.DrawFocusRectangle(g, Rectangle.Inflate(ClientRectangle, -4, -4), ForeColor, fill);
        }
    }

    internal SetupWindow()
    {
        AutoScaleMode = AutoScaleMode.None;
        FormBorderStyle = FormBorderStyle.FixedSingle;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        DoubleBuffered = true;
        BackColor = Color.FromArgb(16, 19, 24);
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        using (Graphics g = CreateGraphics())
        {
            Size bounds = Screen.FromControl(this).WorkingArea.Size;
            scale = Math.Min(g.DpiX / 96f, Math.Min((bounds.Width - 40) / 724f, (bounds.Height - 72) / 452f));
        }
        ClientSize = new Size(Px(724), Px(452));
        logo = Picture("icon.png");
        knot = Picture("knot.png");
        Caption(Box(80, 31, 374, 28), 14, true, Mint, "Version " + Package.Version + "   ·   Windows x64");
        title = Caption(Box(32, 75, 447, 49), 34, true, Ink, "");
        copy = Caption(Box(34, 125, 415, 59), 16, false, Muted, "");
        detail = Caption(Box(72, 220, 495, 25), 16, true, Ink, "");
        Caption(Box(72, 247, 621, 28), 14, false, Muted, Setup.Folder);
        Caption(Box(565, 220, 126, 25), 14, true, Muted, Package.InstalledMB + " MB").TextAlign =
            ContentAlignment.MiddleRight;
        status = Caption(Box(72, 303, 620, 25), 16, true, Ink, "");
        note = Caption(Box(72, 329, 620, 27), 14, false, Muted, "");
        waiting = Caption(Box(32, 390, 333, 42), 14, true, Muted, "");
        upgrade = new ActionButton(Box(32, 390, 319, 42), scale, false) { TabIndex = 3 };
        upgrade.Click += delegate { LoadUpdate(); };
        Shown += delegate { CheckForUpdate(); };
        primary = new ActionButton(Box(524, 390, 168, 42), scale, true) { TabIndex = 0 };
        secondary = new ActionButton(Box(382, 390, 130, 42), scale, false) { TabIndex = 1 };
        language = new ActionButton(Box(599, 17, 93, 34), scale, false) { TabIndex = 2 };
        Controls.AddRange(new Control[] { primary, secondary, language, upgrade });
        language.Click += delegate { english = !english; UpdateView(); };
        primary.Click += delegate { StartAction(); };
        secondary.Click += delegate { Close(); };
        timer.Tick += delegate { tick = (tick + 1) % 67; Invalidate(Box(283, 405, 412, 12)); };
        FormClosing += delegate(object sender, FormClosingEventArgs e) {
            if (Busy && e.CloseReason == CloseReason.UserClosing) e.Cancel = true;
        };
        UpdateView();
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            timer.Dispose();
            if (logo != null) logo.Dispose();
            if (knot != null) knot.Dispose();
        }
        base.Dispose(disposing);
    }

    protected override void OnPaintBackground(PaintEventArgs e)
    {
        base.OnPaintBackground(e);
        PaintSurface(e.Graphics);
    }

    private void PaintSurface(Graphics g)
    {
        if (scale <= 0 || logo == null || knot == null) return;
        GraphicsState saved = g.Save();
        g.ScaleTransform(scale, scale);
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
        using (Brush header = new LinearGradientBrush(new Point(0, 0), new Point(730, 200),
            Color.FromArgb(23, 27, 34), Color.FromArgb(22, 60, 58)))
            g.FillRectangle(header, 0, 0, 724, 200);
        using (Brush footer = new SolidBrush(Color.FromArgb(24, 28, 34)))
            g.FillRectangle(footer, 0, 372, 724, 82);
        using (Pen line = new Pen(Line))
        {
            g.DrawLine(line, 0, 200, 724, 200);
            g.DrawLine(line, 34, 287, 690, 287);
            g.DrawLine(line, 0, 371, 724, 371);
        }
        for (int x = 420; x < 722; x += 16)
            using (Brush dot = new SolidBrush(Color.FromArgb((x - 412) / 5, Mint)))
                for (int y = 12; y < 200; y += 16) g.FillEllipse(dot, x, y, 2, 2);
        g.DrawImage(logo, 36, 27, 36, 36);
        g.DrawImage(knot, 455, 44, 205, 145);
        int download = Package.DownloadMB;
        using (Pen stroke = new Pen(Mint, 1.8f) {
            StartCap = LineCap.Round, EndCap = LineCap.Round, LineJoin = LineJoin.Round
        })
        {
            g.DrawPolygon(stroke, new Point[] { new Point(37, 225), new Point(45, 225),
                new Point(48, 228), new Point(57, 228), new Point(57, 241), new Point(37, 241) });
            if (phase == Phase.Error)
            {
                stroke.Color = Color.FromArgb(255, 143, 152);
                g.DrawEllipse(stroke, 37, 305, 20, 20);
                g.DrawLine(stroke, 47, 310, 47, 316);
                g.DrawLine(stroke, 47, 320, 47, 320.5f);
            }
            else if (download > 0 && phase != Phase.Restart)
            {
                g.DrawLine(stroke, 47, 306, 47, 318);
                g.DrawLines(stroke, new Point[] { new Point(42, 313), new Point(47, 318), new Point(52, 313) });
                g.DrawLines(stroke, new Point[] { new Point(38, 319), new Point(38, 324),
                    new Point(56, 324), new Point(56, 319) });
            }
            else
            {
                g.DrawEllipse(stroke, 37, 305, 20, 20);
                g.DrawLines(stroke, new Point[] { new Point(42, 315), new Point(46, 319), new Point(53, 311) });
            }
        }
        if (Busy)
        {
            g.SetClip(new Rectangle(286, 408, 404, 6), CombineMode.Intersect);
            using (Brush rail = new SolidBrush(Line)) g.FillRectangle(rail, 286, 408, 404, 6);
            using (Brush stripe = new SolidBrush(Mint)) g.FillRectangle(stripe, 158 + tick * 8, 408, 128, 6);
        }
        g.Restore(saved);
    }

    private bool Busy { get { return phase == Phase.Verify || phase == Phase.Install ||
                phase == Phase.Confirm || phase == Phase.Opening; } }

    private async void CheckForUpdate()
    {
        Version next = await Task.Run(delegate {
            string folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "SlicerDesktop");
            updateDisabled = !SetupUpdate.Enabled(folder);
            return updateDisabled ? null : SetupUpdate.Latest(Package.Version);
        });
        if (IsDisposed || Disposing) return;
        available = next;
        checkFinished = true;
        UpdateVersion();
    }

    private void UpdateVersion()
    {
        bool welcome = phase == Phase.Welcome || phase == Phase.Complete;
        bool newer = available != null && available > Version.Parse(Package.Version.Split('-')[0]);
        upgrade.Visible = welcome && newer && !openFailed;
        if (newer) upgrade.Text = T("Version " + available + " über GitHub laden", "Get version " + available + " on GitHub");
        if (Busy) return;
        waiting.Visible = welcome && (!newer || openFailed) && !updateDisabled;
        waiting.Text = openFailed ? T("Download im Browser fehlgeschlagen", "Could not open the download") :
            !checkFinished ? T("Suche bei GitHub nach Updates …", "Checking GitHub for updates…") :
            available == null ? T("Updateprüfung gerade nicht möglich", "Update check unavailable") :
            T("Diese Version ist aktuell.", "This version is up to date.");
    }

    private void LoadUpdate()
    {
        if (Busy || available == null || available <= Version.Parse(Package.Version.Split('-')[0])) return;
        try {
            using (Process browser = Process.Start(new ProcessStartInfo(SetupUpdate.Download(available)) {
                UseShellExecute = true
            })) { }
        }
        catch (Exception) { openFailed = true; UpdateVersion(); }
    }

    private void UpdateView()
    {
        Text = T("Kite Slicer – Einrichtung", "Kite Slicer Setup");
        language.Text = T("English", "Deutsch");
        detail.Text = T("Installationsordner", "Installation folder");
        status.Text = T("Beim ersten Start", "On first launch");
        int download = Package.DownloadMB;
        note.Text = download > 0 ? T(
            "Kite Slicer lädt einmalig bis zu " + download + " MB. Danach kannst du offline slicen.",
            "Kite Slicer downloads up to " + download + " MB once. Then you can slice offline.") :
            T("Kite Slicer ist vollständig enthalten. Du kannst offline slicen.",
              "Kite Slicer is ready for offline use.");
        title.Text = repair ? T("Kite Slicer reparieren", "Repair Kite Slicer") :
            T("Kite Slicer installieren", "Install Kite Slicer");
        copy.Text = repair ? T("Diese Version ist bereits installiert. Ersetze fehlende Programmdateien.",
            "This version is already installed. Restore missing application files.") :
            T("Die App wird nur für dein Windows-Konto installiert. Du findest sie danach im Startmenü.",
              "Kite installs for your Windows account only. You’ll find it in the Start menu.");
        primary.Text = repair ? T("Reparieren", "Repair") : T("Installieren", "Install");
        secondary.Text = T("Abbrechen", "Cancel");
        if (Busy)
        {
            waiting.Text = T("Bitte lass das Fenster geöffnet.", "Please keep this window open.");
            title.Text = T("Kite Slicer wird installiert", "Installing Kite Slicer");
            switch (phase)
            {
                case Phase.Verify:
                    copy.Text = T("Das Installationspaket wird mit SHA-256 geprüft …", "Verifying the installer with SHA-256…");
                    break;
                case Phase.Install:
                    copy.Text = T("Windows installiert die Programmdateien und erstellt den Eintrag im Startmenü …",
                                  "Windows is installing application files and creating your Start menu shortcut…");
                    break;
                case Phase.Confirm:
                    copy.Text = T("Die installierte App wird geprüft …", "Checking the installed application…");
                    break;
                default:
                    title.Text = T("Kite Slicer wird gestartet", "Opening Kite Slicer");
                    copy.Text = T("Die App wird geöffnet …", "The application is starting…");
                    break;
            }
        }
        else if (phase == Phase.Complete || phase == Phase.Restart)
        {
            title.Text = T("Kite Slicer ist installiert", "Kite Slicer is installed");
            copy.Text = T("Starte Kite Slicer jetzt oder öffne die App später über das Startmenü.",
                          "Open Kite Slicer now or use the Start menu later.");
            primary.Text = T("Kite starten", "Open Kite");
            secondary.Text = T("Schließen", "Close");
            if (phase == Phase.Restart)
            {
                copy.Text = T("Windows muss neu gestartet werden, um die Installation abzuschließen.",
                              "Windows needs to restart to finish installation.");
                status.Text = T("Nach dem Neustart", "After restarting");
                note.Text = T("Öffne Kite Slicer über das Startmenü.", "Open Kite Slicer from the Start menu.");
                primary.Text = secondary.Text;
            }
        }
        else if (phase == Phase.Error)
        {
            title.Text = retryLaunch ? T("Kite Slicer ist installiert", "Kite Slicer is installed") :
                T("Einrichtung gestoppt", "Setup stopped");
            copy.Text = retryLaunch && Result != 32 ?
                T("Kite konnte nicht starten. Öffne die App über das Startmenü oder repariere die Installation.",
                  "Kite could not start. Open it from the Start menu or repair the installation.") : Guidance();
            status.Text = T("Fehler ", "Error ") + Result;
            note.Text = T("Deine Projekte und Einstellungen bleiben erhalten.", "Your projects and settings are preserved.");
            primary.Text = T("Erneut versuchen", "Try again");
            secondary.Text = T("Schließen", "Close");
        }
        timer.Enabled = Busy;
        waiting.Width = Px(Busy ? 246 : 333);
        waiting.Visible = Busy;
        UpdateVersion();
        primary.Visible = !Busy;
        secondary.Visible = !Busy && phase != Phase.Restart;
        CancelButton = Busy ? null : (phase == Phase.Restart ? primary : secondary);
        AcceptButton = Busy ? null : (phase == Phase.Complete ? secondary : primary);
        Invalidate();
    }

    private string Guidance()
    {
        switch (Result)
        {
            case 32: return T("Speichere deine Projekte und schließe alle Fenster von Kite Slicer. Versuche es danach erneut.",
                              "Save your projects and close all Kite Slicer windows, then try again.");
            case 112: case 39: return T("Gib Speicherplatz auf dem Windows-Laufwerk frei und versuche es erneut.",
                                       "Free up space on the Windows drive and try again.");
            case 5: case 1625: return T("Prüfe die Schreibrechte für deinen Benutzerordner und die Windows-Installationsrichtlinien.",
                                        "Check your user folder permissions and Windows installation policies.");
            case 1618: return T("Eine andere Installation läuft. Warte, bis sie fertig ist, und versuche es erneut.",
                                "Another installation is running. Wait for it to finish and try again.");
            case 1619: case 1620: return T("Die Paketprüfung ist fehlgeschlagen. Lade das Installationsprogramm erneut.",
                                           "Package verification failed. Download the installer again.");
            case 1638: return T("Eine andere Version ist bereits installiert. Prüfe die installierten Apps in Windows.",
                                "Another version is already installed. Check Installed apps in Windows.");
            default: return T("Prüfe den Speicherplatz und ob bereits eine neuere Version installiert ist.",
                              "Check available disk space and whether a newer version is already installed.");
        }
    }

    private async void StartAction()
    {
        if (Busy) return;
        if (phase == Phase.Restart) { Close(); return; }
        bool launch = phase == Phase.Complete || retryLaunch;
        phase = launch ? Phase.Opening : Phase.Verify;
        UpdateView();
        Progress<Phase> progress = new Progress<Phase>(state => {
            if (IsDisposed || Disposing || (phase != Phase.Verify && phase != Phase.Install)) return;
            phase = state;
            UpdateView();
        });
        int result = await Task.Run(() => Setup.Run(launch, progress));
        FinishAction(launch, result);
    }

    internal void FinishAction(bool launch, int result)
    {
        if (IsDisposed || Disposing) return;
        if (launch && result == 0)
        {
            // Close() raises UserClosing too. Leave the protected Opening
            // phase first or our own FormClosing guard cancels the close.
            phase = Phase.Complete;
            Result = 0;
            Close();
            return;
        }
        retryLaunch = launch;
        Result = result;
        phase = result == 0 ? Phase.Complete :
            (result == 3010 || result == 1641 ? Phase.Restart : Phase.Error);
        UpdateView();
        if (phase == Phase.Complete) secondary.Focus();
        else primary.Focus();
    }
}
