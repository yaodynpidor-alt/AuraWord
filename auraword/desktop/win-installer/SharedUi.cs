// Shared AuraWord Fluent GUI helpers, custom controls, vector branding, and Windows integration.
// Strict C# 5.0 syntax for instant zero-dependency compilation with built-in .NET 4.x csc.exe.
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Windows.Forms;
using Microsoft.Win32;

namespace AuraWord.Installer
{
    internal static class Brand
    {
        public const string ProductName = "AuraWord";
        public const string Version = "0.2.0";
        public const string Publisher = "AuraWord Project";
        public const string BundleId = "app.auraword.desktop";
        public const string MainExeName = "auraword.exe";
        public const string AppRegKey = @"Software\AuraWord Project\AuraWord";
        public const string UninstallRegKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\AuraWord";
        public const string ProgId = "AuraWord.Document";
        public const string WebView2Key = @"SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";
        public const string WebView2WowKey = @"SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";

        // Exact AuraWord Fluent light-neutral palette
        public static readonly Color Bg = Color.FromArgb(245, 245, 245);          // #F5F5F5
        public static readonly Color Surface = Color.FromArgb(255, 255, 255);     // #FFFFFF
        public static readonly Color FooterBg = Color.FromArgb(240, 240, 240);    // #F0F0F0
        public static readonly Color Border = Color.FromArgb(224, 224, 224);      // #E0E0E0
        public static readonly Color WindowBorder = Color.FromArgb(204, 204, 204);// #CCCCCC
        public static readonly Color Ink = Color.FromArgb(36, 36, 36);            // #242424
        public static readonly Color Muted = Color.FromArgb(97, 97, 97);          // #616161
        public static readonly Color Accent = Color.FromArgb(15, 108, 189);       // #0F6CBD
        public static readonly Color AccentHover = Color.FromArgb(17, 94, 163);   // #115EA3
        public static readonly Color AccentPress = Color.FromArgb(12, 78, 138);   // #0C4E8A
        public static readonly Color AccentSoft = Color.FromArgb(238, 245, 252);  // #EEF5FC
        public static readonly Color AccentBorder = Color.FromArgb(184, 211, 234);// #B8D3EA
        public static readonly Color Navy = Color.FromArgb(14, 40, 65);           // #0E2841
        public static readonly Color BlueMid = Color.FromArgb(24, 90, 189);       // #185ABD
        public static readonly Color BlueGlow = Color.FromArgb(59, 130, 214);     // #3B82D6
        public static readonly Color Success = Color.FromArgb(31, 122, 62);       // #1F7A3E
        public static readonly Color SuccessSoft = Color.FromArgb(235, 247, 239);
        public static readonly Color SuccessBorder = Color.FromArgb(178, 222, 193);
        public static readonly Color Warn = Color.FromArgb(154, 91, 19);          // #9A5B13
        public static readonly Color WarnSoft = Color.FromArgb(255, 248, 235);
        public static readonly Color WarnBorder = Color.FromArgb(240, 211, 158);
        public static readonly Color Danger = Color.FromArgb(196, 49, 75);        // #C4314B
        public static readonly Color DangerHover = Color.FromArgb(169, 36, 60);
        public static readonly Color DangerPress = Color.FromArgb(142, 27, 48);
        public static readonly Color DangerSoft = Color.FromArgb(253, 242, 244);
        public static readonly Color DangerBorder = Color.FromArgb(238, 194, 202);
        public static readonly Color HoverNeutral = Color.FromArgb(234, 234, 234);

        public static Font FontHero = new Font("Segoe UI", 17f, FontStyle.Bold);
        public static Font FontTitle = new Font("Segoe UI", 13f, FontStyle.Bold);
        public static Font FontSection = new Font("Segoe UI", 9.5f, FontStyle.Bold);
        public static Font FontBody = new Font("Segoe UI", 9.25f, FontStyle.Regular);
        public static Font FontSmall = new Font("Segoe UI", 8.25f, FontStyle.Regular);
        public static Font FontMono = new Font("Consolas", 8.25f, FontStyle.Regular);
    }

    internal static class NativeMethods
    {
        [DllImport("user32.dll")]
        public static extern bool SetProcessDPIAware();

        [DllImport("user32.dll")]
        public static extern bool ReleaseCapture();

        [DllImport("user32.dll")]
        public static extern IntPtr SendMessage(IntPtr hWnd, int msg, int wParam, int lParam);

        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool DestroyIcon(IntPtr hIcon);

        public const int WM_NCLBUTTONDOWN = 0xA1;
        public const int HTCAPTION = 0x2;
        public const int CS_DROPSHADOW = 0x00020000;

        public static void EnableDpi()
        {
            try
            {
                SetProcessDPIAware();
            }
            catch
            {
                // Best-effort on older Windows versions without DPI awareness API.
            }
        }
    }

    internal static class DrawUtil
    {
        public static GraphicsPath RoundedRect(Rectangle r, int radius)
        {
            GraphicsPath path = new GraphicsPath();
            if (radius <= 0)
            {
                path.AddRectangle(r);
                return path;
            }
            int d = radius * 2;
            if (d > r.Width) d = r.Width;
            if (d > r.Height) d = r.Height;
            path.AddArc(r.X, r.Y, d, d, 180, 90);
            path.AddArc(r.Right - d, r.Y, d, d, 270, 90);
            path.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
            path.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
            path.CloseFigure();
            return path;
        }

        public static void DrawDocumentEmblem(Graphics g, float x, float y, float w, float h, bool isUninstall)
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;

            // Back ghost sheet
            Rectangle backRect = new Rectangle((int)(x + w * 0.14f), (int)(y - h * 0.08f), (int)w, (int)h);
            using (GraphicsPath bp = RoundedRect(backRect, Math.Max(4, (int)(w * 0.1f))))
            using (SolidBrush bb = new SolidBrush(Color.FromArgb(62, 255, 255, 255)))
            {
                g.FillPath(bb, bp);
            }

            // Front white sheet
            Rectangle frontRect = new Rectangle((int)x, (int)y, (int)w, (int)h);
            int rad = Math.Max(4, (int)(w * 0.1f));
            using (GraphicsPath fp = RoundedRect(frontRect, rad))
            using (SolidBrush fb = new SolidBrush(Color.White))
            {
                g.FillPath(fb, fp);
            }

            // Header bar inside document
            float pad = w * 0.15f;
            float lineW = w - pad * 2f;
            Rectangle hdrRect = new Rectangle((int)(x + pad), (int)(y + h * 0.12f), (int)lineW, Math.Max(4, (int)(h * 0.13f)));
            using (GraphicsPath hp = RoundedRect(hdrRect, 2))
            using (SolidBrush hb = new SolidBrush(isUninstall ? Brand.Danger : Brand.BlueMid))
            {
                g.FillPath(hb, hp);
            }

            // Crisp document text lines
            float[] ratios = new float[] { 1.0f, 0.9f, 1.0f, 0.74f, 0.56f };
            using (SolidBrush lb = new SolidBrush(Color.FromArgb(148, 178, 218)))
            {
                for (int i = 0; i < ratios.Length; i++)
                {
                    float ly = y + h * (0.34f + i * 0.105f);
                    float lh = Math.Max(2f, h * 0.042f);
                    g.FillRectangle(lb, x + pad, ly, lineW * ratios[i], lh);
                }
            }

            // Overlapping "A" rounded badge on bottom-left
            int badgeSize = Math.Max(18, (int)(w * 0.44f));
            Rectangle badgeRect = new Rectangle((int)(x - badgeSize * 0.28f), (int)(y + h - badgeSize * 0.92f), badgeSize, badgeSize);
            using (GraphicsPath bdp = RoundedRect(badgeRect, Math.Max(4, badgeSize / 5)))
            using (SolidBrush bdb = new SolidBrush(isUninstall ? Brand.Danger : Brand.Accent))
            using (Pen bdPen = new Pen(Color.White, Math.Max(1.5f, badgeSize * 0.07f)))
            {
                g.FillPath(bdb, bdp);
                g.DrawPath(bdPen, bdp);
            }

            using (Font af = new Font("Segoe UI", Math.Max(8f, badgeSize * 0.46f), FontStyle.Bold))
            using (StringFormat sf = new StringFormat())
            using (SolidBrush wb = new SolidBrush(Color.White))
            {
                sf.Alignment = StringAlignment.Center;
                sf.LineAlignment = StringAlignment.Center;
                if (isUninstall)
                {
                    float cx = badgeRect.X + badgeRect.Width / 2f;
                    float cy = badgeRect.Y + badgeRect.Height / 2f;
                    float o = badgeSize * 0.21f;
                    using (Pen xp = new Pen(Color.White, Math.Max(2f, badgeSize * 0.09f)))
                    {
                        xp.StartCap = LineCap.Round;
                        xp.EndCap = LineCap.Round;
                        g.DrawLine(xp, cx - o, cy - o, cx + o, cy + o);
                        g.DrawLine(xp, cx + o, cy - o, cx - o, cy + o);
                    }
                }
                else
                {
                    g.DrawString("A", af, wb, badgeRect, sf);
                }
            }
        }

        public static Icon CreateAppIcon(bool isUninstall)
        {
            Bitmap bmp = new Bitmap(64, 64);
            try
            {
                using (Graphics g = Graphics.FromImage(bmp))
                {
                    g.SmoothingMode = SmoothingMode.AntiAlias;
                    g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                    g.Clear(Color.Transparent);

                    Rectangle bg = new Rectangle(3, 3, 58, 58);
                    using (GraphicsPath gp = RoundedRect(bg, 12))
                    using (LinearGradientBrush br = new LinearGradientBrush(bg, isUninstall ? Color.FromArgb(148, 30, 52) : Brand.Navy, isUninstall ? Brand.Danger : Brand.BlueMid, 50f))
                    {
                        g.FillPath(br, gp);
                    }

                    Rectangle doc = new Rectangle(18, 12, 28, 40);
                    using (GraphicsPath dp = RoundedRect(doc, 3))
                    using (SolidBrush wb = new SolidBrush(Color.White))
                    {
                        g.FillPath(wb, dp);
                    }
                    using (SolidBrush lb = new SolidBrush(isUninstall ? Brand.Danger : Brand.BlueMid))
                    {
                        g.FillRectangle(lb, 23, 20, 18, 4);
                        g.FillRectangle(lb, 23, 28, 18, 3);
                        g.FillRectangle(lb, 23, 35, 14, 3);
                        g.FillRectangle(lb, 23, 42, 10, 3);
                    }
                }
                IntPtr hIcon = bmp.GetHicon();
                try
                {
                    return (Icon)Icon.FromHandle(hIcon).Clone();
                }
                finally
                {
                    NativeMethods.DestroyIcon(hIcon);
                }
            }
            finally
            {
                bmp.Dispose();
            }
        }
    }

    internal class FluentButton : Control
    {
        public bool IsPrimary { get; set; }
        public bool IsDanger { get; set; }
        private bool _hover;
        private bool _press;

        public FluentButton()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw | ControlStyles.UserPaint | ControlStyles.Selectable, true);
            Size = new Size(104, 32);
            Font = new Font("Segoe UI", 9f, FontStyle.Regular);
            Cursor = Cursors.Hand;
        }

        protected override void OnMouseEnter(EventArgs e)
        {
            _hover = true;
            Invalidate();
            base.OnMouseEnter(e);
        }

        protected override void OnMouseLeave(EventArgs e)
        {
            _hover = false;
            _press = false;
            Invalidate();
            base.OnMouseLeave(e);
        }

        protected override void OnMouseDown(MouseEventArgs e)
        {
            if (e.Button == MouseButtons.Left && Enabled)
            {
                _press = true;
                Focus();
                Invalidate();
            }
            base.OnMouseDown(e);
        }

        protected override void OnMouseUp(MouseEventArgs e)
        {
            if (_press && Enabled && e.Button == MouseButtons.Left && ClientRectangle.Contains(e.Location))
            {
                _press = false;
                Invalidate();
                OnClick(EventArgs.Empty);
                base.OnMouseUp(e);
                return;
            }
            _press = false;
            Invalidate();
            base.OnMouseUp(e);
        }

        protected override void OnKeyDown(KeyEventArgs e)
        {
            if (Enabled && (e.KeyCode == Keys.Space || e.KeyCode == Keys.Enter))
            {
                OnClick(EventArgs.Empty);
                e.Handled = true;
            }
            base.OnKeyDown(e);
        }

        protected override void OnEnabledChanged(EventArgs e)
        {
            Cursor = Enabled ? Cursors.Hand : Cursors.Default;
            Invalidate();
            base.OnEnabledChanged(e);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
            g.Clear(Parent != null ? Parent.BackColor : Brand.FooterBg);

            Color fill;
            Color border;
            Color ink;

            if (!Enabled)
            {
                fill = Color.FromArgb(238, 238, 238);
                border = Color.FromArgb(214, 214, 214);
                ink = Color.FromArgb(160, 160, 160);
            }
            else if (IsDanger)
            {
                fill = _press ? Brand.DangerPress : (_hover ? Brand.DangerHover : Brand.Danger);
                border = fill;
                ink = Color.White;
            }
            else if (IsPrimary)
            {
                fill = _press ? Brand.AccentPress : (_hover ? Brand.AccentHover : Brand.Accent);
                border = fill;
                ink = Color.White;
            }
            else
            {
                fill = _press ? Color.FromArgb(230, 230, 230) : (_hover ? Color.FromArgb(245, 245, 245) : Color.White);
                border = _hover ? Color.FromArgb(170, 170, 170) : Color.FromArgb(204, 204, 204);
                ink = Brand.Ink;
            }

            Rectangle rect = new Rectangle(0, 0, Width - 1, Height - 1);
            using (GraphicsPath path = DrawUtil.RoundedRect(rect, 5))
            using (SolidBrush br = new SolidBrush(fill))
            using (Pen pen = new Pen(border, 1f))
            {
                g.FillPath(br, path);
                g.DrawPath(pen, path);
            }

            using (SolidBrush tb = new SolidBrush(ink))
            using (StringFormat sf = new StringFormat())
            {
                sf.Alignment = StringAlignment.Center;
                sf.LineAlignment = StringAlignment.Center;
                sf.HotkeyPrefix = HotkeyPrefix.Hide;
                if (IsPrimary || IsDanger)
                {
                    using (Font bf = new Font(Font.FontFamily, Font.Size, FontStyle.Bold))
                    {
                        g.DrawString(Text, bf, tb, rect, sf);
                    }
                }
                else
                {
                    g.DrawString(Text, Font, tb, rect, sf);
                }
            }

            if (Focused && ShowFocusCues && Enabled)
            {
                Rectangle fRect = new Rectangle(3, 3, Width - 7, Height - 7);
                using (Pen fp = new Pen(IsPrimary || IsDanger ? Color.FromArgb(160, 255, 255, 255) : Brand.Accent, 1f))
                {
                    fp.DashStyle = DashStyle.Dot;
                    g.DrawRectangle(fp, fRect);
                }
            }
        }
    }

    internal class FluentCard : Panel
    {
        public Color FillColor { get; set; }
        public Color BorderColor { get; set; }
        public int CornerRadius { get; set; }

        public FluentCard()
        {
            FillColor = Brand.Surface;
            BorderColor = Brand.Border;
            CornerRadius = 6;
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw | ControlStyles.UserPaint, true);
            BackColor = Brand.Bg;
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.Clear(Parent != null ? Parent.BackColor : Brand.Bg);

            Rectangle r = new Rectangle(0, 0, Width - 1, Height - 1);
            using (GraphicsPath p = DrawUtil.RoundedRect(r, CornerRadius))
            using (SolidBrush br = new SolidBrush(FillColor))
            using (Pen pen = new Pen(BorderColor, 1f))
            {
                g.FillPath(br, p);
                g.DrawPath(pen, p);
            }
            base.OnPaint(e);
        }
    }

    internal class FluentProgressBar : Control
    {
        private int _value;
        public int Value
        {
            get { return _value; }
            set
            {
                int v = Math.Max(0, Math.Min(100, value));
                if (_value != v)
                {
                    _value = v;
                    Invalidate();
                }
            }
        }
        public Color BarColor { get; set; }

        public FluentProgressBar()
        {
            BarColor = Brand.Accent;
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw | ControlStyles.UserPaint, true);
            Height = 8;
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.Clear(Parent != null ? Parent.BackColor : Brand.Surface);

            Rectangle track = new Rectangle(0, 0, Width - 1, Height - 1);
            using (GraphicsPath tp = DrawUtil.RoundedRect(track, Height / 2))
            using (SolidBrush tb = new SolidBrush(Color.FromArgb(228, 228, 228)))
            {
                g.FillPath(tb, tp);
            }

            if (_value > 0)
            {
                int fw = Math.Max(Height, (int)Math.Round((Width - 1) * (_value / 100.0)));
                Rectangle fill = new Rectangle(0, 0, Math.Min(Width - 1, fw), Height - 1);
                using (GraphicsPath fp = DrawUtil.RoundedRect(fill, Height / 2))
                using (SolidBrush fb = new SolidBrush(BarColor))
                {
                    g.FillPath(fb, fp);
                }
            }
        }
    }

    internal class SidebarPanel : Control
    {
        public bool IsUninstall { get; set; }
        public string BadgeText { get; set; }

        public SidebarPanel()
        {
            BadgeText = "x64 · v" + Brand.Version;
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw | ControlStyles.UserPaint, true);
            Width = 220;
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

            Rectangle r = new Rectangle(0, 0, Width, Height);
            Color cTop = IsUninstall ? Color.FromArgb(32, 36, 48) : Brand.Navy;
            Color cBot = IsUninstall ? Color.FromArgb(148, 36, 58) : Brand.BlueMid;
            using (LinearGradientBrush br = new LinearGradientBrush(r, cTop, cBot, 65f))
            {
                g.FillRectangle(br, r);
            }

            // Soft radial glow behind the emblem
            Rectangle glowRect = new Rectangle(-20, 48, Width + 40, 220);
            using (GraphicsPath gp = new GraphicsPath())
            {
                gp.AddEllipse(glowRect);
                using (PathGradientBrush pgb = new PathGradientBrush(gp))
                {
                    pgb.CenterColor = Color.FromArgb(IsUninstall ? 42 : 52, IsUninstall ? Brand.Danger : Brand.BlueGlow);
                    pgb.SurroundColors = new Color[] { Color.Transparent };
                    g.FillPath(pgb, gp);
                }
            }

            // Subtle architectural lines at bottom
            using (Pen lp = new Pen(Color.FromArgb(32, 255, 255, 255), 1f))
            {
                for (int y = Height - 92; y < Height - 42; y += 10)
                {
                    g.DrawLine(lp, 26, y, Width - 26, y);
                }
            }

            // Vector document emblem centered in upper panel
            DrawUtil.DrawDocumentEmblem(g, (Width - 82) / 2f - 4f, 88f, 82f, 112f, IsUninstall);

            // Title & version badge
            using (Font tf = new Font("Segoe UI", 16f, FontStyle.Bold))
            using (Font sf = new Font("Segoe UI", 8.5f, FontStyle.Regular))
            using (SolidBrush wb = new SolidBrush(Color.White))
            using (SolidBrush mb = new SolidBrush(Color.FromArgb(205, 255, 255, 255)))
            using (StringFormat fmt = new StringFormat())
            {
                fmt.Alignment = StringAlignment.Center;
                g.DrawString(Brand.ProductName, tf, wb, new RectangleF(0, 232, Width, 30), fmt);
                g.DrawString(BadgeText, sf, mb, new RectangleF(0, 264, Width, 20), fmt);
                g.DrawString(Brand.Publisher, sf, mb, new RectangleF(0, Height - 32, Width, 18), fmt);
            }

            // Crisp right border hairline
            using (Pen rp = new Pen(Color.FromArgb(180, 210, 220), 1f))
            {
                g.DrawLine(rp, Width - 1, 0, Width - 1, Height);
            }
        }
    }

    internal class HeaderBanner : Control
    {
        public string TitleText { get; set; }
        public string SubtitleText { get; set; }
        public bool IsUninstall { get; set; }

        public HeaderBanner()
        {
            TitleText = "";
            SubtitleText = "";
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw | ControlStyles.UserPaint, true);
            Height = 68;
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
            g.Clear(Color.White);

            // Text on the left
            using (Font tf = new Font("Segoe UI", 12.5f, FontStyle.Bold))
            using (Font sf = new Font("Segoe UI", 8.75f, FontStyle.Regular))
            using (SolidBrush tb = new SolidBrush(Brand.Ink))
            using (SolidBrush sb = new SolidBrush(Brand.Muted))
            {
                g.DrawString(TitleText, tf, tb, 28f, 13f);
                g.DrawString(SubtitleText, sf, sb, 29f, 38f);
            }

            // Small decorative accent bar + document icon on the right
            Color cA = IsUninstall ? Color.FromArgb(148, 36, 58) : Brand.BlueMid;
            Color cB = IsUninstall ? Color.FromArgb(32, 36, 48) : Brand.Navy;
            Point[] poly = new Point[] {
                new Point(Width - 78, 0),
                new Point(Width, 0),
                new Point(Width, Height - 1),
                new Point(Width - 92, Height - 1)
            };
            using (LinearGradientBrush br = new LinearGradientBrush(new Rectangle(Width - 92, 0, 92, Height), cA, cB, 45f))
            {
                g.FillPolygon(br, poly);
            }

            // Mini crisp sheet
            Rectangle doc = new Rectangle(Width - 52, 14, 28, 38);
            using (GraphicsPath dp = DrawUtil.RoundedRect(doc, 3))
            using (SolidBrush wb = new SolidBrush(Color.White))
            {
                g.FillPath(wb, dp);
            }
            using (SolidBrush lb = new SolidBrush(IsUninstall ? Brand.Danger : Brand.BlueMid))
            {
                g.FillRectangle(lb, Width - 47, 21, 18, 3);
                g.FillRectangle(lb, Width - 47, 28, 18, 3);
                g.FillRectangle(lb, Width - 47, 35, 13, 3);
                g.FillRectangle(lb, Width - 47, 42, 9, 2);
            }

            using (Pen bp = new Pen(Brand.Border, 1f))
            {
                g.DrawLine(bp, 0, Height - 1, Width, Height - 1);
            }
        }
    }

    internal class StepDots : Control
    {
        public int TotalSteps { get; set; }
        public int CurrentStep { get; set; }
        public Color ActiveColor { get; set; }

        public StepDots()
        {
            TotalSteps = 5;
            ActiveColor = Brand.Accent;
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw | ControlStyles.UserPaint, true);
            Size = new Size(120, 16);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.Clear(Parent != null ? Parent.BackColor : Brand.FooterBg);

            int x = 0;
            int cy = Height / 2;
            for (int i = 0; i < TotalSteps; i++)
            {
                if (i == CurrentStep)
                {
                    using (GraphicsPath p = DrawUtil.RoundedRect(new Rectangle(x, cy - 3, 18, 6), 3))
                    using (SolidBrush b = new SolidBrush(ActiveColor))
                    {
                        g.FillPath(b, p);
                    }
                    x += 24;
                }
                else
                {
                    Color dot = i < CurrentStep ? Color.FromArgb(145, ActiveColor) : Color.FromArgb(200, 200, 200);
                    using (SolidBrush b = new SolidBrush(dot))
                    {
                        g.FillEllipse(b, x, cy - 3, 6, 6);
                    }
                    x += 12;
                }
            }
        }
    }

    internal class TitleBarButton : Control
    {
        public bool IsClose { get; set; }
        private bool _hover;

        public TitleBarButton()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw | ControlStyles.UserPaint, true);
            Size = new Size(42, 32);
            Cursor = Cursors.Hand;
        }

        protected override void OnMouseEnter(EventArgs e)
        {
            _hover = true;
            Invalidate();
            base.OnMouseEnter(e);
        }

        protected override void OnMouseLeave(EventArgs e)
        {
            _hover = false;
            Invalidate();
            base.OnMouseLeave(e);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            Color bg = _hover ? (IsClose ? Color.FromArgb(196, 43, 28) : Brand.HoverNeutral) : (Parent != null ? Parent.BackColor : Brand.Bg);
            Color fg = (_hover && IsClose) ? Color.White : Brand.Ink;
            g.Clear(bg);

            float cx = Width / 2f;
            float cy = Height / 2f;
            using (Pen pen = new Pen(fg, 1.25f))
            {
                if (IsClose)
                {
                    g.DrawLine(pen, cx - 4.5f, cy - 4.5f, cx + 4.5f, cy + 4.5f);
                    g.DrawLine(pen, cx + 4.5f, cy - 4.5f, cx - 4.5f, cy + 4.5f);
                }
                else
                {
                    g.DrawLine(pen, cx - 5f, cy + 0.5f, cx + 5f, cy + 0.5f);
                }
            }
        }
    }

    internal class WizardFormBase : Form
    {
        protected Panel TitleBar;
        protected Label TitleLabel;
        protected TitleBarButton BtnMin;
        protected TitleBarButton BtnClose;
        protected Panel ContentHost;
        protected Panel FooterBar;
        protected StepDots Dots;
        protected FluentButton BtnBack;
        protected FluentButton BtnNext;
        protected FluentButton BtnCancel;
        protected bool IsUninstallMode;

        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams cp = base.CreateParams;
                cp.ClassStyle |= NativeMethods.CS_DROPSHADOW;
                return cp;
            }
        }

        public WizardFormBase(string windowTitle, bool isUninstall)
        {
            IsUninstallMode = isUninstall;
            AutoScaleDimensions = new SizeF(96F, 96F);
            AutoScaleMode = AutoScaleMode.Dpi;
            FormBorderStyle = FormBorderStyle.None;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(760, 504);
            BackColor = Brand.Bg;
            Font = Brand.FontBody;
            Text = windowTitle;
            DoubleBuffered = true;
            KeyPreview = true;
            try
            {
                Icon = DrawUtil.CreateAppIcon(isUninstall);
            }
            catch
            {
                // Ignore if GDI icon creation fails
            }

            TitleBar = new Panel();
            TitleBar.SetBounds(1, 1, ClientSize.Width - 2, 32);
            TitleBar.BackColor = Brand.Bg;
            TitleBar.MouseDown += DragWindow;

            TitleLabel = new Label();
            TitleLabel.SetBounds(14, 0, 520, 32);
            TitleLabel.Text = windowTitle;
            TitleLabel.Font = new Font("Segoe UI", 8.5f, FontStyle.Regular);
            TitleLabel.ForeColor = Brand.Muted;
            TitleLabel.TextAlign = ContentAlignment.MiddleLeft;
            TitleLabel.MouseDown += DragWindow;

            BtnMin = new TitleBarButton();
            BtnMin.IsClose = false;
            BtnMin.SetBounds(TitleBar.Width - 84, 0, 42, 32);
            BtnMin.Click += delegate { WindowState = FormWindowState.Minimized; };

            BtnClose = new TitleBarButton();
            BtnClose.IsClose = true;
            BtnClose.SetBounds(TitleBar.Width - 42, 0, 42, 32);
            BtnClose.Click += delegate { OnCancelClicked(); };

            TitleBar.Controls.Add(TitleLabel);
            TitleBar.Controls.Add(BtnMin);
            TitleBar.Controls.Add(BtnClose);

            ContentHost = new Panel();
            ContentHost.SetBounds(1, 33, ClientSize.Width - 2, ClientSize.Height - 33 - 60);
            ContentHost.BackColor = Brand.Bg;

            FooterBar = new Panel();
            FooterBar.SetBounds(1, ClientSize.Height - 60, ClientSize.Width - 2, 59);
            FooterBar.BackColor = Brand.FooterBg;
            FooterBar.Paint += delegate(object s, PaintEventArgs pe)
            {
                using (Pen p = new Pen(Brand.Border, 1f))
                {
                    pe.Graphics.DrawLine(p, 0, 0, FooterBar.Width, 0);
                }
            };

            Dots = new StepDots();
            Dots.SetBounds(24, 22, 140, 16);
            Dots.ActiveColor = isUninstall ? Brand.Danger : Brand.Accent;

            BtnCancel = new FluentButton();
            BtnCancel.SetBounds(FooterBar.Width - 118, 13, 98, 32);
            BtnCancel.Click += delegate { OnCancelClicked(); };

            BtnNext = new FluentButton();
            BtnNext.IsPrimary = !isUninstall;
            BtnNext.IsDanger = isUninstall;
            BtnNext.SetBounds(FooterBar.Width - 234, 13, 108, 32);
            BtnNext.Click += delegate { OnNextClicked(); };

            BtnBack = new FluentButton();
            BtnBack.SetBounds(FooterBar.Width - 340, 13, 98, 32);
            BtnBack.Click += delegate { OnBackClicked(); };

            FooterBar.Controls.Add(Dots);
            FooterBar.Controls.Add(BtnBack);
            FooterBar.Controls.Add(BtnNext);
            FooterBar.Controls.Add(BtnCancel);

            Controls.Add(TitleBar);
            Controls.Add(ContentHost);
            Controls.Add(FooterBar);
        }

        private void DragWindow(object sender, MouseEventArgs e)
        {
            if (e.Button == MouseButtons.Left)
            {
                NativeMethods.ReleaseCapture();
                NativeMethods.SendMessage(Handle, NativeMethods.WM_NCLBUTTONDOWN, NativeMethods.HTCAPTION, 0);
            }
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            using (Pen bp = new Pen(Brand.WindowBorder, 1f))
            {
                e.Graphics.DrawRectangle(bp, 0, 0, Width - 1, Height - 1);
            }
        }

        protected virtual void OnBackClicked() { }
        protected virtual void OnNextClicked() { }
        protected virtual void OnCancelClicked() { Close(); }
    }

    internal static class WinSys
    {
        public static bool IsElevated()
        {
            try
            {
                WindowsIdentity id = WindowsIdentity.GetCurrent();
                WindowsPrincipal p = new WindowsPrincipal(id);
                return p.IsInRole(WindowsBuiltInRole.Administrator);
            }
            catch
            {
                return false;
            }
        }

        public static string GetProgramFilesX64()
        {
            string pf = Environment.GetEnvironmentVariable("ProgramW6432");
            if (string.IsNullOrEmpty(pf)) pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            return pf;
        }

        public static string GetWebView2Version()
        {
            string v = ReadRegStr(RegistryHive.LocalMachine, RegistryView.Registry64, Brand.WebView2Key, "pv");
            if (string.IsNullOrEmpty(v))
                v = ReadRegStr(RegistryHive.LocalMachine, RegistryView.Registry32, Brand.WebView2WowKey, "pv");
            if (string.IsNullOrEmpty(v))
                v = ReadRegStr(RegistryHive.CurrentUser, RegistryView.Registry64, Brand.WebView2Key, "pv");
            if (v == "0.0.0.0") return "";
            return v ?? "";
        }

        public static string ReadRegStr(RegistryHive hive, RegistryView view, string subKey, string valueName)
        {
            try
            {
                using (RegistryKey baseKey = RegistryKey.OpenBaseKey(hive, view))
                using (RegistryKey key = baseKey.OpenSubKey(subKey, false))
                {
                    if (key == null) return "";
                    object val = key.GetValue(valueName);
                    return val != null ? val.ToString() : "";
                }
            }
            catch
            {
                return "";
            }
        }

        public static void WriteRegStr(RegistryHive hive, string subKey, string valueName, string data)
        {
            using (RegistryKey baseKey = RegistryKey.OpenBaseKey(hive, RegistryView.Registry64))
            using (RegistryKey key = baseKey.CreateSubKey(subKey))
            {
                if (key != null) key.SetValue(valueName, data, RegistryValueKind.String);
            }
        }

        public static void WriteRegDword(RegistryHive hive, string subKey, string valueName, int data)
        {
            using (RegistryKey baseKey = RegistryKey.OpenBaseKey(hive, RegistryView.Registry64))
            using (RegistryKey key = baseKey.CreateSubKey(subKey))
            {
                if (key != null) key.SetValue(valueName, data, RegistryValueKind.DWord);
            }
        }

        public static void DeleteRegTree(RegistryHive hive, string subKey)
        {
            try
            {
                using (RegistryKey baseKey = RegistryKey.OpenBaseKey(hive, RegistryView.Registry64))
                {
                    baseKey.DeleteSubKeyTree(subKey, false);
                }
            }
            catch
            {
                // Ignore if absent or inaccessible
            }
        }

        public static void DeleteRegValue(RegistryHive hive, string subKey, string valueName)
        {
            try
            {
                using (RegistryKey baseKey = RegistryKey.OpenBaseKey(hive, RegistryView.Registry64))
                using (RegistryKey key = baseKey.OpenSubKey(subKey, true))
                {
                    if (key != null) key.DeleteValue(valueName, false);
                }
            }
            catch
            {
                // Ignore if absent
            }
        }

        public static bool IsAuraWordRunning()
        {
            try
            {
                string[] names = new string[] { "auraword", "AuraWord" };
                for (int i = 0; i < names.Length; i++)
                {
                    Process[] ps = Process.GetProcessesByName(names[i]);
                    if (ps != null && ps.Length > 0) return true;
                }
            }
            catch
            {
                // Ignore
            }
            return false;
        }

        public static void CreateShortcut(string lnkPath, string targetPath, string workingDir, string description)
        {
            string dir = Path.GetDirectoryName(lnkPath);
            if (!string.IsNullOrEmpty(dir) && !Directory.Exists(dir)) Directory.CreateDirectory(dir);

            Type shellType = Type.GetTypeFromProgID("WScript.Shell");
            if (shellType == null) throw new InvalidOperationException("WScript.Shell is unavailable");
            object shell = Activator.CreateInstance(shellType);
            object shortcut = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { lnkPath });
            Type scType = shortcut.GetType();
            scType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, shortcut, new object[] { targetPath });
            scType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, shortcut, new object[] { workingDir });
            scType.InvokeMember("Description", BindingFlags.SetProperty, null, shortcut, new object[] { description });
            scType.InvokeMember("IconLocation", BindingFlags.SetProperty, null, shortcut, new object[] { targetPath + ",0" });
            scType.InvokeMember("Save", BindingFlags.InvokeMethod, null, shortcut, null);
        }

        public static long GetDirectorySizeBytes(string dir)
        {
            if (string.IsNullOrEmpty(dir) || !Directory.Exists(dir)) return 0;
            long total = 0;
            try
            {
                string[] files = Directory.GetFiles(dir, "*", SearchOption.AllDirectories);
                for (int i = 0; i < files.Length; i++)
                {
                    try { total += new FileInfo(files[i]).Length; }
                    catch { }
                }
            }
            catch { }
            return total;
        }

        public static string FormatBytes(long bytes)
        {
            if (bytes < 1024) return bytes + " B";
            if (bytes < 1024 * 1024) return (bytes / 1024.0).ToString("0.0") + " KB";
            if (bytes < 1024L * 1024L * 1024L) return (bytes / (1024.0 * 1024.0)).ToString("0.0") + " MB";
            return (bytes / (1024.0 * 1024.0 * 1024.0)).ToString("0.00") + " GB";
        }

        public static string SafeGetBaseDir()
        {
            try
            {
                return AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
            }
            catch
            {
                return Environment.CurrentDirectory;
            }
        }

        public static void CleanAppTemp()
        {
            try
            {
                string tempDir = Path.Combine(Path.GetTempPath(), Brand.ProductName);
                if (Directory.Exists(tempDir)) Directory.Delete(tempDir, true);
            }
            catch
            {
                // Best-effort cleanup of namespaced temp dir only
            }
        }

        public static bool TryRelaunchAsAdmin(string exePath, string args)
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = exePath;
                psi.Arguments = args ?? "";
                psi.UseShellExecute = true;
                psi.Verb = "runas";
                Process.Start(psi);
                return true;
            }
            catch
            {
                return false;
            }
        }

        public static string FindTool(string exeName)
        {
            try
            {
                string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
                string[] dirs = pathEnv.Split(new char[] { ';' }, StringSplitOptions.RemoveEmptyEntries);
                for (int i = 0; i < dirs.Length; i++)
                {
                    string candidate = Path.Combine(dirs[i].Trim().Trim('"'), exeName);
                    if (File.Exists(candidate)) return candidate;
                }
            }
            catch { }

            string pf = GetProgramFilesX64();
            string up = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            string[] extras = new string[]
            {
                Path.Combine(pf, "nodejs", exeName),
                Path.Combine(up, ".cargo", "bin", exeName)
            };
            for (int i = 0; i < extras.Length; i++)
            {
                try { if (File.Exists(extras[i])) return extras[i]; }
                catch { }
            }
            return "";
        }

        public static string GetAugmentedPath()
        {
            string current = Environment.GetEnvironmentVariable("PATH") ?? "";
            string pfNode = Path.Combine(GetProgramFilesX64(), "nodejs");
            string cargoBin = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".cargo", "bin");
            string result = current;
            if (Directory.Exists(cargoBin) && result.IndexOf(cargoBin, StringComparison.OrdinalIgnoreCase) < 0)
                result = cargoBin + ";" + result;
            if (Directory.Exists(pfNode) && result.IndexOf(pfNode, StringComparison.OrdinalIgnoreCase) < 0)
                result = pfNode + ";" + result;
            return result;
        }
    }
}
