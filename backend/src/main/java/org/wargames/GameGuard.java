package org.wargames;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.util.*;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Enclose MVC dispatch, including Spring's transaction commit, in the bot's game lock. */
@Component
class GameGuard extends OncePerRequestFilter {
    private static final Pattern PATH = Pattern.compile("/api/(games|thrones|vesper|saturnine|game-codes)/([^/]+)(/.*)?");
    private final Map<String,Integer> failures = new HashMap<>();
    private long window;
    private static final int LIMIT = 16;
    private final int trusted = Integer.getInteger("game.trustedProxyHops", 0);

    private synchronized boolean blocked(String key, boolean failed) {
        long now = System.currentTimeMillis() / 60000;
        if (now != window) {
            failures.clear();
            window = now;
        }
        if (failed) failures.merge(key, 1, Integer::sum);
        return failures.getOrDefault(key, 0) >= LIMIT;
    }

    static String address(HttpServletRequest req, int hops) {
        String header = req.getHeader("X-Forwarded-For");
        if (hops > 0 && header != null) {
            String[] chain = header.split(",");
            if (chain.length >= hops) return chain[chain.length - hops].trim();
        }
        return req.getRemoteAddr();
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws IOException, ServletException {
        var path = PATH.matcher(req.getServletPath());
        if (!path.matches()) {
            chain.doFilter(req, res);
            return;
        }
        String code = path.group(2).toUpperCase(Locale.ROOT);
        String ip = "ip:" + address(req, trusted);
        boolean check = "/recover".equals(path.group(3)) || SeatSessions.requestedSeat(req) == null;
        if (check && (blocked(ip, false) || blocked(code, false))) {
            res.sendError(429, "Wait a minute before trying another code.");
            return;
        }
        var lock = BotScheduler.lockFor(code);
        lock.lock();
        try {
            chain.doFilter(req, res);
            if (res.getStatus() == 404 || (res.getStatus() == 403 && check)) {
                blocked(ip, true);
                blocked(code, true);
            }
        } finally {
            lock.unlock();
        }
    }
}
