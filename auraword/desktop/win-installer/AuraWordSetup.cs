// AuraWord GUI Setup Wizard (Fluent WinForms, x64 per-machine / per-user fallback, RU + EN).
// Compiled instantaneously into AuraWord-Setup.exe by INSTALLER.bat via built-in .NET 4.x csc.exe.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace AuraWord.Installer
{
    internal sealed class SetupForm : WizardFormBase
    {
        private bool _ru = true;
        private int _step; // 0=Welcome, 1=License, 2=Directory, 3=Options, 4=Progress, 5=Finish
        private string _baseDir;
        private string _payloadExe;
        private string _licenseFile;
        private string _uninstallerSrc;
        private string _webview2Ver;
        private string _nodePath;
        private string _cargoPath;
        private string _buildScriptPath;
        private bool _canBuild;
        private bool _optRebuildExe;
        private string _installDir;
        private bool _perMachine;
        private bool _hadPrevInstall;
        private bool _acceptLicense = true;
        private bool _optStartMenu = true;
        private bool _optDesktop = true;
        private bool _optAssocDocx = true;
        private bool _optLaunchAfter;
        private bool _installSucceeded;
        private bool _isRunning;
        private string _lastError = "";
        private string _fullLogText = "";
        private List<string> _summaryLines = new List<string>();
        private CheckBox _chkFinishLaunch;

        // Interactive refs updated per step
        private TextBox _txtDir;
        private Label _lblSpace;
        private FluentProgressBar _progBar;
        private Label _lblProgStatus;
        private TextBox _txtLog;

        public SetupForm() : base("AuraWord — Мастер установки", false)
        {
            _baseDir = WinSys.SafeGetBaseDir();
            _payloadExe = FindPayloadExe(_baseDir);
            _licenseFile = FindFileUp(_baseDir, "LICENSE");
            _uninstallerSrc = FindUninstaller(_baseDir);
            _webview2Ver = WinSys.GetWebView2Version();
            _nodePath = WinSys.FindTool("node.exe");
            _cargoPath = WinSys.FindTool("cargo.exe");
            _buildScriptPath = Path.Combine(_baseDir, "auraword", "scripts", "build-exe.mjs");
            _canBuild = !string.IsNullOrEmpty(_nodePath) && !string.IsNullOrEmpty(_cargoPath) && File.Exists(_buildScriptPath);
            _optRebuildExe = string.IsNullOrEmpty(_payloadExe) && _canBuild;
            _perMachine = WinSys.IsElevated();
            _installDir = GetDefaultInstallDir(_perMachine);
            _hadPrevInstall = DetectPreviousInstall();

            ShowStep(0);
        }

        private string T(string ru, string en) { return _ru ? ru : en; }

        private static string GetDefaultInstallDir(bool perMachine)
        {
            if (perMachine)
            {
                string existing = WinSys.ReadRegStr(RegistryHive.LocalMachine, RegistryView.Registry64, Brand.AppRegKey, "InstallDir");
                if (!string.IsNullOrEmpty(existing)) return existing;
                return Path.Combine(WinSys.GetProgramFilesX64(), Brand.ProductName);
            }
            string existingCu = WinSys.ReadRegStr(RegistryHive.CurrentUser, RegistryView.Registry64, Brand.AppRegKey, "InstallDir");
            if (!string.IsNullOrEmpty(existingCu)) return existingCu;
            return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", Brand.ProductName);
        }

        private static bool DetectPreviousInstall()
        {
            string lm = WinSys.ReadRegStr(RegistryHive.LocalMachine, RegistryView.Registry64, Brand.AppRegKey, "InstallDir");
            if (!string.IsNullOrEmpty(lm)) return true;
            string cu = WinSys.ReadRegStr(RegistryHive.CurrentUser, RegistryView.Registry64, Brand.AppRegKey, "InstallDir");
            return !string.IsNullOrEmpty(cu);
        }

        private static string FindPayloadExe(string baseDir)
        {
            string[] candidates = new string[]
            {
                Path.Combine(baseDir, "AuraWord.exe"),
                Path.Combine(baseDir, "auraword.exe"),
                Path.Combine(baseDir, "artifacts", "windows", "AuraWord.exe"),
                Path.Combine(baseDir, "auraword", "artifacts", "windows", "AuraWord.exe"),
                Path.Combine(baseDir, "auraword", "target", "release", "auraword.exe")
            };
            for (int i = 0; i < candidates.Length; i++)
            {
                if (File.Exists(candidates[i])) return candidates[i];
            }
            return "";
        }

        private static string FindUninstaller(string baseDir)
        {
            string p = Path.Combine(baseDir, "AuraWord-Uninstall.exe");
            if (File.Exists(p)) return p;
            return "";
        }

        private static string FindFileUp(string baseDir, string name)
        {
            string p1 = Path.Combine(baseDir, name);
            if (File.Exists(p1)) return p1;
            string p2 = Path.Combine(baseDir, "auraword", name);
            if (File.Exists(p2)) return p2;
            return "";
        }

        private void ClearContent()
        {
            while (ContentHost.Controls.Count > 0)
            {
                Control c = ContentHost.Controls[0];
                ContentHost.Controls.RemoveAt(0);
                c.Dispose();
            }
        }

        private void ShowStep(int step)
        {
            _step = step;
            Dots.TotalSteps = 6;
            Dots.CurrentStep = step;
            Dots.Invalidate();
            TitleLabel.Text = T("AuraWord " + Brand.Version + " — Мастер установки", "AuraWord " + Brand.Version + " — Setup Wizard");
            BtnCancel.Text = T("Отмена", "Cancel");
            BtnBack.Text = T("Назад", "Back");
            ClearContent();

            if (step == 0) BuildWelcome();
            else if (step == 1) BuildLicense();
            else if (step == 2) BuildDirectory();
            else if (step == 3) BuildOptions();
            else if (step == 4) BuildProgress();
            else BuildFinish();
        }

        private void BuildWelcome()
        {
            SidebarPanel side = new SidebarPanel();
            side.SetBounds(0, 0, 220, ContentHost.Height);
            side.IsUninstall = false;
            ContentHost.Controls.Add(side);

            int x = 248;
            int w = ContentHost.Width - x - 28;

            // RU / EN language switcher
            FluentButton btnLang = new FluentButton();
            btnLang.SetBounds(ContentHost.Width - 102, 16, 74, 26);
            btnLang.Font = new Font("Segoe UI", 8.25f, FontStyle.Bold);
            btnLang.Text = _ru ? "EN / RU" : "RU / EN";
            btnLang.Click += delegate
            {
                _ru = !_ru;
                ShowStep(0);
            };
            ContentHost.Controls.Add(btnLang);

            Label h1 = new Label();
            h1.SetBounds(x, 38, w - 54, 62);
            h1.Font = Brand.FontHero;
            h1.ForeColor = Brand.Ink;
            h1.Text = T("Установка\nAuraWord", "Install\nAuraWord");
            ContentHost.Controls.Add(h1);

            Label desc = new Label();
            desc.SetBounds(x, 110, w, 58);
            desc.Font = Brand.FontBody;
            desc.ForeColor = Brand.Muted;
            desc.Text = T(
                "Настольный текстовый процессор с поддержкой DOCX/OOXML, пагинации, стилей, таблиц, формул, SmartArt и рецензирования.",
                "Desktop word processor with DOCX/OOXML support, pagination, styles, tables, equations, SmartArt, and reviewing tools."
            );
            ContentHost.Controls.Add(desc);

            // WebView2 live status card
            FluentCard wvCard = new FluentCard();
            wvCard.SetBounds(x, 182, w, 58);
            bool hasWv = !string.IsNullOrEmpty(_webview2Ver);
            wvCard.FillColor = hasWv ? Brand.SuccessSoft : Brand.WarnSoft;
            wvCard.BorderColor = hasWv ? Brand.SuccessBorder : Brand.WarnBorder;
            Label wvTitle = new Label();
            wvTitle.SetBounds(14, 10, w - 28, 18);
            wvTitle.BackColor = wvCard.FillColor;
            wvTitle.Font = Brand.FontSection;
            wvTitle.ForeColor = hasWv ? Brand.Success : Brand.Warn;
            wvTitle.Text = hasWv
                ? T("Microsoft Edge WebView2 Runtime найден", "Microsoft Edge WebView2 Runtime detected")
                : T("WebView2 Runtime не обнаружен", "WebView2 Runtime not detected");
            Label wvSub = new Label();
            wvSub.SetBounds(14, 30, w - 28, 18);
            wvSub.BackColor = wvCard.FillColor;
            wvSub.Font = Brand.FontSmall;
            wvSub.ForeColor = Brand.Ink;
            wvSub.Text = hasWv
                ? T("Версия: " + _webview2Ver + " (системный компонент не изменяется)", "Version: " + _webview2Ver + " (system component is never modified)")
                : T("Если приложение не запустится, установите Evergreen WebView2 Runtime.", "If the app fails to start, install Microsoft Evergreen WebView2 Runtime.");
            wvCard.Controls.Add(wvTitle);
            wvCard.Controls.Add(wvSub);
            ContentHost.Controls.Add(wvCard);

            // Payload & built-in build_exe status card
            FluentCard pyCard = new FluentCard();
            pyCard.SetBounds(x, 252, w, 78);
            bool hasExe = !string.IsNullOrEmpty(_payloadExe);
            pyCard.FillColor = hasExe ? Brand.AccentSoft : (_canBuild ? Brand.AccentSoft : Brand.WarnSoft);
            pyCard.BorderColor = hasExe ? Brand.AccentBorder : (_canBuild ? Brand.AccentBorder : Brand.WarnBorder);
            Label pyTitle = new Label();
            pyTitle.SetBounds(14, 10, w - 28, 18);
            pyTitle.BackColor = pyCard.FillColor;
            pyTitle.Font = Brand.FontSection;
            pyTitle.ForeColor = hasExe ? Brand.Accent : (_canBuild ? Brand.Accent : Brand.Warn);
            pyTitle.Text = hasExe
                ? T("Готово к установке приложения", "Application binary ready")
                : (_canBuild
                    ? T("AuraWord.exe будет собран автоматически", "AuraWord.exe will be built automatically")
                    : T("Нужны Node.js и Rust для сборки AuraWord.exe", "Node.js and Rust are required to build AuraWord.exe"));
            Label pySub = new Label();
            pySub.SetBounds(14, 30, w - 28, 40);
            pySub.BackColor = pyCard.FillColor;
            pySub.Font = Brand.FontSmall;
            pySub.ForeColor = Brand.Muted;
            if (hasExe)
            {
                pySub.Text = T("Найден: ", "Found: ") + _payloadExe;
            }
            else if (_canBuild)
            {
                pySub.Text = T(
                    "Встроенный build_exe сам выполнит scripts\\build-exe.mjs (Node.js и Rust найдены) прямо внутри этого мастера.",
                    "The built-in build_exe step will run scripts\\build-exe.mjs (Node.js and Rust detected) inside this wizard."
                );
            }
            else
            {
                string missing = "";
                if (string.IsNullOrEmpty(_nodePath)) missing += "Node.js LTS";
                if (string.IsNullOrEmpty(_cargoPath)) missing += (missing.Length > 0 ? ", " : "") + "Rust (cargo)";
                if (!File.Exists(_buildScriptPath)) missing += (missing.Length > 0 ? ", " : "") + "scripts\\build-exe.mjs";
                pySub.Text = T("Не найдено: ", "Missing: ") + missing + T(
                    ". Установите Node.js (nodejs.org) и Rust (rustup.rs), чтобы мастер собрал AuraWord.exe.",
                    ". Install Node.js (nodejs.org) and Rust (rustup.rs) so Setup can build AuraWord.exe."
                );
            }
            pyCard.Controls.Add(pyTitle);
            pyCard.Controls.Add(pySub);
            ContentHost.Controls.Add(pyCard);

            Label footNote = new Label();
            footNote.SetBounds(x, 344, w, 34);
            footNote.Font = Brand.FontSmall;
            footNote.ForeColor = Brand.Muted;
            footNote.Text = T(
                "Ваши документы (.docx) и системные компоненты никогда не затрагиваются.",
                "Your documents (.docx) and system components are never affected."
            );
            ContentHost.Controls.Add(footNote);

            BtnBack.Visible = false;
            BtnNext.Enabled = true;
            BtnNext.Text = T("Далее", "Next");
            BtnCancel.Enabled = true;
        }

        private void BuildLicense()
        {
            HeaderBanner hdr = new HeaderBanner();
            hdr.SetBounds(0, 0, ContentHost.Width, 68);
            hdr.TitleText = T("Лицензионное соглашение", "License Agreement");
            hdr.SubtitleText = T("Ознакомьтесь с условиями лицензии Apache-2.0 перед продолжением.", "Review the Apache-2.0 license terms before continuing.");
            ContentHost.Controls.Add(hdr);

            FluentCard card = new FluentCard();
            card.SetBounds(28, 86, ContentHost.Width - 56, 266);

            TextBox txt = new TextBox();
            txt.SetBounds(12, 12, card.Width - 24, card.Height - 24);
            txt.Multiline = true;
            txt.ReadOnly = true;
            txt.ScrollBars = ScrollBars.Vertical;
            txt.BorderStyle = BorderStyle.None;
            txt.BackColor = Color.White;
            txt.ForeColor = Brand.Ink;
            txt.Font = Brand.FontMono;
            if (!string.IsNullOrEmpty(_licenseFile))
            {
                try { txt.Text = File.ReadAllText(_licenseFile); }
                catch { txt.Text = GetFallbackLicenseText(); }
            }
            else
            {
                txt.Text = GetFallbackLicenseText();
            }
            txt.SelectionStart = 0;
            txt.SelectionLength = 0;
            card.Controls.Add(txt);
            ContentHost.Controls.Add(card);

            CheckBox chk = new CheckBox();
            chk.SetBounds(30, 366, ContentHost.Width - 60, 24);
            chk.Font = Brand.FontBody;
            chk.ForeColor = Brand.Ink;
            chk.Text = T("Я принимаю условия лицензионного соглашения", "I accept the terms in the License Agreement");
            chk.Checked = _acceptLicense;
            chk.CheckedChanged += delegate
            {
                _acceptLicense = chk.Checked;
                BtnNext.Enabled = _acceptLicense;
            };
            ContentHost.Controls.Add(chk);

            BtnBack.Visible = true;
            BtnBack.Enabled = true;
            BtnNext.Text = T("Далее", "Next");
            BtnNext.Enabled = _acceptLicense;
            BtnCancel.Enabled = true;
        }

        private string GetFallbackLicenseText()
        {
            return "Apache License\r\nVersion 2.0, January 2004\r\nhttp://www.apache.org/licenses/\r\n\r\nCopyright (c) " + Brand.Publisher + "\r\n\r\nLicensed under the Apache License, Version 2.0 (the \"License\"); you may not use this file except in compliance with the License.";
        }

        private void BuildDirectory()
        {
            HeaderBanner hdr = new HeaderBanner();
            hdr.SetBounds(0, 0, ContentHost.Width, 68);
            hdr.TitleText = T("Папка установки", "Destination Folder");
            hdr.SubtitleText = T("Выберите каталог, в который будет установлен AuraWord.", "Choose the folder where AuraWord will be installed.");
            ContentHost.Controls.Add(hdr);

            int pad = 28;
            int w = ContentHost.Width - pad * 2;

            // Scope card (per-machine x64 vs per-user)
            FluentCard scopeCard = new FluentCard();
            scopeCard.SetBounds(pad, 88, w, 92);

            bool elevated = WinSys.IsElevated();
            Label scTitle = new Label();
            scTitle.SetBounds(16, 12, w - 32, 20);
            scTitle.BackColor = Color.White;
            scTitle.Font = Brand.FontSection;
            scTitle.ForeColor = Brand.Ink;
            scTitle.Text = T("Режим установки", "Installation scope");
            scopeCard.Controls.Add(scTitle);

            RadioButton rbMachine = new RadioButton();
            rbMachine.SetBounds(18, 38, w - 240, 22);
            rbMachine.BackColor = Color.White;
            rbMachine.Text = T("Для всех пользователей (%ProgramFiles%\\AuraWord)", "For all users (%ProgramFiles%\\AuraWord)");
            rbMachine.Checked = _perMachine;

            RadioButton rbUser = new RadioButton();
            rbUser.SetBounds(18, 62, w - 240, 22);
            rbUser.BackColor = Color.White;
            rbUser.Text = T("Только для текущего пользователя (%LOCALAPPDATA%)", "For current user only (%LOCALAPPDATA%)");
            rbUser.Checked = !_perMachine;

            rbMachine.CheckedChanged += delegate
            {
                if (rbMachine.Checked)
                {
                    _perMachine = true;
                    _installDir = GetDefaultInstallDir(true);
                    if (_txtDir != null) _txtDir.Text = _installDir;
                    UpdateSpaceLabel();
                }
            };
            rbUser.CheckedChanged += delegate
            {
                if (rbUser.Checked)
                {
                    _perMachine = false;
                    _installDir = GetDefaultInstallDir(false);
                    if (_txtDir != null) _txtDir.Text = _installDir;
                    UpdateSpaceLabel();
                }
            };

            scopeCard.Controls.Add(rbMachine);
            scopeCard.Controls.Add(rbUser);

            if (!elevated)
            {
                FluentButton btnElev = new FluentButton();
                btnElev.SetBounds(w - 216, 36, 200, 32);
                btnElev.Font = Brand.FontSmall;
                btnElev.Text = T("Перезапустить от админа", "Relaunch as administrator");
                btnElev.Click += delegate
                {
                    if (WinSys.TryRelaunchAsAdmin(Application.ExecutablePath, ""))
                    {
                        Close();
                    }
                };
                scopeCard.Controls.Add(btnElev);
            }
            ContentHost.Controls.Add(scopeCard);

            // Folder picker card
            FluentCard dirCard = new FluentCard();
            dirCard.SetBounds(pad, 196, w, 108);

            Label lblDir = new Label();
            lblDir.SetBounds(16, 14, w - 32, 20);
            lblDir.BackColor = Color.White;
            lblDir.Font = Brand.FontSection;
            lblDir.ForeColor = Brand.Ink;
            lblDir.Text = T("Путь установки:", "Install path:");
            dirCard.Controls.Add(lblDir);

            _txtDir = new TextBox();
            _txtDir.SetBounds(16, 40, w - 138, 28);
            _txtDir.Font = Brand.FontBody;
            _txtDir.Text = _installDir;
            _txtDir.TextChanged += delegate
            {
                _installDir = _txtDir.Text.Trim();
                UpdateSpaceLabel();
            };
            dirCard.Controls.Add(_txtDir);

            FluentButton btnBrowse = new FluentButton();
            btnBrowse.SetBounds(w - 114, 38, 98, 30);
            btnBrowse.Text = T("Обзор...", "Browse...");
            btnBrowse.Click += delegate
            {
                using (FolderBrowserDialog fbd = new FolderBrowserDialog())
                {
                    fbd.SelectedPath = _installDir;
                    fbd.Description = T("Выберите папку для установки AuraWord", "Choose the AuraWord installation folder");
                    if (fbd.ShowDialog(this) == DialogResult.OK)
                    {
                        _installDir = Path.Combine(fbd.SelectedPath, Brand.ProductName);
                        _txtDir.Text = _installDir;
                        UpdateSpaceLabel();
                    }
                }
            };
            dirCard.Controls.Add(btnBrowse);

            _lblSpace = new Label();
            _lblSpace.SetBounds(16, 76, w - 32, 20);
            _lblSpace.BackColor = Color.White;
            _lblSpace.Font = Brand.FontSmall;
            _lblSpace.ForeColor = Brand.Muted;
            dirCard.Controls.Add(_lblSpace);
            ContentHost.Controls.Add(dirCard);

            UpdateSpaceLabel();

            if (_perMachine && !elevated)
            {
                FluentCard note = new FluentCard();
                note.SetBounds(pad, 320, w, 52);
                note.FillColor = Brand.WarnSoft;
                note.BorderColor = Brand.WarnBorder;
                Label nl = new Label();
                nl.SetBounds(14, 9, w - 28, 34);
                nl.BackColor = note.FillColor;
                nl.Font = Brand.FontSmall;
                nl.ForeColor = Brand.Warn;
                nl.Text = T(
                    "Для записи в %ProgramFiles% и HKLM требуются права администратора. Нажмите «Перезапустить от админа» или выберите установку для текущего пользователя.",
                    "Writing to %ProgramFiles% and HKLM requires administrator rights. Click 'Relaunch as administrator' or switch to current-user scope."
                );
                note.Controls.Add(nl);
                ContentHost.Controls.Add(note);
            }

            BtnBack.Visible = true;
            BtnBack.Enabled = true;
            BtnNext.Text = T("Далее", "Next");
            BtnNext.Enabled = true;
            BtnCancel.Enabled = true;
        }

        private void UpdateSpaceLabel()
        {
            if (_lblSpace == null) return;
            long req = 18 * 1024 * 1024;
            if (!string.IsNullOrEmpty(_payloadExe) && File.Exists(_payloadExe))
            {
                try { req = new FileInfo(_payloadExe).Length + 2 * 1024 * 1024; }
                catch { }
            }
            string freeStr = "";
            try
            {
                string root = Path.GetPathRoot(string.IsNullOrEmpty(_installDir) ? "C:\\" : _installDir);
                if (!string.IsNullOrEmpty(root))
                {
                    DriveInfo di = new DriveInfo(root);
                    if (di.IsReady) freeStr = WinSys.FormatBytes(di.AvailableFreeSpace);
                }
            }
            catch { }

            _lblSpace.Text = string.IsNullOrEmpty(freeStr)
                ? T("Требуется примерно: ", "Approx. required: ") + WinSys.FormatBytes(req)
                : T("Требуется примерно: ", "Approx. required: ") + WinSys.FormatBytes(req) + T("   ·   Свободно на диске: ", "   ·   Available: ") + freeStr;
        }

        private void BuildOptions()
        {
            HeaderBanner hdr = new HeaderBanner();
            hdr.SetBounds(0, 0, ContentHost.Width, 68);
            hdr.TitleText = T("Параметры установки", "Install Options");
            hdr.SubtitleText = T("Настройте ярлыки и системную интеграцию AuraWord.", "Configure shortcuts and file association options.");
            ContentHost.Controls.Add(hdr);

            int pad = 28;
            int w = ContentHost.Width - pad * 2;

            Label pathLbl = new Label();
            pathLbl.SetBounds(pad, 84, w, 22);
            pathLbl.Font = Brand.FontSection;
            pathLbl.ForeColor = Brand.Accent;
            pathLbl.Text = (_perMachine ? T("Для всех пользователей (x64): ", "All users (x64): ") : T("Текущий пользователь: ", "Current user: ")) + _installDir;
            ContentHost.Controls.Add(pathLbl);

            FluentCard card = new FluentCard();
            card.SetBounds(pad, 114, w, 212);

            CheckBox cStart = MakeOptCheck(card, 18, 16, w - 36, T("Создать ярлык в меню «Пуск» (AuraWord)", "Create Start Menu shortcut (AuraWord)"), _optStartMenu);
            cStart.CheckedChanged += delegate { _optStartMenu = cStart.Checked; };

            CheckBox cDesk = MakeOptCheck(card, 18, 48, w - 36, T("Создать ярлык на рабочем столе", "Create Desktop shortcut"), _optDesktop);
            cDesk.CheckedChanged += delegate { _optDesktop = cDesk.Checked; };

            CheckBox cDocx = MakeOptCheck(card, 18, 80, w - 36, T("Связать файлы .docx с AuraWord (Открыть с помощью)", "Register .docx in 'Open with' for AuraWord"), _optAssocDocx);
            cDocx.CheckedChanged += delegate { _optAssocDocx = cDocx.Checked; };

            Panel div = new Panel();
            div.SetBounds(18, 114, w - 36, 1);
            div.BackColor = Brand.Border;
            card.Controls.Add(div);

            bool hasExe = !string.IsNullOrEmpty(_payloadExe);
            string buildText = hasExe
                ? T("Пересобрать AuraWord.exe заново (встроенный build_exe)", "Rebuild AuraWord.exe from source (built-in build_exe)")
                : T("Собрать AuraWord.exe перед установкой (встроенный build_exe)", "Build AuraWord.exe before installing (built-in build_exe)");
            CheckBox cBuild = MakeOptCheck(card, 18, 126, w - 36, buildText, _optRebuildExe);
            cBuild.Enabled = _canBuild;
            if (!_canBuild)
            {
                _optRebuildExe = false;
                cBuild.Checked = false;
            }
            cBuild.CheckedChanged += delegate { _optRebuildExe = cBuild.Checked; };

            CheckBox cLaunch = MakeOptCheck(card, 18, 162, w - 36, T("Запустить AuraWord после завершения установки", "Launch AuraWord after setup finishes"), _optLaunchAfter);
            cLaunch.Enabled = hasExe || (_canBuild && _optRebuildExe);
            if (!cLaunch.Enabled)
            {
                _optLaunchAfter = false;
                cLaunch.Checked = false;
            }
            cBuild.CheckedChanged += delegate
            {
                cLaunch.Enabled = !string.IsNullOrEmpty(_payloadExe) || (_canBuild && _optRebuildExe);
                if (!cLaunch.Enabled)
                {
                    _optLaunchAfter = false;
                    cLaunch.Checked = false;
                }
            };
            cLaunch.CheckedChanged += delegate { _optLaunchAfter = cLaunch.Checked; };

            ContentHost.Controls.Add(card);

            Label note = new Label();
            note.SetBounds(pad, 340, w, 38);
            note.Font = Brand.FontSmall;
            note.ForeColor = Brand.Muted;
            note.Text = T(
                "Регистрация .docx добавляет AuraWord только в меню «Открыть с помощью» и не сбрасывает вашу программу по умолчанию. Пользовательские документы и WebView2 не затрагиваются.",
                "The .docx registration adds AuraWord to 'Open with' only and never overrides your default handler. User documents and WebView2 are never touched."
            );
            ContentHost.Controls.Add(note);

            BtnBack.Visible = true;
            BtnBack.Enabled = true;
            BtnNext.Text = T("Установить", "Install");
            BtnNext.Enabled = true;
            BtnCancel.Enabled = true;
        }

        private CheckBox MakeOptCheck(Control parent, int x, int y, int w, string text, bool initial)
        {
            CheckBox cb = new CheckBox();
            cb.SetBounds(x, y, w, 26);
            cb.BackColor = Color.White;
            cb.Font = Brand.FontBody;
            cb.ForeColor = Brand.Ink;
            cb.Text = text;
            cb.Checked = initial;
            parent.Controls.Add(cb);
            return cb;
        }

        private void BuildProgress()
        {
            HeaderBanner hdr = new HeaderBanner();
            hdr.SetBounds(0, 0, ContentHost.Width, 68);
            hdr.TitleText = T("Установка AuraWord...", "Installing AuraWord...");
            hdr.SubtitleText = T("Пожалуйста, подождите, пока мастер завершит настройку.", "Please wait while Setup completes configuration.");
            ContentHost.Controls.Add(hdr);

            int pad = 28;
            int w = ContentHost.Width - pad * 2;

            FluentCard card = new FluentCard();
            card.SetBounds(pad, 92, w, 276);

            _lblProgStatus = new Label();
            _lblProgStatus.SetBounds(18, 20, w - 36, 22);
            _lblProgStatus.BackColor = Color.White;
            _lblProgStatus.Font = Brand.FontSection;
            _lblProgStatus.ForeColor = Brand.Ink;
            _lblProgStatus.Text = T("Подготовка...", "Preparing...");
            card.Controls.Add(_lblProgStatus);

            _progBar = new FluentProgressBar();
            _progBar.SetBounds(18, 52, w - 36, 10);
            _progBar.BarColor = Brand.Accent;
            _progBar.Value = 4;
            card.Controls.Add(_progBar);

            _txtLog = new TextBox();
            _txtLog.SetBounds(18, 78, w - 36, 180);
            _txtLog.Multiline = true;
            _txtLog.ReadOnly = true;
            _txtLog.ScrollBars = ScrollBars.Vertical;
            _txtLog.BorderStyle = BorderStyle.FixedSingle;
            _txtLog.BackColor = Color.FromArgb(250, 250, 250);
            _txtLog.ForeColor = Brand.Ink;
            _txtLog.Font = Brand.FontMono;
            card.Controls.Add(_txtLog);

            ContentHost.Controls.Add(card);

            BtnBack.Visible = false;
            BtnNext.Enabled = false;
            BtnNext.Text = T("Далее", "Next");
            BtnCancel.Enabled = false;

            BeginInstallWorker();
        }

        private void LogUi(string msg, int pct)
        {
            if (IsDisposed) return;
            if (InvokeRequired)
            {
                BeginInvoke(new Action(delegate { LogUi(msg, pct); }));
                return;
            }
            if (_lblProgStatus != null) _lblProgStatus.Text = msg;
            if (_progBar != null) _progBar.Value = pct;
            if (_txtLog != null)
            {
                _txtLog.AppendText("• " + msg + "\r\n");
            }
        }

        private void BeginInstallWorker()
        {
            _isRunning = true;
            _installSucceeded = false;
            _lastError = "";
            _summaryLines.Clear();

            ThreadPool.QueueUserWorkItem(delegate
            {
                try
                {
                    // Guard against running AuraWord process
                    while (WinSys.IsAuraWordRunning())
                    {
                        DialogResult dr = DialogResult.Cancel;
                        Invoke(new Action(delegate
                        {
                            dr = MessageBox.Show(
                                this,
                                T("AuraWord сейчас запущен. Закройте приложение и нажмите «Повторить», чтобы продолжить установку.",
                                  "AuraWord is currently running. Close it and click Retry to continue."),
                                Brand.ProductName,
                                MessageBoxButtons.RetryCancel,
                                MessageBoxIcon.Exclamation
                            );
                        }));
                        if (dr != DialogResult.Retry)
                        {
                            throw new OperationCanceledException(T("Установка отменена пользователем.", "Installation cancelled by user."));
                        }
                    }

                    // Built-in build_exe step (replaces former BUILD_EXE.bat)
                    bool needBuild = _canBuild && (_optRebuildExe || string.IsNullOrEmpty(_payloadExe) || !File.Exists(_payloadExe));
                    if (needBuild)
                    {
                        RunBuildExe();
                        _payloadExe = FindPayloadExe(_baseDir);
                    }

                    RegistryHive hive = _perMachine ? RegistryHive.LocalMachine : RegistryHive.CurrentUser;
                    LogUi(T("Проверка прав и создание каталога установки...", "Creating installation directory..."), 64);
                    if (!Directory.Exists(_installDir)) Directory.CreateDirectory(_installDir);
                    Thread.Sleep(100);

                    string installedMainExe = Path.Combine(_installDir, Brand.MainExeName);
                    if (!string.IsNullOrEmpty(_payloadExe) && File.Exists(_payloadExe))
                    {
                        LogUi(T("Копирование AuraWord.exe...", "Copying AuraWord.exe..."), 72);
                        File.Copy(_payloadExe, installedMainExe, true);
                        _summaryLines.Add(T("Установлен файл: ", "Installed binary: ") + installedMainExe);
                    }
                    else
                    {
                        string missingMsg = T(
                            "Бинарный файл AuraWord.exe не найден (требуются Node.js LTS и Rust). Установка отменена.",
                            "AuraWord.exe binary not found (Node.js LTS and Rust are required). Installation aborted."
                        );
                        LogUi(missingMsg, 72);
                        _summaryLines.Add(missingMsg);
                        throw new FileNotFoundException(missingMsg, installedMainExe);
                    }
                    Thread.Sleep(100);

                    if (!string.IsNullOrEmpty(_licenseFile) && File.Exists(_licenseFile))
                    {
                        LogUi(T("Копирование LICENSE...", "Copying LICENSE..."), 50);
                        File.Copy(_licenseFile, Path.Combine(_installDir, "LICENSE"), true);
                    }

                    string installedUninst = Path.Combine(_installDir, "uninstall.exe");
                    if (!string.IsNullOrEmpty(_uninstallerSrc) && File.Exists(_uninstallerSrc))
                    {
                        LogUi(T("Установка программы удаления (uninstall.exe)...", "Copying uninstaller (uninstall.exe)..."), 62);
                        File.Copy(_uninstallerSrc, installedUninst, true);
                        _summaryLines.Add(T("Деинсталлятор: ", "Uninstaller: ") + installedUninst);
                    }
                    Thread.Sleep(120);

                    // Shortcuts
                    string programsDir = _perMachine
                        ? Environment.GetFolderPath(Environment.SpecialFolder.CommonPrograms)
                        : Environment.GetFolderPath(Environment.SpecialFolder.Programs);
                    string desktopDir = _perMachine
                        ? Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory)
                        : Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);

                    if (_optStartMenu && File.Exists(installedMainExe))
                    {
                        LogUi(T("Создание ярлыка в меню «Пуск»...", "Creating Start Menu shortcut..."), 74);
                        string smLnk = Path.Combine(programsDir, Brand.ProductName, Brand.ProductName + ".lnk");
                        WinSys.CreateShortcut(smLnk, installedMainExe, _installDir, Brand.ProductName);
                        _summaryLines.Add(T("Ярлык в меню «Пуск»: создан", "Start Menu shortcut: created"));
                    }

                    if (_optDesktop && File.Exists(installedMainExe))
                    {
                        LogUi(T("Создание ярлыка на рабочем столе...", "Creating Desktop shortcut..."), 80);
                        string dkLnk = Path.Combine(desktopDir, Brand.ProductName + ".lnk");
                        WinSys.CreateShortcut(dkLnk, installedMainExe, _installDir, Brand.ProductName);
                        _summaryLines.Add(T("Ярлык на рабочем столе: создан", "Desktop shortcut: created"));
                    }

                    // Registry metadata
                    LogUi(T("Запись метаданных в реестр Windows...", "Writing Windows registry metadata..."), 88);
                    long sizeKb = Math.Max(1, WinSys.GetDirectorySizeBytes(_installDir) / 1024);
                    WinSys.WriteRegStr(hive, Brand.AppRegKey, "InstallDir", _installDir);
                    WinSys.WriteRegStr(hive, Brand.UninstallRegKey, "DisplayName", Brand.ProductName);
                    WinSys.WriteRegStr(hive, Brand.UninstallRegKey, "Publisher", Brand.Publisher);
                    WinSys.WriteRegStr(hive, Brand.UninstallRegKey, "DisplayVersion", Brand.Version);
                    WinSys.WriteRegStr(hive, Brand.UninstallRegKey, "InstallLocation", _installDir);
                    if (File.Exists(installedUninst))
                    {
                        WinSys.WriteRegStr(hive, Brand.UninstallRegKey, "UninstallString", "\"" + installedUninst + "\"");
                        WinSys.WriteRegStr(hive, Brand.UninstallRegKey, "QuietUninstallString", "\"" + installedUninst + "\" /S");
                    }
                    if (File.Exists(installedMainExe))
                    {
                        WinSys.WriteRegStr(hive, Brand.UninstallRegKey, "DisplayIcon", installedMainExe + ",0");
                    }
                    WinSys.WriteRegDword(hive, Brand.UninstallRegKey, "EstimatedSize", (int)Math.Min(int.MaxValue, sizeKb));
                    WinSys.WriteRegDword(hive, Brand.UninstallRegKey, "NoModify", 1);
                    WinSys.WriteRegDword(hive, Brand.UninstallRegKey, "NoRepair", 1);

                    if (_optAssocDocx && File.Exists(installedMainExe))
                    {
                        string progBase = @"Software\Classes\" + Brand.ProgId;
                        WinSys.WriteRegStr(hive, progBase, "", T("Документ Word (AuraWord)", "Word Document (AuraWord)"));
                        WinSys.WriteRegStr(hive, progBase + @"\DefaultIcon", "", installedMainExe + ",0");
                        WinSys.WriteRegStr(hive, progBase + @"\shell\open\command", "", "\"" + installedMainExe + "\" \"%1\"");
                        WinSys.WriteRegStr(hive, @"Software\Classes\.docx\OpenWithProgids", Brand.ProgId, "");
                        _summaryLines.Add(T("Интеграция .docx: добавлена в «Открыть с помощью»", ".docx integration: added to 'Open with'"));
                    }

                    LogUi(T("Очистка временных файлов...", "Cleaning temporary files..."), 96);
                    WinSys.CleanAppTemp();
                    Thread.Sleep(150);

                    LogUi(T("Готово!", "Done!"), 100);
                    _installSucceeded = true;
                }
                catch (Exception ex)
                {
                    _lastError = ex.Message;
                    WinSys.CleanAppTemp();
                    if (!_hadPrevInstall) RollbackFreshInstall();
                    LogUi(T("Ошибка: ", "Error: ") + ex.Message, 100);
                }

                if (!IsDisposed)
                {
                    BeginInvoke(new Action(delegate
                    {
                        _isRunning = false;
                        ShowStep(5);
                    }));
                }
            });
        }

        private void RunBuildExe()
        {
            string appDir = Path.Combine(_baseDir, "auraword");
            LogUi(T("Запуск сборки AuraWord.exe (scripts\\build-exe.mjs)...", "Building AuraWord.exe (scripts\\build-exe.mjs)..."), 12);

            ProcessStartInfo psi = new ProcessStartInfo();
            psi.FileName = _nodePath;
            psi.Arguments = "\"" + _buildScriptPath + "\" --no-open --no-pause";
            psi.WorkingDirectory = appDir;
            psi.UseShellExecute = false;
            psi.CreateNoWindow = true;
            psi.RedirectStandardOutput = true;
            psi.RedirectStandardError = true;
            psi.StandardOutputEncoding = Encoding.UTF8;
            psi.StandardErrorEncoding = Encoding.UTF8;
            psi.EnvironmentVariables["PATH"] = WinSys.GetAugmentedPath();
            psi.EnvironmentVariables["NO_COLOR"] = "1";
            psi.EnvironmentVariables["FORCE_COLOR"] = "0";

            int pct = 14;
            object sync = new object();
            List<string> lines = new List<string>();

            using (Process proc = new Process())
            {
                proc.StartInfo = psi;
                proc.OutputDataReceived += delegate(object s, DataReceivedEventArgs e)
                {
                    if (!string.IsNullOrEmpty(e.Data))
                    {
                        string clean = e.Data.Trim();
                        lock (sync)
                        {
                            lines.Add(clean);
                            if (pct < 58) pct += 1;
                            LogUi(clean, pct);
                        }
                    }
                };
                proc.ErrorDataReceived += delegate(object s, DataReceivedEventArgs e)
                {
                    if (!string.IsNullOrEmpty(e.Data))
                    {
                        string clean = e.Data.Trim();
                        lock (sync)
                        {
                            lines.Add("[stderr] " + clean);
                            LogUi(clean, pct);
                        }
                    }
                };

                proc.Start();
                proc.BeginOutputReadLine();
                proc.BeginErrorReadLine();
                const int buildTimeoutMs = 1200000; // 20 minutes
                bool exited = proc.WaitForExit(buildTimeoutMs);
                if (!exited)
                {
                    try { proc.Kill(); } catch { }
                    lock (sync)
                    {
                        lines.Add("[timeout] Build exceeded 20 minutes and was terminated.");
                        _fullLogText = string.Join("\r\n", lines.ToArray());
                    }
                    try
                    {
                        File.WriteAllText(Path.Combine(_baseDir, "AuraWord-build-error.log"), _fullLogText, Encoding.UTF8);
                    }
                    catch { }
                    throw new TimeoutException(T(
                        "Превышено время ожидания сборки AuraWord.exe (20 мин). Проверьте AuraWord-build-error.log.",
                        "AuraWord.exe build timed out after 20 minutes. Check AuraWord-build-error.log."
                    ));
                }
                proc.WaitForExit(); // flush async output/error buffers

                lock (sync)
                {
                    _fullLogText = string.Join("\r\n", lines.ToArray());
                }

                if (proc.ExitCode != 0)
                {
                    string reason = "";
                    string hint = "";
                    lock (sync)
                    {
                        for (int i = 0; i < lines.Count; i++)
                        {
                            string ln = lines[i];
                            if (ln.StartsWith("Причина:") || ln.StartsWith("[stderr] Причина:")) reason = ln.Replace("[stderr] ", "");
                            if (ln.StartsWith("Что делать:") || ln.StartsWith("[stderr] Что делать:")) hint = ln.Replace("[stderr] ", "");
                        }
                        if (string.IsNullOrEmpty(reason))
                        {
                            int start = Math.Max(0, lines.Count - 8);
                            for (int i = start; i < lines.Count; i++)
                            {
                                if (!string.IsNullOrEmpty(lines[i])) reason += (reason.Length > 0 ? "\r\n" : "") + lines[i];
                            }
                        }
                    }
                    try
                    {
                        File.WriteAllText(Path.Combine(_baseDir, "AuraWord-build-error.log"), _fullLogText, Encoding.UTF8);
                    }
                    catch { }

                    string msg = T("Сборка AuraWord.exe завершилась с ошибкой (код " + proc.ExitCode + ").",
                                   "AuraWord.exe build failed (exit code " + proc.ExitCode + ").");
                    if (!string.IsNullOrEmpty(reason)) msg += "\r\n\r\n" + reason;
                    if (!string.IsNullOrEmpty(hint)) msg += "\r\n" + hint;
                    throw new InvalidOperationException(msg);
                }
            }

            LogUi(T("Сборка AuraWord.exe завершена успешно.", "AuraWord.exe built successfully."), 60);
        }

        private void RollbackFreshInstall()
        {
            try
            {
                RegistryHive hive = _perMachine ? RegistryHive.LocalMachine : RegistryHive.CurrentUser;
                string[] files = new string[] { Brand.MainExeName, "WebView2Loader.dll", "LICENSE", "uninstall.exe" };
                for (int i = 0; i < files.Length; i++)
                {
                    string f = Path.Combine(_installDir, files[i]);
                    if (File.Exists(f)) { try { File.Delete(f); } catch { } }
                }
                try { if (Directory.Exists(_installDir) && Directory.GetFileSystemEntries(_installDir).Length == 0) Directory.Delete(_installDir); } catch { }
                WinSys.DeleteRegValue(hive, @"Software\Classes\.docx\OpenWithProgids", Brand.ProgId);
                WinSys.DeleteRegTree(hive, @"Software\Classes\" + Brand.ProgId);
                WinSys.DeleteRegTree(hive, Brand.UninstallRegKey);
                WinSys.DeleteRegTree(hive, Brand.AppRegKey);
            }
            catch { }
        }

        private void BuildFinish()
        {
            SidebarPanel side = new SidebarPanel();
            side.SetBounds(0, 0, 220, ContentHost.Height);
            side.IsUninstall = false;
            ContentHost.Controls.Add(side);

            int x = 248;
            int w = ContentHost.Width - x - 28;

            Panel badge = new Panel();
            badge.SetBounds(x, 36, 46, 46);
            badge.BackColor = Brand.Bg;
            string badgeGlyph = _installSucceeded ? "✓" : "!";
            Color badgeFg = _installSucceeded ? Brand.Success : Brand.Danger;
            Color badgeBg = _installSucceeded ? Brand.SuccessSoft : Brand.DangerSoft;
            Color badgeBorder = _installSucceeded ? Brand.SuccessBorder : Brand.DangerBorder;
            badge.Paint += delegate(object s, PaintEventArgs pe)
            {
                pe.Graphics.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
                pe.Graphics.TextRenderingHint = System.Drawing.Text.TextRenderingHint.ClearTypeGridFit;
                using (SolidBrush br = new SolidBrush(badgeBg))
                using (Pen pn = new Pen(badgeBorder, 1.5f))
                {
                    pe.Graphics.FillEllipse(br, 1, 1, 43, 43);
                    pe.Graphics.DrawEllipse(pn, 1, 1, 43, 43);
                }
                using (Font bf = new Font("Segoe UI", 21f, FontStyle.Bold))
                using (StringFormat sf = new StringFormat())
                using (SolidBrush tb = new SolidBrush(badgeFg))
                {
                    sf.Alignment = StringAlignment.Center;
                    sf.LineAlignment = StringAlignment.Center;
                    pe.Graphics.DrawString(badgeGlyph, bf, tb, new RectangleF(0, 0, 46, 46), sf);
                }
            };
            ContentHost.Controls.Add(badge);

            Label h1 = new Label();
            h1.SetBounds(x + 56, 36, w - 56, 46);
            h1.Font = Brand.FontTitle;
            h1.ForeColor = Brand.Ink;
            h1.TextAlign = ContentAlignment.MiddleLeft;
            h1.Text = _installSucceeded
                ? T("Установка завершена", "Setup complete")
                : T("Установка не завершена", "Setup did not complete");
            ContentHost.Controls.Add(h1);

            FluentCard card = new FluentCard();
            card.SetBounds(x, 96, w, _installSucceeded ? 182 : 230);

            if (_installSucceeded)
            {
                Label sum = new Label();
                sum.SetBounds(16, 14, w - 32, 154);
                sum.BackColor = Color.White;
                sum.Font = Brand.FontBody;
                sum.ForeColor = Brand.Ink;
                string text = T("Папка: ", "Folder: ") + _installDir + "\n\n";
                for (int i = 0; i < _summaryLines.Count; i++) text += "• " + _summaryLines[i] + "\n";
                sum.Text = text;
                card.Controls.Add(sum);
            }
            else
            {
                TextBox errBox = new TextBox();
                errBox.SetBounds(12, 12, w - 24, 206);
                errBox.Multiline = true;
                errBox.ReadOnly = true;
                errBox.ScrollBars = ScrollBars.Vertical;
                errBox.BorderStyle = BorderStyle.None;
                errBox.BackColor = Color.White;
                errBox.ForeColor = Brand.Danger;
                errBox.Font = Brand.FontSmall;
                string detail = _lastError + "\r\n\r\n" + T(
                    "Полный лог сохранён в AuraWord-build-error.log рядом с INSTALLER.bat.",
                    "Full log saved to AuraWord-build-error.log next to INSTALLER.bat."
                );
                if (!string.IsNullOrEmpty(_fullLogText))
                {
                    detail += "\r\n\r\n--- LOG ---\r\n" + _fullLogText;
                }
                errBox.Text = detail;
                errBox.SelectionStart = 0;
                errBox.SelectionLength = 0;
                card.Controls.Add(errBox);

                FluentButton btnCopy = new FluentButton();
                btnCopy.SetBounds(x, 336, 148, 30);
                btnCopy.Font = Brand.FontSmall;
                btnCopy.Text = T("Копировать лог", "Copy log");
                btnCopy.Click += delegate
                {
                    try
                    {
                        Clipboard.SetText(errBox.Text);
                        btnCopy.Text = T("Скопировано ✓", "Copied ✓");
                    }
                    catch { }
                };
                ContentHost.Controls.Add(btnCopy);
            }
            ContentHost.Controls.Add(card);

            string installedMainExe = Path.Combine(_installDir, Brand.MainExeName);
            _chkFinishLaunch = new CheckBox();
            _chkFinishLaunch.SetBounds(x, 294, w, 26);
            _chkFinishLaunch.Font = Brand.FontBody;
            _chkFinishLaunch.ForeColor = Brand.Ink;
            _chkFinishLaunch.Text = T("Запустить AuraWord", "Launch AuraWord");
            _chkFinishLaunch.Visible = _installSucceeded && File.Exists(installedMainExe);
            _chkFinishLaunch.Checked = _optLaunchAfter && _chkFinishLaunch.Visible;
            ContentHost.Controls.Add(_chkFinishLaunch);

            BtnBack.Visible = false;
            BtnNext.Enabled = true;
            BtnNext.Text = T("Готово", "Finish");
            BtnCancel.Enabled = false;
        }

        protected override void OnBackClicked()
        {
            if (_step > 0 && _step < 4) ShowStep(_step - 1);
        }

        protected override void OnNextClicked()
        {
            if (_step == 0) ShowStep(1);
            else if (_step == 1 && _acceptLicense) ShowStep(2);
            else if (_step == 2)
            {
                if (string.IsNullOrEmpty(_installDir))
                {
                    MessageBox.Show(this, T("Укажите корректный путь установки.", "Please enter a valid installation path."), Brand.ProductName, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return;
                }
                ShowStep(3);
            }
            else if (_step == 3)
            {
                if (_perMachine && !WinSys.IsElevated())
                {
                    DialogResult dr = MessageBox.Show(
                        this,
                        T("Для установки в %ProgramFiles% нужны права администратора. Перезапустить мастер с повышением прав?",
                          "Administrator privileges are required to install to %ProgramFiles%. Relaunch elevated now?"),
                        Brand.ProductName,
                        MessageBoxButtons.YesNo,
                        MessageBoxIcon.Question
                    );
                    if (dr == DialogResult.Yes && WinSys.TryRelaunchAsAdmin(Application.ExecutablePath, ""))
                    {
                        Close();
                    }
                    return;
                }
                ShowStep(4);
            }
            else if (_step == 5)
            {
                if (_chkFinishLaunch != null && _chkFinishLaunch.Visible && _chkFinishLaunch.Checked)
                {
                    string exe = Path.Combine(_installDir, Brand.MainExeName);
                    if (File.Exists(exe))
                    {
                        try { Process.Start(exe); } catch { }
                    }
                }
                Close();
            }
        }

        protected override void OnCancelClicked()
        {
            if (_isRunning) return;
            if (_step > 0 && _step < 5)
            {
                DialogResult dr = MessageBox.Show(
                    this,
                    T("Вы действительно хотите отменить установку AuraWord?", "Are you sure you want to cancel AuraWord Setup?"),
                    Brand.ProductName,
                    MessageBoxButtons.YesNo,
                    MessageBoxIcon.Question
                );
                if (dr != DialogResult.Yes) return;
            }
            Close();
        }
    }

    internal static class SetupProgram
    {
        [STAThread]
        public static int Main(string[] args)
        {
            NativeMethods.EnableDpi();
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            bool silent = false;
            if (args != null)
            {
                for (int i = 0; i < args.Length; i++)
                {
                    if (string.Equals(args[i], "/S", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(args[i], "/silent", StringComparison.OrdinalIgnoreCase))
                    {
                        silent = true;
                    }
                }
            }

            if (silent)
            {
                return RunSilentInstall();
            }

            Application.Run(new SetupForm());
            return 0;
        }

        private static int RunSilentInstall()
        {
            try
            {
                if (WinSys.IsAuraWordRunning()) return 2;
                bool elev = WinSys.IsElevated();
                RegistryHive hive = elev ? RegistryHive.LocalMachine : RegistryHive.CurrentUser;
                string dir = elev
                    ? Path.Combine(WinSys.GetProgramFilesX64(), Brand.ProductName)
                    : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", Brand.ProductName);
                string baseDir = WinSys.SafeGetBaseDir();
                if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
                string[] cands = new string[]
                {
                    Path.Combine(baseDir, "AuraWord.exe"),
                    Path.Combine(baseDir, "auraword.exe"),
                    Path.Combine(baseDir, "artifacts", "windows", "AuraWord.exe"),
                    Path.Combine(baseDir, "auraword", "target", "release", "auraword.exe")
                };
                for (int i = 0; i < cands.Length; i++)
                {
                    if (File.Exists(cands[i]))
                    {
                        File.Copy(cands[i], Path.Combine(dir, Brand.MainExeName), true);
                        break;
                    }
                }
                string un = Path.Combine(baseDir, "AuraWord-Uninstall.exe");
                if (File.Exists(un)) File.Copy(un, Path.Combine(dir, "uninstall.exe"), true);
                WinSys.WriteRegStr(hive, Brand.AppRegKey, "InstallDir", dir);
                WinSys.CleanAppTemp();
                return 0;
            }
            catch
            {
                return 1;
            }
        }
    }
}
