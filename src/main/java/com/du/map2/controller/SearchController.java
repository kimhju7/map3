package com.du.map2.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestTemplate;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

@RestController
public class SearchController {

    private static final String VWORLD_KEY = "88D8216B-D2D1-3612-9E2C-DCA234D963AC";

    @GetMapping("/api/search")
    public ResponseEntity<String> search(@RequestParam String query) {

        String url =
                "https://api.vworld.kr/req/search" +
                        "?service=search" +
                        "&request=search" +
                        "&version=2.0" +
                        "&crs=EPSG:4326" +
                        "&size=1" +
                        "&page=1" +
                        "&type=place" +
                        "&format=json" +
                        "&errorformat=json" +
                        "&query=" + URLEncoder.encode(query, StandardCharsets.UTF_8) +
                        "&key=" + VWORLD_KEY;

        RestTemplate restTemplate = new RestTemplate();
        String result = restTemplate.getForObject(url, String.class);

        return ResponseEntity.ok()
                .header("Access-Control-Allow-Origin", "*")
                .body(result);
    }
}


