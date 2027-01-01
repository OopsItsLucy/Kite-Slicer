# English quick start

Kite Slicer is a desktop application for filament printing. The workspace uses German labels. You can search for commands and process settings in English, with the matching German label next to each result. The application includes its slicing engines. You can try the steps below without connecting to a printer.

## Set up your workspace

1. On the welcome screen, open the printer card under **Dein Drucker**. Search for the model, select the nozzle installed on your printer and choose **Auswählen**. Check any suffix for an optional feeder or a different hardware variant.
2. Enter a nickname under **Anzeigename in Kite** if you want one. Leave the field blank to keep the current name.
3. Choose **Einfach** for presets, **Fortgeschritten** for advanced controls or **Experte** for detailed parameters. Under **Darstellung**, choose **Dunkel** for dark, **Hell** for light or **Nacht** for the night theme.
4. Choose **Loslegen** to enter the workspace. **Mit Rundgang** starts a guided tour in German. If you opened this page from the welcome screen, close the handbook first.

## Find a command in English

Press **Ctrl+K** on Windows or **Command+K** on macOS and choose **EN**. The language switch applies to this search. Type a few words, select a result with the arrow keys and press Enter. Press Esc to dismiss. Search also recognises German labels. Commands depend on your selection and the current page.

Try **Rename printer**, **Gear**, **Compare overhang strategies**, **Spool inventory** or **English quick start**. To find a specific setting, try **First layer height** or **Infill density**. The German name beside each English result helps you recognise the control that opens.

## Rename a printer

Look for the pencil next to **Drucker** in the **Vorbereiten** workspace or next to your device on the printer page. Type a name and choose **Namen speichern**. **Standardname** restores the model name. You can also choose **Kürzel** for initials or **Foto** for a local picture. Choose **Modellbild** to remove a custom picture.

If several saved printers use the same hardware profile, choose the correct device before editing. A local nickname leaves the firmware, calibration and filament mapping intact.

## Compare printers

Use **Ctrl+K → EN → Compare printers**. Select up to four printer and nozzle profiles, then choose **Vergleichen**. Try the one-colour badge, the four-colour badge, a cube or your current plate. **Gleiche Schichthöhe** aligns the regular layer height. The first layer and machine limits still follow each profile. Choose **Vergleich starten** to compare estimated print time, filament weight and the longest detected unsupported path. Use **3MF speichern** to save an independent project. The comparison leaves your open plate unchanged.

Select **Profiltests** in the printer picker and switch the report to **English**. Open a row to see the stock process, material, pause command and overhang measurements. Use **Pin** and **View pins** to keep up to four rows. **CSV** exports all current results across pages. Choose **Compare in Kite** for a fresh calculation with two to four profiles. The four-colour measurements assume the required equipment is present.

See the [comparison guide in German](VERGLEICH.md) for material and placement details. Check the names in exported reports before sharing them.

## Run an offline test

Open **Systemtest** and choose **Test starten**. Kite slices two small test objects with the stock Creality K1 and Anycubic Kobra 2 Pro profiles and checks the resulting paths. No print request or connection is involved. If a check fails, **Testbericht zum Kopieren** opens a short report for the project maintainers.

## Slice a first model

1. **Vorbereiten** means Prepare. Drop a model onto the plate or use the **Gear** command to insert a sample. Confirm the dimensions and position.
2. Check the printer, build plate, filament and process. For a first test, use a single filament. A multicolour profile must match the installed hardware.
3. **Platte slicen** slices the current plate. In **Vorschau**, use the layer slider to check the first layer, supports and travel. Look for an unexpected tool change, a print beyond the bed, or unsupported material.
4. **G-Code speichern** saves the toolpaths. **Auf Datenträger kopieren** prepares a copy for a removable drive. Check the required file type, start and end sequences, temperatures and physical clearances before running any exported file.

## Try a self-supporting ramp

Search for **Try an overhang with a ramp**. Compare the original with automatic supports, a solid slope and ribs. Choose **Gesamtes Bauteil** for the whole model or **Schichten der Schräge** for the layers around the new slope. A shorter unsupported path can make a print easier. The new material remains part of the object. Check that the added geometry still fits and leaves enough room below it.

## Reduce colour changes

Search for **Reduce colour changes**. Compare the original design with a thin colour layer and a stepped version. The stepped version changes the height of some surfaces. Check colour coverage, tool order, purge volumes and tower clearance in the resulting preview. A printer with a single material path may support manual changes at planned pauses. Check the actual command and the behaviour of your firmware first.

## Use partial spools

In **Filament**, register each spool and record its remaining net filament weight. Link it to the correct slot. In the preview, **Reicht die Spule?** displays consumption by layer. For a single material, choose **Restrollen kombinieren** to plan a sequence of up to eight spools.

Add an allowance for handling losses and a reserve. **Pausen testen** re-slices a copy and checks the pause positions. **Kopie anlegen** adds a plate after you confirm the manual procedure. Planning has no effect on inventory. During the print, check the active spool after each change. Reconcile any missing measurements in the print history.

## Keep projects and devices separate

A printer profile describes how to prepare a job. Network monitoring, file transfer and camera access require a supported device connection. A printer that uses removable media can still have a local record and assigned spools. Connecting to a device is optional.

Save an editable **.slicer** project before experimenting. For sharing, use **3MF zum Teilen** and review the export options. Keep private builds, device backups, camera footage and personal profiles off public issue trackers. A small sample model and the built-in system report are good starting points when reporting a problem.
