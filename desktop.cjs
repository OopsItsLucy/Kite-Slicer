const { app, BrowserWindow, dialog } = require("electron");
let win;
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (win) {
      win.restore();
      win.focus();
    }
  });
  app
    .whenReady()
    .then(() => {
      const { server, origin } = require("./server.cjs");
      server.once("error", (e) => {
        dialog.showErrorBox("Lokaler Dienst", e.message);
        app.quit();
      });
      server.once("listening", async () => {
        win = new BrowserWindow({
          width: 1490,
          height: 940,
          minWidth: 990,
          minHeight: 715,
          backgroundColor: "#191922",
          autoHideMenuBar: true,
          webPreferences: {
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false,
          },
        });
        win.removeMenu();
        win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
        win.webContents.on("will-navigate", (e, url) => {
          if (!url.startsWith(origin + "/")) e.preventDefault();
        });
        win.webContents.session.setPermissionRequestHandler(
          (wc, permission, cb) => cb(false),
        );
        await win.loadURL(origin);
      });
    })
    .catch((e) => {
      dialog.showErrorBox("Start fehlgeschlagen", e.message);
      app.quit();
    });
  app.on("window-all-closed", () => app.quit());
}
