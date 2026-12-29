package com.irvora.challengearena;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Native SQLite storage plugin for IRVORA – The Challenge Arena.
 * Stores all 11 relational tables inside private persistent storage: irvora.db.
 * Supports atomic transactions, migrations, per-player isolation, and JSON backups.
 */
@CapacitorPlugin(name = "IrvoraSqlite")
public class IrvoraSqlitePlugin extends Plugin {
    private static final String DB_NAME = "irvora.db";
    private static final int DB_VERSION = 1;
    private DbHelper dbHelper;

    @Override
    public void load() {
        dbHelper = new DbHelper(getContext());
    }

    private synchronized SQLiteDatabase writableDb() {
        if (dbHelper == null) dbHelper = new DbHelper(getContext());
        return dbHelper.getWritableDatabase();
    }

    private synchronized SQLiteDatabase readableDb() {
        if (dbHelper == null) dbHelper = new DbHelper(getContext());
        return dbHelper.getReadableDatabase();
    }

    @PluginMethod
    public void init(PluginCall call) {
        try {
            SQLiteDatabase db = writableDb();
            int count = 0;
            try (Cursor c = db.rawQuery("SELECT COUNT(*) FROM PLAYER_PROFILES", null)) {
                if (c.moveToFirst()) count = c.getInt(0);
            }
            JSObject out = new JSObject();
            out.put("databaseName", DB_NAME);
            out.put("version", DB_VERSION);
            out.put("playerCount", count);
            out.put("dbPath", getContext().getDatabasePath(DB_NAME).getAbsolutePath());
            call.resolve(out);
        } catch (Exception e) {
            call.reject("SQLite init failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getMetadata(PluginCall call) {
        String key = call.getString("key", "");
        try (Cursor c = readableDb().rawQuery("SELECT key, value_json, updated_at FROM DATABASE_METADATA WHERE key = ?", new String[]{key})) {
            JSObject out = new JSObject();
            if (c.moveToFirst()) {
                JSObject row = new JSObject();
                row.put("key", c.getString(0));
                row.put("value", parseAnyJson(c.getString(1)));
                row.put("updatedAt", c.getString(2));
                out.put("row", row);
            } else {
                out.put("row", JSONObject.NULL);
            }
            call.resolve(out);
        } catch (Exception e) {
            call.reject("getMetadata failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void setMetadata(PluginCall call) {
        String key = call.getString("key", "");
        String valueJson = call.getString("valueJson", "null");
        String updatedAt = call.getString("updatedAt", "");
        try {
            ContentValues cv = new ContentValues();
            cv.put("key", key);
            cv.put("value_json", valueJson);
            cv.put("updated_at", updatedAt);
            writableDb().insertWithOnConflict("DATABASE_METADATA", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
            call.resolve();
        } catch (Exception e) {
            call.reject("setMetadata failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void listProfiles(PluginCall call) {
        try {
            JSObject out = new JSObject();
            out.put("rows", queryPayloadArray("SELECT payload_json FROM PLAYER_PROFILES ORDER BY last_active_at DESC", null));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("listProfiles failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getProfileById(PluginCall call) {
        String playerId = call.getString("playerId", "");
        try {
            JSObject out = new JSObject();
            out.put("row", querySinglePayload("SELECT payload_json FROM PLAYER_PROFILES WHERE player_id = ?", new String[]{playerId}));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("getProfileById failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getProfileByNormalizedName(PluginCall call) {
        String normalizedName = call.getString("normalizedName", "");
        try {
            JSObject out = new JSObject();
            out.put("row", querySinglePayload("SELECT payload_json FROM PLAYER_PROFILES WHERE normalized_name = ?", new String[]{normalizedName}));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("getProfileByNormalizedName failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void createPlayer(PluginCall call) {
        SQLiteDatabase db = writableDb();
        try {
            JSONObject profile = new JSONObject(call.getString("profileJson", "{}"));
            JSONObject settings = new JSONObject(call.getString("settingsJson", "{}"));
            JSONArray progression = new JSONArray(call.getString("progressionJson", "[]"));
            JSONObject stats = new JSONObject(call.getString("statisticsJson", "{}"));

            db.beginTransaction();
            try {
                upsertProfile(db, profile);
                upsertSettings(db, settings);
                upsertStatistics(db, stats);
                for (int i = 0; i < progression.length(); i++) {
                    upsertProgression(db, progression.getJSONObject(i));
                }
                db.setTransactionSuccessful();
            } finally {
                db.endTransaction();
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("createPlayer failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void updateProfile(PluginCall call) {
        try {
            JSONObject profile = new JSONObject(call.getString("profileJson", "{}"));
            upsertProfile(writableDb(), profile);
            call.resolve();
        } catch (Exception e) {
            call.reject("updateProfile failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getSettings(PluginCall call) {
        String playerId = call.getString("playerId", "");
        try {
            JSObject out = new JSObject();
            out.put("row", querySinglePayload("SELECT payload_json FROM PLAYER_SETTINGS WHERE player_id = ?", new String[]{playerId}));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("getSettings failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void saveSettings(PluginCall call) {
        try {
            JSONObject settings = new JSONObject(call.getString("settingsJson", "{}"));
            upsertSettings(writableDb(), settings);
            call.resolve();
        } catch (Exception e) {
            call.reject("saveSettings failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void saveSession(PluginCall call) {
        try {
            JSONObject session = new JSONObject(call.getString("sessionJson", "{}"));
            upsertSession(writableDb(), session);
            call.resolve();
        } catch (Exception e) {
            call.reject("saveSession failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getPlayerProgression(PluginCall call) {
        String playerId = call.getString("playerId", "");
        try {
            JSObject out = new JSObject();
            out.put("rows", queryPayloadArray("SELECT payload_json FROM PLAYER_PROGRESSION WHERE player_id = ?", new String[]{playerId}));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("getPlayerProgression failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getBestScores(PluginCall call) {
        String playerId = call.getString("playerId", "");
        try {
            JSObject out = new JSObject();
            out.put("rows", queryPayloadArray("SELECT payload_json FROM BEST_SCORES WHERE player_id = ?", new String[]{playerId}));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("getBestScores failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getAttempts(PluginCall call) {
        String playerId = call.getString("playerId", "");
        int limit = call.getInt("limit", 300);
        try {
            JSObject out = new JSObject();
            out.put("rows", queryPayloadArray("SELECT payload_json FROM LEVEL_ATTEMPTS WHERE player_id = ? ORDER BY created_at DESC LIMIT ?", new String[]{playerId, String.valueOf(limit)}));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("getAttempts failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getCompletions(PluginCall call) {
        String playerId = call.getString("playerId", "");
        try {
            JSObject out = new JSObject();
            out.put("rows", queryPayloadArray("SELECT payload_json FROM LEVEL_COMPLETIONS WHERE player_id = ? ORDER BY completed_at DESC", new String[]{playerId}));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("getCompletions failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getAchievements(PluginCall call) {
        String playerId = call.getString("playerId", "");
        try {
            JSObject out = new JSObject();
            out.put("rows", queryPayloadArray("SELECT payload_json FROM PLAYER_ACHIEVEMENTS WHERE player_id = ?", new String[]{playerId}));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("getAchievements failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getStatistics(PluginCall call) {
        String playerId = call.getString("playerId", "");
        try {
            JSObject out = new JSObject();
            out.put("row", querySinglePayload("SELECT payload_json FROM PLAYER_STATISTICS WHERE player_id = ?", new String[]{playerId}));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("getStatistics failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getHistory(PluginCall call) {
        String playerId = call.getString("playerId", "");
        int limit = call.getInt("limit", 300);
        try {
            JSObject out = new JSObject();
            out.put("rows", queryPayloadArray("SELECT payload_json FROM GAME_HISTORY WHERE player_id = ? ORDER BY timestamp DESC LIMIT ?", new String[]{playerId, String.valueOf(limit)}));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("getHistory failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void commitAttemptTransaction(PluginCall call) {
        SQLiteDatabase db = writableDb();
        try {
            JSONObject payload = new JSONObject(call.getString("payloadJson", "{}"));
            db.beginTransaction();
            try {
                upsertAttempt(db, payload.getJSONObject("attempt"));
                if (!payload.isNull("completion")) {
                    upsertCompletion(db, payload.getJSONObject("completion"));
                }
                upsertBestScore(db, payload.getJSONObject("bestScore"));
                upsertProgression(db, payload.getJSONObject("progression"));
                upsertStatistics(db, payload.getJSONObject("statistics"));
                JSONArray achArr = payload.optJSONArray("newAchievements");
                if (achArr != null) {
                    for (int i = 0; i < achArr.length(); i++) {
                        upsertAchievement(db, achArr.getJSONObject(i));
                    }
                }
                upsertHistory(db, payload.getJSONObject("history"));
                upsertSession(db, payload.getJSONObject("session"));
                upsertProfile(db, payload.getJSONObject("profile"));
                db.setTransactionSuccessful();
            } finally {
                db.endTransaction();
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("commitAttemptTransaction failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getAllBestScores(PluginCall call) {
        try {
            JSObject out = new JSObject();
            out.put("rows", queryPayloadArray("SELECT payload_json FROM BEST_SCORES", null));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("getAllBestScores failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getAllCompletions(PluginCall call) {
        try {
            JSObject out = new JSObject();
            out.put("rows", queryPayloadArray("SELECT payload_json FROM LEVEL_COMPLETIONS", null));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("getAllCompletions failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getAllAchievements(PluginCall call) {
        try {
            JSObject out = new JSObject();
            out.put("rows", queryPayloadArray("SELECT payload_json FROM PLAYER_ACHIEVEMENTS", null));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("getAllAchievements failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getAllStatistics(PluginCall call) {
        try {
            JSObject out = new JSObject();
            out.put("rows", queryPayloadArray("SELECT payload_json FROM PLAYER_STATISTICS", null));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("getAllStatistics failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void exportAll(PluginCall call) {
        try {
            JSObject bundle = buildBundle(null);
            JSObject out = new JSObject();
            out.put("bundle", bundle);
            call.resolve(out);
        } catch (Exception e) {
            call.reject("exportAll failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void exportPlayer(PluginCall call) {
        String playerId = call.getString("playerId", "");
        try {
            JSObject bundle = buildBundle(playerId);
            JSObject out = new JSObject();
            out.put("bundle", bundle);
            call.resolve(out);
        } catch (Exception e) {
            call.reject("exportPlayer failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void importBundle(PluginCall call) {
        SQLiteDatabase db = writableDb();
        String strategy = call.getString("strategy", "skip-existing");
        try {
            JSONObject bundle = new JSONObject(call.getString("bundleJson", "{}"));
            JSONArray profiles = bundle.optJSONArray("profiles");
            if (profiles == null) profiles = new JSONArray();

            Map<String, JSONObject> existingByName = new HashMap<>();
            Map<String, JSONObject> existingById = new HashMap<>();
            JSArray existingArr = queryPayloadArray("SELECT payload_json FROM PLAYER_PROFILES", null);
            for (int i = 0; i < existingArr.length(); i++) {
                JSONObject p = existingArr.getJSONObject(i);
                existingByName.put(p.optString("normalizedName"), p);
                existingById.put(p.optString("playerId"), p);
            }

            Set<String> allowedIds = new HashSet<>();
            Map<String, String> remap = new HashMap<>();
            int importedProfiles = 0;
            int skippedProfiles = 0;

            for (int i = 0; i < profiles.length(); i++) {
                JSONObject p = profiles.getJSONObject(i);
                String pid = p.getString("playerId");
                String norm = p.getString("normalizedName");
                JSONObject byName = existingByName.get(norm);
                if (byName != null) {
                    if ("skip-existing".equals(strategy)) {
                        skippedProfiles++;
                        continue;
                    }
                    String target = byName.getString("playerId");
                    remap.put(pid, target);
                    allowedIds.add(target);
                    importedProfiles++;
                } else if (existingById.containsKey(pid)) {
                    if ("skip-existing".equals(strategy)) {
                        skippedProfiles++;
                        continue;
                    }
                    allowedIds.add(pid);
                    importedProfiles++;
                } else {
                    allowedIds.add(pid);
                    importedProfiles++;
                }
            }

            if (allowedIds.isEmpty()) {
                JSObject out = new JSObject();
                out.put("importedProfiles", 0);
                out.put("skippedProfiles", skippedProfiles);
                out.put("importedRecords", 0);
                call.resolve(out);
                return;
            }

            int importedRecords = 0;
            db.beginTransaction();
            try {
                for (int i = 0; i < profiles.length(); i++) {
                    JSONObject p = profiles.getJSONObject(i);
                    String pid = remap.getOrDefault(p.getString("playerId"), p.getString("playerId"));
                    if (!allowedIds.contains(pid)) continue;
                    p.put("playerId", pid);
                    upsertProfile(db, p);
                    importedRecords++;
                }
                importedRecords += importArray(db, bundle.optJSONArray("settings"), allowedIds, remap, "settings");
                importedRecords += importArray(db, bundle.optJSONArray("sessions"), allowedIds, remap, "sessions");
                importedRecords += importArray(db, bundle.optJSONArray("attempts"), allowedIds, remap, "attempts");
                importedRecords += importArray(db, bundle.optJSONArray("completions"), allowedIds, remap, "completions");
                importedRecords += importArray(db, bundle.optJSONArray("bestScores"), allowedIds, remap, "bestScores");
                importedRecords += importArray(db, bundle.optJSONArray("achievements"), allowedIds, remap, "achievements");
                importedRecords += importArray(db, bundle.optJSONArray("progression"), allowedIds, remap, "progression");
                importedRecords += importArray(db, bundle.optJSONArray("history"), allowedIds, remap, "history");
                importedRecords += importArray(db, bundle.optJSONArray("statistics"), allowedIds, remap, "statistics");
                db.setTransactionSuccessful();
            } finally {
                db.endTransaction();
            }

            JSObject out = new JSObject();
            out.put("importedProfiles", importedProfiles);
            out.put("skippedProfiles", skippedProfiles);
            out.put("importedRecords", importedRecords);
            call.resolve(out);
        } catch (Exception e) {
            call.reject("importBundle failed: " + e.getMessage(), e);
        }
    }

    private int importArray(SQLiteDatabase db, JSONArray arr, Set<String> allowedIds, Map<String, String> remap, String kind) throws JSONException {
        if (arr == null) return 0;
        int count = 0;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject obj = arr.getJSONObject(i);
            String pid = remap.getOrDefault(obj.optString("playerId"), obj.optString("playerId"));
            if (!allowedIds.contains(pid)) continue;
            obj.put("playerId", pid);
            switch (kind) {
                case "settings": upsertSettings(db, obj); break;
                case "sessions": upsertSession(db, obj); break;
                case "attempts": upsertAttempt(db, obj); break;
                case "completions": upsertCompletion(db, obj); break;
                case "bestScores":
                    obj.put("key", pid + ":" + obj.optString("mode") + ":" + obj.optString("track") + ":" + obj.optInt("levelNumber"));
                    upsertBestScore(db, obj);
                    break;
                case "achievements":
                    obj.put("key", pid + ":" + obj.optString("achievementId"));
                    upsertAchievement(db, obj);
                    break;
                case "progression":
                    obj.put("key", pid + ":" + obj.optString("mode") + ":" + obj.optString("track"));
                    upsertProgression(db, obj);
                    break;
                case "history": upsertHistory(db, obj); break;
                case "statistics": upsertStatistics(db, obj); break;
            }
            count++;
        }
        return count;
    }

    private JSObject buildBundle(String playerId) throws JSONException {
        JSObject b = new JSObject();
        b.put("format", "irvora-backup-v1");
        b.put("exportedAt", java.time.Instant.now().toString());
        b.put("databaseName", DB_NAME);
        b.put("databaseVersion", DB_VERSION);
        b.put("scope", playerId == null ? "all" : "player");

        String[] args = playerId == null ? null : new String[]{playerId};
        String where = playerId == null ? "" : " WHERE player_id = ?";

        b.put("profiles", queryPayloadArray("SELECT payload_json FROM PLAYER_PROFILES" + where, args));
        b.put("settings", queryPayloadArray("SELECT payload_json FROM PLAYER_SETTINGS" + where, args));
        b.put("sessions", queryPayloadArray("SELECT payload_json FROM GAME_SESSIONS" + where, args));
        b.put("attempts", queryPayloadArray("SELECT payload_json FROM LEVEL_ATTEMPTS" + where, args));
        b.put("completions", queryPayloadArray("SELECT payload_json FROM LEVEL_COMPLETIONS" + where, args));
        b.put("bestScores", queryPayloadArray("SELECT payload_json FROM BEST_SCORES" + where, args));
        b.put("achievements", queryPayloadArray("SELECT payload_json FROM PLAYER_ACHIEVEMENTS" + where, args));
        b.put("statistics", queryPayloadArray("SELECT payload_json FROM PLAYER_STATISTICS" + where, args));
        b.put("progression", queryPayloadArray("SELECT payload_json FROM PLAYER_PROGRESSION" + where, args));
        b.put("history", queryPayloadArray("SELECT payload_json FROM GAME_HISTORY" + where, args));

        JSArray metaArr = new JSArray();
        try (Cursor c = readableDb().rawQuery("SELECT key, value_json, updated_at FROM DATABASE_METADATA", null)) {
            while (c.moveToNext()) {
                JSObject m = new JSObject();
                m.put("key", c.getString(0));
                m.put("value", parseAnyJson(c.getString(1)));
                m.put("updatedAt", c.getString(2));
                metaArr.put(m);
            }
        }
        b.put("metadata", metaArr);
        return b;
    }

    private Object parseAnyJson(String raw) {
        if (raw == null) return JSONObject.NULL;
        try {
            return new org.json.JSONTokener(raw).nextValue();
        } catch (Exception e) {
            return raw;
        }
    }

    private Object querySinglePayload(String sql, String[] args) throws JSONException {
        try (Cursor c = readableDb().rawQuery(sql, args)) {
            if (c.moveToFirst()) return new JSONObject(c.getString(0));
            return JSONObject.NULL;
        }
    }

    private JSArray queryPayloadArray(String sql, String[] args) throws JSONException {
        JSArray arr = new JSArray();
        try (Cursor c = readableDb().rawQuery(sql, args)) {
            while (c.moveToNext()) {
                arr.put(new JSONObject(c.getString(0)));
            }
        }
        return arr;
    }

    private void upsertProfile(SQLiteDatabase db, JSONObject p) {
        ContentValues cv = new ContentValues();
        cv.put("player_id", p.optString("playerId"));
        cv.put("display_name", p.optString("displayName"));
        cv.put("normalized_name", p.optString("normalizedName"));
        cv.put("last_active_at", p.optString("lastActiveAt"));
        cv.put("payload_json", p.toString());
        db.insertWithOnConflict("PLAYER_PROFILES", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    private void upsertSettings(SQLiteDatabase db, JSONObject s) {
        ContentValues cv = new ContentValues();
        cv.put("player_id", s.optString("playerId"));
        cv.put("payload_json", s.toString());
        db.insertWithOnConflict("PLAYER_SETTINGS", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    private void upsertSession(SQLiteDatabase db, JSONObject s) {
        ContentValues cv = new ContentValues();
        cv.put("session_id", s.optString("sessionId"));
        cv.put("player_id", s.optString("playerId"));
        cv.put("started_at", s.optString("startedAt"));
        cv.put("payload_json", s.toString());
        db.insertWithOnConflict("GAME_SESSIONS", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    private void upsertAttempt(SQLiteDatabase db, JSONObject a) {
        ContentValues cv = new ContentValues();
        cv.put("attempt_id", a.optString("attemptId"));
        cv.put("player_id", a.optString("playerId"));
        cv.put("mode", a.optString("mode"));
        cv.put("category", a.optString("category"));
        cv.put("level_id", a.optString("levelId"));
        cv.put("score", a.optInt("score"));
        cv.put("created_at", a.optString("createdAt"));
        cv.put("payload_json", a.toString());
        db.insertWithOnConflict("LEVEL_ATTEMPTS", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    private void upsertCompletion(SQLiteDatabase db, JSONObject c) {
        ContentValues cv = new ContentValues();
        cv.put("completion_id", c.optString("completionId"));
        cv.put("player_id", c.optString("playerId"));
        cv.put("mode", c.optString("mode"));
        cv.put("category", c.optString("category"));
        cv.put("level_id", c.optString("levelId"));
        cv.put("score", c.optInt("score"));
        cv.put("completed_at", c.optString("completedAt"));
        cv.put("payload_json", c.toString());
        db.insertWithOnConflict("LEVEL_COMPLETIONS", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    private void upsertBestScore(SQLiteDatabase db, JSONObject b) {
        ContentValues cv = new ContentValues();
        cv.put("score_key", b.optString("key"));
        cv.put("player_id", b.optString("playerId"));
        cv.put("mode", b.optString("mode"));
        cv.put("category", b.optString("category"));
        cv.put("level_id", b.optString("levelId"));
        cv.put("best_score", b.optInt("bestScore"));
        cv.put("payload_json", b.toString());
        db.insertWithOnConflict("BEST_SCORES", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    private void upsertAchievement(SQLiteDatabase db, JSONObject a) {
        ContentValues cv = new ContentValues();
        cv.put("ach_key", a.optString("key"));
        cv.put("player_id", a.optString("playerId"));
        cv.put("earned_at", a.optString("earnedAt"));
        cv.put("payload_json", a.toString());
        db.insertWithOnConflict("PLAYER_ACHIEVEMENTS", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    private void upsertStatistics(SQLiteDatabase db, JSONObject s) {
        ContentValues cv = new ContentValues();
        cv.put("player_id", s.optString("playerId"));
        cv.put("payload_json", s.toString());
        db.insertWithOnConflict("PLAYER_STATISTICS", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    private void upsertProgression(SQLiteDatabase db, JSONObject p) {
        ContentValues cv = new ContentValues();
        cv.put("prog_key", p.optString("key"));
        cv.put("player_id", p.optString("playerId"));
        cv.put("mode", p.optString("mode"));
        cv.put("payload_json", p.toString());
        db.insertWithOnConflict("PLAYER_PROGRESSION", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    private void upsertHistory(SQLiteDatabase db, JSONObject h) {
        ContentValues cv = new ContentValues();
        cv.put("history_id", h.optString("historyId"));
        cv.put("player_id", h.optString("playerId"));
        cv.put("timestamp", h.optString("timestamp"));
        cv.put("score", h.optInt("score"));
        cv.put("payload_json", h.toString());
        db.insertWithOnConflict("GAME_HISTORY", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    private static class DbHelper extends SQLiteOpenHelper {
        DbHelper(Context ctx) {
            super(ctx, DB_NAME, null, DB_VERSION);
        }

        @Override
        public void onConfigure(SQLiteDatabase db) {
            super.onConfigure(db);
            db.setForeignKeyConstraintsEnabled(true);
        }

        @Override
        public void onCreate(SQLiteDatabase db) {
            db.execSQL("CREATE TABLE IF NOT EXISTS PLAYER_PROFILES (player_id TEXT PRIMARY KEY, display_name TEXT NOT NULL, normalized_name TEXT NOT NULL UNIQUE, last_active_at TEXT NOT NULL, payload_json TEXT NOT NULL)");
            db.execSQL("CREATE INDEX IF NOT EXISTS idx_profiles_norm ON PLAYER_PROFILES(normalized_name)");

            db.execSQL("CREATE TABLE IF NOT EXISTS PLAYER_SETTINGS (player_id TEXT PRIMARY KEY REFERENCES PLAYER_PROFILES(player_id) ON DELETE CASCADE, payload_json TEXT NOT NULL)");
            db.execSQL("CREATE TABLE IF NOT EXISTS GAME_SESSIONS (session_id TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES PLAYER_PROFILES(player_id) ON DELETE CASCADE, started_at TEXT NOT NULL, payload_json TEXT NOT NULL)");
            db.execSQL("CREATE INDEX IF NOT EXISTS idx_sessions_player ON GAME_SESSIONS(player_id, started_at)");

            db.execSQL("CREATE TABLE IF NOT EXISTS LEVEL_ATTEMPTS (attempt_id TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES PLAYER_PROFILES(player_id) ON DELETE CASCADE, mode TEXT NOT NULL, category TEXT NOT NULL, level_id TEXT NOT NULL, score INTEGER NOT NULL, created_at TEXT NOT NULL, payload_json TEXT NOT NULL)");
            db.execSQL("CREATE INDEX IF NOT EXISTS idx_attempts_player ON LEVEL_ATTEMPTS(player_id, created_at)");

            db.execSQL("CREATE TABLE IF NOT EXISTS LEVEL_COMPLETIONS (completion_id TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES PLAYER_PROFILES(player_id) ON DELETE CASCADE, mode TEXT NOT NULL, category TEXT NOT NULL, level_id TEXT NOT NULL, score INTEGER NOT NULL, completed_at TEXT NOT NULL, payload_json TEXT NOT NULL)");
            db.execSQL("CREATE INDEX IF NOT EXISTS idx_completions_player ON LEVEL_COMPLETIONS(player_id, completed_at)");

            db.execSQL("CREATE TABLE IF NOT EXISTS BEST_SCORES (score_key TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES PLAYER_PROFILES(player_id) ON DELETE CASCADE, mode TEXT NOT NULL, category TEXT NOT NULL, level_id TEXT NOT NULL, best_score INTEGER NOT NULL, payload_json TEXT NOT NULL)");
            db.execSQL("CREATE INDEX IF NOT EXISTS idx_best_player ON BEST_SCORES(player_id, mode)");

            db.execSQL("CREATE TABLE IF NOT EXISTS PLAYER_ACHIEVEMENTS (ach_key TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES PLAYER_PROFILES(player_id) ON DELETE CASCADE, earned_at TEXT NOT NULL, payload_json TEXT NOT NULL)");
            db.execSQL("CREATE INDEX IF NOT EXISTS idx_ach_player ON PLAYER_ACHIEVEMENTS(player_id)");

            db.execSQL("CREATE TABLE IF NOT EXISTS PLAYER_STATISTICS (player_id TEXT PRIMARY KEY REFERENCES PLAYER_PROFILES(player_id) ON DELETE CASCADE, payload_json TEXT NOT NULL)");

            db.execSQL("CREATE TABLE IF NOT EXISTS PLAYER_PROGRESSION (prog_key TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES PLAYER_PROFILES(player_id) ON DELETE CASCADE, mode TEXT NOT NULL, payload_json TEXT NOT NULL)");
            db.execSQL("CREATE INDEX IF NOT EXISTS idx_prog_player ON PLAYER_PROGRESSION(player_id, mode)");

            db.execSQL("CREATE TABLE IF NOT EXISTS GAME_HISTORY (history_id TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES PLAYER_PROFILES(player_id) ON DELETE CASCADE, timestamp TEXT NOT NULL, score INTEGER NOT NULL, payload_json TEXT NOT NULL)");
            db.execSQL("CREATE INDEX IF NOT EXISTS idx_hist_player ON GAME_HISTORY(player_id, timestamp)");

            db.execSQL("CREATE TABLE IF NOT EXISTS DATABASE_METADATA (key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at TEXT NOT NULL)");
        }

        @Override
        public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
            onCreate(db);
        }
    }
}
