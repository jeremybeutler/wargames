package org.wargames;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.Map;

/** How a campaign lets the people at its table stay together for another game. */
interface PartyTable {
    String LOBBY = "lobby", CAMPAIGN = "campaign", OVER = "over";

    /**
     * One game as its party sees it. {@code seat} is the seat this request acts as, {@code host} whether this browser
     * hosts, and {@code players} the people still playing, by seat.
     */
    record Table(String code, GameAccess access, String stage, String seat, boolean host, String hostName,
                 Map<String, String> players, String chatMode, int minutes, Runnable save) {}

    /** The campaign's name in its API path: games, thrones or vesper. */
    String kind();

    Table table(String code, HttpServletRequest http);

    /** Opens a lobby hosted by this browser, with the last game's chat and turn clock. */
    Table openFor(String hostName, Table from, boolean revised, int players, HttpServletRequest http, HttpServletResponse response);
}
