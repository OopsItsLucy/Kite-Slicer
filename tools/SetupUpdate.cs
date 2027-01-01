// Optional check in the interactive setup window. Quiet installs and
// package verification do not use the network. The only possible action
// is a user-clicked HTTPS download from the project's public release.
using System;
using System.IO;
using System.Net;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;
using System.Text.RegularExpressions;

internal static class SetupUpdate
{
    private const int Limit = 512 * 1024;
    private const string Repository = "OopsItsLucy/Kite-Slicer";
    private const string Releases = "https://github.com/" + Repository + "/releases/";
    private const string Name = "Kite-Slicer-Windows.exe";

    [DataContract]
    private sealed class Release
    {
        [DataMember(IsRequired=true)] public string tag_name { get; set; }
        [DataMember(IsRequired=true)] public string html_url { get; set; }
        [DataMember(IsRequired=true)] public bool draft { get; set; }
        [DataMember(IsRequired=true)] public bool prerelease { get; set; }
        [DataMember(IsRequired=true)] public Asset[] assets { get; set; }
    }

    [DataContract]
    private sealed class Asset
    {
        [DataMember] public string name { get; set; }
        [DataMember] public string state { get; set; }
        [DataMember] public string browser_download_url { get; set; }
        [DataMember] public string digest { get; set; }
        [DataMember] public long size { get; set; }
    }

    [DataContract]
    private sealed class Workspace
    {
        [DataMember] public Preferences config { get; set; }
    }

    [DataContract]
    private sealed class Preferences
    {
        [DataMember] public bool? autoUpdates { get; set; }
    }

    internal static bool Enabled(string folder)
    {
        try {
            string file = Path.Combine(folder, "workspace.json");
            if (!File.Exists(file)) file += ".previous";
            if (!File.Exists(file)) return true;
            if ((File.GetAttributes(file) & FileAttributes.ReparsePoint) != 0) return false;
            using (Stream stream = File.OpenRead(file)) {
                if (stream.Length > 32 * 1024 * 1024) return false;
                Workspace local = (Workspace)new DataContractJsonSerializer(typeof(Workspace)).ReadObject(stream);
                return local != null && local.config != null && local.config.autoUpdates != false;
            }
        }
        catch (Exception) { return false; }
    }

    internal static string Download(Version version)
    {
        return Releases + "download/v" + version.ToString(3) + "/" + Name;
    }

    // Return the local version when no newer stable build is published.
    // Malformed metadata, unsupported tags and offline all return null.
    internal static Version Check(Stream source, string local)
    {
        try {
            using (MemoryStream body = new MemoryStream()) {
                byte[] buffer = new byte[8192];
                int n;
                while ((n = source.Read(buffer, 0, buffer.Length)) > 0) {
                    if (body.Length + n > Limit) return null;
                    body.Write(buffer, 0, n);
                }
                body.Position = 0;
                Release r = (Release)new DataContractJsonSerializer(typeof(Release)).ReadObject(body);
                if (r == null || r.draft || r.prerelease || r.assets == null ||
                    r.html_url != Releases + "tag/" + r.tag_name || r.tag_name == null ||
                    !Regex.IsMatch(r.tag_name, @"\Av(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,4})\z"))
                    return null;
                Version next = Version.Parse(r.tag_name.Substring(1));
                Version current = Version.Parse(local.Split('-')[0]);
                if (next <= current) return current;
                bool found = false;
                foreach (Asset item in r.assets) {
                    if (item == null || item.name != Name) continue;
                    if (found || item.size < 1 || item.size > 1073741824 ||
                        item.state != "uploaded" || item.browser_download_url != Download(next) ||
                        item.digest == null || !Regex.IsMatch(item.digest, @"\Asha256:[0-9a-f]{64}\z")) return null;
                    found = true;
                }
                return found ? next : null;
            }
        }
        catch (Exception) { return null; }
    }

    internal static Version Latest(string local)
    {
        try {
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            HttpWebRequest req = (HttpWebRequest)WebRequest.Create("https://api.github.com/repos/" + Repository + "/releases/latest");
            req.Method = "GET";
            req.UserAgent = "Kite-Slicer-Setup";
            req.Accept = "application/vnd.github+json";
            req.Credentials = null;
            req.AllowAutoRedirect = false;
            req.Timeout = req.ReadWriteTimeout = 6500;
            req.CachePolicy = new System.Net.Cache.RequestCachePolicy(System.Net.Cache.RequestCacheLevel.NoCacheNoStore);
            using (HttpWebResponse response = (HttpWebResponse)req.GetResponse()) {
                if (response.StatusCode != HttpStatusCode.OK || response.ContentLength > Limit) return null;
                using (Stream body = response.GetResponseStream()) return Check(body, local);
            }
        }
        catch (Exception) { return null; }
    }
}
