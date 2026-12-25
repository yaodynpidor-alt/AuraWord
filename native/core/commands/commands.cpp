#include "commands/commands.hpp"

namespace aw {

CommandRegistry build_core_commands() {
    CommandRegistry reg;

    auto set_align = [](Alignment a) {
        return [a](Editor& ed) {
            return ed.set_para_props([a](ParaProps& p) { p.alignment = a; });
        };
    };
    auto toggle_prop = [](bool CharProps::*member) {
        return [member](Editor& ed) {
            return ed.set_char_props([member](CharProps& p) { p.*member = !(p.*member); });
        };
    };

    // Only operations implemented by the portable editor are registered.
    // The CommandId enum remains the catalog for future features; an
    // unregistered id is deliberately not advertised as a working command.
    // File I/O, clipboard, printing, dialogs, views and object insertion need
    // shell/services and are intentionally not fake no-op handlers here.

    // Cut/Copy/Paste need a clipboard service; deleting the selection alone
    // is not a Cut command and must not be advertised as one.
    reg.register_command(CommandId::HomeUndo, "Undo", "U", "Ctrl+Z",
                         [](Editor& ed) { return ed.undo(); });
    reg.register_command(CommandId::HomeRedo, "Redo", "R", "Ctrl+Y",
                         [](Editor& ed) { return ed.redo(); });

    reg.register_command(CommandId::HomeBold, "Bold", "B", "Ctrl+B", toggle_prop(&CharProps::bold));
    reg.register_command(CommandId::HomeItalic, "Italic", "I", "Ctrl+I", toggle_prop(&CharProps::italic));
    reg.register_command(CommandId::HomeUnderline, "Underline", "U", "Ctrl+U", toggle_prop(&CharProps::underline));
    reg.register_command(CommandId::HomeStrike, "Strikethrough", "S", "Ctrl+D", toggle_prop(&CharProps::strike));
    reg.register_command(CommandId::HomeSubscript, "Subscript", "J", "Ctrl+=", toggle_prop(&CharProps::subscript));
    reg.register_command(CommandId::HomeSuperscript, "Superscript", "P", "Ctrl+Shift++",
                         toggle_prop(&CharProps::superscript));
    // A fixed colour is not a Font Color picker command, and clearing only
    // character properties is not the complete Clear Formatting operation.
    // Leave both unregistered until their full services exist.

    reg.register_command(CommandId::HomeAlignLeft, "Align Left", "AL", "Ctrl+L", set_align(Alignment::Left));
    reg.register_command(CommandId::HomeAlignCenter, "Align Center", "AC", "Ctrl+E", set_align(Alignment::Center));
    reg.register_command(CommandId::HomeAlignRight, "Align Right", "AR", "Ctrl+R", set_align(Alignment::Right));
    reg.register_command(CommandId::HomeAlignJustify, "Align Justify", "AJ", "Ctrl+J", set_align(Alignment::Justify));

    reg.register_command(CommandId::ReviewTrackChanges, "Track Changes", "T", "Ctrl+Shift+E",
                         [](Editor& ed) { ed.set_track_changes(!ed.doc.track_changes); return true; });
    // Paragraph-level revision resolution is not yet a complete Accept/Reject
    // command (multiple revisions and selection semantics are still missing).

    return reg;
}

} // namespace aw
