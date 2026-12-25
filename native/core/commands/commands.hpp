#pragma once
// Ribbon command registry for operations implemented by the portable core.
// A visible control must map to a registered id with a real handler. The
// CommandId enum also contains the future feature catalog, but unregistered
// ids are not advertised: no no-op handlers are allowed to masquerade as
// implemented commands.

#include "editor/editor.hpp"

#include <functional>
#include <map>
#include <string>
#include <vector>

namespace aw {

enum class CommandId {
    None,
    FileNew, FileOpen, FileSave, FileSaveAs, FilePrint, FilePrintPreview, FileExportPdf,
    FileShare, FileInfo, FileClose, FileExit,
    HomeCut, HomeCopy, HomePaste, HomeFormatPainter, HomeUndo, HomeRedo,
    HomeFontFamily, HomeFontSize, HomeBold, HomeItalic, HomeUnderline, HomeStrike,
    HomeSubscript, HomeSuperscript, HomeFontColor, HomeHighlight, HomeClearFormatting,
    HomeGrowFont, HomeShrinkFont, HomeChangeCase,
    HomeAlignLeft, HomeAlignCenter, HomeAlignRight, HomeAlignJustify, HomeLineSpacing,
    HomeBullets, HomeNumbering, HomeMultilevelList, HomeDecreaseIndent, HomeIncreaseIndent,
    HomeSort, HomeShowHideParaMarks,
    InsertTable, InsertPicture, InsertShapes, InsertTextBox, InsertHeaderFooter,
    InsertPageNumber, InsertPageBreak, InsertSectionBreak, InsertBlankPage, InsertCoverPage,
    InsertHyperlink, InsertBookmark, InsertCrossReference, InsertFootnote, InsertEndnote,
    InsertEquation, InsertSymbol, InsertChart, InsertSmartArt,
    DesignThemes, DesignColors, DesignFonts, DesignParagraphSpacing, DesignPageBorders,
    DesignWatermark, DesignPageColor,
    LayoutMargins, LayoutOrientation, LayoutSize, LayoutColumns, LayoutBreaks,
    ReferencesTableOfContents, ReferencesUpdateToc, ReferencesFootnoteDialog,
    ReferencesCitation, ReferencesBibliography, ReferencesCaption, ReferencesIndex,
    ReferencesTableOfFigures,
    MailingsStartMailMerge, MailingsSelectRecipients, MailingsInsertMergeField,
    MailingsPreviewResults, MailingsFinishMerge,
    ReviewTrackChanges, ReviewAccept, ReviewReject, ReviewNextChange, ReviewPrevChange,
    ReviewNewComment, ReviewDeleteComment, ReviewShowComments,
    ViewReadMode, ViewPrintLayout, ViewWebLayout, ViewZoom, ViewOnePage,
    ViewTwoPages, ViewDraft, ViewFocus, ViewRuler, ViewNavigationPane,
    HelpHelp, HelpFeedback, HelpAbout,
};

struct Command {
    CommandId id = CommandId::None;
    std::string label;
    std::string keytip;
    std::string shortcut_hint;
    bool enabled = true;
    bool checked = false;
};

class CommandRegistry {
public:
    using Handler = std::function<bool(Editor&)>;

    void register_command(CommandId id, std::string label, std::string keytip,
                          std::string shortcut, Handler handler) {
        Command c;
        c.id = id;
        c.label = std::move(label);
        c.keytip = std::move(keytip);
        c.shortcut_hint = std::move(shortcut);
        commands_[id] = std::move(c);
        handlers_[id] = std::move(handler);
    }
    bool execute(CommandId id, Editor& ed) {
        auto it = handlers_.find(id);
        if (it == handlers_.end()) return false;
        return it->second(ed);
    }
    const Command* get(CommandId id) const {
        auto it = commands_.find(id);
        return it == commands_.end() ? nullptr : &it->second;
    }
    bool has(CommandId id) const { return handlers_.count(id) > 0; }
    std::vector<const Command*> all() const {
        std::vector<const Command*> out;
        for (const auto& [id, c] : commands_) {
            (void)id;
            out.push_back(&c);
        }
        return out;
    }

private:
    std::map<CommandId, Command> commands_;
    std::map<CommandId, Handler> handlers_;
};

// Build the currently implemented core command set. This is not a claim of
// Word feature parity; shell-only and unimplemented catalog entries stay
// unregistered until their real operations exist.
CommandRegistry build_core_commands();

} // namespace aw
