package org.wargames;

import static org.junit.jupiter.api.Assertions.*;
import java.security.*;
import java.util.*;
import nl.martijndwars.webpush.Utils;
import org.bouncycastle.jce.interfaces.*;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.junit.jupiter.api.Test;

class GamePushTest {
    @Test void restrictDestinations() {
        assertTrue(GamePush.allowed("https://web.push.apple.com/abc"));
        assertTrue(GamePush.allowed("https://updates.push.services.mozilla.com/wpush/abc"));
        for (String url : List.of("http://fcm.googleapis.com/a","https://localhost/a",
                "https://fcm.googleapis.com.invalid/a","https://evil@fcm.googleapis.com/a",
                "https://fcm.googleapis.com:8443/a","https://127.0.0.1/a"))
            assertFalse(GamePush.allowed(url));
    }

    @Test void signAndEncryptOffline() throws Exception {
        Security.addProvider(new BouncyCastleProvider());
        var generator = KeyPairGenerator.getInstance("EC","BC");
        generator.initialize(new java.security.spec.ECGenParameterSpec("secp256r1"));
        var vapid = generator.generateKeyPair();
        var device = generator.generateKeyPair();
        var encoder = Base64.getUrlEncoder().withoutPadding();
        var pub = encoder.encodeToString(Utils.encode((ECPublicKey)vapid.getPublic()));
        var priv = encoder.encodeToString(Utils.encode((ECPrivateKey)vapid.getPrivate()));
        var sub = new GamePush.Subscription("https://fcm.googleapis.com/a",
            encoder.encodeToString(Utils.encode((ECPublicKey)device.getPublic())),
            encoder.encodeToString(new byte[16]), GamePush.TYPES);
        assertTrue(GamePush.valid(sub));
        var req = new GamePush.Sender(pub,priv,"mailto:test@example.org").prepare(sub,"{}".getBytes(),GamePush.keepFor("turn"));
        assertEquals("3600",req.headers().firstValue("ttl").orElseThrow());
        assertEquals("high",req.headers().firstValue("urgency").orElseThrow());
        assertEquals(60,GamePush.keepFor("minute"));
        assertTrue(req.headers().firstValue("authorization").isPresent());
        assertEquals("aes128gcm",req.headers().firstValue("content-encoding").orElseThrow());
        var room = new GameSessionController.Room();
        room.status = "lobby";
        room.access.subscriptions.put("host",sub);
        room.access.alert("host","turn");
        assertFalse(new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(
            GameSessionController.view(room,"host")).contains(sub.endpoint()));
    }
}
