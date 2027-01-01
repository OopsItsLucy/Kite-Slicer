# English quick start

Kite Slicer is a desktop application for filament printing. Choose **English** at the top of the welcome screen or select **Settings → Language** later. The printer picker, workspace controls, process settings, guided tours and layer preview are available in English. Some tools, printer messages and handbook chapters still use German. The application includes its slicing engines. You can try the steps below without connecting to a printer.

## Set up your workspace

1. On the welcome screen, open the printer card under **Your printer**. Search for the model, select the nozzle installed on your printer and choose **Select**. Check any suffix for an optional feeder or a different hardware variant.
2. Enter a nickname under **Display name in Kite** if you want one. Leave the field blank to keep the current name.
3. Choose **Easy** for presets, **Advanced** for more control or **Expert** for detailed parameters. Under **Appearance**, select **Dark**, **Light** or **Night**.
4. Choose **Get started** to enter the workspace. **Take a tour** walks you through your first model in the selected language. If you opened this page from the welcome screen, close the handbook first.

## Find a command in English

Press **Ctrl+K** on Windows or **Command+K** on macOS and choose **EN**. The language switch applies to this search. Type a few words, select a result with the arrow keys and press Enter. Press Esc to dismiss. Search also recognises German labels. Commands depend on your selection and the current page.

Try **Rename printer**, **Gear**, **Compare overhang strategies**, **Spool inventory** or **English quick start**. To find a specific setting, try **First layer height** or **Infill density**. The German name beside each English result helps you recognise the control that opens.

## Rename a printer

Look for the pencil next to **Printer** in the **Prepare** workspace or next to your device on the printer page. Type a name and choose **Save name**. **Default name** restores the model name. You can also choose **Initials** for initials or **Photo** for a local picture. Choose **Model image** to remove a custom picture.

If several saved printers use the same hardware profile, choose the correct device before editing. A local nickname leaves the firmware, calibration and filament mapping intact.

## Compare printers

Use **Ctrl+K → EN → Compare printers**. Select up to four printer and nozzle profiles, then choose **Compare**. Try the one-colour badge, the four-colour badge, a cube or your current plate. **Same layer height** aligns the regular layer height. The first layer and machine limits still follow each profile. Choose **Start comparison** to compare estimated print time, filament weight and the longest detected unsupported path. Use **Save 3MF** to save an independent project. The comparison leaves your open plate unchanged.

Select **Profile tests** in the printer picker and choose **English** if needed. Open a row to see the stock process, material, pause command and overhang measurements. Use **Pin** and **View pins** to keep up to four rows. **CSV** exports all current results across pages. Choose **Compare in Kite** for a fresh calculation with two to four profiles. The four-colour measurements assume the required equipment is present.

See the [comparison guide in German](VERGLEICH.md) for material and placement details. Check the names in exported reports before sharing them.

## Run an offline test

Open **Systemtest** and choose **Test starten**. Kite slices two small test objects with the stock Creality K1 and Anycubic Kobra 2 Pro profiles and checks the resulting paths. No print request or connection is involved. If a check fails, **Testbericht zum Kopieren** opens a short report for the project maintainers.

## Slice a first model

1. Open **Prepare**. Drop a model onto the plate or use the **Gear** command to insert a sample. Confirm the dimensions and position.
2. Check the printer, build plate, filament and process. For a first test, use a single filament. A multicolour profile must match the installed hardware.
3. **Slice plate** slices the current plate. In **Preview**, use the layer slider to check the first layer, supports and travel. Look for an unexpected tool change, a print beyond the bed, or unsupported material.
4. **Save G-code** saves the toolpaths. **Copy to removable media** prepares a copy for a removable drive. Check the required file type, start and end sequences, temperatures and physical clearances before running any exported file.

## Test a bridge

Search for **Test a bridge over a channel**. Compare the longest unsupported span in the external bridge fill and the longest span with uncertain contact at one or both ends. **Feinsuche** tests additional angles. The diagram shows an estimate of previously deposited material. It cannot predict cooling or sag.

Use **Test two rotated channels** to compare independent angles on the same plate. Click a part name to inspect its paths. Clear an angle to retain that part's setting, enter 0 for automatic or 1 to 180 for a direction relative to X. Choose **Check angles** to recheck the complete plate and **Copy to new plate** to make a copy with object settings. Inspect the new slice before printing. See the [German guide to bridges](BRUECKEN.md) for examples.

## Print a bridge test

Choose **Calibrate with five bridge spans**, or open **Bridge test** from a comparison to start with the selected span and direction. Choose the actual filament, a target span between 4 and 100 mm, a step size between 0.5 and 16 mm, and an angle from 1 to 180 degrees. **Check paths** slices all five pieces without supports. The model opening and the longest unsupported path may differ slightly.

Choose **Copy to new plate**. Note its test ID, slice the plate again and inspect it before printing. Leave the setup unchanged. After printing, count the raised dots to identify each piece. One dot marks the shortest opening. Check each underside against a straight edge.

Open **Workshop → Bridge test → Rate print**. Select the ID and rate the five pieces. Leave uncertain results unrated. Confirm that you inspected this print, then choose **Save results**. Only a continuous run of clean pieces starting at one dot counts towards the reference. Review or correct observations in your measurements. The CSV file omits your free-text note.

To use a five-piece 3MF from Kite, open the project with its matching profile. In **Bridge test**, choose **Check and save for review** on the current plate. Kite checks the geometry and generated paths and reuses an equivalent pending test. The plate stays unchanged. No project file can mark a piece as printed or enter a rating.

Matching printer, nozzle, material, process and direction settings allow Kite to show the observation during a comparison. The observation never changes the ranking or deducts filament. A clean test is no guarantee for a different model, especially close to the observed limit.

## Try a self-supporting ramp

Search for **Try an overhang with a ramp**. Compare the original with automatic supports, a solid slope and ribs. Choose **Gesamtes Bauteil** for the whole model or **Schichten der Schräge** for the layers around the new slope. A shorter unsupported path can make a print easier. The new material remains part of the object. Check that the added geometry still fits and leaves enough room below it.

## Reduce colour changes

Search for **Reduce colour changes**. Compare the original design with a thin colour layer and a stepped version. The stepped version changes the height of some surfaces. Check colour coverage, tool order, purge volumes and tower clearance in the resulting preview. A printer with a single material path may support manual changes at planned pauses. Check the actual command and the behaviour of your firmware first.

## Use partial spools

In **Filament**, register each spool and record its remaining net filament weight. Link it to the correct slot. In the preview, **Enough filament?** displays consumption by layer. For a single material, choose **Restrollen kombinieren** to plan a sequence of up to eight spools.

Add an allowance for handling losses and a reserve. **Pausen testen** re-slices a copy and checks the pause positions. **Kopie anlegen** adds a plate after you confirm the manual procedure. Planning has no effect on inventory. During the print, check the active spool after each change. Reconcile any missing measurements in the print history.

## Keep projects and devices separate

A printer profile describes how to prepare a job. Network monitoring, file transfer and camera access require a supported device connection. A printer that uses removable media can still have a local record and assigned spools. Connecting to a device is optional. See [Print over LAN](LAN-PRINTING.md) for individual models, configuration, file checks and start requirements.

Save an editable **.slicer** project before experimenting. For sharing, use **Share a 3MF** and review the export options. Keep private builds, device backups, camera footage and personal profiles off public issue trackers. A small sample model and the built-in system report are good starting points when reporting a problem.
