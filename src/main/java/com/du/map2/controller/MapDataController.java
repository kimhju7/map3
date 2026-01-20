package com.du.map2.controller;

import com.du.map2.service.MapDataService; // 서비스 임포트
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/data")
public class MapDataController {

    // 서비스 주입
    @Autowired
    private MapDataService mapDataService;

    @GetMapping("/{type}")
    public List<Map<String, Object>> getData(@PathVariable String type) {
        // 컨트롤러는 요청을 전달만 하고, 실제 데이터 작업은 서비스가 수행
        return mapDataService.getMapDataByType(type);
    }

    @GetMapping("/api/geojson/dong")
    public ResponseEntity<Resource> getDongGeoJson() throws IOException {
        ClassPathResource resource = new ClassPathResource("static/geojson/dong.geojson");
        return ResponseEntity.ok(resource);
    }



}