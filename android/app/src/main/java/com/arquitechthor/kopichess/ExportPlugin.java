package com.arquitechthor.kopichess;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Takes a text out of the app: to a file the person chooses, to another app, or to the clipboard. */
@CapacitorPlugin(name = "Export")
public class ExportPlugin extends Plugin {

    private static final String PGN = "application/x-chess-pgn";

    /** { name, text } gives { saved: false } if the person went back without choosing a place. */
    @PluginMethod
    public void save(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(PGN)
            .putExtra(Intent.EXTRA_TITLE, call.getString("name"));
        try {
            startActivityForResult(call, intent, "written");
        } catch (Exception e) {
            call.reject("No app to save files with", e);
        }
    }

    @ActivityCallback
    private void written(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null) {
                throw new IOException("The file cannot be opened");
            }
            out.write(text(call));
            call.resolve(new JSObject().put("saved", true));
        } catch (Exception e) {
            call.reject("The file could not be written: " + e.getMessage(), e);
        }
    }

    /** { name, text }: opens Android's share sheet with the text as a file. */
    @PluginMethod
    public void share(PluginCall call) {
        try {
            File folder = new File(getContext().getCacheDir(), "shared");
            if (!folder.isDirectory() && !folder.mkdirs()) {
                throw new IOException("No room for the file");
            }
            File file = new File(folder, new File(call.getString("name", "games.pgn")).getName());
            try (OutputStream out = new FileOutputStream(file)) {
                out.write(text(call));
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND)
                .setType(PGN)
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(file.getName(), uri));
            getActivity().startActivity(Intent.createChooser(send, null));
            call.resolve();
        } catch (Exception e) {
            call.reject("The file could not be shared: " + e.getMessage(), e);
        }
    }

    /** { text } */
    @PluginMethod
    public void copy(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                ClipboardManager clipboard = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
                clipboard.setPrimaryClip(ClipData.newPlainText("Kopi Chess", call.getString("text", "")));
                call.resolve();
            } catch (Exception e) {
                call.reject("The text could not be copied: " + e.getMessage(), e);
            }
        });
    }

    private static byte[] text(PluginCall call) {
        return call.getString("text", "").getBytes(StandardCharsets.UTF_8);
    }
}
