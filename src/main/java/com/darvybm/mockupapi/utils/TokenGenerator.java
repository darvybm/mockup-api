package com.darvybm.mockupapi.utils;

import com.darvybm.mockupapi.models.Mock;
import io.jsonwebtoken.Jwts;

import java.time.ZoneId;
import java.util.Date;
import java.util.Map;

public class TokenGenerator {

    public static String createToken(Mock mock) {
        Date expiration = Date.from(mock.getExpirationDate().atZone(ZoneId.systemDefault()).toInstant());

        return Jwts.builder()
                .subject(mock.getUser().getUsername())
                .expiration(expiration)
                .claims(Map.of(
                        "name", mock.getUser().getName(),
                        "rol", mock.getUser().getRole().toString()))
                .signWith(Jwts.SIG.HS256.key().build())
                .compact();
    }
}
