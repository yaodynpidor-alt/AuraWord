// AuraWord GUI Uninstaller Wizard (Fluent WinForms, RU + EN).
// Compiled instantaneously into AuraWord-Uninstall.exe by INSTALLER.bat / UNINSTALLER.bat via built-in .NET 4.x csc.exe.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace AuraWord.Installer
{
    internal sealed class UninstallForm : WizardFormBase
    {
        private bool _ru = true;
        private int _step; // 0=Welcome, 1=Options, 2=Progress, 3=Finish
        private string _installDir = "";
        private string _installedVer = "";
        private bool _fromMachine;
        private bool _fromUser;
        private bool _cleanUserData; // Single unchecked checkbox per AW006_INSTALLER_UI_SPEC.md
        private bool _isRunning;
        private bool _succeeded;
        private string _lastError = "";
        private List<string> _removedItems = new List<string>();
        private FluentProgressBar _progBar;
        private Label _lblProgStatus;
        private TextBox _txtLog;
        private bool _selfCleanupOnExit;

        public UninstallForm() : base("AuraWord — Удаление программы", true)
        {
            DetectInstallation();
            ShowStep(0);
        }

        private string T(string ru, string en) { return _ru ? ru : en; }

        private void DetectInstallation()
        {
            string lmDir = WinSys.ReadRegStr(RegistryHive.LocalMachine, RegistryView.Registry64, Brand.AppRegKey, "InstallDir");
            string cuDir = WinSys.ReadRegStr(RegistryHive.CurrentUser, RegistryView.Registry64, Brand.AppRegKey, "InstallDir");
            string lmUn = WinSys.ReadRegStr(RegistryHive.LocalMachine, RegistryView.Registry64, Brand.UninstallRegKey, "InstallLocation");
            string cuUn = WinSys.ReadRegStr(RegistryHive.CurrentUser, RegistryView.Registry64, Brand.UninstallRegKey, "InstallLocation");

            _fromMachine = !string.IsNullOrEmpty(lmDir) || !string.IsNullOrEmpty(lmUn);
            _fromUser = !string.IsNullOrEmpty(cuDir) || !string.IsNullOrEmpty(cuUn);

            if (!string.IsNullOrEmpty(lmDir)) _installDir = lmDir;
            else if (!string.IsNullOrEmpty(lmUn)) _installDir = lmUn;
            else if (!string.IsNullOrEmpty(cuDir)) _installDir = cuDir;
            else if (!string.IsNullOrEmpty(cuUn)) _installDir = cuUn;
            else
            {
                string ownDir = WinSys.SafeGetBaseDir();
                string ownName = Path.GetFileName(Application.ExecutablePath);
                if (string.Equals(ownName, "uninstall.exe", StringComparison.OrdinalIgnoreCase))
                {
                    _installDir = ownDir;
                }
            }

            _installedVer = WinSys.ReadRegStr(RegistryHive.LocalMachine, RegistryView.Registry64, Brand.UninstallRegKey, "DisplayVersion");
            if (string.IsNullOrEmpty(_installedVer))
                _installedVer = WinSys.ReadRegStr(RegistryHive.CurrentUser, RegistryView.Registry64, Brand.UninstallRegKey, "DisplayVersion");
            if (string.IsNullOrEmpty(_installedVer)) _installedVer = Brand.Version;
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
            Dots.TotalSteps = 4;
            Dots.CurrentStep = step;
            Dots.Invalidate();
            TitleLabel.Text = T("AuraWord — Удаление программы", "AuraWord — Uninstall");
            BtnCancel.Text = T("Отмена", "Cancel");
            BtnBack.Text = T("Назад", "Back");
            ClearContent();

            if (step == 0) BuildWelcome();
            else if (step == 1) BuildOptions();
            else if (step == 2) BuildProgress();
            else BuildFinish();
        }

        private void BuildWelcome()
        {
            SidebarPanel side = new SidebarPanel();
            side.SetBounds(0, 0, 220, ContentHost.Height);
            side.IsUninstall = true;
            side.BadgeText = T("Удаление · x64", "Uninstall · x64");
            ContentHost.Controls.Add(side);

            int x = 248;
            int w = ContentHost.Width - x - 28;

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
            h1.Text = T("Удаление\nAuraWord", "Uninstall\nAuraWord");
            ContentHost.Controls.Add(h1);

            Label desc = new Label();
            desc.SetBounds(x, 110, w, 46);
            desc.Font = Brand.FontBody;
            desc.ForeColor = Brand.Muted;
            desc.Text = T(
                "Мастер аккуратно удалит файлы программы, ярлыки и системные записи реестра AuraWord.",
                "This wizard will safely remove AuraWord program files, shortcuts, and registry entries."
            );
            ContentHost.Controls.Add(desc);

            bool found = !string.IsNullOrEmpty(_installDir);
            FluentCard info = new FluentCard();
            info.SetBounds(x, 174, w, 96);
            info.FillColor = found ? Color.White : Brand.WarnSoft;
            info.BorderColor = found ? Brand.Border : Brand.WarnBorder;

            Label it = new Label();
            it.SetBounds(16, 12, w - 32, 20);
            it.BackColor = info.FillColor;
            it.Font = Brand.FontSection;
            it.ForeColor = found ? Brand.Ink : Brand.Warn;
            it.Text = found
                ? T("Найдена установка AuraWord " + _installedVer, "Detected AuraWord " + _installedVer)
                : T("Установленный экземпляр не найден", "No installed copy detected");
            info.Controls.Add(it);

            Label id = new Label();
            id.SetBounds(16, 36, w - 32, 48);
            id.BackColor = info.FillColor;
            id.Font = Brand.FontSmall;
            id.ForeColor = Brand.Muted;
            if (found)
            {
                string sz = Directory.Exists(_installDir) ? WinSys.FormatBytes(WinSys.GetDirectorySizeBytes(_installDir)) : "—";
                id.Text = T("Папка: ", "Folder: ") + _installDir + "\n" +
                          T("Размер: ", "Size: ") + sz + "\n" +
                          T("Область: ", "Scope: ") + (_fromMachine ? T("все пользователи (HKLM)", "all users (HKLM)") : T("текущий пользователь (HKCU)", "current user (HKCU)"));
            }
            else
            {
                id.Text = T(
                    "В реестре Windows записей AuraWord не обнаружено. Вы всё равно можете очистить временные файлы и (при желании) настройки пользователя.",
                    "No AuraWord registry records were found. You can still clean temporary files and optionally remove user settings."
                );
            }
            info.Controls.Add(id);
            ContentHost.Controls.Add(info);

            FluentCard safe = new FluentCard();
            safe.SetBounds(x, 286, w, 58);
            safe.FillColor = Brand.SuccessSoft;
            safe.BorderColor = Brand.SuccessBorder;
            Label sl = new Label();
            sl.SetBounds(14, 10, w - 28, 38);
            sl.BackColor = safe.FillColor;
            sl.Font = Brand.FontSmall;
            sl.ForeColor = Brand.Success;
            sl.Text = T(
                "Ваши документы (.docx) и системный компонент Microsoft Edge WebView2 НИКОГДА не удаляются.",
                "Your documents (.docx) and Microsoft Edge WebView2 Runtime are NEVER deleted."
            );
            safe.Controls.Add(sl);
            ContentHost.Controls.Add(safe);

            BtnBack.Visible = false;
            BtnNext.Enabled = true;
            BtnNext.Text = T("Далее", "Next");
            BtnCancel.Enabled = true;
        }

        private void BuildOptions()
        {
            HeaderBanner hdr = new HeaderBanner();
            hdr.SetBounds(0, 0, ContentHost.Width, 68);
            hdr.IsUninstall = true;
            hdr.TitleText = T("Параметры очистки", "Cleanup Options");
            hdr.SubtitleText = T("Выберите, нужно ли удалить пользовательские настройки и кэш.", "Choose whether to also remove user settings and cache.");
            ContentHost.Controls.Add(hdr);

            int pad = 28;
            int w = ContentHost.Width - pad * 2;

            FluentCard summary = new FluentCard();
            summary.SetBounds(pad, 88, w, 114);
            Label st = new Label();
            st.SetBounds(16, 12, w - 32, 20);
            st.BackColor = Color.White;
            st.Font = Brand.FontSection;
            st.ForeColor = Brand.Ink;
            st.Text = T("Будут удалены:", "Will be removed:");
            Label sb = new Label();
            sb.SetBounds(16, 36, w - 32, 68);
            sb.BackColor = Color.White;
            sb.Font = Brand.FontBody;
            sb.ForeColor = Brand.Muted;
            sb.Text = T(
                "• Файлы программы AuraWord и uninstaller\n• Ярлыки в меню «Пуск» и на рабочем столе\n• Записи реестра и пункт «Открыть с помощью» для .docx\n• Временные файлы %TEMP%\\AuraWord",
                "• AuraWord program files and uninstaller\n• Start Menu and Desktop shortcuts\n• Registry metadata and .docx 'Open with' entry\n• Temporary files in %TEMP%\\AuraWord"
            );
            summary.Controls.Add(st);
            summary.Controls.Add(sb);
            ContentHost.Controls.Add(summary);

            // Single unchecked optional checkbox (matches AW006_INSTALLER_UI_SPEC.md)
            FluentCard opt = new FluentCard();
            opt.SetBounds(pad, 218, w, 98);
            opt.FillColor = _cleanUserData ? Brand.DangerSoft : Brand.Surface;
            opt.BorderColor = _cleanUserData ? Brand.DangerBorder : Brand.Border;

            CheckBox chk = new CheckBox();
            chk.SetBounds(18, 16, w - 36, 26);
            chk.BackColor = opt.FillColor;
            chk.Font = Brand.FontSection;
            chk.ForeColor = Brand.Ink;
            chk.Text = T("Удалить настройки и кэш AuraWord", "Remove AuraWord settings and cache");
            chk.Checked = _cleanUserData;

            Label note = new Label();
            note.SetBounds(36, 46, w - 52, 40);
            note.BackColor = opt.FillColor;
            note.Font = Brand.FontSmall;
            note.ForeColor = Brand.Muted;
            note.Text = T(
                "Если флажок снят, ваши настройки, шаблоны и файлы автовосстановления (%APPDATA% / %LOCALAPPDATA%) сохранятся.\nВаши документы (.docx) и Microsoft Edge WebView2 НИКОГДА не удаляются.",
                "If unchecked, your settings, templates, and AutoRecover files (%APPDATA% / %LOCALAPPDATA%) are preserved.\nYour documents (.docx) and Microsoft Edge WebView2 are NEVER removed."
            );

            chk.CheckedChanged += delegate
            {
                _cleanUserData = chk.Checked;
                opt.FillColor = _cleanUserData ? Brand.DangerSoft : Brand.Surface;
                opt.BorderColor = _cleanUserData ? Brand.DangerBorder : Brand.Border;
                chk.BackColor = opt.FillColor;
                note.BackColor = opt.FillColor;
                opt.Invalidate();
            };

            opt.Controls.Add(chk);
            opt.Controls.Add(note);
            ContentHost.Controls.Add(opt);

            if (_fromMachine && !WinSys.IsElevated())
            {
                FluentButton btnElev = new FluentButton();
                btnElev.SetBounds(pad, 332, 224, 30);
                btnElev.Font = Brand.FontSmall;
                btnElev.Text = T("Перезапустить от имени администратора", "Relaunch as administrator");
                btnElev.Click += delegate
                {
                    if (WinSys.TryRelaunchAsAdmin(Application.ExecutablePath, "")) Close();
                };
                ContentHost.Controls.Add(btnElev);
            }

            BtnBack.Visible = true;
            BtnBack.Enabled = true;
            BtnNext.Text = T("Удалить", "Uninstall");
            BtnNext.Enabled = true;
            BtnCancel.Enabled = true;
        }

        private void BuildProgress()
        {
            HeaderBanner hdr = new HeaderBanner();
            hdr.SetBounds(0, 0, ContentHost.Width, 68);
            hdr.IsUninstall = true;
            hdr.TitleText = T("Удаление AuraWord...", "Removing AuraWord...");
            hdr.SubtitleText = T("Пожалуйста, подождите, пока мастер удалит компоненты.", "Please wait while components are removed.");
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
            _lblProgStatus.Text = T("Проверка запущенных процессов...", "Checking running processes...");
            card.Controls.Add(_lblProgStatus);

            _progBar = new FluentProgressBar();
            _progBar.SetBounds(18, 52, w - 36, 10);
            _progBar.BarColor = Brand.Danger;
            _progBar.Value = 8;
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

            BeginUninstallWorker();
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
            if (_txtLog != null) _txtLog.AppendText("• " + msg + "\r\n");
        }

        private void BeginUninstallWorker()
        {
            _isRunning = true;
            _succeeded = false;
            _lastError = "";
            _removedItems.Clear();

            ThreadPool.QueueUserWorkItem(delegate
            {
                try
                {
                    while (WinSys.IsAuraWordRunning())
                    {
                        DialogResult dr = DialogResult.Cancel;
                        Invoke(new Action(delegate
                        {
                            dr = MessageBox.Show(
                                this,
                                T("AuraWord сейчас запущен. Закройте приложение и нажмите «Повторить», чтобы продолжить удаление.",
                                  "AuraWord is currently running. Close it and click Retry to continue uninstalling."),
                                Brand.ProductName,
                                MessageBoxButtons.RetryCancel,
                                MessageBoxIcon.Exclamation
                            );
                        }));
                        if (dr != DialogResult.Retry)
                        {
                            throw new OperationCanceledException(T("Удаление отменено пользователем.", "Uninstall cancelled by user."));
                        }
                    }

                    LogUi(T("Удаление ярлыков...", "Removing shortcuts..."), 22);
                    RemoveShortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory), Brand.ProductName + ".lnk"));
                    RemoveShortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Brand.ProductName + ".lnk"));
                    RemoveFolderIfPresent(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonPrograms), Brand.ProductName));
                    RemoveFolderIfPresent(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), Brand.ProductName));
                    _removedItems.Add(T("Ярлыки меню «Пуск» и рабочего стола проверены/удалены", "Start Menu and Desktop shortcuts cleaned"));
                    Thread.Sleep(120);

                    LogUi(T("Очистка записей реестра и ассоциаций .docx...", "Cleaning registry keys and .docx entries..."), 45);
                    RegistryHive[] hives = new RegistryHive[] { RegistryHive.LocalMachine, RegistryHive.CurrentUser };
                    for (int i = 0; i < hives.Length; i++)
                    {
                        WinSys.DeleteRegValue(hives[i], @"Software\Classes\.docx\OpenWithProgids", Brand.ProgId);
                        WinSys.DeleteRegTree(hives[i], @"Software\Classes\" + Brand.ProgId);
                        WinSys.DeleteRegTree(hives[i], Brand.UninstallRegKey);
                        WinSys.DeleteRegTree(hives[i], Brand.AppRegKey);
                    }
                    _removedItems.Add(T("Записи реестра и .docx OpenWithProgids удалены", "Registry metadata and .docx OpenWithProgids removed"));
                    Thread.Sleep(120);

                    LogUi(T("Удаление временных файлов %TEMP%\\AuraWord...", "Cleaning %TEMP%\\AuraWord..."), 64);
                    WinSys.CleanAppTemp();
                    _removedItems.Add(T("Временная папка %TEMP%\\AuraWord очищена", "Namespaced temp folder %TEMP%\\AuraWord cleaned"));

                    if (_cleanUserData)
                    {
                        LogUi(T("Удаление настроек и кэша пользователя...", "Removing user settings and cache..."), 78);
                        string r1 = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), Brand.BundleId);
                        string r2 = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Brand.BundleId);
                        RemoveFolderIfPresent(r1);
                        RemoveFolderIfPresent(r2);
                        _removedItems.Add(T("Настройки и кэш AuraWord удалены", "User settings and cache removed"));
                    }
                    else
                    {
                        _removedItems.Add(T("Настройки и кэш пользователя сохранены", "User settings and cache preserved"));
                    }

                    if (!string.IsNullOrEmpty(_installDir) && Directory.Exists(_installDir))
                    {
                        LogUi(T("Удаление файлов программы...", "Removing program files..."), 90);
                        string[] binFiles = new string[] { Brand.MainExeName, "AuraWord.exe", "WebView2Loader.dll", "LICENSE" };
                        for (int i = 0; i < binFiles.Length; i++)
                        {
                            string f = Path.Combine(_installDir, binFiles[i]);
                            if (File.Exists(f)) { try { File.Delete(f); } catch { } }
                        }

                        string ownExe = Application.ExecutablePath;
                        bool runningInsideInstallDir = string.Equals(
                            Path.GetDirectoryName(ownExe).TrimEnd('\\'),
                            _installDir.TrimEnd('\\'),
                            StringComparison.OrdinalIgnoreCase
                        );
                        if (runningInsideInstallDir)
                        {
                            _selfCleanupOnExit = true;
                        }
                        else
                        {
                            string u = Path.Combine(_installDir, "uninstall.exe");
                            if (File.Exists(u)) { try { File.Delete(u); } catch { } }
                            try
                            {
                                if (Directory.GetFileSystemEntries(_installDir).Length == 0) Directory.Delete(_installDir);
                            }
                            catch { }
                        }
                        _removedItems.Add(T("Папка программы очищена: ", "Program folder cleaned: ") + _installDir);
                    }

                    Thread.Sleep(150);
                    LogUi(T("Готово!", "Done!"), 100);
                    _succeeded = true;
                }
                catch (Exception ex)
                {
                    _lastError = ex.Message;
                    LogUi(T("Ошибка: ", "Error: ") + ex.Message, 100);
                }

                if (!IsDisposed)
                {
                    BeginInvoke(new Action(delegate
                    {
                        _isRunning = false;
                        ShowStep(3);
                    }));
                }
            });
        }

        private static void RemoveShortcut(string path)
        {
            try { if (File.Exists(path)) File.Delete(path); } catch { }
        }

        private static void RemoveFolderIfPresent(string dir)
        {
            try { if (Directory.Exists(dir)) Directory.Delete(dir, true); } catch { }
        }

        private void BuildFinish()
        {
            SidebarPanel side = new SidebarPanel();
            side.SetBounds(0, 0, 220, ContentHost.Height);
            side.IsUninstall = true;
            side.BadgeText = T("Удаление · x64", "Uninstall · x64");
            ContentHost.Controls.Add(side);

            int x = 248;
            int w = ContentHost.Width - x - 28;

            Panel badge = new Panel();
            badge.SetBounds(x, 36, 46, 46);
            badge.BackColor = Brand.Bg;
            string badgeGlyph = _succeeded ? "✓" : "!";
            Color badgeFg = _succeeded ? Brand.Success : Brand.Danger;
            Color badgeBg = _succeeded ? Brand.SuccessSoft : Brand.DangerSoft;
            Color badgeBorder = _succeeded ? Brand.SuccessBorder : Brand.DangerBorder;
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
            h1.Text = _succeeded
                ? T("Удаление завершено", "Uninstall complete")
                : T("Удаление не завершено", "Uninstall did not complete");
            ContentHost.Controls.Add(h1);

            FluentCard card = new FluentCard();
            card.SetBounds(x, 102, w, 200);

            Label sum = new Label();
            sum.SetBounds(16, 14, w - 32, 172);
            sum.BackColor = Color.White;
            sum.Font = Brand.FontBody;
            sum.ForeColor = _succeeded ? Brand.Ink : Brand.Danger;
            if (_succeeded)
            {
                string txt = "";
                for (int i = 0; i < _removedItems.Count; i++) txt += "• " + _removedItems[i] + "\n";
                txt += "\n" + T("Документы (.docx) и WebView2 Runtime не затрагивались.", "Documents (.docx) and WebView2 Runtime were untouched.");
                sum.Text = txt;
            }
            else
            {
                sum.Text = _lastError;
            }
            card.Controls.Add(sum);
            ContentHost.Controls.Add(card);

            BtnBack.Visible = false;
            BtnNext.Enabled = true;
            BtnNext.IsDanger = false;
            BtnNext.IsPrimary = true;
            BtnNext.Text = T("Готово", "Finish");
            BtnCancel.Enabled = false;
        }

        protected override void OnBackClicked()
        {
            if (_step == 1) ShowStep(0);
        }

        protected override void OnNextClicked()
        {
            if (_step == 0) ShowStep(1);
            else if (_step == 1) ShowStep(2);
            else if (_step == 3)
            {
                if (_selfCleanupOnExit) ScheduleDeferredSelfCleanup();
                Close();
            }
        }

        protected override void OnCancelClicked()
        {
            if (_isRunning) return;
            Close();
        }

        private void ScheduleDeferredSelfCleanup()
        {
            try
            {
                string exe = Application.ExecutablePath;
                string dir = _installDir;
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = Path.Combine(Environment.SystemDirectory, "cmd.exe");
                psi.Arguments = "/c ping -n 2 127.0.0.1 >nul & del /f /q \"" + exe + "\" & rmdir \"" + dir + "\"";
                psi.CreateNoWindow = true;
                psi.UseShellExecute = false;
                psi.WindowStyle = ProcessWindowStyle.Hidden;
                psi.WorkingDirectory = Path.GetTempPath();
                Process.Start(psi);
            }
            catch { }
        }
    }

    internal static class UninstallProgram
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
                return RunSilentUninstall();
            }

            Application.Run(new UninstallForm());
            return 0;
        }

        private static int RunSilentUninstall()
        {
            try
            {
                if (WinSys.IsAuraWordRunning()) return 2;
                RegistryHive[] hives = new RegistryHive[] { RegistryHive.LocalMachine, RegistryHive.CurrentUser };
                for (int i = 0; i < hives.Length; i++)
                {
                    WinSys.DeleteRegValue(hives[i], @"Software\Classes\.docx\OpenWithProgids", Brand.ProgId);
                    WinSys.DeleteRegTree(hives[i], @"Software\Classes\" + Brand.ProgId);
                    WinSys.DeleteRegTree(hives[i], Brand.UninstallRegKey);
                    WinSys.DeleteRegTree(hives[i], Brand.AppRegKey);
                }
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
