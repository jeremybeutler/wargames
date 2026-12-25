package org.wargames;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.assertEquals;

class NoIndexHeaderTest {
    @Test
    void everyResponseAsksNotToBeIndexed() throws Exception {
        var response = new MockHttpServletResponse();
        new NoIndexHeader().doFilter(new MockHttpServletRequest("GET", "/"), response, new MockFilterChain());
        assertEquals("noindex, nofollow", response.getHeader("X-Robots-Tag"));
    }
}
