package com.arquitechthor.kopichess;

import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Android's own SQLite for the web side (src/adapters/storage/androidDatabase.ts). It only runs
 * the statements it is given: the tables and the queries live in TypeScript, where they are
 * tested. Capacitor calls plugins one at a time on a thread of their own.
 */
@CapacitorPlugin(name = "Database")
public class DatabasePlugin extends Plugin {

    private static final String FILE = "kopi-chess.db";

    private SQLiteDatabase database;

    /** Runs a SELECT: { sql, params } gives { rows: [{ column: value }] }. */
    @PluginMethod
    public void query(PluginCall call) {
        try (Cursor cursor = open().rawQuery(call.getString("sql"), strings(call.getArray("params", new JSArray())))) {
            JSArray rows = new JSArray();
            while (cursor.moveToNext()) {
                JSObject row = new JSObject();
                for (int column = 0; column < cursor.getColumnCount(); column++) {
                    row.put(cursor.getColumnName(column), value(cursor, column));
                }
                rows.put(row);
            }
            call.resolve(new JSObject().put("rows", rows));
        } catch (Exception e) {
            call.reject("Query failed: " + e.getMessage(), e);
        }
    }

    /** Runs { statements: [{ sql, params }] } in one transaction: all of them or none. */
    @PluginMethod
    public void write(PluginCall call) {
        try {
            JSArray statements = call.getArray("statements", new JSArray());
            SQLiteDatabase db = open();
            db.beginTransaction();
            try {
                for (int i = 0; i < statements.length(); i++) {
                    JSONObject statement = statements.getJSONObject(i);
                    db.execSQL(statement.getString("sql"), values(statement.getJSONArray("params")));
                }
                db.setTransactionSuccessful();
            } finally {
                db.endTransaction();
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Write failed: " + e.getMessage(), e);
        }
    }

    @Override
    protected void handleOnDestroy() {
        synchronized (this) {
            if (database != null) {
                database.close();
                database = null;
            }
        }
    }

    private synchronized SQLiteDatabase open() {
        if (database == null) {
            database = getContext().openOrCreateDatabase(FILE, Context.MODE_PRIVATE, null);
        }
        return database;
    }

    private static Object value(Cursor cursor, int column) {
        switch (cursor.getType(column)) {
            case Cursor.FIELD_TYPE_NULL:
                return JSONObject.NULL;
            case Cursor.FIELD_TYPE_INTEGER:
                return cursor.getLong(column);
            case Cursor.FIELD_TYPE_FLOAT:
                return cursor.getDouble(column);
            default:
                return cursor.getString(column);
        }
    }

    private static String[] strings(JSONArray params) throws JSONException {
        String[] strings = new String[params.length()];
        for (int i = 0; i < strings.length; i++) {
            strings[i] = params.getString(i);
        }
        return strings;
    }

    private static Object[] values(JSONArray params) throws JSONException {
        Object[] values = new Object[params.length()];
        for (int i = 0; i < values.length; i++) {
            values[i] = params.isNull(i) ? null : params.get(i);
        }
        return values;
    }
}
