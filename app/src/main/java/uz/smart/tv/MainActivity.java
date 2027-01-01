package uz.smart.tv;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkInfo;
import android.net.NetworkRequest;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.provider.Settings;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputFilter;
import android.text.InputType;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.BaseAdapter;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.Spinner;
import android.widget.TextView;

import androidx.core.content.FileProvider;
import org.conscrypt.Conscrypt;
import java.security.KeyStore;
import java.security.Provider;
import java.security.Security;
import java.security.cert.Certificate;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.Collection;
import java.util.Date;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.VideoSize;
import androidx.media3.ui.AspectRatioFrameLayout;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.DefaultLoadControl;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.exoplayer.trackselection.DefaultTrackSelector;
import androidx.media3.ui.PlayerView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLConnection;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class MainActivity extends Activity {

    // Premium Dark OTT Palette
    private static final int COL_BG = Color.parseColor("#080C14");
    private static final int COL_SIDEBAR = Color.parseColor("#101622");
    private static final int COL_SURFACE = Color.parseColor("#182132");
    private static final int COL_SURFACE_ACTIVE = Color.parseColor("#17283D");
    private static final int COL_BORDER = Color.parseColor("#253248");
    private static final int COL_ACCENT = Color.parseColor("#38BDF8");
    private static final int COL_TEXT_PRIMARY = Color.parseColor("#F1F5F9");
    private static final int COL_TEXT_SECONDARY = Color.parseColor("#94A3B8");
    private static final int COL_STAR_GOLD = Color.parseColor("#FBBF24");
    private static final int COL_LIVE = Color.parseColor("#10B981");
    private static final int COL_WARN = Color.parseColor("#F59E0B");
    private static final int COL_ERR = Color.parseColor("#F43F5E");

    private static final String WORKER_BASE_URL =
            "https://uz-smart-tv.gpishka3.workers.dev";
    private static final String DEFAULT_PLAYLIST_URL = WORKER_BASE_URL + "/playlist.m3u";
    private static final String REMOTE_CONFIG_URL = WORKER_BASE_URL + "/api/config";
    private static final String ADULT_UNLOCK_URL = WORKER_BASE_URL + "/api/adult/unlock";
    private static final String GITHUB_RELEASES_API =
            "https://api.github.com/repos/gpishka3-blip/uz-smart-tv/releases/latest";
    private static final int MAX_PLAYLIST_BYTES = 4_000_000;
    private static final int MAX_RETRIES = 5;
    private static final long HUD_AUTO_HIDE_MS = 5_000L;
    private static final Pattern GROUP_PATTERN = Pattern.compile("group-title=\"([^\"]*)\"");

    static class Channel {
        final String name;
        final String group;
        final boolean isAdult;
        final ArrayList<String> urls = new ArrayList<>();

        Channel(String name, String group) {
            this(name, group, false);
        }

        Channel(String name, String group, boolean isAdult) {
            this.name = name;
            this.group = group;
            this.isAdult = isAdult;
        }
    }

    private final ArrayList<Channel> channels = new ArrayList<>();
    private final ArrayList<Channel> adultChannels = new ArrayList<>();
    private final ArrayList<Channel> shown = new ArrayList<>();
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final HashSet<String> fav = new HashSet<>();

    private ExoPlayer player;
    private DefaultTrackSelector tracks;
    private PlayerView video;
    private ListView list;
    private LinearLayout sidebar;
    private View sidebarDivider;
    private Spinner groups;
    private ImageButton favFilterBtn;
    private TextView searchBtn;
    private TextView dialBadge;
    private ChannelAdapter adapter;

    // YouTube-style overlay HUD inside player
    private LinearLayout bottomHud;
    private View liveDot;
    private TextView hudTitle;
    private TextView hudSubtitle;
    private ImageButton hudFavBtn;
    private ImageButton hudFullscreenBtn;

    private Channel current;
    private Channel previousChannel;
    private String searchQuery = "";
    private String currentVideoRes = "";
    private int resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FIT;
    private int sleepMinutes = 0;
    private long sleepDeadlineMs = 0L;
    private final StringBuilder dialBuffer = new StringBuilder();
    private int source = 0;
    private int retries = 0;
    private int generation = 0;
    private boolean weak = true;
    private boolean active = false;
    private boolean favFilterOn = false;
    private boolean isFullscreen = false;
    private boolean waitingForNetwork = false;
    private boolean adultEnabledRemotely = false;
    private boolean adultUnlocked = false;
    private WifiManager wifiManager;
    private WifiManager.WifiLock wifiLock;
    private ConnectivityManager connectivityManager;
    private ConnectivityManager.NetworkCallback networkCallback;
    private String lastStateText = "Готов";
    private int lastDotColor = COL_LIVE;
    private SharedPreferences prefs;

    private final Runnable hideHudTask = () -> {
        if (isFullscreen && bottomHud != null) {
            bottomHud.setVisibility(View.GONE);
        }
    };

    private final Runnable dialCommitTask = () -> {
        String numStr = dialBuffer.toString();
        dialBuffer.setLength(0);
        if (dialBadge != null) {
            dialBadge.setVisibility(View.GONE);
        }
        try {
            int num = Integer.parseInt(numStr);
            if (num >= 1 && num <= shown.size()) {
                play(shown.get(num - 1));
            } else {
                updateHudText("Канал №" + num + " не найден", COL_WARN);
                showHud();
            }
        } catch (NumberFormatException ignored) {
        }
    };

    private final Runnable sleepCheckTask = new Runnable() {
        @Override
        public void run() {
            if (sleepMinutes <= 0 || sleepDeadlineMs <= 0L) {
                return;
            }
            long remainMs = sleepDeadlineMs - System.currentTimeMillis();
            if (remainMs <= 0L) {
                sleepMinutes = 0;
                sleepDeadlineMs = 0L;
                if (player != null) {
                    player.pause();
                }
                updateHudText("Таймер сна — выключение", COL_WARN);
                showHud();
                handler.postDelayed(() -> finish(), 800L);
            } else {
                handler.postDelayed(this, Math.min(remainMs, 15_000L));
            }
        }
    };

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()));
    }

    private GradientDrawable roundRect(int fillColor, int strokeColor, int strokeDp, int radiusDp) {
        GradientDrawable d = new GradientDrawable();
        d.setShape(GradientDrawable.RECTANGLE);
        d.setCornerRadius(dp(radiusDp));
        d.setColor(fillColor);
        if (strokeDp > 0) {
            d.setStroke(dp(strokeDp), strokeColor);
        }
        return d;
    }

    private StateListDrawable focusableBg(int normalColor, int pressedColor, int strokeColor, int radiusDp) {
        StateListDrawable states = new StateListDrawable();
        states.addState(new int[]{android.R.attr.state_focused},
                roundRect(pressedColor, COL_ACCENT, 2, radiusDp));
        states.addState(new int[]{android.R.attr.state_selected},
                roundRect(pressedColor, COL_ACCENT, 2, radiusDp));
        states.addState(new int[]{android.R.attr.state_pressed},
                roundRect(pressedColor, COL_ACCENT, 1, radiusDp));
        states.addState(new int[]{},
                roundRect(normalColor, strokeColor, strokeColor == Color.TRANSPARENT ? 0 : 1, radiusDp));
        return states;
    }

    private String read(InputStream in) throws IOException {
        try (InputStream x = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = x.read(buf)) != -1) {
                if (out.size() + n > MAX_PLAYLIST_BYTES) {
                    throw new IOException("Playlist too large");
                }
                out.write(buf, 0, n);
            }
            return out.toString("UTF-8");
        }
    }

    private void parseIntoChannels(String content) {
        if (content == null || content.isEmpty()) {
            return;
        }
        String name = null;
        String group = "Импорт";
        for (String raw : content.split("\\r?\\n")) {
            String line = raw.trim();
            if (line.startsWith("#EXTINF:")) {
                int comma = line.lastIndexOf(',');
                name = comma >= 0 ? line.substring(comma + 1).trim() : null;
                Matcher m = GROUP_PATTERN.matcher(line);
                group = m.find() && !m.group(1).trim().isEmpty() ? m.group(1).trim() : "Импорт";
            } else if (line.startsWith("https://") && name != null && !name.isEmpty()) {
                if ("18+".equals(group)) {
                    name = null;
                    continue;
                }
                Channel existing = null;
                for (Channel c : channels) {
                    if (c.name.equals(name) && c.group.equals(group)) {
                        existing = c;
                        break;
                    }
                }
                if (existing == null) {
                    existing = new Channel(name, group);
                    channels.add(existing);
                }
                if (!existing.urls.contains(line)) {
                    existing.urls.add(line);
                }
                name = null;
            }
        }
    }

    private void reloadAllChannels(String importedText) {
        String prevName = current != null ? current.name : null;
        String prevGroup = current != null ? current.group : null;
        channels.clear();
        try {
            parseIntoChannels(read(getAssets().open("channels.m3u")));
        } catch (IOException ignored) {
        }
        parseIntoChannels(importedText);

        current = null;
        if (prevName != null) {
            for (Channel c : channels) {
                if (c.name.equals(prevName) && c.group.equals(prevGroup)) {
                    current = c;
                    break;
                }
            }
        }
    }

    private class ChannelAdapter extends BaseAdapter {
        @Override
        public int getCount() {
            return shown.size();
        }

        @Override
        public Channel getItem(int position) {
            return shown.get(position);
        }

        @Override
        public long getItemId(int position) {
            return position;
        }

        @Override
        public View getView(int position, View convertView, ViewGroup parent) {
            Channel ch = shown.get(position);
            boolean isActive = (ch == current);
            boolean isFav = fav.contains(ch.name);

            LinearLayout row;
            View accentBar;
            TextView numView;
            TextView nameView;
            TextView groupView;
            ImageView starView;

            if (convertView == null) {
                row = new LinearLayout(MainActivity.this);
                row.setOrientation(LinearLayout.HORIZONTAL);
                row.setGravity(Gravity.CENTER_VERTICAL);
                row.setPadding(dp(4), dp(8), dp(10), dp(8));

                accentBar = new View(MainActivity.this);
                LinearLayout.LayoutParams barLp = new LinearLayout.LayoutParams(dp(3), dp(28));
                barLp.rightMargin = dp(8);
                row.addView(accentBar, barLp);

                numView = new TextView(MainActivity.this);
                numView.setTextSize(12);
                numView.setTypeface(Typeface.MONOSPACE);
                numView.setGravity(Gravity.END);
                LinearLayout.LayoutParams numLp = new LinearLayout.LayoutParams(dp(24), LinearLayout.LayoutParams.WRAP_CONTENT);
                numLp.rightMargin = dp(10);
                row.addView(numView, numLp);

                LinearLayout textCol = new LinearLayout(MainActivity.this);
                textCol.setOrientation(LinearLayout.VERTICAL);

                nameView = new TextView(MainActivity.this);
                nameView.setTextSize(14);
                nameView.setSingleLine(true);
                nameView.setEllipsize(TextUtils.TruncateAt.END);
                textCol.addView(nameView);

                groupView = new TextView(MainActivity.this);
                groupView.setTextSize(11);
                groupView.setSingleLine(true);
                groupView.setEllipsize(TextUtils.TruncateAt.END);
                textCol.addView(groupView);

                row.addView(textCol, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

                starView = new ImageView(MainActivity.this);
                LinearLayout.LayoutParams starLp = new LinearLayout.LayoutParams(dp(18), dp(18));
                starLp.leftMargin = dp(6);
                row.addView(starView, starLp);

                row.setTag(new View[]{accentBar, numView, nameView, groupView, starView});
            } else {
                row = (LinearLayout) convertView;
                View[] refs = (View[]) row.getTag();
                accentBar = refs[0];
                numView = (TextView) refs[1];
                nameView = (TextView) refs[2];
                groupView = (TextView) refs[3];
                starView = (ImageView) refs[4];
            }

            row.setBackground(focusableBg(
                    isActive ? COL_SURFACE_ACTIVE : Color.TRANSPARENT,
                    COL_SURFACE,
                    isActive ? Color.parseColor("#2B4C73") : Color.TRANSPARENT,
                    10));

            accentBar.setBackground(roundRect(isActive ? COL_ACCENT : Color.TRANSPARENT, Color.TRANSPARENT, 0, 2));

            numView.setText(String.format(Locale.US, "%02d", position + 1));
            numView.setTextColor(isActive ? COL_ACCENT : COL_TEXT_SECONDARY);

            nameView.setText(ch.name);
            nameView.setTextColor(isActive ? Color.WHITE : COL_TEXT_PRIMARY);
            nameView.setTypeface(null, isActive ? Typeface.BOLD : Typeface.NORMAL);

            groupView.setText(ch.group);
            groupView.setTextColor(isActive ? Color.parseColor("#7DD3FC") : COL_TEXT_SECONDARY);

            if (isFav) {
                starView.setImageResource(R.drawable.ic_star_filled);
                starView.setVisibility(View.VISIBLE);
            } else {
                starView.setVisibility(View.INVISIBLE);
            }

            return row;
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Enable modern TLS 1.2/1.3 + bundled modern root CAs (Cloudflare GTS, ISRG, DigiCert, USERTrust)
        installModernTls();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        prefs = getSharedPreferences("tv", MODE_PRIVATE);
        fav.addAll(prefs.getStringSet("fav", new HashSet<>()));
        weak = prefs.getBoolean("weak", true);
        resizeMode = prefs.getInt("resize_mode", AspectRatioFrameLayout.RESIZE_MODE_FIT);

        reloadAllChannels(prefs.getString("import", ""));

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.HORIZONTAL);
        root.setBackgroundColor(COL_BG);

        // === LEFT SIDEBAR ===
        sidebar = new LinearLayout(this);
        sidebar.setOrientation(LinearLayout.VERTICAL);
        sidebar.setBackgroundColor(COL_SIDEBAR);
        sidebar.setPadding(dp(12), dp(12), dp(12), dp(8));
        root.addView(sidebar, new LinearLayout.LayoutParams(dp(276), LinearLayout.LayoutParams.MATCH_PARENT));

        // Header row: Logo + Title + Settings gear
        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(2), 0, 0, dp(10));

        TextView badge = new TextView(this);
        badge.setText("TV");
        badge.setTextSize(11);
        badge.setTypeface(null, Typeface.BOLD);
        badge.setTextColor(COL_BG);
        badge.setGravity(Gravity.CENTER);
        badge.setBackground(roundRect(COL_ACCENT, Color.TRANSPARENT, 0, 7));
        LinearLayout.LayoutParams badgeLp = new LinearLayout.LayoutParams(dp(28), dp(28));
        badgeLp.rightMargin = dp(8);
        header.addView(badge, badgeLp);

        TextView title = new TextView(this);
        title.setText("UZ SMART TV");
        title.setTextSize(16);
        title.setTypeface(null, Typeface.BOLD);
        title.setTextColor(COL_TEXT_PRIMARY);
        header.addView(title, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        searchBtn = new TextView(this);
        searchBtn.setText("Поиск");
        searchBtn.setTextSize(11);
        searchBtn.setTypeface(null, Typeface.BOLD);
        searchBtn.setTextColor(COL_TEXT_PRIMARY);
        searchBtn.setGravity(Gravity.CENTER);
        searchBtn.setBackground(focusableBg(COL_SURFACE, Color.parseColor("#243147"), COL_BORDER, 9));
        searchBtn.setPadding(dp(9), dp(0), dp(9), dp(0));
        searchBtn.setId(View.generateViewId());
        searchBtn.setFocusable(true);
        searchBtn.setFocusableInTouchMode(false);
        searchBtn.setOnClickListener(v -> showSearchDialog());
        LinearLayout.LayoutParams sBtnLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, dp(36));
        sBtnLp.rightMargin = dp(6);
        header.addView(searchBtn, sBtnLp);

        ImageButton settingsBtn = new ImageButton(this);
        settingsBtn.setImageResource(R.drawable.ic_settings);
        settingsBtn.setScaleType(ImageView.ScaleType.CENTER_INSIDE);
        settingsBtn.setBackground(focusableBg(COL_SURFACE, Color.parseColor("#243147"), COL_BORDER, 9));
        settingsBtn.setPadding(dp(8), dp(8), dp(8), dp(8));
        settingsBtn.setId(View.generateViewId());
        settingsBtn.setFocusable(true);
        settingsBtn.setFocusableInTouchMode(false);
        settingsBtn.setContentDescription("Настройки");
        settingsBtn.setOnClickListener(v -> showSettingsDialog());
        header.addView(settingsBtn, new LinearLayout.LayoutParams(dp(36), dp(36)));

        sidebar.addView(header);

        // Filter row: Category Spinner ("Все") + Favorites star button right next to it
        LinearLayout filterRow = new LinearLayout(this);
        filterRow.setOrientation(LinearLayout.HORIZONTAL);
        filterRow.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams filterRowLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        filterRowLp.bottomMargin = dp(10);

        groups = new Spinner(this);
        groups.setId(View.generateViewId());
        groups.setFocusable(true);
        groups.setFocusableInTouchMode(false);
        groups.setBackground(focusableBg(COL_SURFACE, Color.parseColor("#243147"), COL_BORDER, 9));
        groups.setPadding(dp(6), dp(2), dp(6), dp(2));
        LinearLayout.LayoutParams spinLp = new LinearLayout.LayoutParams(0, dp(38), 1f);
        spinLp.rightMargin = dp(8);
        filterRow.addView(groups, spinLp);

        favFilterBtn = new ImageButton(this);
        favFilterBtn.setId(View.generateViewId());
        favFilterBtn.setFocusable(true);
        favFilterBtn.setFocusableInTouchMode(false);
        favFilterBtn.setScaleType(ImageView.ScaleType.CENTER_INSIDE);
        favFilterBtn.setPadding(dp(8), dp(8), dp(8), dp(8));
        favFilterBtn.setContentDescription("Избранное");
        favFilterBtn.setOnClickListener(v -> {
            favFilterOn = !favFilterOn;
            updateFavFilterButton();
            refresh();
        });
        filterRow.addView(favFilterBtn, new LinearLayout.LayoutParams(dp(42), dp(38)));
        updateFavFilterButton();

        sidebar.addView(filterRow, filterRowLp);

        // Subtle divider line under filters
        View filterDiv = new View(this);
        filterDiv.setBackgroundColor(COL_BORDER);
        LinearLayout.LayoutParams fdLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(1));
        fdLp.bottomMargin = dp(6);
        sidebar.addView(filterDiv, fdLp);

        // Full-height Channel List (clean, zero clutter buttons at bottom!)
        list = new ListView(this);
        list.setId(View.generateViewId());
        list.setFocusable(true);
        list.setFocusableInTouchMode(false);
        list.setItemsCanFocus(false);
        list.setDivider(null);
        list.setDividerHeight(dp(4));
        StateListDrawable listSel = new StateListDrawable();
        listSel.addState(new int[]{android.R.attr.state_focused},
                roundRect(Color.parseColor("#2238BDF8"), COL_ACCENT, 2, 10));
        listSel.addState(new int[]{android.R.attr.state_selected},
                roundRect(Color.parseColor("#2238BDF8"), COL_ACCENT, 2, 10));
        listSel.addState(new int[]{}, roundRect(Color.TRANSPARENT, Color.TRANSPARENT, 0, 10));
        list.setSelector(listSel);
        list.setDrawSelectorOnTop(true);
        list.setVerticalScrollBarEnabled(false);
        adapter = new ChannelAdapter();
        list.setAdapter(adapter);
        list.setOnItemClickListener((parent, view, position, id) -> {
            if (position >= 0 && position < shown.size()) {
                play(shown.get(position));
            }
        });
        sidebar.addView(list, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        // Vertical border between sidebar and video
        sidebarDivider = new View(this);
        sidebarDivider.setBackgroundColor(COL_BORDER);
        root.addView(sidebarDivider, new LinearLayout.LayoutParams(dp(1), LinearLayout.LayoutParams.MATCH_PARENT));

        // === RIGHT PLAYER PANE (YouTube-style overlay) ===
        FrameLayout playerPane = new FrameLayout(this);
        playerPane.setBackgroundColor(Color.BLACK);
        root.addView(playerPane, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1f));

        video = new PlayerView(this);
        video.setUseController(false);
        video.setKeepContentOnPlayerReset(true);
        video.setBackgroundColor(Color.BLACK);
        video.setResizeMode(resizeMode);
        playerPane.addView(video, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        dialBadge = new TextView(this);
        dialBadge.setVisibility(View.GONE);
        dialBadge.setTextSize(34);
        dialBadge.setTypeface(null, Typeface.BOLD);
        dialBadge.setTextColor(Color.WHITE);
        dialBadge.setPadding(dp(20), dp(10), dp(20), dp(10));
        dialBadge.setBackground(roundRect(Color.parseColor("#CC0F172A"), COL_ACCENT, 2, 12));
        FrameLayout.LayoutParams dialLp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.TOP | Gravity.END);
        dialLp.setMargins(0, dp(22), dp(22), 0);
        playerPane.addView(dialBadge, dialLp);

        // Tap anywhere on video to show/hide HUD in fullscreen
        video.setOnClickListener(v -> toggleHud());

        // Bottom YouTube-style overlay bar with gradient scrim
        bottomHud = new LinearLayout(this);
        bottomHud.setOrientation(LinearLayout.HORIZONTAL);
        bottomHud.setGravity(Gravity.CENTER_VERTICAL);
        bottomHud.setPadding(dp(16), dp(22), dp(12), dp(12));
        GradientDrawable scrim = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{Color.TRANSPARENT, Color.parseColor("#B805080F"), Color.parseColor("#E605080F")});
        bottomHud.setBackground(scrim);

        liveDot = new View(this);
        LinearLayout.LayoutParams dotLp = new LinearLayout.LayoutParams(dp(8), dp(8));
        dotLp.rightMargin = dp(8);
        liveDot.setBackground(roundRect(COL_LIVE, Color.TRANSPARENT, 0, 4));
        bottomHud.addView(liveDot, dotLp);

        LinearLayout hudTextCol = new LinearLayout(this);
        hudTextCol.setOrientation(LinearLayout.VERTICAL);

        hudTitle = new TextView(this);
        hudTitle.setText("Выберите канал");
        hudTitle.setTextSize(15);
        hudTitle.setTypeface(null, Typeface.BOLD);
        hudTitle.setTextColor(Color.WHITE);
        hudTitle.setSingleLine(true);
        hudTitle.setEllipsize(TextUtils.TruncateAt.END);
        hudTextCol.addView(hudTitle);

        hudSubtitle = new TextView(this);
        hudSubtitle.setText("Эконом (480p)");
        hudSubtitle.setTextSize(11);
        hudSubtitle.setTextColor(Color.parseColor("#CBD5E1"));
        hudSubtitle.setSingleLine(true);
        hudTextCol.addView(hudSubtitle);

        bottomHud.addView(hudTextCol, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        // Quick Favorite button on player HUD (next to fullscreen)
        hudFavBtn = new ImageButton(this);
        hudFavBtn.setId(View.generateViewId());
        hudFavBtn.setFocusable(true);
        hudFavBtn.setFocusableInTouchMode(false);
        hudFavBtn.setScaleType(ImageView.ScaleType.CENTER_INSIDE);
        hudFavBtn.setPadding(dp(9), dp(9), dp(9), dp(9));
        hudFavBtn.setBackground(focusableBg(Color.parseColor("#660F172A"), Color.parseColor("#AA1E293B"), Color.TRANSPARENT, 8));
        hudFavBtn.setContentDescription("Добавить в избранное");
        hudFavBtn.setOnClickListener(v -> {
            if (current != null) {
                if (current.isAdult) {
                    updateHudText("Избранное отключено для 18+", COL_WARN);
                    showHud();
                    return;
                }
                if (!fav.add(current.name)) {
                    fav.remove(current.name);
                }
                prefs.edit().putStringSet("fav", new HashSet<>(fav)).apply();
                updateHudFavIcon();
                refresh();
                scheduleHudHide();
            }
        });
        LinearLayout.LayoutParams hFavLp = new LinearLayout.LayoutParams(dp(40), dp(40));
        hFavLp.rightMargin = dp(6);
        bottomHud.addView(hudFavBtn, hFavLp);

        // YouTube-style Fullscreen toggle button in bottom-right corner
        hudFullscreenBtn = new ImageButton(this);
        hudFullscreenBtn.setId(View.generateViewId());
        hudFullscreenBtn.setFocusable(true);
        hudFullscreenBtn.setFocusableInTouchMode(false);
        hudFullscreenBtn.setImageResource(R.drawable.ic_fullscreen);
        hudFullscreenBtn.setScaleType(ImageView.ScaleType.CENTER_INSIDE);
        hudFullscreenBtn.setPadding(dp(9), dp(9), dp(9), dp(9));
        hudFullscreenBtn.setBackground(focusableBg(Color.parseColor("#660F172A"), Color.parseColor("#AA1E293B"), Color.TRANSPARENT, 8));
        hudFullscreenBtn.setContentDescription("Полный экран");
        hudFullscreenBtn.setOnClickListener(v -> setFullscreen(!isFullscreen));
        bottomHud.addView(hudFullscreenBtn, new LinearLayout.LayoutParams(dp(40), dp(40)));

        FrameLayout.LayoutParams hudLp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM);
        playerPane.addView(bottomHud, hudLp);

        // Explicit D-Pad arrow navigation graph (no mouse cursor needed!)
        groups.setNextFocusRightId(favFilterBtn.getId());
        groups.setNextFocusDownId(list.getId());
        groups.setNextFocusUpId(settingsBtn.getId());

        favFilterBtn.setNextFocusLeftId(groups.getId());
        favFilterBtn.setNextFocusRightId(searchBtn.getId());
        favFilterBtn.setNextFocusDownId(list.getId());
        favFilterBtn.setNextFocusUpId(settingsBtn.getId());

        searchBtn.setNextFocusLeftId(favFilterBtn.getId());
        searchBtn.setNextFocusRightId(settingsBtn.getId());
        searchBtn.setNextFocusDownId(favFilterBtn.getId());

        settingsBtn.setNextFocusLeftId(searchBtn.getId());
        settingsBtn.setNextFocusDownId(favFilterBtn.getId());
        settingsBtn.setNextFocusRightId(hudFavBtn.getId());

        list.setNextFocusUpId(groups.getId());
        list.setNextFocusRightId(hudFavBtn.getId());

        hudFavBtn.setNextFocusLeftId(list.getId());
        hudFavBtn.setNextFocusRightId(hudFullscreenBtn.getId());
        hudFavBtn.setNextFocusUpId(settingsBtn.getId());

        hudFullscreenBtn.setNextFocusLeftId(hudFavBtn.getId());
        hudFullscreenBtn.setNextFocusUpId(settingsBtn.getId());

        setContentView(root);
        rebuild();
        updateHudFavIcon();
        list.post(() -> {
            if (!shown.isEmpty()) {
                list.setSelection(0);
            }
            list.requestFocus();
        });
        fetchRemoteConfig(false);
        syncDefaultCatalog(false);
        handler.postDelayed(() -> checkForUpdates(false), 4_000L);
    }

    private void updateFavFilterButton() {
        favFilterBtn.setImageResource(favFilterOn ? R.drawable.ic_star_filled : R.drawable.ic_star_outline);
        favFilterBtn.setBackground(focusableBg(
                favFilterOn ? Color.parseColor("#33FBBF24") : COL_SURFACE,
                Color.parseColor("#44FBBF24"),
                favFilterOn ? COL_STAR_GOLD : COL_BORDER,
                9));
    }

    private void updateHudFavIcon() {
        boolean isFav = current != null && fav.contains(current.name);
        hudFavBtn.setImageResource(isFav ? R.drawable.ic_star_filled : R.drawable.ic_star_outline);
    }

    private void setFullscreen(boolean enable) {
        isFullscreen = enable;
        sidebar.setVisibility(enable ? View.GONE : View.VISIBLE);
        sidebarDivider.setVisibility(enable ? View.GONE : View.VISIBLE);
        hudFullscreenBtn.setImageResource(enable ? R.drawable.ic_fullscreen_exit : R.drawable.ic_fullscreen);
        showHud();
        if (!enable) {
            list.requestFocus();
        }
    }

    private void showHud() {
        bottomHud.setVisibility(View.VISIBLE);
        scheduleHudHide();
    }

    private void toggleHud() {
        if (!isFullscreen) {
            return;
        }
        if (bottomHud.getVisibility() == View.VISIBLE) {
            handler.removeCallbacks(hideHudTask);
            bottomHud.setVisibility(View.GONE);
        } else {
            showHud();
        }
    }

    private void scheduleHudHide() {
        handler.removeCallbacks(hideHudTask);
        if (isFullscreen) {
            handler.postDelayed(hideHudTask, HUD_AUTO_HIDE_MS);
        }
    }

    private void rebuild() {
        LinkedHashSet<String> groupSet = new LinkedHashSet<>();
        groupSet.add("Все");
        for (Channel c : channels) {
            if (!c.isAdult && !"18+".equals(c.group)) {
                groupSet.add(c.group);
            }
        }
        if (adultEnabledRemotely && adultUnlocked && !adultChannels.isEmpty()) {
            groupSet.add("18+");
        }
        ArrayAdapter<String> spinAdapter = new ArrayAdapter<String>(
                this, android.R.layout.simple_spinner_item, new ArrayList<>(groupSet)) {
            @Override
            public View getView(int position, View convertView, ViewGroup parent) {
                TextView tv = (TextView) super.getView(position, convertView, parent);
                tv.setTextColor(COL_TEXT_PRIMARY);
                tv.setTextSize(13);
                tv.setPadding(dp(8), dp(4), dp(8), dp(4));
                return tv;
            }

            @Override
            public View getDropDownView(int position, View convertView, ViewGroup parent) {
                TextView tv = (TextView) super.getDropDownView(position, convertView, parent);
                tv.setBackgroundColor(COL_SURFACE);
                tv.setTextColor(COL_TEXT_PRIMARY);
                tv.setTextSize(14);
                tv.setPadding(dp(14), dp(10), dp(14), dp(10));
                return tv;
            }
        };
        spinAdapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        groups.setAdapter(spinAdapter);
        String savedGroup = prefs.getString("last_group", "Все");
        ArrayList<String> groupList = new ArrayList<>(groupSet);
        int savedIdx = groupList.indexOf(savedGroup);
        if (savedIdx >= 0 && !"18+".equals(savedGroup)) {
            groups.setSelection(savedIdx, false);
        }
        groups.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int pos, long id) {
                Object item = parent.getItemAtPosition(pos);
                String gName = item != null ? String.valueOf(item) : "Все";
                if (!"18+".equals(gName)) {
                    prefs.edit().putString("last_group", gName).apply();
                }
                refresh();
            }

            @Override
            public void onNothingSelected(AdapterView<?> parent) {
            }
        });
        refresh();
    }

    private void refresh() {
        shown.clear();
        Object selected = groups.getSelectedItem();
        String g = selected != null ? String.valueOf(selected) : "Все";
        if ("18+".equals(g)) {
            if (adultEnabledRemotely && adultUnlocked) {
                shown.addAll(adultChannels);
            }
        } else {
            for (Channel c : channels) {
                if (c.isAdult || "18+".equals(c.group)) {
                    continue;
                }
                boolean matchesGroup = "Все".equals(g) || g.equals(c.group);
                boolean matchesFav = !favFilterOn || fav.contains(c.name);
                boolean matchesSearch = searchQuery.isEmpty()
                        || c.name.toLowerCase(Locale.ROOT).contains(searchQuery)
                        || c.group.toLowerCase(Locale.ROOT).contains(searchQuery);
                if (matchesGroup && matchesFav && matchesSearch) {
                    shown.add(c);
                }
            }
        }
        adapter.notifyDataSetChanged();
    }

    private void applyQuality() {
        if (tracks != null) {
            DefaultTrackSelector.Parameters.Builder builder = tracks.buildUponParameters();
            builder.setMaxVideoSize(weak ? 854 : 1920, weak ? 480 : 1080)
                    .setMaxVideoBitrate(weak ? 1_200_000 : 8_000_000)
                    .setExceedVideoConstraintsIfNecessary(true);
            tracks.setParameters(builder);
        }
        updateHudText(lastStateText, lastDotColor);
    }

    private void updateHudText(String stateText, int dotColor) {
        lastStateText = stateText;
        lastDotColor = dotColor;
        hudTitle.setText(current == null ? "Выберите канал" : current.name);
        String modeLabel = weak ? "Эконом 480p" : "Авто HD";
        if (!currentVideoRes.isEmpty()) {
            modeLabel += " (" + currentVideoRes + ")";
        }
        String extra = "";
        if (sleepMinutes > 0 && sleepDeadlineMs > 0L) {
            long minLeft = Math.max(1L, (sleepDeadlineMs - System.currentTimeMillis() + 59_999L) / 60_000L);
            extra = "  •  Сон " + minLeft + "м";
        }
        hudSubtitle.setText(stateText + "  •  " + modeLabel + extra);
        liveDot.setBackground(roundRect(dotColor, Color.TRANSPARENT, 0, 4));
    }

    private void showSettingsDialog() {
        String qualityLabel = weak
                ? "Качество: Эконом 480p (слабый Wi-Fi)"
                : "Качество: Авто (до Full HD)";
        String aspectLabel = "Экран: " + getResizeModeLabel();
        String sleepLabel = sleepMinutes > 0
                ? "Таймер сна: " + sleepMinutes + " мин"
                : "Таймер сна: выкл";
        String currentVer = getAppVersionName();
        ArrayList<String> menu = new ArrayList<>();
        menu.add(qualityLabel);
        menu.add(aspectLabel);
        menu.add(sleepLabel);
        menu.add("Поиск канала");
        if (previousChannel != null) {
            menu.add("Назад на канал: " + previousChannel.name);
        }
        menu.add("Перезапустить текущий поток");
        menu.add("Обновить каталог Worker (" + channels.size() + " кан.)");
        menu.add("Импорт другого M3U (ссылка)");
        if (adultEnabledRemotely) {
            menu.add(adultUnlocked ? "🔓 Заблокировать раздел 18+" : "🔒 Открыть раздел 18+ (PIN)");
        }
        menu.add("Проверить обновления (v" + currentVer + ")");
        menu.add("Сбросить загруженный плейлист");
        menu.add("Управление с пульта");

        new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("Настройки UZ SMART TV v" + currentVer)
                .setItems(menu.toArray(new String[0]), (dialog, which) -> {
                    String picked = menu.get(which);
                    if (which == 0) {
                        weak = !weak;
                        prefs.edit().putBoolean("weak", weak).apply();
                        applyQuality();
                        showHud();
                    } else if (picked.startsWith("Экран:")) {
                        cycleResizeMode();
                    } else if (picked.startsWith("Таймер сна:")) {
                        showSleepTimerDialog();
                    } else if (picked.startsWith("Поиск канала")) {
                        showSearchDialog();
                    } else if (picked.startsWith("Назад на канал:")) {
                        if (previousChannel != null) {
                            play(previousChannel);
                        }
                    } else if (picked.startsWith("Перезапустить текущий")) {
                        if (current != null) {
                            retries = 0;
                            startStream();
                            showHud();
                        }
                    } else if (picked.startsWith("Обновить каталог")) {
                        fetchRemoteConfig(false);
                        syncDefaultCatalog(true);
                    } else if (picked.startsWith("Импорт другого")) {
                        importDialog();
                    } else if (picked.contains("18+")) {
                        if (adultUnlocked) {
                            lockAdultSection("Раздел 18+ заблокирован");
                        } else {
                            showAdultPinDialog();
                        }
                    } else if (picked.startsWith("Проверить обновления")) {
                        checkForUpdates(true);
                    } else if (picked.startsWith("Сбросить загруженный")) {
                        prefs.edit().remove("import").apply();
                        lockAdultSection(null);
                        reloadAllChannels("");
                        searchQuery = "";
                        updateSearchButton();
                        favFilterOn = false;
                        updateFavFilterButton();
                        rebuild();
                        if (!channels.isEmpty() && current == null) {
                            play(channels.get(0));
                        }
                        updateHudText("Стартовый список", COL_LIVE);
                    } else if (picked.startsWith("Управление с пульта")) {
                        new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
                                .setTitle("Пульт ТВ")
                                .setMessage("• Вверх / Вниз (или CH+/CH-) — переключение каналов\n"
                                        + "• Цифры 0–9 — прямой ввод номера канала\n"
                                        + "• Вправо из списка — кнопки ☆ и ⛶ на плеере\n"
                                        + "• OK / Play — пауза и запуск (в полном экране)\n"
                                        + "• Влево / Back / Menu — открыть список каналов\n"
                                        + "• Кнопка «Поиск» вверху — быстрый поиск")
                                .setPositiveButton("Понятно", null)
                                .show();
                    }
                })
                .setNegativeButton("Закрыть", null)
                .show();
    }

    private String getResizeModeLabel() {
        if (resizeMode == AspectRatioFrameLayout.RESIZE_MODE_ZOOM) {
            return "Заполнить (ZOOM)";
        } else if (resizeMode == AspectRatioFrameLayout.RESIZE_MODE_FILL) {
            return "Растянуть (FILL)";
        }
        return "Вписать (FIT)";
    }

    private void cycleResizeMode() {
        if (resizeMode == AspectRatioFrameLayout.RESIZE_MODE_FIT) {
            resizeMode = AspectRatioFrameLayout.RESIZE_MODE_ZOOM;
        } else if (resizeMode == AspectRatioFrameLayout.RESIZE_MODE_ZOOM) {
            resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FILL;
        } else {
            resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FIT;
        }
        prefs.edit().putInt("resize_mode", resizeMode).apply();
        if (video != null) {
            video.setResizeMode(resizeMode);
        }
        updateHudText("Экран: " + getResizeModeLabel(), COL_LIVE);
        showHud();
    }

    private void showSleepTimerDialog() {
        final int[] options = {0, 15, 30, 60, 90};
        String[] labels = {"Выключен", "15 минут", "30 минут", "60 минут", "90 минут"};
        new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("Таймер сна")
                .setItems(labels, (d, which) -> {
                    handler.removeCallbacks(sleepCheckTask);
                    sleepMinutes = options[which];
                    if (sleepMinutes > 0) {
                        sleepDeadlineMs = System.currentTimeMillis() + sleepMinutes * 60_000L;
                        handler.postDelayed(sleepCheckTask, 15_000L);
                        updateHudText("Таймер сна: " + sleepMinutes + " мин", COL_LIVE);
                    } else {
                        sleepDeadlineMs = 0L;
                        updateHudText("Таймер сна выключен", COL_LIVE);
                    }
                    showHud();
                })
                .setNegativeButton("Отмена", null)
                .show();
    }

    private void updateSearchButton() {
        if (searchBtn == null) {
            return;
        }
        if (searchQuery.isEmpty()) {
            searchBtn.setText("Поиск");
            searchBtn.setBackground(focusableBg(COL_SURFACE, Color.parseColor("#243147"), COL_BORDER, 9));
        } else {
            searchBtn.setText("× " + (searchQuery.length() > 8 ? searchQuery.substring(0, 8) + "…" : searchQuery));
            searchBtn.setBackground(focusableBg(Color.parseColor("#1D3B56"), Color.parseColor("#244A6C"), COL_ACCENT, 9));
        }
    }

    private void showSearchDialog() {
        EditText input = new EditText(this);
        input.setSingleLine(true);
        input.setText(searchQuery);
        input.setHint("Название или категория (например: музыка)");
        input.setTextColor(COL_TEXT_PRIMARY);
        input.setHintTextColor(COL_TEXT_SECONDARY);
        new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("Поиск канала")
                .setView(input)
                .setNeutralButton("Сбросить", (d, w) -> {
                    searchQuery = "";
                    updateSearchButton();
                    refresh();
                })
                .setNegativeButton("Отмена", null)
                .setPositiveButton("Найти", (d, w) -> {
                    searchQuery = input.getText().toString().trim().toLowerCase(Locale.ROOT);
                    updateSearchButton();
                    refresh();
                    if (!shown.isEmpty()) {
                        list.setSelection(0);
                        list.requestFocus();
                    }
                    updateHudText(searchQuery.isEmpty() ? "Все каналы" : "Найдено: " + shown.size(), COL_LIVE);
                    showHud();
                })
                .show();
    }

    private void syncDefaultCatalog(boolean manual) {
        String url = prefs.getString("playlist_url", DEFAULT_PLAYLIST_URL);
        if (url == null || !url.startsWith("https://")) {
            url = DEFAULT_PLAYLIST_URL;
        }
        loadPlaylistFromUrl(url, manual);
    }

    private void loadPlaylistFromUrl(String url, boolean manual) {
        if (manual) {
            updateHudText("Обновление каталога…", COL_WARN);
            showHud();
        }
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                conn = (HttpURLConnection) new URL(url).openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setRequestProperty("User-Agent", "UZSmartTV/" + getAppVersionName());
                conn.setRequestProperty("Accept", "*/*");
                conn.setConnectTimeout(15_000);
                conn.setReadTimeout(25_000);
                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) {
                    throw new IOException("HTTP " + code);
                }
                String body = read(conn.getInputStream()).replace("\uFEFF", "").trim();
                if (!body.startsWith("#EXTM3U") || body.contains("#EXT-X-TARGETDURATION")) {
                    throw new IOException("Неверный формат (#EXTM3U)");
                }
                runOnUiThread(() -> {
                    if (isFinishing()) {
                        return;
                    }
                    String prev = prefs.getString("import", "");
                    prefs.edit().putString("import", body).putString("playlist_url", url).apply();
                    if (!body.equals(prev) || manual) {
                        reloadAllChannels(body);
                        rebuild();
                        if (manual) {
                            updateHudText("Каталог обновлён: " + channels.size() + " кан.", COL_LIVE);
                        }
                    }
                });
            } catch (Exception ex) {
                if (manual) {
                    String err = ex.getClass().getSimpleName();
                    if (ex.getMessage() != null && !ex.getMessage().isEmpty()) {
                        err += ": " + ex.getMessage();
                    }
                    final String shortErr = err.length() > 70 ? err.substring(0, 70) + "…" : err;
                    Throwable cause = ex.getCause();
                    String causeStr = cause != null
                            ? (cause.getClass().getSimpleName() + ": " + String.valueOf(cause.getMessage()))
                            : "none";
                    runOnUiThread(() -> {
                        updateHudText("Ошибка: " + shortErr, COL_ERR);
                        showInfoDialog("Ошибка каталога (v" + getAppVersionName() + ")",
                                "URL: " + url
                                        + "\nПричина: " + ex.getClass().getSimpleName() + " — " + String.valueOf(ex.getMessage())
                                        + "\nДетали: " + causeStr
                                        + "\nAndroid: " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + ")"
                                        + "\nДата ТВ: " + new Date().toString());
                    });
                }
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        }).start();
    }

    private void importDialog() {
        EditText input = new EditText(this);
        input.setSingleLine(true);
        input.setText(prefs.getString("playlist_url", DEFAULT_PLAYLIST_URL));
        input.setHint(DEFAULT_PLAYLIST_URL);
        input.setTextColor(COL_TEXT_PRIMARY);
        input.setHintTextColor(COL_TEXT_SECONDARY);
        new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("Импорт HTTPS M3U плейлиста")
                .setView(input)
                .setNegativeButton("Отмена", null)
                .setPositiveButton("Загрузить", (d, w) -> {
                    String url = input.getText().toString().trim();
                    if (!url.startsWith("https://")) {
                        updateHudText("Требуется HTTPS-ссылка", COL_ERR);
                        return;
                    }
                    loadPlaylistFromUrl(url, true);
                })
                .show();
    }

    @Override
    protected void onStart() {
        super.onStart();
        active = true;
        acquireWifiLock();
        registerNetworkWatcher();
        tracks = new DefaultTrackSelector(this);

        DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
                .setUserAgent("UZSmartTV/" + getAppVersionName())
                .setConnectTimeoutMs(12_000)
                .setReadTimeoutMs(20_000)
                .setAllowCrossProtocolRedirects(true);

        DefaultLoadControl loadControl = new DefaultLoadControl.Builder()
                .setBufferDurationsMs(20_000, 45_000, 3_000, 6_000)
                .setTargetBufferBytes(16_000_000)
                .setPrioritizeTimeOverSizeThresholds(true)
                .build();

        player = new ExoPlayer.Builder(this)
                .setTrackSelector(tracks)
                .setMediaSourceFactory(new DefaultMediaSourceFactory(http))
                .setLoadControl(loadControl)
                .build();

        video.setPlayer(player);
        player.addListener(new Player.Listener() {
            @Override
            public void onPlayerError(PlaybackException error) {
                if (!active || current == null || current.urls.isEmpty()) {
                    return;
                }
                final int token = generation;
                if (!isNetworkAvailable()) {
                    waitingForNetwork = true;
                    updateHudText("Нет Wi-Fi — ожидание сети…", COL_WARN);
                    showHud();
                    tryLegacyWifiReconnect();
                    handler.postDelayed(() -> {
                        if (active && generation == token && waitingForNetwork) {
                            if (isNetworkAvailable()) {
                                waitingForNetwork = false;
                                retries = 0;
                                startStream();
                            } else {
                                tryLegacyWifiReconnect();
                                handler.postDelayed(this::retryWhenOnline, 5_000L);
                            }
                        }
                    }, 5_000L);
                    return;
                }
                waitingForNetwork = false;
                if (retries++ >= MAX_RETRIES) {
                    updateHudText("Источник недоступен", COL_ERR);
                    showHud();
                    return;
                }
                source = (source + 1) % current.urls.size();
                updateHudText("Переподключение… " + retries + "/" + MAX_RETRIES, COL_WARN);
                showHud();
                long delayMs = Math.min(15_000L, 2_000L * retries);
                handler.postDelayed(() -> {
                    if (active && generation == token) {
                        startStream();
                    }
                }, delayMs);
            }

            private void retryWhenOnline() {
                if (!active || !waitingForNetwork || current == null) {
                    return;
                }
                if (isNetworkAvailable()) {
                    waitingForNetwork = false;
                    retries = 0;
                    updateHudText("Wi-Fi восстановлен — запуск…", COL_LIVE);
                    startStream();
                } else {
                    tryLegacyWifiReconnect();
                    handler.postDelayed(this::retryWhenOnline, 5_000L);
                }
            }

            @Override
            public void onVideoSizeChanged(VideoSize videoSize) {
                if (videoSize.height > 0) {
                    currentVideoRes = videoSize.height + "p";
                    updateHudText(lastStateText, lastDotColor);
                }
            }

            @Override
            public void onPlaybackStateChanged(int state) {
                if (state == Player.STATE_BUFFERING) {
                    updateHudText("Буферизация…", COL_WARN);
                } else if (state == Player.STATE_READY) {
                    retries = 0;
                    updateHudText("В эфире", COL_LIVE);
                }
            }
        });

        applyQuality();
        if (current == null) {
            String last = prefs.getString("last", "");
            for (Channel c : channels) {
                if (c.name.equals(last)) {
                    current = c;
                    break;
                }
            }
            if (current == null && !channels.isEmpty()) {
                current = channels.get(0);
            }
        }
        if (current != null) {
            play(current);
        }
    }

    private void play(Channel c) {
        if (c == null || c.urls.isEmpty()) {
            return;
        }
        if (current != null && current != c && !current.isAdult) {
            previousChannel = current;
        }
        current = c;
        currentVideoRes = "";
        source = 0;
        retries = 0;
        generation++;
        if (!c.isAdult && !"18+".equals(c.group)) {
            prefs.edit().putString("last", c.name).apply();
        }
        updateHudFavIcon();
        adapter.notifyDataSetChanged();
        startStream();
        showHud();
    }

    private void startStream() {
        if (player == null || current == null || current.urls.isEmpty()) {
            return;
        }
        String url = current.urls.get(source);
        MediaItem.Builder item = new MediaItem.Builder().setUri(url);
        if (url.toLowerCase(Locale.US).contains(".m3u8")) {
            item.setMimeType(MimeTypes.APPLICATION_M3U8);
        }
        player.setMediaItem(item.build());
        player.prepare();
        player.play();
        updateHudText("Подключение…", COL_WARN);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode >= KeyEvent.KEYCODE_0 && keyCode <= KeyEvent.KEYCODE_9 && !isFinishing()) {
            int digit = keyCode - KeyEvent.KEYCODE_0;
            if (dialBuffer.length() < 4) {
                dialBuffer.append(digit);
            }
            if (dialBadge != null) {
                dialBadge.setText(dialBuffer.toString());
                dialBadge.setVisibility(View.VISIBLE);
            }
            handler.removeCallbacks(dialCommitTask);
            handler.postDelayed(dialCommitTask, 1_200L);
            return true;
        }
        if (keyCode == KeyEvent.KEYCODE_LAST_CHANNEL && previousChannel != null) {
            play(previousChannel);
            return true;
        }
        if (keyCode == KeyEvent.KEYCODE_CHANNEL_UP
                || keyCode == KeyEvent.KEYCODE_CHANNEL_DOWN
                || (isFullscreen && (keyCode == KeyEvent.KEYCODE_DPAD_UP || keyCode == KeyEvent.KEYCODE_DPAD_DOWN))) {
            if (!shown.isEmpty()) {
                int idx = shown.indexOf(current);
                int delta = (keyCode == KeyEvent.KEYCODE_DPAD_UP || keyCode == KeyEvent.KEYCODE_CHANNEL_UP) ? 1 : -1;
                play(shown.get((idx + delta + shown.size()) % shown.size()));
            }
            return true;
        }
        if ((keyCode == KeyEvent.KEYCODE_DPAD_CENTER || keyCode == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE)
                && isFullscreen && player != null) {
            if (player.isPlaying()) {
                player.pause();
                updateHudText("Пауза", COL_WARN);
            } else {
                player.play();
                updateHudText("В эфире", COL_LIVE);
            }
            showHud();
            return true;
        }
        if ((keyCode == KeyEvent.KEYCODE_BACK
                || keyCode == KeyEvent.KEYCODE_MENU
                || keyCode == KeyEvent.KEYCODE_DPAD_LEFT) && isFullscreen) {
            setFullscreen(false);
            int idx = shown.indexOf(current);
            if (idx >= 0) {
                list.setSelection(idx);
            }
            list.requestFocus();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onStop() {
        active = false;
        waitingForNetwork = false;
        generation++;
        handler.removeCallbacksAndMessages(null);
        unregisterNetworkWatcher();
        releaseWifiLock();
        video.setPlayer(null);
        if (player != null) {
            player.release();
            player = null;
        }
        super.onStop();
    }

    // === GITHUB AUTO-UPDATER ===
    private String getAppVersionName() {
        try {
            PackageInfo pInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
            return pInfo.versionName != null ? pInfo.versionName : "1.0.0";
        } catch (Exception e) {
            return "1.0.0";
        }
    }

    private boolean isNewerVersion(String remoteTag, String localVer) {
        String r = remoteTag.replaceFirst("^[vV]", "").trim();
        String l = localVer.replaceFirst("^[vV]", "").trim();
        String[] rp = r.split("[^0-9]+");
        String[] lp = l.split("[^0-9]+");
        int max = Math.max(rp.length, lp.length);
        for (int i = 0; i < max; i++) {
            int rv = (i < rp.length && !rp[i].isEmpty()) ? Integer.parseInt(rp[i]) : 0;
            int lv = (i < lp.length && !lp[i].isEmpty()) ? Integer.parseInt(lp[i]) : 0;
            if (rv != lv) {
                return rv > lv;
            }
        }
        return false;
    }

    private void checkForUpdates(boolean manual) {
        if (manual) {
            updateHudText("Проверка обновлений…", COL_WARN);
            showHud();
        }
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                conn = (HttpURLConnection) new URL(GITHUB_RELEASES_API).openConnection();
                conn.setRequestProperty("Accept", "application/vnd.github+json");
                conn.setRequestProperty("User-Agent", "UZSmartTV/" + getAppVersionName());
                conn.setConnectTimeout(10_000);
                conn.setReadTimeout(12_000);
                int code = conn.getResponseCode();
                if (code == 404) {
                    if (manual) {
                        runOnUiThread(() -> showInfoDialog(
                                "Обновления недоступны",
                                "Релизы не найдены или репозиторий Private.\n\n"
                                        + "Чтобы обновления приходили автоматически, сделайте репозиторий Public "
                                        + "на GitHub и запустите сборку Actions."));
                    }
                    return;
                }
                if (code != 200) {
                    if (manual) {
                        runOnUiThread(() -> updateHudText("Ошибка проверки: HTTP " + code, COL_ERR));
                    }
                    return;
                }
                String body = read(conn.getInputStream());
                JSONObject json = new JSONObject(body);
                String tagName = json.optString("tag_name", "");
                JSONArray assets = json.optJSONArray("assets");
                String apkUrl = null;
                if (assets != null) {
                    for (int i = 0; i < assets.length(); i++) {
                        JSONObject asset = assets.getJSONObject(i);
                        String aName = asset.optString("name", "").toLowerCase(Locale.US);
                        if (aName.endsWith(".apk")) {
                            apkUrl = asset.optString("browser_download_url", null);
                            break;
                        }
                    }
                }
                final String foundUrl = apkUrl;
                final String foundTag = tagName;
                final String localVer = getAppVersionName();
                runOnUiThread(() -> {
                    if (isFinishing()) {
                        return;
                    }
                    if (foundUrl != null && !foundUrl.isEmpty() && isNewerVersion(foundTag, localVer)) {
                        new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
                                .setTitle("Доступно обновление " + foundTag)
                                .setMessage("Установлена версия v" + localVer
                                        + ". Скачать и установить " + foundTag + "?")
                                .setNegativeButton("Позже", null)
                                .setPositiveButton("Обновить", (d, w) -> startApkDownload(foundUrl, foundTag))
                                .show();
                    } else if (manual) {
                        updateHudText("У вас актуальная версия v" + localVer, COL_LIVE);
                        showInfoDialog("Обновлений нет", "У вас установлена последняя версия v" + localVer + ".");
                    }
                });
            } catch (Exception ex) {
                if (manual) {
                    runOnUiThread(() -> updateHudText("Не удалось проверить обновления", COL_ERR));
                }
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        }).start();
    }

    private void startApkDownload(String url, String tagName) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !getPackageManager().canRequestPackageInstalls()) {
            new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
                    .setTitle("Разрешение на установку")
                    .setMessage("Для автообновления разрешите UZ SMART TV установку из неизвестных источников, "
                            + "затем снова нажмите «Проверить обновления».")
                    .setNegativeButton("Отмена", null)
                    .setPositiveButton("Открыть настройки", (d, w) -> {
                        Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + getPackageName()));
                        startActivity(intent);
                    })
                    .show();
            return;
        }
        updateHudText("Скачивание " + tagName + "…", COL_WARN);
        showHud();
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                File dir = new File(getCacheDir(), "updates");
                if (!dir.exists()) {
                    dir.mkdirs();
                }
                File apkFile = new File(dir, "update.apk");
                if (apkFile.exists()) {
                    apkFile.delete();
                }
                conn = (HttpURLConnection) new URL(url).openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(15_000);
                conn.setReadTimeout(30_000);
                int total = conn.getContentLength();
                long downloaded = 0;
                int lastPct = -1;
                try (InputStream in = conn.getInputStream();
                     FileOutputStream out = new FileOutputStream(apkFile)) {
                    byte[] buf = new byte[16_384];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        out.write(buf, 0, n);
                        downloaded += n;
                        if (total > 0) {
                            int pct = (int) ((downloaded * 100L) / total);
                            if (pct != lastPct && (pct % 10 == 0 || pct == 100)) {
                                lastPct = pct;
                                final int displayPct = pct;
                                runOnUiThread(() -> updateHudText("Скачивание " + tagName + ": " + displayPct + "%", COL_WARN));
                            }
                        }
                    }
                }
                if (apkFile.length() < 10_000) {
                    throw new IOException("Downloaded file too small");
                }
                runOnUiThread(() -> installApk(apkFile));
            } catch (Exception ex) {
                runOnUiThread(() -> updateHudText("Ошибка скачивания обновления", COL_ERR));
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        }).start();
    }

    private void installApk(File apkFile) {
        try {
            Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", apkFile);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception ex) {
            updateHudText("Не удалось открыть установщик", COL_ERR);
        }
    }

    private void showInfoDialog(String title, String message) {
        if (isFinishing()) {
            return;
        }
        new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
                .setTitle(title)
                .setMessage(message)
                .setPositiveButton("OK", null)
                .show();
    }

    // === WIFI KEEP-ALIVE & AUTO-RECONNECT ===
    @SuppressWarnings("deprecation")
    private void acquireWifiLock() {
        try {
            if (wifiManager == null) {
                wifiManager = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            }
            if (wifiManager != null && wifiLock == null) {
                int mode = WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                wifiLock = wifiManager.createWifiLock(mode, "UZSmartTV:WifiLock");
                wifiLock.setReferenceCounted(false);
            }
            if (wifiLock != null && !wifiLock.isHeld()) {
                wifiLock.acquire();
            }
        } catch (Exception ignored) {
        }
    }

    private void releaseWifiLock() {
        try {
            if (wifiLock != null && wifiLock.isHeld()) {
                wifiLock.release();
            }
        } catch (Exception ignored) {
        }
    }

    @SuppressWarnings("deprecation")
    private boolean isNetworkAvailable() {
        try {
            if (connectivityManager == null) {
                connectivityManager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            }
            if (connectivityManager == null) {
                return true;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Network net = connectivityManager.getActiveNetwork();
                if (net == null) return false;
                NetworkCapabilities caps = connectivityManager.getNetworkCapabilities(net);
                return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
            } else {
                NetworkInfo info = connectivityManager.getActiveNetworkInfo();
                return info != null && info.isConnected();
            }
        } catch (Exception e) {
            return true;
        }
    }

    @SuppressWarnings("deprecation")
    private void tryLegacyWifiReconnect() {
        // Android 5-9 allows apps to request Wi-Fi enable/reconnect directly;
        // Android 10+ restricts this at OS level, so we rely on NetworkCallback auto-resume.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            return;
        }
        try {
            if (wifiManager == null) {
                wifiManager = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            }
            if (wifiManager != null) {
                if (!wifiManager.isWifiEnabled()) {
                    wifiManager.setWifiEnabled(true);
                } else {
                    wifiManager.reconnect();
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void registerNetworkWatcher() {
        try {
            if (connectivityManager == null) {
                connectivityManager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            }
            if (connectivityManager == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.N || networkCallback != null) {
                return;
            }
            networkCallback = new ConnectivityManager.NetworkCallback() {
                @Override
                public void onAvailable(Network network) {
                    runOnUiThread(() -> {
                        if (!active || current == null) {
                            return;
                        }
                        if (waitingForNetwork || (player != null && player.getPlayerError() != null)) {
                            waitingForNetwork = false;
                            retries = 0;
                            updateHudText("Wi-Fi восстановлен — запуск…", COL_LIVE);
                            startStream();
                        }
                    });
                }

                @Override
                public void onLost(Network network) {
                    runOnUiThread(() -> {
                        if (!active) {
                            return;
                        }
                        waitingForNetwork = true;
                        updateHudText("Нет Wi-Fi — ожидание сети…", COL_WARN);
                        showHud();
                        tryLegacyWifiReconnect();
                    });
                }
            };
            connectivityManager.registerNetworkCallback(new NetworkRequest.Builder().build(), networkCallback);
        } catch (Exception ignored) {
        }
    }

    private void unregisterNetworkWatcher() {
        try {
            if (connectivityManager != null && networkCallback != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                connectivityManager.unregisterNetworkCallback(networkCallback);
            }
        } catch (Exception ignored) {
        } finally {
            networkCallback = null;
        }
    }

    // === 18+ PROTECTED SECTION (STRICTLY IN-MEMORY, AUTO-LOCK ON RESTART) ===
    private void fetchRemoteConfig(boolean showFeedback) {
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                conn = (HttpURLConnection) new URL(REMOTE_CONFIG_URL).openConnection();
                conn.setConnectTimeout(8_000);
                conn.setReadTimeout(10_000);
                if (conn.getResponseCode() != 200) {
                    return;
                }
                JSONObject json = new JSONObject(read(conn.getInputStream()));
                boolean enabled = json.optBoolean("adult_enabled", false);
                runOnUiThread(() -> {
                    if (isFinishing()) {
                        return;
                    }
                    adultEnabledRemotely = enabled;
                    if (!enabled && (adultUnlocked || !adultChannels.isEmpty())) {
                        lockAdultSection("Раздел 18+ отключён");
                    } else if (showFeedback) {
                        updateHudText("Настройки обновлены", COL_LIVE);
                    }
                });
            } catch (Exception ignored) {
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        }).start();
    }

    private void lockAdultSection(String message) {
        adultUnlocked = false;
        adultChannels.clear();
        boolean wasAdult = current != null && (current.isAdult || "18+".equals(current.group));
        rebuild();
        if (wasAdult) {
            current = channels.isEmpty() ? null : channels.get(0);
            if (current != null) {
                play(current);
            } else if (player != null) {
                player.stop();
            }
        }
        if (message != null) {
            updateHudText(message, COL_WARN);
            showHud();
        }
    }

    private void showAdultPinDialog() {
        EditText pinInput = new EditText(this);
        pinInput.setSingleLine(true);
        pinInput.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        pinInput.setFilters(new InputFilter[]{new InputFilter.LengthFilter(4)});
        pinInput.setHint("4 цифры PIN");
        pinInput.setTextColor(COL_TEXT_PRIMARY);
        pinInput.setHintTextColor(COL_TEXT_SECONDARY);
        new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("🔒 Вход в раздел 18+")
                .setMessage("Введите 4-значный PIN-код:")
                .setView(pinInput)
                .setNegativeButton("Отмена", null)
                .setPositiveButton("Открыть", (d, w) -> {
                    String pin = pinInput.getText().toString().trim();
                    if (!pin.matches("\\d{4}")) {
                        showInfoDialog("Ошибка", "PIN-код должен состоять ровно из 4 цифр.");
                        return;
                    }
                    unlockAdultWithPin(pin);
                })
                .show();
    }

    private void unlockAdultWithPin(String pin) {
        updateHudText("Проверка PIN…", COL_WARN);
        showHud();
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                conn = (HttpURLConnection) new URL(ADULT_UNLOCK_URL).openConnection();
                conn.setRequestMethod("POST");
                conn.setDoOutput(true);
                conn.setConnectTimeout(10_000);
                conn.setReadTimeout(12_000);
                conn.setRequestProperty("Content-Type", "application/json");
                byte[] payload = new JSONObject().put("pin", pin).toString().getBytes("UTF-8");
                conn.getOutputStream().write(payload);

                int code = conn.getResponseCode();
                InputStream is = code >= 200 && code < 300 ? conn.getInputStream() : conn.getErrorStream();
                String respText = is != null ? read(is) : "";
                JSONObject json = respText.isEmpty() ? new JSONObject() : new JSONObject(respText);
                if (code != 200) {
                    String errMsg = json.optString("error", "Неверный PIN-код");
                    runOnUiThread(() -> {
                        updateHudText(errMsg, COL_ERR);
                        showInfoDialog("Доступ запрещён", errMsg);
                    });
                    return;
                }
                String m3u = json.optString("m3u", "");
                ArrayList<Channel> parsed = parseAdultM3u(m3u);
                runOnUiThread(() -> {
                    if (isFinishing()) {
                        return;
                    }
                    adultChannels.clear();
                    adultChannels.addAll(parsed);
                    adultUnlocked = true;
                    favFilterOn = false;
                    updateFavFilterButton();
                    rebuild();
                    for (int i = 0; i < groups.getCount(); i++) {
                        if ("18+".equals(String.valueOf(groups.getItemAtPosition(i)))) {
                            groups.setSelection(i);
                            break;
                        }
                    }
                    if (!parsed.isEmpty()) {
                        updateHudText("Раздел 18+ открыт (" + parsed.size() + " кан.)", COL_LIVE);
                        play(parsed.get(0));
                    } else {
                        updateHudText("В разделе 18+ пока нет каналов", COL_WARN);
                    }
                });
            } catch (Exception ex) {
                runOnUiThread(() -> updateHudText("Ошибка проверки PIN", COL_ERR));
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        }).start();
    }

    private ArrayList<Channel> parseAdultM3u(String content) {
        ArrayList<Channel> result = new ArrayList<>();
        if (content == null || content.isEmpty()) {
            return result;
        }
        String name = null;
        for (String raw : content.split("\\r?\\n")) {
            String line = raw.trim();
            if (line.startsWith("#EXTINF:")) {
                int comma = line.lastIndexOf(',');
                name = comma >= 0 ? line.substring(comma + 1).trim() : null;
            } else if (line.startsWith("https://") && name != null && !name.isEmpty()) {
                Channel ch = new Channel(name, "18+", true);
                ch.urls.add(line);
                result.add(ch);
                name = null;
            }
        }
        return result;
    }

    // === MODERN TLS + BUNDLED ROOT CA CERTIFICATES (ANDROID 7.0 FIX) ===
    private void installModernTls() {
        try {
            Provider conscrypt = Conscrypt.newProvider();
            Security.insertProviderAt(conscrypt, 1);

            KeyStore ks = KeyStore.getInstance(KeyStore.getDefaultType());
            ks.load(null, null);

            // Load bundled modern CA roots (ISRG X1/X2, GTS R1/R3/R4, DigiCert, USERTrust, GlobalSign)
            int idx = 0;
            try (InputStream caStream = getResources().openRawResource(R.raw.ca_bundle)) {
                CertificateFactory cf = CertificateFactory.getInstance("X.509");
                Collection<? extends Certificate> certs = cf.generateCertificates(caStream);
                for (Certificate cert : certs) {
                    ks.setCertificateEntry("bundled_ca_" + (idx++), cert);
                }
            }

            // Also include system Android CA store so existing channels keep working
            try {
                KeyStore sysKs = KeyStore.getInstance("AndroidCAStore");
                sysKs.load(null, null);
                java.util.Enumeration<String> aliases = sysKs.aliases();
                while (aliases.hasMoreElements()) {
                    String a = aliases.nextElement();
                    Certificate c = sysKs.getCertificate(a);
                    if (c != null) {
                        ks.setCertificateEntry("sys_" + a, c);
                    }
                }
            } catch (Throwable ignored) {
            }

            TrustManagerFactory tmf = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
            tmf.init(ks);

            SSLContext sc = SSLContext.getInstance("TLS", conscrypt);
            sc.init(null, tmf.getTrustManagers(), null);
            SSLContext.setDefault(sc);
            HttpsURLConnection.setDefaultSSLSocketFactory(sc.getSocketFactory());
        } catch (Throwable ignored) {
        }
    }
}
